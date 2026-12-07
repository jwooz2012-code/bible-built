import { createClientFromRequest } from 'npm:@base44/sdk@0.8.23';

// Find Friends.
// - With a query: people whose shown name matches, best matches first, or a full email
//   address typed exactly. Part of an email address never matches (so nobody can list
//   accounts by typing "@gmail"), and no email address is ever sent back.
// - With no query: suggestions, the people in your groups you aren't connected to yet.
// Every person comes with where you stand with them: none, requested (you asked),
// incoming (they asked; friendshipId lets you accept) or friend.

const MAX_RESULTS = 15;
const MAX_SUGGESTIONS = 12;
const FAST_LIMIT = 500; // name matches asked of the database in one go
const PAGE = 5000; // users read per page when the database can't match names itself
const MAX_PAGES = 40;

// A name to show for someone who never set one: the part of their email before the @
// (as cheer notifications already do). The email itself is never sent to anyone.
export function nameOf(u: any) {
  if (u?.full_name || u?.displayName) return u.full_name;
  return typeof u?.email === 'string' && u.email.includes('@') ? u.email.split('@')[0] : u?.full_name;
}

const shownNames = (u: any) => [String(nameOf(u) ?? ''), String(u?.displayName ?? '')].map((n) => n.toLowerCase()).filter(Boolean);

export function matches(u: any, q: string) {
  // For someone with no name this is the start of their email, which the app already shows as
  // their name; the rest of the address (like "@gmail.com") is never searched.
  const email = String(u?.email ?? '').trim().toLowerCase();
  return shownNames(u).some((n) => n.includes(q)) || (q.includes('@') && email === q);
}

/** Lower is better: exact name, name starts with it, a word starts with it, contains it. */
export function rankOf(u: any, q: string) {
  let best = 4;
  for (const n of shownNames(u)) {
    if (n === q) best = Math.min(best, 0);
    else if (n.startsWith(q)) best = Math.min(best, 1);
    else if (n.split(/[\s._-]+/).some((w) => w.startsWith(q))) best = Math.min(best, 2);
    else if (n.includes(q)) best = Math.min(best, 3);
  }
  if (best === 4 && q.includes('@') && String(u?.email ?? '').trim().toLowerCase() === q) best = 0;
  return best;
}

const label = (u: any) => String(u?.displayName || nameOf(u) || '').toLowerCase();
export const byRank = (q: string) => (a: any, b: any) =>
  rankOf(a, q) - rankOf(b, q) || label(a).length - label(b).length || label(a).localeCompare(label(b));

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function readWithRetry<T>(fn: () => Promise<T>, tries = 3): Promise<T> {
  for (let i = 0; ; i++) {
    try { return await fn(); } catch (err) {
      const status = (err as any)?.status ?? (err as any)?.response?.status;
      if (i >= tries - 1 || (status !== 429 && status < 500)) throw err;
      await new Promise((r) => setTimeout(r, 300 * 2 ** i));
    }
  }
}

// Set once the database has shown it can match names itself (an answer with real matches),
// so later empty answers can be trusted too while this server instance stays warm.
let databaseMatchesNames = false;

async function askDatabase(db: any, namePattern: string, q: string) {
  const re = { $regex: namePattern, $options: 'i' };
  const rows: any[] = await readWithRetry(() => db.User.filter(
    { $or: [{ full_name: re }, { displayName: re }, { email: { $regex: `^${escapeRegex(q)}`, $options: 'i' } }] },
    '-created_date', FAST_LIMIT,
  ));
  if (!Array.isArray(rows)) return null;
  // Every row must really contain what was typed, or the database ignored the question.
  const real = rows.every((u: any) => [u?.full_name, u?.displayName].some((v) => String(v ?? '').toLowerCase().includes(q))
    || String(u?.email ?? '').toLowerCase().startsWith(q));
  return real ? rows : null;
}

/**
 * Everyone whose shown name could match. First asks the database to match names itself,
 * trusting the answer only once it has shown it really does (see askDatabase). When more
 * people match than it sends at once, it also asks for names starting with the search (and,
 * if those are too many as well, exact names), so the best matches are always in. Otherwise reads all users page by page, so nobody is ever
 * missed however many accounts there are.
 */
export async function candidates(db: any, q: string) {
  if (q.includes('@')) {
    const byEmail: any[] = await readWithRetry(() => db.User.filter({ email: q }, '-created_date', 5));
    const exact = (byEmail ?? []).filter((u: any) => String(u?.email ?? '').trim().toLowerCase() === q);
    if (exact.length) return { rows: exact, how: 'email' };
  }
  try {
    const found = await askDatabase(db, escapeRegex(q), q);
    if (found && (found.length > 0 || databaseMatchesNames)) {
      if (found.length > 0) databaseMatchesNames = true;
      if (found.length < FAST_LIMIT) return { rows: found, how: 'database' };
      const starting = await askDatabase(db, `^${escapeRegex(q)}`, q);
      // Even more names start with it: make sure exact matches are in too.
      const exact = starting && starting.length >= FAST_LIMIT ? await askDatabase(db, `^${escapeRegex(q)}$`, q) : [];
      if (starting && exact) return { rows: [...exact, ...starting, ...found], how: 'database, many matches' };
    }
  } catch {
    /* read everyone below */
  }
  const all: any[] = [];
  let firstOfLastPage = '';
  for (let page = 0; page < MAX_PAGES; page++) {
    const rows: any[] = await readWithRetry(() => db.User.list('-created_date', PAGE, page * PAGE));
    // A database that ignores paging sends the same page again: stop rather than re-read it.
    if (rows?.length && rows[0]?.id === firstOfLastPage) break;
    firstOfLastPage = rows?.[0]?.id ?? '';
    all.push(...(rows ?? []));
    if (!rows || rows.length < PAGE) break;
  }
  return { rows: all, how: 'every user' };
}

/** For tests: forget what was learned about the database. */
export const resetDatabaseKnowledge = () => { databaseMatchesNames = false; };

const profile = (u: any) => ({
  id: u.id,
  full_name: nameOf(u),
  displayName: u.displayName,
  avatarType: u.avatarType,
  avatarPhotoUrl: u.avatarPhotoUrl,
  avatarEmoji: u.avatarEmoji,
  avatarDefaultId: u.avatarDefaultId,
});

/** Where you stand with everyone you have a friendship or request with. */
async function standings(db: any, me: string) {
  const [mine, theirs] = await Promise.all<any[]>([
    readWithRetry(() => db.Friendship.filter({ user1Id: me }, '-created_date', 2000)),
    readWithRetry(() => db.Friendship.filter({ user2Id: me }, '-created_date', 2000)),
  ]);
  const out = new Map<string, { status: string; friendshipId?: string }>();
  for (const f of [...(mine ?? []), ...(theirs ?? [])]) {
    const other = f?.user1Id === me ? f?.user2Id : f?.user2Id === me ? f?.user1Id : null;
    if (!other) continue;
    if (f.status === 'accepted') out.set(other, { status: 'friend' });
    else if (f.status === 'pending' && out.get(other)?.status !== 'friend') {
      const askedByMe = (f.requestedById ?? f.user1Id) === me;
      out.set(other, askedByMe ? { status: 'requested' } : { status: 'incoming', friendshipId: f.id });
    }
  }
  return out;
}

const withStanding = (u: any, s: Map<string, any>) => ({ ...profile(u), status: 'none', ...(s.get(u.id) ?? {}) });

async function suggestions(db: any, me: string, s: Map<string, any>) {
  const [asMember, asOwner] = await Promise.all<any[]>([
    readWithRetry(() => db.Group.filter({ memberIds: me }, '-created_date', 200)),
    readWithRetry(() => db.Group.filter({ ownerId: me }, '-created_date', 200)),
  ]);
  const groups = new Map<string, any>();
  [...(asMember ?? []), ...(asOwner ?? [])]
    .filter((g: any) => g?.ownerId === me || (g?.memberIds ?? []).includes(me))
    .forEach((g: any) => groups.set(g.id, g));
  const shared = new Map<string, number>();
  for (const g of groups.values()) {
    for (const id of new Set<string>([g.ownerId, ...(g.memberIds ?? [])])) {
      if (id && id !== me && !s.has(id)) shared.set(id, (shared.get(id) ?? 0) + 1);
    }
  }
  const ids = [...shared.keys()];
  if (!ids.length) return [];
  const rows: any[] = await readWithRetry(() => db.User.filter({ id: { $in: ids.slice(0, 500) } }, '-created_date', 500));
  return (rows ?? [])
    .filter((u: any) => shared.has(u?.id))
    .map((u: any) => ({ ...withStanding(u, s), sharedGroups: shared.get(u.id) }))
    .sort((a, b) => b.sharedGroups - a.sharedGroups || label(a).localeCompare(label(b)))
    .slice(0, MAX_SUGGESTIONS);
}

export async function handleSearchUsers(base44: any, user: any, body: any) {
  const db = base44.asServiceRole.entities;
  const q = typeof body?.query === 'string' ? body.query.trim().toLowerCase() : '';
  const s = await standings(db, user.id);
  if (!q) return { users: [], suggestions: await suggestions(db, user.id, s) };
  const { rows } = await candidates(db, q);
  const seen = new Set<string>();
  return {
    users: (rows ?? [])
      .filter((u: any) => u?.id && u.id !== user.id && !seen.has(u.id) && seen.add(u.id) && matches(u, q))
      .sort(byRank(q))
      .slice(0, MAX_RESULTS)
      .map((u: any) => withStanding(u, s)),
  };
}

Deno.serve(async (req) => {
  const base44 = createClientFromRequest(req);
  let user;
  try { user = await base44.auth.me(); } catch { return Response.json({ error: 'Unauthorized' }, { status: 401 }); }
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  let body;
  try { body = await req.json(); } catch { return Response.json({ error: 'Invalid JSON' }, { status: 400 }); }

  try {
    return Response.json(await handleSearchUsers(base44, user, body));
  } catch (err) {
    console.error('[searchUsers] Error:', (err as Error)?.message);
    return Response.json({ error: 'Search failed. Try again.' }, { status: 500 });
  }
});

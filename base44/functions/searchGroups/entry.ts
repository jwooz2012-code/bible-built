import { createClientFromRequest } from 'npm:@base44/sdk@0.8.23';

// Find a Group: only groups their leader listed (open, or ask-to-join); private groups never
// appear. With a query, groups whose name matches, best matches first; with none, the
// biggest listed groups you aren't in. Each comes with its member count, how many members
// read in the last 7 days, and where you stand: member, requested or none. Join codes and
// member lists are never sent.

const MAX_RESULTS = 15;
const MAX_BROWSE = 8;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const LISTED_MODES = ['open', 'request'];

async function readWithRetry<T>(fn: () => Promise<T>, tries = 3): Promise<T> {
  for (let i = 0; ; i++) {
    try { return await fn(); } catch (err) {
      const status = (err as any)?.status ?? (err as any)?.response?.status;
      if (i >= tries - 1 || (status !== 429 && status < 500)) throw err;
      await new Promise((r) => setTimeout(r, 300 * 2 ** i));
    }
  }
}

const isMember = (g: any, userId: string) => g?.ownerId === userId || (g?.memberIds ?? []).includes(userId);
const membersOf = (g: any) => [...new Set<string>([g?.ownerId, ...(g?.memberIds ?? [])].filter(Boolean))];
const nameOf = (g: any) => String(g?.name ?? '').trim().toLowerCase();

/** Lower is better: exact name, name starts with it, a word starts with it, contains it. */
export function rankOf(g: any, q: string) {
  const n = nameOf(g);
  if (n === q) return 0;
  if (n.startsWith(q)) return 1;
  if (n.split(/[\s'’._-]+/).some((w) => w.startsWith(q))) return 2;
  return n.includes(q) ? 3 : 4;
}

/** Every listed group (asked for one join mode at a time, which any database answers). */
async function listedGroups(db: any) {
  const lists = await Promise.all(LISTED_MODES.map((joinMode) =>
    readWithRetry<any[]>(() => db.Group.filter({ joinMode }, '-created_date', 2000))));
  const byId = new Map<string, any>();
  lists.flat().filter((g: any) => g?.id && LISTED_MODES.includes(g.joinMode)).forEach((g: any) => byId.set(g.id, g));
  return [...byId.values()];
}

/** How many members of each group read in the last 7 days (best effort: missing on failure). */
async function readersThisWeek(db: any, groups: any[]) {
  const since = Date.now() - WEEK_MS;
  const ids = [...new Set(groups.flatMap(membersOf))];
  const readers = new Set<string>();
  for (let i = 0; i < ids.length; i += 100) {
    const part = ids.slice(i, i + 100);
    const rows = await readWithRetry<any[]>(() => db.ReadingLog.filter({ userId: { $in: part } }, '-created_date', 2000));
    (rows ?? []).forEach((r: any) => {
      const at = new Date(r?.timestamp ?? r?.created_date ?? 0).getTime();
      if (part.includes(r?.userId) && at >= since) readers.add(r.userId);
    });
  }
  return new Map(groups.map((g) => [g.id, membersOf(g).filter((id) => readers.has(id)).length]));
}

/** The listed groups this person asked to join that the leader hasn't answered yet. */
async function requestedGroups(db: any, groupIds: string[], userId: string) {
  if (!groupIds.length) return new Set<string>();
  const rows = await readWithRetry<any[]>(() => db.Notification.filter(
    { type: 'group_join_request', relatedId: { $in: groupIds } }, '-created_date', 2000,
  ));
  return new Set((rows ?? [])
    .filter((n: any) => groupIds.includes(n?.relatedId) && n?.payload?.requesterId === userId && !n?.payload?.answer)
    .map((n: any) => n.relatedId));
}

export async function handleSearchGroups(base44: any, user: any, body: any) {
  const db = base44.asServiceRole.entities;
  const q = typeof body?.query === 'string' ? body.query.trim().toLowerCase() : '';
  const listed = await listedGroups(db);

  const picked = q
    ? listed
      .filter((g) => rankOf(g, q) < 4)
      .sort((a, b) => rankOf(a, q) - rankOf(b, q) || membersOf(b).length - membersOf(a).length || nameOf(a).localeCompare(nameOf(b)))
      .slice(0, MAX_RESULTS)
    : listed
      .filter((g) => !isMember(g, user.id))
      .sort((a, b) => membersOf(b).length - membersOf(a).length || nameOf(a).localeCompare(nameOf(b)))
      .slice(0, MAX_BROWSE);

  const [readers, requested] = await Promise.all([
    readersThisWeek(db, picked).catch(() => new Map<string, number>()),
    requestedGroups(db, picked.filter((g) => !isMember(g, user.id)).map((g) => g.id), user.id).catch(() => new Set<string>()),
  ]);

  return {
    groups: picked.map((g) => ({
      id: g.id,
      name: g.name,
      avatarUrl: g.avatarUrl,
      joinMode: g.joinMode,
      memberCount: membersOf(g).length,
      readersThisWeek: readers.get(g.id),
      myStatus: isMember(g, user.id) ? 'member' : requested.has(g.id) ? 'requested' : 'none',
    })),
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
    return Response.json(await handleSearchGroups(base44, user, body));
  } catch (err) {
    console.error('[searchGroups] Error:', (err as Error)?.message);
    return Response.json({ error: 'Search failed. Try again.' }, { status: 500 });
  }
});

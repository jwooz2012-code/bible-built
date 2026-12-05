import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_USERS = 200;

// Base44 answers 429 when too many requests arrive at once; back off and try again.
export async function fetchWithRetry<T>(fn: () => Promise<T>, maxRetries = 3): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await fn();
    } catch (err) {
      if ((err as any)?.status === 429 && i < maxRetries - 1) {
        await new Promise((r) => setTimeout(r, Math.pow(2, i) * 1000));
      } else {
        throw err;
      }
    }
  }
}

const isMemberOf = (g: any, id: string) => g?.ownerId === id || (g?.memberIds ?? []).includes(id);

/**
 * The groups someone belongs to. Asks only for their groups; if Base44 can't answer that
 * reliably (every owned group must also come back as a membership), scans the group list as before.
 */
export async function groupsOf(db: any, userId: string) {
  try {
    const [asMember, asOwner] = await Promise.all([
      fetchWithRetry(() => db.entities.Group.filter({ memberIds: userId }, '-created_date', 1000)),
      fetchWithRetry(() => db.entities.Group.filter({ ownerId: userId }, '-created_date', 1000)),
    ]);
    const memberOf = ((asMember as any[]) ?? []).filter((g: any) => isMemberOf(g, userId));
    const owned = ((asOwner as any[]) ?? []).filter((g: any) => g?.ownerId === userId);
    if (memberOf.length > 0 && owned.every((g: any) => memberOf.some((m: any) => m.id === g.id))) {
      const byId = new Map<string, any>();
      [...memberOf, ...owned].forEach((g: any) => byId.set(g.id, g));
      return [...byId.values()];
    }
  } catch {
    /* fall back below */
  }
  const all = await fetchWithRetry(() => db.entities.Group.list('-created_date', 1000));
  return ((all as any[]) ?? []).filter((g: any) => isMemberOf(g, userId));
}

// People the caller may see cheers for: themselves, friends, and members of their groups.
async function circleOf(db: any, userId: string) {
  const [sent, received, groups] = await Promise.all([
    fetchWithRetry(() => db.entities.Friendship.filter({ user1Id: userId, status: 'accepted' })),
    fetchWithRetry(() => db.entities.Friendship.filter({ user2Id: userId, status: 'accepted' })),
    groupsOf(db, userId),
  ]);
  const circle = new Set<string>([userId]);
  sent.forEach((f: any) => circle.add(f.user2Id));
  received.forEach((f: any) => circle.add(f.user1Id));
  groups
    .forEach((g: any) => [g.ownerId, ...(g.memberIds ?? [])].forEach((id: string) => id && circle.add(id)));
  return circle;
}

const PARALLEL = 8;   // lookups in flight at once, to stay under Base44's rate limit
const IN_CHUNK = 50;  // ids per batched lookup
const IN_LIMIT = 5000;

// Runs the tasks with at most `limit` in flight, keeping results in order.
async function runLimited<T>(tasks: (() => Promise<T>)[], limit: number): Promise<T[]> {
  const results: T[] = new Array(tasks.length);
  let next = 0;
  const worker = async () => {
    while (next < tasks.length) {
      const i = next++;
      results[i] = await tasks[i]();
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, worker));
  return results;
}

const chunk = <T,>(list: T[], size: number) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, i * size + size));
const createdTime = (row: any) => new Date(row?.created_date ?? 0).getTime();

/**
 * Rows of `entity` whose `field` is one of `ids`, newest first, at most `perId` for each id
 * (the same rows as asking for each id on its own). Asks for 50 ids at a time ($in) and checks
 * the answer; if Base44 doesn't honour $in, the answer was cut off, or it came back empty
 * without `trustEmpty`, it asks one id at a time instead, as before.
 */
export async function rowsWhereIn(db: any, entity: string, field: string, ids: string[], { perId = IN_LIMIT, trustEmpty = false } = {}) {
  const byId = new Map<string, any[]>();
  const parts = await runLimited(chunk(ids, IN_CHUNK).map((part) => async () => {
    let rows: any[] | null = null;
    try {
      const got = await fetchWithRetry(() => db.entities[entity].filter({ [field]: { $in: part } }, '-created_date', IN_LIMIT));
      if (Array.isArray(got) && got.length < IN_LIMIT && got.every((r: any) => part.includes(r?.[field])) && (got.length > 0 || trustEmpty)) rows = got;
    } catch {
      rows = null;
    }
    if (rows !== null) return rows;
    const each = await runLimited(part.map((id) => () => fetchWithRetry(() => db.entities[entity].filter({ [field]: id }, '-created_date', perId))), PARALLEL);
    return (each as any[][]).flat();
  }), 3);
  parts.flat().forEach((r: any) => {
    const id = r?.[field];
    if (!ids.includes(id)) return;
    if (!byId.has(id)) byId.set(id, []);
    byId.get(id)!.push(r);
  });
  return ids.flatMap((id) => (byId.get(id) ?? []).sort((a, b) => createdTime(b) - createdTime(a)).slice(0, perId));
}

// Whether Base44 answers $in lookups: asks for the caller's own profile that way.
async function inWorks(db: any, userId: string) {
  try {
    const got = await fetchWithRetry(() => db.entities.User.filter({ id: { $in: [userId] } }, '-created_date', 5));
    return Array.isArray(got) && got.length === 1 && got[0]?.id === userId;
  } catch {
    return false;
  }
}

// Recent cheers received by people in the caller's circle, so feeds can show reaction counts and who reacted.
export async function handleGetCheers(base44: any, user: any, body: any) {
  const db = base44.asServiceRole;
  const requested = Array.isArray(body?.userIds) ? [...new Set(body.userIds.filter((id: unknown) => typeof id === 'string'))].slice(0, MAX_USERS) : [];
  const sinceDays = Math.min(Math.max(Number(body?.sinceDays) || 21, 1), 60);
  if (requested.length === 0) return { status: 200, body: { cheers: [] } };

  const [circle, trustEmpty] = await Promise.all([circleOf(db, user.id), inWorks(db, user.id)]);
  const ids = requested.filter((id) => circle.has(id as string)) as string[];
  const since = Date.now() - sinceDays * DAY_MS;
  // Each person's newest 300 cheers, as before, but asked for together.
  const received = await rowsWhereIn(db, 'Cheer', 'toUserId', ids, { perId: 300, trustEmpty });

  // Newest first, so if a double tap ever saved two cheers for one item, only the latest counts.
  const seen = new Set<string>();
  const cheers = received
    .filter((c: any) => new Date(c.createdAt ?? c.created_date).getTime() >= since)
    .sort((a: any, b: any) => new Date(b.createdAt ?? b.created_date).getTime() - new Date(a.createdAt ?? a.created_date).getTime())
    .filter((c: any) => {
      const key = `${c.fromUserId}|${c.targetKey}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

  // Senders can be outside the caller's circle (a friend's friend), so names come from here.
  const senderIds = [...new Set(cheers.map((c: any) => c.fromUserId as string))].slice(0, 150);
  const senders = await rowsWhereIn(db, 'User', 'id', senderIds, { perId: 1, trustEmpty });
  const names: Record<string, string> = {};
  senders.forEach((u: any) => { if (u) names[u.id] = u.displayName || u.full_name || 'Someone'; });

  return {
    status: 200,
    body: {
      cheers: cheers.map((c: any) => ({
        id: c.id,
        fromUserId: c.fromUserId,
        fromName: c.fromUserId === user.id ? 'You' : (names[c.fromUserId] ?? 'Someone'),
        toUserId: c.toUserId,
        kind: c.kind,
        targetKey: c.targetKey,
        createdAt: c.createdAt ?? c.created_date,
      })),
    },
  };
}

Deno.serve(async (req) => {
  const base44 = createClientFromRequest(req);
  let user;
  try { user = await base44.auth.me(); } catch { return Response.json({ error: 'Unauthorized' }, { status: 401 }); }
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  try {
    const { status, body: out } = await handleGetCheers(base44, user, body);
    return Response.json(out, { status });
  } catch (err) {
    console.error('[getCheers] Error:', (err as Error)?.message);
    return Response.json({ error: (err as Error)?.message || 'Internal error' }, { status: 500 });
  }
});

import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

// Public profiles (name, picture, XP and badge counters) for the people asked for.
// Only those people are looked up, and no email address is ever sent.

const MAX_IDS = 500;
const PARALLEL = 8;  // lookups in flight at once, to stay under Base44's rate limit
const IN_CHUNK = 50; // ids per batched lookup

const statusOf = (err: any) => err?.status ?? err?.response?.status;
const pause = (attempt: number) => new Promise((r) => setTimeout(r, 400 * 2 ** attempt + Math.random() * 250));

// Reads are safe to repeat, so retry when Base44 is busy (429), errors (5xx) or drops the request.
async function readWithRetry<T>(fn: () => Promise<T>, tries = 4): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await fn();
    } catch (err) {
      const status = statusOf(err);
      const transient = status === 429 || status === undefined || status >= 500;
      if (!transient || i >= tries - 1) throw err;
      await pause(i);
    }
  }
}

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
const timeOf = (row: any) => new Date(row?.created_date ?? 0).getTime();

/**
 * Rows of `entity` whose `field` is one of `ids`. Asks for them in one go ($in) and checks the
 * answer; if Base44 doesn't honour $in, falls back to one lookup per id. Either way only the
 * matching rows come back.
 */
export async function rowsWhereIn(db: any, entity: string, field: string, ids: string[]) {
  if (ids.length === 0) return [];
  const wanted = new Set(ids);
  const out: any[] = [];
  for (const part of chunk(ids, IN_CHUNK)) {
    let rows: any[] | null = null;
    try {
      const got = await readWithRetry(() => db[entity].filter({ [field]: { $in: part } }, '-created_date', 5000));
      // Trust it only if every row matches and nothing came back unasked for.
      if (Array.isArray(got) && got.every((r: any) => part.includes(r?.[field]))) rows = got;
    } catch {
      rows = null;
    }
    if (rows === null || (rows.length === 0 && part.length > 0)) {
      // Unsupported, or genuinely nothing: confirm one id at a time.
      const each = await runLimited(part.map((id) => () => readWithRetry(() => db[entity].filter({ [field]: id }, '-created_date', 5000))), PARALLEL);
      rows = each.flat();
    }
    out.push(...rows.filter((r: any) => wanted.has(r?.[field])));
  }
  return out;
}

// A name to show for someone who never set one: the part of their email before the @
// (as cheer notifications already do). The email itself is never sent to anyone.
export function nameOf(u: any) {
  if (u?.full_name || u?.displayName) return u.full_name;
  return typeof u?.email === 'string' && u.email.includes('@') ? u.email.split('@')[0] : u?.full_name;
}

// Checked Rest & Reflect days ('YYYY-MM-DD') on a user record: they count toward the
// streak like a reading day and never use a grace day.
const restDaysOf = (u: any): string[] => (Array.isArray(u?.restDays)
  ? u.restDays.filter((d: unknown) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d))
  : []);

export async function handleGetUsersByIds(base44: any, body: any) {
  const db = base44.asServiceRole.entities;
  const ids = Array.isArray(body?.ids)
    ? [...new Set<string>(body.ids.filter((id: unknown) => typeof id === 'string' && id))].slice(0, MAX_IDS)
    : [];
  if (ids.length === 0) return { users: [] };

  const [users, wallets] = await Promise.all([
    rowsWhereIn(db, 'User', 'id', ids),
    rowsWhereIn(db, 'UserWallet', 'userId', ids),
  ]);

  // As before: newest accounts first, and the oldest wallet when someone has more than one.
  const walletByUser: Record<string, any> = {};
  [...wallets].sort((a, b) => timeOf(b) - timeOf(a)).forEach((w: any) => { walletByUser[w.userId] = w; });

  return {
    users: [...users].sort((a, b) => timeOf(b) - timeOf(a)).map((u: any) => ({
      id: u.id,
      full_name: nameOf(u),
      displayName: u.displayName,
      spendableXp: walletByUser[u.id]?.spendableXp ?? 0,
      avatarType: u.avatarType,
      avatarPhotoUrl: u.avatarPhotoUrl,
      avatarEmoji: u.avatarEmoji,
      avatarDefaultId: u.avatarDefaultId,
      // Public badge counters so other people's profiles show their badges correctly
      cheersSent: u.cheersSent ?? 0,
      cheerRecipients: u.cheerRecipients ?? 0,
      challengeAttempts: u.challengeAttempts ?? 0,
      challengePerfects: u.challengePerfects ?? 0,
      statsSharedCount: u.statsSharedCount ?? 0,
      restDays: restDaysOf(u),
      statsReceivedCount: u.statsReceivedCount ?? 0,
    })),
  };
}

Deno.serve(async (req) => {
  const base44 = createClientFromRequest(req);
  let user;
  try { user = await base44.auth.me(); } catch { return Response.json({ error: 'Unauthorized' }, { status: 401 }); }
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  try {
    return Response.json(await handleGetUsersByIds(base44, body));
  } catch (err) {
    console.error('[getUsersByIds] Error:', (err as Error)?.message);
    return Response.json({ error: 'Could not load these people' }, { status: 500 });
  }
});

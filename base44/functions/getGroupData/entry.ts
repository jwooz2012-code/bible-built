import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

// Everything the group page needs in one call: the group, its members (with XP), and
// their reading history. Only the group's own members are looked up; nothing app-wide
// is downloaded, so opening a group stays quick however large the app grows.

const LOGS_PER_MEMBER = 2000;
const PARALLEL = 8; // lookups in flight at once, to stay under Base44's rate limit
const IN_CHUNK = 50;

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

// ── Summaries (app versions that send `summary: true`) ──────────────────────────────
// Instead of every member's full reading history, the page gets what it shows: each
// member's streak, chapters this week and whether they read today, plus the last couple
// of weeks of reading and the milestones for the activity feed. The rules below are
// copies of the app's own (src/components/trackers/deriveStats.jsx and
// src/components/community/buildFeed.js), so the numbers are the same as before.

const FEED_WINDOW_DAYS = 15; // the feed shows 14 days; one extra for time zones
const DAY_MS = 24 * 60 * 60 * 1000;
const GRACE_DAYS_PER_MONTH = 2;
const STREAK_MILESTONES = [7, 14, 30, 50, 100, 150, 200, 365, 500, 1000];
const CHAPTERS_BY_BOOK: Record<string, number> = {"Genesis":50,"Exodus":40,"Leviticus":27,"Numbers":36,"Deuteronomy":34,"Joshua":24,"Judges":21,"Ruth":4,"1 Samuel":31,"2 Samuel":24,"1 Kings":22,"2 Kings":25,"1 Chronicles":29,"2 Chronicles":36,"Ezra":10,"Nehemiah":13,"Esther":10,"Job":42,"Psalms":150,"Proverbs":31,"Ecclesiastes":12,"Song of Solomon":8,"Isaiah":66,"Jeremiah":52,"Lamentations":5,"Ezekiel":48,"Daniel":12,"Hosea":14,"Joel":3,"Amos":9,"Obadiah":1,"Jonah":4,"Micah":7,"Nahum":3,"Habakkuk":3,"Zephaniah":3,"Haggai":2,"Zechariah":14,"Malachi":4,"Matthew":28,"Mark":16,"Luke":24,"John":21,"Acts":28,"Romans":16,"1 Corinthians":16,"2 Corinthians":13,"Galatians":6,"Ephesians":6,"Philippians":4,"Colossians":4,"1 Thessalonians":5,"2 Thessalonians":3,"1 Timothy":6,"2 Timothy":4,"Titus":3,"Philemon":1,"Hebrews":13,"James":5,"1 Peter":5,"2 Peter":3,"1 John":5,"2 John":1,"3 John":1,"Jude":1,"Revelation":22};

const isDateKey = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

function addDaysToDateKey(dateKey: string, days: number) {
  const date = new Date(dateKey + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().split('T')[0];
}

function daysBetweenDateKeys(a: string, b: string) {
  return Math.floor((new Date(b + 'T00:00:00Z').getTime() - new Date(a + 'T00:00:00Z').getTime()) / DAY_MS);
}

// Same as computeStreakWithGrace in deriveStats.jsx (current streak only).
export function streakWithGrace(sortedDateKeysDesc: string[], todayKey: string, graceAvailableByMonth: Record<string, number>) {
  if (!sortedDateKeysDesc.length) return 0;
  const graceRemaining: Record<string, number> = {};
  for (const [k, v] of Object.entries(graceAvailableByMonth || {})) graceRemaining[k] = Math.min(v, GRACE_DAYS_PER_MONTH);
  const consumeGrace = (missed: string[]) => {
    for (const day of missed) {
      const mk = day.substring(0, 7);
      if ((graceRemaining[mk] ?? 0) > 0) graceRemaining[mk]--;
      else return false;
    }
    return true;
  };
  const mostRecent = sortedDateKeysDesc[0];
  const sinceMostRecent = daysBetweenDateKeys(mostRecent, todayKey);
  if (sinceMostRecent > 1) {
    const missed: string[] = [];
    for (let d = 1; d < sinceMostRecent; d++) missed.push(addDaysToDateKey(mostRecent, d));
    if (!consumeGrace(missed)) return 0;
  }
  let streak = 1;
  for (let i = 1; i < sortedDateKeysDesc.length; i++) {
    const diff = daysBetweenDateKeys(sortedDateKeysDesc[i], sortedDateKeysDesc[i - 1]);
    if (diff === 1) streak++;
    else {
      const missed: string[] = [];
      for (let d = 1; d < diff; d++) missed.push(addDaysToDateKey(sortedDateKeysDesc[i], d));
      if (consumeGrace(missed)) streak++;
      else break;
    }
  }
  return streak;
}

const logTime = (l: any) => new Date(l.created_date ?? l.timestamp ?? `${l.dateKey}T12:00:00`).getTime();

// Same as bookCompletions in buildFeed.js.
export function bookCompletions(logs: any[], truncated: boolean) {
  const seen = new Map<string, Set<number>>();
  const completedBefore = new Set<string>();
  const events: any[] = [];
  [...logs].sort((a, b) => logTime(a) - logTime(b)).forEach((l) => {
    const total = CHAPTERS_BY_BOOK[l.book];
    if (!total) return;
    const set = seen.get(l.book) ?? new Set<number>();
    set.add(l.chapter);
    if (set.size >= total) {
      if (!truncated || completedBefore.has(l.book)) events.push({ book: l.book, dateKey: l.dateKey, time: logTime(l) });
      completedBefore.add(l.book);
      seen.set(l.book, new Set());
    } else seen.set(l.book, set);
  });
  return events;
}

// Same as streakMilestones in buildFeed.js.
export function streakMilestones(logs: any[], truncated: boolean) {
  const lastTimeByDay = new Map<string, number>();
  logs.forEach((l) => {
    const t = logTime(l);
    if (!lastTimeByDay.has(l.dateKey) || t > (lastTimeByDay.get(l.dateKey) as number)) lastTimeByDay.set(l.dateKey, t);
  });
  const days = [...lastTimeByDay.keys()].sort();
  const events: any[] = [];
  let run = 0;
  let runStart: string | null = null;
  days.forEach((d, i) => {
    if (i > 0 && addDaysToDateKey(days[i - 1], 1) === d) run += 1;
    else { run = 1; runStart = d; }
    if (truncated && runStart === days[0]) return;
    if (STREAK_MILESTONES.includes(run)) events.push({ days: run, dateKey: d, time: lastTimeByDay.get(d) });
  });
  return events;
}

// Only the fields the feed uses.
const feedLog = (l: any) => ({
  userId: l.userId, book: l.book, chapter: l.chapter, dateKey: l.dateKey,
  testament: l.testament, created_date: l.created_date, timestamp: l.timestamp,
});

/**
 * From each person's history (newest first, at most `historyCap` rows): recent reading for
 * the feed, milestones from the feed window, and per-person streak, chapters this week and
 * read-today. `graceMonths` lists the months that get grace days, as the page always did.
 */
export function summarizeReading(listsById: Record<string, any[]>, opts: { today: string; weekStart: string; now: number; historyCap: number; graceMonths: Set<string> }) {
  const { today, weekStart, now, historyCap, graceMonths } = opts;
  const since = now - FEED_WINDOW_DAYS * DAY_MS;
  const recentFrom = addDaysToDateKey(today, -FEED_WINDOW_DAYS);
  const grace: Record<string, number> = {};
  graceMonths.forEach((m) => { grace[m] = GRACE_DAYS_PER_MONTH; });

  const recentLogs: any[] = [];
  const milestones: any[] = [];
  const stats: Record<string, { streak: number; weekChapters: number; readToday: boolean }> = {};
  for (const [userId, list] of Object.entries(listsById)) {
    const logs = list ?? [];
    const truncated = logs.length >= historyCap;
    logs.forEach((l) => { if (logTime(l) >= since || (l.dateKey ?? '') >= recentFrom) recentLogs.push(feedLog(l)); });
    bookCompletions(logs, truncated).filter((e) => e.time >= since).forEach((e) => milestones.push({ kind: 'book', userId, ...e }));
    streakMilestones(logs, truncated).filter((e) => e.time >= since).forEach((e) => milestones.push({ kind: 'streak', userId, ...e }));
    const dates = [...new Set(logs.map((l) => l.dateKey).filter(Boolean))].sort().reverse() as string[];
    stats[userId] = {
      streak: streakWithGrace(dates, today, grace),
      weekChapters: logs.filter((l) => l.dateKey >= weekStart && l.dateKey <= today).length,
      readToday: logs.some((l) => l.dateKey === today),
    };
  }
  return { recentLogs, milestones, stats };
}

const chunk = <T,>(list: T[], size: number) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, i * size + size));

/**
 * Rows of `entity` whose `field` is one of `ids`, in one request per 50 ids ($in). Checks the
 * answer; if Base44 doesn't honour $in, falls back to one lookup per id. (Same as getFriendsPage.)
 */
async function rowsWhereIn(db: any, entity: string, field: string, ids: string[]) {
  if (ids.length === 0) return [];
  const wanted = new Set(ids);
  const out: any[] = [];
  for (const part of chunk(ids, IN_CHUNK)) {
    let rows: any[] | null = null;
    try {
      const got = await readWithRetry(() => db[entity].filter({ [field]: { $in: part } }, '-created_date', 5000));
      if (Array.isArray(got) && got.every((r: any) => part.includes(r?.[field]))) rows = got;
    } catch {
      rows = null;
    }
    if (rows === null || (rows.length === 0 && part.length > 0)) {
      const each = await runLimited(part.map((id) => () => readWithRetry(() => db[entity].filter({ [field]: id }, '-created_date', 5000))), PARALLEL);
      rows = each.flat();
    }
    out.push(...rows.filter((r: any) => wanted.has(r?.[field])));
  }
  return out;
}

// A member can have more than one wallet from older versions; the one with the most XP counts.
const xpOf = (w: any) => Math.max(w?.xpBalance || 0, w?.spendableXp || 0, w?.progressXpTotal || 0);

// A name to show for someone who never set one: the part of their email before the @
// (as cheer notifications already do). The email itself is never sent to anyone.
// Base44 stamps every record with `created_by`, the creator's email: never pass it on.
const noEmail = <T,>(row: T): T => {
  if (!row || typeof row !== 'object') return row;
  const { created_by: _email, ...rest } = row as any;
  return rest as T;
};

export function nameOf(u: any) {
  if (u?.full_name || u?.displayName) return u.full_name;
  return typeof u?.email === 'string' && u.email.includes('@') ? u.email.split('@')[0] : u?.full_name;
}

const publicMember = (u: any) => ({
  id: u.id,
  full_name: nameOf(u),
  displayName: u.displayName,
  avatarType: u.avatarType,
  avatarPhotoUrl: u.avatarPhotoUrl,
  avatarEmoji: u.avatarEmoji,
  avatarDefaultId: u.avatarDefaultId,
});

// What someone outside the group may see of it: its name and picture, and who's in it.
const publicGroup = (g: any) => ({
  id: g.id,
  name: g.name,
  avatarUrl: g.avatarUrl,
  ownerId: g.ownerId,
  memberIds: g.memberIds ?? [],
  created_date: g.created_date,
});

export const isGroupMember = (g: any, userId: string) => !!userId && (g?.ownerId === userId || (g?.memberIds ?? []).includes(userId));

export async function handleGetGroupData(base44: any, user: any, body: any) {
  const db = base44.asServiceRole.entities;
  const groupId = body?.groupId;
  if (!groupId) return { status: 400, body: { error: 'groupId required' } };

  const [group] = await readWithRetry(() => db.Group.filter({ id: groupId }));
  if (!group) return { status: 404, body: { error: 'Group not found' } };

  const memberIds: string[] = [...new Set<string>((group.memberIds ?? []).filter((id: unknown) => typeof id === 'string' && id))];
  // Not a member (e.g. opening an invite link before joining): names and pictures only,
  // no reading, XP or streaks, and none of that is even read from the database.
  if (!isGroupMember(group, user?.id)) {
    const rows = await rowsWhereIn(db, 'User', 'id', memberIds);
    const members = memberIds.map((id) => rows.find((u: any) => u.id === id)).filter(Boolean).map(publicMember);
    return {
      status: 200,
      body: { ...(body?.summary ? { format: 'summary-1', milestones: [] } : { graceDays: [] }), preview: true, group: publicGroup(group), members, logs: [] },
    };
  }
  if (memberIds.length === 0) return { status: 200, body: { group: noEmail(group), members: [], logs: [], graceDays: [] } };

  // Profiles and wallets in one lookup each; reading history per member (each is capped).
  const [userRows, walletRows, logLists] = await Promise.all([
    rowsWhereIn(db, 'User', 'id', memberIds),
    rowsWhereIn(db, 'UserWallet', 'userId', memberIds),
    runLimited(memberIds.map((id) => () => readWithRetry(() => db.ReadingLog.filter({ userId: id }, '-created_date', LOGS_PER_MEMBER))), PARALLEL),
  ]);
  const walletsByUser = new Map<string, any[]>();
  (walletRows ?? []).forEach((w: any) => walletsByUser.set(w.userId, [...(walletsByUser.get(w.userId) ?? []), w]));

  const members: any[] = [];
  const logs: any[] = [];
  memberIds.forEach((id, i) => {
    const memberLogs = (logLists[i] as any[]) ?? [];
    logs.push(...memberLogs.map(noEmail));
    const u = (userRows ?? []).find((row: any) => row.id === id);
    if (!u) return; // account no longer exists
    const best = (walletsByUser.get(id) ?? []).reduce((top: any, w: any) => (!top || xpOf(w) > xpOf(top) ? w : top), null);
    members.push({
      id: u.id,
      full_name: nameOf(u),
      displayName: u.displayName,
      xpBalance: xpOf(best ?? {}),
      avatarType: u.avatarType,
      avatarPhotoUrl: u.avatarPhotoUrl,
      avatarEmoji: u.avatarEmoji,
      avatarDefaultId: u.avatarDefaultId,
      streak: u.streak,
    });
  });

  if (body?.summary) {
    // Newer app versions: summaries instead of full histories (see summarizeReading).
    const today = isDateKey(body.today) ? body.today : new Date().toISOString().slice(0, 10);
    const weekStart = isDateKey(body.weekStart) ? body.weekStart : today;
    const listsById: Record<string, any[]> = {};
    memberIds.forEach((id, i) => { listsById[id] = (logLists[i] as any[]) ?? []; });
    // Grace months: every month anyone in the group read, plus this month (as the page always did).
    const graceMonths = new Set<string>([today.substring(0, 7)]);
    logs.forEach((l: any) => { if (isDateKey(l?.dateKey)) graceMonths.add(l.dateKey.substring(0, 7)); });
    const { recentLogs, milestones, stats } = summarizeReading(listsById, { today, weekStart, now: Date.now(), historyCap: LOGS_PER_MEMBER, graceMonths });
    const withStats = members.map((m) => ({ ...m, stats: stats[m.id] ?? { streak: 0, weekChapters: 0, readToday: false } }));
    return { status: 200, body: { format: 'summary-1', group: noEmail(group), members: withStats, logs: recentLogs, milestones } };
  }

  // graceDays stays in the reply for older app versions; the group page doesn't use it.
  return { status: 200, body: { group: noEmail(group), members, logs, graceDays: [] } };
}

Deno.serve(async (req) => {
  const base44 = createClientFromRequest(req);
  let user;
  try { user = await base44.auth.me(); } catch { return Response.json({ error: 'Unauthorized' }, { status: 401 }); }
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  try {
    const { status, body: out } = await handleGetGroupData(base44, user, body);
    return Response.json(out, { status });
  } catch (err) {
    console.error('[getGroupData] Error:', (err as Error)?.message);
    return Response.json({ error: 'Could not load the group' }, { status: 500 });
  }
});

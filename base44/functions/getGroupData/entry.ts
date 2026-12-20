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

// Checked Rest & Reflect days ('YYYY-MM-DD') on a user record: they count toward the
// streak like a reading day and never use a grace day.
const restDaysOf = (u: any): string[] => (Array.isArray(u?.restDays)
  ? u.restDays.filter((d: unknown) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d))
  : []);

// Only the fields the feed uses.
const feedLog = (l: any) => ({
  userId: l.userId, book: l.book, chapter: l.chapter, dateKey: l.dateKey,
  testament: l.testament, created_date: l.created_date, timestamp: l.timestamp,
});

// What the page shows for one person, from their reading (newest first). `truncated` says
// older reading exists that isn't in `logs` (as with the old 2,000-entry cap), so milestones
// are worked out conservatively. `bookLogs`, when given, is the person's complete reading
// of the books they read recently, used for "finished a book".
export function summarizeOne(userId: string, logs: any[], o: { today: string; weekStart: string; since: number; recentFrom: string; grace: Record<string, number>; truncated: boolean; bookLogs?: any[] | null; restDays?: string[] }) {
  const recent = logs.filter((l) => logTime(l) >= o.since || (l.dateKey ?? '') >= o.recentFrom).map(feedLog);
  const milestones: any[] = [];
  const books = o.bookLogs ? bookCompletions(o.bookLogs, false) : bookCompletions(logs, o.truncated);
  books.filter((e) => e.time >= o.since).forEach((e) => milestones.push({ kind: 'book', userId, ...e }));
  streakMilestones(logs, o.truncated).filter((e) => e.time >= o.since).forEach((e) => milestones.push({ kind: 'streak', userId, ...e }));
  const rest = o.restDays ?? [];
  const dates = [...new Set([...logs.map((l) => l.dateKey).filter(Boolean), ...rest])].sort().reverse() as string[];
  const stats = {
    streak: streakWithGrace(dates, o.today, o.grace),
    weekChapters: logs.filter((l) => l.dateKey >= o.weekStart && l.dateKey <= o.today).length,
    readToday: logs.some((l) => l.dateKey === o.today),
    restedToday: rest.includes(o.today),
  };
  return { recent, milestones, stats };
}

// ── Reading history with as few, small lookups as possible ───────────────────────────
// Reading every member's last 2,000 entries one by one made each group open read tens of
// thousands of entries, and busy moments tipped Base44 into refusing requests. Instead:
//  1. One lookup brings the newest 5,000 entries for up to 50 people at once. Everything
//     created after the oldest of those is complete, which for most groups is months.
//  2. Someone is looked up on their own (2,000 entries, as before) only when what they're
//     shown could depend on older reading: a streak, or a streak milestone in the feed,
//     that runs back to where the shared lookup stops.
//  3. "Finished a book" comes from a lookup of just the books people read in the last two
//     weeks (their whole history of those books), for everyone read from the shared lookup
//     and anyone with more than 2,000 entries. So a milestone shows the same in every group,
//     and finishing a book is no longer missed for people with a long history.
// If Base44 doesn't answer these lookups reliably, people are read one by one as before.

const BATCH_LIMIT = 5000;
const DEEP_PARALLEL = 4;
const createdTime = (row: any) => new Date(row?.created_date ?? 0).getTime();
const utcDateKey = (ms: number) => new Date(ms).toISOString().slice(0, 10);

type Known = { rows: any[]; cutoff: number | null }; // newest first; complete after `cutoff` (null: whole history)

export async function readTogether(db: any, ids: string[]): Promise<Map<string, Known> | null> {
  const out = new Map<string, Known>();
  for (const part of chunk(ids, IN_CHUNK)) {
    let rows: any[];
    try {
      rows = await readWithRetry<any[]>(() => db.ReadingLog.filter({ userId: { $in: part } }, '-created_date', BATCH_LIMIT));
    } catch (err) {
      if (statusOf(err) === 429) throw err; // Base44 is busy: don't pile on with the slower way
      return null;
    }
    // An empty answer can't tell "nobody has read yet" from "$in ignored", so that falls back too.
    if (!Array.isArray(rows) || rows.length === 0 || !rows.every((r: any) => part.includes(r?.userId))) return null;
    const cutoff = rows.length >= BATCH_LIMIT ? Math.min(...rows.map(createdTime)) : null;
    const sorted = [...rows].sort((a, b) => createdTime(b) - createdTime(a));
    for (const id of part) out.set(id, { rows: sorted.filter((r) => r.userId === id && (cutoff === null || createdTime(r) > cutoff)), cutoff });
  }
  return out;
}

// Grace in every month from `from` to `to`: the most a streak could possibly stretch.
function graceEveryMonth(from: string, to: string) {
  const out: Record<string, number> = {};
  for (let d = from.substring(0, 7) + '-01'; d <= to; d = addDaysToDateKey(d, 32).substring(0, 7) + '-01') out[d.substring(0, 7)] = GRACE_DAYS_PER_MONTH;
  return out;
}

// True when a streak milestone the feed could show sits on a run of days reaching back to `cutDay`.
function runReachesBack(rows: any[], cutDay: string, since: number) {
  const lastTime = new Map<string, number>();
  rows.forEach((l) => { if (isDateKey(l.dateKey)) lastTime.set(l.dateKey, Math.max(lastTime.get(l.dateKey) ?? -Infinity, logTime(l))); });
  const days = [...lastTime.keys()].sort();
  let start = days[0];
  for (let i = 0; i < days.length; i++) {
    if (i > 0 && addDaysToDateKey(days[i - 1], 1) !== days[i]) start = days[i];
    if ((lastTime.get(days[i]) as number) >= since && addDaysToDateKey(start, -1) <= cutDay) return true;
  }
  return false;
}

/**
 * Whether reading older than `known.cutoff` could change what's shown for this person: the
 * feed window, a streak milestone, or (with `streakGrace`) their streak. Older entries are
 * dated no later than the day after the cutoff (allowing for time zones).
 */
export function needsOlder(known: Known, o: { today: string; since: number; recentFrom: string; feed: boolean; streakGrace: Record<string, number> | null }) {
  if (known.cutoff === null) return false;
  const cutDay = addDaysToDateKey(utcDateKey(known.cutoff), 1);
  if (o.feed && (known.cutoff >= o.since || cutDay >= o.recentFrom || runReachesBack(known.rows, cutDay, o.since))) return true;
  if (o.streakGrace) {
    const dates = [...new Set(known.rows.map((l) => l.dateKey).filter(isDateKey))].sort().reverse() as string[];
    const streak = streakWithGrace(dates, o.today, o.streakGrace);
    // If every day from the cutoff back past the oldest known day had been read, and every
    // month had grace, would it be longer? (Older entries can be dated any day up to cutDay.)
    const oldest = dates.length && dates[dates.length - 1] < cutDay ? dates[dates.length - 1] : cutDay;
    const from = addDaysToDateKey(oldest, -3);
    const older: string[] = [];
    for (let d = from; d <= cutDay; d = addDaysToDateKey(d, 1)) older.push(d);
    const filled = [...new Set([...dates, ...older])].sort().reverse();
    if (streakWithGrace(filled, o.today, graceEveryMonth(from, o.today)) !== streak) return true;
  }
  return false;
}

// Each person's complete reading of the given books. First one lookup per 50 people; if that's
// too big (it fetches every listed book for every listed person), one lookup per book, for just
// the people who read it lately. People whose reading can't be fetched this way are listed in
// `failed`, so the caller reads them another way.
export async function readBooks(db: any, booksById: Map<string, Set<string>>): Promise<{ rows: Map<string, any[]>; failed: Set<string> }> {
  const rows = new Map<string, any[]>();
  const failed = new Set<string>();
  const keep = (id: string, list: any[]) => rows.set(id, [...(rows.get(id) ?? []), ...list.filter((r) => r.userId === id && booksById.get(id)!.has(r.book))]);
  const lookup = async (q: any, ok: (r: any) => boolean) => {
    try {
      const got = await readWithRetry<any[]>(() => db.ReadingLog.filter(q, '-created_date', BATCH_LIMIT));
      // An empty answer can't tell "never read" from "$in ignored": every listed person read these books lately.
      return Array.isArray(got) && got.length > 0 && got.length < BATCH_LIMIT && got.every(ok) ? got : null;
    } catch (err) {
      if (statusOf(err) === 429) throw err; // Base44 is busy: don't pile on
      return null;
    }
  };
  for (const part of chunk([...booksById.keys()], IN_CHUNK)) {
    const books = [...new Set(part.flatMap((id) => [...booksById.get(id)!]))];
    const together = await lookup({ userId: { $in: part }, book: { $in: books } }, (r) => part.includes(r?.userId) && books.includes(r?.book));
    if (together) { part.forEach((id) => keep(id, together)); continue; }
    await runLimited(books.map((book) => async () => {
      const readers = part.filter((id) => booksById.get(id)!.has(book));
      const got = await lookup({ userId: { $in: readers }, book }, (r) => readers.includes(r?.userId) && r?.book === book);
      if (got) readers.forEach((id) => keep(id, got));
      else readers.forEach((id) => failed.add(id));
    }), DEEP_PARALLEL);
  }
  failed.forEach((id) => rows.delete(id));
  // Newest first, in a fixed order whichever lookups answered first, so replies are always the same.
  for (const list of rows.values()) list.sort((a, b) => createdTime(b) - createdTime(a) || String(b.id).localeCompare(String(a.id)));
  return { rows, failed };
}

export type Settled = { logs: any[]; truncated: boolean; bookLogs: any[] | null };

/**
 * Reading for each person: either exactly what the old per-person lookup returned (their
 * newest `cap` entries), or their reading since the shared cutoff when that provably shows
 * the same. `streakGraceOf` gives the grace used for someone's streak (null: no streak shown).
 */
export async function settleReading(db: any, ids: string[], cap: number, o: {
  today: string; since: number; recentFrom: string;
  streakGraceOf: (id: string, known: Map<string, Known>) => Record<string, number> | null;
}): Promise<Map<string, Settled>> {
  const result = new Map<string, Settled>();
  const readOne = async (id: string) => {
    const logs = (await readWithRetry<any[]>(() => db.ReadingLog.filter({ userId: id }, '-created_date', cap))) ?? [];
    result.set(id, { logs, truncated: logs.length >= cap, bookLogs: null });
  };

  const known = ids.length ? await readTogether(db, ids) : new Map<string, Known>();
  const deep: string[] = [];
  const partial: string[] = [];
  if (!known) {
    // Base44 didn't answer the shared lookup reliably: one lookup per person, as before.
    await runLimited(ids.map((id) => () => readOne(id)), PARALLEL);
  } else {
    for (const id of ids) {
      const k = known.get(id)!;
      if (k.cutoff === null || k.rows.length >= cap) {
        const logs = k.rows.slice(0, cap);
        result.set(id, { logs, truncated: logs.length >= cap, bookLogs: null });
      } else if (needsOlder(k, { ...o, feed: true, streakGrace: o.streakGraceOf(id, known) })) deep.push(id);
      else partial.push(id);
    }
    await runLimited(deep.map((id) => () => readOne(id)), DEEP_PARALLEL);
  }

  // "Finished a book" counts every full read-through, so it needs each person's whole history of
  // the books they read lately: for those read from the shared lookup, and for anyone whose
  // reading was cut off at `cap` (else a milestone could show for them in one group and not another).
  const recentBooks = (logs: any[]) => new Set<string>(logs.filter((l) => logTime(l) >= o.since && CHAPTERS_BY_BOOK[l.book]).map((l) => l.book));
  const booksById = new Map<string, Set<string>>();
  for (const id of partial) {
    const books = recentBooks(known!.get(id)!.rows);
    if (books.size) booksById.set(id, books);
    else result.set(id, { logs: known!.get(id)!.rows, truncated: false, bookLogs: [] });
  }
  for (const [id, r] of result) {
    const books = r.truncated ? recentBooks(r.logs) : new Set<string>();
    if (books.size) booksById.set(id, books);
  }
  const books = booksById.size ? await readBooks(db, booksById) : { rows: new Map<string, any[]>(), failed: new Set<string>() };
  const unread: string[] = [];
  for (const id of booksById.keys()) {
    const r = result.get(id);
    if (r) { if (!books.failed.has(id)) r.bookLogs = books.rows.get(id) ?? []; } // else: as before, from their newest `cap`
    else if (books.failed.has(id)) unread.push(id);
    else result.set(id, { logs: known!.get(id)!.rows, truncated: false, bookLogs: books.rows.get(id) ?? [] });
  }
  await runLimited(unread.map((id) => () => readOne(id)), DEEP_PARALLEL);
  return result;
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
  joinMode: joinModeOf(g),
  ownerId: g.ownerId,
  memberIds: g.memberIds ?? [],
  created_date: g.created_date,
});

export const isGroupMember = (g: any, userId: string) => !!userId && (g?.ownerId === userId || (g?.memberIds ?? []).includes(userId));

// Who outside a group may see its preview (names and pictures). Private groups (the default)
// only to someone with its code (in their invite link) or a pending invite; listed groups
// (shown in group search) to anyone. joinGroup applies the same rule.
const LISTED_MODES = ['open', 'request'];
export const joinModeOf = (g: any) => (LISTED_MODES.includes(g?.joinMode) ? g.joinMode : 'private');
export const codeMatches = (g: any, code: unknown) =>
  typeof code === 'string' && !!g?.joinCode && code.trim().toUpperCase() === String(g.joinCode).toUpperCase();

export async function hasInvite(db: any, groupId: string, userId: string) {
  if (!userId) return false;
  const rows: any[] = await readWithRetry(() => db.Notification.filter({ userId, type: 'group_invite', relatedId: groupId }, '-created_date', 1));
  return (rows ?? []).some((n: any) => n?.userId === userId && n?.relatedId === groupId && n?.type === 'group_invite');
}

async function hasAskedToJoin(db: any, groupId: string, userId: string) {
  const rows: any[] = await readWithRetry(() => db.Notification.filter({ type: 'group_join_request', relatedId: groupId }, '-created_date', 500));
  return (rows ?? []).some((n: any) => n?.relatedId === groupId && n?.payload?.requesterId === userId && !n?.payload?.answer);
}

/**
 * Whether someone outside the group may see its preview, and the button they get:
 * 'join' (open group, their code or an invite), 'ask' (ask-to-join group) or 'requested'
 * (they already asked). Null when the group is private to them.
 */
export async function previewAccess(db: any, group: any, userId: string, code: unknown) {
  const mode = joinModeOf(group);
  if (mode === 'open' || codeMatches(group, code)) return { join: 'join' };
  if (userId && (await hasInvite(db, group.id, userId))) return { join: 'join' };
  if (mode === 'request') return { join: (await hasAskedToJoin(db, group.id, userId)) ? 'requested' : 'ask' };
  return null;
}

// Groups made before join codes existed get one the first time a member opens them,
// so their invite links can carry it.
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
async function giveJoinCode(db: any, group: any) {
  for (let i = 0; i < 5; i++) {
    const code = Array.from({ length: 6 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');
    const taken: any[] = await readWithRetry(() => db.Group.filter({ joinCode: code }, '-created_date', 1));
    if ((taken ?? []).some((g: any) => g?.joinCode === code)) continue;
    await db.Group.update(group.id, { joinCode: code });
    // Two members opening the group at once could each save a code: use whichever was kept.
    const [saved]: any[] = await readWithRetry(() => db.Group.filter({ id: group.id }));
    return saved?.joinCode || code;
  }
  return undefined;
}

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
    const access = await previewAccess(db, group, user?.id, body?.code);
    if (!access) return { status: 403, body: { error: 'This group is private', private: true } };
    const rows = await rowsWhereIn(db, 'User', 'id', memberIds);
    const members = memberIds.map((id) => rows.find((u: any) => u.id === id)).filter(Boolean).map(publicMember);
    return {
      status: 200,
      body: { ...(body?.summary ? { format: 'summary-1', milestones: [] } : { graceDays: [] }), preview: true, join: access.join, group: publicGroup(group), members, logs: [] },
    };
  }
  if (!group.joinCode) {
    try { group.joinCode = await giveJoinCode(db, group); } catch { /* next time */ }
  }
  if (memberIds.length === 0) return { status: 200, body: { group: noEmail(group), members: [], logs: [], graceDays: [] } };

  // Profiles and wallets in one lookup each.
  const [userRows, walletRows] = await Promise.all([
    rowsWhereIn(db, 'User', 'id', memberIds),
    rowsWhereIn(db, 'UserWallet', 'userId', memberIds),
  ]);
  const walletsByUser = new Map<string, any[]>();
  (walletRows ?? []).forEach((w: any) => walletsByUser.set(w.userId, [...(walletsByUser.get(w.userId) ?? []), w]));

  const members: any[] = [];
  memberIds.forEach((id) => {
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
      restDays: restDaysOf(u),
    });
  });

  if (body?.summary) {
    // Newer app versions: each member's stats and the recent feed, read as lightly as possible.
    const today = isDateKey(body.today) ? body.today : new Date().toISOString().slice(0, 10);
    const weekStart = isDateKey(body.weekStart) ? body.weekStart : today;
    const now = Date.now();
    const since = now - FEED_WINDOW_DAYS * DAY_MS;
    const recentFrom = addDaysToDateKey(today, -FEED_WINDOW_DAYS);
    // Grace months: every month anyone in the group read, plus this month (as the page always did).
    const graceFrom = (lists: Iterable<any[]>) => {
      const months = new Set<string>([today.substring(0, 7)]);
      for (const list of lists) list.forEach((l: any) => { if (isDateKey(l?.dateKey)) months.add(l.dateKey.substring(0, 7)); });
      return Object.fromEntries([...months].map((m) => [m, GRACE_DAYS_PER_MONTH]));
    };
    let sharedGrace: Record<string, number> | null = null;
    const settled = await settleReading(db, memberIds, LOGS_PER_MEMBER, {
      today, since, recentFrom,
      streakGraceOf: (_id, known) => (sharedGrace ??= graceFrom([...known.values()].map((k) => k.rows))),
    });
    const grace = graceFrom([...settled.values()].map((r) => r.logs));

    const recentLogs: any[] = [];
    const milestones: any[] = [];
    const stats: Record<string, any> = {};
    for (const id of memberIds) {
      const r = settled.get(id) ?? { logs: [], truncated: false, bookLogs: null };
      const rest = members.find((m) => m.id === id)?.restDays ?? [];
      const one = summarizeOne(id, r.logs, { today, weekStart, since, recentFrom, grace, truncated: r.truncated, bookLogs: r.bookLogs, restDays: rest });
      recentLogs.push(...one.recent);
      milestones.push(...one.milestones);
      stats[id] = one.stats;
    }
    // Members carry only recent rest days; their streak above used all of them.
    const withStats = members.map((m) => ({ ...m, restDays: (m.restDays ?? []).slice(-14), stats: stats[m.id] ?? { streak: 0, weekChapters: 0, readToday: false, restedToday: false } }));
    return { status: 200, body: { format: 'summary-1', group: noEmail(group), members: withStats, logs: recentLogs, milestones } };
  }

  // Older app versions work streaks out themselves, so they still get full histories.
  const logLists = await runLimited(memberIds.map((id) => () => readWithRetry<any[]>(() => db.ReadingLog.filter({ userId: id }, '-created_date', LOGS_PER_MEMBER))), PARALLEL);
  const logs = logLists.flatMap((list) => (list ?? []).map(noEmail));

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
    console.error('[getGroupData] Error:', statusOf(err) ?? '', (err as Error)?.message);
    // Base44 refused for being busy even after retries: say so, so the app can try again shortly.
    if (statusOf(err) === 429) return Response.json({ error: 'Busy, try again', busy: true }, { status: 503, headers: { 'Retry-After': '2' } });
    return Response.json({ error: 'Could not load the group' }, { status: 500 });
  }
});

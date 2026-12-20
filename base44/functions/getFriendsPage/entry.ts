import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

// Everything the Friends page needs in one call: your friends, pending friend requests,
// your groups, and recent reading for you, your friends and your group members.
// Only the people involved are looked up; nothing app-wide is downloaded.
// Returns the same data the page used to collect with many separate requests.

const FEED_LOGS_PER_PERSON = 500;   // same as before for the activity feed
const STREAK_LOGS_PER_FRIEND = 2000; // a friend's streak looks further back
const PARALLEL = 8;                  // lookups in flight at once, to stay under Base44's rate limit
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

const chunk = <T,>(list: T[], size: number) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, i * size + size));
const timeOf = (row: any) => new Date(row?.created_date ?? 0).getTime();
const isMemberOf = (g: any, id: string) => g?.ownerId === id || (g?.memberIds ?? []).includes(id);

// ── Summaries (app versions that send `summary: true`) ──────────────────────────────
// Instead of full reading histories, the page gets what it shows: each friend's streak,
// the last couple of weeks of reading, and the milestones for the activity feed.
// These helpers are the same as in getGroupData (Base44 functions can't share files).
// The rules are copies of the app's own (src/components/trackers/deriveStats.jsx and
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

/**
 * The groups someone belongs to (as owner or member), newest first. Asks only for their groups;
 * if Base44 can't answer that reliably, falls back to scanning the group list as before.
 */
export async function groupsOf(db: any, userId: string) {
  try {
    const [asMember, asOwner] = await Promise.all([
      readWithRetry(() => db.Group.filter({ memberIds: userId }, '-created_date', 1000)),
      readWithRetry(() => db.Group.filter({ ownerId: userId }, '-created_date', 1000)),
    ]);
    const memberOf = (asMember ?? []).filter((g: any) => isMemberOf(g, userId));
    const owned = (asOwner ?? []).filter((g: any) => g?.ownerId === userId);
    // Owners are always members too, so every owned group must show up in the member answer.
    const consistent = memberOf.length > 0 && owned.every((g: any) => memberOf.some((m: any) => m.id === g.id));
    if (consistent) {
      const byId = new Map<string, any>();
      [...memberOf, ...owned].forEach((g: any) => byId.set(g.id, g));
      return [...byId.values()].sort((a, b) => timeOf(b) - timeOf(a));
    }
  } catch {
    /* fall back below */
  }
  const all = await readWithRetry(() => db.Group.filter({}, '-created_date', 1000));
  return (all ?? []).filter((g: any) => isMemberOf(g, userId));
}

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

// Checked Rest & Reflect days ('YYYY-MM-DD') on a user record: they count toward the
// streak like a reading day and never use a grace day.
const restDaysOf = (u: any): string[] => (Array.isArray(u?.restDays)
  ? u.restDays.filter((d: unknown) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d))
  : []);

// Public profile fields for friends and group members (never their email).
const publicProfile = (u: any, wallet: any) => ({
  id: u.id,
  full_name: nameOf(u),
  displayName: u.displayName,
  spendableXp: wallet?.spendableXp ?? 0,
  avatarType: u.avatarType,
  avatarPhotoUrl: u.avatarPhotoUrl,
  avatarEmoji: u.avatarEmoji,
  avatarDefaultId: u.avatarDefaultId,
  cheersSent: u.cheersSent ?? 0,
  cheerRecipients: u.cheerRecipients ?? 0,
  challengeAttempts: u.challengeAttempts ?? 0,
  challengePerfects: u.challengePerfects ?? 0,
  statsSharedCount: u.statsSharedCount ?? 0,
  statsReceivedCount: u.statsReceivedCount ?? 0,
  // Recent rest days, so "read today" can show who rested.
  restDays: restDaysOf(u).slice(-14),
});

export async function handleGetFriendsPage(base44: any, user: any, body: any = {}) {
  const db = base44.asServiceRole.entities;
  const me = user.id;

  const [sent, received, pending, groups] = await Promise.all([
    readWithRetry(() => db.Friendship.filter({ user1Id: me, status: 'accepted' })),
    readWithRetry(() => db.Friendship.filter({ user2Id: me, status: 'accepted' })),
    readWithRetry(() => db.Friendship.filter({ user2Id: me, status: 'pending' })),
    groupsOf(db, me),
  ]);

  const friendIds = [...new Set<string>([...sent, ...received].map((f: any) => (f.user1Id === me ? f.user2Id : f.user1Id)).filter(Boolean))];
  const groupMemberIds = groups.flatMap((g: any) => [g.ownerId, ...(g.memberIds ?? [])]);
  const socialIds = [...new Set<string>([...friendIds, ...groupMemberIds])].filter((id) => id && id !== me);
  const requesterIds = pending.map((f: any) => f.requestedById).filter(Boolean);
  const profileIds = [...new Set<string>([me, ...socialIds, ...requesterIds])];
  const friendSet = new Set(friendIds);

  // Profiles and wallets for everyone shown; reading for you and your circle.
  const readerIds = socialIds.length ? [me, ...socialIds] : [];
  const [users, wallets, logLists] = await Promise.all([
    rowsWhereIn(db, 'User', 'id', profileIds),
    rowsWhereIn(db, 'UserWallet', 'userId', profileIds),
    runLimited(readerIds.map((id) => () => readWithRetry(() => db.ReadingLog.filter(
      { userId: id }, '-created_date', friendSet.has(id) ? STREAK_LOGS_PER_FRIEND : FEED_LOGS_PER_PERSON,
    ))), PARALLEL),
  ]);

  // As before: newest accounts first, and the oldest wallet when someone has more than one.
  const walletByUser: Record<string, any> = {};
  [...wallets].sort((a, b) => timeOf(b) - timeOf(a)).forEach((w: any) => { walletByUser[w.userId] = w; });
  const profiles = [...users].sort((a, b) => timeOf(b) - timeOf(a)).map((u: any) => publicProfile(u, walletByUser[u.id]));
  const profileById = Object.fromEntries(profiles.map((p) => [p.id, p]));

  const logs: any[] = [];
  const readDays: Record<string, string[]> = {};
  readerIds.forEach((id, i) => {
    const list: any[] = (logLists[i] as any[]) ?? [];
    logs.push(...list.slice(0, FEED_LOGS_PER_PERSON).map(noEmail));
    if (friendSet.has(id)) readDays[id] = [...new Set<string>(list.map((l: any) => l.dateKey).filter(Boolean))];
  });

  const inOrder = (ids: Set<string>) => profiles.filter((p) => ids.has(p.id));

  if (body?.summary && isDateKey(body.today)) {
    const today = body.today as string;
    // The feed is built from the same newest-500 entries per person as before.
    const feedLists: Record<string, any[]> = {};
    readerIds.forEach((id, i) => { feedLists[id] = ((logLists[i] as any[]) ?? []).slice(0, FEED_LOGS_PER_PERSON); });
    const { recentLogs, milestones } = summarizeReading(feedLists, { today, weekStart: today, now: Date.now(), historyCap: FEED_LOGS_PER_PERSON, graceMonths: new Set() });
    // Each friend's streak, from their longer history: grace days in every month they read, and this month.
    const streaks: Record<string, number> = {};
    const restById: Record<string, string[]> = {};
    users.forEach((u: any) => { restById[u.id] = restDaysOf(u); });
    for (const id of friendIds) {
      const days = [...new Set([...(readDays[id] ?? []), ...(restById[id] ?? [])])];
      const graceByMonth: Record<string, number> = { [today.substring(0, 7)]: GRACE_DAYS_PER_MONTH };
      days.forEach((d) => { graceByMonth[d.substring(0, 7)] = GRACE_DAYS_PER_MONTH; });
      streaks[id] = days.length ? streakWithGrace([...days].sort().reverse(), today, graceByMonth) : 0;
    }
    return {
      status: 200,
      body: {
        format: 'summary-1',
        friends: inOrder(friendSet),
        pending: pending.map(noEmail),
        pendingUsers: Object.fromEntries(requesterIds.filter((id: string) => profileById[id]).map((id: string) => [id, profileById[id]])),
        groups: groups.map(noEmail),
        people: socialIds.length ? inOrder(new Set([me, ...socialIds])) : [],
        logs: recentLogs,
        milestones,
        streaks,
      },
    };
  }

  return {
    status: 200,
    body: {
      friends: inOrder(friendSet),
      pending: pending.map(noEmail),
      pendingUsers: Object.fromEntries(requesterIds.filter((id: string) => profileById[id]).map((id: string) => [id, profileById[id]])),
      groups: groups.map(noEmail),
      // Everyone in the activity feed (you, friends and group members), newest accounts first.
      people: socialIds.length ? inOrder(new Set([me, ...socialIds])) : [],
      logs,
      readDays,
    },
  };
}

Deno.serve(async (req) => {
  const base44 = createClientFromRequest(req);
  let user;
  try { user = await base44.auth.me(); } catch { return Response.json({ error: 'Unauthorized' }, { status: 401 }); }
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const input = await req.json().catch(() => ({}));
    const { status, body } = await handleGetFriendsPage(base44, user, input);
    return Response.json(body, { status });
  } catch (err) {
    console.error('[getFriendsPage] Error:', statusOf(err) ?? '', (err as Error)?.message);
    // Base44 refused for being busy even after retries: say so, so the app can try again shortly.
    if (statusOf(err) === 429) return Response.json({ error: 'Busy, try again', busy: true }, { status: 503, headers: { 'Retry-After': '2' } });
    return Response.json({ error: 'Could not load your friends' }, { status: 500 });
  }
});

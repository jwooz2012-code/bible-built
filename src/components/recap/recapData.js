import { BIBLE_BOOKS, TOTAL_CHAPTERS } from '@/components/bible/bibleData';
import { computeBadgeState } from '@/components/badges/badgeEngine';
import { getChallenge, medalRank } from '@/data/challenges';

// "Year in the Word" runs from December 15 through January 31; in January it
// looks back at the year that just ended. The Home card shows Dec 15 – Jan 15.

export function recapYearFor(date = new Date()) {
  const month = date.getMonth();
  if (month === 11 && date.getDate() >= 15) return date.getFullYear();
  if (month === 0) return date.getFullYear() - 1;
  return null;
}

export function showRecapOnHome(date = new Date()) {
  const month = date.getMonth();
  return (month === 11 && date.getDate() >= 15) || (month === 0 && date.getDate() <= 15);
}

export const recapAnnouncementId = (year) => `year-recap-${year}`;

const WEEKDAYS = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];

function weekdayOf(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, m - 1, d).getDay();
}

function nextDateKey(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const next = new Date(y, m - 1, d + 1);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(next.getDate()).padStart(2, '0')}`;
}

function longestRun(sortedDateKeys) {
  let best = 0;
  let run = 0;
  let prev = null;
  for (const key of sortedDateKeys) {
    run = prev && nextDateKey(prev) === key ? run + 1 : 1;
    best = Math.max(best, run);
    prev = key;
  }
  return best;
}

const inYear = (value, year) => typeof value === 'string' && value.startsWith(`${year}-`);
const markDate = (m) => m.createdAt || m.created_date || m.updatedAt || '';
const attemptDate = (a) => a.completedAt || a.created_date || '';

/**
 * Everything the recap shows, from data the app already loads.
 * logs: all reading logs; marks: all verse marks; attempts: all challenge attempts.
 */
export function computeRecap({ logs = [], marks = [], attempts = [], user = null, year }) {
  const yearLogs = logs.filter((l) => inYear(l.dateKey, year));

  // Unique chapters, matching the Stats page.
  const chapterIds = new Set(yearLogs.map((l) => l.chapterId || `${l.bookIndex}-${l.chapter}`));
  const chapters = chapterIds.size;

  const dateKeys = [...new Set(yearLogs.map((l) => l.dateKey))].sort();
  const daysRead = dateKeys.length;
  const longestStreak = longestRun(dateKeys);

  // Chapters read per book this year (unique), for top book and finished books.
  const perBook = new Map();
  for (const l of yearLogs) {
    if (!perBook.has(l.bookIndex)) perBook.set(l.bookIndex, new Set());
    perBook.get(l.bookIndex).add(l.chapter);
  }
  const booksFinished = [...perBook.entries()]
    .filter(([index, set]) => BIBLE_BOOKS[index] && set.size >= BIBLE_BOOKS[index].chapters)
    .map(([index]) => BIBLE_BOOKS[index].name);
  // Bible order for finished books.
  booksFinished.sort((a, b) => BIBLE_BOOKS.findIndex((x) => x.name === a) - BIBLE_BOOKS.findIndex((x) => x.name === b));

  let topBook = null;
  for (const [index, set] of perBook.entries()) {
    if (!BIBLE_BOOKS[index]) continue;
    if (!topBook || set.size > topBook.chapters) topBook = { name: BIBLE_BOOKS[index].name, chapters: set.size };
  }

  const weekdayCounts = Array(7).fill(0);
  for (const key of dateKeys) weekdayCounts[weekdayOf(key)]++;
  const bestWeekday = daysRead > 0 ? weekdayCounts.indexOf(Math.max(...weekdayCounts)) : null;

  // Highlights and notes made this year; feature the most recent highlight.
  const yearMarks = marks.filter((m) => inYear(markDate(m), year));
  const highlights = yearMarks.filter((m) => m.kind === 'highlight');
  const notes = yearMarks.filter((m) => m.kind === 'note');
  const featured = [...highlights].sort((a, b) => (markDate(b) > markDate(a) ? 1 : -1))[0] || null;

  // Reading badges first earned this year: earned with this year's reading, not before it.
  const throughYear = logs.filter((l) => l.dateKey && l.dateKey <= `${year}-12-31`);
  const beforeYear = logs.filter((l) => l.dateKey && l.dateKey < `${year}-01-01`);
  let badges = [];
  try {
    const after = computeBadgeState(throughYear, user);
    const before = new Set(computeBadgeState(beforeYear, user).earnedBadgeIds);
    badges = after.badges.filter((b) => b.achieved && !before.has(b.id)).map((b) => b.title);
  } catch {
    badges = [];
  }

  // Best medal per challenge won this year.
  const bestMedal = new Map();
  for (const a of attempts) {
    if (!a.medal || !inYear(attemptDate(a), year)) continue;
    const current = bestMedal.get(a.challengeId);
    if (!current || medalRank(a.medal) > medalRank(current)) bestMedal.set(a.challengeId, a.medal);
  }
  const medals = [...bestMedal.entries()]
    .map(([challengeId, medal]) => ({ medal, book: getChallenge(challengeId)?.book || challengeId }))
    .sort((a, b) => medalRank(b.medal) - medalRank(a.medal));

  return {
    year,
    chapters,
    daysRead,
    longestStreak,
    percentOfBible: Math.round((chapters / TOTAL_CHAPTERS) * 100), // 0 with chapters > 0 means "less than 1%"
    booksFinished,
    topBook,
    favoriteDay: bestWeekday === null ? null : WEEKDAYS[bestWeekday],
    highlightCount: highlights.length,
    noteCount: notes.length,
    featuredHighlight: featured,
    badges,
    medals,
  };
}

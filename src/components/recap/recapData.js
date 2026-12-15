import { BIBLE_BOOKS, TOTAL_CHAPTERS } from '@/components/bible/bibleData';
import { computeBadgeState } from '@/components/badges/badgeEngine';
import { getChallenge, medalRank } from '@/data/challenges';
import { BOOK_TO_SECTION } from '@/components/bible/bibleSections';
import { getVerseCount } from '@/utils/verseCount';

// "Year in the Word" runs from December 15 through January 31; in January it
// looks back at the year that just ended. Its entry card shows on Home for the
// first few days (Dec 15–18), and on Profile and Stats from Dec 15 through Jan 7.
// After that the recap page still opens from a saved or shared link.

export function recapYearFor(date = new Date()) {
  const month = date.getMonth();
  if (month === 11 && date.getDate() >= 15) return date.getFullYear();
  if (month === 0) return date.getFullYear() - 1;
  return null;
}

const HOME_LAST_DAY = 18; // December
const ENTRY_LAST_DAY = 7; // January

export function showRecapOnHome(date = new Date()) {
  return date.getMonth() === 11 && date.getDate() >= 15 && date.getDate() <= HOME_LAST_DAY;
}

// Profile and Stats: Dec 15 through Jan 7.
export function showRecapEntry(date = new Date()) {
  const month = date.getMonth();
  return (month === 11 && date.getDate() >= 15) || (month === 0 && date.getDate() <= ENTRY_LAST_DAY);
}

export const recapAnnouncementId = (year) => `year-recap-${year}`;

const WEEKDAYS = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
// A relaxed reading pace: about 9 seconds a KJV verse, so an average chapter (~26 verses) is ~4 minutes.
const SECONDS_PER_VERSE = 9;
// The KJV has about 783,000 words in 31,102 verses: roughly 25 words a verse.
const WORDS_PER_VERSE = 783137 / 31102;

// A friendly round number: 2,820 → 2,800; 314,436 → 314,000.
function roundWords(n) {
  const step = n >= 10000 ? 1000 : n >= 1000 ? 100 : 10;
  return Math.max(step, Math.round(n / step) * step);
}

// "That's like reading …": the biggest of these a reader's year reaches.
const COMPARISONS = [
  [1189, 'the entire Bible'],
  [929, 'the whole Old Testament'],
  [260, 'the whole New Testament'],
  [150, 'all 150 Psalms'],
  [89, 'all four Gospels'],
  [50, 'the book of Genesis'],
  [28, 'the book of Acts'],
  [16, 'the Gospel of Mark'],
  [5, 'the book of James'],
];

export function comparisonFor(reads) {
  const match = COMPARISONS.find(([size]) => reads >= size);
  if (!match) return null;
  const [size, label] = match;
  const times = Math.floor(reads / size);
  return { label, times };
}

// A fun, real-world way to picture the time someone spent reading. The facts
// get bigger as the time goes up; past 72 hours the fact counts whole days.
// Thresholds are in minutes and sit a little past each real figure so the
// "longer than" claims stay true.
const TIME_FACTS = [
  [3600, "That's almost ", 'the whole Bible read aloud', ', which takes about 75 hours. 🎧'],
  [3120, "That's longer than ", 'the train ride from Chicago to San Francisco', '. 🚂'],
  [2460, "That's about the time it takes to ", 'drive from New York to Los Angeles', '. 🚗'],
  [1800, "That's longer than ", "Mary and Joseph's walk from Nazareth to Bethlehem", ', about 90 miles. 🫏'],
  [1440, "That's ", 'a full day and night', ' in the Word. ☀️🌙'],
  [1200, "That's longer than ", "the world's longest nonstop flight", '. 🌏'],
  [720, "That's like reading from ", 'sunrise to sunset', '. 🌅'],
  [480, "That's ", "a full night's sleep", '. Except you were wide awake. 😴'],
  [390, "That's longer than ", 'a flight from New York to Los Angeles', '. ✈️'],
  [210, "That's longer than ", 'a flight from New York to Miami', '. 🌴'],
  [150, "That's longer than ", 'walking the road to Emmaus', ', about 7 miles. 🚶'],
  [125, "That's longer than ", 'the fastest marathon ever run', '. 🏃'],
  [90, "That's as long as ", 'a movie', '. Popcorn optional. 🍿'],
  [48, "That's longer than ", 'a full NBA game clock', '. 🏀'],
  [30, "That's longer than ", 'a lunch break', '. 🥪'],
];

// Returns { before, bold, after } so the key phrase can be bolded, or null under 30 minutes.
export function timeFactFor(minutes) {
  if (!(minutes >= 30)) return null;
  if (minutes >= 72 * 60) {
    const days = Math.floor(minutes / 1440);
    if (days === 3) return { before: "That's ", bold: '3 full days', after: ', as long as Jonah spent inside the whale. 🐋' };
    return { before: "That's ", bold: `${days} full days`, after: ' in the Word, longer than the whole Bible read aloud. 📅' };
  }
  const [, before, bold, after] = TIME_FACTS.find(([min]) => minutes >= min);
  return { before, bold, after };
}

// "You read like…": a Bible character for how someone read this year, with a
// title, a line, a playful aside and a verse (KJV).
const PERSONALITIES = {
  faithful: {
    key: 'faithful', emoji: '🦁', name: 'Daniel', title: 'The Faithful One',
    line: 'You showed up day after day, like Daniel, who prayed three times a day no matter what.',
    fun: 'Lions optional. 🦁',
    verse: '…he kneeled upon his knees three times a day, and prayed, and gave thanks before his God, as he did aforetime.', ref: 'Daniel 6:10',
  },
  explorer: {
    key: 'explorer', emoji: '🧭', name: 'Paul', title: 'The Explorer',
    line: 'Like Paul on his missionary journeys, you went all over Scripture this year.',
    fun: 'Paul was shipwrecked three times. Hopefully your year went smoother. ⛵',
    verse: 'All scripture is given by inspiration of God, and is profitable…', ref: '2 Timothy 3:16',
  },
  worshiper: {
    key: 'worshiper', emoji: '🎶', name: 'David', title: 'The Worshiper',
    line: 'Like David with his harp, the Psalms were your song this year.',
    fun: 'Giant-slaying optional. 🪨',
    verse: 'I will bless the LORD at all times: his praise shall continually be in my mouth.', ref: 'Psalm 34:1',
  },
  wisdom: {
    key: 'wisdom', emoji: '👑', name: 'Solomon', title: 'The Wisdom Seeker',
    line: 'Like Solomon, you asked for wisdom and kept digging for more.',
    fun: 'Solomon spoke 3,000 proverbs. You read a good few of them. 📜',
    verse: 'For the LORD giveth wisdom: out of his mouth cometh knowledge and understanding.', ref: 'Proverbs 2:6',
  },
  listener: {
    key: 'listener', emoji: '🕊️', name: 'Mary of Bethany', title: 'The Listener',
    line: 'Like Mary, who sat at the feet of Jesus, you spent your year close to Him.',
    fun: 'Martha says the dishes can wait. 🍽️',
    verse: 'But one thing is needful: and Mary hath chosen that good part, which shall not be taken away from her.', ref: 'Luke 10:42',
  },
  trailblazer: {
    key: 'trailblazer', emoji: '⛰️', name: 'Moses', title: 'The Trailblazer',
    line: 'Like Moses, you went up the mountain and into the very foundations of the Word.',
    fun: 'Forty years in the wilderness? You covered it in one. 🏜️',
    verse: 'And these words, which I command thee this day, shall be in thine heart.', ref: 'Deuteronomy 6:6',
  },
  chronicler: {
    key: 'chronicler', emoji: '📜', name: 'Ezra', title: 'The Chronicler',
    line: "Like Ezra the scribe, you set your heart on the story of God's people.",
    fun: 'You met more kings this year than most people meet in a lifetime. 👑',
    verse: 'For Ezra had prepared his heart to seek the law of the LORD, and to do it…', ref: 'Ezra 7:10',
  },
  messenger: {
    key: 'messenger', emoji: '🔥', name: 'Isaiah', title: 'The Messenger',
    line: "You listened closely to the prophets. When God called, you said, 'Here am I.'",
    fun: 'No burning coal required. 🔥',
    verse: 'Whom shall I send, and who will go for us? Then said I, Here am I; send me.', ref: 'Isaiah 6:8',
  },
  secondChance: {
    key: 'secondChance', emoji: '🐋', name: 'Jonah', title: 'The Second-Chancer',
    line: "You spent your year with the short but mighty prophets, and found God's mercy bigger than any fish.",
    fun: 'A whale of a year. Three days in a fish not included. 🐋',
    verse: '…thou art a gracious God, and merciful, slow to anger, and of great kindness…', ref: 'Jonah 4:2',
  },
  witness: {
    key: 'witness', emoji: '🎣', name: 'Peter', title: 'The Witness',
    line: 'Like Peter at Pentecost, you watched the early church catch fire.',
    fun: 'From fisherman to fisher of men. 🎣',
    verse: 'Ye shall be witnesses unto me… unto the uttermost part of the earth.', ref: 'Acts 1:8',
  },
  student: {
    key: 'student', emoji: '✉️', name: 'Timothy', title: 'The Letter Reader',
    line: 'Like Timothy, you learned from the letters to the early church.',
    fun: "You've got mail… from Paul. ✉️",
    verse: 'Study to shew thyself approved unto God, a workman that needeth not to be ashamed, rightly dividing the word of truth.', ref: '2 Timothy 2:15',
  },
  visionary: {
    key: 'visionary', emoji: '🌅', name: 'John', title: 'The Visionary',
    line: 'Like John on Patmos, you read all the way to the end of the story.',
    fun: 'Spoiler: God wins. 🏆',
    verse: 'And he that sat upon the throne said, Behold, I make all things new.', ref: 'Revelation 21:5',
  },
  builder: {
    key: 'builder', emoji: '🧱', name: 'Nehemiah', title: 'The Builder',
    line: 'Like Nehemiah rebuilding the wall, you built something that lasts, one chapter at a time.',
    fun: 'Nehemiah finished the wall in 52 days. You kept building all year. 🧱',
    verse: 'So built we the wall… for the people had a mind to work.', ref: 'Nehemiah 4:6',
  },
};

const SECTION_PERSONALITY = {
  Law: 'trailblazer',
  History: 'chronicler',
  'Major Prophets': 'messenger',
  'Minor Prophets': 'secondChance',
  Gospels: 'listener',
  Acts: 'witness',
  'Pauline Epistles': 'student',
  'General Epistles': 'student',
  Revelation: 'visionary',
};

function personalityFor({ chapters, longestStreak, booksTouched, sectionCounts, topBook }) {
  if (chapters < 3) return null;
  if (longestStreak >= 60) return PERSONALITIES.faithful;
  if (booksTouched >= 20) return PERSONALITIES.explorer;
  const [topSection, topCount] = Object.entries(sectionCounts).sort((a, b) => b[1] - a[1])[0] || [];
  if (topSection && topCount / chapters >= 0.4) {
    if (topSection === 'Poetry/Wisdom') return topBook?.name === 'Proverbs' || topBook?.name === 'Ecclesiastes' ? PERSONALITIES.wisdom : PERSONALITIES.worshiper;
    if (SECTION_PERSONALITY[topSection]) return PERSONALITIES[SECTION_PERSONALITY[topSection]];
  }
  if (longestStreak >= 21) return PERSONALITIES.faithful;
  if (booksTouched >= 10) return PERSONALITIES.explorer;
  return PERSONALITIES.builder;
}

// When in the day someone reads. Uses the moment each reading was saved (created_date),
// only on days it was saved the same day it was read: a past day filled in on the
// Calendar is stamped at noon, so it would wrongly look like afternoon reading.
// Each day counts once (its first reading), so marking a whole book at once doesn't
// tip the balance. Needs at least five such days to say anything.
const TIMES_OF_DAY = [
  { key: 'morning', label: 'in the morning', emoji: '☀️', nickname: 'an early riser', test: (h) => h >= 4 && h < 12 },
  { key: 'afternoon', label: 'in the afternoon', emoji: '🌤️', nickname: 'an afternoon reader', test: (h) => h >= 12 && h < 17 },
  { key: 'evening', label: 'in the evening', emoji: '🌇', nickname: 'an evening reader', test: (h) => h >= 17 && h < 21 },
  { key: 'night', label: 'at night', emoji: '🌙', nickname: 'a night owl', test: (h) => h >= 21 || h < 4 },
];

const localDateKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// Base44 sends created_date in UTC, sometimes without the "Z"; read it as UTC either way.
function savedAt(log) {
  const raw = log.created_date;
  if (typeof raw !== 'string' || !raw) return null;
  const at = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(raw) ? raw : `${raw}Z`);
  return Number.isNaN(at.getTime()) ? null : at;
}

function timeOfDayOf(yearLogs) {
  const firstByDay = new Map();
  for (const l of yearLogs) {
    const at = savedAt(l);
    if (!at || localDateKey(at) !== l.dateKey) continue;
    const prev = firstByDay.get(l.dateKey);
    if (!prev || at < prev) firstByDay.set(l.dateKey, at);
  }
  if (firstByDay.size < 5) return null;
  const counts = Object.fromEntries(TIMES_OF_DAY.map((t) => [t.key, 0]));
  for (const at of firstByDay.values()) counts[TIMES_OF_DAY.find((t) => t.test(at.getHours())).key]++;
  const best = TIMES_OF_DAY.reduce((a, b) => (counts[b.key] > counts[a.key] ? b : a));
  const { test, ...slot } = best; // eslint-disable-line no-unused-vars
  return { ...slot, share: Math.round((counts[best.key] / firstByDay.size) * 100) };
}

// A warm, doable goal for next year from this year's pace.
// Each goal is skipped for someone who already finished it this year.
const GOALS = [
  [1189, 'the whole Bible', () => false],
  [260, 'the New Testament', () => false],
  [150, 'all 150 Psalms', (done) => done.has('Psalms')],
  [89, 'all four Gospels', (done) => ['Matthew', 'Mark', 'Luke', 'John'].every((b) => done.has(b))],
];

export function nextYearGoal({ chapters, year, booksFinished = [], today = new Date() }) {
  const start = new Date(year, 0, 1);
  const end = today.getFullYear() === year ? today : new Date(year, 11, 31);
  const weeks = Math.max(1, (end - start) / (7 * 86400000));
  const pace = chapters / weeks;
  let perWeek = Math.max(2, Math.ceil(pace));
  const done = new Set(booksFinished);
  const options = GOALS.filter(([, , finished]) => !finished(done));
  let [size, label] = options.find(([g]) => g / perWeek <= 50) || [];
  if (!size) {
    // Nothing fits this pace: aim for the smallest one left, at a pace that fits it in the year.
    [size, label] = options[options.length - 1];
    perWeek = Math.ceil(size / 48);
  }
  const weeksNeeded = Math.ceil(size / perWeek);
  const finish = new Date(year + 1, 0, 1 + weeksNeeded * 7);
  return {
    perWeek,
    label,
    byMonth: MONTHS[Math.min(finish.getMonth(), 11)],
    nextYear: year + 1,
  };
}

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

  // Every read counts here, rereads included.
  const reads = yearLogs.length;
  const readsPerChapter = new Map();
  for (const l of yearLogs) {
    const id = l.chapterId || `${l.bookIndex}-${l.chapter}`;
    readsPerChapter.set(id, (readsPerChapter.get(id) || 0) + 1);
  }
  const rereadChapters = [...readsPerChapter.values()].filter((n) => n > 1).length;

  // The chapter they came back to most (only once something was read at least twice).
  let mostRead = null;
  for (const l of yearLogs) {
    const id = l.chapterId || `${l.bookIndex}-${l.chapter}`;
    const times = readsPerChapter.get(id);
    if (times >= 2 && BIBLE_BOOKS[l.bookIndex] && (!mostRead || times > mostRead.times)) {
      const name = BIBLE_BOOKS[l.bookIndex].name;
      mostRead = { label: `${name === 'Psalms' ? 'Psalm' : name} ${l.chapter}`, times };
    }
  }

  // The day with the most chapters (worth a mention from 3 up).
  const perDay = new Map();
  for (const l of yearLogs) perDay.set(l.dateKey, (perDay.get(l.dateKey) || 0) + 1);
  let biggestDay = null;
  for (const [dateKey, count] of perDay) {
    if (count >= 3 && (!biggestDay || count > biggestDay.reads || (count === biggestDay.reads && dateKey < biggestDay.dateKey))) {
      biggestDay = { dateKey, reads: count };
    }
  }

  // Compared with the year before: only celebrated when it went up.
  const lastYearReads = logs.filter((l) => inYear(l.dateKey, year - 1)).length;
  const readBefore = logs.some((l) => l.dateKey && l.dateKey < `${year}-01-01`);
  const growthPercent = lastYearReads > 0 && reads > lastYearReads
    ? Math.round(((reads - lastYearReads) / lastYearReads) * 100)
    : null;

  // Old vs New Testament, by every chapter read.
  const otReads = yearLogs.filter((l) => (BIBLE_BOOKS[l.bookIndex]?.testament ?? l.testament) === 'OT').length;
  const otPercent = reads > 0 ? Math.round((otReads / reads) * 100) : 0;

  // Verses read, rereads included, from each chapter's real length; reading time follows from it.
  let verses = 0;
  for (const l of yearLogs) verses += getVerseCount(BIBLE_BOOKS[l.bookIndex]?.name ?? l.book, Number(l.chapter));
  const minutes = Math.round((verses * SECONDS_PER_VERSE) / 60);
  const minutesPerDay = daysRead > 0 ? Math.max(1, Math.round(minutes / daysRead)) : 0;

  const monthCounts = Array(12).fill(0);
  for (const l of yearLogs) monthCounts[Number(l.dateKey.slice(5, 7)) - 1]++;
  const bestMonthIndex = monthCounts.indexOf(Math.max(...monthCounts));

  // The first chapter read this year (earliest day, then earliest saved).
  const stampOf = (l) => l.created_date || l.timestamp || '';
  const first = [...yearLogs].sort((a, b) => (a.dateKey === b.dateKey ? (stampOf(a) < stampOf(b) ? -1 : 1) : a.dateKey < b.dateKey ? -1 : 1))[0] || null;
  const firstRead = first && BIBLE_BOOKS[first.bookIndex]
    ? { book: BIBLE_BOOKS[first.bookIndex].name, chapter: first.chapter, dateKey: first.dateKey }
    : null;

  // Unique chapters per section of the Bible, for the reading personality.
  const sectionCounts = {};
  for (const [index, set] of perBook.entries()) {
    const section = BIBLE_BOOKS[index] && BOOK_TO_SECTION[BIBLE_BOOKS[index].name];
    if (section) sectionCounts[section] = (sectionCounts[section] || 0) + set.size;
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
    chapters, // different chapters: for "% of the Bible", books finished and the personality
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
    reads, // every chapter read, rereads included: the headline count
    rereadChapters,
    verses,
    words: verses > 0 ? roundWords(verses * WORDS_PER_VERSE) : 0,
    mostRead,
    biggestDay,
    // Under 10 chapters last year, a big percentage or multiple would look silly: "way up" instead.
    growth: growthPercent !== null && growthPercent >= 5
      ? { percent: growthPercent, lastYear: year - 1, small: lastYearReads < 10 }
      : null,
    firstYear: !readBefore,
    testamentSplit: reads > 0 ? { ot: otPercent, nt: 100 - otPercent } : null,
    minutes,
    minutesPerDay,
    timeFact: timeFactFor(minutes),
    comparison: comparisonFor(reads),
    monthCounts,
    bestMonth: reads > 0 ? { name: MONTHS[bestMonthIndex], index: bestMonthIndex, reads: monthCounts[bestMonthIndex] } : null,
    firstRead,
    booksTouched: perBook.size,
    timeOfDay: timeOfDayOf(yearLogs),
    personality: personalityFor({ chapters, longestStreak, booksTouched: perBook.size, sectionCounts, topBook }),
    goal: nextYearGoal({ chapters: reads, year, booksFinished }),
  };
}

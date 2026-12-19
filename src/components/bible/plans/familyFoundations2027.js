import { BIBLE_BOOKS, generateChapterId } from '@/components/bible/bibleData';

// Family Foundations · "2027 – A Year to HEAR From God".
// A calendar-dated plan: everyone reads the same chapter on the same day.
// Each chapter gets a Mon/Tue, Wed/Thu or Fri/Sat pair and is read once each day.
// Sundays are a day of rest. It starts Fri–Sat Jan 1–2 with Acts 18 and ends
// with Revelation 22 read twice on Dec 31. The schedule is built from that rule
// (checked against the printed sheet) so there are no typing mistakes.

export const FF_THEME_KEY = 'FAMILY_FOUNDATIONS_2027';
export const FF_PLAN_NAME = 'Family Foundations 2027';
export const FF_START = '2027-01-01';
export const FF_END = '2027-12-31';

export const HEAR_STEPS = [
  { letter: 'H', word: 'Highlight', line: 'Highlight a verse or two.' },
  { letter: 'E', word: 'Explain', line: 'Explain what it means.' },
  { letter: 'A', word: 'Apply', line: 'Apply the verse to your life.' },
  { letter: 'R', word: 'Respond', line: 'Respond in prayer or action.' },
];

export const REST_VERSE = {
  text: 'Come unto me, all ye that labour and are heavy laden, and I will give you rest.',
  ref: 'Matthew 11:28',
};

export const isFamilyFoundationsPlan = (plan) =>
  plan?.scope === 'CUSTOM' && plan?.name === FF_PLAN_NAME;

const BOOK_RUNS = [
  ['Acts', 18, 28], ['Romans', 1, 16], ['1 Corinthians', 1, 16], ['2 Corinthians', 1, 13],
  ['Galatians', 1, 6], ['Ephesians', 1, 6], ['Philippians', 1, 4], ['Colossians', 1, 4],
  ['1 Thessalonians', 1, 5], ['2 Thessalonians', 1, 3], ['1 Timothy', 1, 6], ['2 Timothy', 1, 4],
  ['Titus', 1, 3], ['Philemon', 1, 1], ['Hebrews', 1, 13], ['James', 1, 5], ['1 Peter', 1, 5],
  ['2 Peter', 1, 3], ['1 John', 1, 5], ['2 John', 1, 1], ['3 John', 1, 1], ['Jude', 1, 1],
  ['Revelation', 1, 22],
];

// Christmas week steps out of Revelation for the birth of Jesus.
const CHRISTMAS = {
  '2027-12-20': ['Matthew', 2],
  '2027-12-22': ['Luke', 1],
  '2027-12-24': ['Luke', 2],
};

// Date keys are built in UTC so daylight-saving changes can't shift a day.
const keyOf = (d) => d.toISOString().slice(0, 10);
const utc = (key) => new Date(`${key}T00:00:00Z`);
export const weekdayOf = (key) => utc(key).getUTCDay(); // 0 = Sunday
export const stepKey = (key, days) => {
  const d = utc(key);
  d.setUTCDate(d.getUTCDate() + days);
  return keyOf(d);
};

const chapterFor = (bookName, chapter) => {
  const book = BIBLE_BOOKS.find((b) => b.name === bookName);
  return book
    ? { book: book.name, bookName: book.name, bookIndex: book.index, chapter, chapterId: generateChapterId(book.index, chapter), testament: book.testament }
    : null;
};

let cachedDays = null;

// Every reading day, in order: { date, chapter info, read (1 or 2), need }.
// `need` is how many reads that day asks for (2 only on Dec 31).
export function familyFoundationsDays() {
  if (cachedDays) return cachedDays;
  const chapters = [];
  for (const [book, from, to] of BOOK_RUNS) for (let c = from; c <= to; c++) chapters.push([book, c]);

  const days = [];
  let next = 0;
  let key = FF_START;
  while (key <= FF_END) {
    const wd = weekdayOf(key);
    if (wd === 1 || wd === 3 || wd === 5) {
      const [book, chapter] = CHRISTMAS[key] || chapters[next++];
      const info = chapterFor(book, chapter);
      const second = stepKey(key, 1);
      if (second > FF_END) {
        days.push({ date: key, ...info, read: 1, need: 2 }); // Dec 31: read it twice
      } else {
        days.push({ date: key, ...info, read: 1, need: 1 });
        days.push({ date: second, ...info, read: 2, need: 1 });
      }
      key = stepKey(key, 2);
    } else {
      key = stepKey(key, 1);
    }
  }
  cachedDays = days;
  return days;
}

export const familyFoundationsDay = (dateKey) =>
  familyFoundationsDays().find((d) => d.date === dateKey) || null;

// The records a new plan saves: one per reading day (Sundays have none).
export const familyFoundationsPlanDays = () =>
  familyFoundationsDays().map((d) => ({ date: d.date, assignments: [{ bookName: d.bookName, chapter: d.chapter }] }));

// How many reads each plan day has, from the person's reading logs.
// Reads on a day go to that day first. Any other reads of the chapter (catching up
// later, or reading up to a week ahead) fill that chapter's earliest unfinished day.
// Returns Map(date -> { got, need, done }).
export function familyFoundationsProgress(logs = []) {
  const days = familyFoundationsDays();
  const byChapter = new Map();
  for (const d of days) {
    if (!byChapter.has(d.chapterId)) byChapter.set(d.chapterId, []);
    byChapter.get(d.chapterId).push(d);
  }
  const logsByChapter = new Map();
  for (const log of logs) {
    if (!byChapter.has(log.chapterId) || !log.dateKey) continue;
    if (!logsByChapter.has(log.chapterId)) logsByChapter.set(log.chapterId, []);
    logsByChapter.get(log.chapterId).push(log.dateKey);
  }

  const result = new Map();
  for (const [chapterId, chDays] of byChapter) {
    const dates = logsByChapter.get(chapterId) || [];
    const earliest = stepKey(chDays[0].date, -7);
    const got = chDays.map((d) => Math.min(d.need, dates.filter((k) => k === d.date).length));
    const dayDates = new Set(chDays.map((d) => d.date));
    let spare = dates.filter((k) => k >= earliest && !dayDates.has(k)).length;
    chDays.forEach((d) => {
      const extra = dates.filter((k) => k === d.date).length - d.need;
      if (extra > 0) spare += extra;
    });
    chDays.forEach((d, i) => {
      const fill = Math.min(spare, d.need - got[i]);
      got[i] += fill;
      spare -= fill;
      result.set(d.date, { got: got[i], need: d.need, done: got[i] >= d.need });
    });
  }
  return result;
}

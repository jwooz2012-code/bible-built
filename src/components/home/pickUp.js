import { BIBLE_BOOKS } from '@/components/bible/bibleData';
import { listResumeSpots } from '@/components/bible/readerResume';

const logTime = (log) => {
  const t = Date.parse(log?.timestamp || log?.created_date || '');
  return Number.isNaN(t) ? Date.parse(`${log?.dateKey || ''}T12:00:00`) || 0 : t;
};

// Where "Pick up where you left off" on Home should open the reader:
// - a chapter they started in the reader after their last logged read (at that verse), or
// - the chapter after the one they last logged (at a saved verse, if they had started it).
// Returns { book, chapter, verse } (verse may be null), or null when there's nothing to pick up.
// Reads only data already on the phone (their loaded logs and the reader's saved spots).
export function getPickUpTarget(logs = []) {
  let last = null;
  let lastAt = -1;
  for (const log of logs) {
    const at = logTime(log);
    if (at > lastAt && Number.isInteger(log?.bookIndex) && Number.isInteger(log?.chapter)) { last = log; lastAt = at; }
  }

  const spots = listResumeSpots();
  const started = spots.find((s) => s.at > lastAt && BIBLE_BOOKS[s.bookIndex]);
  if (started) {
    return { book: BIBLE_BOOKS[started.bookIndex], chapter: started.chapter, verse: started.verse };
  }
  if (!last) return null;

  const book = BIBLE_BOOKS[last.bookIndex];
  if (!book) return null;
  const next = last.chapter < book.chapters
    ? { book, chapter: last.chapter + 1 }
    : BIBLE_BOOKS[book.index + 1] ? { book: BIBLE_BOOKS[book.index + 1], chapter: 1 } : null;
  if (!next) return null;
  const spot = spots.find((s) => s.bookIndex === next.book.index && s.chapter === next.chapter);
  return { ...next, verse: spot?.verse || null };
}

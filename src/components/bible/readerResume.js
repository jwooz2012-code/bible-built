// Pick up where you left off: the verse at the top of the page, per chapter, on this
// device only. Kept small (the most recent chapters) and forgotten after a while.
// Cleared when the chapter is marked read, scrolled back to the top, or read to the end.
const RESUME_KEY = 'bb_reader_resume';
const RESUME_MAX = 30;
const RESUME_TTL_MS = 60 * 24 * 60 * 60 * 1000;
// A returning verse lands this far below the header (room for the "Picking up" note),
// and the verse crossing a line just below that is the one saved, so the spot never drifts.
export const RESUME_LAND_PX = 56;
export const RESUME_LINE_PX = RESUME_LAND_PX + 8;

function readResumeAll() {
  try {
    const all = JSON.parse(localStorage.getItem(RESUME_KEY) || '{}');
    return all && typeof all === 'object' && !Array.isArray(all) ? all : {};
  } catch {
    return {};
  }
}

export function getResumeVerse(chapterId) {
  const entry = readResumeAll()[chapterId];
  if (!entry || !Number.isInteger(entry.v) || entry.v < 2) return null;
  if (!(Date.now() - entry.t < RESUME_TTL_MS)) return null;
  return entry.v;
}

// verse < 2 removes the chapter's entry.
export function setResumeVerse(chapterId, verse) {
  try {
    const all = readResumeAll();
    if (verse >= 2) all[chapterId] = { v: verse, t: Date.now() };
    else if (chapterId in all) delete all[chapterId];
    else return;
    const now = Date.now();
    const kept = Object.entries(all)
      .filter(([, e]) => e && Number.isInteger(e.v) && now - e.t < RESUME_TTL_MS)
      .sort((a, b) => b[1].t - a[1].t)
      .slice(0, RESUME_MAX);
    localStorage.setItem(RESUME_KEY, JSON.stringify(Object.fromEntries(kept)));
  } catch {
    // Private mode or full storage: just don't remember the spot.
  }
}

// Every remembered spot, newest first: [{ bookIndex, chapter, chapterId, verse, at }].
// Chapter ids look like "19-PSA-119" (book number, code, chapter).
export function listResumeSpots() {
  const now = Date.now();
  return Object.entries(readResumeAll())
    .map(([chapterId, e]) => {
      const [bookNum, , ch] = String(chapterId).split('-');
      return { bookIndex: Number(bookNum) - 1, chapter: Number(ch), chapterId, verse: e?.v, at: e?.t };
    })
    .filter((s) => Number.isInteger(s.bookIndex) && s.bookIndex >= 0 && Number.isInteger(s.chapter) && s.chapter >= 1
      && Number.isInteger(s.verse) && s.verse >= 2 && now - s.at < RESUME_TTL_MS)
    .sort((a, b) => b.at - a.at);
}

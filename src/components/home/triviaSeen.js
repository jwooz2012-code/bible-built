// Challenge questions the reader has already answered as Home's daily trivia, so a book's
// challenge can save them for last instead of repeating a question they've just seen.

const SEEN_KEY = 'bb_triviaSeen';
const MAX_SEEN = 100;

/** Ids of questions already answered as daily trivia (newest last). */
export function triviaSeenIds() {
  try {
    const ids = JSON.parse(localStorage.getItem(SEEN_KEY) || '[]');
    return Array.isArray(ids) ? ids.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

/** Remembers a question answered as daily trivia (keeps the latest 100). */
export function rememberTriviaSeen(questionId) {
  if (!questionId) return;
  try {
    const seen = [...triviaSeenIds().filter((id) => id !== questionId), questionId].slice(-MAX_SEEN);
    localStorage.setItem(SEEN_KEY, JSON.stringify(seen));
  } catch {
    // Storage unavailable: the challenge just picks questions as before.
  }
}

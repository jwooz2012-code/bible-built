import { useSyncExternalStore } from 'react';

// Seasonal touches, in the reader's own time zone:
// - Christmas: December 1–25 (tree card, lights, snow, Santa hats, candy stripes).
// - New Year: December 26 – January 7 (New Year card, gold confetti).
// Readers can turn both off with one switch in Settings; the choice is remembered
// on this device.

const STORAGE_KEY = 'bb_holiday_decor';
const CHANGE_EVENT = 'bb-holiday-decor-change';

export function isChristmasSeason(date = new Date()) {
  return date.getMonth() === 11 && date.getDate() <= 25;
}

export function isNewYearSeason(date = new Date()) {
  const month = date.getMonth();
  const day = date.getDate();
  return (month === 11 && day >= 26) || (month === 0 && day <= 7);
}

// The year whose December the current season belongs to (Jan 1–6 count toward the previous December).
export function seasonYear(date = new Date()) {
  return date.getMonth() === 0 ? date.getFullYear() - 1 : date.getFullYear();
}

function readEnabled() {
  try {
    return localStorage.getItem(STORAGE_KEY) !== 'off';
  } catch {
    return true;
  }
}

function subscribe(onChange) {
  const onStorage = (e) => { if (e.key === STORAGE_KEY) onChange(); };
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener('storage', onStorage);
  };
}

export function setHolidayDecorEnabled(enabled) {
  try {
    if (enabled) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, 'off');
  } catch {
    // Private mode etc. — nothing to remember.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

// { inSeason, season, enabled, showDecor, showNewYear }
// showDecor: Christmas touches. showNewYear: New Year touches. inSeason: either one
// (Settings shows the switch then). season: 'christmas' | 'newyear' | null.
export function useHolidayDecor(date) {
  const enabled = useSyncExternalStore(subscribe, readEnabled, () => true);
  const christmas = isChristmasSeason(date);
  const newYear = isNewYearSeason(date);
  return {
    inSeason: christmas || newYear,
    season: christmas ? 'christmas' : newYear ? 'newyear' : null,
    enabled,
    showDecor: christmas && enabled,
    showNewYear: newYear && enabled,
  };
}

// Confetti in season colors, with stars mixed in. Pass the normal options; outside
// the seasons (or with decorations off) they are returned unchanged.
export const FESTIVE_COLORS = ['#DC2626', '#16A34A', '#EAB308', '#FFFFFF'];
export const NEW_YEAR_COLORS = ['#FACC15', '#FDE68A', '#FFFFFF', '#CA8A04', '#BFDBFE'];

export function festiveConfetti(options, showDecor, showNewYear = false) {
  if (showDecor) return { ...options, colors: FESTIVE_COLORS, shapes: ['star', 'circle', 'square'] };
  if (showNewYear) return { ...options, colors: NEW_YEAR_COLORS, shapes: ['star', 'circle'] };
  return options;
}

// Candy-cane stripes for progress bars. Inline style, so it wins over theme classes.
export const CANDY_STRIPE = {
  backgroundColor: '#DC2626',
  backgroundImage: 'repeating-linear-gradient(-45deg, #DC2626 0 5px, #FFFFFF 5px 10px)',
  backgroundSize: 'auto',
};

// Chapters that tell the Christmas story (book index from BIBLE_BOOKS → chapters).
const CHRISTMAS_CHAPTERS = {
  22: [7, 9], // Isaiah: Immanuel; "unto us a child is born"
  32: [5], // Micah: out of Bethlehem
  39: [1, 2], // Matthew: Joseph's dream; the wise men
  41: [1, 2], // Luke: Gabriel and Mary; the shepherds
  42: [1], // John: the Word was made flesh
};

export function isChristmasChapter(bookIndex, chapter) {
  return !!CHRISTMAS_CHAPTERS[bookIndex]?.includes(chapter);
}

export function bookHasChristmasChapters(bookIndex) {
  return !!CHRISTMAS_CHAPTERS[bookIndex];
}

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

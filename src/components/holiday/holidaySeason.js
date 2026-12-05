import { useSyncExternalStore } from 'react';

// Christmas decorations run from December 1 through January 6 (the twelfth day
// of Christmas), in the reader's own time zone. Readers can turn them off in
// Settings; the choice is remembered on this device.

const STORAGE_KEY = 'bb_holiday_decor';
const CHANGE_EVENT = 'bb-holiday-decor-change';

export function isChristmasSeason(date = new Date()) {
  const month = date.getMonth();
  return month === 11 || (month === 0 && date.getDate() <= 6);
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

// { inSeason, enabled, showDecor } — showDecor is what components should check.
export function useHolidayDecor(date) {
  const enabled = useSyncExternalStore(subscribe, readEnabled, () => true);
  const inSeason = isChristmasSeason(date);
  return { inSeason, enabled, showDecor: inSeason && enabled };
}

// Confetti in Christmas colors, with a few stars mixed in. Pass the normal options;
// outside the season (or with decorations off) they are returned unchanged.
export const FESTIVE_COLORS = ['#DC2626', '#16A34A', '#EAB308', '#FFFFFF'];

export function festiveConfetti(options, showDecor) {
  if (!showDecor) return options;
  return { ...options, colors: FESTIVE_COLORS, shapes: ['star', 'circle', 'square'] };
}

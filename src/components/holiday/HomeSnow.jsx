import React, { useCallback, useEffect, useRef, useState } from 'react';
import Snowfall from './Snowfall';
import { useHolidayDecor } from './holidaySeason';
import { useTheme } from '@/components/ThemeProvider';

// Snowfall over Home the first time it opens in each app session, and again for a few
// seconds whenever the Christmas tree is tapped (ChristmasCountdown sends `biblebuilt:snow`).
// It fades out on its own and never blocks a tap. Hidden for Reduce Motion (see index.css).
const SESSION_KEY = 'bb_home_snow_shown';
export const SNOW_EVENT = 'biblebuilt:snow';
const SHOW_MS = 8000;
const FLURRY_MS = 5000;
const FADE_MS = 2000;

export default function HomeSnow() {
  const { showDecor } = useHolidayDecor();
  const { resolvedTheme } = useTheme();
  const [phase, setPhase] = useState('off'); // off → falling → fading → off
  const timers = useRef([]);

  const fall = useCallback((ms) => {
    timers.current.forEach(clearTimeout);
    setPhase('falling');
    timers.current = [
      setTimeout(() => setPhase('fading'), ms),
      setTimeout(() => setPhase('off'), ms + FADE_MS),
    ];
  }, []);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  useEffect(() => {
    if (!showDecor) return;
    try {
      if (sessionStorage.getItem(SESSION_KEY)) return;
      sessionStorage.setItem(SESSION_KEY, '1');
    } catch {
      // Private mode etc.: still show it once for this page load.
    }
    fall(SHOW_MS);
  }, [showDecor, fall]);

  useEffect(() => {
    if (!showDecor) return undefined;
    const onSnow = () => fall(FLURRY_MS);
    window.addEventListener(SNOW_EVENT, onSnow);
    return () => window.removeEventListener(SNOW_EVENT, onSnow);
  }, [showDecor, fall]);

  if (phase === 'off') return null;
  return (
    <div
      aria-hidden="true"
      data-home-snow
      className="fixed inset-0 pointer-events-none z-[55]"
      style={{ opacity: phase === 'fading' ? 0 : 1, transition: `opacity ${FADE_MS}ms ease` }}
    >
      <Snowfall count={44} soft light={resolvedTheme !== 'dark'} />
    </div>
  );
}

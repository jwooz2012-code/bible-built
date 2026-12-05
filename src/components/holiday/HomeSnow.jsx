import React, { useEffect, useState } from 'react';
import Snowfall from './Snowfall';
import { useHolidayDecor } from './holidaySeason';

// A short snowfall over Home the first time it opens in each app session.
// It fades out after a few seconds and never blocks a tap.
const SESSION_KEY = 'bb_home_snow_shown';
const SHOW_MS = 4500;
const FADE_MS = 1500;

export default function HomeSnow() {
  const { showDecor } = useHolidayDecor();
  const [phase, setPhase] = useState('off'); // off → falling → fading → off

  useEffect(() => {
    if (!showDecor) return undefined;
    try {
      if (sessionStorage.getItem(SESSION_KEY)) return undefined;
      sessionStorage.setItem(SESSION_KEY, '1');
    } catch {
      // Private mode etc.: still show it once for this page load.
    }
    setPhase('falling');
    const fade = setTimeout(() => setPhase('fading'), SHOW_MS);
    const end = setTimeout(() => setPhase('off'), SHOW_MS + FADE_MS);
    return () => { clearTimeout(fade); clearTimeout(end); };
  }, [showDecor]);

  if (phase === 'off') return null;
  return (
    <div
      aria-hidden="true"
      data-home-snow
      className="fixed inset-0 pointer-events-none z-[55]"
      style={{ opacity: phase === 'fading' ? 0 : 1, transition: `opacity ${FADE_MS}ms ease` }}
    >
      <Snowfall count={30} tint="#93C5FD" />
    </div>
  );
}

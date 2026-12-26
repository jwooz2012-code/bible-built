import React, { useEffect, useRef } from 'react';
import { motion, useAnimationControls } from 'framer-motion';
import confetti from 'canvas-confetti';
import { triggerHaptic } from '@/components/utils/haptics';
import { useHolidayDecor, prefersReducedMotion } from './holidaySeason';

// New Year card for Home, December 26 – January 7. It takes the Christmas tree's
// place: a midnight sky with gold fireworks over the new year's number, and a
// countdown, a greeting or a "fresh start" line, each with a verse.
// Tap the fireworks for real firework bursts: rings of tiny glowing sparks that shoot
// out, slow, fade and fall (no stars; those belong to the Christmas tree). Hidden when
// decorations are off.
// On January 1, the first time Home opens on this device, a short fireworks show
// bursts across the screen (once per year; skipped with reduced motion).

// Firework bursts in a 120×130 box: center, radius, color.
const BURSTS = [
  { x: 38, y: 38, r: 24, color: '#FACC15', delay: 0 },
  { x: 88, y: 28, r: 17, color: '#FDE68A', delay: 0.9 },
  { x: 82, y: 76, r: 20, color: '#BFDBFE', delay: 1.7 },
];
const RAYS = 12;

const STARS = [[12, 12, 1.4], [108, 54, 1.2], [20, 74, 1.1], [60, 10, 1], [112, 100, 1.2], [8, 104, 1]];

export function FireworksArt({ year, className }) {
  return (
    <svg viewBox="0 0 120 130" className={className} aria-hidden="true">
      {STARS.map(([x, y, r], i) => (
        <circle key={i} cx={x} cy={y} r={r} fill="#FFFFFF" opacity="0.6" className="bb-bulb" style={{ animationDuration: `${2 + (i % 3) * 0.7}s`, animationDelay: `${i * 0.3}s` }} />
      ))}
      {BURSTS.map((b, bi) => (
        <g key={bi} className="bb-firework" style={{ transformOrigin: `${b.x}px ${b.y}px`, animationDelay: `${b.delay}s` }}>
          {Array.from({ length: RAYS }, (_, i) => {
            const a = (i / RAYS) * Math.PI * 2;
            const x1 = b.x + Math.cos(a) * b.r * 0.38;
            const y1 = b.y + Math.sin(a) * b.r * 0.38;
            const x2 = b.x + Math.cos(a) * b.r * 0.86;
            const y2 = b.y + Math.sin(a) * b.r * 0.86;
            return (
              <g key={i}>
                <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={b.color} strokeWidth="1.6" strokeLinecap="round" />
                <circle cx={b.x + Math.cos(a) * b.r} cy={b.y + Math.sin(a) * b.r} r="1.5" fill={b.color} />
              </g>
            );
          })}
          <circle cx={b.x} cy={b.y} r="2.2" fill="#FFFFFF" />
        </g>
      ))}
      <text
        x="60"
        y="120"
        textAnchor="middle"
        fontSize="30"
        fontWeight="900"
        letterSpacing="1"
        fill="#FACC15"
        className="bb-star-glow"
        style={{ fontFamily: 'inherit' }}
      >
        {year}
      </text>
    </svg>
  );
}

// What the card says on a given date (null outside Dec 26 – Jan 7).
export function newYearFor(date = new Date()) {
  const month = date.getMonth();
  const day = date.getDate();
  if (month === 11 && day >= 26 && day <= 30) {
    return { kind: 'countdown', year: date.getFullYear() + 1, daysLeft: 32 - day };
  }
  if (month === 11 && day === 31) return { kind: 'eve', year: date.getFullYear() + 1 };
  if (month === 0 && day === 1) return { kind: 'newyear', year: date.getFullYear() };
  if (month === 0 && day <= 7) return { kind: 'fresh', year: date.getFullYear(), day };
  return null;
}

const SHOW_KEY_PREFIX = 'bb_newyear_show_'; // + year: '1' once the New Year's Day show has played here

const SPARK_COLORS = ['#FFFFFF', '#FEF3C7', '#FDE68A', '#FACC15', '#FB923C'];

// One firework: a ring of tiny sparks that shoots out evenly, slows, fades and drifts
// down, around a quick bright flash at its heart. x, y: 0–1 screen position.
export function sparkBurst(x, y, size = 1) {
  const base = { origin: { x, y }, zIndex: 80, flat: true, shapes: ['circle'], disableForReducedMotion: true };
  confetti({
    ...base,
    particleCount: Math.round(70 * size),
    spread: 360,
    startVelocity: 26 * size,
    decay: 0.9,
    gravity: 0.55,
    ticks: 95,
    scalar: 0.5,
    colors: SPARK_COLORS,
  });
  confetti({
    ...base,
    particleCount: Math.round(16 * size),
    spread: 360,
    startVelocity: 9 * size,
    decay: 0.86,
    gravity: 0.25,
    ticks: 45,
    scalar: 0.85,
    colors: ['#FFFFFF', '#FEF3C7'],
  });
}

// About three seconds of fireworks: bursts at different spots across the screen.
// Returns a cancel function.
export function fireworksShow() {
  const spots = [
    [0.25, 0.3, 0], [0.75, 0.25, 350], [0.5, 0.18, 750], [0.2, 0.45, 1150],
    [0.8, 0.42, 1500], [0.45, 0.3, 1900], [0.65, 0.2, 2300], [0.35, 0.22, 2700],
  ];
  const timers = spots.map(([x, y, at], i) => setTimeout(() => sparkBurst(x, y, i % 3 === 2 ? 1.25 : 1), at));
  return () => timers.forEach(clearTimeout);
}

const NEW_THING = '“Behold, I will do a new thing; now it shall spring forth…” Isaiah 43:19';

export default function NewYearCard({ date }) {
  const { showNewYear } = useHolidayDecor(date);
  const controls = useAnimationControls();
  const artRef = useRef(null);
  const tapTimers = useRef([]);
  useEffect(() => () => tapTimers.current.forEach(clearTimeout), []);
  const info = newYearFor(date || new Date());
  const kind = info?.kind;
  const year = info?.year;

  // New Year's Day: a one-time fireworks show, shortly after Home appears.
  useEffect(() => {
    if (!showNewYear || kind !== 'newyear' || prefersReducedMotion()) return undefined;
    const key = SHOW_KEY_PREFIX + year;
    try { if (localStorage.getItem(key)) return undefined; } catch { return undefined; }
    let cancelShow = null;
    const t = setTimeout(() => {
      try { localStorage.setItem(key, '1'); } catch { /* private mode: it may play again */ }
      triggerHaptic();
      cancelShow = fireworksShow();
    }, 700);
    return () => { clearTimeout(t); cancelShow?.(); };
  }, [showNewYear, kind, year]);

  if (!showNewYear || !info) return null;

  const celebrate = () => {
    triggerHaptic();
    if (prefersReducedMotion()) return;
    controls.start({ scale: [1, 1.08, 0.97, 1], transition: { duration: 0.5 } });
    const rect = artRef.current?.getBoundingClientRect();
    if (!rect) return;
    // Three quick bursts over the fireworks, a little apart, like a volley.
    const cx = (rect.left + rect.width / 2) / window.innerWidth;
    const cy = (rect.top + rect.height * 0.3) / window.innerHeight;
    const dx = (rect.width * 0.28) / window.innerWidth;
    const dy = (rect.height * 0.18) / window.innerHeight;
    [[cx - dx, cy, 0, 0.8], [cx + dx, cy - dy, 230, 0.75], [cx, cy - dy * 0.4, 460, 1]].forEach(([x, y, at, size]) => {
      tapTimers.current.push(setTimeout(() => sparkBurst(x, y, size), at));
    });
  };

  let eyebrow;
  let headline = null;
  let detail;
  if (info.kind === 'countdown') {
    eyebrow = 'New Year countdown';
    detail = NEW_THING;
  } else if (info.kind === 'eve') {
    eyebrow = "New Year's Eve";
    headline = `See you in ${info.year}!`;
    detail = NEW_THING;
  } else if (info.kind === 'newyear') {
    eyebrow = `January 1, ${info.year}`;
    headline = 'Happy New Year!';
    detail = '“His compassions fail not. They are new every morning: great is thy faithfulness.” Lamentations 3:22–23';
  } else {
    eyebrow = 'A fresh start';
    headline = `Day ${info.day} of ${info.year}`;
    detail = '“…forgetting those things which are behind… I press toward the mark.” Philippians 3:13–14';
  }

  return (
    <div
      className="mb-5 relative overflow-hidden px-4 py-4 flex items-center gap-4 text-white"
      style={{
        borderRadius: 20,
        background: 'radial-gradient(110% 120% at 0% 0%, rgba(250,204,21,0.22) 0%, rgba(250,204,21,0) 50%), linear-gradient(135deg, #1E1B4B 0%, #0F172A 100%)',
        boxShadow: '0 6px 20px rgba(15, 23, 42, 0.28)',
      }}
      data-new-year-card={info.kind}
    >
      <motion.button
        ref={artRef}
        type="button"
        onClick={celebrate}
        animate={controls}
        className="relative shrink-0 focus:outline-none"
        aria-label={`Celebrate ${info.year}`}
      >
        <FireworksArt year={info.year} className="w-[104px] h-[113px]" />
      </motion.button>
      <div className="relative min-w-0">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/65">{eyebrow}</p>
        {info.kind === 'countdown' ? (
          <>
            <p className="text-[48px] leading-none font-black tracking-tight mt-1.5" style={{ color: '#FDE68A' }}>{info.daysLeft}</p>
            <p className="text-base font-semibold mt-1">{info.daysLeft === 1 ? 'day' : 'days'} until {info.year}</p>
          </>
        ) : (
          <p className="text-xl font-bold mt-1 leading-snug">{headline}</p>
        )}
        <p className="text-[13px] text-white/75 mt-2 leading-snug">{detail}</p>
        {info.kind === 'countdown' && <p className="text-[11px] text-white/50 mt-1.5">Tap the fireworks ✨</p>}
      </div>
    </div>
  );
}

import React, { useRef } from 'react';
import { motion, useAnimationControls } from 'framer-motion';
import confetti from 'canvas-confetti';
import { triggerHaptic } from '@/components/utils/haptics';
import { useHolidayDecor, prefersReducedMotion } from './holidaySeason';

// Christmas tree card for Home, December 1–25 (the New Year card follows). A fully decorated tree
// with twinkling lights and presents, next to a countdown to Christmas.
// Tap the tree for a little shake of snow and stars. Hidden when decorations are off.

const ORNAMENT_COLORS = ['#DC2626', '#FACC15', '#3B82F6', '#F8FAFC', '#EC4899'];
const LIGHT_COLORS = ['#FDE68A', '#FCA5A5', '#A7F3D0', '#BFDBFE'];

// Tree drawn in a 120×150 box as three stacked tiers.
const TIERS = [
  { apexY: 18, baseY: 56, halfWidth: 25 },
  { apexY: 36, baseY: 88, halfWidth: 39 },
  { apexY: 58, baseY: 122, halfWidth: 53 },
];

function halfWidthAt(tier, y) {
  const t = TIERS[tier];
  return (t.halfWidth * (y - t.apexY)) / (t.baseY - t.apexY);
}

// Ornaments in rows that fit inside the tiers.
const ORNAMENTS = (() => {
  const rows = [
    { y: 44, count: 2, tier: 0 }, { y: 52, count: 3, tier: 0 },
    { y: 70, count: 3, tier: 1 }, { y: 82, count: 4, tier: 1 },
    { y: 98, count: 4, tier: 2 }, { y: 114, count: 5, tier: 2 },
  ];
  const out = [];
  for (const row of rows) {
    const half = halfWidthAt(row.tier, row.y) - 7;
    for (let i = 0; i < row.count; i++) {
      out.push({ x: 60 - half + (2 * half * i) / (row.count - 1), y: row.y });
    }
  }
  return out;
})();

// Garland swoops across each tier, with lights strung along them.
const GARLANDS = [
  { tier: 0, y1: 30, y2: 46 },
  { tier: 1, y1: 60, y2: 78 },
  { tier: 2, y1: 86, y2: 106 },
];

const LIGHTS = (() => {
  const out = [];
  GARLANDS.forEach((g) => {
    const x1 = 60 - halfWidthAt(g.tier, g.y1) + 2;
    const x2 = 60 + halfWidthAt(g.tier, g.y2) - 2;
    for (let i = 1; i <= 5; i++) {
      const t = i / 6;
      // Same quadratic curve as the garland path below.
      const cx = 60;
      const cy = (g.y1 + g.y2) / 2 + 6;
      const x = (1 - t) ** 2 * x1 + 2 * (1 - t) * t * cx + t ** 2 * x2;
      const y = (1 - t) ** 2 * g.y1 + 2 * (1 - t) * t * cy + t ** 2 * g.y2;
      out.push({ x, y });
    }
  });
  return out;
})();

const PRESENTS = [
  { x: 22, y: 124, w: 20, h: 16, box: '#DC2626', ribbon: '#FDE047' },
  { x: 76, y: 128, w: 16, h: 12, box: '#2563EB', ribbon: '#F8FAFC' },
  { x: 92, y: 120, w: 14, h: 20, box: '#FACC15', ribbon: '#DC2626' },
];

function starPoints(cx, cy, outer, inner) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (Math.PI / 5) * i - Math.PI / 2;
    pts.push(`${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`);
  }
  return pts.join(' ');
}

export function ChristmasTreeArt({ className }) {
  return (
    <svg viewBox="0 0 120 150" className={className} aria-hidden="true">
      <rect x="53" y="120" width="14" height="18" rx="2" fill="#78350F" />
      {TIERS.slice().reverse().map((t, i) => (
        <polygon
          key={i}
          points={`60,${t.apexY} ${60 - t.halfWidth},${t.baseY} ${60 + t.halfWidth},${t.baseY}`}
          fill={i === 1 ? '#16A34A' : '#15803D'}
          stroke="#14532D"
          strokeWidth="1"
          strokeLinejoin="round"
        />
      ))}
      {GARLANDS.map((g, i) => {
        const x1 = 60 - halfWidthAt(g.tier, g.y1) + 2;
        const x2 = 60 + halfWidthAt(g.tier, g.y2) - 2;
        return (
          <path key={i} d={`M${x1} ${g.y1} Q60 ${(g.y1 + g.y2) / 2 + 6} ${x2} ${g.y2}`} fill="none" stroke="#FACC15" strokeWidth="1.6" strokeLinecap="round" opacity="0.9" />
        );
      })}
      {ORNAMENTS.map((o, i) => (
        <g key={`o${i}`}>
          <circle cx={o.x} cy={o.y} r="4" fill={ORNAMENT_COLORS[i % ORNAMENT_COLORS.length]} stroke="rgba(0,0,0,0.25)" strokeWidth="0.6" />
          <circle cx={o.x - 1.2} cy={o.y - 1.3} r="1.1" fill="rgba(255,255,255,0.75)" />
        </g>
      ))}
      {LIGHTS.map((l, i) => (
        <circle
          key={`l${i}`}
          className="bb-bulb"
          cx={l.x}
          cy={l.y}
          r="1.9"
          fill={LIGHT_COLORS[i % LIGHT_COLORS.length]}
          style={{
            filter: `drop-shadow(0 0 2px ${LIGHT_COLORS[i % LIGHT_COLORS.length]})`,
            animationDelay: `${(i * 0.41) % 2.2}s`,
            animationDuration: `${1.8 + (i % 3) * 0.5}s`,
          }}
        />
      ))}
      {PRESENTS.map((p, i) => (
        <g key={`p${i}`}>
          <rect x={p.x} y={p.y} width={p.w} height={p.h} rx="1.5" fill={p.box} stroke="rgba(0,0,0,0.2)" strokeWidth="0.6" />
          <rect x={p.x + p.w / 2 - 1.5} y={p.y} width="3" height={p.h} fill={p.ribbon} />
          <rect x={p.x} y={p.y + p.h / 2 - 1.5} width={p.w} height="3" fill={p.ribbon} />
          <path d={`M${p.x + p.w / 2} ${p.y} q-5 -6 -6 -1 q2 3 6 1 q5 -6 6 -1 q-2 3 -6 1`} fill="none" stroke={p.ribbon} strokeWidth="1.4" />
        </g>
      ))}
      <polygon
        className="bb-star-glow"
        points={starPoints(60, 14, 11, 4.6)}
        fill="#FACC15"
        stroke="#CA8A04"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

// What the card says on a given date (null outside Dec 1 – Jan 6).
export function countdownFor(date = new Date()) {
  const month = date.getMonth();
  const day = date.getDate();
  if (month === 11 && day < 24) {
    const daysLeft = 25 - day;
    return { kind: 'countdown', daysLeft };
  }
  if (month === 11 && day === 24) return { kind: 'eve', daysLeft: 1 };
  if (month === 11 && day === 25) return { kind: 'christmas', daysLeft: 0 };
  if (month === 11 || (month === 0 && day <= 6)) return { kind: 'season', daysLeft: 0 };
  return null;
}

// Background snow dots, kept to the edges so they never sit inside the text.
const SNOW_DOTS = [
  [5, 10, 2], [30, 7, 1.5], [3, 58, 1.5], [33, 90, 1.5], [62, 6, 1.2], [92, 9, 2], [95, 88, 1.5], [72, 93, 1.2],
];

export default function ChristmasCountdown({ date }) {
  const { showDecor } = useHolidayDecor(date);
  const controls = useAnimationControls();
  const treeRef = useRef(null);
  const info = countdownFor(date || new Date());
  if (!showDecor || !info) return null;

  const shakeTree = () => {
    triggerHaptic();
    if (prefersReducedMotion()) return;
    controls.start({ rotate: [0, -5, 5, -3, 3, 0], transition: { duration: 0.6 } });
    window.dispatchEvent(new Event('biblebuilt:snow')); // a flurry of snow over Home (HomeSnow)
    const rect = treeRef.current?.getBoundingClientRect();
    if (!rect) return;
    confetti({
      particleCount: 36,
      spread: 80,
      startVelocity: 20,
      gravity: 0.6,
      ticks: 140,
      scalar: 0.8,
      shapes: ['star', 'circle'],
      colors: ['#FFFFFF', '#FDE68A', '#BFDBFE', '#FACC15'],
      origin: {
        x: (rect.left + rect.width / 2) / window.innerWidth,
        y: (rect.top + rect.height * 0.35) / window.innerHeight,
      },
      zIndex: 60,
    });
  };

  let eyebrow;
  let headline;
  let detail;
  if (info.kind === 'countdown') {
    eyebrow = 'Christmas countdown';
    headline = null;
    detail = 'Tap the tree ✨';
  } else if (info.kind === 'eve') {
    eyebrow = 'Christmas Eve';
    headline = 'Christmas is tomorrow!';
    detail = 'Tap the tree ✨';
  } else if (info.kind === 'christmas') {
    eyebrow = 'December 25';
    headline = 'Merry Christmas!';
    detail = '“For unto you is born this day in the city of David a Saviour, which is Christ the Lord.” Luke 2:11';
  } else {
    eyebrow = 'Christmas season';
    headline = 'Merry Christmas!';
    detail = '“And the Word was made flesh, and dwelt among us…” John 1:14';
  }

  return (
    <div
      className="mb-5 relative overflow-hidden px-4 py-4 flex items-center gap-4 text-white"
      style={{
        borderRadius: 20,
        background: 'radial-gradient(120% 140% at 0% 100%, #7F1D1D 0%, rgba(127,29,29,0) 55%), linear-gradient(135deg, #0F3D2E 0%, #0B2A22 100%)',
        boxShadow: '0 6px 20px rgba(11, 42, 34, 0.25)',
      }}
      data-christmas-countdown
    >
      {SNOW_DOTS.map(([x, y, s], i) => (
        <span key={i} aria-hidden="true" className="absolute bg-white pointer-events-none" style={{ left: `${x}%`, top: `${y}%`, width: s * 2, height: s * 2, borderRadius: '50%', opacity: 0.35 }} />
      ))}
      <motion.button
        ref={treeRef}
        type="button"
        onClick={shakeTree}
        animate={controls}
        style={{ transformOrigin: '50% 92%' }}
        className="relative shrink-0 focus:outline-none"
        aria-label="Shake the Christmas tree"
      >
        <ChristmasTreeArt className="w-[104px] h-[130px]" />
      </motion.button>
      <div className="relative min-w-0">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/65">{eyebrow}</p>
        {info.kind === 'countdown' ? (
          <>
            <p className="text-[48px] leading-none font-black tracking-tight mt-1.5" style={{ color: '#FDE68A' }}>{info.daysLeft}</p>
            <p className="text-base font-semibold mt-1">days until Christmas</p>
          </>
        ) : (
          <p className="text-xl font-bold mt-1 leading-snug">{headline}</p>
        )}
        <p className="text-[13px] text-white/75 mt-2 leading-snug">{detail}</p>
      </div>
    </div>
  );
}

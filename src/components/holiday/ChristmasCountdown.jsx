import React from 'react';
import { useHolidayDecor } from './holidaySeason';

// Christmas countdown card for Home, December 1–25. Just for fun: the tree gains
// an ornament every day of December, and on Christmas Day the star lights up.
// Nothing to do or keep up with. Hidden after Christmas and when decorations are off.

const ORNAMENT_COLORS = ['#DC2626', '#EAB308', '#F8FAFC', '#3B82F6'];

// Tree drawn in a 120×140 box as three stacked tiers.
const TIERS = [
  { apexY: 18, baseY: 54, halfWidth: 24 },
  { apexY: 36, baseY: 86, halfWidth: 38 },
  { apexY: 58, baseY: 120, halfWidth: 52 },
];

// 25 ornament spots (one per day, Dec 1–25), in rows that fit inside the tiers.
const ROWS = [
  { y: 33, count: 1, tier: 0 }, { y: 43, count: 2, tier: 0 }, { y: 51, count: 2, tier: 0 },
  { y: 64, count: 2, tier: 1 }, { y: 73, count: 3, tier: 1 }, { y: 82, count: 4, tier: 1 },
  { y: 96, count: 3, tier: 2 }, { y: 106, count: 4, tier: 2 }, { y: 115, count: 4, tier: 2 },
];

const SLOTS = (() => {
  const slots = [];
  for (const row of ROWS) {
    const t = TIERS[row.tier];
    const half = (t.halfWidth * (row.y - t.apexY)) / (t.baseY - t.apexY) - 6;
    for (let i = 0; i < row.count; i++) {
      const x = row.count === 1 ? 60 : 60 - half + (2 * half * i) / (row.count - 1);
      slots.push({ x, y: row.y });
    }
  }
  // Fill in a scattered order so the first few ornaments already spread across the tree.
  return slots.map((s, i) => slots[(i * 7) % slots.length]);
})();

function starPoints(cx, cy, outer, inner) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (Math.PI / 5) * i - Math.PI / 2;
    pts.push(`${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`);
  }
  return pts.join(' ');
}

function TreeArt({ ornaments, starLit, className }) {
  return (
    <svg viewBox="0 0 120 140" className={className} aria-hidden="true">
      <rect x="53" y="119" width="14" height="14" rx="2" fill="#78350F" />
      {TIERS.slice().reverse().map((t, i) => (
        <polygon
          key={i}
          points={`60,${t.apexY} ${60 - t.halfWidth},${t.baseY} ${60 + t.halfWidth},${t.baseY}`}
          fill={i === 1 ? '#15803D' : '#166534'}
          stroke="#14532D"
          strokeWidth="1"
          strokeLinejoin="round"
        />
      ))}
      {SLOTS.slice(0, ornaments).map((s, i) => (
        <g key={i}>
          <circle cx={s.x} cy={s.y} r="4" fill={ORNAMENT_COLORS[i % ORNAMENT_COLORS.length]} stroke="rgba(0,0,0,0.25)" strokeWidth="0.6" />
          <circle cx={s.x - 1.2} cy={s.y - 1.3} r="1.1" fill="rgba(255,255,255,0.7)" />
        </g>
      ))}
      <polygon
        points={starPoints(60, 14, 10, 4.2)}
        fill={starLit ? '#FACC15' : 'none'}
        stroke={starLit ? '#CA8A04' : '#A1A1AA'}
        strokeWidth="1.2"
        strokeLinejoin="round"
        style={starLit ? { filter: 'drop-shadow(0 0 5px rgba(250, 204, 21, 0.9))' } : undefined}
      />
    </svg>
  );
}

export function countdownFor(date = new Date()) {
  if (date.getMonth() !== 11 || date.getDate() > 25) return null;
  const day = date.getDate();
  return { daysLeft: 25 - day, ornaments: day };
}

export default function ChristmasCountdown({ date }) {
  const { showDecor } = useHolidayDecor(date);
  const countdown = countdownFor(date || new Date());
  if (!showDecor || !countdown) return null;

  const { daysLeft, ornaments } = countdown;
  const isChristmas = daysLeft === 0;

  let headline;
  let detail;
  if (isChristmas) {
    headline = 'Merry Christmas!';
    detail = '“For unto you is born this day in the city of David a Saviour, which is Christ the Lord.” Luke 2:11';
  } else if (daysLeft === 1) {
    headline = 'Christmas is tomorrow!';
    detail = 'It\'s Christmas Eve. One more ornament, then the star.';
  } else {
    headline = `${daysLeft} days until Christmas`;
    detail = 'A new ornament goes on the tree every day.';
  }

  return (
    <div className="mb-5 rounded-2xl border border-border bg-card px-4 py-3 flex items-center gap-4" data-christmas-countdown>
      <TreeArt ornaments={ornaments} starLit={isChristmas} className="w-[72px] h-[84px] shrink-0" />
      <div className="min-w-0">
        <p className="text-base font-semibold text-foreground">{headline}</p>
        <p className="text-[13px] text-muted-foreground mt-1 leading-snug">{detail}</p>
      </div>
    </div>
  );
}

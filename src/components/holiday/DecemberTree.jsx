import React, { useMemo } from 'react';
import { useHolidayDecor, seasonYear } from './holidaySeason';

// "Your December tree": one ornament for every day the reader read in December,
// and the star lights up if they read on Christmas Day. Shown on Home during the
// Christmas season (Dec 1 – Jan 6) unless decorations are turned off.

const ORNAMENT_COLORS = ['#DC2626', '#EAB308', '#F8FAFC', '#3B82F6'];

// Tree drawn in a 120×140 box as three stacked tiers.
const TIERS = [
  { apexY: 18, baseY: 54, halfWidth: 24 },
  { apexY: 36, baseY: 86, halfWidth: 38 },
  { apexY: 58, baseY: 120, halfWidth: 52 },
];

// 31 ornament spots (one per December day), in rows that fit inside the tiers.
const ROWS = [
  { y: 33, count: 1, tier: 0 }, { y: 42, count: 2, tier: 0 }, { y: 50, count: 3, tier: 0 },
  { y: 63, count: 3, tier: 1 }, { y: 72, count: 4, tier: 1 }, { y: 81, count: 5, tier: 1 },
  { y: 95, count: 4, tier: 2 }, { y: 105, count: 4, tier: 2 }, { y: 115, count: 5, tier: 2 },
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
  // Fill in a scattered order so a few ornaments already spread across the tree.
  return slots.map((s, i) => slots[(i * 13) % slots.length]);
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

export function TreeArt({ ornaments, starLit, className }) {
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
      {SLOTS.slice(0, ornaments).map((s, i) => {
        const color = ORNAMENT_COLORS[i % ORNAMENT_COLORS.length];
        return (
          <g key={i}>
            <circle cx={s.x} cy={s.y} r="3.6" fill={color} stroke="rgba(0,0,0,0.25)" strokeWidth="0.6" />
            <circle cx={s.x - 1.1} cy={s.y - 1.2} r="1" fill="rgba(255,255,255,0.7)" />
          </g>
        );
      })}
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

function message({ ornaments, starLit, todayKey, year }) {
  const christmas = `${year}-12-25`;
  if (todayKey > `${year}-12-31`) {
    return ornaments > 0
      ? `${ornaments} ${ornaments === 1 ? 'day' : 'days'} in the Word this December. Merry Christmas!`
      : 'A new year of reading starts now.';
  }
  if (starLit) return 'You read on Christmas Day, so your star is shining. Merry Christmas!';
  if (todayKey === christmas) return 'Merry Christmas! Read today to light the star.';
  if (todayKey > christmas) return 'Keep reading to fill your tree before the year ends.';
  if (ornaments === 0) return 'Read today to hang your first ornament.';
  return 'Read on Christmas Day to light the star.';
}

export default function DecemberTree({ logs = [], todayKey }) {
  const { showDecor } = useHolidayDecor();
  const year = seasonYear();

  const { ornaments, starLit } = useMemo(() => {
    const prefix = `${year}-12-`;
    const days = new Set();
    for (const log of logs) if (log?.dateKey?.startsWith(prefix)) days.add(log.dateKey);
    return { ornaments: Math.min(days.size, SLOTS.length), starLit: days.has(`${year}-12-25`) };
  }, [logs, year]);

  if (!showDecor) return null;

  return (
    <div className="mb-5 rounded-2xl border border-border bg-card px-4 py-3 flex items-center gap-4" data-december-tree>
      <TreeArt ornaments={ornaments} starLit={starLit} className="w-[72px] h-[84px] shrink-0" />
      <div className="min-w-0">
        <p className="text-sm font-semibold text-foreground">Your December tree</p>
        <p className="text-[13px] text-muted-foreground mt-0.5">
          {ornaments} {ornaments === 1 ? 'ornament' : 'ornaments'}, one for every day you read in December.
        </p>
        <p className="text-[13px] text-foreground/80 mt-1.5">{message({ ornaments, starLit, todayKey, year })}</p>
      </div>
    </div>
  );
}

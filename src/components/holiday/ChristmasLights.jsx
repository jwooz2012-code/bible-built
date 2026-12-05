import React from 'react';
import { useHolidayDecor } from './holidaySeason';

// A string of small twinkling bulbs along the top edge of the bottom navigation.
// Purely decorative: no pointer events, hidden from screen readers, and still
// (no twinkle) for people who prefer reduced motion.

const BULB_COLORS = ['#EF4444', '#22C55E', '#FACC15', '#3B82F6'];
const SEGMENT_COUNT = 40; // 44px each; extra segments are clipped on narrow screens

export default function ChristmasLights() {
  const { showDecor } = useHolidayDecor();
  if (!showDecor) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute left-0 right-0 -top-[6px] h-[20px] overflow-hidden flex justify-center"
    >
      <div className="flex shrink-0">
        {Array.from({ length: SEGMENT_COUNT }, (_, i) => {
          const color = BULB_COLORS[i % BULB_COLORS.length];
          return (
            <div key={i} className="relative w-[44px] h-[20px] shrink-0">
              <svg viewBox="0 0 44 10" className="absolute inset-x-0 top-[3px] w-full h-[10px] text-foreground/35" preserveAspectRatio="none">
                <path d="M0 1 Q22 9 44 1" fill="none" stroke="currentColor" strokeWidth="1" />
              </svg>
              <span className="absolute left-1/2 -translate-x-1/2 top-[7px] w-[3px] h-[3px] bg-foreground/45" style={{ borderRadius: 1 }} />
              <span
                className="bb-bulb absolute left-1/2 -translate-x-1/2 top-[9px] w-[6px] h-[9px]"
                style={{
                  borderRadius: '50%',
                  backgroundColor: color,
                  boxShadow: `0 0 6px 1px ${color}`,
                  animationDelay: `${(i * 0.37) % 2.4}s`,
                  animationDuration: `${2 + (i % 3) * 0.6}s`,
                }}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}

import React, { useMemo } from 'react';

// Gentle falling snow over a full-screen view. Decorative only: no pointer
// events, hidden from screen readers, and not shown for reduced motion.

// A six-armed snowflake, drawn in the current text color.
function FlakeShape({ size }) {
  const arm = 'M0 -9V9M0 -5.5L-3 -8.5M0 -5.5L3 -8.5M0 5.5L-3 8.5M0 5.5L3 8.5';
  return (
    <svg width={size} height={size} viewBox="-10 -10 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" className="bb-flake-spin block">
      <path d={arm} />
      <path d={arm} transform="rotate(60)" />
      <path d={arm} transform="rotate(120)" />
    </svg>
  );
}

// tint: optional glow color so white flakes still show on a light page.
// flakes: real snowflake shapes (most of them) with a few soft dots for depth.
// light: silver-blue flakes for a light page, where white would vanish.
export default function Snowfall({ count = 36, tint, flakes: shaped = false, light = false }) {
  const flakes = useMemo(
    () => Array.from({ length: count }, (_, i) => ({
      left: (i * 37) % 100,
      shape: shaped && i % 3 !== 2,
      size: shaped ? (i % 3 !== 2 ? 9 + ((i * 7) % 8) : 3 + ((i * 5) % 3)) : 2 + ((i * 7) % 4),
      duration: 7 + ((i * 13) % 8),
      spin: 6 + ((i * 11) % 7),
      delay: -((i * 1.7) % 12),
      drift: ((i % 5) - 2) * 12,
      opacity: 0.45 + ((i * 3) % 5) / 10,
    })),
    [count, shaped],
  );
  const color = light ? '#94A3B8' : '#FFFFFF';
  const glow = light ? 'drop-shadow(0 0 2px rgba(255,255,255,0.9))' : 'drop-shadow(0 0 3px rgba(255,255,255,0.6))';

  return (
    <div aria-hidden="true" className="bb-snow pointer-events-none absolute inset-0 overflow-hidden">
      {flakes.map((f, i) => (f.shape ? (
        <span
          key={i}
          className="bb-flake absolute top-0"
          style={{
            left: `${f.left}%`,
            color,
            opacity: light ? Math.min(1, f.opacity + 0.2) : f.opacity,
            filter: glow,
            animationDuration: `${f.duration}s`,
            animationDelay: `${f.delay}s`,
            '--bb-drift': `${f.drift}px`,
            '--bb-spin': `${f.spin}s`,
          }}
        >
          <FlakeShape size={f.size} />
        </span>
      ) : (
        <span
          key={i}
          className="bb-flake absolute top-0 bg-white"
          style={{
            left: `${f.left}%`,
            width: f.size,
            height: f.size,
            borderRadius: '50%',
            opacity: f.opacity,
            background: shaped ? color : undefined,
            boxShadow: tint ? `0 0 3px 1px ${tint}` : undefined,
            animationDuration: `${f.duration}s`,
            animationDelay: `${f.delay}s`,
            '--bb-drift': `${f.drift}px`,
          }}
        />
      )))}
    </div>
  );
}

import React, { useMemo } from 'react';

// Gentle falling snow over a full-screen view. Decorative only: no pointer
// events, hidden from screen readers, and not shown for reduced motion.

// tint: optional glow color so white flakes still show on a light page.
// soft: bigger, softly blurred flakes. light: pale silver flakes for a light page.
export default function Snowfall({ count = 36, tint, soft = false, light = false }) {
  const flakes = useMemo(
    () => Array.from({ length: count }, (_, i) => ({
      left: (i * 37) % 100,
      size: soft ? 4 + ((i * 7) % 5) : 2 + ((i * 7) % 4),
      duration: 7 + ((i * 13) % 8),
      delay: -((i * 1.7) % 12),
      drift: ((i % 5) - 2) * 12,
      opacity: 0.45 + ((i * 3) % 5) / 10,
    })),
    [count, soft],
  );
  // On a light page white flakes vanish, so they're a pale silver with a soft edge instead.
  const halo = light
    ? '0 0 4px 1px rgba(148,163,184,0.35)'
    : soft ? '0 0 6px 1px rgba(255,255,255,0.55)' : undefined;

  return (
    <div aria-hidden="true" className="bb-snow pointer-events-none absolute inset-0 overflow-hidden">
      {flakes.map((f, i) => (
        <span
          key={i}
          className="bb-flake absolute top-0 bg-white"
          style={{
            left: `${f.left}%`,
            width: f.size,
            height: f.size,
            borderRadius: '50%',
            opacity: light ? Math.min(1, f.opacity + 0.25) : f.opacity,
            boxShadow: tint ? `0 0 3px 1px ${tint}` : halo,
            background: light ? 'linear-gradient(135deg, #E2E8F0, #CBD5E1)' : undefined,
            filter: soft ? 'blur(0.4px)' : undefined,
            animationDuration: `${f.duration}s`,
            animationDelay: `${f.delay}s`,
            '--bb-drift': `${f.drift}px`,
          }}
        />
      ))}
    </div>
  );
}

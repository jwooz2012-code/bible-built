import React from 'react';

// A small Santa hat to perch on an icon or avatar. Decorative only.
export default function SantaHat({ size = 24, style, className }) {
  return (
    <svg
      viewBox="0 0 40 34"
      width={size}
      height={(size * 34) / 40}
      aria-hidden="true"
      className={className}
      style={{ pointerEvents: 'none', overflow: 'visible', ...style }}
    >
      <path d="M5 26 C8 12 18 3 29 5 C33 6 36 10 36 15 C33 12 30 12 28 14 C27 18 28 22 31 26 Z" fill="#DC2626" />
      <path d="M11 24 C14 15 21 8 29 8" fill="none" stroke="#B91C1C" strokeWidth="1.5" strokeLinecap="round" opacity="0.6" />
      <rect x="2" y="24" width="32" height="8" rx="4" fill="#F8FAFC" stroke="#E2E8F0" strokeWidth="0.8" />
      <circle cx="35" cy="17" r="4.5" fill="#F8FAFC" stroke="#E2E8F0" strokeWidth="0.8" />
    </svg>
  );
}

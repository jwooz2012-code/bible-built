import React from 'react';
import { useHolidayDecor } from './holidaySeason';

// A small holly sprig to sit beside a page title during the Christmas season.
export default function Holly({ size = 22, className = '' }) {
  const { showDecor } = useHolidayDecor();
  if (!showDecor) return null;
  return (
    <svg viewBox="0 0 32 24" width={size} height={(size * 24) / 32} aria-hidden="true" className={`inline-block shrink-0 ${className}`} style={{ pointerEvents: 'none' }}>
      <path d="M15 14 C11 13 9 9 3 9 C5 11 4 13 2 14 C5 15 6 18 5 20 C9 18 12 18 15 14 Z" fill="#15803D" stroke="#14532D" strokeWidth="0.8" strokeLinejoin="round" />
      <path d="M17 14 C21 13 23 9 29 9 C27 11 28 13 30 14 C27 15 26 18 27 20 C23 18 20 18 17 14 Z" fill="#16A34A" stroke="#14532D" strokeWidth="0.8" strokeLinejoin="round" />
      <circle cx="14" cy="11" r="2.6" fill="#DC2626" />
      <circle cx="18.5" cy="10.5" r="2.6" fill="#EF4444" />
      <circle cx="16.2" cy="14.2" r="2.6" fill="#B91C1C" />
      <circle cx="13.3" cy="10.2" r="0.8" fill="#FFFFFF" opacity="0.7" />
      <circle cx="17.8" cy="9.7" r="0.8" fill="#FFFFFF" opacity="0.7" />
    </svg>
  );
}

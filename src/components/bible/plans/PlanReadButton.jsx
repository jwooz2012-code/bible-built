import React from 'react';
import { motion } from 'framer-motion';
import { BookOpen } from 'lucide-react';

// "Read" on a plan card: opens the reader at the day's first unread chapter.
// Sits beside the card's main button; the card itself still opens the plan preview.
export default function PlanReadButton({ accent, label = 'Read', onClick }) {
  return (
    <motion.button
      type="button"
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      whileTap={{ scale: 0.95 }}
      className="h-9 shrink-0 flex items-center justify-center gap-1.5 px-4 max-[359px]:px-3 rounded-md text-sm font-semibold border bg-card"
      style={{ color: accent, borderColor: `color-mix(in srgb, ${accent} 45%, transparent)` }}
      aria-label={label}
      data-plan-read
    >
      <BookOpen className="w-4 h-4" />
      Read
    </motion.button>
  );
}

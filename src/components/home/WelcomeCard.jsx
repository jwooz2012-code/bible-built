import React from 'react';
import { motion } from 'framer-motion';
import { ArrowDown, Compass, X } from 'lucide-react';
import { triggerHaptic } from '@/components/utils/haptics';

// A warm hello on Home for someone who hasn't logged a chapter yet. It points them
// at the books, offers the tour if they skipped it, and goes away for good once
// they log their first chapter (the "First chapter" badge celebrates that) or
// tap ✕ (remembered on this device).

export const WELCOME_DISMISSED_KEY = 'bb_welcome_dismissed';

export function welcomeLine(date = new Date()) {
  // January: the whole app is in "fresh start" mode, so lean into it.
  if (date.getMonth() === 0) return "You're starting at the perfect time: a brand-new year.";
  return 'Every reading journey starts with one chapter.';
}

export default function WelcomeCard({ name, onPickBook, onTour, onDismiss }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, height: 0, marginBottom: 0 }}
      className="mb-5 overflow-hidden"
      data-welcome-card
    >
      <div
        className="relative rounded-2xl px-4 pt-4 pb-3.5"
        style={{
          background: 'linear-gradient(135deg, color-mix(in srgb, #22C55E 12%, hsl(var(--card)) 88%), color-mix(in srgb, #FACC15 8%, hsl(var(--card)) 92%))',
          border: '1px solid color-mix(in srgb, #16A34A 22%, hsl(var(--border)) 78%)',
        }}
      >
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss welcome"
          className="absolute top-2 right-2 h-8 w-8 flex items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
        >
          <X className="w-4 h-4" />
        </button>
        <p className="text-[17px] font-bold text-foreground pr-8">
          Welcome{name ? `, ${name}` : ''}! 👋
        </p>
        <p className="text-sm text-muted-foreground mt-1 leading-snug">
          {welcomeLine()} Tap any book below to read or log your first chapter.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => { triggerHaptic('light'); onPickBook(); }}
            className="h-9 px-3.5 flex items-center gap-1.5 rounded-xl text-sm font-semibold text-white active:scale-[0.98] transition-transform"
            style={{ background: 'linear-gradient(135deg, #16A34A, #22C55E)' }}
            data-welcome-books
          >
            Pick a book
            <ArrowDown className="w-4 h-4" />
          </button>
          {onTour && (
            <button
              type="button"
              onClick={onTour}
              className="h-9 px-3.5 flex items-center gap-1.5 rounded-xl text-sm font-semibold text-foreground bg-card/70 border border-border active:scale-[0.98] transition-transform"
              data-welcome-tour
            >
              <Compass className="w-4 h-4 text-blue-500" />
              1-minute tour
            </button>
          )}
        </div>
      </div>
    </motion.div>
  );
}

import React, { useEffect } from 'react';
import { motion } from 'framer-motion';
import { BookOpen } from 'lucide-react';
import confetti from 'canvas-confetti';
import { getChallengeForBook } from '@/data/challenges';
import { festiveConfetti, useHolidayDecor } from '@/components/holiday/holidaySeason';

export default function BookCelebration({ data, onDismiss }) {
  const { bookName } = data;
  const challenge = getChallengeForBook(bookName);
  const DURATION = 4500;

  const { showDecor, showNewYear } = useHolidayDecor();

  useEffect(() => {
    const t = setTimeout(onDismiss, DURATION);
    return () => clearTimeout(t);
  }, [onDismiss]);

  // Christmas and New Year seasons only: a small burst in season colors for finishing a book.
  useEffect(() => {
    if (!showDecor && !showNewYear) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    confetti(festiveConfetti({ particleCount: 60, spread: 80, startVelocity: 32, origin: { y: 0.75 }, zIndex: 9999 }, showDecor, showNewYear));
  }, [showDecor, showNewYear]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 60 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 40 }}
      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
      className="fixed bottom-[140px] left-0 right-0 z-[9998] flex justify-center px-5 pointer-events-none"
    >
      <div
        className="w-full max-w-sm bg-card border border-border rounded-2xl shadow-xl overflow-hidden pointer-events-auto cursor-pointer"
        onClick={onDismiss}
      >
        <div className="flex items-center gap-4 px-5 py-4">
          <div className="w-11 h-11 flex-shrink-0 rounded-full bg-muted flex items-center justify-center">
            <BookOpen className="w-5 h-5 text-foreground" strokeWidth={1.75} />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-[9px] font-black uppercase tracking-[0.15em] text-muted-foreground">
              Book Completed
            </p>
            <p className="text-base font-bold text-foreground truncate leading-tight mt-0.5">
              {bookName}
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">
              {challenge
                ? `🏆 ${challenge.title} unlocked! Find it at the bottom of the ${bookName} page.`
                : 'Another book down. Keep building.'}
            </p>
          </div>
        </div>
        {/* Progress bar */}
        <motion.div
          initial={{ scaleX: 1 }}
          animate={{ scaleX: 0 }}
          transition={{ duration: DURATION / 1000, ease: 'linear' }}
          style={{ originX: 0 }}
          className="h-[2px] bg-foreground/15"
        />
      </div>
    </motion.div>
  );
}
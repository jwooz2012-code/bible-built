import React, { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { BookOpen, ChevronsDown, X } from 'lucide-react';

// One-time reminder that the whole Bible can be read inside the app.
// Home decides when it shows; this only draws it.
const STEPS = [
  { n: 1, text: 'Open any book on Home' },
  { n: 2, text: <>Switch to <span className="font-semibold text-foreground">Read Chapter</span> and tap a chapter</> },
  {
    n: 3,
    text: (
      <>
        Tap <ChevronsDown className="inline w-4 h-4 -mt-0.5 text-foreground" aria-label="auto-scroll" /> for hands-free
        auto-scroll, then <span className="font-semibold text-foreground">Mark as Read</span> when you finish
      </>
    ),
  },
];

export default function ReadingHowTo({ onShowMe, onDismiss }) {
  const cardRef = useRef(null);
  useEffect(() => {
    cardRef.current?.focus({ preventScroll: true }); // screen readers start at the card
    const onKey = (e) => { if (e.key === 'Escape') onDismiss(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onDismiss]);

  return (
    <motion.div
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center px-4"
      style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 96px)' }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      data-reading-howto
    >
      <button className="absolute inset-0 bg-black/40 cursor-default" onClick={onDismiss} aria-label="Close" tabIndex={-1} />
      <motion.div
        ref={cardRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="reading-howto-title"
        className="relative w-full max-w-sm outline-none rounded-3xl bg-card border border-border shadow-2xl p-5"
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 40, opacity: 0 }}
        transition={{ type: 'spring', damping: 26, stiffness: 300 }}
      >
        <button onClick={onDismiss} className="absolute top-3 right-3 p-1.5 rounded-lg hover:bg-muted" aria-label="Close">
          <X className="w-4 h-4 text-muted-foreground" />
        </button>
        <div className="w-11 h-11 rounded-2xl flex items-center justify-center mb-3" style={{ background: 'rgba(34,197,94,0.14)' }}>
          <BookOpen className="w-5 h-5" style={{ color: '#16A34A' }} />
        </div>
        <h2 id="reading-howto-title" className="text-lg font-bold text-foreground">Read right here in the app</h2>
        <p className="text-sm text-muted-foreground mt-0.5">Track your reading, or read the chapter itself. It's built in.</p>

        <ol className="mt-4 space-y-3">
          {STEPS.map((s) => (
            <li key={s.n} className="flex items-start gap-3">
              <span className="shrink-0 w-6 h-6 rounded-full bg-muted text-foreground text-xs font-bold flex items-center justify-center">{s.n}</span>
              <span className="text-sm text-muted-foreground leading-snug pt-0.5">{s.text}</span>
            </li>
          ))}
        </ol>

        <div className="mt-5 flex gap-2">
          <button
            onClick={onShowMe}
            className="flex-1 h-11 rounded-xl text-white text-sm font-semibold active:scale-[0.98] transition-transform"
            style={{ background: 'linear-gradient(135deg, #16A34A, #22C55E)' }}
            data-reading-howto-show
          >
            Show me
          </button>
          <button
            onClick={onDismiss}
            className="h-11 px-5 rounded-xl bg-muted text-foreground text-sm font-semibold active:scale-[0.98] transition-transform"
            data-reading-howto-dismiss
          >
            Got it
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

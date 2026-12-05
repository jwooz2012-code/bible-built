import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Share2, Loader2 } from 'lucide-react';
import html2canvas from 'html2canvas';
import { useAuth } from '@/lib/AuthContext';
import { useReadingLogsRange } from '@/components/bible/hooks/useReadingLogsRange';
import { useAllMarks, formatVerseRef } from '@/components/bible/hooks/useVerseMarks';
import { useChallengeAttempts } from '@/components/challenge/useChallengeAttempts';
import { fetchChapter } from '@/components/bible/utils/readerUtils';
import { computeRecap, recapYearFor } from '@/components/recap/recapData';
import { useHolidayDecor } from '@/components/holiday/holidaySeason';
import Snowfall from '@/components/holiday/Snowfall';

// "Year in the Word": a short set of story cards looking back at the reader's year.
// Tap the right side (or swipe left) for the next card, the left side for the previous one.

const MEDAL_STYLE = {
  gold: { label: 'Gold', color: '#FACC15' },
  silver: { label: 'Silver', color: '#CBD5E1' },
  bronze: { label: 'Bronze', color: '#FB923C' },
};

const CLOSING_VERSES = {
  christmas: {
    text: 'Glory to God in the highest, and on earth peace, good will toward men.',
    ref: 'Luke 2:14',
  },
  newYear: {
    text: '…his compassions fail not. They are new every morning: great is thy faithfulness.',
    ref: 'Lamentations 3:22-23',
  },
};

const plural = (n, one, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

function Big({ children }) {
  return <p className="text-[64px] leading-none font-black tracking-tight">{children}</p>;
}

function Eyebrow({ children }) {
  return <p className="text-[13px] font-semibold uppercase tracking-[0.2em] text-white/70 mb-4">{children}</p>;
}

function useFeaturedVerseText(mark) {
  const [text, setText] = useState(null);
  useEffect(() => {
    if (!mark) return undefined;
    let cancelled = false;
    fetchChapter(mark.bookIndex, mark.chapter)
      .then((verses) => {
        if (cancelled) return;
        const from = mark.verse;
        const to = mark.endVerse || mark.verse;
        setText(verses.filter((v) => v.number >= from && v.number <= to).map((v) => v.text).join(' '));
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [mark]);
  return text;
}

function buildCards(recap, { name, featuredText, isDecember }) {
  const cards = [];
  const { year } = recap;

  cards.push({
    id: 'intro',
    bg: 'linear-gradient(160deg, #14532D 0%, #052E16 100%)',
    body: (
      <>
        <Eyebrow>Year in the Word</Eyebrow>
        <p className="text-[44px] leading-[1.05] font-black tracking-tight">Your {year} in the Word</p>
        <p className="text-lg text-white/80 mt-5">
          {name ? `${name}, here's` : "Here's"} a look back at your year of reading.
        </p>
        <p className="text-sm text-white/50 mt-10">Tap to continue</p>
      </>
    ),
  });

  if (recap.chapters === 0) {
    cards.push({
      id: 'empty',
      bg: 'linear-gradient(160deg, #1E3A8A 0%, #0B1437 100%)',
      final: true,
      body: (
        <>
          <Eyebrow>{year}</Eyebrow>
          <p className="text-4xl font-black leading-tight">Your story in the Word starts now.</p>
          <p className="text-lg text-white/80 mt-5">Read one chapter today, and next year&apos;s recap will tell the rest.</p>
        </>
      ),
    });
    return cards;
  }

  cards.push({
    id: 'chapters',
    bg: 'linear-gradient(160deg, #1D4ED8 0%, #0B1437 100%)',
    body: (
      <>
        <Eyebrow>This year you read</Eyebrow>
        <Big>{recap.chapters.toLocaleString()}</Big>
        <p className="text-2xl font-bold mt-2">{recap.chapters === 1 ? 'chapter' : 'chapters'}</p>
        <p className="text-lg text-white/80 mt-6">on {plural(recap.daysRead, 'different day')}.</p>
      </>
    ),
  });

  const pct = recap.percentOfBible;
  cards.push({
    id: 'coverage',
    bg: 'linear-gradient(160deg, #6D28D9 0%, #1E0B3B 100%)',
    body: (
      <>
        <Eyebrow>That&apos;s</Eyebrow>
        <Big>{pct > 0 ? `${pct}%` : '<1%'}</Big>
        <p className="text-2xl font-bold mt-2">of the whole Bible</p>
        <div className="h-2.5 rounded-full bg-white/15 mt-6 overflow-hidden">
          <div className="h-full bg-white" style={{ width: `${Math.max(pct, 1)}%`, borderRadius: 999 }} />
        </div>
        {recap.booksFinished.length > 0 ? (
          <>
            <p className="text-lg text-white/85 mt-7">
              You finished {plural(recap.booksFinished.length, 'book')}:
            </p>
            <p className="text-base text-white/70 mt-2 leading-relaxed">
              {recap.booksFinished.slice(0, 8).join(', ')}
              {recap.booksFinished.length > 8 ? `, and ${recap.booksFinished.length - 8} more` : ''}
            </p>
          </>
        ) : (
          <p className="text-lg text-white/80 mt-7">Every chapter counts.</p>
        )}
      </>
    ),
  });

  if (recap.topBook) {
    cards.push({
      id: 'top-book',
      bg: 'linear-gradient(160deg, #B45309 0%, #3B1A05 100%)',
      body: (
        <>
          <Eyebrow>Your top book</Eyebrow>
          <p className="text-[52px] leading-none font-black tracking-tight">{recap.topBook.name}</p>
          <p className="text-xl font-semibold mt-3">{plural(recap.topBook.chapters, 'chapter')} read</p>
          {recap.favoriteDay && (
            <p className="text-lg text-white/80 mt-10">
              Your favorite day to read? <span className="font-semibold text-white">{recap.favoriteDay}.</span>
            </p>
          )}
        </>
      ),
    });
  }

  cards.push({
    id: 'streak',
    bg: 'linear-gradient(160deg, #DC2626 0%, #3B0A0A 100%)',
    body: (
      <>
        <Eyebrow>Your longest streak</Eyebrow>
        <Big>{recap.longestStreak}</Big>
        <p className="text-2xl font-bold mt-2">{recap.longestStreak === 1 ? 'day' : 'days in a row'}</p>
        <p className="text-lg text-white/80 mt-6">
          {recap.longestStreak >= 30
            ? 'That is real faithfulness.'
            : recap.longestStreak >= 7
              ? 'A habit taking root.'
              : 'Every streak starts with one day.'}
        </p>
      </>
    ),
  });

  if (recap.highlightCount > 0 || recap.noteCount > 0) {
    const mark = recap.featuredHighlight;
    cards.push({
      id: 'highlights',
      bg: 'linear-gradient(160deg, #0F766E 0%, #042F2E 100%)',
      body: (
        <>
          <Eyebrow>Words that stood out</Eyebrow>
          <p className="text-2xl font-bold leading-snug">
            {[
              recap.highlightCount > 0 && `You highlighted ${plural(recap.highlightCount, 'verse')}`,
              recap.noteCount > 0 && `wrote ${plural(recap.noteCount, 'note')}`,
            ].filter(Boolean).join(' and ')}.
          </p>
          {mark && featuredText && (
            <div className="mt-8 p-5" style={{ background: 'rgba(255,255,255,0.1)', border: '1px solid rgba(255,255,255,0.15)', borderRadius: 16 }}>
              <p className="text-lg font-serif leading-relaxed">“{featuredText}”</p>
              <p className="text-sm text-white/70 mt-3">
                {formatVerseRef(mark.bookName, mark.chapter, mark.verse, mark.endVerse)}
              </p>
            </div>
          )}
        </>
      ),
    });
  }

  if (recap.badges.length > 0 || recap.medals.length > 0) {
    cards.push({
      id: 'achievements',
      bg: 'linear-gradient(160deg, #4338CA 0%, #13103B 100%)',
      body: (
        <>
          <Eyebrow>Earned this year</Eyebrow>
          {recap.badges.length > 0 && (
            <>
              <p className="text-2xl font-bold">{plural(recap.badges.length, 'badge')}</p>
              <div className="flex flex-wrap gap-2 mt-3">
                {recap.badges.slice(0, 8).map((title) => (
                  <span key={title} className="px-3 py-1.5 text-sm font-medium" style={{ borderRadius: 999, background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.15)' }}>
                    {title}
                  </span>
                ))}
              </div>
            </>
          )}
          {recap.medals.length > 0 && (
            <>
              <p className={`text-2xl font-bold ${recap.badges.length > 0 ? 'mt-8' : ''}`}>
                {plural(recap.medals.length, 'challenge medal')}
              </p>
              <div className="mt-3 space-y-2">
                {recap.medals.map((m) => (
                  <p key={m.book} className="text-lg flex items-center gap-2.5">
                    <span className="inline-block w-3.5 h-3.5" style={{ background: MEDAL_STYLE[m.medal]?.color, borderRadius: 999 }} />
                    {MEDAL_STYLE[m.medal]?.label} in {m.book}
                  </p>
                ))}
              </div>
            </>
          )}
        </>
      ),
    });
  }

  const verse = isDecember ? CLOSING_VERSES.christmas : CLOSING_VERSES.newYear;
  cards.push({
    id: 'finale',
    final: true,
    shareable: true,
    bg: isDecember
      ? 'linear-gradient(160deg, #991B1B 0%, #14532D 100%)'
      : 'linear-gradient(160deg, #1E3A8A 0%, #0B1437 100%)',
    body: (
      <>
        <Eyebrow>{year} in the Word</Eyebrow>
        <div className="grid grid-cols-2 gap-3">
          {[
            [recap.chapters.toLocaleString(), recap.chapters === 1 ? 'chapter' : 'chapters'],
            [recap.daysRead.toLocaleString(), recap.daysRead === 1 ? 'day read' : 'days read'],
            [String(recap.longestStreak), 'day streak'],
            [pct > 0 ? `${pct}%` : '<1%', 'of the Bible'],
          ].map(([value, label]) => (
            <div key={label} className="p-4" style={{ background: 'rgba(255,255,255,0.1)', border: '1px solid rgba(255,255,255,0.15)', borderRadius: 16 }}>
              <p className="text-3xl font-black">{value}</p>
              <p className="text-sm text-white/75 mt-0.5">{label}</p>
            </div>
          ))}
        </div>
        {recap.topBook && <p className="text-base text-white/80 mt-5">Top book: <span className="font-semibold text-white">{recap.topBook.name}</span></p>}
        <p className="text-lg font-serif leading-relaxed mt-7">“{verse.text}”</p>
        <p className="text-sm text-white/70 mt-2">{verse.ref}</p>
        <p className="text-xs font-semibold tracking-[0.2em] uppercase text-white/50 mt-8">Bible Built</p>
      </>
    ),
  });

  return cards;
}

export default function YearRecap() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const userId = user?.id;
  const { showDecor } = useHolidayDecor();

  const params = new URLSearchParams(location.search);
  const now = new Date();
  const year = Number(params.get('year')) || recapYearFor(now) || now.getFullYear();
  const isDecember = now.getMonth() === 11;

  const { data: logs = [], isLoading: logsLoading } = useReadingLogsRange(userId, '0000-01-01', '9999-12-31');
  const { data: marks = [], isLoading: marksLoading } = useAllMarks(userId);
  const { data: attempts = [], isLoading: attemptsLoading } = useChallengeAttempts(userId);
  const loading = logsLoading || marksLoading || attemptsLoading;

  const recap = useMemo(
    () => (loading ? null : computeRecap({ logs, marks, attempts, user, year })),
    [loading, logs, marks, attempts, user, year],
  );
  const featuredText = useFeaturedVerseText(recap?.featuredHighlight || null);
  const name = user?.displayName || user?.full_name?.split(' ')[0] || '';
  const cards = useMemo(
    () => (recap ? buildCards(recap, { name, featuredText, isDecember }) : []),
    [recap, name, featuredText, isDecember],
  );

  const [index, setIndex] = useState(0);
  const [sharing, setSharing] = useState(false);
  const cardRef = useRef(null);
  const card = cards[Math.min(index, cards.length - 1)];

  const close = useCallback(() => navigate(location.state?.returnTo || '/home'), [navigate, location.state]);
  const next = useCallback(() => setIndex((i) => Math.min(i + 1, cards.length - 1)), [cards.length]);
  const prev = useCallback(() => setIndex((i) => Math.max(i - 1, 0)), []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'ArrowRight' || e.key === ' ') next();
      else if (e.key === 'ArrowLeft') prev();
      else if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [next, prev, close]);

  // A mouse swipe ends with a click; only a click that barely moved counts as a tap,
  // so a swipe moves just one card.
  const pointerDownX = useRef(null);
  const onTap = (e) => {
    if (e.target.closest('button')) return;
    if (pointerDownX.current !== null && Math.abs(e.clientX - pointerDownX.current) > 10) return;
    const x = e.clientX / window.innerWidth;
    if (x < 0.3) prev();
    else next();
  };

  const share = async () => {
    if (!cardRef.current || sharing) return;
    setSharing(true);
    try {
      const canvas = await html2canvas(cardRef.current, { scale: 2, useCORS: true, backgroundColor: null });
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      const file = blob && new File([blob], `bible-built-${year}.png`, { type: 'image/png' });
      if (file && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: `My ${year} in the Word` }).catch(() => {});
      } else {
        const link = document.createElement('a');
        link.href = canvas.toDataURL('image/png');
        link.download = `bible-built-${year}.png`;
        link.click();
      }
    } catch (err) {
      console.error('Recap share failed:', err);
    } finally {
      setSharing(false);
    }
  };

  if (!card) {
    return (
      <div className="fixed inset-0 z-[70] flex items-center justify-center" style={{ background: '#052E16' }}>
        <Loader2 className="w-6 h-6 text-white/80 animate-spin" />
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-[70] text-white select-none overflow-hidden"
      style={{ background: card.bg, transition: 'background 400ms ease' }}
      onPointerDown={(e) => { pointerDownX.current = e.clientX; }}
      onClick={onTap}
      data-recap-card={card.id}
    >
      {showDecor && <Snowfall />}

      {/* Progress segments + close */}
      <div className="absolute left-0 right-0 top-0 px-4 z-10" style={{ paddingTop: 'max(1rem, env(safe-area-inset-top))' }}>
        <div className="flex gap-1.5">
          {cards.map((c, i) => (
            <div key={c.id} className="h-1 flex-1 overflow-hidden" style={{ background: 'rgba(255,255,255,0.25)', borderRadius: 999 }}>
              <div className="h-full bg-white transition-all duration-300" style={{ width: i <= index ? '100%' : '0%' }} />
            </div>
          ))}
        </div>
        <div className="flex justify-end mt-3">
          <button onClick={close} className="p-2 -mr-2" aria-label="Close recap">
            <X className="w-6 h-6 text-white/90" />
          </button>
        </div>
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={card.id}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -12 }}
          transition={{ duration: 0.25 }}
          drag="x"
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={0.2}
          onDragEnd={(_, info) => { if (info.offset.x < -60) next(); else if (info.offset.x > 60) prev(); }}
          className="absolute inset-0 flex flex-col justify-center px-7"
          style={{ paddingTop: 'calc(5rem + env(safe-area-inset-top))', paddingBottom: 'calc(7rem + env(safe-area-inset-bottom))' }}
        >
          <div ref={cardRef} className="max-w-md w-full mx-auto" style={card.shareable ? { background: card.bg, padding: 24, margin: '-24px auto', borderRadius: 24 } : undefined}>
            {card.body}
          </div>
        </motion.div>
      </AnimatePresence>

      {card.final && (
        <div className="absolute left-0 right-0 bottom-0 px-7 z-10" style={{ paddingBottom: 'calc(1.5rem + env(safe-area-inset-bottom))' }}>
          <div className="max-w-md mx-auto flex gap-3">
            {card.shareable && (
              <button
                onClick={share}
                disabled={sharing}
                className="flex-1 h-12 bg-white text-zinc-900 font-semibold flex items-center justify-center gap-2 disabled:opacity-70"
                style={{ borderRadius: 999 }}
              >
                {sharing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Share2 className="w-4 h-4" />}
                Share
              </button>
            )}
            <button
              onClick={close}
              className="flex-1 h-12 font-semibold"
              style={{ borderRadius: 999, background: 'rgba(255,255,255,0.15)', border: '1px solid rgba(255,255,255,0.25)' }}
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

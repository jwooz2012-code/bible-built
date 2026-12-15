import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Share2, Loader2 } from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import { triggerHaptic } from '@/components/utils/haptics';
import { useReadingLogsRange } from '@/components/bible/hooks/useReadingLogsRange';
import { useAllMarks, formatVerseRef } from '@/components/bible/hooks/useVerseMarks';
import { useChallengeAttempts } from '@/components/challenge/useChallengeAttempts';
import { fetchChapter } from '@/components/bible/utils/readerUtils';
import confetti from 'canvas-confetti';
import { computeRecap, recapYearFor, MONTHS } from '@/components/recap/recapData';
import { useHolidayDecor, festiveConfetti, prefersReducedMotion } from '@/components/holiday/holidaySeason';
import Snowfall from '@/components/holiday/Snowfall';

// The picture tool for Share loads on its own (not with the app), once the last card is near.
const loadHtml2canvas = () => import('html2canvas').then((m) => m.default);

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

// Counts up to a number when its card appears (straight to it for Reduce Motion).
function CountUp({ value, format = (n) => n.toLocaleString() }) {
  const [shown, setShown] = useState(() => (prefersReducedMotion() ? value : 0));
  useEffect(() => {
    if (prefersReducedMotion() || value <= 0) { setShown(value); return undefined; }
    let frame;
    const startAt = performance.now();
    const duration = Math.min(1400, 600 + value * 4);
    const tick = (now) => {
      const t = Math.min(1, (now - startAt) / duration);
      setShown(Math.round(value * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return format(shown);
}

function Glass({ children, className = '' }) {
  return (
    <div className={`p-5 ${className}`} style={{ background: 'rgba(255,255,255,0.1)', border: '1px solid rgba(255,255,255,0.15)', borderRadius: 16 }}>
      {children}
    </div>
  );
}

const hoursText = (minutes) => {
  if (minutes < 60) return plural(minutes, 'minute');
  const hours = Math.round(minutes / 6) / 10; // one decimal
  return `${Number.isInteger(hours) ? hours : hours.toFixed(1)} hours`;
};

// "38% more than 2025", "2.5× your 2025", or just "way up" after a very light year.
const growthText = ({ percent, lastYear, small }) => {
  if (small && percent >= 100) return `Way up from ${lastYear}!`;
  if (percent < 100) return `That's ${percent}% more than ${lastYear}!`;
  const times = (percent + 100) / 100;
  return `That's ${times >= 10 ? Math.round(times) : Math.round(times * 10) / 10}× your ${lastYear}!`;
};

const dayText = (dateKey) => {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: 'long', day: 'numeric' });
};

function buildCards(recap, { name, featuredText, isDecember, onPlan }) {
  const cards = [];
  const { year } = recap;
  const light = recap.reads < 10; // a lighter year: warmer, simpler wording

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
      body: (
        <>
          <Eyebrow>{year}</Eyebrow>
          <p className="text-4xl font-black leading-tight">Your story in the Word starts now.</p>
          <p className="text-lg text-white/80 mt-5">Read one chapter today, and next year&apos;s recap will tell the rest. 🌱</p>
        </>
      ),
    });
    cards.push(goalCard(recap, onPlan, true));
    return cards;
  }

  cards.push({
    id: 'chapters',
    bg: 'linear-gradient(160deg, #1D4ED8 0%, #0B1437 100%)',
    body: (
      <>
        <Eyebrow>This year you read</Eyebrow>
        <Big><CountUp value={recap.reads} /></Big>
        <p className="text-2xl font-bold mt-2">{recap.reads === 1 ? 'chapter' : 'chapters'}</p>
        <p className="text-lg text-white/80 mt-6">on {plural(recap.daysRead, 'different day')}.</p>
        <Glass className="mt-6">
          <p className="text-lg leading-snug">
            That&apos;s <span className="font-bold">{plural(recap.verses, 'verse')}</span>, about{' '}
            <span className="font-bold">{recap.words.toLocaleString()} words</span> of Scripture. ✨
          </p>
        </Glass>
        {recap.growth ? (
          <p className="text-lg font-semibold mt-4">
            📈 {growthText(recap.growth)}
          </p>
        ) : recap.firstYear ? (
          <p className="text-lg font-semibold mt-4">Your first year with Bible Built. What a start! 🌱</p>
        ) : null}
        {recap.rereadChapters > 0 && (
          <p className="text-base text-white/70 mt-3">
            And you came back to some favorites: {plural(recap.rereadChapters, 'chapter')} read more than once.
          </p>
        )}
        {light && <p className="text-base text-white/70 mt-3">Every chapter is a seed planted. 🌱</p>}
      </>
    ),
  });

  if (recap.reads >= 5) {
    const c = recap.comparison;
    cards.push({
      id: 'distance',
      bg: 'linear-gradient(160deg, #0E7490 0%, #082F49 100%)',
      body: (
        <>
          <Eyebrow>How far you went</Eyebrow>
          <p className="text-[52px] leading-none font-black tracking-tight">{hoursText(recap.minutes)}</p>
          <p className="text-xl font-semibold mt-3">in the Word this year</p>
          <p className="text-lg text-white/80 mt-5">
            {recap.minutes >= 60 ? <>That&apos;s {recap.minutes.toLocaleString()} minutes, about </> : 'About '}
            <span className="font-bold text-white">{plural(recap.minutesPerDay, 'minute')}</span> on each day you read.
          </p>
          {c && (
            <Glass className="mt-8">
              <p className="text-lg leading-snug">
                That&apos;s like reading <span className="font-bold">{c.label}</span>
                {c.times >= 2 ? <> <span className="font-bold">{c.times} times</span> over</> : ''}. 📖
              </p>
            </Glass>
          )}
        </>
      ),
    });
  }

  const pct = recap.percentOfBible;
  cards.push({
    id: 'coverage',
    bg: 'linear-gradient(160deg, #6D28D9 0%, #1E0B3B 100%)',
    confetti: recap.booksFinished.length > 0,
    body: (
      <>
        <Eyebrow>That&apos;s</Eyebrow>
        <Big>{pct > 0 ? <CountUp value={pct} format={(n) => `${n}%`} /> : '<1%'}</Big>
        <p className="text-2xl font-bold mt-2">of the whole Bible</p>
        <div className="h-2.5 rounded-full bg-white/15 mt-6 overflow-hidden">
          <motion.div
            className="h-full bg-white"
            initial={{ width: 0 }}
            animate={{ width: `${Math.max(pct, 1)}%` }}
            transition={{ duration: 1, ease: 'easeOut', delay: 0.2 }}
            style={{ borderRadius: 999 }}
          />
        </div>
        {recap.booksFinished.length > 0 ? (
          <>
            <p className="text-lg text-white/85 mt-7">
              You finished {plural(recap.booksFinished.length, 'book')}! 🎉
            </p>
            <p className="text-base text-white/70 mt-2 leading-relaxed">
              {recap.booksFinished.slice(0, 8).join(', ')}
              {recap.booksFinished.length > 8 ? `, and ${recap.booksFinished.length - 8} more` : ''}
            </p>
          </>
        ) : (
          <p className="text-lg text-white/80 mt-7">{light ? 'Small steps still move you forward.' : 'Every chapter counts.'}</p>
        )}
        {recap.testamentSplit && (
          <div className="mt-8">
            <div className="flex h-2.5 rounded-full overflow-hidden bg-white/15" aria-hidden="true">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${recap.testamentSplit.ot}%` }}
                transition={{ duration: 0.8, ease: 'easeOut', delay: 0.4 }}
                style={{ background: '#FBBF24' }}
              />
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${recap.testamentSplit.nt}%` }}
                transition={{ duration: 0.8, ease: 'easeOut', delay: 0.4 }}
                style={{ background: '#7DD3FC' }}
              />
            </div>
            <p className="text-sm text-white/80 mt-2.5 flex justify-between gap-3">
              {recap.testamentSplit.ot > 0 && <span><span style={{ color: '#FBBF24' }}>●</span> Old Testament {recap.testamentSplit.ot}%</span>}
              {recap.testamentSplit.nt > 0 && <span><span style={{ color: '#7DD3FC' }}>●</span> New Testament {recap.testamentSplit.nt}%</span>}
            </p>
          </div>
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
          {recap.booksTouched > 1 && (
            <p className="text-lg text-white/80 mt-10">
              Out of <span className="font-semibold text-white">{recap.booksTouched} books</span> you opened this year.
            </p>
          )}
          {recap.mostRead && (
            <Glass className="mt-6">
              <p className="text-sm text-white/70">Your most-visited chapter</p>
              <p className="text-2xl font-bold mt-1">{recap.mostRead.label}</p>
              <p className="text-base text-white/80 mt-0.5">read {recap.mostRead.times} times 💛</p>
            </Glass>
          )}
        </>
      ),
    });
  }

  const persona = recap.personality;
  if (persona) {
    cards.push({
      id: 'personality',
      bg: 'linear-gradient(160deg, #A21CAF 0%, #2E0A3B 100%)',
      body: (
        <>
          <Eyebrow>Your reading personality</Eyebrow>
          <motion.p
            initial={{ scale: 0.85, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', damping: 14, stiffness: 160, delay: 0.15 }}
            className="text-[46px] leading-[1.05] font-black tracking-tight"
          >
            {persona.title}
          </motion.p>
          <p className="text-lg text-white/85 mt-4">
            {persona.line}
            {recap.timeOfDay ? ` Plus, you're ${recap.timeOfDay.nickname} ${recap.timeOfDay.emoji}` : ''}
          </p>
          <Glass className="mt-8">
            <p className="text-lg font-serif leading-relaxed">“{persona.verse}”</p>
            <p className="text-sm text-white/70 mt-3">{persona.ref}</p>
          </Glass>
        </>
      ),
    });
  }

  if (recap.timeOfDay || (recap.favoriteDay && recap.daysRead >= 3)) {
    const t = recap.timeOfDay;
    cards.push({
      id: 'when',
      bg: t?.key === 'night'
        ? 'linear-gradient(160deg, #312E81 0%, #0B0B2B 100%)'
        : t?.key === 'evening'
          ? 'linear-gradient(160deg, #C2410C 0%, #3B0D2E 100%)'
          : 'linear-gradient(160deg, #CA8A04 0%, #3B2A05 100%)',
      body: (
        <>
          <Eyebrow>When you read</Eyebrow>
          {t ? (
            <>
              <p className="text-[64px] leading-none">{t.emoji}</p>
              <p className="text-[40px] leading-[1.05] font-black tracking-tight mt-4">Mostly {t.label}</p>
              <p className="text-lg text-white/80 mt-3">{t.share >= 90 ? 'Almost every day you read.' : `${t.share}% of the days you read.`}</p>
            </>
          ) : null}
          {recap.favoriteDay && recap.daysRead >= 3 && (
            <p className={`text-lg text-white/85 ${t ? 'mt-8' : ''}`}>
              {t ? 'And your favorite day? ' : ''}
              {!t && <span className="block text-[40px] leading-[1.05] font-black tracking-tight mb-3">{recap.favoriteDay}</span>}
              {t ? <span className="font-semibold text-white">{recap.favoriteDay}.</span> : 'were your favorite day to open the Word.'}
            </p>
          )}
        </>
      ),
    });
  }

  if (recap.bestMonth && recap.daysRead >= 3) {
    const max = Math.max(...recap.monthCounts, 1);
    cards.push({
      id: 'month',
      bg: 'linear-gradient(160deg, #047857 0%, #022C22 100%)',
      body: (
        <>
          <Eyebrow>Your biggest month</Eyebrow>
          <p className="text-[52px] leading-none font-black tracking-tight">{recap.bestMonth.name}</p>
          <p className="text-xl font-semibold mt-3">{plural(recap.bestMonth.reads, 'chapter')} read</p>
          <div className="flex items-end gap-1.5 h-28 mt-10" aria-hidden="true">
            {recap.monthCounts.map((n, i) => (
              <div key={i} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                <motion.div
                  className="w-full"
                  initial={{ height: 0 }}
                  animate={{ height: `${Math.max(n > 0 ? 6 : 2, (n / max) * 100)}%` }}
                  transition={{ duration: 0.6, delay: 0.1 + i * 0.04, ease: 'easeOut' }}
                  style={{ borderRadius: 4, background: i === recap.bestMonth.index ? '#FFFFFF' : 'rgba(255,255,255,0.3)' }}
                />
                <span className="text-[10px] text-white/60">{MONTHS[i][0]}</span>
              </div>
            ))}
          </div>
          {recap.biggestDay && (
            <p className="text-lg text-white/85 mt-8">
              Your biggest day: <span className="font-semibold text-white">{dayText(recap.biggestDay.dateKey)}</span>,
              with {plural(recap.biggestDay.reads, 'chapter')}. 🔥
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
        <Big><CountUp value={recap.longestStreak} /></Big>
        <p className="text-2xl font-bold mt-2">{recap.longestStreak === 1 ? 'day' : 'days in a row'} 🔥</p>
        <p className="text-lg text-white/80 mt-6">
          {recap.longestStreak >= 100
            ? 'Remarkable. That is real faithfulness.'
            : recap.longestStreak >= 30
              ? 'That is real faithfulness.'
              : recap.longestStreak >= 7
                ? 'A habit taking root.'
                : 'Every streak starts with one day. Yours is waiting.'}
        </p>
      </>
    ),
  });

  if (recap.firstRead) {
    cards.push({
      id: 'first',
      bg: 'linear-gradient(160deg, #0369A1 0%, #0C1E3B 100%)',
      body: (
        <>
          <Eyebrow>Where it began</Eyebrow>
          <p className="text-lg text-white/80">Your first chapter of {year} was</p>
          <p className="text-[48px] leading-[1.05] font-black tracking-tight mt-3">
            {recap.firstRead.book} {recap.firstRead.chapter}
          </p>
          <p className="text-xl font-semibold mt-3">on {dayText(recap.firstRead.dateKey)}.</p>
          <p className="text-lg text-white/80 mt-10">
            {recap.reads > 1 ? `${plural(recap.reads - 1, 'chapter')} later, look how far you've come.` : 'One chapter, and the story began.'}
          </p>
        </>
      ),
    });
  }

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
              recap.noteCount > 0 && `${recap.highlightCount > 0 ? 'wrote' : 'You wrote'} ${plural(recap.noteCount, 'note')}`,
            ].filter(Boolean).join(' and ')}.
          </p>
          {mark && featuredText && (
            <Glass className="mt-8">
              <p className="text-lg font-serif leading-relaxed">“{featuredText}”</p>
              <p className="text-sm text-white/70 mt-3">
                {formatVerseRef(mark.bookName, mark.chapter, mark.verse, mark.endVerse)}
              </p>
            </Glass>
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
              <p className="text-2xl font-bold">{plural(recap.badges.length, 'badge')} 🏅</p>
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

  cards.push(goalCard(recap, onPlan, false));

  const verse = isDecember ? CLOSING_VERSES.christmas : CLOSING_VERSES.newYear;
  cards.push({
    id: 'finale',
    final: true,
    shareable: true,
    confetti: true,
    bg: isDecember
      ? 'linear-gradient(160deg, #991B1B 0%, #14532D 100%)'
      : 'linear-gradient(160deg, #1E3A8A 0%, #0B1437 100%)',
    verse,
    body: (
      <>
        <Eyebrow>{year} in the Word</Eyebrow>
        {persona && <p className="text-[28px] leading-tight font-black tracking-tight -mt-1 mb-4">{persona.title}</p>}
        <div className="grid grid-cols-2 gap-3">
          {finaleStats(recap).map(([value, label]) => (
            <div key={label} className="p-4" style={{ background: 'rgba(255,255,255,0.1)', border: '1px solid rgba(255,255,255,0.15)', borderRadius: 16 }}>
              <p className="text-3xl font-black">{value}</p>
              <p className="text-sm text-white/75 mt-0.5">{label}</p>
            </div>
          ))}
        </div>
        {recap.topBook && <p className="text-base text-white/80 mt-5">Top book: <span className="font-semibold text-white">{recap.topBook.name}</span></p>}
        <p className="text-lg font-serif leading-relaxed mt-6">“{verse.text}”</p>
        <p className="text-sm text-white/70 mt-2">{verse.ref}</p>
      </>
    ),
  });

  return cards;
}

function finaleStats(recap) {
  const hours = Math.round(recap.minutes / 6) / 10;
  return [
    [recap.reads.toLocaleString(), recap.reads === 1 ? 'chapter' : 'chapters'],
    [recap.verses.toLocaleString(), recap.verses === 1 ? 'verse' : 'verses'],
    recap.minutes < 60
      ? [String(recap.minutes), recap.minutes === 1 ? 'minute reading' : 'minutes reading']
      : [hours.toLocaleString(), hours === 1 ? 'hour reading' : 'hours reading'],
    [String(recap.longestStreak), 'day streak'],
  ];
}

// Looking ahead: a doable goal for next year, from this year's pace.
function goalCard(recap, onPlan, isFinal) {
  const g = recap.goal;
  return {
    id: 'goal',
    final: isFinal,
    bg: 'linear-gradient(160deg, #15803D 0%, #0B1437 100%)',
    body: (
      <>
        <Eyebrow>Looking ahead to {g.nextYear}</Eyebrow>
        <p className="text-[34px] leading-[1.1] font-black tracking-tight">
          Read {g.perWeek} chapters a week…
        </p>
        <p className="text-2xl font-bold text-white/90 mt-3">
          …and you&apos;ll finish {g.label} by {g.byMonth}. ✨
        </p>
        <p className="text-lg text-white/75 mt-6">
          {recap.chapters > 0 ? 'A steady, doable pace, built on the year you just had. You can do this.' : 'A few minutes a day is all it takes to begin.'}
        </p>
        <button
          onClick={onPlan}
          className="mt-8 h-12 px-6 bg-white text-zinc-900 font-semibold inline-flex items-center gap-2"
          style={{ borderRadius: 999 }}
        >
          Make a plan for {g.nextYear}
        </button>
      </>
    ),
  };
}

// The picture that's shared: a 9:16 story card (1080×1920 when saved), drawn off screen.
function ShareCard({ recap, bg, verse, innerRef }) {
  const persona = recap.personality;
  return (
    <div aria-hidden="true" style={{ position: 'fixed', left: -10000, top: 0, pointerEvents: 'none' }}>
      <div
        ref={innerRef}
        style={{ width: 360, height: 640, background: bg, color: '#fff', padding: '44px 30px 34px', display: 'flex', flexDirection: 'column', fontFamily: 'inherit' }}
      >
        <p style={{ fontSize: 12, fontWeight: 600, letterSpacing: '0.2em', textTransform: 'uppercase', opacity: 0.75 }}>My {recap.year} in the Word</p>
        <p style={{ fontSize: persona ? 38 : 44, fontWeight: 900, lineHeight: 1.05, letterSpacing: '-0.02em', marginTop: 14 }}>
          {persona ? persona.title : `${recap.reads.toLocaleString()} chapters`}
        </p>
        {persona && <p style={{ fontSize: 15, opacity: 0.85, marginTop: 10, lineHeight: 1.4 }}>{persona.line}</p>}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 26 }}>
          {finaleStats(recap).map(([value, label]) => (
            <div key={label} style={{ background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.18)', borderRadius: 16, padding: '14px 14px 12px' }}>
              <p style={{ fontSize: 28, fontWeight: 900, lineHeight: 1.1 }}>{value}</p>
              <p style={{ fontSize: 12, opacity: 0.8, marginTop: 2 }}>{label}</p>
            </div>
          ))}
        </div>
        {recap.topBook && (
          <p style={{ fontSize: 14, opacity: 0.85, marginTop: 18 }}>
            Top book: <span style={{ fontWeight: 700 }}>{recap.topBook.name}</span>
            {recap.booksFinished.length > 0 ? ` · ${plural(recap.booksFinished.length, 'book')} finished` : ''}
          </p>
        )}
        <div style={{ flex: 1 }} />
        <p style={{ fontSize: 16, lineHeight: 1.5, fontFamily: 'Georgia, serif' }}>“{verse.text}”</p>
        <p style={{ fontSize: 12, opacity: 0.75, marginTop: 6 }}>{verse.ref}</p>
        <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.25em', textTransform: 'uppercase', opacity: 0.6, marginTop: 22 }}>Bible Built</p>
      </div>
    </div>
  );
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
  const close = useCallback(() => navigate(location.state?.returnTo || '/home'), [navigate, location.state]);
  const goToPlans = useCallback(() => navigate('/plans'), [navigate]);
  const cards = useMemo(
    () => (recap ? buildCards(recap, { name, featuredText, isDecember, onPlan: goToPlans }) : []),
    [recap, name, featuredText, isDecember, goToPlans],
  );

  const [index, setIndex] = useState(0);
  const [sharing, setSharing] = useState(false);
  const shareRef = useRef(null);
  const card = cards[Math.min(index, cards.length - 1)];

  // A light tap on each move to another card (not on opening).
  const firstCard = useRef(true);
  useEffect(() => {
    if (firstCard.current) { firstCard.current = false; return; }
    triggerHaptic();
  }, [index]);

  // Start loading the Share picture tool a couple of cards before the end, so Share is quick.
  useEffect(() => {
    if (cards.length && index >= cards.length - 3) loadHtml2canvas().catch(() => {});
  }, [index, cards.length]);

  // A burst of confetti on the cards that celebrate something.
  useEffect(() => {
    if (!card?.confetti || prefersReducedMotion()) return undefined;
    const t = setTimeout(() => {
      confetti(festiveConfetti({ particleCount: 90, spread: 80, startVelocity: 38, origin: { y: 0.35 }, zIndex: 80, disableForReducedMotion: true }, showDecor));
    }, 350);
    return () => clearTimeout(t);
  }, [card?.id, card?.confetti, showDecor]);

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
    if (!shareRef.current || sharing) return;
    setSharing(true);
    try {
      const html2canvas = await loadHtml2canvas();
      const canvas = await html2canvas(shareRef.current, { scale: 3, useCORS: true, backgroundColor: null });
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
      {showDecor && <Snowfall flakes count={26} />}
      {card.shareable && recap && <ShareCard recap={recap} bg={card.bg} verse={card.verse} innerRef={shareRef} />}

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
          <div className="max-w-md w-full mx-auto">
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

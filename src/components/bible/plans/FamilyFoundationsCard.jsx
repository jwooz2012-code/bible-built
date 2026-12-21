import { useMemo, useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { CheckCircle2, BookOpen, ChevronRight, ChevronLeft, Pencil } from 'lucide-react';
import { triggerHaptic } from '@/components/utils/haptics';
import { useMarkTodayComplete } from '@/components/bible/hooks/useMarkTodayComplete';
import RestDayCheck from '@/components/streak/RestDayCheck';
import PlanReadButton from '@/components/bible/plans/PlanReadButton';
import { BIBLE_BOOKS, generateChapterId } from '@/components/bible/bibleData';
import { formatDateKey } from '@/components/bible/utils/dateUtils';
import {
  FF_START, FF_END, REST_VERSE,
  familyFoundationsDay, familyFoundationsDays, familyFoundationsProgress, weekdayOf, stepKey,
} from '@/components/bible/plans/familyFoundations2027';

const ORANGE = 'hsl(25 95% 53%)';
const GREEN = 'hsl(142 70% 35%)';
const BLUE = 'hsl(217 91% 55%)';
const REST = 'hsl(199 70% 45%)';

const shortDay = (key) => {
  const d = new Date(`${key}T00:00:00`);
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
};

// Home's "Today" card for the Family Foundations 2027 plan. Unlike other plans it
// follows the calendar: today's chapter is the one printed for today's date.
export default function FamilyFoundationsCard({ plan, allTimeLogs = [], todayKey, onOpenPlanModal, onOpenPlanPreview, userId, onReadChapter }) {
  const { markTodayComplete, isPending } = useMarkTodayComplete();
  const [viewKey, setViewKey] = useState(todayKey);
  useEffect(() => { setViewKey(todayKey); }, [todayKey]);

  const progress = useMemo(() => familyFoundationsProgress(allTimeLogs), [allTimeLogs]);
  const lo = todayKey < FF_START ? todayKey : FF_START;
  const hi = todayKey > FF_END ? todayKey : FF_END;
  // Sundays are skipped when stepping through days, except today's own Sunday.
  const step = (key, dir) => {
    let k = stepKey(key, dir);
    while (k >= lo && k <= hi && weekdayOf(k) === 0 && k !== todayKey) k = stepKey(k, dir);
    return k >= lo && k <= hi ? k : null;
  };
  const prevKey = step(viewKey, -1);
  const nextKey = step(viewKey, 1);
  const isToday = viewKey === todayKey;

  const day = familyFoundationsDay(viewKey);
  const state = day ? progress.get(day.date) : null;
  const isComplete = !!state?.done;
  const beforeStart = viewKey < FF_START;
  const afterEnd = viewKey > FF_END;
  const isRest = !day && !beforeStart && !afterEnd;
  // On a rest day, the chapters from the past week to reflect on, e.g. "Acts 19–21".
  const weekReading = useMemo(() => {
    if (!isRest) return '';
    const [y, m, dd] = viewKey.split('-').map(Number);
    const from = new Date(Date.UTC(y, m - 1, dd - 6)).toISOString().slice(0, 10);
    const byBook = [];
    for (const d of familyFoundationsDays()) {
      if (d.date < from || d.date >= viewKey) continue;
      const last = byBook[byBook.length - 1];
      if (last && last.book === d.bookName) { if (!last.chapters.includes(d.chapter)) last.chapters.push(d.chapter); }
      else byBook.push({ book: d.bookName, chapters: [d.chapter] });
    }
    return byBook.map(({ book, chapters }) => {
      const lo = chapters[0], hi = chapters[chapters.length - 1];
      return lo === hi ? `${book} ${lo}` : `${book} ${lo}–${hi}`;
    }).join(' and ');
  }, [isRest, viewKey]);
  const upcoming = useMemo(() => {
    const from = viewKey < FF_START ? FF_START : viewKey;
    return familyFoundationsDays().find((d) => d.date > viewKey && d.date >= from) || null;
  }, [viewKey]);
  const finished = useMemo(() => [...progress.values()].filter((p) => p.done).length, [progress]);
  const total = familyFoundationsDays().length;

  const handleMark = () => {
    // Each day is checked off on that day, so only today's reading has a button.
    if (!day || !isToday || isComplete || isPending) return;
    triggerHaptic();
    // The card decides when a check is still owed (twice on Dec 31), so every tap saves one read.
    markTodayComplete({ userId, allTimeLogs: [], todayAssignments: [{ bookName: day.bookName, chapter: day.chapter }] });
  };

  // Only Dec 31 needs a note: Revelation 22 is read twice that day.
  const readLabel = day?.need === 2 ? `Read twice today · ${Math.min(state?.got || 0, 2)} of 2` : '';
  const label = beforeStart
    ? 'Coming Up'
    : afterEnd
    ? 'Plan Finished'
    : isRest
    ? 'Sunday · Day of Rest'
    : isToday
    ? "Today's Reading"
    : shortDay(viewKey);
  const accent = isRest ? REST : isComplete || afterEnd ? GREEN : isToday || beforeStart ? ORANGE : BLUE;

  const cardStyle = {
    background: isComplete || afterEnd ? 'hsl(var(--card))' : 'color-mix(in srgb, hsl(var(--card)) 60%, hsl(var(--background)) 40%)',
    border: `1px solid color-mix(in srgb, ${accent} 22%, hsl(var(--border)) 78%)`,
    borderLeft: `3px solid color-mix(in srgb, ${accent} 55%, transparent)`,
    boxShadow: '0 2px 12px rgba(0,0,0,0.06), 0 1px 3px rgba(0,0,0,0.04)',
  };

  let buttonText = 'Mark Today Complete';
  if (isPending) buttonText = 'Saving…';
  else if (isComplete) buttonText = isToday ? 'Completed Today' : 'Completed';
  else if (day?.need === 2 && (state?.got || 0) === 1) buttonText = 'Mark 2nd Reading';

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      whileTap={{ scale: 0.98 }}
      transition={{ duration: 0.35, ease: [0.25, 0.46, 0.45, 0.94] }}
      className="mb-6 px-5 py-5 cursor-pointer rounded-[18px]"
      onClick={onOpenPlanPreview}
      style={cardStyle}
      data-ff-card={viewKey}
    >
      <div className="flex items-center justify-between mb-3">
        <p className="text-sm text-muted-foreground">{isToday ? formatDateKey(todayKey) : ''}</p>
        <div className="flex items-center gap-0.5 -mr-1">
          <motion.button
            aria-label="Previous day"
            onClick={(e) => { e.stopPropagation(); if (prevKey) { triggerHaptic(); setViewKey(prevKey); } }}
            whileTap={{ scale: 0.8 }}
            disabled={!prevKey}
            className="p-1.5 rounded-md"
            style={{ opacity: prevKey ? 1 : 0.25, pointerEvents: prevKey ? 'auto' : 'none' }}
          >
            <ChevronLeft className="w-4 h-4 text-muted-foreground" />
          </motion.button>
          <motion.button
            aria-label="Next day"
            onClick={(e) => { e.stopPropagation(); if (nextKey) { triggerHaptic(); setViewKey(nextKey); } }}
            whileTap={{ scale: 0.8 }}
            disabled={!nextKey}
            className="p-1.5 rounded-md"
            style={{ opacity: nextKey ? 1 : 0.25, pointerEvents: nextKey ? 'auto' : 'none' }}
          >
            <ChevronRight className="w-4 h-4 text-muted-foreground" />
          </motion.button>
          <motion.button
            aria-label="Change plan"
            onClick={(e) => { e.stopPropagation(); triggerHaptic(); onOpenPlanModal(); }}
            whileTap={{ scale: 0.85, opacity: 0.6 }}
            className="p-1.5 rounded-md text-muted-foreground/60 hover:text-muted-foreground"
          >
            <Pencil className="w-3.5 h-3.5" />
          </motion.button>
        </div>
      </div>

      <div className="flex items-center gap-1.5 mb-2">
        <BookOpen className="w-3 h-3 flex-shrink-0" style={{ color: accent }} />
        <span className="text-xs font-semibold tracking-widest uppercase" style={{ color: accent }}>{label}</span>
      </div>

      {beforeStart && (
        <>
          <span className="text-[22px] font-semibold text-foreground leading-snug tracking-tight block">Starts Friday, January 1</span>
          <p className="text-sm text-muted-foreground mt-1">First reading: <span className="font-semibold text-foreground">{upcoming ? `${upcoming.bookName} ${upcoming.chapter}` : ''}</span></p>
          <p className="text-sm text-muted-foreground mt-3">{plan?.name} · A Year to HEAR From God</p>
        </>
      )}

      {afterEnd && (
        <div className="text-center py-1">
          <CheckCircle2 className="w-8 h-8 mx-auto mb-2" style={{ color: GREEN }} />
          <p className="text-base font-semibold text-foreground">
            {finished === total ? 'You finished the 2027 plan! 🎉' : 'The 2027 plan has ended'}
          </p>
          <p className="text-sm text-muted-foreground mt-1">You completed {finished} of {total} reading days.</p>
        </div>
      )}

      {isRest && (
        <>
          <span className="text-[22px] font-semibold text-foreground leading-snug tracking-tight block">Rest, worship and reflect. 🌿</span>
          <p className="text-sm text-foreground/80 mt-2" data-ff-reflect>
            {weekReading
              ? <>Take a quiet moment with this week’s reading, <span className="font-semibold text-foreground">{weekReading}</span>. What is God saying to you?</>
              : 'Take a quiet moment with God. What is He saying to you this week?'}
          </p>
          <p className="text-sm text-muted-foreground mt-2 italic">“{REST_VERSE.text}” <span className="not-italic">{REST_VERSE.ref}</span></p>
          {isToday && <RestDayCheck todayKey={todayKey} readToday={allTimeLogs.some((l) => l.dateKey === todayKey)} className="mt-4" />}
          {upcoming && (
            <p className="text-sm text-muted-foreground mt-3">Next: <span className="font-semibold text-foreground">{shortDay(upcoming.date).split(',')[0]} · {upcoming.bookName} {upcoming.chapter}</span></p>
          )}
        </>
      )}

      {day && (
        <>
          <div className="flex items-baseline gap-2 flex-wrap mb-1">
            <span className="text-[22px] font-semibold text-foreground leading-snug tracking-tight">{day.bookName} {day.chapter}</span>
            {readLabel && (
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full" style={{ color: accent, background: `color-mix(in srgb, ${accent} 12%, transparent)` }}>{readLabel}</span>
            )}
          </div>
          <p className={`text-sm text-muted-foreground ${isToday ? 'mb-4' : ''}`}>{plan?.name}</p>
          {!isToday && (
            <p className="text-sm font-semibold mt-3 flex items-center gap-1.5" style={{ color: isComplete ? GREEN : 'hsl(var(--muted-foreground))' }}>
              {isComplete && <CheckCircle2 className="w-4 h-4" />}
              {isComplete ? 'Completed' : viewKey < todayKey ? 'Missed' : 'Coming up'}
            </p>
          )}
          {isToday && (
          <div className="flex gap-2">
          {onReadChapter && !isComplete && BIBLE_BOOKS.some((b) => b.name === day.bookName) && (
            <PlanReadButton
              accent={accent}
              label={`Read ${day.bookName} ${day.chapter}`}
              onClick={() => {
                const book = BIBLE_BOOKS.find((b) => b.name === day.bookName);
                onReadChapter(book.index, day.chapter, [{ bookIndex: book.index, chapter: day.chapter, chapterId: generateChapterId(book.index, day.chapter) }]);
              }}
            />
          )}
          <motion.div className="flex-1 min-w-0" whileTap={!isComplete ? { scale: 0.97 } : {}}>
            <Button
              onClick={(e) => { e.stopPropagation(); handleMark(); }}
              disabled={isComplete || isPending}
              className="w-full min-w-0 px-3 max-[359px]:text-[13px] transition-all duration-200"
              style={isComplete
                ? { background: GREEN, color: '#fff', opacity: 1, cursor: 'default' }
                : { background: accent, color: '#fff', boxShadow: `0 2px 8px color-mix(in srgb, ${accent} 35%, transparent)` }}
            >
              {isComplete && !isPending && <CheckCircle2 className="w-4 h-4 mr-2" />}
              {buttonText}
            </Button>
          </motion.div>
          </div>
          )}
        </>
      )}
    </motion.div>
  );
}

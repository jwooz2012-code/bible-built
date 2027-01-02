import React, { useState, useEffect, useCallback } from 'react';
import { X } from 'lucide-react';
import { triggerHaptic } from '@/components/utils/haptics';

// Home's book counts can show this year's reading or every reading ever.
// Both come from the same reading logs, so they always count up together;
// this only chooses which one the book tiles and chapter tiles show.

const VIEW_KEY = 'bb_book_view';
const TIP_KEY = 'bb_year_view_tip_seen';
// The switch appears on Jan 1 2027, and everyone starts on the year view once.
const FRESH_START_YEAR = 2027;

const readSaved = (currentYear) => {
  try {
    const saved = JSON.parse(localStorage.getItem(VIEW_KEY) || 'null');
    if (!saved || (saved.view !== 'year' && saved.view !== 'all')) return null;
    // A choice made before the fresh start doesn't carry into it.
    if (currentYear >= FRESH_START_YEAR && saved.year < FRESH_START_YEAR) return null;
    return saved.view;
  } catch {
    return null;
  }
};

// The current year, kept fresh: if the app stays open past midnight on New Year's Eve
// (or comes back from the background in a new year), Home re-renders for the new year.
function useLiveYear() {
  const [year, setYear] = useState(() => new Date().getFullYear());
  useEffect(() => {
    let timer;
    const check = () => {
      const now = new Date().getFullYear();
      if (now !== year) setYear(now);
      else arm();
    };
    // setTimeout tops out near 24.8 days, so far-off New Years re-arm along the way.
    const arm = () => {
      clearTimeout(timer);
      const wait = new Date(year + 1, 0, 1).getTime() - Date.now() + 500;
      timer = setTimeout(check, Math.min(Math.max(wait, 1000), 2147483000));
    };
    arm();
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('focus', check);
    };
  }, [year]);
  return year;
}

const startingView = (year) => readSaved(year) ?? (year >= FRESH_START_YEAR ? 'year' : 'all');

// Returns [view, setView, year, showToggle]. Before the fresh start the switch stays
// hidden and Home always shows All Time; any choice saved then is left in storage.
export function useBookView() {
  const year = useLiveYear();
  const showToggle = year >= FRESH_START_YEAR;
  const [state, setState] = useState(() => ({ year, view: startingView(year) }));
  let { view } = state;
  if (state.year !== year) {
    // A new year began while the app was open: pick that year's starting view.
    view = startingView(year);
    setState({ year, view });
  }
  const setView = useCallback((next) => {
    setState({ year, view: next });
    try {
      localStorage.setItem(VIEW_KEY, JSON.stringify({ view: next, year }));
    } catch { /* private mode: the choice just isn't remembered */ }
  }, [year]);
  return [showToggle ? view : 'all', setView, year, showToggle];
}

export function useYearViewTip(currentYear, view) {
  const [seen, setSeen] = useState(() => {
    try { return !!localStorage.getItem(TIP_KEY); } catch { return true; }
  });
  const dismiss = useCallback(() => {
    setSeen(true);
    try { localStorage.setItem(TIP_KEY, '1'); } catch { /* ignore */ }
  }, []);
  return [!seen && view === 'year' && currentYear >= FRESH_START_YEAR, dismiss];
}

export default function BookViewToggle({ view, onChange, year }) {
  // All Time on the left, this year on the right.
  const options = [
    { key: 'all', label: 'All Time' },
    { key: 'year', label: String(year) },
  ];
  return (
    <div className="flex justify-center mb-3">
      <div
        role="radiogroup"
        aria-label="Book counts"
        className="relative inline-flex rounded-full border border-border"
        style={{ background: 'var(--btn-inactive-bg)', padding: '2px' }}
      >
        <div
          aria-hidden="true"
          className="absolute top-[2px] bottom-[2px] rounded-full"
          style={{
            background: 'linear-gradient(135deg, #16A34A, #22C55E)',
            width: 'calc(50% - 2px)',
            left: view === 'all' ? '2px' : '50%',
            transition: 'left 140ms cubic-bezier(0.4, 0, 0.2, 1)',
          }}
        />
        {options.map((opt) => {
          const active = view === opt.key;
          return (
            <button
              key={opt.key}
              type="button"
              role="radio"
              aria-checked={active}
              data-no-press
              onClick={() => { if (!active) { onChange(opt.key); triggerHaptic('light'); } }}
              className="relative z-10 w-[92px] h-8 text-xs font-semibold rounded-full whitespace-nowrap"
              style={{ color: active ? '#fff' : 'var(--btn-inactive-text)', transition: 'color 140ms' }}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function YearViewTip({ year, lastYearChapters = 0, onDismiss }) {
  return (
    <div
      className="relative mb-3 rounded-2xl px-4 py-3 pr-10 text-sm"
      style={{ background: 'rgba(34,197,94,0.10)', border: '1px solid rgba(22,163,74,0.30)' }}
    >
      <p className="font-semibold text-foreground">New year, fresh start! 🌱</p>
      <p className="text-muted-foreground mt-0.5">
        {lastYearChapters > 0
          ? `You read ${lastYearChapters.toLocaleString()} ${lastYearChapters === 1 ? 'chapter' : 'chapters'} in ${year - 1}. They're all safe in All Time, and your ${year} books start fresh.`
          : `Your books start over in ${year} view. Your lifetime progress is safe in All Time.`}
      </p>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss tip"
        className="absolute top-2 right-2 h-7 w-7 flex items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}

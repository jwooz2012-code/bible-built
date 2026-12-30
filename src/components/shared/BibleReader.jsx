import React, { useState, useEffect, useLayoutEffect, useRef, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X, ChevronLeft, ChevronRight, Play, Pause,
  BookOpen, StickyNote, ChevronsDown, Minus, Plus, RotateCcw, Check
} from 'lucide-react';
import { fetchChapter, prefetchChapter } from '@/components/bible/utils/readerUtils';
import { generateChapterId, BIBLE_BOOKS } from '@/components/bible/bibleData';
import { getResumeVerse, setResumeVerse, RESUME_LAND_PX, RESUME_LINE_PX } from '@/components/bible/readerResume';
import { getDateKey } from '@/components/bible/utils/dateUtils';
import { base44 } from '@/api/base44Client';
import { toast } from 'sonner';
import confetti from 'canvas-confetti';
import { useHolidayDecor, prefersReducedMotion, NEW_YEAR_COLORS } from '@/components/holiday/holidaySeason';
import { triggerHaptic } from '@/components/utils/haptics';
import { useChapterMarks, useVerseMarkActions, colorById, formatVerseRef } from '@/components/bible/hooks/useVerseMarks';
import VerseActionBar from '@/components/bible/VerseActionBar';
import { shareVerseImage } from '@/components/bible/shareVerseImage';
import VerseNoteSheet from '@/components/bible/VerseNoteSheet';
import { useAutoScroll, AUTO_SCROLL_SPEEDS } from '@/components/bible/hooks/useAutoScroll';

// Verse text sizes (px): 22 by default (the smallest), A+ goes up to 30. Remembered
// per device. A size saved before 18 and 20 were dropped opens at 22.
const FONT_SIZES = ['text-[22px]', 'text-[24px]', 'text-[26px]', 'text-[28px]', 'text-[30px]'];
const FONT_SIZE_PX = [22, 24, 26, 28, 30];
const DEFAULT_FONT_SIZE_IDX = 0;
const FONT_SIZE_KEY = 'bb_reader_font_px';

function loadFontSizeIdx() {
  try {
    const idx = FONT_SIZE_PX.indexOf(Number(localStorage.getItem(FONT_SIZE_KEY)));
    return idx >= 0 ? idx : DEFAULT_FONT_SIZE_IDX;
  } catch {
    return DEFAULT_FONT_SIZE_IDX;
  }
}
// Page colors for the reader only. "default" follows the app's light/dark theme;
// the others override the app's color variables inside the reader, so every
// part of it (verses, bars, verse tools, note editor) switches together.
// Values are "H S% L%", the same format as src/index.css. Remembered per device.
const PAGE_THEMES = [
  { id: 'default', label: 'Default', swatch: 'linear-gradient(135deg, #ffffff 50%, #171717 50%)' },
  {
    id: 'paper',
    label: 'Paper',
    swatch: '#F4ECDC',
    colorScheme: 'light',
    vars: {
      '--background': '40 48% 92%',
      '--foreground': '25 40% 14%',
      '--card': '38 42% 88%',
      '--card-foreground': '25 40% 14%',
      '--popover': '38 42% 88%',
      '--popover-foreground': '25 40% 14%',
      '--primary': '25 40% 20%',
      '--primary-foreground': '40 48% 94%',
      '--muted': '36 32% 82%',
      '--muted-foreground': '28 22% 34%',
      '--border': '34 26% 76%',
      '--input': '34 26% 76%',
      '--ring': '25 40% 20%',
    },
  },
  {
    id: 'night',
    label: 'Night',
    swatch: '#1A1612',
    colorScheme: 'dark',
    vars: {
      '--background': '30 14% 7%',
      '--foreground': '36 32% 80%',
      '--card': '30 12% 11%',
      '--card-foreground': '36 32% 80%',
      '--popover': '30 12% 11%',
      '--popover-foreground': '36 32% 80%',
      '--primary': '36 48% 62%',
      '--primary-foreground': '30 14% 8%',
      '--muted': '30 10% 17%',
      '--muted-foreground': '32 16% 60%',
      '--border': '30 10% 21%',
      '--input': '30 10% 21%',
      '--ring': '36 48% 62%',
    },
  },
];
const PAGE_THEME_KEY = 'bb_reader_page_theme';

function loadPageThemeIdx() {
  try {
    const idx = PAGE_THEMES.findIndex((t) => t.id === localStorage.getItem(PAGE_THEME_KEY));
    return idx >= 0 ? idx : 0;
  } catch {
    return 0;
  }
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older web views: fall back to a hidden text box.
    try {
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(area);
      return ok;
    } catch {
      return false;
    }
  }
}

// The last verse whose top is at or above a line (screen px). Verses are in order.
function verseIndexAtLine(items, line) {
  let lo = 0;
  let hi = items.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const node = items[mid];
    if (!node) { hi = mid - 1; continue; }
    if (node.getBoundingClientRect().top <= line) { found = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return found;
}

/**
 * BibleReader — full-screen overlay reader (z-[55], below nav z-[60])
 *
 * Props:
 *   book       — { name, index, testament, chapters } from BIBLE_BOOKS
 *   chapter    — chapter number (1-based)
 *   userId     — for marking chapters read
 *   onClose    — dismiss callback; called with { book, chapter } (where the reader is now)
 *   undoChapterRead — optional ({ userId, chapterId }) => Promise; adds Undo to the
 *                "marked as read" card (the shared save's own message is skipped then)
 *   onMarkRead — called with { book, chapter, chapterId, testament } after logging
 *   markChapterRead — optional: the page's shared save (useToggleChapterRead's markRead).
 *                 When given, the page's chapter tiles update at once, like tapping a tile.
 *   initialVerse — optional verse to scroll to when the reader opens
 *   planChapters — optional [{ bookIndex, chapter, chapterId }] of the plan day being read,
 *                 so "Up next" at the end of a chapter offers the plan's next chapter first
 *
 * Tapping verses selects them for highlighting, notes, or copying (private to the user).
 */
export default function BibleReader({ book: initialBook, chapter: initialChapter, userId, onClose, onMarkRead, markChapterRead, undoChapterRead, demoMode = false, initialVerse, planChapters }) {
  // The book can change inside the reader ("Up next" can go on to the next book).
  const [book, setBook] = useState(initialBook);
  const [chapter, setChapter] = useState(initialChapter);
  const chapterId = generateChapterId(book.index, chapter);
  const chapterIdRef = useRef(chapterId);
  chapterIdRef.current = chapterId;
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [verses, setVerses] = useState([]);
  const [versesFor, setVersesFor] = useState(null); // chapter id the verses on screen belong to
  const [fontSizeIdx, setFontSizeIdx] = useState(loadFontSizeIdx);
  const [pageThemeIdx, setPageThemeIdx] = useState(loadPageThemeIdx);
  const { showDecor, showNewYear } = useHolidayDecor();

  const verseRefs = useRef([]);
  const scrollContainerRef = useRef(null);

  // Mark-as-read
  const [isMarkingRead, setIsMarkingRead] = useState(false);
  const [isMarked, setIsMarked] = useState(false);

  // Highlights & notes
  const canMark = !demoMode && !!userId;
  const { data: marks = [] } = useChapterMarks(canMark ? userId : null, book.index, chapter);
  const markActions = useVerseMarkActions(userId, book, chapter);
  const [selected, setSelected] = useState([]); // verse numbers
  const [noteEditor, setNoteEditor] = useState(null); // { key, verse, endVerse, note, text }
  const noteKeyRef = useRef(null);
  const scrolledToInitialVerse = useRef(false);
  const [upNext, setUpNext] = useState(false);          // the end-of-chapter "Up next" card
  const [doneCard, setDoneCard] = useState(false);      // after Mark as Read: Continue / Back
  const [undoing, setUndoing] = useState(false);
  const saveRef = useRef(null);                         // { chapterId, promise } of the last shared save
  const [resumeNote, setResumeNote] = useState(null);   // verse number we picked up at
  const pendingStartRef = useRef(false);                // start auto-scroll once the next chapter loads
  const afterLoadForRef = useRef(null);                 // chapter the after-load step already ran for
  const markedIdsRef = useRef(new Set());               // chapters marked read in this visit

  // Load chapter
  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    setLoadError(null);
    setVerses([]);
    setSelected([]);
    setNoteEditor(null);
    // Each chapter starts fresh: not marked yet, no card or note, from the top.
    setIsMarked(false);
    setIsMarkingRead(false);
    setUpNext(false);
    setDoneCard(false);
    setResumeNote(null);
    afterLoadForRef.current = null;
    if (scrollContainerRef.current) scrollContainerRef.current.scrollTop = 0;

    const loadingId = generateChapterId(book.index, chapter);
    fetchChapter(book.index, chapter)
      .then(v => { if (!cancelled) { setVerses(v); setVersesFor(loadingId); setIsLoading(false); } })
      .catch(err => { if (!cancelled) { setLoadError(err.message); setIsLoading(false); } });

    return () => { cancelled = true; };
  }, [book.index, chapter]);

  // Prefetch adjacent chapters
  useEffect(() => {
    if (chapter > 1) prefetchChapter(book.index, chapter - 1);
    if (chapter < book.chapters) prefetchChapter(book.index, chapter + 1);
  }, [book.index, book.chapters, chapter]);



  // Opened from Highlights & Notes: bring that verse into view once.
  const isInitialVerseChapter = !!initialVerse && chapter === initialChapter && book.index === initialBook.index;
  useEffect(() => {
    if (isLoading || scrolledToInitialVerse.current || !isInitialVerseChapter) return;
    scrolledToInitialVerse.current = true;
    const el = verseRefs.current[initialVerse - 1];
    if (el) el.scrollIntoView({ block: 'center' });
  }, [isLoading, initialVerse, isInitialVerseChapter]);

  const handlePrevChapter = useCallback(() => {
    if (chapter > 1) setChapter(c => c - 1);
  }, [chapter]);

  const handleNextChapter = useCallback(() => {
    if (chapter < book.chapters) setChapter(c => c + 1);
  }, [chapter, book.chapters]);

  // Saves the chapter as read. Returns true once it's saved (or handed to the shared save).
  const markChapter = useCallback(async () => {
    if (isMarkingRead || isMarked) return false;
    if (!demoMode && !userId) return false;
    setIsMarkingRead(true);
    // If they move to another chapter while this saves, don't touch that chapter's button.
    const isStillHere = () => chapterIdRef.current === chapterId;
    try {
      const useSharedSave = !demoMode && !!markChapterRead;
      if (useSharedSave) {
        // Same save as tapping a chapter tile: the tile fills in now, and the save message
        // (with Undo), celebrations and XP come from the shared save. If it fails, that save
        // shows the error and puts the tile back.
        const now = new Date();
        const promise = markChapterRead({
          quiet: !!undoChapterRead, // the "marked as read" card says it, with Undo
          userId,
          dateKey: getDateKey(now),
          timestamp: now.toISOString(),
          book: book.name,
          bookIndex: book.index,
          chapter,
          chapterId,
          testament: book.testament,
        }).catch(() => {
          if (!isStillHere()) return;
          setIsMarked(false);
          setIsMarkingRead(false);
          setDoneCard(false);
        });
        saveRef.current = { chapterId, promise };
      } else if (!demoMode) {
        const now = new Date();
        const dateKey = getDateKey(now);
        const timestamp = now.toISOString();
        // Route through the trusted backend function (XP, idempotency, wallet update)
        await base44.functions.invoke('logChapterRead', {
          chapters: [{
            userId,
            timestamp,
            dateKey,
            book: book.name,
            bookIndex: book.index,
            chapter,
            chapterId,
            testament: book.testament,
            xpEarned: 0, // server computes actual XP
          }],
        });
        base44.analytics.track({ eventName: 'chapter_read_completed', properties: { book: book.name, chapter, testament: book.testament, chapterId } });
      }
      // Read: no need to pick this chapter up again.
      markedIdsRef.current.add(chapterId);
      setResumeVerse(chapterId, 0);
      if (isStillHere()) setIsMarked(true);
      // The "marked as read" card says it; the onboarding demo has no card.
      if (demoMode) toast.success('Chapter marked as read');
      // Christmas and New Year seasons: a little burst of stars from the button.
      if ((showDecor || showNewYear) && !prefersReducedMotion()) {
        confetti({
          particleCount: 45,
          spread: 75,
          startVelocity: 28,
          gravity: 0.7,
          ticks: 150,
          scalar: 0.85,
          shapes: ['star', 'circle'],
          colors: showDecor ? ['#FFFFFF', '#FACC15', '#DC2626', '#16A34A', '#BFDBFE'] : NEW_YEAR_COLORS,
          origin: { x: 0.5, y: 0.9 },
          zIndex: 100,
        });
      }
      onMarkRead?.({ book, chapter, chapterId, testament: book.testament });
      return true;
    } catch {
      toast.error('Failed to mark chapter');
      if (isStillHere()) setIsMarkingRead(false);
      return false;
    }
  }, [demoMode, userId, isMarkingRead, isMarked, book, chapter, chapterId, onMarkRead, markChapterRead, undoChapterRead, showDecor, showNewYear]);

  // Leave the reader, telling the page where the reader is now (it may have moved on
  // to later chapters), so it can show that chapter as where they left off.
  const leave = useCallback(() => onClose?.({ book, chapter }), [onClose, book, chapter]);

  // Undo from the card: waits for the save to finish first, then removes it.
  const canUndo = !!undoChapterRead && !demoMode && !!markChapterRead;
  const undoMark = useCallback(async () => {
    if (!canUndo || undoing) return;
    const forId = chapterId;
    setUndoing(true);
    try {
      if (saveRef.current?.chapterId === forId) await saveRef.current.promise;
      await undoChapterRead({ userId, chapterId: forId });
      markedIdsRef.current.delete(forId);
      if (chapterIdRef.current === forId) {
        setIsMarked(false);
        setIsMarkingRead(false); // ready to mark again
        setDoneCard(false);
      }
      triggerHaptic('light'); // the undo itself shows "Chapter unmarked"
    } catch {
      // The save or undo shows its own error message.
    } finally {
      setUndoing(false);
    }
  }, [canUndo, undoing, chapterId, undoChapterRead, userId]);

  // Mark as Read keeps the reader open and offers what's next: continue to the next
  // chapter, or go back to the book's chapters. (The onboarding demo still closes.)
  const handleMarkRead = useCallback(async () => {
    if (!(await markChapter())) return;
    if (demoMode) { setTimeout(() => leave(), 600); return; }
    setUpNext(false);
    setDoneCard(true);
  }, [markChapter, demoMode, leave]);

  // What comes after this chapter: the plan's next chapter when this one is part of
  // the plan day being read, otherwise the next chapter of the Bible.
  const nextTarget = useMemo(() => {
    const list = Array.isArray(planChapters) ? planChapters : [];
    const at = list.findIndex((c) => c?.chapterId === chapterId);
    if (at >= 0) {
      const n = list.slice(at + 1).find((c) => c?.chapterId && c.chapterId !== chapterId);
      const nBook = n && BIBLE_BOOKS[n.bookIndex];
      if (nBook && n.chapter >= 1 && n.chapter <= nBook.chapters) return { book: nBook, chapter: n.chapter, fromPlan: true };
    }
    if (chapter < book.chapters) return { book, chapter: chapter + 1, fromPlan: false };
    const nextBook = BIBLE_BOOKS[book.index + 1];
    return nextBook ? { book: nextBook, chapter: 1, fromPlan: false } : null;
  }, [planChapters, chapterId, chapter, book]);

  const verseList = useMemo(() => verses, [verses]);
  // The verses on screen are this chapter's (not the one just left, mid-switch).
  const isChapterReady = !isLoading && !loadError && versesFor === chapterId && verses.length > 0;

  const highlightByVerse = useMemo(() => {
    const map = new Map();
    for (const m of marks) if (m.kind === 'highlight') map.set(m.verse, m.color);
    return map;
  }, [marks]);
  const notesEndingAt = useMemo(() => {
    const map = new Map();
    for (const m of marks) {
      if (m.kind !== 'note') continue;
      const end = m.endVerse || m.verse;
      map.set(end, [...(map.get(end) || []), m]);
    }
    return map;
  }, [marks]);

  const selectedSet = useMemo(() => new Set(selected), [selected]);
  const selectedVerses = useMemo(
    () => verses.filter((v) => selectedSet.has(v.number)),
    [verses, selectedSet],
  );
  const selectionRef = useMemo(() => {
    if (!selectedVerses.length) return '';
    const nums = selectedVerses.map((v) => v.number);
    const contiguous = nums[nums.length - 1] - nums[0] === nums.length - 1;
    return contiguous
      ? formatVerseRef(book.name, chapter, nums[0], nums[nums.length - 1])
      : `${book.name} ${chapter}:${nums.join(', ')}`;
  }, [selectedVerses, book.name, chapter]);
  const selectionColor = useMemo(() => {
    const colors = new Set(selectedVerses.map((v) => highlightByVerse.get(v.number) || null));
    return colors.size === 1 ? [...colors][0] : null;
  }, [selectedVerses, highlightByVerse]);
  const selectionHasHighlight = selectedVerses.some((v) => highlightByVerse.has(v.number));

  const toggleVerse = (number) => {
    if (!canMark) return;
    triggerHaptic('light');
    setSelected((s) => (s.includes(number) ? s.filter((n) => n !== number) : [...s, number]));
  };

  const handleColor = (color) => {
    triggerHaptic();
    markActions.setHighlight(selectedVerses, color);
    setSelected([]);
  };

  const handleClearHighlight = () => {
    triggerHaptic('light');
    markActions.clearHighlight(selectedVerses.map((v) => v.number));
    setSelected([]);
  };

  const openNote = (note) => {
    noteKeyRef.current = note._key;
    const range = verses.filter((v) => v.number >= note.verse && v.number <= (note.endVerse || note.verse));
    setNoteEditor({
      key: note._key,
      verse: note.verse,
      endVerse: note.endVerse || note.verse,
      note: note.note || '',
      text: range.map((v) => v.text).join(' ') || note.text || '',
    });
  };

  const handleNote = () => {
    const first = selectedVerses[0].number;
    const last = selectedVerses[selectedVerses.length - 1].number;
    const existing = marks.find((m) => m.kind === 'note' && m.verse === first && (m.endVerse || m.verse) === last);
    setSelected([]);
    if (existing) return openNote(existing);
    noteKeyRef.current = null;
    setNoteEditor({
      key: null,
      verse: first,
      endVerse: last,
      note: '',
      text: verses.filter((v) => v.number >= first && v.number <= last).map((v) => v.text).join(' '),
    });
  };

  const handleSaveNote = (value) => {
    if (!noteEditor) return;
    if (!value.trim()) {
      if (noteKeyRef.current) markActions.deleteNote(noteKeyRef.current);
      noteKeyRef.current = null;
      setNoteEditor((e) => (e ? { ...e, key: null } : e));
      return;
    }
    const key = markActions.saveNote({
      key: noteKeyRef.current,
      verse: noteEditor.verse,
      endVerse: noteEditor.endVerse,
      note: value,
      text: noteEditor.text,
    });
    noteKeyRef.current = key;
    setNoteEditor((e) => (e ? { ...e, key } : e));
  };

  const handleDeleteNote = () => {
    if (noteKeyRef.current) markActions.deleteNote(noteKeyRef.current);
    noteKeyRef.current = null;
    setNoteEditor(null);
    toast.success('Note deleted');
  };

  const handleCopy = async () => {
    const body = selectedVerses.map((v) => v.text).join(' ');
    const ok = await copyText(`“${body}” — ${selectionRef}`);
    setSelected([]);
    if (ok) toast.success('Copied');
    else toast.error("Couldn't copy on this device");
  };

  const handleShareImage = async () => {
    const text = selectedVerses.map((v) => v.text).join(' ');
    const reference = selectionRef;
    try {
      const result = await shareVerseImage({ text, reference });
      if (result === 'downloaded') toast.success('Verse image saved');
      if (result !== 'cancelled') setSelected([]);
    } catch (err) {
      console.error('Verse share failed:', err);
      toast.error("Couldn't share on this device");
    }
  };
  const chapterTitle = `${book.name} ${chapter}`;
  // Rough reading time at a relaxed pace for KJV prose (about 180 words a minute).
  const readMinutes = useMemo(() => {
    if (!verses.length) return null;
    const words = verses.reduce((n, v) => n + String(v.text || '').split(/\s+/).filter(Boolean).length, 0);
    return Math.max(1, Math.round(words / 180));
  }, [verses]);
  const fontSize = FONT_SIZES[fontSizeIdx];

  // The header and bottom bar sit over the text (the text fills the screen), so they
  // can slide away while auto-scroll runs without the text jumping. Their heights
  // set the text's padding; the top safe band stays so text never runs under the notch.
  const headerRef = useRef(null);
  const bottomRef = useRef(null);
  const [bars, setBars] = useState({ top: 0, bottom: 0, safeTop: 0 });
  useLayoutEffect(() => {
    const header = headerRef.current;
    const bottom = bottomRef.current;
    if (!header || !bottom) return undefined;
    const measure = () => {
      const next = {
        top: header.offsetHeight,
        bottom: bottom.offsetHeight,
        safeTop: parseFloat(getComputedStyle(header).paddingTop) || 0,
      };
      setBars((prev) => (prev.top === next.top && prev.bottom === next.bottom && prev.safeTop === next.safeTop ? prev : next));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(measure);
    ro.observe(header);
    ro.observe(bottom);
    return () => ro.disconnect();
  }, []);
  const barInsets = useMemo(() => ({ top: bars.top, bottom: bars.bottom }), [bars.top, bars.bottom]);
  const barsRef = useRef(bars);
  barsRef.current = bars;

  // Hands-free scrolling. Waits while verse actions or a note are open.
  const autoScroll = useAutoScroll(scrollContainerRef, {
    fontPx: FONT_SIZE_PX[fontSizeIdx],
    blocked: isLoading || !!loadError || selectedVerses.length > 0 || !!noteEditor,
    contentKey: `${book.index}:${chapter}:${verses.length}:${fontSizeIdx}`,
    itemsRef: verseRefs,
    insets: barInsets,
  });
  // Full-screen reading: once the controls fade, the bars slide away too. A tap on
  // the page (which pauses) brings everything back.
  const immersive = autoScroll.running && !autoScroll.controlsShown
    && selectedVerses.length === 0 && !noteEditor;

  // Follow-along marker, only while auto-scroll is on.
  const followIdx = autoScroll.active ? autoScroll.focusIdx : -1;
  const { stop: stopAutoScroll, start: startAutoScroll, endedCount } = autoScroll;
  const toggleAutoScroll = () => {
    if (autoScroll.active) { autoScroll.stop(); return; }
    triggerHaptic('light');
    setUpNext(false);
    setResumeNote(null);
    autoScroll.start();
  };
  // However it starts (button, Scroll from here, Continue), the end card and "Picking up" note step aside.
  useEffect(() => {
    if (!autoScroll.active) return;
    setUpNext(false);
    setDoneCard(false);
    setResumeNote(null);
  }, [autoScroll.active]);
  // A light haptic tap whenever it pauses or resumes, however that happened
  // (a tap on the page or the pill's button).
  const pausedOnce = useRef(false);
  useEffect(() => {
    if (!autoScroll.active) { pausedOnce.current = false; return; }
    if (!pausedOnce.current && !autoScroll.paused) { pausedOnce.current = true; return; }
    triggerHaptic('light');
  }, [autoScroll.paused, autoScroll.active]);
  const changeAutoScrollSpeed = (step) => {
    triggerHaptic('light');
    autoScroll.changeSpeed(step);
  };
  // While the bars are slid away, keep them out of reach of screen readers and the
  // keyboard too, not just out of sight.
  useEffect(() => {
    for (const el of [headerRef.current, bottomRef.current]) {
      if (!el) continue;
      el.inert = immersive;
      if (immersive) el.setAttribute('inert', ''); else el.removeAttribute('inert');
    }
  }, [immersive]);

  // Reaching the end of the chapter: offer what's next (never marks it read by itself).
  // With nothing next (Revelation 22, the onboarding demo), a gentle nudge toward Mark as Read.
  const showsUpNext = !demoMode && !!nextTarget;
  const showsUpNextRef = useRef(showsUpNext);
  showsUpNextRef.current = showsUpNext;
  const [nudgeMark, setNudgeMark] = useState(false);
  useEffect(() => {
    if (!endedCount) return undefined;
    if (showsUpNext) { setUpNext(true); return undefined; }
    setNudgeMark(true);
    const t = setTimeout(() => setNudgeMark(false), 1400);
    return () => clearTimeout(t);
  }, [endedCount]); // only when it reaches the end

  // Go to the next chapter. From the end-of-chapter card, keep auto-scrolling once it
  // has loaded; after Mark as Read (keepScrolling false), just open it at the top.
  const goToNext = useCallback(({ keepScrolling = true } = {}) => {
    if (!nextTarget) return;
    triggerHaptic('light');
    pendingStartRef.current = keepScrolling;
    setUpNext(false);
    setDoneCard(false);
    if (nextTarget.book.index !== book.index) setBook(nextTarget.book);
    setChapter(nextTarget.chapter);
  }, [nextTarget, book.index]);

  const markAndContinue = useCallback(async () => {
    if (await markChapter()) goToNext();
  }, [markChapter, goToNext]);

  // Once a chapter has loaded: keep scrolling (after Continue), or pick up where
  // they left off last time (not when opened at a particular verse).
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!isChapterReady || !el) return undefined;
    if (afterLoadForRef.current === chapterId) return undefined;
    afterLoadForRef.current = chapterId;
    let raf = 0;
    if (pendingStartRef.current) {
      pendingStartRef.current = false;
      raf = requestAnimationFrame(() => {
        if (el.scrollHeight - el.clientHeight > 4) startAutoScroll();
        else setUpNext(showsUpNextRef.current); // fits on one screen: nothing to scroll, offer the next one
      });
      return () => cancelAnimationFrame(raf);
    }
    if (demoMode || isInitialVerseChapter) return undefined;
    const verse = getResumeVerse(chapterId);
    const idx = verse ? verses.findIndex((v) => v.number === verse) : -1;
    if (idx <= 0) return undefined;
    raf = requestAnimationFrame(() => {
      const node = verseRefs.current[idx];
      if (!node) return;
      el.scrollTop += node.getBoundingClientRect().top - el.getBoundingClientRect().top - barsRef.current.top - RESUME_LAND_PX;
      setResumeNote(verse);
    });
    return () => cancelAnimationFrame(raf);
  }, [isChapterReady, verses, chapterId, demoMode, isInitialVerseChapter, startAutoScroll]);

  // The "Picking up at verse N" note shows for a few seconds.
  useEffect(() => {
    if (!resumeNote) return undefined;
    const t = setTimeout(() => setResumeNote(null), 5000);
    return () => clearTimeout(t);
  }, [resumeNote]);
  const startOver = () => {
    triggerHaptic('light');
    setResumeNote(null);
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  };

  // Remember the verse at the top of the page as they read (at most once a second,
  // and once more when they leave the chapter). Nothing is saved in the demo.
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (demoMode || !isChapterReady || !el) return undefined;
    const id = chapterId;
    let raf = 0;
    let timer = 0;
    let pending = null;
    let saved;
    const flush = () => {
      timer = 0;
      if (pending === null || pending === saved || markedIdsRef.current.has(id)) return;
      saved = pending;
      setResumeVerse(id, pending);
    };
    const measure = () => {
      raf = 0;
      if (el.scrollTop + el.clientHeight >= el.scrollHeight - 2) {
        pending = 0; // read to the end: start from the top next time
      } else {
        const line = el.getBoundingClientRect().top + barsRef.current.top + RESUME_LINE_PX;
        const idx = verseIndexAtLine(verseRefs.current, line);
        pending = idx >= 0 ? verses[idx]?.number || 0 : 0;
      }
      if (!timer) timer = setTimeout(flush, 1000);
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(measure); };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      el.removeEventListener('scroll', onScroll);
      if (raf) cancelAnimationFrame(raf);
      clearTimeout(timer);
      flush();
    };
  }, [demoMode, isChapterReady, verses, chapterId]);

  // "Scroll from here": that verse moves to the reading line and auto-scroll starts.
  const scrollFromSelection = () => {
    const first = selectedVerses[0]?.number;
    const idx = verses.findIndex((v) => v.number === first);
    if (idx < 0) return;
    triggerHaptic('light');
    setSelected([]);
    setUpNext(false);
    setResumeNote(null);
    // Wait a frame for the verse tools to give the bottom bar back.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const el = scrollContainerRef.current;
      const node = verseRefs.current[idx];
      if (!el || !node) return;
      const top = headerRef.current?.offsetHeight || 0;
      const readable = el.clientHeight - top - (bottomRef.current?.offsetHeight || 0);
      const target = el.scrollTop + node.getBoundingClientRect().top - el.getBoundingClientRect().top - top - readable * 0.33 + 4;
      el.scrollTop = Math.max(0, target);
      startAutoScroll({ keepPosition: true });
    }));
  };
  // A new chapter never starts scrolling by itself.
  useEffect(() => { stopAutoScroll(); }, [book.index, chapter, stopAutoScroll]);
  const changeFontSize = (step) => {
    const next = Math.min(Math.max(fontSizeIdx + step, 0), FONT_SIZES.length - 1);
    setFontSizeIdx(next);
    try {
      localStorage.setItem(FONT_SIZE_KEY, String(FONT_SIZE_PX[next]));
    } catch {
      // Private mode etc. — the size still applies for this session.
    }
  };

  const pageTheme = PAGE_THEMES[pageThemeIdx];
  const nextPageTheme = PAGE_THEMES[(pageThemeIdx + 1) % PAGE_THEMES.length];
  const cyclePageTheme = () => {
    const next = (pageThemeIdx + 1) % PAGE_THEMES.length;
    setPageThemeIdx(next);
    triggerHaptic();
    toast(`${PAGE_THEMES[next].label} page`, { id: 'reader-page-theme', duration: 1200 });
    try {
      localStorage.setItem(PAGE_THEME_KEY, PAGE_THEMES[next].id);
    } catch {
      // Private mode etc. — the color still applies for this session.
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 bg-background text-foreground z-[65] flex flex-col"
      data-reader-theme={pageTheme.id}
      style={pageTheme.vars ? { ...pageTheme.vars, colorScheme: pageTheme.colorScheme } : undefined}
    >
      {/* Top safe band: stays while the header slides away, so text never runs under the notch */}
      <div className="absolute top-0 inset-x-0 z-10 bg-background pointer-events-none" style={{ height: bars.safeTop }} aria-hidden="true" />

      {/* ── Header ── */}
      <div
        ref={headerRef}
        className={`absolute top-0 inset-x-0 z-20 bg-background flex items-center justify-between px-4 py-3 border-b transition-[transform,border-color] duration-300 ease-out ${immersive ? 'border-transparent' : 'border-border'}`}
        style={{
          paddingTop: 'max(4rem, env(safe-area-inset-top, 0px))',
          transform: immersive ? 'translateY(-100%)' : undefined,
        }}
        aria-hidden={immersive || undefined}
        data-reader-header
      >
        {/* Left: close */}
        <div className="w-10">
          <button onClick={leave} className="p-2 rounded-xl hover:bg-muted transition-colors" aria-label="Close reader">
            <X className="w-5 h-5 text-foreground" />
          </button>
        </div>

        {/* Center: chapter nav */}
        <div className="flex items-center gap-1">
          <button
            onClick={handlePrevChapter}
            disabled={chapter <= 1}
            aria-label="Previous chapter"
            className="p-1.5 rounded-lg hover:bg-muted disabled:opacity-30 transition-colors"
          >
            <ChevronLeft className="w-5 h-5 text-foreground" />
          </button>
          <div className="min-w-[90px] flex flex-col items-center leading-tight">
            <span className="text-sm font-semibold text-foreground text-center">{chapterTitle}</span>
            {readMinutes && !isLoading && (
              <span className="text-[11px] text-muted-foreground" data-read-time>About {readMinutes} min</span>
            )}
          </div>
          <button
            onClick={handleNextChapter}
            disabled={chapter >= book.chapters}
            aria-label="Next chapter"
            className="p-1.5 rounded-lg hover:bg-muted disabled:opacity-30 transition-colors"
          >
            <ChevronRight className="w-5 h-5 text-foreground" />
          </button>
        </div>

        {/* Right: spacer to balance */}
        <div className="w-10" />
      </div>

      {/* ── Picking up where they left off ── */}
      <AnimatePresence>
        {resumeNote && !autoScroll.active && selectedVerses.length === 0 && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
            className="absolute inset-x-0 z-20 mx-auto w-max max-w-[calc(100%-2rem)] flex items-center gap-1 rounded-full bg-card/95 backdrop-blur border border-border shadow-md pl-3.5 pr-1 py-1"
            style={{ top: bars.top + 8 }}
            role="status"
            data-resume-note
          >
            <span className="text-xs font-medium text-foreground">Picking up at verse {resumeNote}</span>
            <button
              onClick={startOver}
              className="flex items-center gap-1 text-xs font-semibold text-primary rounded-full px-2.5 py-1.5 hover:bg-primary/10"
              data-resume-start-over
            >
              <RotateCcw className="w-3 h-3" />
              Start over
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Content ── */}
      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-y-auto px-5"
        style={{
          overscrollBehavior: 'contain',
          paddingTop: bars.top + 16,
          paddingBottom: bars.bottom + (upNext || doneCard ? 150 : autoScroll.active ? 80 : 8),
        }}
      >
        {isLoading && (
          <div className="flex items-center justify-center h-40">
            <div className="w-6 h-6 border-2 border-muted-foreground border-t-transparent rounded-full animate-spin" />
          </div>
        )}
        {loadError && (
          <div className="text-center py-12 text-destructive text-sm">
            <p className="mb-2">⚠️ Could not load this chapter.</p>
            <p className="text-muted-foreground text-xs">{loadError}</p>
            <button onClick={() => { setLoadError(null); setIsLoading(true); fetchChapter(book.index, chapter).then(v => { setVerses(v); setVersesFor(chapterId); setIsLoading(false); }).catch(e => { setLoadError(e.message); setIsLoading(false); }); }} className="mt-4 text-primary text-sm underline">
              Try again
            </button>
          </div>
        )}
        {!isLoading && !loadError && (
          <div className="max-w-2xl mx-auto">
            {verseList.map((verse, idx) => {
              const color = colorById(highlightByVerse.get(verse.number));
              const isSelected = selectedSet.has(verse.number);
              const notes = notesEndingAt.get(verse.number);
              return (
                <p
                  key={verse.number}
                  ref={el => verseRefs.current[idx] = el}
                  onClick={() => toggleVerse(verse.number)}
                  data-verse={verse.number}
                  data-selected={isSelected || undefined}
                  data-follow={followIdx === idx || undefined}
                  // Follow-along: the bar and brightness crossfade slowly from verse to verse.
                  className={`${fontSize} font-serif leading-[1.7] mb-3 rounded-md px-2 -mx-2 relative transition-[color,background-color,opacity] duration-700 ease-out before:content-[''] before:absolute before:-left-1.5 before:top-2 before:bottom-2 before:w-[3px] before:rounded-full before:bg-primary before:transition-opacity before:duration-700 before:ease-out ${
                    followIdx === idx
                        ? 'text-foreground before:opacity-100'
                        : followIdx >= 0 ? 'text-foreground/90 opacity-[0.72] before:opacity-0' : 'text-foreground/90 before:opacity-0'
                  } ${isSelected ? 'underline decoration-dotted decoration-2 underline-offset-[6px] decoration-primary' : ''} ${canMark ? 'cursor-pointer' : ''}`}
                  style={color ? { backgroundColor: color.bg } : undefined}
                >
                  <sup className="text-[0.55em] text-muted-foreground font-sans mr-1.5 select-none">{verse.number}</sup>
                  {verse.text}
                  {notes?.map((n) => (
                    <button
                      key={n._key}
                      onClick={(e) => { e.stopPropagation(); openNote(n); }}
                      className="inline-flex align-middle ml-1.5 p-1 rounded-md text-primary hover:bg-primary/10"
                      aria-label={`Open note on ${formatVerseRef(book.name, chapter, n.verse, n.endVerse)}`}
                    >
                      <StickyNote className="w-[0.8em] h-[0.8em]" />
                    </button>
                  ))}
                </p>
              );
            })}
          </div>
        )}
      </div>

      {/* ── Bottom: auto-scroll controls, verse actions, Mark as Read ── */}
      <div
        ref={bottomRef}
        className="absolute bottom-0 inset-x-0 z-20 flex flex-col transition-transform duration-300 ease-out"
        style={{ transform: immersive ? 'translateY(100%)' : undefined }}
        aria-hidden={immersive || undefined}
        data-reader-bottom
      >
      {/* ── Auto-scroll controls ── */}
      <div className="relative h-0 shrink-0">
        <AnimatePresence>
          {autoScroll.active && autoScroll.controlsShown && selectedVerses.length === 0 && (
            <div className="absolute bottom-3 inset-x-0 flex flex-col items-center gap-2 pointer-events-none">
            <AnimatePresence mode="wait">
              {autoScroll.showTip ? (
                <motion.p
                  key="tip"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="text-xs font-medium text-background bg-foreground/85 rounded-full px-3 py-1.5 shadow"
                  data-autoscroll-tip
                >
                  Tap the page to pause
                </motion.p>
              ) : autoScroll.minutesLeft !== null && (
                <motion.p
                  key="time-left"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="text-[11px] font-medium text-muted-foreground bg-card/90 backdrop-blur border border-border rounded-full px-2.5 py-1 shadow-sm tabular-nums"
                  aria-live="polite"
                  data-autoscroll-time-left={autoScroll.minutesLeft}
                >
                  {autoScroll.minutesLeft === 0 ? 'Less than a minute left' : `About ${autoScroll.minutesLeft} min left`}
                </motion.p>
              )}
            </AnimatePresence>
            <motion.div
              initial={{ y: 12, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 12, opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="pointer-events-auto flex items-center gap-1 rounded-full bg-card/95 backdrop-blur border border-border shadow-lg px-1.5 py-1.5"
              data-autoscroll-pill
            >
              <button
                onClick={autoScroll.togglePause}
                className="w-9 h-9 rounded-full bg-primary text-primary-foreground flex items-center justify-center"
                aria-label={autoScroll.paused ? 'Resume auto-scroll' : 'Pause auto-scroll'}
              >
                {autoScroll.paused ? <Play className="w-4 h-4 ml-0.5" /> : <Pause className="w-4 h-4" />}
              </button>
              <button
                onClick={() => changeAutoScrollSpeed(-1)}
                disabled={autoScroll.speedIdx === 0}
                className="w-9 h-9 rounded-full flex items-center justify-center text-foreground hover:bg-muted disabled:opacity-30"
                aria-label="Slower"
              >
                <Minus className="w-4 h-4" />
              </button>
              <div className="flex items-end h-4 gap-1 px-1" aria-label={`Speed ${autoScroll.speedIdx + 1} of ${AUTO_SCROLL_SPEEDS.length}`} data-autoscroll-speed={autoScroll.speedIdx + 1}>
                {AUTO_SCROLL_SPEEDS.map((_, i) => (
                  <span key={i} className={`block w-1.5 rounded-full transition-all ${i <= autoScroll.speedIdx ? 'bg-primary' : 'bg-muted-foreground/25'}`} style={{ height: 6 + i * 2 }} />
                ))}
              </div>
              <button
                onClick={() => changeAutoScrollSpeed(1)}
                disabled={autoScroll.speedIdx === AUTO_SCROLL_SPEEDS.length - 1}
                className="w-9 h-9 rounded-full flex items-center justify-center text-foreground hover:bg-muted disabled:opacity-30"
                aria-label="Faster"
              >
                <Plus className="w-4 h-4" />
              </button>
              <button
                onClick={autoScroll.stop}
                className="w-9 h-9 rounded-full flex items-center justify-center text-muted-foreground hover:bg-muted"
                aria-label="Turn off auto-scroll"
              >
                <X className="w-4 h-4" />
              </button>
            </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* ── End of the chapter: what's next ── */}
        <AnimatePresence>
          {doneCard && !autoScroll.active && selectedVerses.length === 0 ? (
            <motion.div
              key="done"
              initial={{ y: 16, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 16, opacity: 0 }}
              transition={{ type: 'spring', damping: 26, stiffness: 320 }}
              className="absolute bottom-3 inset-x-0 mx-auto w-[min(24rem,calc(100%-2rem))] rounded-2xl bg-card/95 backdrop-blur border border-border shadow-lg p-3"
              role="region"
              aria-label="Chapter marked as read"
              data-done-card
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 pl-0.5 flex items-center gap-2">
                  <span className="shrink-0 w-6 h-6 rounded-full bg-green-500/15 text-green-600 flex items-center justify-center">
                    <Check className="w-3.5 h-3.5" strokeWidth={3} />
                  </span>
                  <p className="text-[15px] font-semibold text-foreground leading-snug" data-done-title>
                    {book.name} {chapter} marked as read
                  </p>
                </div>
                <div className="flex items-center shrink-0 -mr-1 -mt-0.5">
                  {canUndo && (
                    <button
                      onClick={undoMark}
                      disabled={undoing}
                      className="px-2 py-1 rounded-lg text-[13px] font-semibold text-muted-foreground hover:bg-muted disabled:opacity-50"
                      data-done-undo
                    >
                      {undoing ? 'Undoing…' : 'Undo'}
                    </button>
                  )}
                  <button
                    onClick={() => setDoneCard(false)}
                    className="p-1.5 rounded-lg hover:bg-muted"
                    aria-label="Stay on this chapter"
                  >
                    <X className="w-4 h-4 text-muted-foreground" />
                  </button>
                </div>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {/* Back on the left, forward on the right (like the ‹ › arrows above). Each
                    keeps its full label; when both don't fit on one row they stack. */}
                <button
                  onClick={leave}
                  aria-label={`Back to ${book.name}`}
                  className={`h-10 pl-2.5 pr-4 flex items-center justify-center gap-0.5 rounded-xl text-sm font-semibold whitespace-nowrap active:scale-[0.98] transition-transform ${nextTarget ? 'bg-muted text-foreground grow' : 'flex-1 bg-primary text-primary-foreground'}`}
                  data-done-back
                >
                  <ChevronLeft className="w-4 h-4 shrink-0" />
                  {nextTarget ? book.name : `Back to ${book.name}`}
                </button>
                {nextTarget && (
                  <button
                    onClick={() => goToNext({ keepScrolling: false })}
                    className="grow-[2] basis-auto h-10 pl-4 pr-2.5 flex items-center justify-center gap-1 rounded-xl bg-primary text-primary-foreground text-sm font-semibold whitespace-nowrap active:scale-[0.98] transition-transform"
                    data-done-continue
                  >
                    <span>Continue to {nextTarget.book.name} {nextTarget.chapter}</span>
                    <ChevronRight className="w-4 h-4 shrink-0" />
                  </button>
                )}
              </div>
            </motion.div>
          ) : upNext && nextTarget && !autoScroll.active && selectedVerses.length === 0 && (
            <motion.div
              key="up-next"
              initial={{ y: 16, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 16, opacity: 0 }}
              transition={{ type: 'spring', damping: 26, stiffness: 320 }}
              className="absolute bottom-3 inset-x-0 mx-auto w-[min(24rem,calc(100%-2rem))] rounded-2xl bg-card/95 backdrop-blur border border-border shadow-lg p-3"
              role="region"
              aria-label="Up next"
              data-up-next
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 pl-0.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    {nextTarget.fromPlan ? "Next in today's plan" : 'Up next'}
                  </p>
                  <p className="text-base font-semibold text-foreground truncate" data-up-next-title>
                    {nextTarget.book.name} {nextTarget.chapter}
                  </p>
                </div>
                <button
                  onClick={() => setUpNext(false)}
                  className="p-1.5 -mr-1 -mt-0.5 rounded-lg hover:bg-muted"
                  aria-label="Not now"
                >
                  <X className="w-4 h-4 text-muted-foreground" />
                </button>
              </div>
              <div className="mt-2.5 flex gap-2">
                {canMark && !isMarked ? (
                  <>
                    <button
                      onClick={markAndContinue}
                      disabled={isMarkingRead}
                      className="flex-1 h-10 rounded-xl bg-primary text-primary-foreground text-sm font-semibold active:scale-[0.98] transition-transform disabled:opacity-60"
                      data-up-next-mark
                    >
                      {isMarkingRead ? 'Saving...' : 'Mark Read & Continue'}
                    </button>
                    <button
                      onClick={() => goToNext()}
                      disabled={isMarkingRead}
                      className="h-10 px-4 rounded-xl bg-muted text-foreground text-sm font-semibold active:scale-[0.98] transition-transform disabled:opacity-60"
                      data-up-next-continue
                    >
                      Continue
                    </button>
                  </>
                ) : (
                  <button
                    onClick={() => goToNext()}
                    className="flex-1 h-10 flex items-center justify-center gap-1 rounded-xl bg-primary text-primary-foreground text-sm font-semibold active:scale-[0.98] transition-transform"
                    data-up-next-continue
                  >
                    Continue
                    <ChevronRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* ── Selected verses: highlight / note / copy ── */}
      {selectedVerses.length > 0 && (
        <VerseActionBar
          refLabel={selectionRef}
          activeColor={selectionColor}
          canClear={selectionHasHighlight}
          onColor={handleColor}
          onClear={handleClearHighlight}
          onNote={handleNote}
          onCopy={handleCopy}
          onShare={handleShareImage}
          onScrollFrom={!demoMode && autoScroll.canScroll ? scrollFromSelection : undefined}
          onClose={() => setSelected([])}
        />
      )}

      {/* ── Mark as Read / bottom bar ── */}
      <div
        className={`shrink-0 px-5 py-3 border-t border-border bg-card ${selectedVerses.length > 0 ? 'hidden' : ''}`}
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)' }}
      >
        <div className="max-w-2xl mx-auto flex items-center gap-2">
          {/* Text size */}
          <div className="flex items-center rounded-xl bg-muted shrink-0">
            <button
              onClick={() => changeFontSize(-1)}
              disabled={fontSizeIdx === 0}
              className="w-10 h-10 flex items-center justify-center rounded-xl font-serif font-bold text-foreground disabled:opacity-30 transition-opacity"
              aria-label="Smaller text"
            >
              <span className="text-sm leading-none">A−</span>
            </button>
            <button
              onClick={() => changeFontSize(1)}
              disabled={fontSizeIdx === FONT_SIZES.length - 1}
              className="w-10 h-10 flex items-center justify-center rounded-xl font-serif font-bold text-foreground disabled:opacity-30 transition-opacity"
              aria-label="Larger text"
            >
              <span className="text-lg leading-none">A+</span>
            </button>
            <button
              onClick={cyclePageTheme}
              className="w-10 h-10 flex items-center justify-center rounded-xl"
              aria-label={`Page color: ${pageTheme.label}. Tap for ${nextPageTheme.label}.`}
              title={`Page color: ${pageTheme.label}`}
            >
              <span
                className="block w-5 h-5 rounded-full border border-foreground/30"
                style={{ background: pageTheme.swatch }}
              />
            </button>
          </div>

          <motion.div
            className="flex-1 flex"
            animate={nudgeMark && !isMarked ? { scale: [1, 1.04, 1, 1.04, 1] } : { scale: 1 }}
            transition={{ duration: 1.2 }}
            data-mark-nudge={nudgeMark && !isMarked ? '' : undefined}
          >
          <button
            onClick={handleMarkRead}
            disabled={isMarkingRead || isMarked || (!demoMode && !userId)}
            className={`flex-1 min-w-0 whitespace-nowrap flex items-center justify-center gap-2 py-2 rounded-2xl font-semibold text-sm max-[359px]:text-[13px] transition-all
              ${isMarked
                ? 'bg-green-500/20 text-green-600 border border-green-500/30'
                : 'bg-primary text-primary-foreground hover:bg-primary/90 active:scale-[0.98]'
              } disabled:opacity-60`}
          >
            <BookOpen className="w-4 h-4 shrink-0 max-[359px]:hidden" />
            {isMarked ? 'Marked as Read ✓' : isMarkingRead ? 'Saving...' : 'Mark as Read'}
          </button>
          </motion.div>

          {/* Auto-scroll */}
          <button
            onClick={toggleAutoScroll}
            disabled={!autoScroll.active && (isLoading || !!loadError || !autoScroll.canScroll)}
            className={`relative w-10 h-10 flex items-center justify-center rounded-xl transition-colors shrink-0 disabled:opacity-30 ${
              autoScroll.active ? 'bg-primary/10 text-primary' : 'hover:bg-muted text-foreground'
            }`}
            aria-label={autoScroll.active ? 'Turn off auto-scroll' : autoScroll.isNew ? 'Auto-scroll (new)' : 'Auto-scroll'}
            aria-pressed={autoScroll.active}
            title="Auto-scroll"
            data-autoscroll-toggle
          >
            <ChevronsDown className="w-5 h-5" />
            {autoScroll.isNew && autoScroll.canScroll && !autoScroll.active && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-sky-500 ring-2 ring-card" data-autoscroll-new aria-hidden="true" />
            )}
          </button>
        </div>
      </div>
      </div>

      {/* ── Note editor ── */}
      <AnimatePresence>
        {noteEditor && (
          <VerseNoteSheet
            key={`${noteEditor.verse}-${noteEditor.endVerse}`}
            refLabel={formatVerseRef(book.name, chapter, noteEditor.verse, noteEditor.endVerse)}
            previewText={noteEditor.text}
            initialNote={noteEditor.note}
            isExisting={!!noteEditor.key}
            onSave={handleSaveNote}
            onDelete={handleDeleteNote}
            onClose={() => setNoteEditor(null)}
          />
        )}
      </AnimatePresence>
    </motion.div>
  );
}
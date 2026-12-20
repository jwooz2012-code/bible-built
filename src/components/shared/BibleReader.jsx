import React, { useState, useEffect, useLayoutEffect, useRef, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X, ChevronLeft, ChevronRight, Volume2, VolumeX, Play, Pause,
  BookOpen, StickyNote, ChevronsDown, Minus, Plus
} from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { fetchChapter, prefetchChapter } from '@/components/bible/utils/readerUtils';
import { generateChapterId } from '@/components/bible/bibleData';
import { getDateKey } from '@/components/bible/utils/dateUtils';
import { base44 } from '@/api/base44Client';
import { toast } from 'sonner';
import confetti from 'canvas-confetti';
import { useHolidayDecor, prefersReducedMotion } from '@/components/holiday/holidaySeason';
import { triggerHaptic } from '@/components/utils/haptics';
import { useChapterMarks, useVerseMarkActions, colorById, formatVerseRef } from '@/components/bible/hooks/useVerseMarks';
import VerseActionBar from '@/components/bible/VerseActionBar';
import { shareVerseImage } from '@/components/bible/shareVerseImage';
import VerseNoteSheet from '@/components/bible/VerseNoteSheet';
import { useAutoScroll, AUTO_SCROLL_SPEEDS } from '@/components/bible/hooks/useAutoScroll';

// Verse text sizes (px): 22 by default, A+ goes up to 26. Remembered per device.
const FONT_SIZES = ['text-[18px]', 'text-[20px]', 'text-[22px]', 'text-[24px]', 'text-[26px]'];
const FONT_SIZE_PX = [18, 20, 22, 24, 26];
const DEFAULT_FONT_SIZE_IDX = 2;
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

const SPEEDS = [0.75, 1, 1.25, 1.5];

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

/**
 * BibleReader — full-screen overlay reader (z-[55], below nav z-[60])
 *
 * Props:
 *   book       — { name, index, testament, chapters } from BIBLE_BOOKS
 *   chapter    — chapter number (1-based)
 *   userId     — for marking chapters read
 *   onClose    — dismiss callback
 *   onMarkRead — called with { book, chapter, chapterId, testament } after logging
 *   markChapterRead — optional: the page's shared save (useToggleChapterRead's markRead).
 *                 When given, the page's chapter tiles update at once, like tapping a tile.
 *   initialVerse — optional verse to scroll to when the reader opens
 *
 * Tapping verses selects them for highlighting, notes, or copying (private to the user).
 */
export default function BibleReader({ book, chapter: initialChapter, userId, onClose, onMarkRead, markChapterRead, demoMode = false, initialVerse }) {
  const [chapter, setChapter] = useState(initialChapter);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [verses, setVerses] = useState([]);
  const [fontSizeIdx, setFontSizeIdx] = useState(loadFontSizeIdx);
  const [pageThemeIdx, setPageThemeIdx] = useState(loadPageThemeIdx);
  const { showDecor } = useHolidayDecor();

  // Audio state
  const [audioVisible, setAudioVisible] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentVerse, setCurrentVerse] = useState(0);
  const [speedIdx, setSpeedIdx] = useState(1); // default 1x
  const utteranceRef = useRef(null);
  const verseRefs = useRef([]);
  const scrollContainerRef = useRef(null);

  // Voice selection
  const [availableVoices, setAvailableVoices] = useState([]);
  const [selectedVoiceURI, setSelectedVoiceURI] = useState(
    () => localStorage.getItem('bb_voice_uri') || ''
  );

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

  // Populate voices
  useEffect(() => {
    const populate = () => {
      const voices = window.speechSynthesis?.getVoices() || [];
      const eng = voices.filter(v => v.lang.startsWith('en'));
      setAvailableVoices(eng);
      if (!selectedVoiceURI && eng.length > 0) {
        setSelectedVoiceURI(eng[0].voiceURI);
      }
    };
    populate();
    window.speechSynthesis.onvoiceschanged = populate;
    return () => { window.speechSynthesis.onvoiceschanged = null; };
  }, []);

  // Load chapter
  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    setLoadError(null);
    setVerses([]);
    setSelected([]);
    setNoteEditor(null);
    stopAudio();

    fetchChapter(book.index, chapter)
      .then(v => { if (!cancelled) { setVerses(v); setIsLoading(false); setCurrentVerse(0); } })
      .catch(err => { if (!cancelled) { setLoadError(err.message); setIsLoading(false); } });

    return () => { cancelled = true; };
  }, [book.index, chapter]);

  // Prefetch adjacent chapters
  useEffect(() => {
    if (chapter > 1) prefetchChapter(book.index, chapter - 1);
    if (chapter < book.chapters) prefetchChapter(book.index, chapter + 1);
  }, [book.index, book.chapters, chapter]);



  // Opened from Highlights & Notes: bring that verse into view once.
  useEffect(() => {
    if (isLoading || scrolledToInitialVerse.current || !initialVerse || chapter !== initialChapter) return;
    scrolledToInitialVerse.current = true;
    const el = verseRefs.current[initialVerse - 1];
    if (el) el.scrollIntoView({ block: 'center' });
  }, [isLoading, initialVerse, chapter, initialChapter]);

  // Auto-scroll to highlighted verse
  useEffect(() => {
    const el = verseRefs.current[currentVerse];
    if (el && scrollContainerRef.current && isPlaying) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [currentVerse, isPlaying]);

  // Stop audio on unmount
  useEffect(() => () => stopAudio(), []);

  const stopAudio = useCallback(() => {
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    setIsPlaying(false);
    utteranceRef.current = null;
  }, []);

  const speakVerse = useCallback((idx, speed, versesList) => {
    if (!versesList?.length || idx >= versesList.length) {
      setIsPlaying(false);
      setAudioVisible(false);
      return;
    }

    const utterance = new SpeechSynthesisUtterance(versesList[idx].text);
    utterance.rate = speed;
    utterance.lang = 'en-US';

    const voices = window.speechSynthesis.getVoices();
    const chosen = voices.find(v => v.voiceURI === selectedVoiceURI)
      || voices.find(v => v.lang.startsWith('en'));
    if (chosen) utterance.voice = chosen;

    utterance.onend = () => {
      const nextIdx = idx + 1;
      if (nextIdx < versesList.length) {
        setCurrentVerse(nextIdx);
        speakVerse(nextIdx, speed, versesList);
      } else {
        setIsPlaying(false);
        setCurrentVerse(0);
      }
    };

    utteranceRef.current = utterance;
    window.speechSynthesis.speak(utterance);
  }, []);

  const handlePlayPause = useCallback(() => {
    if (!('speechSynthesis' in window)) {
      toast.error('Audio not supported on this device');
      return;
    }
    if (isPlaying) {
      window.speechSynthesis.cancel();
      setIsPlaying(false);
    } else {
      setIsPlaying(true);
      speakVerse(currentVerse, SPEEDS[speedIdx], verses);
    }
  }, [isPlaying, currentVerse, speedIdx, verses, speakVerse]);

  const handleSpeedChange = useCallback(() => {
    const nextIdx = (speedIdx + 1) % SPEEDS.length;
    setSpeedIdx(nextIdx);
    if (isPlaying) {
      window.speechSynthesis.cancel();
      setTimeout(() => speakVerse(currentVerse, SPEEDS[nextIdx], verses), 50);
    }
  }, [speedIdx, isPlaying, currentVerse, verses, speakVerse]);

  const handleVoiceChange = useCallback((uri) => {
    setSelectedVoiceURI(uri);
    localStorage.setItem('bb_voice_uri', uri);
    if (isPlaying) {
      window.speechSynthesis.cancel();
      setTimeout(() => speakVerse(currentVerse, SPEEDS[speedIdx], verses), 50);
    }
  }, [isPlaying, currentVerse, speedIdx, verses, speakVerse]);

  const handlePrevChapter = useCallback(() => {
    if (chapter > 1) { stopAudio(); setChapter(c => c - 1); }
  }, [chapter, stopAudio]);

  const handleNextChapter = useCallback(() => {
    if (chapter < book.chapters) { stopAudio(); setChapter(c => c + 1); }
  }, [chapter, book.chapters, stopAudio]);



  const handleMarkRead = useCallback(async () => {
    if (isMarkingRead || isMarked) return;
    if (!demoMode && !userId) return;
    setIsMarkingRead(true);
    stopAudio();
    try {
      const chapterId = generateChapterId(book.index, chapter);
      const useSharedSave = !demoMode && !!markChapterRead;
      if (useSharedSave) {
        // Same save as tapping a chapter tile: the tile fills in now, and the save message
        // (with Undo), celebrations and XP come from the shared save. If it fails, that save
        // shows the error and puts the tile back.
        const now = new Date();
        markChapterRead({
          userId,
          dateKey: getDateKey(now),
          timestamp: now.toISOString(),
          book: book.name,
          bookIndex: book.index,
          chapter,
          chapterId,
          testament: book.testament,
        }).catch(() => {
          setIsMarked(false);
          setIsMarkingRead(false);
        });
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
      setIsMarked(true);
      if (!useSharedSave) toast.success('Chapter marked as read');
      // Christmas season: a little burst of snow and stars from the button.
      if (showDecor && !prefersReducedMotion()) {
        confetti({
          particleCount: 45,
          spread: 75,
          startVelocity: 28,
          gravity: 0.7,
          ticks: 150,
          scalar: 0.85,
          shapes: ['star', 'circle'],
          colors: ['#FFFFFF', '#FACC15', '#DC2626', '#16A34A', '#BFDBFE'],
          origin: { x: 0.5, y: 0.9 },
          zIndex: 100,
        });
      }
      onMarkRead?.({ book, chapter, chapterId, testament: book.testament });
      setTimeout(() => onClose(), 600);
    } catch (err) {
      toast.error('Failed to mark chapter');
      setIsMarkingRead(false);
    }
  }, [demoMode, userId, isMarkingRead, isMarked, book, chapter, stopAudio, onMarkRead, markChapterRead, onClose, showDecor]);

  const verseList = useMemo(() => verses, [verses]);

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
  const immersive = autoScroll.running && !autoScroll.controlsShown && !isPlaying
    && selectedVerses.length === 0 && !noteEditor;

  // Follow-along marker, only while auto-scroll is on (audio keeps its own highlight).
  const followIdx = autoScroll.active && !isPlaying ? autoScroll.focusIdx : -1;
  const { stop: stopAutoScroll, pause: pauseAutoScroll, endedCount } = autoScroll;
  // Whichever was chosen last wins: starting auto-scroll stops audio (audio moves the page itself).
  const toggleAutoScroll = () => {
    if (autoScroll.active) { autoScroll.stop(); return; }
    if (isPlaying) stopAudio();
    triggerHaptic('light');
    autoScroll.start();
  };
  // Reaching the end of the chapter: a gentle nudge toward Mark as Read.
  const [nudgeMark, setNudgeMark] = useState(false);
  useEffect(() => {
    if (!endedCount) return undefined;
    setNudgeMark(true);
    const t = setTimeout(() => setNudgeMark(false), 1400);
    return () => clearTimeout(t);
  }, [endedCount]);
  // A new chapter never starts scrolling by itself.
  useEffect(() => { stopAutoScroll(); }, [book.index, chapter, stopAutoScroll]);
  // Audio follows along on its own, so auto-scroll steps aside while it plays.
  useEffect(() => { if (isPlaying) pauseAutoScroll(); }, [isPlaying, pauseAutoScroll]);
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
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-muted transition-colors">
            <X className="w-5 h-5 text-foreground" />
          </button>
        </div>

        {/* Center: chapter nav */}
        <div className="flex items-center gap-1">
          <button
            onClick={handlePrevChapter}
            disabled={chapter <= 1}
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
            className="p-1.5 rounded-lg hover:bg-muted disabled:opacity-30 transition-colors"
          >
            <ChevronRight className="w-5 h-5 text-foreground" />
          </button>
        </div>

        {/* Right: auto-scroll */}
        <div className="w-10 flex justify-end">
          <button
            onClick={toggleAutoScroll}
            disabled={!autoScroll.active && (isLoading || !!loadError || !autoScroll.canScroll)}
            className={`p-2 rounded-xl transition-colors disabled:opacity-30 ${autoScroll.active ? 'bg-primary/10 text-primary' : 'hover:bg-muted text-foreground'}`}
            aria-label={autoScroll.active ? 'Turn off auto-scroll' : 'Auto-scroll'}
            aria-pressed={autoScroll.active}
            title="Auto-scroll"
            data-autoscroll-toggle
          >
            <ChevronsDown className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* ── Content ── */}
      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-y-auto px-5"
        style={{
          overscrollBehavior: 'contain',
          paddingTop: bars.top + 16,
          paddingBottom: bars.bottom + (autoScroll.active ? 80 : 8),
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
            <button onClick={() => { setLoadError(null); setIsLoading(true); fetchChapter(book.index, chapter).then(v => { setVerses(v); setIsLoading(false); }).catch(e => { setLoadError(e.message); setIsLoading(false); }); }} className="mt-4 text-primary text-sm underline">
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
                  className={`${fontSize} font-serif leading-[1.7] mb-3 rounded-md px-2 -mx-2 transition-[color,background-color,opacity] duration-300 ${
                    isPlaying && idx === currentVerse
                      ? 'text-foreground bg-primary/10'
                      : followIdx === idx
                        ? "text-foreground relative before:content-[''] before:absolute before:-left-1.5 before:top-2 before:bottom-2 before:w-[3px] before:rounded-full before:bg-primary"
                        : followIdx >= 0 ? 'text-foreground/90 opacity-[0.62]' : 'text-foreground/90'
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

      {/* ── Bottom: auto-scroll controls, audio, verse actions, Mark as Read ── */}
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
            <AnimatePresence>
              {autoScroll.showTip && (
                <motion.p
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="text-xs font-medium text-background bg-foreground/85 rounded-full px-3 py-1.5 shadow"
                  data-autoscroll-tip
                >
                  Tap the page to pause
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
                onClick={() => autoScroll.changeSpeed(-1)}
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
                onClick={() => autoScroll.changeSpeed(1)}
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
      </div>

      {/* ── Audio bar ── */}
      <AnimatePresence>
        {audioVisible && (
          <motion.div
            initial={{ y: 60, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 60, opacity: 0 }}
            transition={{ type: 'spring', damping: 24, stiffness: 280 }}
            className="border-t border-border bg-card px-5 py-3 shrink-0"
          >
            <div className="max-w-2xl mx-auto space-y-2">
            {/* Voice selector */}
            {availableVoices.length > 0 && (
              <Select value={selectedVoiceURI} onValueChange={handleVoiceChange}>
                <SelectTrigger className="w-full h-8 text-xs">
                  <SelectValue placeholder="Select voice" />
                </SelectTrigger>
                <SelectContent>
                  {availableVoices.map(v => (
                    <SelectItem key={v.voiceURI} value={v.voiceURI} className="text-xs">
                      {v.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            {/* Controls row */}
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground w-20">
                {verses.length > 0 ? `Verse ${currentVerse + 1} / ${verses.length}` : '—'}
              </span>
              <button
                onClick={handlePlayPause}
                disabled={isLoading || verses.length === 0}
                className="w-11 h-11 rounded-full bg-primary text-primary-foreground flex items-center justify-center disabled:opacity-40 hover:bg-primary/90 transition-colors shadow-md"
              >
                {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}
              </button>
              <button
                onClick={handleSpeedChange}
                className="px-3 py-1.5 rounded-lg bg-muted text-muted-foreground text-xs font-semibold hover:bg-muted/80 transition-colors w-20 text-center"
              >
                {SPEEDS[speedIdx]}x
              </button>
            </div>
          </div>
          </motion.div>
        )}
      </AnimatePresence>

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
            className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-2xl font-semibold text-sm transition-all
              ${isMarked
                ? 'bg-green-500/20 text-green-600 border border-green-500/30'
                : 'bg-primary text-primary-foreground hover:bg-primary/90 active:scale-[0.98]'
              } disabled:opacity-60`}
          >
            <BookOpen className="w-4 h-4" />
            {isMarked ? 'Marked as Read ✓' : isMarkingRead ? 'Saving...' : 'Mark as Read'}
          </button>
          </motion.div>

          {/* Audio toggle */}
          <button
            onClick={() => setAudioVisible(v => !v)}
            className={`w-10 h-10 flex items-center justify-center rounded-xl transition-colors shrink-0 ${
              audioVisible ? 'bg-primary/10 text-primary' : 'hover:bg-muted text-muted-foreground'
            }`}
          >
            {audioVisible ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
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
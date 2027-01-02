import React, { useState, useEffect, useMemo, useCallback, startTransition } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, BookOpen, CheckSquare, Zap } from 'lucide-react';
import { triggerHaptic } from '@/components/utils/haptics';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { toast } from 'sonner';
import LoadingSpinner from '@/components/shared/LoadingSpinner';
import AuthRecoveryScreen from '@/components/auth/AuthRecoveryScreen';

import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import BookCard, { CompletionBadge } from '@/components/shared/BookCard';
import ChapterTile from '@/components/shared/ChapterTile';
import WeekView from '@/components/shared/WeekView';
import { BIBLE_BOOKS, generateChapterId } from '@/components/bible/bibleData';
import { useDayReadingLogs } from '@/components/bible/hooks/useDayReadingLogs';
import { useToggleChapterRead } from '@/components/bible/hooks/useToggleChapterRead';
import { useReadingLogsRange } from '@/components/bible/hooks/useReadingLogsRange';
import { useMarkAllRead } from '@/components/bible/hooks/useMarkAllRead';
import { getDateKey, addDaysKey, formatDateKey } from '@/components/bible/utils/dateUtils';
import { useReadingStats } from '@/components/bible/hooks/useReadingStats';
import { useMostRecentBooks } from '@/components/bible/hooks/useMostRecentBooks';
import { useReadingPlan } from '@/components/bible/hooks/useReadingPlan';
import { useStreakWithGrace } from '@/components/bible/hooks/useStreakWithGrace';
import GraceAlertBanner from '@/components/home/GraceAlertBanner';
import ProgressHero, { getTier } from '@/components/trackers/ProgressHero';

import { dedupeChapterIds, groupByDateKey, computeStreaks, computeWeeklySummary, computeRecords } from '@/components/trackers/deriveStats';
import XPBar from '@/components/energy/XPBar';
import { useWallet } from '@/hooks/useWallet';
import { useTheme } from '@/components/ThemeProvider';
import TodayAssignmentCard from '@/components/bible/plans/TodayAssignmentCard';
import MissedDayBanner from '@/components/bible/plans/MissedDayBanner';
import { useCompleteTodaysAssignment } from '@/components/bible/hooks/useCompleteTodaysAssignment';
import { getOldestMissedDay } from '@/components/bible/plans/planUtils';
import PlanModal from '@/components/bible/plans/PlanModal';
import PlanPreviewSheet from '@/components/bible/plans/PlanPreviewSheet';
import { runValidation } from '@/components/bible/plans/validatePlans';
import BibleReader from '@/components/shared/BibleReader';
import ReadingHowTo from '@/components/home/ReadingHowTo';
import TourPromptCard from '@/components/home/TourPromptCard';
import NewPlansCard from '@/components/home/NewPlansCard';
import { THEMED_PLANS_DROP } from '@/components/bible/plans/newThemes';
import { THEME_OPTIONS } from '@/components/customPlan/ThemesTab';
import { createPageUrl } from '@/utils';
import NotificationPrompt, { canAskForReminders } from '@/components/notifications/NotificationPrompt';
import { useCelebration } from '@/components/celebration/CelebrationContext';
import ChallengeCard from '@/components/challenge/ChallengeCard';
import { useChallengeAttempts, summarizeAttempts } from '@/components/challenge/useChallengeAttempts';
import { getChallengeForBook, isBookComplete } from '@/data/challenges';
import CheeredPopup from '@/components/community/CheeredPopup';
import ChristmasCountdown from '@/components/holiday/ChristmasCountdown';
import NewYearCard from '@/components/holiday/NewYearCard';
import HomeSnow from '@/components/holiday/HomeSnow';
import HomeGreeting from '@/components/home/HomeGreeting';
import { restDaysOf, streakDaysDesc } from '@/components/streak/restDays';
import DailyTrivia from '@/components/home/DailyTrivia';
import { useHolidayDecor, isChristmasChapter, bookHasChristmasChapters } from '@/components/holiday/holidaySeason';
import RecapEntryCard from '@/components/recap/RecapEntryCard';
import WelcomeCard, { WELCOME_DISMISSED_KEY } from '@/components/home/WelcomeCard';
import BookViewToggle, { useBookView, useYearViewTip, YearViewTip } from '@/components/home/BookViewToggle';
import { recapYearFor, showRecapOnHome, recapAnnouncementId } from '@/components/recap/recapData';
import { usePlanDays } from '@/components/bible/hooks/usePlanDays';
import { getCurrentPlanChapters } from '@/components/bible/plans/currentPlanDay';

const WEEKLY_QUOTES = [
  "Faithfulness is built one chapter at a time.",
  "Show up. Let the Word do the work.",
  "You don't master the Word. You return to it.",
  "Consistency shapes understanding.",
  "A quiet habit can carry a lifetime.",
  "Read again. There is more here.",
  "Depth comes from staying.",
  "The Word rewards the patient reader.",
  "This is how Scripture becomes familiar.",
  "Built slowly. Held forever."
];

// Synced "seen" id for the one-time reading how-to on Home.
const READING_HOWTO_ID = 'reading-howto';

export default function Home() {
  const navigate = useNavigate();
  const { energyMode, energyPalette, resolvedTheme } = useTheme();
  const { xpBalance, walletLevel } = useWallet();
  const { user, isLoadingAuth, retryAuth, logout, updateUser } = useAuth();
  const { current: activeCelebration } = useCelebration();
  const [reminderPromptPending, setReminderPromptPending] = useState(false);
  const [showReminderPrompt, setShowReminderPrompt] = useState(false);
  const [selectedBook, setSelectedBook] = useState(null);
  const [selectedTestamentFilter, setSelectedTestamentFilter] = useState('OT');
  const [planOpen, setPlanOpen] = useState(false);
  const [planPreviewOpen, setPlanPreviewOpen] = useState(false);
  const [promptDismissed, setPromptDismissed] = useState(false);
  const [isReadModeActive, setIsReadModeActive] = useState(false);
  const [showMarkAllConfirm, setShowMarkAllConfirm] = useState(false);
  const [readerState, setReaderState] = useState(null); // { book, chapter }
  // Where the reader was when it closed: ringed on the chapter grid, and scrolled to.
  const [lastRead, setLastRead] = useState(null); // { bookIndex, chapter, at }
  const [optimisticLogs, setOptimisticLogs] = useState([]);
  // One-time discovery: show badge for new reader feature
  const [showReaderBadge, setShowReaderBadge] = useState(() => !localStorage.getItem('bb_reader_discovered'));
  const [showReaderTooltip, setShowReaderTooltip] = useState(false);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [selectedBook]);

  // Back from the reader: bring the chapter they left off on into view (after the
  // reader has slid away and any switch to the next book's chapters has happened).
  useEffect(() => {
    if (!lastRead || readerState) return undefined;
    const t = setTimeout(() => {
      document.querySelector('[data-last-read]')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }, 350);
    return () => clearTimeout(t);
  }, [lastRead, readerState]);

  useEffect(() => {
    const onHomeTap = () => {
      if (selectedBook) {
        setSelectedBook(null);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    window.addEventListener('biblebuilt:homeTap', onHomeTap);
    return () => window.removeEventListener('biblebuilt:homeTap', onHomeTap);
  }, [selectedBook]);

  // Populate optimisticLogs instantly when a chapter is tapped (before server responds)
  useEffect(() => {
    const onChapterRead = (e) => {
      const { optimisticLog } = e.detail || {};
      if (!optimisticLog) return;
      startTransition(() => {
        setOptimisticLogs((prev) => {
          if (prev.some((l) => l.chapterId === optimisticLog.chapterId && l._optimistic)) return prev;
          return [...prev, optimisticLog];
        });
      });
    };
    const dropInstantMark = (e) => {
      const { chapterId } = e.detail || {};
      if (!chapterId) return;
      startTransition(() => {
        setOptimisticLogs((prev) => prev.filter((l) => !(l._optimistic && l.chapterId === chapterId)));
      });
    };
    window.addEventListener('biblebuilt:chapterRead', onChapterRead);
    window.addEventListener('biblebuilt:chapterReadError', dropInstantMark);
    // Undo removes the saved read, so drop the instant mark too or the tile stays filled in.
    window.addEventListener('biblebuilt:chapterUnread', dropInstantMark);
    window.addEventListener('biblebuilt:chapterReadSaved', dropInstantMark);
    return () => {
      window.removeEventListener('biblebuilt:chapterRead', onChapterRead);
      window.removeEventListener('biblebuilt:chapterReadError', dropInstantMark);
      window.removeEventListener('biblebuilt:chapterUnread', dropInstantMark);
      window.removeEventListener('biblebuilt:chapterReadSaved', dropInstantMark);
    };
  }, []);

  // Ask users from the new onboarding for reminders right after they log a chapter.
  const isNewOnboardingUser = !!user?.tourStatus;
  useEffect(() => {
    if (!isNewOnboardingUser) return;
    const onChapterRead = () => {
      if (canAskForReminders()) setReminderPromptPending(true);
    };
    window.addEventListener('biblebuilt:chapterRead', onChapterRead);
    return () => window.removeEventListener('biblebuilt:chapterRead', onChapterRead);
  }, [isNewOnboardingUser]);

  // Wait for any badge/streak celebration to be dismissed so the two don't stack.
  useEffect(() => {
    if (!reminderPromptPending || activeCelebration) return;
    const timer = setTimeout(() => {
      setReminderPromptPending(false);
      setShowReminderPrompt(true);
    }, 1200);
    return () => clearTimeout(timer);
  }, [reminderPromptPending, activeCelebration]);

  const dismissTourCard = () => {
    updateUser({ tourStatus: 'dismissed' });
    base44.auth.updateMe({ tourStatus: 'dismissed' }).catch((error) => console.error('Failed to save tour status:', error));
  };

  const { showDecor } = useHolidayDecor();

  // One-time announcement for readers who joined before the new themed plans shipped.
  const seenAnnouncements = user?.announcementsSeen || [];
  const joinedBeforePlansDrop = !user?.created_date || user.created_date.slice(0, 10) < THEMED_PLANS_DROP.releasedOn;
  const showNewPlansCard = !seenAnnouncements.includes(THEMED_PLANS_DROP.id)
    && joinedBeforePlansDrop
    && getDateKey() <= THEMED_PLANS_DROP.newUntil
    && user?.tourStatus !== 'skipped';

  // "Year in the Word" card, Dec 15 – Jan 15, until dismissed (synced across devices).
  const recapYear = recapYearFor();
  const showRecapCard = !!recapYear && showRecapOnHome()
    && !seenAnnouncements.includes(recapAnnouncementId(recapYear));
  const dismissRecapCard = () => {
    const announcementsSeen = [...seenAnnouncements, recapAnnouncementId(recapYear)];
    updateUser({ announcementsSeen });
    base44.auth.updateMe({ announcementsSeen }).catch((error) => console.error('Failed to save announcement:', error));
  };

  const markNewPlansSeen = () => {
    const announcementsSeen = [...seenAnnouncements, THEMED_PLANS_DROP.id];
    updateUser({ announcementsSeen });
    base44.auth.updateMe({ announcementsSeen }).catch((error) => console.error('Failed to save announcement:', error));
  };

  const exploreNewPlans = () => {
    markNewPlansSeen();
    navigate(createPageUrl('CustomPlanBuilder'), { state: { activeTab: 'themes' } });
  };

  useEffect(() => {
    if (import.meta.env.DEV) runValidation();
  }, []);

  useEffect(() => {
    if (!user) return;
    base44.analytics.track({
      eventName: 'app_open',
      properties: { user_id: user.id }
    });
  }, [user]);

  const userId = user?.id;

  const today = getDateKey();
  const { data: todayLogs = [] } = useDayReadingLogs(userId, today);
  const { data: allTimeLogs = [], isLoading: isLoadingLogs } = useReadingLogsRange(userId, '2000-01-01', '2099-12-31');

  // Someone who read before this year has a "last year" worth switching to; someone
  // new doesn't, so they never see the year switch or the fresh-start tip (both
  // views would be identical). Remembered on the device so the switch doesn't
  // blink in while the logs load.
  const thisYearStart = `${new Date().getFullYear()}-01-01`;
  const lastYearPrefix = `${new Date().getFullYear() - 1}-`;
  const { hasPriorReading, lastYearChapters } = useMemo(() => {
    let prior = false;
    let lastYear = 0;
    for (const log of allTimeLogs) {
      if (log.dateKey < thisYearStart) prior = true;
      if (log.dateKey?.startsWith(lastYearPrefix)) lastYear += 1;
    }
    return { hasPriorReading: prior, lastYearChapters: lastYear };
  }, [allTimeLogs, thisYearStart, lastYearPrefix]);
  useEffect(() => {
    if (!hasPriorReading) return;
    try { localStorage.setItem('bb_has_history', '1'); } catch { /* ignore */ }
  }, [hasPriorReading]);
  const hasHistory = hasPriorReading || (isLoadingLogs && (() => {
    try { return localStorage.getItem('bb_has_history') === '1'; } catch { return false; }
  })());

  // Welcome card: until their first chapter, or until they close it.
  const [welcomeDismissed, setWelcomeDismissed] = useState(() => {
    try { return !!localStorage.getItem(WELCOME_DISMISSED_KEY); } catch { return false; }
  });
  const showWelcome = !!userId && !isLoadingLogs && allTimeLogs.length === 0 && !welcomeDismissed;
  const dismissWelcome = () => {
    setWelcomeDismissed(true);
    try { localStorage.setItem(WELCOME_DISMISSED_KEY, '1'); } catch { /* ignore */ }
  };
  const scrollToBooks = () => {
    document.querySelector('[data-home-books]')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  };
  // The year recap only for a year they actually read in.
  const recapHasReading = !!recapYear && allTimeLogs.some((log) => log.dateKey?.startsWith(`${recapYear}-`));
  const { data: plan } = useReadingPlan(userId);
  // The same plan-day list the plan card loads (shared, so no extra request), for the
  // reader's "Next in today's plan".
  const { data: customPlanDays = [] } = usePlanDays({
    planId: plan?.id,
    enabled: plan?.scope === 'CUSTOM' && !!plan?.startDate && !!plan?.endDate,
  });
  const { data: challengeAttempts = [] } = useChallengeAttempts(userId);

  const { currentStreak, graceCoveredDates } = useStreakWithGrace(allTimeLogs, userId);
  // Checked Rest & Reflect days count toward the streak (and the longest streak).
  const restDays = restDaysOf(user);
  const restKey = restDays.join(',');
  const restedToday = restDays.includes(today);

  const trackerStats = useMemo(() => {
    if (!allTimeLogs.length) {
      return {
        lifetimeUniqueChapters: 0,
        yearUniqueChapters: 0,
        otUniqueChapters: 0,
        ntUniqueChapters: 0,
        otPercent: 0,
        ntPercent: 0,
        longestStreak: 0,
        thisWeekChapters: 0,
        thisWeekActiveDays: 0,
        deltaVsLastWeek: 0,
        records: { longestStreak: 0, bestRolling7: 0, bestMonth: 0, mostReadBook: { name: 'None', count: 0 }, mostCompletedBook: { name: 'None', count: 0 } }
      };
    }

    const currentYear = new Date().getFullYear();
    const yearStart = `${currentYear}-01-01`;
    const yearLogs = allTimeLogs.filter((log) => log.dateKey >= yearStart);

    const lifetimeUnique = dedupeChapterIds(allTimeLogs);
    const yearUnique = dedupeChapterIds(yearLogs);

    const yearOtLogs = yearLogs.filter((log) => log.testament === 'OT');
    const yearNtLogs = yearLogs.filter((log) => log.testament === 'NT');
    const otUnique = dedupeChapterIds(yearOtLogs);
    const ntUnique = dedupeChapterIds(yearNtLogs);

    const dateCountMap = groupByDateKey(allTimeLogs);
    const rest = restKey ? restKey.split(',') : [];
    const sortedDates = streakDaysDesc(Array.from(dateCountMap.keys()), rest);
    const { longestStreak } = computeStreaks(sortedDates, today);
    const { thisWeekChapters, thisWeekActiveDays, deltaVsLastWeek } = computeWeeklySummary(dateCountMap, today);
    const records = computeRecords(dateCountMap, allTimeLogs, rest);

    return {
      lifetimeUniqueChapters: lifetimeUnique.size,
      yearUniqueChapters: yearUnique.size,
      otUniqueChapters: otUnique.size,
      ntUniqueChapters: ntUnique.size,
      otPercent: Math.round(otUnique.size / 929 * 100),
      ntPercent: Math.round(ntUnique.size / 260 * 100),
      longestStreak,
      thisWeekChapters,
      thisWeekActiveDays,
      deltaVsLastWeek,
      records
    };
  }, [allTimeLogs, today, restKey]);

  const currentYear = new Date().getFullYear();
  const now = new Date();

  const yearStart = `${currentYear}-01-01`;
  const yearEnd = `${currentYear}-12-31`;
  const monthStart = `${currentYear}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;

  const yearLogs = useMemo(
    () => allTimeLogs.filter((log) => log.dateKey >= yearStart && log.dateKey <= yearEnd),
    [allTimeLogs, yearStart, yearEnd]
  );
  const yearChaptersRead = yearLogs.length;

  // Book and chapter counts follow the This Year / All Time switch; everything else uses every log.
  // useBookView also re-renders Home if a new year starts while the app is open.
  const [savedBookView, setBookView, , canToggleYear] = useBookView();
  const showBookToggle = canToggleYear && hasHistory;
  const bookView = showBookToggle ? savedBookView : 'all';
  const [showYearTip, dismissYearTip] = useYearViewTip(currentYear, bookView);
  const countLogs = bookView === 'year' ? yearLogs : allTimeLogs;
  const viewSuffix = bookView === 'year' ? ` in ${currentYear}` : '';

  const weekAgo = new Date(now);
  weekAgo.setDate(weekAgo.getDate() - 7);
  const weekStart = getDateKey(weekAgo);
  const weekLogs = useMemo(
    () => allTimeLogs.filter((log) => log.dateKey >= weekStart),
    [allTimeLogs, weekStart]
  );
  const { totalCount: weekChaptersRead } = useReadingStats(weekLogs);

  const monthLogs = useMemo(
    () => allTimeLogs.filter((log) => log.dateKey >= monthStart && log.dateKey <= yearEnd),
    [allTimeLogs, monthStart, yearEnd]
  );
  const { totalCount: monthChaptersRead } = useReadingStats(monthLogs);

  const { readingDays, yearReadingDays, avgChaptersPerReadingDay } = useMemo(() => {
    const rd = new Set(allTimeLogs.map((log) => log.dateKey)).size;
    const yrd = new Set(yearLogs.map((log) => log.dateKey)).size;
    return {
      readingDays: rd,
      yearReadingDays: yrd,
      avgChaptersPerReadingDay: yrd > 0 ? (yearChaptersRead / yrd).toFixed(1) : 0,
    };
  }, [allTimeLogs, yearLogs, yearChaptersRead]);

  const { markRead, undoRead, isMarkingRead, isUndoingRead } = useToggleChapterRead({ user, allLogs: allTimeLogs });
  // Worked out only while the reader is open (a plan card's Read button passes its own day).
  const readerPlanChapters = useMemo(
    () => (readerState && !readerState.planChapters ? getCurrentPlanChapters({ plan, customDays: customPlanDays, logs: allTimeLogs }) : undefined),
    [readerState, plan, customPlanDays, allTimeLogs]
  );
  const openReader = useCallback((book, chapter, planChapters) => {
    if (!book || !userId) return;
    triggerHaptic('light');
    setReaderState({ book, chapter, planChapters });
  }, [userId]);
  const readPlanChapter = useCallback((bookIndex, chapter, planChapters) => {
    openReader(BIBLE_BOOKS[bookIndex], chapter, planChapters);
  }, [openReader]);
  const { markAllRead, isMarkingAll } = useMarkAllRead({ user, allLogs: allTimeLogs });

  const recentBooks = useMostRecentBooks(allTimeLogs);

  const hasPlan = !!plan?.startDate && !!plan?.endDate;
  const showPrompt = !hasPlan && !promptDismissed && !localStorage.getItem('bb_plan_prompt_seen');

  // ── Missed day recovery ──────────────────────────────────────────────────
  const queryClient = useQueryClient();
  const { completeToday, isCompleting: isCatchingUp } = useCompleteTodaysAssignment();

  // Track which missed-day dateKeys the user has explicitly skipped/handled
  const [skippedDays, setSkippedDays] = useState(() => {
    const skipped = new Set();
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith('bb_missed_skip_')) {
        skipped.add(key.replace('bb_missed_skip_', ''));
      }
    }
    return skipped;
  });

  const missedDay = useMemo(
    () => getOldestMissedDay({ plan, logs: allTimeLogs, todayKey: today }),
    [plan, allTimeLogs, today]
  );

  const showMissedBanner = !!missedDay && !skippedDays.has(missedDay?.dateKey);

  const handleCatchUp = useCallback(() => {
    if (!missedDay || !userId) return;
    completeToday({
      userId,
      plan,
      allTimeLogs,
      todayKey: today,          // log as today so streak is preserved
      assignedChapters: missedDay.assignment,
    });
    // The banner disappears naturally once the chapters are marked read
  }, [missedDay, userId, plan, allTimeLogs, today, completeToday]);

  const handleSkipMissedDay = useCallback(() => {
    if (!missedDay) return;
    localStorage.setItem(`bb_missed_skip_${missedDay.dateKey}`, '1');
    setSkippedDays((prev) => new Set([...prev, missedDay.dateKey]));
  }, [missedDay]);

  const handleAddDay = useCallback(async () => {
    if (!plan?.id || !missedDay) return;
    const newEndDate = addDaysKey(plan.endDate, 1);
    try {
      await base44.entities.ReadingPlan.update(plan.id, { endDate: newEndDate });
      queryClient.invalidateQueries({ queryKey: ['readingPlan', userId] });
      // Dismiss banner — user acknowledged the miss and extended the plan
      localStorage.setItem(`bb_missed_skip_${missedDay.dateKey}`, '1');
      setSkippedDays((prev) => new Set([...prev, missedDay.dateKey]));
      toast.success(`Plan extended to ${formatDateKey(newEndDate)}`);
    } catch {
      toast.error('Failed to extend plan');
    }
  }, [plan, missedDay, userId, queryClient]);

  const { totalCount: lifetimeTotalCount } = useReadingStats(allTimeLogs);
  const uniqueDays = new Set(allTimeLogs.map((log) => log.dateKey));
  const daysWithReadingDistinct = uniqueDays.size;

  const { bookChaptersRead, totalBooksCompletedDistinct } = useMemo(() => {
    const booksRead = {};
    allTimeLogs.forEach((log) => {
      if (!booksRead[log.book]) booksRead[log.book] = new Set();
      booksRead[log.book].add(log.chapter);
    });
    let completed = 0;
    Object.keys(booksRead).forEach((bookName) => {
      const bookData = BIBLE_BOOKS.find((b) => b.name === bookName);
      if (bookData && booksRead[bookName].size >= bookData.chapters) completed++;
    });
    return { bookChaptersRead: booksRead, totalBooksCompletedDistinct: completed };
  }, [allTimeLogs]);

  const handleDismissPrompt = () => {
    localStorage.setItem('bb_plan_prompt_seen', 'true');
    setPromptDismissed(true);
  };

  const filteredBooks = BIBLE_BOOKS.filter((book) => {
    if (selectedTestamentFilter === 'OT') return book.testament === 'OT';
    if (selectedTestamentFilter === 'NT') return book.testament === 'NT';
    return true;
  });

  // Pre-computed maps: O(n) once per log change instead of O(n) per book/chapter render
  const bookStatsMap = useMemo(() => {
    // Per book: track read count per chapter, then take the minimum (= full completions)
    const perBookChapterCounts = {};
    countLogs.forEach((log) => {
      if (!perBookChapterCounts[log.bookIndex]) perBookChapterCounts[log.bookIndex] = {};
      const counts = perBookChapterCounts[log.bookIndex];
      counts[log.chapter] = (counts[log.chapter] || 0) + 1;
    });
    const map = {};
    BIBLE_BOOKS.forEach((book) => {
      const counts = perBookChapterCounts[book.index] || {};
      const allCounts = Array.from({ length: book.chapters }, (_, i) => counts[i + 1] || 0);
      const completions = allCounts.length ? Math.min(...allCounts) : 0;
      const passRead = allCounts.filter((c) => c > completions).length;
      map[book.index] = { completions, passRead };
    });
    return map;
  }, [countLogs]);

  const chapterStatsMap = useMemo(() => {
    const map = {};
    countLogs.forEach((log) => {
      map[log.chapterId] = (map[log.chapterId] || 0) + 1;
    });
    return map;
  }, [countLogs]);

  const getBookStats = (book) => bookStatsMap[book.index] || { completions: 0, passRead: 0 };

  // Times every chapter of every book in a testament has been read: the lowest book count.
  const testamentCompletions = useMemo(() => {
    const lowest = (testament) => Math.min(
      ...BIBLE_BOOKS.filter((book) => book.testament === testament).map((book) => bookStatsMap[book.index]?.completions ?? 0)
    );
    return { OT: lowest('OT'), NT: lowest('NT') };
  }, [bookStatsMap]);

  const getChapterStats = (bookIndex, chapter) => {
    const chapterId = generateChapterId(bookIndex, chapter);
    const confirmedCount = chapterStatsMap[chapterId] || 0;
    // Instant marks are dropped once their save lands, so these are reads still saving.
    const optimisticCount = optimisticLogs.filter((log) => log.chapterId === chapterId && log._optimistic).length;
    return { timesRead: confirmedCount + optimisticCount };
  };

  const handleChapterClick = async (book, chapter, chapterId) => {
    if (!userId) {
      toast.error('Please log in again');
      return;
    }
    if (isReadModeActive) {
      // Read Mode: open BibleReader overlay
      setReaderState({ book, chapter });
      return;
    }
    // Log Mode: mark as read — fire-and-forget so UI updates instantly via onMutate
    const now = new Date();
    markRead({
      userId,
      dateKey: getDateKey(now),
      timestamp: now.toISOString(),
      book: book.name,
      bookIndex: book.index,
      chapter,
      chapterId,
      testament: book.testament
    }).catch((error) => {
      toast.error(error?.message || 'Action failed. Please try again.');
    });
  };

  const handleToggleReadMode = () => {
    const next = !isReadModeActive;
    setIsReadModeActive(next);
    if (showReaderBadge) {
      setShowReaderBadge(false);
      localStorage.setItem('bb_reader_discovered', '1');
    }
    if (next && !localStorage.getItem('bb_reader_tooltip_seen')) {
      setShowReaderTooltip(true);
      localStorage.setItem('bb_reader_tooltip_seen', '1');
      setTimeout(() => setShowReaderTooltip(false), 4000);
    }
  };

  // One-time "Read right here in the app" reminder. Once per person (kept in the
  // synced announcementsSeen list), never for people who already use Read mode on this
  // device or in their first 3 days (onboarding just showed them), and only when
  // nothing else is asking for attention on Home.
  const readingHowToSeen = seenAnnouncements.includes(READING_HOWTO_ID);
  const accountDays = user?.created_date ? (Date.now() - new Date(user.created_date).getTime()) / 86400000 : Infinity;
  const readingHowToEligible = !!user && !readingHowToSeen && showReaderBadge
    && accountDays >= 3
    && user.tourStatus !== 'skipped' && !showNewPlansCard && !showRecapCard;
  const homeIsClear = !selectedBook && !readerState && !showReminderPrompt && !planOpen && !planPreviewOpen && !showMarkAllConfirm;
  const [showReadingHowTo, setShowReadingHowTo] = useState(false);
  useEffect(() => {
    if (!readingHowToEligible || !homeIsClear || showReadingHowTo) return undefined;
    // Wait a moment after Home settles, then show only if no other popup is open.
    const t = setTimeout(() => {
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      setShowReadingHowTo(true);
    }, 2500);
    return () => clearTimeout(t);
  }, [readingHowToEligible, homeIsClear, showReadingHowTo]);
  const markReadingHowToSeen = () => {
    setShowReadingHowTo(false);
    if (readingHowToSeen) return;
    const announcementsSeen = [...seenAnnouncements, READING_HOWTO_ID];
    updateUser({ announcementsSeen });
    base44.auth.updateMe({ announcementsSeen }).catch((error) => console.error('Failed to save announcement:', error));
  };
  const showMeReading = () => {
    markReadingHowToSeen();
    triggerHaptic('light');
    setSelectedBook(recentBooks[0] || BIBLE_BOOKS.find((b) => b.name === 'John') || BIBLE_BOOKS[0]);
    if (!isReadModeActive) handleToggleReadMode();
  };

  if (isLoadingAuth) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <LoadingSpinner />
      </div>
    );
  }

  if (!user || !userId) {
    return (
      <AuthRecoveryScreen
        errorType="session_missing"
        onRetry={retryAuth}
        onLogout={() => logout(true)}
      />
    );
  }

  const getWeeklyQuote = () => {
    const startOfYear = new Date(currentYear, 0, 1);
    const weeksSinceStartOfYear = Math.floor((now - startOfYear) / (7 * 24 * 60 * 60 * 1000));
    return WEEKLY_QUOTES[weeksSinceStartOfYear % WEEKLY_QUOTES.length];
  };

  return (
    <div className="min-h-screen bg-background pb-24">
      <HomeSnow />
      <div className="max-w-6xl mx-auto px-5 pb-8">
        {!selectedBook && (
          <>
            <HomeGreeting user={user} readToday={todayLogs.length > 0} currentStreak={currentStreak} restedToday={restedToday} />

            <AnimatePresence>
              {showRecapCard && recapHasReading && (
                <RecapEntryCard key="recap-card" year={recapYear} returnTo="/home" onDismiss={dismissRecapCard} />
              )}
              {showWelcome && (
                <WelcomeCard
                  key="welcome-card"
                  name={user?.displayName || user?.full_name?.split(' ')[0] || ''}
                  onPickBook={scrollToBooks}
                  onTour={user.tourStatus === 'skipped' ? () => navigate('/tour', { state: { returnTo: '/home' } }) : null}
                  onDismiss={dismissWelcome}
                />
              )}
              {/* The welcome card offers the tour itself, so this waits until it's gone. */}
              {user.tourStatus === 'skipped' && !showWelcome && (
                <TourPromptCard
                  key="tour-card"
                  onStart={() => navigate('/tour', { state: { returnTo: '/home' } })}
                  onDismiss={dismissTourCard}
                />
              )}
              {showNewPlansCard && (
                <NewPlansCard
                  key="new-plans-card"
                  planNames={THEMED_PLANS_DROP.themeKeys.map((key) => THEME_OPTIONS.find((t) => t.id === key)?.name).filter(Boolean)}
                  onExplore={exploreNewPlans}
                  onDismiss={markNewPlansSeen}
                />
              )}
            </AnimatePresence>

            <GraceAlertBanner tierColor={getTier(currentStreak).color} />

            <AnimatePresence>
              {showMissedBanner && (
                <MissedDayBanner
                  missedDay={missedDay}
                  onCatchUp={handleCatchUp}
                  onSkip={handleSkipMissedDay}
                  onAddDay={handleAddDay}
                  isSaving={isCatchingUp}
                />
              )}
            </AnimatePresence>

            <TodayAssignmentCard
              plan={plan}
              allTimeLogs={allTimeLogs}
              todayKey={today}
              userId={userId}
              onOpenPlanModal={() => setPlanOpen(true)}
              onOpenPlanPreview={() => setPlanPreviewOpen(true)}
              onReadChapter={readPlanChapter}
              onDismissPrompt={handleDismissPrompt}
              showPrompt={showPrompt}
            />

            <ProgressHero
              currentStreak={currentStreak}
              records={trackerStats.records}
              todayLogs={todayLogs}
              restedToday={restedToday}
              thisWeekChapters={trackerStats.thisWeekChapters}
              yearChapters={yearChaptersRead}
            />

            {energyMode && (
              <div className="mb-5">
                <XPBar user={user} xpBalance={xpBalance} walletLevel={walletLevel} />
              </div>
            )}

            <WeekView logs={allTimeLogs} tierColor={getTier(currentStreak).color} restDays={restDays} graceDays={graceCoveredDates} ready={!isLoadingLogs} />

            <ChristmasCountdown />
            <NewYearCard />

            <DailyTrivia logs={allTimeLogs} />

            {/* Above everything it changes: Continue Reading, the testament counters and the books. */}
            {showBookToggle && <BookViewToggle view={bookView} onChange={(v) => { setBookView(v); if (showYearTip) dismissYearTip(); }} year={currentYear} />}
            {showYearTip && <YearViewTip year={currentYear} lastYearChapters={lastYearChapters} onDismiss={dismissYearTip} />}

            {recentBooks.length > 0 && (
              <div className="mb-6">
                <h2 className="text-lg font-semibold text-foreground mb-3">Continue Reading</h2>
                <div className="grid grid-cols-2 gap-2">
                  {recentBooks.slice(0, 2).map((book) => {
                    const stats = getBookStats(book);
                    return (
                      <BookCard
                        key={book.index}
                        book={book}
                        completions={stats.completions}
                        chaptersRead={stats.passRead}
                        onClick={() => setSelectedBook(book)}
                        compact={true}
                      />
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex gap-2 mb-5 scroll-mt-4" data-home-books>
              <button
                onClick={() => setSelectedTestamentFilter('OT')}
                aria-label={testamentCompletions.OT > 0 ? `Old Testament, read ${testamentCompletions.OT} ${testamentCompletions.OT === 1 ? 'time' : 'times'}${viewSuffix}` : undefined}
                className="relative flex-1 min-w-0 h-10 text-sm max-[359px]:text-xs font-semibold rounded-xl transition-all whitespace-nowrap"
                style={selectedTestamentFilter === 'OT' ? {
                  background: 'rgba(34,197,94,0.12)',
                  border: '2px solid #22C55E',
                  color: '#16A34A',
                  boxShadow: '0 0 0 1px rgba(34,197,94,0.2)'
                } : {
                  background: 'hsl(var(--muted))',
                  border: '2px solid transparent',
                  color: 'hsl(var(--muted-foreground))'
                }}
              >
                {/* With a count, the label moves a little left so it never runs under the circle. */}
                <span className={testamentCompletions.OT > 0 ? 'inline-block pr-6' : undefined}>Old Testament</span>
                {testamentCompletions.OT > 0 && <CompletionBadge count={testamentCompletions.OT} className="absolute right-1.5 top-1/2 -translate-y-1/2" />}
              </button>
              <button
                onClick={() => setSelectedTestamentFilter('NT')}
                aria-label={testamentCompletions.NT > 0 ? `New Testament, read ${testamentCompletions.NT} ${testamentCompletions.NT === 1 ? 'time' : 'times'}${viewSuffix}` : undefined}
                className="relative flex-1 min-w-0 h-10 text-sm max-[359px]:text-xs font-semibold rounded-xl transition-all whitespace-nowrap"
                style={selectedTestamentFilter === 'NT' ? {
                  background: 'rgba(34,197,94,0.12)',
                  border: '2px solid #22C55E',
                  color: '#16A34A',
                  boxShadow: '0 0 0 1px rgba(34,197,94,0.2)'
                } : {
                  background: 'hsl(var(--muted))',
                  border: '2px solid transparent',
                  color: 'hsl(var(--muted-foreground))'
                }}
              >
                {/* With a count, the label moves a little left so it never runs under the circle. */}
                <span className={testamentCompletions.NT > 0 ? 'inline-block pr-6' : undefined}>New Testament</span>
                {testamentCompletions.NT > 0 && <CompletionBadge count={testamentCompletions.NT} className="absolute right-1.5 top-1/2 -translate-y-1/2" />}
              </button>
            </div>
          </>
        )}

        {!selectedBook ? (
          <div className="grid grid-cols-2 gap-2 mb-6">
            {filteredBooks.map((book) => {
              const stats = getBookStats(book);
              return (
                <BookCard
                  key={book.index}
                  book={book}
                  completions={stats.completions}
                  chaptersRead={stats.passRead}
                  onClick={() => setSelectedBook(book)}
                  tile
                />
              );
            })}
          </div>
        ) : (
          <motion.div
            key={selectedBook.name}
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            className="bg-card border border-border rounded-2xl p-5 shadow-sm"
          >
            <div className="flex flex-col mb-5" style={{ gap: '8px' }}>
              <div className="flex items-center gap-3">
                <button
                  className="h-9 w-9 p-0 shrink-0 flex items-center justify-center rounded-xl hover:bg-muted transition-colors"
                  onClick={() => setSelectedBook(null)}
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <h2 className="text-xl font-semibold text-foreground flex-1">{selectedBook.name}</h2>
              </div>

              {/* Segmented Control */}
              <div
                className="relative flex rounded-full border border-border overflow-hidden"
                style={{ background: 'var(--btn-inactive-bg)', padding: '2px' }}
              >
                {/* Sliding pill */}
                <div
                  className="absolute top-[2px] bottom-[2px] rounded-full"
                  style={{
                    background: 'linear-gradient(135deg, #16A34A, #22C55E)',
                    width: 'calc(50% - 2px)',
                    left: isReadModeActive ? '50%' : '2px',
                    transition: 'left 140ms cubic-bezier(0.4, 0, 0.2, 1)',
                  }}
                />
                {/* Mark Complete */}
                <button
                  onClick={() => { if (isReadModeActive) { handleToggleReadMode(); triggerHaptic('light'); } }}
                  className="relative flex-1 flex items-center justify-center gap-1.5 h-10 text-sm font-semibold z-10 whitespace-nowrap"
                  style={{ color: !isReadModeActive ? '#fff' : 'var(--btn-inactive-text)', transition: 'color 140ms' }}
                >
                  <CheckSquare className="w-4 h-4 shrink-0" />
                  Mark Complete
                </button>
                {/* Read Chapter */}
                <button
                  onClick={() => { if (!isReadModeActive) { handleToggleReadMode(); triggerHaptic('light'); } }}
                  className="relative flex-1 flex items-center justify-center gap-1.5 h-10 text-sm font-semibold z-10 whitespace-nowrap"
                  style={{ color: isReadModeActive ? '#fff' : 'var(--btn-inactive-text)', transition: 'color 140ms' }}
                >
                  <BookOpen className="w-4 h-4 shrink-0" />
                  Read Chapter
                </button>
              </div>

              {/* Mark All as Read */}
              <div className="flex justify-center">
                <button
                  onClick={() => setShowMarkAllConfirm(true)}
                  disabled={isMarkingAll || isMarkingRead || isUndoingRead}
                  className="flex items-center gap-1.5 px-5 py-1.5 rounded-xl text-xs font-semibold transition-all disabled:opacity-40 active:scale-[0.97]"
                  style={{ background: 'var(--btn-inactive-bg)' }}
                >
                  <Zap className="w-3.5 h-3.5 shrink-0" style={{ color: '#16A34A' }} />
                  <span style={{ color: 'var(--btn-inactive-text)' }}>{isMarkingAll ? 'Marking...' : 'Mark All as Read'}</span>
                </button>
              </div>

            </div>
            <p key={isReadModeActive ? 'read' : 'mark'} className="text-xs text-center mb-5 animate-in fade-in duration-200" style={{ opacity: 0.55, color: 'inherit' }}>
              {isReadModeActive ? '📖 Tap a chapter to read' : '✅ Tap a chapter to mark complete'}
              {bookView === 'year' && ` · showing ${currentYear}`}
            </p>
            <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-3.5">
              {Array.from({ length: selectedBook.chapters }, (_, i) => i + 1).map((chapter) => {
                const chapterId = generateChapterId(selectedBook.index, chapter);
                const chapterStats = getChapterStats(selectedBook.index, chapter);
                return (
                  <ChapterTile
                    key={chapter}
                    chapter={chapter}
                    chapterId={chapterId}
                    timesRead={chapterStats.timesRead}
                    christmasStar={showDecor && isChristmasChapter(selectedBook.index, chapter)}
                    lastRead={lastRead?.bookIndex === selectedBook.index && lastRead.chapter === chapter}
                    onClick={() => handleChapterClick(selectedBook, chapter, chapterId)}
                    disabled={isMarkingRead || isUndoingRead}
                  />
                );
              })}
            </div>
            {showDecor && bookHasChristmasChapters(selectedBook.index) && (
              <p className="text-xs text-center text-muted-foreground mt-4 flex items-center justify-center gap-1.5">
                <span aria-hidden="true" style={{ color: '#EAB308' }}>★</span> Part of the Christmas story
              </p>
            )}

            {/* Book challenge sits below every chapter, so readers scroll past the book to reach it */}
            {(() => {
              const bookChallenge = getChallengeForBook(selectedBook.name);
              if (!bookChallenge) return null;
              return (
                <div className="mt-10">
                  <ChallengeCard
                    challenge={bookChallenge}
                    chapterCount={selectedBook.chapters}
                    readCount={isBookComplete(allTimeLogs, bookChallenge, selectedBook.chapters).readCount}
                    summary={summarizeAttempts(challengeAttempts, bookChallenge.id)}
                    onOpen={() => navigate(`/challenge?id=${bookChallenge.id}`, { state: { returnTo: '/home' } })}
                  />
                </div>
              );
            })()}
          </motion.div>
        )}
      </div>

      {/* BibleReader overlay */}
      <AnimatePresence>
        {readerState && (
          <BibleReader
            key={`${readerState.book.index}-${readerState.chapter}`}
            book={readerState.book}
            chapter={readerState.chapter}
            userId={userId}
            onClose={(where) => {
              setReaderState(null);
              if (!where?.book) return;
              setLastRead({ bookIndex: where.book.index, chapter: where.chapter, at: Date.now() });
              // Read on into the next book: show that book's chapters.
              if (selectedBook && where.book.index !== selectedBook.index) setSelectedBook(where.book);
            }}
            markChapterRead={markRead}
            undoChapterRead={undoRead}
            planChapters={readerState.planChapters || readerPlanChapters}
          />
        )}
      </AnimatePresence>

      <CheeredPopup blocked={showReminderPrompt || !!readerState || planOpen || planPreviewOpen || showReadingHowTo} />

      <AnimatePresence>
        {showReadingHowTo && (
          <ReadingHowTo key="reading-howto" onShowMe={showMeReading} onDismiss={markReadingHowToSeen} />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showReminderPrompt && (
          <NotificationPrompt key="reminder-prompt" onClose={() => setShowReminderPrompt(false)} />
        )}
      </AnimatePresence>

      <AlertDialog open={showMarkAllConfirm} onOpenChange={setShowMarkAllConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Mark all chapters as read?</AlertDialogTitle>
            <AlertDialogDescription>
              This will log every chapter in {selectedBook?.name} as read today. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={async () => { await markAllRead({ userId, book: selectedBook }); setShowMarkAllConfirm(false); }}>
              Mark All as Read
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <PlanModal
        open={planOpen}
        onClose={() => setPlanOpen(false)}
        userId={userId}
        existingPlan={plan}
        logs={allTimeLogs}
      />

      <PlanPreviewSheet
        open={planPreviewOpen}
        onClose={() => setPlanPreviewOpen(false)}
        plan={plan}
        userId={userId}
        todayKey={today}
        logs={allTimeLogs}
        onOpenPlanModal={() => {
          setPlanPreviewOpen(false);
          setPlanOpen(true);
        }}
      />
    </div>
  );
}
import { useState, useCallback } from 'react';
import { toast } from 'sonner';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { getDateKey } from '@/components/bible/utils/dateUtils';
import { restDaysOf, withRestDay } from '@/components/streak/restDays';

// One-time intro for rest days, kept in the same synced announcementsSeen list
// the Home announcement cards use. Seen once on any device = seen everywhere.
export const REST_INTRO_ID = 'rest-days-intro';
const FIRST_REST_TOAST = 'Your first rest day 🌿 "He maketh me to lie down in green pastures." Psalm 23:2';

// Today's Rest & Reflect check-off for the signed-in reader. The day shows as
// checked right away; if saving fails it's put back and the reader is told.
export function useRestDay(todayKey = getDateKey()) {
  const { user, updateUser } = useAuth();
  const [isSaving, setIsSaving] = useState(false);
  const restDays = restDaysOf(user);
  const restedToday = restDays.includes(todayKey);
  const seen = Array.isArray(user?.announcementsSeen) ? user.announcementsSeen : [];
  // Show the "New" hints until they dismiss one or check their first rest day.
  const showIntro = !!user && !seen.includes(REST_INTRO_ID) && restDays.length === 0;

  const dismissIntro = useCallback(() => {
    if (!user || seen.includes(REST_INTRO_ID)) return;
    const announcementsSeen = [...seen, REST_INTRO_ID];
    updateUser({ announcementsSeen });
    base44.auth.updateMe({ announcementsSeen }).catch((error) => console.error('Failed to save announcement:', error));
  }, [user, seen, updateUser]);

  // Add (on = true) or remove a rest day on any date up to today.
  const setRestDay = useCallback(async (dateKey, on = true) => {
    if (!user || isSaving || dateKey > getDateKey()) return;
    const before = restDaysOf(user);
    if (before.includes(dateKey) === on) return;
    const next = on ? withRestDay(before, dateKey) : before.filter((d) => d !== dateKey);
    // Their very first rest day gets a warmer message, once, and retires the intro hints.
    const seenBefore = Array.isArray(user.announcementsSeen) ? user.announcementsSeen : [];
    const isFirst = on && !seenBefore.includes(REST_INTRO_ID);
    const patch = isFirst ? { restDays: next, announcementsSeen: [...seenBefore, REST_INTRO_ID] } : { restDays: next };
    setIsSaving(true);
    updateUser(patch);
    try {
      await base44.auth.updateMe(patch);
      if (isFirst) toast.success(FIRST_REST_TOAST, { duration: 6000 });
      else toast.success(on ? 'Rest day checked. Your streak is safe. 🌿' : 'Rest day removed.');
    } catch (error) {
      console.error('Failed to save rest day:', error);
      updateUser(isFirst ? { restDays: before, announcementsSeen: seenBefore } : { restDays: before });
      toast.error("Couldn't save your rest day. Please try again.");
    } finally {
      setIsSaving(false);
    }
  }, [user, isSaving, updateUser]);

  const markRested = useCallback(() => {
    if (!restedToday) setRestDay(todayKey, true);
  }, [restedToday, setRestDay, todayKey]);

  return { restDays, restedToday, markRested, setRestDay, isSaving, showIntro, dismissIntro };
}

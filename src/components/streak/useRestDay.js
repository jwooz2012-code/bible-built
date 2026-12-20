import { useState, useCallback } from 'react';
import { toast } from 'sonner';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { getDateKey } from '@/components/bible/utils/dateUtils';
import { restDaysOf, withRestDay } from '@/components/streak/restDays';

// Today's Rest & Reflect check-off for the signed-in reader. The day shows as
// checked right away; if saving fails it's put back and the reader is told.
export function useRestDay(todayKey = getDateKey()) {
  const { user, updateUser } = useAuth();
  const [isSaving, setIsSaving] = useState(false);
  const restDays = restDaysOf(user);
  const restedToday = restDays.includes(todayKey);

  // Add (on = true) or remove a rest day on any date up to today.
  const setRestDay = useCallback(async (dateKey, on = true) => {
    if (!user || isSaving || dateKey > getDateKey()) return;
    const before = restDaysOf(user);
    if (before.includes(dateKey) === on) return;
    const next = on ? withRestDay(before, dateKey) : before.filter((d) => d !== dateKey);
    setIsSaving(true);
    updateUser({ restDays: next });
    try {
      await base44.auth.updateMe({ restDays: next });
      toast.success(on ? 'Rest day checked. Your streak is safe. 🌿' : 'Rest day removed.');
    } catch (error) {
      console.error('Failed to save rest day:', error);
      updateUser({ restDays: before });
      toast.error("Couldn't save your rest day. Please try again.");
    } finally {
      setIsSaving(false);
    }
  }, [user, isSaving, updateUser]);

  const markRested = useCallback(() => {
    if (!restedToday) setRestDay(todayKey, true);
  }, [restedToday, setRestDay, todayKey]);

  return { restDays, restedToday, markRested, setRestDay, isSaving };
}

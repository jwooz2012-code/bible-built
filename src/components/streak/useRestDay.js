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

  const markRested = useCallback(async () => {
    if (!user || restedToday || isSaving) return;
    const before = restDaysOf(user);
    const next = withRestDay(before, todayKey);
    setIsSaving(true);
    updateUser({ restDays: next });
    try {
      await base44.auth.updateMe({ restDays: next });
      toast.success('Rest day checked. Your streak is safe. 🌿');
    } catch (error) {
      console.error('Failed to save rest day:', error);
      updateUser({ restDays: before });
      toast.error("Couldn't save your rest day. Please try again.");
    } finally {
      setIsSaving(false);
    }
  }, [user, restedToday, isSaving, todayKey, updateUser]);

  return { restDays, restedToday, markRested, isSaving };
}

import { motion } from 'framer-motion';
import { CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { triggerHaptic } from '@/components/utils/haptics';
import { useRestDay } from '@/components/streak/useRestDay';

const REST = 'hsl(199 70% 45%)';

// "Rest & Reflect" check-off for a planned rest day. Checking it keeps the streak
// going without using a grace day. If they've already read today, the day already
// counts, so it just says so.
export default function RestDayCheck({ todayKey, readToday = false, className = '' }) {
  const { restedToday, markRested, isSaving } = useRestDay(todayKey);
  if (readToday) {
    return (
      <div className={className}>
        <div className="w-full h-9 rounded-md flex items-center justify-center text-sm font-medium text-white" style={{ background: 'hsl(142 70% 35%)' }} data-rest-check>
          <CheckCircle2 className="w-4 h-4 mr-2" />You read today · Streak counted
        </div>
      </div>
    );
  }
  return (
    <div className={className}>
      <motion.div whileTap={!restedToday ? { scale: 0.97 } : {}}>
        <Button
          onClick={(e) => { e.stopPropagation(); if (!restedToday) { triggerHaptic(); markRested(); } }}
          disabled={restedToday || isSaving}
          className="w-full transition-all duration-200"
          style={restedToday
            ? { background: 'hsl(142 70% 35%)', color: '#fff', opacity: 1, cursor: 'default' }
            : { background: REST, color: '#fff', boxShadow: `0 2px 8px color-mix(in srgb, ${REST} 35%, transparent)` }}
          data-rest-check
        >
          {isSaving ? 'Saving…' : restedToday
            ? <><CheckCircle2 className="w-4 h-4 mr-2" />Rested Today · Streak Safe</>
            : 'Rest & Reflect'}
        </Button>
      </motion.div>
      {!restedToday && (
        <p className="text-xs text-muted-foreground text-center mt-2">Check it to keep your streak going. No grace day used.</p>
      )}
    </div>
  );
}

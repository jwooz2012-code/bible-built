import { motion } from 'framer-motion';
import { CheckCircle2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { triggerHaptic } from '@/components/utils/haptics';
import { useRestDay } from '@/components/streak/useRestDay';

const REST = 'hsl(199 70% 45%)';

// "Rest & Reflect" check-off for a planned rest day. Checking it keeps the streak
// going without using a grace day. If they've already read today, the day already
// counts, so it just says so.
export default function RestDayCheck({ todayKey, readToday = false, className = '' }) {
  const { restedToday, markRested, isSaving, showIntro, dismissIntro } = useRestDay(todayKey);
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
      {!restedToday && (showIntro ? (
        <div className="flex items-start gap-1.5 mt-2" data-rest-intro>
          <span className="shrink-0 whitespace-nowrap text-[10px] leading-4 font-bold uppercase tracking-wide px-1.5 rounded-full text-white" style={{ background: REST }}>✨ New</span>
          <p className="flex-1 text-xs leading-4 text-muted-foreground">Rested today? Check it. Your streak keeps going, no grace day used.</p>
          <button type="button" aria-label="Dismiss" onClick={(e) => { e.stopPropagation(); dismissIntro(); }} className="p-1 -m-1 text-muted-foreground/60 hover:text-muted-foreground">
            <X className="w-3 h-3" />
          </button>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground text-center mt-2">Check it to keep your streak going. No grace day used.</p>
      ))}
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import { triggerHaptic } from '@/components/utils/haptics';
import { prefersReducedMotion } from '@/components/holiday/holidaySeason';
import { useTheme } from '@/components/ThemeProvider';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { getDateKey } from '@/components/bible/utils/dateUtils';
import { Shield } from 'lucide-react';

function useIsDark() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));
  useEffect(() => {
    const obs = new MutationObserver(() => setDark(document.documentElement.classList.contains('dark')));
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => obs.disconnect();
  }, []);
  return dark;
}

// restDays / graceDays: date keys to mark with the same symbols as the Calendar
// (a leaf for a Rest & Reflect day, a shield for a grace day).
// Days that filled in (read, or a rest day) since the row was last on screen get a
// quick pop, and today sparkles once when it's done. What the row last showed is kept
// on this device (bb_week_seen: this week's filled days only).
const WEEK_SEEN_KEY = 'bb_week_seen';
const SPARKS = [0, 60, 120, 180, 240, 300];

// ready: false while the reading history is still loading, so a slow load never
// looks like a whole week filling in at once.
export default function WeekView({ logs = [], tierColor, restDays = [], graceDays = [], ready = true }) {
  const navigate = useNavigate();
  const isDark = useIsDark();
  const { energyMode } = useTheme();
  const today = new Date();

  const startOfWeek = new Date(today);
  const diff = startOfWeek.getDate() - startOfWeek.getDay();
  startOfWeek.setDate(diff);
  startOfWeek.setHours(0, 0, 0, 0);

  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(startOfWeek);
    d.setDate(startOfWeek.getDate() + i);
    return d;
  });

  const logsGrouped = logs.reduce((acc, log) => {
    acc[log.dateKey] = (acc[log.dateKey] || 0) + 1;
    return acc;
  }, {});

  const todayKey = getDateKey(today);
  const restSet = new Set(restDays);
  const graceSet = new Set(graceDays || []);

  const weekId = getDateKey(startOfWeek);
  const filledSig = weekDays
    .map((d) => getDateKey(d))
    .filter((k) => logsGrouped[k] > 0 || restSet.has(k))
    .join(',');
  const [popKeys, setPopKeys] = useState([]);
  const [sparkle, setSparkle] = useState(false);
  useEffect(() => {
    if (!ready) return undefined;
    const filled = filledSig ? filledSig.split(',') : [];
    let prev = null;
    try { prev = JSON.parse(localStorage.getItem(WEEK_SEEN_KEY) || 'null'); } catch { prev = null; }
    try { localStorage.setItem(WEEK_SEEN_KEY, JSON.stringify({ week: weekId, days: filled })); } catch { /* private mode */ }
    // First time on this device, or a new week: just remember it.
    if (!prev || prev.week !== weekId || !Array.isArray(prev.days) || prefersReducedMotion()) return undefined;
    const newly = filled.filter((k) => !prev.days.includes(k));
    if (!newly.length) return undefined;
    setPopKeys(newly);
    const todayDone = newly.includes(todayKey);
    if (todayDone) setSparkle(true);
    const buzz = setTimeout(() => triggerHaptic('light'), 950);
    const done = setTimeout(() => { setPopKeys([]); setSparkle(false); }, 2400);
    return () => { clearTimeout(buzz); clearTimeout(done); };
  }, [ready, filledSig, weekId, todayKey]);



  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.55, duration: 0.4 }}
      className="bg-card border border-border rounded-2xl p-3 mb-4 shadow-sm"
    >
      <h3 className="text-sm font-semibold text-muted-foreground/70 uppercase tracking-wide mb-3">This Week</h3>

      <div className="relative">

        <div className="grid grid-cols-7 gap-1.5 relative">
          {weekDays.map((date, i) => {
            const dateKey = getDateKey(date);
            const count = logsGrouped[dateKey] || 0;
            const isToday = todayKey === dateKey;
            const hasActivity = count > 0;
            const isRestDay = !hasActivity && restSet.has(dateKey);
            const isGraceDay = !hasActivity && !isRestDay && graceSet.has(dateKey);
            const pops = popKeys.includes(dateKey);
            // Same tints as the Calendar, and not faded like an empty day.
            const markTint = isToday ? null
              : isRestDay ? { background: 'rgba(14,165,233,0.08)', borderColor: 'rgba(14,165,233,0.30)', opacity: 1 }
              : isGraceDay ? { background: `${tierColor || '#F97316'}0D`, borderColor: `${tierColor || '#F97316'}30`, opacity: 1 }
              : null;

            return (
              <motion.button
                key={i}
                whileTap={{ scale: 1.05 }}
                animate={pops ? { scale: [1, 1.16, 0.96, 1] } : { scale: 1 }}
                transition={pops ? { delay: 0.9, duration: 0.55, ease: 'easeOut' } : undefined}
                data-week-pop={pops || undefined}
                onClick={() => navigate(`${createPageUrl('Calendar')}?day=${dateKey}`)}
                aria-label={`${date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}${hasActivity ? `, ${count} ${count === 1 ? 'chapter' : 'chapters'}` : isRestDay ? ', rest day' : isGraceDay ? ', grace day' : ''}. Open in Calendar`}
                className="relative flex flex-col items-center justify-center rounded-xl py-1.5 px-1 gap-0.5 transition-colors border"
                style={energyMode ? {
                  minHeight: 54,
                  background: isToday
                    ? 'rgba(28,32,38,0.6)'
                    : hasActivity
                    ? 'rgba(28,32,38,0.9)'
                    : 'hsl(var(--card))',
                  borderColor: isToday
                    ? 'hsl(var(--primary))'
                    : hasActivity
                    ? 'hsla(var(--primary)/0.4)'
                    : 'hsl(var(--border))',
                  borderWidth: isToday ? '2px' : hasActivity ? '1.5px' : '1px',
                  boxShadow: isToday ? '0 0 0 1px hsla(var(--primary)/0.2)' : hasActivity ? 'inset 0 0 8px hsla(var(--primary)/0.1)' : 'none',
                  opacity: (!isToday && !hasActivity) ? 0.45 : 1,
                  ...markTint,
                } : {
                  minHeight: 54,
                  background: isToday
                    ? 'transparent'
                    : hasActivity
                    ? 'hsl(var(--accent))'
                    : isDark ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.02)',
                  borderColor: isToday
                    ? 'transparent'
                    : hasActivity
                    ? 'hsl(var(--accent))'
                    : isDark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.07)',
                  opacity: (!isToday && !hasActivity) ? 0.55 : 1,
                  ...markTint,
                  ...(isToday ? {
                    background: tierColor
                      ? `${tierColor}22`
                      : 'rgba(249,115,22,0.13)',
                    borderColor: tierColor ? `${tierColor}60` : 'rgba(249,115,22,0.4)',
                    boxShadow: `0 0 10px ${tierColor ? tierColor + '30' : 'rgba(249,115,22,0.20)'}`,
                  } : {})
                }}
              >
                {isToday && sparkle && (
                  <span className="absolute inset-0 pointer-events-none" aria-hidden="true" data-week-sparkle>
                    {SPARKS.map((deg) => (
                      <motion.span
                        key={deg}
                        className="absolute left-1/2 top-1/2 w-2 h-2 -ml-1 -mt-1 rounded-full"
                        style={{ background: tierColor || '#F59E0B', boxShadow: `0 0 6px ${tierColor || '#F59E0B'}` }}
                        initial={{ x: 0, y: 0, opacity: 0, scale: 0.4 }}
                        animate={{
                          x: Math.cos((deg * Math.PI) / 180) * 40,
                          y: Math.sin((deg * Math.PI) / 180) * 40,
                          opacity: [0, 1, 0],
                          scale: [0.4, 1.1, 0.6],
                        }}
                        transition={{ delay: 1.05, duration: 0.85, ease: 'easeOut' }}
                      />
                    ))}
                  </span>
                )}
                {isToday && (
                  <motion.div
                    className="absolute inset-0 rounded-xl pointer-events-none"
                    animate={{ opacity: [0.08, 0.16, 0.08] }}
                    transition={{ duration: 2.5, repeat: Infinity, ease: 'easeInOut' }}
                    style={{ background: energyMode ? 'hsl(var(--primary))' : (tierColor || '#F97316') }}
                  />
                )}

                <span
                  className="text-[11px] font-semibold tracking-wide"
                  style={{ color: energyMode ? 'hsl(var(--muted-foreground))' : (isToday ? (tierColor || '#F97316') : 'hsl(var(--muted-foreground))') }}
                >
                  {date.toLocaleDateString('en-US', { weekday: 'short' })}
                </span>
                <span
                  className="text-sm font-bold"
                  style={{ color: energyMode ? 'hsl(var(--foreground))' : (isToday ? (tierColor || '#F97316') : 'hsl(var(--foreground))') }}
                >
                  {date.getDate()}
                </span>

                {/* Chapter count or completion dot */}
                <div className="h-4 flex flex-col items-center justify-center gap-0.5">
                  {hasActivity ? (
                    <>
                      <span className="text-[11px] font-bold" style={{ color: isToday ? (tierColor || '#10B981') : '#10B981' }}>
                        {count}
                      </span>
                      <div
                        className="w-1.5 h-1.5 rounded-full"
                        style={{ background: isToday ? (tierColor || '#10B981') : '#10B981' }}
                      />
                    </>
                  ) : isRestDay ? (
                    <span className="text-[11px] leading-none" title="Rest day: your streak kept going" aria-label="Rest day">🌿</span>
                  ) : isGraceDay ? (
                    <Shield
                      aria-label="Grace day"
                      style={{ width: 11, height: 11, fill: tierColor || '#F97316', stroke: tierColor || '#F97316', strokeWidth: 1.5, opacity: 0.6 }}
                    />
                  ) : (
                    <div className="w-1.5 h-1.5" />
                  )}
                </div>
              </motion.button>
            );
          })}
        </div>
      </div>
    </motion.div>
  );
}
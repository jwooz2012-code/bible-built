import React, { useState, useEffect, useCallback } from 'react';
import BadgeTiersModal from '@/components/badges/BadgeTiersModal';
import { useTheme } from '@/components/ThemeProvider';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { useHolidayDecor, CANDY_STRIPE } from '@/components/holiday/holidaySeason';
import SantaHat from '@/components/holiday/SantaHat';
import { BookOpen, Check, Star, Shield, Crown, Sprout, Calendar, Layers } from 'lucide-react';

// ─── Tier config ───────────────────────────────────────────────────────────────
const TIERS = [
  {
    min: 0,   max: 6,        label: 'Follower',   next: 7,   nextLabel: 'Disciple',
    color: '#22C55E', bg: 'rgba(34,197,94,0.15)',   border: 'rgba(34,197,94,0.30)',   Icon: Sprout,
  },
  {
    min: 7,   max: 29,       label: 'Disciple',   next: 30,  nextLabel: 'Warrior',
    color: '#3B82F6', bg: 'rgba(59,130,246,0.15)',  border: 'rgba(59,130,246,0.30)',  Icon: BookOpen,
  },
  {
    min: 30,  max: 99,       label: 'Warrior',    next: 100, nextLabel: 'Builder',
    color: '#EF4444', bg: 'rgba(239,68,68,0.15)',   border: 'rgba(239,68,68,0.30)',   Icon: Shield,
  },
  {
    min: 100, max: 249,      label: 'Builder',    next: 250, nextLabel: 'Faithful',
    color: '#06B6D4', bg: 'rgba(6,182,212,0.15)',   border: 'rgba(6,182,212,0.30)',   Icon: Layers,
  },
  {
    min: 250, max: 499,      label: 'Faithful',   next: 500, nextLabel: 'Steadfast',
    color: '#8B5CF6', bg: 'rgba(139,92,246,0.15)',  border: 'rgba(139,92,246,0.30)',  Icon: Crown,
  },
  {
    min: 500, max: Infinity, label: 'Steadfast',  next: null, nextLabel: null,
    color: '#FDE047', bg: 'rgba(253,224,71,0.15)',  border: 'rgba(253,224,71,0.30)',  Icon: Star,
  },
];

export function getTier(streak) {
  return TIERS.find(t => streak >= t.min && streak <= t.max) || TIERS[0];
}

function getNextTierColor(tier) {
  if (!tier.next) return '#71717A';
  const next = TIERS.find(t => t.label === tier.nextLabel);
  return next ? next.color : '#71717A';
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
function useIsDark() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));
  useEffect(() => {
    const obs = new MutationObserver(() =>
      setDark(document.documentElement.classList.contains('dark'))
    );
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => obs.disconnect();
  }, []);
  return dark;
}

function useCountUp(target, duration, delay) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (!target) return;
    const tid = setTimeout(() => {
      const start = performance.now();
      const tick = (now) => {
        const t = Math.min((now - start) / duration, 1);
        setValue(Math.round((1 - Math.pow(1 - t, 3)) * target));
        if (t < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }, delay);
    return () => clearTimeout(tid);
  }, [target, duration, delay]);
  return value;
}

// ─── CSS keyframes ────────────────────────────────────────────────────────────
const STYLES = `
@keyframes ring-glow-pulse { 0%,100%{opacity:.15} 50%{opacity:.25} }
@keyframes bar-shimmer { 0%{transform:translateX(-100%)} 100%{transform:translateX(400%)} }
@keyframes pulse-dot { 0%,100%{opacity:.4} 50%{opacity:1} }
@keyframes ring-tap { 0%{transform:scale(1)} 50%{transform:scale(1.05)} 100%{transform:scale(1)} }
@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
`;
let stylesInjected = false;
function injectStyles() {
  if (stylesInjected) return;
  const s = document.createElement('style');
  s.textContent = STYLES;
  document.head.appendChild(s);
  stylesInjected = true;
}

// ─── Row 1: Header ────────────────────────────────────────────────────────────
function HeaderBar({ tier, isDark, onTierPillClick }) {
  const TierIcon = tier.Icon;
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
      <h2 style={{ fontSize: 18, fontWeight: 600, color: isDark ? '#ffffff' : '#18181B', margin: 0 }}>
        Your Progress
      </h2>
      <motion.div
        initial={{ opacity: 0, scale: 0.8 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ type: 'spring', stiffness: 300, damping: 20, delay: 0.3 }}
        onClick={onTierPillClick}
        style={{
          paddingLeft: 10, paddingRight: 10, height: 28,
          borderRadius: 9999,
          fontSize: 11, fontWeight: 700, letterSpacing: '0.3px',
          color: tier.color,
          backgroundColor: tier.bg,
          border: `1px solid ${tier.border}`,
          display: 'flex', alignItems: 'center', gap: 5,
          cursor: 'pointer',
        }}
      >
        <TierIcon style={{ width: 11, height: 11 }} />
        {tier.label}
      </motion.div>
    </div>
  );
}

// ─── Row 2: Streak ring ───────────────────────────────────────────────────────
// What tapping the ring says, by where the reader is today. Each tap shows the next one.
export function cheerLines(streak, readToday) {
  if (streak <= 0) return [
    'Every journey starts with one chapter. Today is a great day to begin.',
    'One chapter today starts your streak.',
  ];
  if (!readToday) return [
    `Keep your ${streak}-day streak going: one chapter today!`,
    `${streak} ${streak === 1 ? 'day' : 'days'} strong. Open your Bible and keep it alive.`,
  ];
  return [
    `${streak} ${streak === 1 ? 'day' : 'days'} of showing up. Keep going!`,
    '"Your word is a lamp to my feet." Psalm 119:105',
    'Faithful in the little things. See you tomorrow!',
    '"Let us not grow weary of doing good." Galatians 6:9',
  ];
}

const BURST = Array.from({ length: 8 }, (_, i) => {
  const angle = (i / 8) * Math.PI * 2 - Math.PI / 2;
  return { x: Math.cos(angle) * 92, y: Math.sin(angle) * 92, rotate: (i % 2 ? 1 : -1) * 25 };
});
const CHEER_MS = 3000;

function StreakRing({ animatedStreak, streak, readToday, isDark, tier }) {
  const SIZE = 140;
  const SW = 7;
  const r = (SIZE - SW) / 2;
  const [tapped, setTapped] = useState(false);
  const [burst, setBurst] = useState(0); // bumps on each tap, to replay the flames
  const [cheer, setCheer] = useState(null);
  const tapCount = React.useRef(0);
  const hideTimer = React.useRef(null);
  const still = useReducedMotion();
  const { showDecor } = useHolidayDecor();
  const handleTap = useCallback(() => {
    setTapped(true); setTimeout(() => setTapped(false), 200);
    const lines = cheerLines(streak, readToday);
    setCheer(lines[tapCount.current % lines.length]);
    tapCount.current += 1;
    if (!still) setBurst((b) => b + 1);
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setCheer(null), CHEER_MS);
  }, [streak, readToday, still]);
  useEffect(() => () => clearTimeout(hideTimer.current), []);

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.4, ease: 'easeOut', delay: 0.1 }}
      style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginBottom: 16 }}
    >
      <div
        role="button"
        tabIndex={0}
        aria-label={`${streak} day streak. Tap for encouragement.`}
        onClick={handleTap}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleTap(); } }}
        style={{
          position: 'relative', width: SIZE, height: SIZE,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          cursor: 'pointer', userSelect: 'none',
          animation: tapped ? 'ring-tap 0.2s ease-out' : 'none',
        }}
      >
        {burst > 0 && (
          <div key={burst} aria-hidden="true" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 3 }}>
            {BURST.map((p, i) => (
              <motion.span
                key={i}
                initial={{ x: 0, y: 0, scale: 0.4, opacity: 0, rotate: 0 }}
                animate={{ x: p.x, y: p.y, scale: [0.4, 1.1, 0.8], opacity: [0, 1, 0], rotate: p.rotate }}
                transition={{ duration: 0.9, ease: 'easeOut', delay: i * 0.02 }}
                style={{ position: 'absolute', left: '50%', top: '50%', marginLeft: -10, marginTop: -12, fontSize: 20, lineHeight: 1 }}
              >
                🔥
              </motion.span>
            ))}
          </div>
        )}

        <AnimatePresence>
          {cheer && (
            <motion.div
              key={cheer}
              role="status"
              initial={still ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: still ? 0.15 : 0.25, ease: 'easeOut' }}
              style={{
                position: 'absolute', top: SIZE + 6, left: '50%', marginLeft: -140, width: 280, zIndex: 4,
                padding: '8px 12px', borderRadius: 14, textAlign: 'center',
                fontSize: 13, fontWeight: 600, lineHeight: 1.3,
                color: isDark ? '#ffffff' : '#18181B',
                background: isDark ? 'rgba(39,39,42,0.97)' : 'rgba(255,255,255,0.98)',
                border: `1px solid ${tier.color}55`,
                boxShadow: `0 6px 20px rgba(0,0,0,${isDark ? 0.45 : 0.12}), 0 0 12px ${tier.color}22`,
                pointerEvents: 'none',
              }}
            >
              {cheer}
            </motion.div>
          )}
        </AnimatePresence>

        {showDecor && (
          <SantaHat size={50} style={{ position: 'absolute', top: -16, right: -4, transform: 'rotate(22deg)', zIndex: 2 }} />
        )}

        {readToday && (
          <div style={{
            position: 'absolute',
            width: SIZE + 40, height: SIZE + 40,
            top: -20, left: -20,
            borderRadius: '50%',
            background: `radial-gradient(circle, ${tier.color}33 0%, transparent 65%)`,
            animation: 'ring-glow-pulse 3s ease-in-out infinite',
            pointerEvents: 'none',
          }} />
        )}

        <svg width={SIZE} height={SIZE} style={{
          position: 'absolute',
          filter: readToday ? `drop-shadow(0 0 14px ${tier.color}44)` : 'none',
          transition: 'filter 0.5s ease',
        }}>
          <defs>
            <linearGradient id="tierGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={tier.color} />
              <stop offset="100%" stopColor={tier.color + 'CC'} />
            </linearGradient>
          </defs>
          <circle cx={SIZE/2} cy={SIZE/2} r={r} fill="none"
            stroke={isDark ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.07)'}
            strokeWidth={SW} />
          <circle cx={SIZE/2} cy={SIZE/2} r={r} fill="none"
            stroke={readToday ? `url(#tierGrad)` : `${tier.color}4D`}
            strokeWidth={SW} strokeLinecap="round"
            style={{ transition: 'stroke 0.6s ease' }}
          />
        </svg>

        <div style={{ position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0, paddingLeft: 8, paddingRight: 8 }}>
          <span style={{
            fontSize: 50, fontWeight: 700, lineHeight: 1.15, fontVariantNumeric: 'tabular-nums',
            background: 'linear-gradient(135deg, #F97316, #EF4444, #FDE047)',
            WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', backgroundClip: 'text',
          }}>
            {animatedStreak}
          </span>

          <span style={{
            fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '1px',
            color: isDark ? '#A1A1AA' : '#71717A', marginTop: 3, lineHeight: 1,
          }}>
            Day Streak
          </span>

          {readToday ? (
            <motion.div
              initial={{ scale: 0, opacity: 0, y: 4 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              transition={{ type: 'spring', stiffness: 400, damping: 18, delay: 1.0 }}
              style={{ marginTop: 4 }}
            >
              <Check style={{ width: 14, height: 14, color: '#10B981', strokeWidth: 3 }} />
            </motion.div>
          ) : (
            <span style={{
              fontSize: 11, fontStyle: 'italic',
              color: isDark ? '#A1A1AA' : '#71717A',
              marginTop: 4, lineHeight: 1, textAlign: 'center',
            }}>
              open your Bible
            </span>
          )}
        </div>
      </div>
    </motion.div>
  );
}

// ─── Row 3: Tier progress bar ─────────────────────────────────────────────────
function TierProgressBar({ streak, tier, isDark }) {
  const TierIcon = tier.Icon;
  const [barWidth, setBarWidth] = useState(0);
  const progress = tier.next ? Math.min(((streak - tier.min) / (tier.next - tier.min)) * 100, 100) : 100;
  const daysLeft = tier.next ? Math.max(0, tier.next - streak) : 0;
  const nextColor = getNextTierColor(tier);
  const { showDecor } = useHolidayDecor();

  useEffect(() => {
    const t = setTimeout(() => setBarWidth(progress), 1000);
    return () => clearTimeout(t);
  }, [progress]);

  const subtleLabel = isDark ? '#A1A1AA' : '#71717A';
  const trackBg     = isDark ? 'rgba(255,255,255,0.13)' : 'rgba(0,0,0,0.09)';
  const trackBorder = isDark ? '1px solid rgba(255,255,255,0.06)' : '1px solid rgba(0,0,0,0.08)';

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ delay: 0.5, duration: 0.3 }}
      style={{ width: '100%', marginBottom: 16 }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
        <motion.div
          key={tier.label}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.4 }}
          style={{ display: 'flex', alignItems: 'center', gap: 4 }}
        >
          <TierIcon style={{ width: 12, height: 12, color: tier.color }} />
          <span style={{ fontSize: 11, fontWeight: 600, color: tier.color }}>{tier.label}</span>
        </motion.div>
        {tier.next && (() => {
          const NextTier = TIERS.find(t => t.label === tier.nextLabel);
          const NextIcon = NextTier?.Icon;
          return (
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              {NextIcon && <NextIcon style={{ width: 12, height: 12, color: nextColor }} />}
              <span style={{ fontSize: 11, fontWeight: 600, color: nextColor }}>{tier.nextLabel}</span>
            </div>
          );
        })()}
      </div>

      <div style={{ position: 'relative', width: '100%', height: 6, borderRadius: 9999, background: trackBg, border: trackBorder, overflow: 'visible' }}>
        <motion.div
          style={{
            position: 'absolute', top: 0, left: 0, bottom: 0,
            borderRadius: 9999, overflow: 'hidden',
            backgroundColor: tier.color,
            boxShadow: `0 0 6px ${tier.color}50`,
            ...(showDecor ? CANDY_STRIPE : {}),
          }}
          animate={{ width: `${barWidth}%` }}
          transition={{ duration: 0.6, ease: 'easeOut' }}
        >
          <div style={{
            position: 'absolute', inset: 0, width: '40%',
            background: `linear-gradient(90deg, transparent 30%, rgba(255,255,255,0.15) 50%, transparent 70%)`,
            animation: 'bar-shimmer 1.5s ease-out 0.5s 1',
            pointerEvents: 'none',
          }} />
        </motion.div>

        {barWidth > 2 && (
          <motion.div
            style={{
              position: 'absolute', top: '50%', transform: 'translateY(-50%)',
              width: 6, height: 6, borderRadius: '50%',
              background: 'rgba(255,255,255,0.85)',
              boxShadow: `0 0 4px ${tier.color}`,
            }}
            animate={{ left: `calc(${barWidth}% - 3px)` }}
            transition={{ duration: 0.6, ease: 'easeOut' }}
          />
        )}
      </div>

      {tier.next && (
        <p style={{ fontSize: 11, color: subtleLabel, textAlign: 'center', marginTop: 6, fontWeight: 400 }}>
          {daysLeft} day{daysLeft !== 1 ? 's' : ''} to {tier.nextLabel}
        </p>
      )}
    </motion.div>
  );
}

// ─── Row 4: Stats ribbon ──────────────────────────────────────────────────────
function StatsRibbon({ thisWeek, bestWeek, bestMonth, isDark, energyMode }) {
  const [isNewBest, setIsNewBest] = useState(false);
  const twAnim = useCountUp(thisWeek,  600, 1000);
  const bwAnim = useCountUp(isNewBest ? thisWeek : bestWeek, 600, 1100);
  const bmAnim = useCountUp(bestMonth, 600, 1200);

  useEffect(() => {
    if (thisWeek >= bestWeek && bestWeek > 0 && !isNewBest) {
      setIsNewBest(true);
      const t = setTimeout(() => setIsNewBest(false), 4000);
      return () => clearTimeout(t);
    }
  }, [thisWeek, bestWeek, isNewBest]);

  const labelColor   = energyMode ? 'rgba(255,255,255,0.55)' : (isDark ? '#A1A1AA' : '#71717A');
  const dividerColor = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
  const numberColor  = energyMode ? '#ffffff' : (isDark ? '#ffffff' : '#18181B');

  const Divider = () => (
    <div style={{ width: 1, height: 32, background: dividerColor, flexShrink: 0 }} />
  );

  const twNumberStyle = isNewBest
    ? {
        fontSize: 28, fontWeight: 700, lineHeight: 1.15, fontVariantNumeric: 'tabular-nums',
        background: 'linear-gradient(135deg, #F97316, #EF4444, #FDE047)',
        WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', backgroundClip: 'text',
      }
    : {
        fontSize: 28, fontWeight: 700, lineHeight: 1.15, fontVariantNumeric: 'tabular-nums',
        color: '#10B981',
      };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ delay: 1.0, duration: 0.3 }}
      style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 0, marginBottom: 12 }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3, flex: 1, paddingLeft: 8, paddingRight: 8 }}>
        <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
          <span style={twNumberStyle}>{twAnim}</span>
          <div style={{
            position: 'absolute', top: -1, right: -9,
            width: 5, height: 5, borderRadius: '50%', background: '#10B981',
            animation: 'pulse-dot 2s ease-in-out infinite',
          }} />
        </div>
        {isNewBest
          ? <span style={{ fontSize: 11, fontWeight: 700, color: '#CA8A04', textTransform: 'uppercase', letterSpacing: '0.5px' }}>new best!</span>
          : <span style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.6px', color: labelColor }}>This Week</span>
        }
      </div>

      <Divider />

      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3, flex: 1, paddingLeft: 8, paddingRight: 8 }}>
        <span style={{ fontSize: 28, fontWeight: 700, lineHeight: 1.15, fontVariantNumeric: 'tabular-nums', color: numberColor }}>
          {bwAnim}
        </span>
        <span style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.6px', color: labelColor }}>
          Best Week
        </span>
      </div>

      <Divider />

      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3, flex: 1, paddingLeft: 8, paddingRight: 8 }}>
        <span style={{ fontSize: 28, fontWeight: 700, lineHeight: 1.15, fontVariantNumeric: 'tabular-nums', color: numberColor }}>
          {bmAnim}
        </span>
        <span style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.6px', color: labelColor }}>
          Best Month
        </span>
      </div>
    </motion.div>
  );
}

// ─── Section divider ──────────────────────────────────────────────────────────
function SectionDivider({ isDark }) {
  return (
    <div style={{
      width: '100%', height: 1, marginBottom: 16,
      background: isDark
        ? 'linear-gradient(90deg, transparent, rgba(255,255,255,0.06), transparent)'
        : 'linear-gradient(90deg, transparent, rgba(0,0,0,0.04), transparent)',
    }} />
  );
}

// ─── Bottom cards ─────────────────────────────────────────────────────────────
function BottomCards({ yearChapters, mostReadBook, isDark, tier }) {
  const animYear = useCountUp(yearChapters, 1000, 1400);
  const year = new Date().getFullYear();

  const cardBase = {
    flex: 1, borderRadius: 16, padding: '10px 12px 10px',
    position: 'relative', overflow: 'hidden', minHeight: 80,
    display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
    background: isDark
      ? `linear-gradient(135deg, rgba(255,255,255,0.04) 0%, ${tier.color}12 100%)`
      : `linear-gradient(135deg, rgba(255,255,255,0.9) 0%, ${tier.color}18 100%)`,
    border: `1px solid ${tier.color}30`,
    boxShadow: isDark
      ? `0 0 18px ${tier.color}18, inset 0 1px 0 rgba(255,255,255,0.05)`
      : `0 2px 12px ${tier.color}20, inset 0 1px 0 rgba(255,255,255,0.8)`,
  };

  const labelStyle = {
    fontSize: 11, fontWeight: 700, letterSpacing: '0.6px', textTransform: 'uppercase',
    color: isDark ? 'rgba(255,255,255,0.55)' : 'rgba(0,0,0,0.55)', marginBottom: 1,
  };

  const subtextStyle = {
    fontSize: 11, color: isDark ? 'rgba(255,255,255,0.5)' : 'rgba(0,0,0,0.5)',
    marginTop: 2, fontWeight: 500, letterSpacing: '0.3px',
  };

  const iconStyle = { position: 'absolute', top: 12, right: 12, width: 14, height: 14, color: tier.color, opacity: 0.6 };

  return (
    <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
      <motion.div
        initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 1.4, duration: 0.35 }} whileTap={{ scale: 0.97 }}
        style={{ ...cardBase, cursor: 'default' }}
      >
        <Calendar style={iconStyle} />
        <div>
          <div style={labelStyle}>{year}</div>
          <div style={{ fontSize: 30, fontWeight: 700, lineHeight: 1, fontVariantNumeric: 'tabular-nums', color: tier.color, marginTop: 1 }}>
            {animYear}
          </div>
          <div style={{ ...subtextStyle, marginTop: 1 }}>chapters read</div>
        </div>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 1.5, duration: 0.35 }} whileTap={{ scale: 0.97 }}
        style={{ ...cardBase, cursor: 'default' }}
      >
        <BookOpen style={iconStyle} />
        <div>
          <div style={labelStyle}>Most Read</div>
          <div style={{ fontSize: 18, fontWeight: 700, lineHeight: 1.15, color: isDark ? '#ffffff' : '#18181B', marginTop: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {mostReadBook || '—'}
          </div>
          <div style={{ display: 'flex', gap: 2, marginTop: 4 }}>
            {[...Array(5)].map((_, i) => (
              <Star key={i} style={{ width: 10, height: 10, color: tier.color, fill: tier.color }} />
            ))}
          </div>
        </div>
      </motion.div>
    </div>
  );
}

// ─── Main export ──────────────────────────────────────────────────────────────
export default function ProgressHero({ currentStreak, records, todayLogs = [], thisWeekChapters = 0, yearChapters = 0, restedToday = false }) {
  injectStyles();
  const isDark = useIsDark();
  const { energyMode } = useTheme();
  const tier = getTier(currentStreak);
  // A checked rest day keeps the streak going, so the ring shows today as done.
  const readToday = todayLogs.length > 0 || restedToday;
  const animStreak = useCountUp(currentStreak, 800, 200);
  const [tiersModalOpen, setTiersModalOpen] = useState(false);

  return (
    <>
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        style={{ marginBottom: 0 }}
      >
        <HeaderBar tier={tier} isDark={isDark} onTierPillClick={() => setTiersModalOpen(true)} />
        <StreakRing animatedStreak={animStreak} streak={currentStreak} readToday={readToday} isDark={isDark} tier={tier} />
        <TierProgressBar streak={currentStreak} tier={tier} isDark={isDark} />
        <StatsRibbon thisWeek={thisWeekChapters} bestWeek={records.bestRolling7} bestMonth={records.bestMonth} isDark={isDark} energyMode={energyMode} />
        <BottomCards yearChapters={yearChapters} mostReadBook={records.mostReadBook?.name} isDark={isDark} tier={tier} />
        <SectionDivider isDark={isDark} />
      </motion.div>
      <BadgeTiersModal open={tiersModalOpen} onClose={() => setTiersModalOpen(false)} currentTierLabel={tier.label} />
    </>
  );
}
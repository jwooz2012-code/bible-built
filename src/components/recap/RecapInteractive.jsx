import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import confetti from 'canvas-confetti';
import { triggerHaptic } from '@/components/utils/haptics';
import { prefersReducedMotion } from '@/components/holiday/holidaySeason';
import { NEW_YEAR_VERSES } from '@/components/recap/newYearVerses';

// The recap's hands-on moments: flip to reveal your reading personality, draw a
// verse for the new year, and the share picture (shown on the last card as-is).

function Eyebrow({ children }) {
  return <p className="text-[13px] font-semibold uppercase tracking-[0.2em] text-white/70 mb-4">{children}</p>;
}

function sparkleBurst(colors) {
  if (prefersReducedMotion()) return;
  confetti({
    particleCount: 60, spread: 70, startVelocity: 30, scalar: 0.9, ticks: 120,
    origin: { y: 0.5 }, zIndex: 80, colors, disableForReducedMotion: true,
  });
}

// ── 3. Reading personality: a face-down card that flips over ─────────────────
export function PersonaReveal({ persona, timeOfDay, revealed, onReveal }) {
  const reveal = () => {
    triggerHaptic('medium');
    onReveal();
    setTimeout(() => sparkleBurst(['#FDE68A', '#FFFFFF', '#F0ABFC', '#A5F3FC']), 180);
  };

  if (!revealed) {
    return (
      <>
        <Eyebrow>Your reading personality</Eyebrow>
        <p className="text-[34px] leading-[1.1] font-black tracking-tight">Which Bible character did you read like this year?</p>
        <motion.button
          type="button"
          onClick={reveal}
          aria-label="Reveal your reading personality"
          className="mt-8 w-full h-56 flex flex-col items-center justify-center gap-3"
          style={{
            borderRadius: 24,
            background: 'linear-gradient(145deg, rgba(253,230,138,0.28), rgba(240,171,252,0.22))',
            border: '1.5px dashed rgba(255,255,255,0.45)',
          }}
          animate={prefersReducedMotion() ? undefined : { rotate: [-1.2, 1.2, -1.2] }}
          transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
          whileTap={{ scale: 0.96 }}
        >
          <span className="text-[56px] leading-none" aria-hidden="true">✨</span>
          <span className="text-lg font-bold">Tap to reveal</span>
        </motion.button>
      </>
    );
  }

  return (
    <motion.div
      initial={prefersReducedMotion() ? false : { rotateY: 90, opacity: 0 }}
      animate={{ rotateY: 0, opacity: 1 }}
      transition={{ type: 'spring', damping: 15, stiffness: 130 }}
      style={{ transformPerspective: 900 }}
    >
      <Eyebrow>You read like</Eyebrow>
      <div className="flex items-center gap-4">
        <span
          className="w-[76px] h-[76px] shrink-0 flex items-center justify-center text-[44px]"
          style={{ borderRadius: 999, background: 'rgba(255,255,255,0.92)', boxShadow: '0 0 0 4px rgba(255,255,255,0.2), 0 8px 20px rgba(30,10,60,0.35)' }}
          aria-hidden="true"
        >
          {persona.emoji}
        </span>
        <div className="min-w-0">
          <p className="text-[38px] leading-[1.02] font-black tracking-tight">{persona.name}</p>
          <p className="text-base font-semibold text-white/80 mt-1.5">{persona.title}</p>
        </div>
      </div>
      <p className="text-lg text-white/90 mt-6 leading-snug">
        {persona.line}
        {timeOfDay ? ` Plus, you're ${timeOfDay.nickname} ${timeOfDay.emoji}` : ''}
      </p>
      <p className="text-base text-white/70 mt-3">{persona.fun}</p>
      <div className="p-4 mt-6" style={{ background: 'rgba(255,255,255,0.1)', border: '1px solid rgba(255,255,255,0.15)', borderRadius: 16 }}>
        <p className="text-base font-serif leading-relaxed">“{persona.verse}”</p>
        <p className="text-sm text-white/70 mt-2">{persona.ref}</p>
      </div>
    </motion.div>
  );
}

// ── 4. A verse to carry into the new year ────────────────────────────────────
const ROLL_DELAYS = [55, 55, 60, 60, 70, 80, 95, 115, 140, 175, 220, 280];

export function VerseDraw({ verse, nextYear, drawn, onDrawn }) {
  const [rolling, setRolling] = useState(null); // a passing reference while shuffling
  const timers = useRef([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const draw = () => {
    if (rolling) return;
    triggerHaptic('light');
    if (prefersReducedMotion()) { onDrawn(); return; }
    let at = 0;
    ROLL_DELAYS.forEach((delay, i) => {
      at += delay;
      timers.current.push(setTimeout(() => {
        setRolling(NEW_YEAR_VERSES[(i * 7 + 3) % NEW_YEAR_VERSES.length].ref);
      }, at));
    });
    timers.current.push(setTimeout(() => {
      setRolling(null);
      triggerHaptic('medium');
      onDrawn();
      sparkleBurst(['#FDE68A', '#FFFFFF', '#5EEAD4']);
    }, at + 320));
  };

  if (!drawn) {
    return (
      <>
        <Eyebrow>A verse for {nextYear}</Eyebrow>
        <p className="text-[34px] leading-[1.1] font-black tracking-tight">Draw a verse to carry into the new year.</p>
        <div
          className="mt-8 h-24 flex items-center justify-center text-2xl font-bold"
          style={{ borderRadius: 20, background: 'rgba(255,255,255,0.1)', border: '1px solid rgba(255,255,255,0.15)' }}
          aria-live="polite"
        >
          {rolling || <span className="text-white/50">📖 · · ·</span>}
        </div>
        <button
          type="button"
          onClick={draw}
          disabled={!!rolling}
          className="mt-6 w-full h-12 bg-white text-zinc-900 font-semibold disabled:opacity-70"
          style={{ borderRadius: 999 }}
        >
          {rolling ? 'Drawing…' : '🎁 Draw my verse'}
        </button>
      </>
    );
  }

  return (
    <motion.div initial={prefersReducedMotion() ? false : { opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.4 }}>
      <Eyebrow>Your verse for {nextYear}</Eyebrow>
      <p className="text-[40px] leading-[1.05] font-black tracking-tight">{verse.ref}</p>
      <div className="p-5 mt-6" style={{ background: 'rgba(255,255,255,0.1)', border: '1px solid rgba(255,255,255,0.15)', borderRadius: 16 }}>
        <p className="text-xl font-serif leading-relaxed">“{verse.text}”</p>
      </div>
      <p className="text-lg text-white/80 mt-6">Carry it with you into {nextYear}. 🙏</p>
    </motion.div>
  );
}

// ── The share picture ────────────────────────────────────────────────────────
// Drawn at 360×640 (saved at 3×: 1080×1920). Plain inline styles, so the picture
// tool reproduces it exactly. The last card shows this same picture, scaled to fit.

// Three looks for the share picture; people pick one on the last card.
export const SHARE_THEMES = {
  evergreen: {
    key: 'evergreen', label: 'Evergreen', swatch: 'linear-gradient(135deg, #14532D, #CA8A04)',
    pageBg: 'radial-gradient(circle at 50% 30%, #14532D 0%, #04120A 75%)',
    bg: 'linear-gradient(160deg, #052E16 0%, #14532D 45%, #166534 75%, #A16207 115%)',
    text: '#FFFFFF', soft: 'rgba(255,255,255,0.16)', line: 'rgba(255,255,255,0.28)',
    glowA: 'rgba(253,224,71,0.30)', glowB: 'rgba(134,239,172,0.28)', sparkle: '#FDE68A',
    tiles: ['rgba(34,197,94,0.26)', 'rgba(250,204,21,0.24)', 'rgba(255,255,255,0.14)', 'rgba(251,146,60,0.24)'],
    pillBg: '#FDE68A', pillText: '#14532D', verseBg: 'rgba(0,0,0,0.24)', circleShadow: 'rgba(0,30,10,0.4)',
  },
  midnight: {
    key: 'midnight', label: 'Midnight', swatch: 'linear-gradient(135deg, #0B1437, #2563EB)',
    pageBg: 'radial-gradient(circle at 50% 30%, #1E3A8A 0%, #050A1F 75%)',
    bg: 'linear-gradient(160deg, #050A1F 0%, #0B1437 40%, #1E3A8A 80%, #0369A1 115%)',
    text: '#FFFFFF', soft: 'rgba(255,255,255,0.14)', line: 'rgba(255,255,255,0.25)',
    glowA: 'rgba(250,204,21,0.26)', glowB: 'rgba(56,189,248,0.30)', sparkle: '#FDE68A',
    tiles: ['rgba(56,189,248,0.22)', 'rgba(99,102,241,0.28)', 'rgba(45,212,191,0.20)', 'rgba(147,197,253,0.18)'],
    pillBg: '#FACC15', pillText: '#0B1437', verseBg: 'rgba(0,0,0,0.28)', circleShadow: 'rgba(0,5,30,0.45)',
  },
  parchment: {
    key: 'parchment', label: 'Parchment', swatch: 'linear-gradient(135deg, #FFF7ED, #D6A75C)',
    pageBg: 'radial-gradient(circle at 50% 30%, #57381A 0%, #1C1208 75%)',
    bg: 'linear-gradient(160deg, #FFFBF2 0%, #FDF1DC 50%, #F3DDB3 100%)',
    text: '#3B2A14', soft: 'rgba(120,80,30,0.10)', line: 'rgba(120,80,30,0.22)',
    glowA: 'rgba(255,255,255,0.75)', glowB: 'rgba(214,167,92,0.30)', sparkle: '#B7791F',
    tiles: ['rgba(255,255,255,0.65)', 'rgba(255,255,255,0.65)', 'rgba(255,255,255,0.65)', 'rgba(255,255,255,0.65)'],
    pillBg: '#3B2A14', pillText: '#FDF1DC', verseBg: 'rgba(120,80,30,0.08)', circleShadow: 'rgba(90,60,20,0.25)',
  },
};
export const DEFAULT_SHARE_THEME = 'evergreen';

// A glow that fades into its own color (fading to plain "transparent" turns grey in the saved picture).
const fadeOf = (rgba) => rgba.replace(/,\s*[\d.]+\)$/, ',0)');

function Sparkle({ style, size = 14, color }) {
  return <span style={{ position: 'absolute', fontSize: size, color, lineHeight: 1, ...style }}>✦</span>;
}

// Spaced-out capitals leave a trailing gap after the last letter; the same gap on the
// left keeps them truly centered.
const tracked = (em) => ({ letterSpacing: `${em}em`, paddingLeft: `${em}em` });

// Every pill, circle and tile centers its contents with flexbox at a normal line
// height, so text sits in the middle on any phone's font and in the saved picture.
export function ShareCardBody({ recap, stats, verse, nextYear, theme = SHARE_THEMES[DEFAULT_SHARE_THEME] }) {
  const t = theme;
  const persona = recap.personality;
  const name = persona ? persona.name : `${recap.reads.toLocaleString()} ${recap.reads === 1 ? 'chapter' : 'chapters'}`;
  const nameSize = name.length > 12 ? 30 : name.length > 8 ? 36 : 42;
  const center = { display: 'flex', alignItems: 'center', justifyContent: 'center' };
  return (
    <div
      style={{
        width: 360, height: 640, position: 'relative', overflow: 'hidden', background: t.bg, color: t.text,
        padding: '24px 24px 18px', display: 'flex', flexDirection: 'column', alignItems: 'stretch', justifyContent: 'space-between',
        fontFamily: 'inherit', lineHeight: 'normal', boxSizing: 'border-box', textAlign: 'center',
      }}
    >
      {/* Soft glows and sparkles */}
      <div style={{ position: 'absolute', top: -90, right: -70, width: 260, height: 260, borderRadius: 999, background: `radial-gradient(circle, ${t.glowA} 0%, ${fadeOf(t.glowA)} 70%)` }} />
      <div style={{ position: 'absolute', bottom: -110, left: -80, width: 280, height: 280, borderRadius: 999, background: `radial-gradient(circle, ${t.glowB} 0%, ${fadeOf(t.glowB)} 70%)` }} />
      <Sparkle color={t.sparkle} style={{ top: 72, left: 30, opacity: 0.7 }} size={12} />
      <Sparkle color={t.sparkle} style={{ top: 112, right: 36, opacity: 0.85 }} size={18} />
      <Sparkle color={t.sparkle} style={{ top: 228, left: 34, opacity: 0.55 }} size={9} />
      <Sparkle color={t.sparkle} style={{ top: 214, right: 52, opacity: 0.45 }} size={10} />

      {/* Header pill */}
      <div style={{ position: 'relative', ...center }}>
        <span data-part="header-pill" style={{ ...center, height: 26, padding: '0 14px', borderRadius: 999, background: t.soft, border: `1px solid ${t.line}`, boxSizing: 'border-box' }}>
          <span style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', ...tracked(0.22) }}>My {recap.year} in the Word</span>
        </span>
      </div>

      {/* Hero: who you read like. The sections share the leftover space evenly. */}
      <div style={{ position: 'relative', ...center, flexDirection: 'column' }}>
        <div
          data-part="emoji-circle"
          style={{ ...center, width: 76, height: 76, borderRadius: 999, background: 'rgba(255,255,255,0.95)', boxShadow: `0 0 0 5px ${t.soft}, 0 8px 22px ${t.circleShadow}`, fontSize: 40 }}
        >
          <span style={{ display: 'block', lineHeight: 1 }}>{persona ? persona.emoji : '📖'}</span>
        </div>
        <p style={{ fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase', opacity: 0.85, marginTop: 16, ...tracked(0.22) }}>
          {persona ? 'I read like' : 'This year I read'}
        </p>
        <p data-part="name" style={{ fontSize: nameSize, fontWeight: 900, letterSpacing: '-0.02em', marginTop: 2 }}>{name}</p>
        {persona && (
          <span data-part="title-pill" style={{ ...center, height: 24, padding: '0 12px', marginTop: 8, borderRadius: 999, background: t.pillBg, color: t.pillText, fontSize: 12, fontWeight: 800, boxSizing: 'border-box' }}>
            {persona.title}
          </span>
        )}
        {persona?.fun && (
          <p style={{ fontSize: 12.5, fontWeight: 600, opacity: 0.92, marginTop: 10, padding: '0 10px', lineHeight: 1.35 }}>{persona.fun}</p>
        )}
      </div>

      {/* Stats: each tile centered, emoji beside the number */}
      <div style={{ position: 'relative' }}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        {stats.map(([emoji, value, label], i) => (
          <div
            key={label}
            data-part="tile"
            style={{ ...center, flexDirection: 'column', height: 62, borderRadius: 16, background: t.tiles[i % t.tiles.length], border: `1px solid ${t.line}`, boxSizing: 'border-box' }}
          >
            <span style={{ ...center, gap: 6 }}>
              <span style={{ fontSize: 15, lineHeight: 1 }}>{emoji}</span>
              <span style={{ fontSize: 22, fontWeight: 900, lineHeight: 1 }}>{value}</span>
            </span>
            <span style={{ fontSize: 11, fontWeight: 600, opacity: 0.85, marginTop: 5, lineHeight: 1 }}>{label}</span>
          </div>
        ))}
      </div>
      {recap.topBook && (
        <p style={{ fontSize: 12.5, marginTop: 12, opacity: 0.95 }}>
          🏆 Top book: <span style={{ fontWeight: 800 }}>{recap.topBook.name}</span>
          {recap.booksFinished.length > 0 ? ` · ${recap.booksFinished.length} ${recap.booksFinished.length === 1 ? 'book' : 'books'} finished` : ''}
        </p>
      )}
      </div>

      {/* Verse for the new year */}
      <div data-part="verse" style={{ position: 'relative', background: t.verseBg, border: `1px solid ${t.line}`, borderRadius: 16, padding: '12px 16px 13px' }}>
        <p style={{ fontSize: 9.5, fontWeight: 800, textTransform: 'uppercase', opacity: 0.8, ...tracked(0.2) }}>My verse for {nextYear}</p>
        <p style={{ fontSize: 13, lineHeight: 1.45, fontFamily: 'Georgia, serif', marginTop: 6 }}>“{verse.text}”</p>
        <p style={{ fontSize: 11, fontWeight: 600, opacity: 0.8, marginTop: 5 }}>{verse.ref}</p>
      </div>

      <p style={{ position: 'relative', fontSize: 10, fontWeight: 800, textTransform: 'uppercase', opacity: 0.75, ...tracked(0.3) }}>
        ✦ Bible Built ✦
      </p>
    </div>
  );
}

// Round swatches to pick the share picture's look.
export function ThemePicker({ value, onChange }) {
  return (
    <div className="flex items-center justify-center gap-4 mb-4" role="radiogroup" aria-label="Card style">
      {Object.values(SHARE_THEMES).map((t) => {
        const active = t.key === value;
        return (
          <button
            key={t.key}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={t.label}
            onClick={() => { if (!active) { triggerHaptic('light'); onChange(t.key); } }}
            className="flex flex-col items-center gap-1.5"
          >
            <span
              className="w-9 h-9 rounded-full block transition-transform"
              style={{
                background: t.swatch,
                boxShadow: active ? '0 0 0 2px rgba(0,0,0,0.4), 0 0 0 4px #FFFFFF' : '0 0 0 1px rgba(255,255,255,0.35)',
                transform: active ? 'scale(1.08)' : 'scale(1)',
              }}
            />
            <span className={`text-[11px] font-semibold ${active ? 'text-white' : 'text-white/60'}`}>{t.label}</span>
          </button>
        );
      })}
    </div>
  );
}

// The share picture on the last card, scaled to fit the space between the top bar and the buttons.
export function SharePreview({ children }) {
  const ref = useRef(null);
  const [scale, setScale] = useState(0.8);
  useLayoutEffect(() => {
    const fit = () => {
      const area = ref.current?.closest('[data-card-area]');
      if (!area) return;
      const cs = getComputedStyle(area);
      const w = area.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const h = area.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      setScale(Math.max(0.5, Math.min(w / 360, h / 640, 1.15)));
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);
  return (
    <div ref={ref} style={{ width: 360 * scale, height: 640 * scale, margin: '0 auto', position: 'relative' }}>
      <motion.div
        initial={prefersReducedMotion() ? false : { scale: 0.9, rotate: -2, opacity: 0 }}
        animate={{ scale: 1, rotate: 0, opacity: 1 }}
        transition={{ type: 'spring', damping: 14, stiffness: 120, delay: 0.1 }}
        style={{ width: 360 * scale, height: 640 * scale }}
      >
        <div style={{ width: 360, height: 640, transform: `scale(${scale})`, transformOrigin: 'top left', borderRadius: 24, overflow: 'hidden', boxShadow: '0 20px 50px rgba(0,0,0,0.45)' }}>
          {children}
        </div>
      </motion.div>
    </div>
  );
}

import { useState, useEffect, useRef, useCallback } from 'react';

// Hands-free scrolling for the Bible reader.
// - Speeds are tuned to the text size, so a bigger font scrolls a little faster
//   and the reading pace stays about the same.
// - A finger on the text (or a mouse wheel) holds it; it picks back up shortly
//   after they let go, from wherever they left the page.
// - `blocked` pauses it while something else needs the screen (verse actions, notes).
// - It stops by itself at the end of the chapter.
// - While it runs it asks the phone to keep the screen on, where that's allowed.

export const AUTO_SCROLL_SPEEDS = [12, 17, 23, 31, 42]; // px/sec at the default 22px text
const SPEED_KEY = 'bb_autoscroll_speed';
const DEFAULT_SPEED_IDX = 1;
const RESUME_AFTER_MS = 1500;
const BASE_FONT_PX = 22;

const TIP_KEY = 'bb_autoscroll_tip_seen';
const TIP_MS = 4000;

function loadSpeedIdx() {
  try {
    const saved = localStorage.getItem(SPEED_KEY);
    const n = saved === null ? NaN : Number(saved);
    return Number.isInteger(n) && n >= 0 && n < AUTO_SCROLL_SPEEDS.length ? n : DEFAULT_SPEED_IDX;
  } catch {
    return DEFAULT_SPEED_IDX;
  }
}

const isAtEnd = (el) => el.scrollTop + el.clientHeight >= el.scrollHeight - 2;

// contentKey: changes whenever the page content changes (chapter, text size), so
// the hook can re-check whether there's anything to scroll.
export function useAutoScroll(containerRef, { fontPx = BASE_FONT_PX, blocked = false, contentKey = '' } = {}) {
  const [active, setActive] = useState(false);   // auto-scroll is switched on
  const [paused, setPaused] = useState(false);   // they tapped pause
  const [speedIdx, setSpeedIdx] = useState(loadSpeedIdx);
  const [holding, setHolding] = useState(false); // finger on the page, or just let go
  const [canScroll, setCanScroll] = useState(false); // false when the chapter fits on screen
  const [endedCount, setEndedCount] = useState(0); // bumps each time it reaches the chapter's end
  const [showTip, setShowTip] = useState(false);   // first-use "touch to pause" tip

  const running = active && !paused && !blocked && !holding;

  const resumeTimer = useRef(null);
  const speedRef = useRef(0);
  speedRef.current = AUTO_SCROLL_SPEEDS[speedIdx] * (fontPx / BASE_FONT_PX);

  // The scroll loop.
  useEffect(() => {
    const el = containerRef.current;
    if (!running || !el) return undefined;
    let raf = 0;
    let last = 0;
    let carry = 0;
    const tick = (now) => {
      if (last) {
        const dt = Math.min(now - last, 100) / 1000; // ignore long gaps (tab hidden, etc.)
        carry += speedRef.current * dt;
        const whole = Math.floor(carry);
        if (whole >= 1) {
          el.scrollTop += whole;
          carry -= whole;
        }
        if (isAtEnd(el)) {
          setActive(false); // reached the end of the chapter
          setEndedCount((n) => n + 1);
          return;
        }
      }
      last = now;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [running, containerRef]);

  // Touch or wheel holds it; it resumes a moment after they stop.
  useEffect(() => {
    const el = containerRef.current;
    if (!active || !el) return undefined;
    const hold = () => {
      clearTimeout(resumeTimer.current);
      setHolding(true);
    };
    const release = () => {
      clearTimeout(resumeTimer.current);
      resumeTimer.current = setTimeout(() => setHolding(false), RESUME_AFTER_MS);
    };
    const wheel = () => { hold(); release(); };
    el.addEventListener('touchstart', hold, { passive: true });
    el.addEventListener('touchend', release, { passive: true });
    el.addEventListener('touchcancel', release, { passive: true });
    el.addEventListener('wheel', wheel, { passive: true });
    return () => {
      el.removeEventListener('touchstart', hold);
      el.removeEventListener('touchend', release);
      el.removeEventListener('touchcancel', release);
      el.removeEventListener('wheel', wheel);
      clearTimeout(resumeTimer.current);
      setHolding(false);
    };
  }, [active, containerRef]);

  // Keep the screen on while it scrolls (quietly skipped where not supported).
  useEffect(() => {
    if (!running || typeof navigator === 'undefined' || !navigator.wakeLock?.request) return undefined;
    let lock = null;
    let gone = false;
    const acquire = () => {
      navigator.wakeLock.request('screen')
        .then((l) => { if (gone) l.release().catch(() => {}); else lock = l; })
        .catch(() => {});
    };
    const onVisible = () => { if (document.visibilityState === 'visible') acquire(); };
    acquire();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      gone = true;
      document.removeEventListener('visibilitychange', onVisible);
      if (lock) lock.release().catch(() => {});
    };
  }, [running]);

  // Is there anything to scroll? Re-checked when the content or the screen size changes.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return undefined;
    const measure = () => setCanScroll(el.scrollHeight - el.clientHeight > 4);
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    return () => ro.disconnect();
  }, [containerRef, contentKey]);

  // The first-use tip shows once per device, for a few seconds.
  useEffect(() => {
    if (!showTip) return undefined;
    const t = setTimeout(() => setShowTip(false), TIP_MS);
    return () => clearTimeout(t);
  }, [showTip]);

  const start = useCallback(() => {
    const el = containerRef.current;
    // Already at the bottom? Start again from the top.
    if (el && isAtEnd(el)) el.scrollTop = 0;
    setPaused(false);
    setActive(true);
    try {
      if (!localStorage.getItem(TIP_KEY)) {
        localStorage.setItem(TIP_KEY, '1');
        setShowTip(true);
      }
    } catch { /* private mode: skip the tip */ }
  }, [containerRef]);

  const stop = useCallback(() => {
    setActive(false);
    setPaused(false);
    setShowTip(false);
  }, []);

  const pause = useCallback(() => setPaused(true), []);
  const togglePause = useCallback(() => setPaused((p) => !p), []);

  const changeSpeed = useCallback((step) => {
    setSpeedIdx((i) => {
      const next = Math.min(Math.max(i + step, 0), AUTO_SCROLL_SPEEDS.length - 1);
      try { localStorage.setItem(SPEED_KEY, String(next)); } catch { /* private mode */ }
      return next;
    });
  }, []);

  return { active, paused, running, speedIdx, canScroll, endedCount, showTip, start, stop, pause, togglePause, changeSpeed };
}

import { useState, useEffect, useRef, useCallback } from 'react';

// Hands-free scrolling for the Bible reader.
// - Speeds are tuned to the text size, so a bigger font scrolls a little faster
//   and the reading pace stays about the same.
// - The controls show briefly, then fade so only the text is on screen.
// - A quick tap on the page pauses it and brings the controls back (that tap
//   doesn't select a verse). Once paused, taps work as usual.
// - Dragging the page (or a mouse wheel) just holds it; it picks back up shortly
//   after they let go, from wherever they left the page.
// - A follow-along marker tracks the verse crossing the reading line, about a
//   third of the way down. It only reads positions on scroll; nothing is saved.
// - `blocked` pauses it while something else needs the screen (verse actions, notes).
// - It also estimates the time left in the chapter at the current speed.
// - It stops by itself at the end of the chapter.
// - A quick flick up starts it without losing your place: the flick's glide is stopped,
//   the page settles back to where it was when the finger touched down, and auto-scroll
//   eases in from there. Slow drags, scrolling back up and taps don't start it. The first
//   time, a note explains it and offers to turn it off (per device).
// - Every start and resume eases up to speed over a moment instead of lurching.
// - While it runs it asks the phone to keep the screen on, where that's allowed.

export const AUTO_SCROLL_SPEEDS = [12, 17, 23, 31, 42]; // px/sec at the default 22px text
const SPEED_KEY = 'bb_autoscroll_speed';
const DEFAULT_SPEED_IDX = 1;
const RESUME_AFTER_MS = 1500;
const BASE_FONT_PX = 22;

const TIP_KEY = 'bb_autoscroll_tip_seen';
const TIP_MS = 4000;
const CONTROLS_MS = 2500;
const READING_LINE = 0.33; // fraction of the screen height
const FLICK_KEY = 'bb_autoscroll_flick';           // 'off' when they turned flick-to-start off
const FLICK_TIP_KEY = 'bb_autoscroll_flick_tip_seen';
const FLICK_MAX_MS = 300;    // a flick is a short touch...
const FLICK_MIN_PX = 40;     // ...that travels up at least this far...
const FLICK_MIN_SPEED = 0.6; // ...at least this fast (px per ms)
const SETTLE_MS = 240;      // after a flick, the page settles back to where the finger touched down
const RAMP_MS = 800;        // starts and resumes ease up to full speed over this long
const TAP_MAX_MOVE = 10;   // px a finger can move and still count as a tap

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

// The verse crossing the reading line, measured within the readable area (inside
// any bars laid over the text). Near the top the line starts at the top edge, and
// near the end it slides to the bottom, so the first and last verses each get
// their turn even though they never reach the middle of the screen.
function verseAtReadingLine(el, items, insets) {
  const top = insets?.top || 0;
  const h = Math.max(1, el.clientHeight - top - (insets?.bottom || 0));
  const remaining = el.scrollHeight - el.clientHeight - el.scrollTop;
  const offset = Math.min(h - 1, Math.min(el.scrollTop, h * READING_LINE) + Math.max(0, h * (1 - READING_LINE) - remaining));
  const line = el.getBoundingClientRect().top + top + offset;
  // Binary search: the last verse whose top is at or above the line.
  let lo = 0;
  let hi = items.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const node = items[mid];
    if (!node) { hi = mid - 1; continue; }
    if (node.getBoundingClientRect().top <= line) { found = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return found === -1 ? 0 : found;
}

// contentKey: changes whenever the page content changes (chapter, text size), so
// the hook can re-check whether there's anything to scroll.
// itemsRef: ref to the array of verse elements, in order, for the follow-along marker.
// insets: { top, bottom } px of bars laid over the text, so the reading line sits in the readable area.
// flick: allow flick-to-start (off in the onboarding demo).
export function useAutoScroll(containerRef, { fontPx = BASE_FONT_PX, blocked = false, contentKey = '', itemsRef = null, insets = null, flick = true } = {}) {
  const [active, setActive] = useState(false);   // auto-scroll is switched on
  const [paused, setPaused] = useState(false);   // they tapped pause
  const [speedIdx, setSpeedIdx] = useState(loadSpeedIdx);
  const [holding, setHolding] = useState(false); // finger on the page, or just let go
  const [canScroll, setCanScroll] = useState(false); // false when the chapter fits on screen
  const [endedCount, setEndedCount] = useState(0); // bumps each time it reaches the chapter's end
  const [showTip, setShowTip] = useState(false);   // first-use "tap to pause" tip
  // Never used on this device yet: the button shows a small "new" dot until first use.
  const [isNew, setIsNew] = useState(() => {
    try { return !localStorage.getItem(TIP_KEY); } catch { return false; }
  });
  const [controlsShown, setControlsShown] = useState(false);
  const [pokedAt, setPokedAt] = useState(0);       // restarts the controls' fade timer
  const [focusIdx, setFocusIdx] = useState(-1);    // follow-along verse, -1 when off
  const [flickOn, setFlickOn] = useState(() => {
    try { return localStorage.getItem(FLICK_KEY) !== 'off'; } catch { return true; }
  });
  const [flickTip, setFlickTip] = useState(false);  // first flick-start: "Flicked into auto-scroll" 
  const [minutesLeft, setMinutesLeft] = useState(null); // whole minutes to the end; 0 = under a minute

  const running = active && !paused && !blocked && !holding;

  const resumeTimer = useRef(null);
  const startRef = useRef(null); // latest start(), for the flick watcher
  const speedRef = useRef(0);
  speedRef.current = AUTO_SCROLL_SPEEDS[speedIdx] * (fontPx / BASE_FONT_PX);

  // The scroll loop.
  useEffect(() => {
    const el = containerRef.current;
    if (!running || !el) return undefined;
    // Smooth motion: the page scrolls in whole pixels (all browsers allow that),
    // and the text is shifted by the leftover fraction of a pixel, snapped to the
    // screen's own pixels (a third of a pixel on most iPhones). The shift is a GPU
    // transform, so it glides instead of stepping. If they move the page themselves,
    // it carries on from where they left it.
    const inner = el.firstElementChild;
    const step = 1 / Math.max(1, window.devicePixelRatio || 1);
    let raf = 0;
    let last = 0;
    let began = 0;
    let pos = el.scrollTop;
    let lastSet = el.scrollTop;
    const setShift = (px) => {
      if (inner) inner.style.transform = px > 0.001 ? `translate3d(0, ${-px}px, 0)` : '';
    };
    const tick = (now) => {
      if (last) {
        if (Math.abs(el.scrollTop - lastSet) > 1) pos = el.scrollTop; // they scrolled
        const dt = Math.min(now - last, 100) / 1000; // ignore long gaps (tab hidden, etc.)
        // Ease in: smoothstep from 0 to full speed over RAMP_MS.
        const k = Math.min(1, (now - began) / RAMP_MS);
        pos += speedRef.current * k * k * (3 - 2 * k) * dt;
        const whole = Math.floor(pos);
        if (whole > el.scrollTop) el.scrollTop = whole;
        lastSet = el.scrollTop;
        const frac = Math.min(1, Math.max(0, pos - el.scrollTop));
        setShift(Math.round(frac / step) * step);
        if (isAtEnd(el)) {
          setActive(false); // reached the end of the chapter
          setEndedCount((n) => n + 1);
          return;
        }
      }
      if (!began) began = now;
      last = now;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      setShift(0);
    };
  }, [running, containerRef]);

  // Dragging or the wheel holds it; it resumes a moment after they stop.
  // A tap (a click that wasn't a drag) while it runs pauses it and shows the controls.
  const insetsRef = useRef(insets);
  insetsRef.current = insets;
  const runningRef = useRef(false);
  runningRef.current = active && !paused && !blocked;
  useEffect(() => {
    const el = containerRef.current;
    if (!active || !el) return undefined;
    let startX = 0;
    let startY = 0;
    let moved = false;
    const hold = (e) => {
      const t = e.touches?.[0];
      if (t) { startX = t.clientX; startY = t.clientY; }
      moved = false;
      clearTimeout(resumeTimer.current);
      setHolding(true);
    };
    const move = (e) => {
      const t = e.touches?.[0];
      if (t && Math.hypot(t.clientX - startX, t.clientY - startY) > TAP_MAX_MOVE) moved = true;
    };
    const release = () => {
      clearTimeout(resumeTimer.current);
      // A tap lets go right away (the click below pauses it); a drag waits a moment.
      resumeTimer.current = setTimeout(() => setHolding(false), moved ? RESUME_AFTER_MS : 0);
    };
    const wheel = () => {
      clearTimeout(resumeTimer.current);
      setHolding(true);
      resumeTimer.current = setTimeout(() => setHolding(false), RESUME_AFTER_MS);
    };
    // Capture phase, so the tap never reaches the verse underneath.
    const click = (e) => {
      if (!runningRef.current) return;
      e.stopPropagation();
      e.preventDefault();
      setPaused(true);
    };
    el.addEventListener('touchstart', hold, { passive: true });
    el.addEventListener('touchmove', move, { passive: true });
    el.addEventListener('touchend', release, { passive: true });
    el.addEventListener('touchcancel', release, { passive: true });
    el.addEventListener('wheel', wheel, { passive: true });
    el.addEventListener('click', click, true);
    return () => {
      el.removeEventListener('touchstart', hold);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', release);
      el.removeEventListener('touchcancel', release);
      el.removeEventListener('wheel', wheel);
      el.removeEventListener('click', click, true);
      clearTimeout(resumeTimer.current);
      setHolding(false);
    };
  }, [active, containerRef]);

  // Controls: shown when it starts, when paused, and after any adjustment;
  // they fade a moment after it's running again (longer while the first-use tip shows).
  const tipRef = useRef(false);
  tipRef.current = showTip || flickTip;
  useEffect(() => {
    if (!active) { setControlsShown(false); return undefined; }
    setControlsShown(true);
    if (paused) return undefined;
    const t = setTimeout(() => setControlsShown(false), tipRef.current ? TIP_MS : CONTROLS_MS);
    return () => clearTimeout(t);
  }, [active, paused, pokedAt]);

  // Follow-along marker and time left: re-checked on scroll (ours or theirs), at
  // most once a frame. Both only change state when the value itself changes.
  useEffect(() => {
    const el = containerRef.current;
    const items = itemsRef?.current;
    if (!active || !el || !items) { setFocusIdx(-1); setMinutesLeft(null); return undefined; }
    let raf = 0;
    const update = () => {
      raf = 0;
      setFocusIdx(verseAtReadingLine(el, items, insetsRef.current));
      const secs = Math.max(0, el.scrollHeight - el.clientHeight - el.scrollTop) / Math.max(1, speedRef.current);
      setMinutesLeft(secs < 60 ? 0 : Math.max(1, Math.round(secs / 60)));
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      el.removeEventListener('scroll', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [active, containerRef, itemsRef, contentKey, speedIdx, fontPx]);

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

  // The first-use tips show once per device, for a few seconds.
  useEffect(() => {
    if (!showTip && !flickTip) return undefined;
    const t = setTimeout(() => { setShowTip(false); setFlickTip(false); }, TIP_MS);
    return () => clearTimeout(t);
  }, [showTip, flickTip]);

  // keepPosition: start from wherever the page is (e.g. "Scroll from here"), even
  // at the very end. Otherwise, already at the bottom means start again from the top.
  const start = useCallback(({ keepPosition = false, byFlick = false } = {}) => {
    const el = containerRef.current;
    if (el && !keepPosition && isAtEnd(el)) el.scrollTop = 0;
    setPaused(false);
    setActive(true);
    setIsNew(false);
    try {
      // The first flick-start explains itself (and covers "tap to pause" too).
      if (byFlick && !localStorage.getItem(FLICK_TIP_KEY)) {
        localStorage.setItem(FLICK_TIP_KEY, '1');
        localStorage.setItem(TIP_KEY, '1');
        setFlickTip(true);
      } else if (!localStorage.getItem(TIP_KEY)) {
        localStorage.setItem(TIP_KEY, '1');
        setShowTip(true);
      }
    } catch { /* private mode: skip the tip */ }
  }, [containerRef]);
  startRef.current = start;

  const stop = useCallback(() => {
    setActive(false);
    setPaused(false);
    setShowTip(false);
    setFlickTip(false);
  }, []);

  // Flick to start: a quick flick up while it's off. The flick's glide is stopped and the
  // page settles back to where it was when the finger touched down, then auto-scroll eases
  // in from there, so a flick never carries the reader away from the verse they were on.
  useEffect(() => {
    const el = containerRef.current;
    if (!flick || !flickOn || active || blocked || !canScroll || !el) return undefined;
    let startY = 0;
    let startX = 0;
    let startT = 0;
    let startTop = 0;
    let multi = false;
    let raf = 0;
    const release = () => {
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      el.style.overflowY = '';
    };
    const down = (e) => {
      release(); // a new touch takes over from any settle in progress
      multi = e.touches.length > 1;
      const t = e.touches[0];
      startX = t.clientX; startY = t.clientY; startT = performance.now(); startTop = el.scrollTop;
    };
    const up = (e) => {
      if (multi || e.touches.length) return;
      const t = e.changedTouches[0];
      const dt = performance.now() - startT;
      const dy = startY - t.clientY; // positive = finger moved up (reading forward)
      const dx = Math.abs(t.clientX - startX);
      if (dt > FLICK_MAX_MS || dy < FLICK_MIN_PX || dx > dy * 0.6 || dy / Math.max(dt, 1) < FLICK_MIN_SPEED) return;
      if (isAtEnd(el)) return;
      // Stop the glide (no scrolling while overflow is hidden), then ease back to the start.
      el.style.overflowY = 'hidden';
      const from = el.scrollTop;
      const to = startTop;
      const t0 = performance.now();
      const settle = (now) => {
        const k = Math.min(1, (now - t0) / SETTLE_MS);
        el.scrollTop = from + (to - from) * (1 - (1 - k) ** 3);
        if (k < 1) { raf = requestAnimationFrame(settle); return; }
        raf = 0;
        el.style.overflowY = '';
        startRef.current?.({ keepPosition: true, byFlick: true });
      };
      raf = requestAnimationFrame(settle);
    };
    el.addEventListener('touchstart', down, { passive: true });
    el.addEventListener('touchend', up, { passive: true });
    return () => {
      release();
      el.removeEventListener('touchstart', down);
      el.removeEventListener('touchend', up);
    };
  }, [flick, flickOn, active, blocked, canScroll, containerRef]);

  const disableFlick = useCallback(() => {
    setFlickOn(false);
    setFlickTip(false);
    try { localStorage.setItem(FLICK_KEY, 'off'); } catch { /* private mode: off for now */ }
  }, []);

  const togglePause = useCallback(() => { setPaused((p) => !p); setPokedAt(Date.now()); }, []);

  const changeSpeed = useCallback((step) => {
    setPokedAt(Date.now());
    setSpeedIdx((i) => {
      const next = Math.min(Math.max(i + step, 0), AUTO_SCROLL_SPEEDS.length - 1);
      try { localStorage.setItem(SPEED_KEY, String(next)); } catch { /* private mode */ }
      return next;
    });
  }, []);

  return { active, paused, running, speedIdx, canScroll, endedCount, showTip, controlsShown, focusIdx, minutesLeft, isNew, flickTip, disableFlick, start, stop, togglePause, changeSpeed };
}

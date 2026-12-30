import { lazy } from 'react';

// Pages other than Home load on demand, so the app starts sooner: the startup code
// only holds Home and what it needs. Every page is then fetched quietly in the
// background a moment after Home is up (preloadPages), so opening a tab is still
// instant.
//
// If an update was published while the app was open, a page's file from the older
// version may no longer exist. Then the app reloads once to pick up the new version
// instead of showing an error. It reloads at most once a minute, so a file that is
// really missing shows the app's error screen (with Reload) instead of looping.

const RELOAD_FLAG = 'bb_page_reload'; // time of the last automatic reload (this session)
const RELOAD_GAP_MS = 60 * 1000;
const preloaders = [];

export function lazyPage(load) {
  let pending = null;
  const loadOnce = () => {
    if (!pending) {
      pending = load().catch((error) => {
        pending = null; // let a later attempt try again
        throw error;
      });
    }
    return pending;
  };
  preloaders.push(loadOnce);
  return lazy(() => loadOnce().catch((error) => {
    let recent = true;
    try { recent = Date.now() - Number(sessionStorage.getItem(RELOAD_FLAG) || 0) < RELOAD_GAP_MS; } catch { /* no storage: don't risk a loop */ }
    if (!recent) {
      try { sessionStorage.setItem(RELOAD_FLAG, String(Date.now())); } catch { /* storage unavailable */ }
      window.location.reload();
      return new Promise(() => {}); // keep showing the loading state until the reload
    }
    throw error;
  }));
}

let preloadStarted = false;

// Fetch every on-demand page in the background, after startup has settled, so it
// doesn't compete with Home's own data. Safe to call more than once.
export function preloadPages(delayMs = 2000) {
  if (preloadStarted) return;
  preloadStarted = true;
  const run = () => preloaders.forEach((loadPage) => loadPage().catch(() => { /* tried again when opened */ }));
  setTimeout(() => {
    if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(run, { timeout: 2000 });
    else run();
  }, delayMs);
}

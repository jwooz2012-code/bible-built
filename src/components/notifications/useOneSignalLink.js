import { useEffect } from 'react';

// Links this phone to the reader's account in OneSignal, so daily reminders (sent by
// account id) reach it. Sign-in tries this once, but only if the iPhone app's OneSignal
// connection is already there at that moment; it can arrive a little later. This
// checks for it every second for up to 30 seconds after the app opens and links once
// it's there. OneSignal.login is safe to repeat. Nothing happens where OneSignal isn't
// present (e.g. a plain web browser).

const CHECK_EVERY_MS = 1000;
const GIVE_UP_AFTER = 30; // checks
let linkedFor = null; // user id already linked in this app session

export function useOneSignalLink(userId) {
  useEffect(() => {
    if (!userId || linkedFor === userId) return undefined;
    let tries = 0;
    let timer = null;

    const link = () => {
      tries += 1;
      try {
        const OneSignal = window.OneSignal;
        if (OneSignal && typeof OneSignal.login === 'function') {
          linkedFor = userId;
          Promise.resolve(OneSignal.login(userId)).catch((e) => console.warn('[OneSignal] link failed:', e));
          return;
        }
        if (Array.isArray(window.OneSignalDeferred)) {
          // Web SDK queue: runs as soon as OneSignal finishes starting.
          linkedFor = userId;
          window.OneSignalDeferred.push(async (os) => {
            try { await os.login(userId); } catch (e) { console.warn('[OneSignal] link failed:', e); }
          });
          return;
        }
      } catch (e) {
        console.warn('[OneSignal] link check failed:', e);
      }
      if (tries < GIVE_UP_AFTER) timer = setTimeout(link, CHECK_EVERY_MS);
    };

    link();
    return () => clearTimeout(timer);
  }, [userId]);
}

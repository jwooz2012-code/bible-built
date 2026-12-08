// Small helpers that make signing in smoother without touching how people stay signed in:
// - remembers, on this device, the last email and sign-in method (never the password),
//   so Log in can fill the email and mark "Last used";
// - hands an email (and, in memory only, a password) from one sign-in screen to the next,
//   so nobody types them twice;
// - turns Base44's login errors into a clear next step.

const KEY = 'bb_last_signin';
const METHODS = ['email', 'google', 'apple'];

/** { email?, method? } from this device's last sign-in, or {}. */
export function lastSignIn() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || '{}');
    return {
      email: typeof saved.email === 'string' ? saved.email : undefined,
      method: METHODS.includes(saved.method) ? saved.method : undefined,
    };
  } catch {
    return {};
  }
}

/**
 * Remembers how someone signed in. Google and Apple keep the email already saved.
 * @param {{ method: 'email' | 'google' | 'apple', email?: string }} signIn
 */
export function rememberSignIn({ method, email }) {
  try {
    const prev = lastSignIn();
    localStorage.setItem(KEY, JSON.stringify({ method, email: email || prev.email, at: Date.now() }));
  } catch {
    /* storage unavailable: nothing to remember */
  }
}

/** Removes stray spaces phones add around an email; capital letters are left as typed. */
export const cleanEmail = (email) => String(email ?? '').trim();

// Kept in memory only: gone on reload, never written anywhere.
let handoff = null;
export function handOff(details) { handoff = details; }
// Read without clearing (React may run a start-up state function twice), then clear once shown.
export function peekHandoff() { return handoff ?? {}; }
export function clearHandoff() { handoff = null; }

/**
 * What a failed log in means, from Base44's status and wording:
 * 'unverified' (sign-up code never entered), 'no_account', 'wrong' (wrong password, or
 * an unknown email: Base44 often doesn't say which), 'busy', 'offline' or 'other'.
 */
export function loginProblem(err) {
  const status = err?.status ?? err?.response?.status;
  const text = `${err?.message ?? ''} ${err?.data?.detail ?? ''} ${err?.data?.message ?? ''}`.toLowerCase();
  if (/verif|confirm|activate/.test(text)) return 'unverified';
  if (/not found|no user|does not exist|doesn't exist|no account|not registered/.test(text) || status === 404) return 'no_account';
  if (status === 429 || /too many|rate limit/.test(text)) return 'busy';
  if (status === 401 || status === 400 || status === 403 || /invalid|incorrect|password|credential/.test(text)) return 'wrong';
  if (!status && /network|failed to fetch|timeout|offline/.test(text)) return 'offline';
  return 'other';
}

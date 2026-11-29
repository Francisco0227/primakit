/** Failed sign-ins on this phone. Firebase also throttles on its server; this is a second layer. */
export interface LoginThrottle {
  failures: number;
  /** Until when (ms) the sign-in button stays blocked. 0 = not blocked. */
  lockedUntil: number;
}

export const NO_FAILURES: LoginThrottle = { failures: 0, lockedUntil: 0 };
export const MAX_ATTEMPTS = 5;
export const BASE_LOCK_MS = 30_000;
export const MAX_LOCK_MS = 15 * 60_000;
/** Time in the background after which the app asks to sign in again (shared brigade phones). */
export const INACTIVITY_LIMIT_MS = 30 * 60_000;

/** After MAX_ATTEMPTS failures the button is blocked 30 s, and the wait doubles with every new failure (max 15 min). */
export function registerFailure(state: LoginThrottle, now: number): LoginThrottle {
  const failures = state.failures + 1;
  if (failures < MAX_ATTEMPTS) return { failures, lockedUntil: 0 };
  const lock = Math.min(BASE_LOCK_MS * 2 ** (failures - MAX_ATTEMPTS), MAX_LOCK_MS);
  return { failures, lockedUntil: now + lock };
}

/** Whole seconds left before another sign-in may be tried (0 = it may be tried now). */
export function secondsLocked(state: LoginThrottle, now: number): number {
  return Math.max(0, Math.ceil((state.lockedUntil - now) / 1000));
}

/**
 * Data read back from the phone may be missing or edited: anything odd counts as no failures,
 * and a lock can never last longer than MAX_LOCK_MS (an edited date cannot block the phone forever).
 */
export function parseThrottle(raw: string | null, now: number): LoginThrottle {
  try {
    const value = JSON.parse(raw ?? 'null');
    if (Number.isInteger(value?.failures) && value.failures >= 0 && Number.isFinite(value?.lockedUntil)) {
      return { failures: value.failures, lockedUntil: Math.min(value.lockedUntil, now + MAX_LOCK_MS) };
    }
  } catch {
    // Not valid JSON: treated as no failures below.
  }
  return NO_FAILURES;
}

/** True when the app stayed in the background too long and should ask to sign in again. */
export function isSessionExpired(backgroundSince: number | null, now: number, limitMs = INACTIVITY_LIMIT_MS): boolean {
  return backgroundSince !== null && now - backgroundSince >= limitMs;
}

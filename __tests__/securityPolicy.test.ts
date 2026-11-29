import {
  isSessionExpired,
  MAX_LOCK_MS,
  NO_FAILURES,
  parseThrottle,
  registerFailure,
  secondsLocked,
  type LoginThrottle,
} from '@/utils/securityPolicy';

// Security policy: brake on repeated wrong passwords and sign-out after too long in the background.
const NOW = 1_000_000;

/** The state after `times` wrong passwords in a row. */
function fail(times: number, now = NOW): LoginThrottle {
  let state = NO_FAILURES;
  for (let i = 0; i < times; i++) state = registerFailure(state, now);
  return state;
}

describe('Login throttle (brute force)', () => {
  test('4 wrong passwords: still allowed to try', () => {
    expect(secondsLocked(fail(4), NOW)).toBe(0);
  });

  test('the 5th wrong password blocks the button for 30 s', () => {
    expect(secondsLocked(fail(5), NOW)).toBe(30);
  });

  test('every new failure doubles the wait', () => {
    expect(secondsLocked(fail(6), NOW)).toBe(60);
    expect(secondsLocked(fail(7), NOW)).toBe(120);
  });

  test('the wait never goes over 15 minutes', () => {
    expect(secondsLocked(fail(30), NOW)).toBe(MAX_LOCK_MS / 1000);
  });

  test('after waiting, trying again is allowed', () => {
    expect(secondsLocked(fail(5), NOW + 30_000)).toBe(0);
  });

  test('the count survives closing the app (saved and read back)', () => {
    const saved = JSON.stringify(fail(5));
    expect(secondsLocked(parseThrottle(saved, NOW), NOW)).toBe(30);
  });

  test.each([[null], ['{not json'], ['{"failures":-1,"lockedUntil":0}'], ['{"failures":"5"}']])(
    'missing or edited saved data (%p) counts as no failures',
    (raw) => {
      expect(parseThrottle(raw, NOW)).toEqual(NO_FAILURES);
    },
  );

  test('an edited lock date far in the future cannot block the phone forever', () => {
    const edited = JSON.stringify({ failures: 5, lockedUntil: NOW * 1000 });
    expect(secondsLocked(parseThrottle(edited, NOW), NOW)).toBe(MAX_LOCK_MS / 1000);
  });
});

describe('Inactivity', () => {
  const MIN = 60_000;

  test.each([
    [null, false],
    [NOW - 29 * MIN, false],
    [NOW - 30 * MIN, true],
    [NOW - 5 * 60 * MIN, true],
  ])('in the background since %p -> expired: %p', (since, expected) => {
    expect(isSessionExpired(since, NOW)).toBe(expected);
  });
});

import { useEffect } from 'react';
import { AppState } from 'react-native';
import { deviceStore } from '@/lib/deviceStore';
import { outbox } from '@/repositories';
import { isSessionExpired } from '@/utils/securityPolicy';

const BACKGROUND_KEY = 'primakit_background_since';

/**
 * Calls `onExpire` when the app comes back after too long in the background (also if it was closed meanwhile).
 * It waits while records are pending: signing out would leave them without an author to upload them.
 */
export function useInactivityLock(enabled: boolean, onExpire: () => void) {
  useEffect(() => {
    if (!enabled) return;

    const check = async () => {
      const since = Number((await deviceStore.getItem(BACKGROUND_KEY)) ?? NaN);
      await deviceStore.removeItem(BACKGROUND_KEY);
      if (isSessionExpired(Number.isFinite(since) ? since : null, Date.now()) && outbox.getState().pending.length === 0) {
        onExpire();
      }
    };

    void check();
    const subscription = AppState.addEventListener('change', (status) => {
      if (status === 'background') void deviceStore.setItem(BACKGROUND_KEY, String(Date.now()));
      if (status === 'active') void check();
    });
    return () => subscription.remove();
  }, [enabled, onExpire]);
}

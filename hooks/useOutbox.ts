import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { outbox } from '@/repositories';

const RETRY_EVERY_MS = 30_000;

/** Live state of the offline queue (pending records, syncing, last sync). */
export function useOutbox() {
  return useSyncExternalStore(outbox.subscribe, outbox.getState);
}

/** Retries uploads in the background: on start, when the app comes back to the front, and every 30 s while something is pending. */
export function useAutoSync(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    void outbox.sync();
    const subscription = AppState.addEventListener('change', (status) => {
      if (status === 'active') void outbox.sync();
    });
    const timer = setInterval(() => {
      if (outbox.getState().pending.length > 0) void outbox.sync();
    }, RETRY_EVERY_MS);
    return () => {
      subscription.remove();
      clearInterval(timer);
    };
  }, [enabled]);
}

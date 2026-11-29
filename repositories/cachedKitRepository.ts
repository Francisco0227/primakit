import type { KeyValueStore } from '@/lib/deviceStore';
import type { KitRepository } from '@/repositories/KitRepository';
import { withTimeout } from '@/services/outbox';

// The kit id comes from the URL, so it is cleaned before being used as a storage key.
const kitKey = (kitId: string) => `primakit_cache_kit_${kitId.replace(/[^A-Za-z0-9_-]/g, '_')}`;

/**
 * Wraps a repository so reads work without signal: every good answer is copied to the phone,
 * and if the server does not answer in time, the last copy is shown instead.
 */
export function withOfflineCache(inner: KitRepository, kv: KeyValueStore, timeoutMs = 8000): KitRepository {
  async function cached<T>(key: string, fetch: () => Promise<T>): Promise<T> {
    try {
      const fresh = await withTimeout(fetch(), timeoutMs);
      await kv.setItem(key, JSON.stringify(fresh ?? null));
      return fresh;
    } catch (error) {
      const saved = await kv.getItem(key);
      if (saved === null) throw error;
      return JSON.parse(saved) as T;
    }
  }

  return {
    ...inner,
    listKits: () => cached('primakit_cache_kits', () => inner.listKits()),
    getKit: async (kitId) => (await cached(kitKey(kitId), () => inner.getKit(kitId))) ?? undefined,
  };
}

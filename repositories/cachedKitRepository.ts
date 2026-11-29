import type { KeyValueStore } from '@/lib/deviceStore';
import type { KitRepository } from '@/repositories/KitRepository';
import { withTimeout } from '@/services/outbox';

// The kit id comes from the URL, so it is cleaned before being used as a storage key.
const clean = (text: string) => text.replace(/[^A-Za-z0-9_-]/g, '_');
const kitKey = (kitId: string) => `primakit_cache_kit_${clean(kitId)}`;
// SecureStore cannot list its keys, so the cache remembers which ones it wrote, to delete them on sign-out.
const INDEX_KEY = 'primakit_cache_index';

async function readIndex(kv: KeyValueStore): Promise<string[]> {
  try {
    const keys: unknown = JSON.parse((await kv.getItem(INDEX_KEY)) ?? '[]');
    return Array.isArray(keys) ? keys.filter((k): k is string => typeof k === 'string' && k.startsWith('primakit_cache_')) : [];
  } catch {
    return [];
  }
}

/** Deletes every copy saved for offline use (kits, history, alerts). Called on sign-out. */
export async function clearOfflineCache(kv: KeyValueStore): Promise<void> {
  for (const key of await readIndex(kv)) {
    await kv.removeItem(key);
  }
  await kv.removeItem(INDEX_KEY);
}

/**
 * Wraps a repository so reads work without signal: every good answer is copied to the phone,
 * and if the server does not answer in time, the last copy is shown instead.
 */
export function withOfflineCache(inner: KitRepository, kv: KeyValueStore, timeoutMs = 8000): KitRepository {
  async function cached<T>(key: string, fetch: () => Promise<T>): Promise<T> {
    try {
      const fresh = await withTimeout(fetch(), timeoutMs);
      const index = await readIndex(kv);
      if (!index.includes(key)) await kv.setItem(INDEX_KEY, JSON.stringify([...index, key]));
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
    listMyHistory: (uid) => cached(`primakit_cache_history_${clean(uid)}`, () => inner.listMyHistory(uid)),
    listAlerts: () => cached('primakit_cache_alerts', () => inner.listAlerts()),
  };
}

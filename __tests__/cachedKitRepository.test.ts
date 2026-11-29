// Offline reads: the last answer from the server is kept on the phone and shown when there is no signal.
import type { KeyValueStore } from '@/lib/deviceStore';
import { clearOfflineCache, withOfflineCache } from '@/repositories/cachedKitRepository';
import type { KitRepository } from '@/repositories/KitRepository';
import { createMemoryKitRepository } from '@/repositories/memoryKitRepository';

/** The phone's storage, simulated with a Map. */
function memoryKv(): KeyValueStore {
  const map = new Map<string, string>();
  return {
    getItem: async (key) => map.get(key) ?? null,
    setItem: async (key, value) => {
      map.set(key, value);
    },
    removeItem: async (key) => {
      map.delete(key);
    },
  };
}

/** A repository whose "server" can be switched off. */
function switchable() {
  const real = createMemoryKitRepository({
    kits: [{ id: 'B01', name: 'Las Planillas', location: '20.68, 103.56', active: true }],
    kitItems: [{ kitId: 'B01', itemId: 'gasa', itemName: 'Gasa', expectedQty: 20, minQty: 15 }],
  });
  const state = { online: true };
  const guard = <T>(fn: () => Promise<T>) => (state.online ? fn() : Promise.reject(new Error('offline')));
  const repo: KitRepository = {
    ...real,
    listKits: () => guard(() => real.listKits()),
    getKit: (id) => guard(() => real.getKit(id)),
    listMyHistory: (uid) => guard(() => real.listMyHistory(uid)),
  };
  return { repo, state };
}

describe('Offline reads', () => {
  test('without signal, the last list seen with signal is shown', async () => {
    const { repo, state } = switchable();
    const cached = withOfflineCache(repo, memoryKv());
    const online = await cached.listKits();
    state.online = false;
    expect(await cached.listKits()).toEqual(online);
  });

  test('without signal, a kit opened before can be opened again (to count it in the mountain)', async () => {
    const { repo, state } = switchable();
    const cached = withOfflineCache(repo, memoryKv());
    await cached.getKit('B01');
    state.online = false;
    expect((await cached.getKit('B01'))?.items[0].name).toBe('Gasa');
  });

  test('without signal and without a saved copy, the error is shown instead of an empty list', async () => {
    const { repo, state } = switchable();
    state.online = false;
    await expect(withOfflineCache(repo, memoryKv()).listKits()).rejects.toThrow('offline');
  });

  test('a server that never answers counts as no signal', async () => {
    const { repo } = switchable();
    const kv = memoryKv();
    await withOfflineCache(repo, kv).listKits();
    const hanging: KitRepository = { ...repo, listKits: () => new Promise(() => {}) };
    expect(await withOfflineCache(hanging, kv, 10).listKits()).toHaveLength(1);
  });

  test('an unknown kit is still "not found", also from the copy', async () => {
    const { repo, state } = switchable();
    const cached = withOfflineCache(repo, memoryKv());
    expect(await cached.getKit('B99')).toBeUndefined();
    state.online = false;
    expect(await cached.getKit('B99')).toBeUndefined();
  });

  test('signing out deletes every offline copy from the phone', async () => {
    const { repo, state } = switchable();
    const kv = memoryKv();
    const cached = withOfflineCache(repo, kv);
    await cached.listKits();
    await cached.getKit('B01');
    await cached.listMyHistory('ana');
    await clearOfflineCache(kv);
    state.online = false;
    await expect(cached.listKits()).rejects.toThrow('offline');
    await expect(cached.getKit('B01')).rejects.toThrow('offline');
    await expect(cached.listMyHistory('ana')).rejects.toThrow('offline');
  });
});

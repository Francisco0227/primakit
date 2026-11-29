import type { KeyValueStore } from '@/lib/deviceStore';
import type { PendingRecord, PendingStore, RecordCollection } from '@/services/outbox';

const INDEX_KEY = 'primakit_pending_index';
const recordKey = (id: string) => `primakit_pending_${id}`;
const COLLECTIONS: RecordCollection[] = ['movements', 'inventoryChecks', 'reports'];

// Data read back from the phone may be corrupted or edited: only well-formed records go back to the queue.
function isPendingRecord(value: unknown): value is PendingRecord {
  const r = value as PendingRecord | null;
  return (
    typeof r?.id === 'string' &&
    /^[A-Za-z0-9]+$/.test(r.id) &&
    COLLECTIONS.includes(r.collection) &&
    typeof r.data === 'object' &&
    r.data !== null &&
    typeof r.recordedAt === 'number'
  );
}

/**
 * Keeps each pending record under its own key (SecureStore values should stay small)
 * plus an index with the order. Records never change, so only new ones are written.
 */
export function createPendingStore(kv: KeyValueStore): PendingStore {
  async function readIndex(): Promise<string[]> {
    try {
      const ids: unknown = JSON.parse((await kv.getItem(INDEX_KEY)) ?? '[]');
      return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : [];
    } catch {
      return [];
    }
  }

  return {
    async load() {
      const records = await Promise.all(
        (await readIndex()).map(async (id) => {
          try {
            return JSON.parse((await kv.getItem(recordKey(id))) ?? 'null');
          } catch {
            return null;
          }
        }),
      );
      return records.filter(isPendingRecord);
    },
    async save(records) {
      const before = await readIndex();
      const ids = records.map((r) => r.id);
      for (const record of records.filter((r) => !before.includes(r.id))) {
        await kv.setItem(recordKey(record.id), JSON.stringify(record));
      }
      await kv.setItem(INDEX_KEY, JSON.stringify(ids));
      for (const id of before.filter((id) => !ids.includes(id))) {
        await kv.removeItem(recordKey(id));
      }
    },
  };
}

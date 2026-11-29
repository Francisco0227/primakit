import {
  collection,
  doc,
  getDocFromServer,
  getDocsFromServer,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
  type Firestore,
} from 'firebase/firestore';
import type {
  AdminAlert,
  HistoryRecord,
  InventoryCheckDoc,
  KitDoc,
  KitItemDoc,
  KitRepository,
} from '@/repositories/KitRepository';
import type { Outbox, PendingRecord } from '@/services/outbox';
import { summarizeKit } from '@/utils/summarizeKit';

const HISTORY_LIMIT = 50;
const ALERTS_LIMIT = 30;

/** Sends one queued record. The fixed id makes a repeated upload fail instead of creating a duplicate. */
export function uploadRecord(db: Firestore, record: PendingRecord): Promise<void> {
  return setDoc(doc(db, record.collection, record.id), {
    ...record.data,
    recordedAt: Timestamp.fromMillis(record.recordedAt),
    createdAt: serverTimestamp(),
  });
}

/**
 * Real version. Reads always ask the server ("FromServer"): without signal they fail, and the offline
 * cache shows the last copy instead of an empty list. Writes go to the outbox, which works without signal.
 */
export function createFirestoreKitRepository(db: Firestore, outbox: Pick<Outbox, 'add'>): KitRepository {
  async function itemsOf(kitId: string): Promise<KitItemDoc[]> {
    const snap = await getDocsFromServer(query(collection(db, 'kitItems'), where('kitId', '==', kitId)));
    return snap.docs.map((d) => d.data() as KitItemDoc);
  }

  // The latest count is the one made last on the phone (recordedAt), not the last one to reach the server.
  async function latestCheck(kitId: string): Promise<InventoryCheckDoc | undefined> {
    const snap = await getDocsFromServer(
      query(collection(db, 'inventoryChecks'), where('kitId', '==', kitId), orderBy('recordedAt', 'desc'), limit(1)),
    );
    const data = snap.docs[0]?.data();
    return data ? ({ ...data, createdAt: data.recordedAt.toDate() } as InventoryCheckDoc) : undefined;
  }

  // Only the user's own records: the rules would deny reading anyone else's movements.
  async function mine(name: 'movements' | 'inventoryChecks', uid: string) {
    const snap = await getDocsFromServer(
      query(collection(db, name), where('userId', '==', uid), orderBy('recordedAt', 'desc'), limit(HISTORY_LIMIT)),
    );
    return snap.docs.map((d) => ({ id: d.id, ...d.data(), recordedAt: d.data().recordedAt.toMillis() as number }));
  }

  async function summary(kit: KitDoc) {
    const [items, check] = await Promise.all([itemsOf(kit.id), latestCheck(kit.id)]);
    return summarizeKit(kit, items, check);
  }

  return {
    async listKits() {
      const snap = await getDocsFromServer(query(collection(db, 'kits'), where('active', '==', true)));
      const kits = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as KitDoc).sort((a, b) => a.id.localeCompare(b.id));
      return Promise.all(kits.map(async (k) => (await summary(k)).kit));
    },
    async getKit(kitId) {
      const snap = await getDocFromServer(doc(db, 'kits', kitId));
      const kit = snap.exists() ? ({ id: snap.id, ...snap.data() } as KitDoc) : undefined;
      return kit?.active ? summary(kit) : undefined;
    },
    async saveMovement(movement, author) {
      // Optional fields are left out instead of sent empty, so the rules' field allowlist stays strict.
      const optional = Object.fromEntries(
        Object.entries({ frap: movement.frap, expiry: movement.expiry, note: movement.note }).filter(([, v]) => v),
      );
      await outbox.add('movements', {
        userId: author.uid,
        kitId: movement.kitId,
        itemName: movement.itemName,
        type: movement.type,
        quantity: movement.quantity,
        ...optional,
      });
    },
    async saveCheck(check, author) {
      await outbox.add('inventoryChecks', {
        userId: author.uid,
        userName: author.name,
        kitId: check.kitId,
        counts: check.counts,
        ...(check.note ? { note: check.note } : {}),
      });
    },
    async listMyHistory(uid) {
      const [movements, checks] = await Promise.all([mine('movements', uid), mine('inventoryChecks', uid)]);
      const records: HistoryRecord[] = [
        ...movements.map((m: Record<string, unknown> & { id: string; recordedAt: number }) => ({
          id: m.id,
          type: m.type as 'uso' | 'reposicion',
          kitId: String(m.kitId),
          itemName: String(m.itemName),
          quantity: Number(m.quantity),
          recordedAt: m.recordedAt,
        })),
        ...checks.map((c: Record<string, unknown> & { id: string; recordedAt: number }) => ({
          id: c.id,
          type: 'conteo' as const,
          kitId: String(c.kitId),
          recordedAt: c.recordedAt,
        })),
      ];
      return records.sort((a, b) => b.recordedAt - a.recordedAt);
    },
    async listAlerts() {
      const snap = await getDocsFromServer(query(collection(db, 'alerts'), orderBy('createdAt', 'desc'), limit(ALERTS_LIMIT)));
      return snap.docs.map((d) => {
        const a = d.data();
        return {
          id: d.id,
          kitId: a.kitId,
          kitName: a.kitName,
          countedBy: a.countedBy,
          recordedAt: a.recordedAt.toMillis(),
          items: a.items ?? [],
          invalid: a.invalid ?? [],
        } as AdminAlert;
      });
    },
    async saveReport(report, author) {
      await outbox.add('reports', {
        userId: author.uid,
        kitId: report.kitId,
        type: report.type,
        description: report.description,
      });
    },
  };
}

import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  type Firestore,
} from 'firebase/firestore';
import type { InventoryCheckDoc, KitDoc, KitItemDoc, KitRepository } from '@/repositories/KitRepository';
import { summarizeKit } from '@/utils/summarizeKit';

/** Real version: reads and writes Firestore. The Security Rules check every write again on the server. */
export function createFirestoreKitRepository(db: Firestore): KitRepository {
  async function itemsOf(kitId: string): Promise<KitItemDoc[]> {
    const snap = await getDocs(query(collection(db, 'kitItems'), where('kitId', '==', kitId)));
    return snap.docs.map((d) => d.data() as KitItemDoc);
  }

  async function latestCheck(kitId: string): Promise<InventoryCheckDoc | undefined> {
    const snap = await getDocs(
      query(collection(db, 'inventoryChecks'), where('kitId', '==', kitId), orderBy('createdAt', 'desc'), limit(1)),
    );
    const data = snap.docs[0]?.data();
    return data ? ({ ...data, createdAt: data.createdAt.toDate() } as InventoryCheckDoc) : undefined;
  }

  async function summary(kit: KitDoc) {
    const [items, check] = await Promise.all([itemsOf(kit.id), latestCheck(kit.id)]);
    return summarizeKit(kit, items, check);
  }

  // A new document with an id generated on the phone; the same id can never be written twice (append-only rules).
  const newRecord = (path: string) => doc(collection(db, path));

  return {
    async listKits() {
      const snap = await getDocs(query(collection(db, 'kits'), where('active', '==', true)));
      const kits = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as KitDoc).sort((a, b) => a.id.localeCompare(b.id));
      return Promise.all(kits.map(async (k) => (await summary(k)).kit));
    },
    async getKit(kitId) {
      const snap = await getDoc(doc(db, 'kits', kitId));
      const kit = snap.exists() ? ({ id: snap.id, ...snap.data() } as KitDoc) : undefined;
      return kit?.active ? summary(kit) : undefined;
    },
    async saveMovement(movement, author) {
      // Optional fields are left out instead of sent empty, so the rules' field allowlist stays strict.
      const optional = Object.fromEntries(
        Object.entries({ frap: movement.frap, expiry: movement.expiry, note: movement.note }).filter(([, v]) => v),
      );
      await setDoc(newRecord('movements'), {
        userId: author.uid,
        kitId: movement.kitId,
        itemName: movement.itemName,
        type: movement.type,
        quantity: movement.quantity,
        createdAt: serverTimestamp(),
        ...optional,
      });
    },
    async saveCheck(check, author) {
      await setDoc(newRecord('inventoryChecks'), {
        userId: author.uid,
        userName: author.name,
        kitId: check.kitId,
        counts: check.counts,
        createdAt: serverTimestamp(),
        ...(check.note ? { note: check.note } : {}),
      });
    },
    async saveReport(report, author) {
      await setDoc(newRecord('reports'), {
        userId: author.uid,
        kitId: report.kitId,
        type: report.type,
        description: report.description,
        createdAt: serverTimestamp(),
      });
    },
  };
}

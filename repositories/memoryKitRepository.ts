import type {
  AdminAlert,
  HistoryRecord,
  InventoryCheckDoc,
  KitDoc,
  KitItemDoc,
  KitRepository,
  NewMovement,
  NewReport,
} from '@/repositories/KitRepository';
import { summarizeKit } from '@/utils/summarizeKit';

export interface MemoryData {
  kits: KitDoc[];
  kitItems: KitItemDoc[];
  checks?: InventoryCheckDoc[];
  alerts?: AdminAlert[];
}

/**
 * In-memory version of the repository for tests: same behavior as Firestore, no network.
 * `now` is injected so tests control the dates.
 */
export function createMemoryKitRepository(data: MemoryData, now: () => Date = () => new Date()) {
  const checks: (InventoryCheckDoc & { userId?: string })[] = [...(data.checks ?? [])];
  const movements: (NewMovement & { userId: string; recordedAt: number })[] = [];
  const reports: (NewReport & { userId: string })[] = [];
  let nextId = 1;
  const ids = new Map<object, string>();
  const idOf = (record: object) => ids.get(record) ?? ids.set(record, `m${nextId++}`).get(record)!;

  const latestCheck = (kitId: string) =>
    checks
      .filter((c) => c.kitId === kitId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];

  const summary = (kit: KitDoc) =>
    summarizeKit(kit, data.kitItems.filter((i) => i.kitId === kit.id), latestCheck(kit.id));

  const repository: KitRepository = {
    async listKits() {
      return data.kits.filter((k) => k.active).map((k) => summary(k).kit);
    },
    async getKit(kitId) {
      const kit = data.kits.find((k) => k.id === kitId && k.active);
      return kit ? summary(kit) : undefined;
    },
    async saveMovement(movement, author) {
      movements.push({ ...movement, userId: author.uid, recordedAt: now().getTime() });
    },
    async saveCheck(check, author) {
      checks.push({ kitId: check.kitId, counts: check.counts, userId: author.uid, userName: author.name, createdAt: now() });
    },
    async saveReport(report, author) {
      reports.push({ ...report, userId: author.uid });
    },
    async listMyHistory(uid) {
      const records: HistoryRecord[] = [
        ...movements
          .filter((m) => m.userId === uid)
          .map((m) => ({ id: idOf(m), type: m.type, kitId: m.kitId, itemName: m.itemName, quantity: m.quantity, recordedAt: m.recordedAt })),
        ...checks
          .filter((c) => c.userId === uid)
          .map((c) => ({ id: idOf(c), type: 'conteo' as const, kitId: c.kitId, recordedAt: c.createdAt.getTime() })),
      ];
      return records.sort((a, b) => b.recordedAt - a.recordedAt);
    },
    async listAlerts() {
      return [...(data.alerts ?? [])].sort((a, b) => b.recordedAt - a.recordedAt);
    },
  };

  // `saved` lets tests look at what was written.
  return { ...repository, saved: { checks, movements, reports } };
}

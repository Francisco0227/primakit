import type {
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
}

/**
 * In-memory version of the repository for tests: same behavior as Firestore, no network.
 * `now` is injected so tests control the dates.
 */
export function createMemoryKitRepository(data: MemoryData, now: () => Date = () => new Date()) {
  const checks = [...(data.checks ?? [])];
  const movements: (NewMovement & { userId: string })[] = [];
  const reports: (NewReport & { userId: string })[] = [];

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
      movements.push({ ...movement, userId: author.uid });
    },
    async saveCheck(check, author) {
      checks.push({ kitId: check.kitId, counts: check.counts, userName: author.name, createdAt: now() });
    },
    async saveReport(report, author) {
      reports.push({ ...report, userId: author.uid });
    },
  };

  // `saved` lets tests look at what was written.
  return { ...repository, saved: { checks, movements, reports } };
}

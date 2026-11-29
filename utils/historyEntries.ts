import type { HistoryRecord } from '@/repositories/KitRepository';
import type { PendingRecord } from '@/services/outbox';
import type { HistoryEntry } from '@/types';
import { formatCheckDate } from '@/utils/summarizeKit';

const TYPE_BY_COLLECTION = { movements: undefined, inventoryChecks: 'conteo', reports: 'reporte' } as const;

/** Records still in the phone's outbox that belong to this user, shown in the history as "sin subir". */
export function pendingToHistory(pending: PendingRecord[], uid: string): HistoryRecord[] {
  return pending
    .filter((r) => r.data.userId === uid)
    .map((r) => ({
      id: r.id,
      type: TYPE_BY_COLLECTION[r.collection] ?? (r.data.type === 'reposicion' ? 'reposicion' : 'uso'),
      kitId: String(r.data.kitId ?? ''),
      itemName: typeof r.data.itemName === 'string' ? r.data.itemName : undefined,
      quantity: typeof r.data.quantity === 'number' ? r.data.quantity : undefined,
      recordedAt: r.recordedAt,
      pending: true,
    }));
}

function action(record: HistoryRecord): string {
  if (record.type === 'conteo') return 'Conteo';
  if (record.type === 'reporte') return 'Reporte';
  return `${record.type === 'uso' ? 'Uso' : 'Reposición'} · ${record.itemName} ×${record.quantity}`;
}

/**
 * Pure: joins server records and pending ones into the rows of Mi historial, newest first.
 * A record that was already uploaded appears once (the server copy wins).
 */
export function toHistoryEntries(server: HistoryRecord[], pending: HistoryRecord[] = []): HistoryEntry[] {
  const uploaded = new Set(server.map((r) => r.id));
  return [...server, ...pending.filter((r) => !uploaded.has(r.id))]
    .sort((a, b) => b.recordedAt - a.recordedAt)
    .map((r) => ({
      id: r.id,
      date: formatCheckDate(new Date(r.recordedAt)),
      action: action(r),
      kitId: r.kitId,
      type: r.type,
      pending: r.pending,
    }));
}

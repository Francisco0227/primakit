import type { InventoryCheckDoc, KitDoc, KitItemDoc } from '@/repositories/KitRepository';
import type { Kit, KitItem, KitStatus } from '@/types';
import { evaluateKitCheck, type KitCheckStatus } from '@/utils/evaluateKitCheck';

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

const STATUS_BY_RESULT: Record<KitCheckStatus, KitStatus> = {
  COMPLETE: 'completo',
  LOW_STOCK: 'bajo',
  EXPIRED: 'critico',
};

/** 2026-10-12 10:40 -> "12 oct, 10:40" */
export function formatCheckDate(date: Date): string {
  const time = `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  return `${date.getDate()} ${MONTHS[date.getMonth()]}, ${time}`;
}

/** Pure: turns the stored kit, its supplies and its latest count into what the screens show. */
export function summarizeKit(
  kitDoc: KitDoc,
  itemDocs: KitItemDoc[],
  latestCheck?: InventoryCheckDoc,
): { kit: Kit; items: KitItem[] } {
  const items: KitItem[] = itemDocs.map((i) => ({
    id: i.itemId,
    name: i.itemName,
    expected: i.expectedQty,
    min: i.minQty,
    current: latestCheck?.counts.find((c) => c.itemId === i.itemId)?.foundQty ?? i.expectedQty,
  }));
  const base = { id: kitDoc.id, name: kitDoc.name, location: kitDoc.location };

  if (!latestCheck) {
    return { kit: { ...base, status: 'sin_revisar', summary: 'Sin revisar' }, items };
  }

  const checked = {
    ...base,
    lastCheck: formatCheckDate(latestCheck.createdAt),
    lastCheckBy: latestCheck.userName,
    lastCheckAt: latestCheck.createdAt.getTime(),
  };
  try {
    const result = evaluateKitCheck(
      itemDocs.map((i) => ({ name: i.itemName, expectedQty: i.expectedQty, minQty: i.minQty })),
      latestCheck.counts.map((c) => ({ name: c.itemName, foundQty: c.foundQty, expiredOrDamaged: c.expiredOrDamaged })),
    );
    const status = STATUS_BY_RESULT[result.status];
    const low = items.filter((i) => i.current < i.min).length;
    const summary =
      status === 'completo' ? 'Completo' : status === 'bajo' ? `Bajo · ${low} insumos bajo mínimo` : 'Caducado o dañado';
    return { kit: { ...checked, status, summary }, items };
  } catch {
    // Never trust data read from the database: a corrupted count must not crash the screen.
    return { kit: { ...checked, status: 'critico', summary: 'Conteo inválido · revisar' }, items };
  }
}

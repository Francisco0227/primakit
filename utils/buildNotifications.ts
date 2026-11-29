import type { AdminAlert } from '@/repositories/KitRepository';
import type { AppNotification, Kit } from '@/types';
import { formatCheckDate } from '@/utils/summarizeKit';

export const REVIEW_EVERY_DAYS = 15;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface NotificationInput {
  kits: Kit[];
  /** Records waiting in the phone's outbox, and records the server refused. */
  pending: number;
  discarded: number;
  now: number;
  reviewEveryDays?: number;
  /** Shrinkage alerts; only the admin receives them. */
  alerts?: AdminAlert[];
}

/**
 * Pure: decides which notices to show from data the phone already has (no server robot needed).
 * Most urgent first: shrinkage (admin), critical kits, low kits, overdue reviews, then sync problems.
 */
export function buildNotifications({
  kits,
  pending,
  discarded,
  now,
  reviewEveryDays = REVIEW_EVERY_DAYS,
  alerts = [],
}: NotificationInput): AppNotification[] {
  const shrinkage: AppNotification[] = alerts.map((a) => {
    const lost = [...a.items.map((i) => `${i.itemName} -${i.missing}`), ...a.invalid.map((name) => `${name} (conteo inválido)`)];
    return {
      id: `merma-${a.id}`,
      title: `Merma no justificada: ${a.kitId} ${a.kitName}`,
      body: `${lost.join(', ')} · contó ${a.countedBy}, ${formatCheckDate(new Date(a.recordedAt))}`,
      kind: 'admin',
      target: `/kit/${a.kitId}`,
    };
  });
  const critical: AppNotification[] = [];
  const low: AppNotification[] = [];
  const review: AppNotification[] = [];

  for (const kit of kits) {
    const target = `/kit/${kit.id}`;
    if (kit.status === 'critico') {
      critical.push({ id: `critico-${kit.id}`, title: `${kit.id} ${kit.name}: crítico`, body: kit.summary, kind: 'alerta', target });
    } else if (kit.status === 'bajo') {
      low.push({ id: `bajo-${kit.id}`, title: `${kit.id} ${kit.name}: bajo`, body: kit.summary, kind: 'revision', target });
    }

    if (kit.lastCheckAt === undefined) {
      review.push({ id: `revision-${kit.id}`, title: `Revisión pendiente: ${kit.id}`, body: 'Nunca se ha contado', kind: 'revision', target });
    } else {
      const days = Math.floor((now - kit.lastCheckAt) / DAY_MS);
      if (days >= reviewEveryDays) {
        review.push({
          id: `revision-${kit.id}`,
          title: `Revisión pendiente: ${kit.id}`,
          body: `Han pasado ${days} días desde su último conteo`,
          kind: 'revision',
          target,
        });
      }
    }
  }

  const sync: AppNotification[] = [];
  if (discarded > 0) {
    sync.push({ id: 'sync-discarded', title: 'Error de sincronización', body: `${discarded} registro(s) no se subieron`, kind: 'sync', target: '/sync' });
  }
  if (pending > 0) {
    sync.push({ id: 'sync-pending', title: 'Registros sin subir', body: `${pending} esperando señal`, kind: 'sync', target: '/sync' });
  }

  return [...shrinkage, ...critical, ...low, ...review, ...sync];
}

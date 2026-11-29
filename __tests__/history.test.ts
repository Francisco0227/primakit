// "Mi historial" (M8): the user's own records from the server plus the ones still waiting in the outbox.
import { createMemoryKitRepository } from '@/repositories/memoryKitRepository';
import type { PendingRecord } from '@/services/outbox';
import { pendingToHistory, toHistoryEntries } from '@/utils/historyEntries';

const ana = { uid: 'ana', name: 'Ana' };
const luis = { uid: 'luis', name: 'Luis' };

function repo() {
  let minute = 0;
  return createMemoryKitRepository(
    {
      kits: [{ id: 'B01', name: 'Las Planillas', location: '', active: true }],
      kitItems: [{ kitId: 'B01', itemId: 'gasa', itemName: 'Gasa', expectedQty: 20, minQty: 15 }],
    },
    () => new Date(2026, 9, 12, 10, minute++),
  );
}

describe('Mi historial', () => {
  test('shows only my own records, newest first', async () => {
    const r = repo();
    await r.saveMovement({ kitId: 'B01', itemName: 'Gasa', type: 'uso', quantity: 2 }, ana);
    await r.saveCheck({ kitId: 'B01', counts: [] }, ana);
    await r.saveMovement({ kitId: 'B01', itemName: 'Gasa', type: 'uso', quantity: 9 }, luis);
    const rows = toHistoryEntries(await r.listMyHistory('ana'));
    expect(rows.map((h) => h.action)).toEqual(['Conteo', 'Uso · Gasa ×2']);
    expect(rows[1]).toMatchObject({ date: '12 oct, 10:00', kitId: 'B01', type: 'uso' });
  });

  test('records waiting in the outbox appear marked as pending', () => {
    const pending: PendingRecord[] = [
      { id: 'p1', collection: 'movements', data: { userId: 'ana', kitId: 'B02', itemName: 'Agua', type: 'reposicion', quantity: 3 }, recordedAt: 2 },
      { id: 'p2', collection: 'reports', data: { userId: 'ana', kitId: 'B05' }, recordedAt: 1 },
    ];
    const rows = toHistoryEntries([], pendingToHistory(pending, 'ana'));
    expect(rows.map((h) => [h.action, h.pending])).toEqual([
      ['Reposición · Agua ×3', true],
      ['Reporte', true],
    ]);
  });

  test('someone else’s pending records on this phone are not shown', () => {
    const pending: PendingRecord[] = [{ id: 'p1', collection: 'inventoryChecks', data: { userId: 'luis', kitId: 'B01' }, recordedAt: 1 }];
    expect(pendingToHistory(pending, 'ana')).toEqual([]);
  });

  test('a record that was already uploaded appears once', () => {
    const server = [{ id: 'x1', type: 'conteo' as const, kitId: 'B01', recordedAt: 5 }];
    const pending = [{ ...server[0], pending: true }];
    const rows = toHistoryEntries(server, pending);
    expect(rows).toHaveLength(1);
    expect(rows[0].pending).toBeUndefined();
  });
});

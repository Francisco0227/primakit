import { createMemoryKitRepository, type MemoryData } from '@/repositories/memoryKitRepository';
import type { CheckCount } from '@/repositories/KitRepository';
import { formatCheckDate } from '@/utils/summarizeKit';

const OCT_12 = new Date(2026, 9, 12, 10, 40);
const ana = { uid: 'ana', name: 'Ana' };

/** Two active kits and one retired, each with two supplies. */
function sampleData(): MemoryData {
  return {
    kits: [
      { id: 'B01', name: 'Las Planillas', location: '20.68, 103.56', active: true },
      { id: 'B02', name: 'Cerro Colli', location: '20.67, 103.55', active: true },
      { id: 'B09', name: 'Retirado', location: '', active: false },
    ],
    kitItems: ['B01', 'B02'].flatMap((kitId) => [
      { kitId, itemId: 'gasa', itemName: 'Gasa', expectedQty: 20, minQty: 15 },
      { kitId, itemId: 'guantes', itemName: 'Guantes', expectedQty: 10, minQty: 2 },
    ]),
  };
}

/** A count of both supplies; `expired` marks the gauze as expired or damaged. */
function count(gasa: number, guantes: number, expired = false): CheckCount[] {
  return [
    { itemId: 'gasa', itemName: 'Gasa', foundQty: gasa, expiredOrDamaged: expired },
    { itemId: 'guantes', itemName: 'Guantes', foundQty: guantes, expiredOrDamaged: false },
  ];
}

// The data layer the screens use, tested with its in-memory version: kit status comes from the latest count.
describe('KitRepository (memory version)', () => {
  test('lists only active kits', async () => {
    const repo = createMemoryKitRepository(sampleData());
    const kits = await repo.listKits();
    expect(kits.map((k) => k.id)).toEqual(['B01', 'B02']);
  });

  test('a kit that was never counted is "sin revisar" and assumes the expected quantities', async () => {
    const repo = createMemoryKitRepository(sampleData());
    const result = await repo.getKit('B01');
    expect(result?.kit.status).toBe('sin_revisar');
    expect(result?.items.map((i) => i.current)).toEqual([20, 10]);
  });

  test('an unknown or retired kit is not found', async () => {
    const repo = createMemoryKitRepository(sampleData());
    expect(await repo.getKit('B99')).toBeUndefined();
    expect(await repo.getKit('B09')).toBeUndefined();
  });

  test('after a full count the kit is "completo" with who and when', async () => {
    const repo = createMemoryKitRepository(sampleData(), () => OCT_12);
    await repo.saveCheck({ kitId: 'B01', counts: count(20, 10) }, ana);
    const result = await repo.getKit('B01');
    expect(result?.kit).toMatchObject({ status: 'completo', lastCheck: '12 oct, 10:40', lastCheckBy: 'Ana' });
  });

  test('a count below the minimum makes the kit "bajo" and updates the current quantity', async () => {
    const repo = createMemoryKitRepository(sampleData());
    await repo.saveCheck({ kitId: 'B02', counts: count(12, 10) }, ana);
    const result = await repo.getKit('B02');
    expect(result?.kit.status).toBe('bajo');
    expect(result?.kit.summary).toBe('Bajo · 1 insumos bajo mínimo');
    expect(result?.items[0].current).toBe(12);
  });

  test('an expired or damaged supply makes the kit "critico"', async () => {
    const repo = createMemoryKitRepository(sampleData());
    await repo.saveCheck({ kitId: 'B01', counts: count(20, 10, true) }, ana);
    expect((await repo.getKit('B01'))?.kit.status).toBe('critico');
  });

  test('only the latest count matters', async () => {
    let day = 1;
    const repo = createMemoryKitRepository(sampleData(), () => new Date(2026, 9, day++));
    await repo.saveCheck({ kitId: 'B01', counts: count(5, 10) }, ana);
    await repo.saveCheck({ kitId: 'B01', counts: count(20, 10) }, ana);
    expect((await repo.getKit('B01'))?.kit.status).toBe('completo');
  });

  test('a corrupted count read from the database does not crash: the kit is flagged for review', async () => {
    const data = sampleData();
    data.checks = [{ kitId: 'B01', userName: 'Intruso', createdAt: OCT_12, counts: count(-5, 10) }];
    const repo = createMemoryKitRepository(data);
    const result = await repo.getKit('B01');
    expect(result?.kit).toMatchObject({ status: 'critico', summary: 'Conteo inválido · revisar' });
  });

  test('movements and reports are saved with the author uid', async () => {
    const repo = createMemoryKitRepository(sampleData());
    await repo.saveMovement({ kitId: 'B01', itemName: 'Gasa', type: 'uso', quantity: 2, frap: 'FRAP-1' }, ana);
    await repo.saveReport({ kitId: 'B01', type: 'Otro', description: 'Caja mojada' }, ana);
    expect(repo.saved.movements[0]).toMatchObject({ userId: 'ana', quantity: 2 });
    expect(repo.saved.reports[0]).toMatchObject({ userId: 'ana', description: 'Caja mojada' });
  });
});

// The date shown as "Última revisión".
describe('formatCheckDate', () => {
  test.each([
    [new Date(2026, 9, 12, 10, 40), '12 oct, 10:40'],
    [new Date(2026, 0, 3, 8, 5), '3 ene, 08:05'],
  ])('%s -> %s', (date, expected) => {
    expect(formatCheckDate(date)).toBe(expected);
  });
});

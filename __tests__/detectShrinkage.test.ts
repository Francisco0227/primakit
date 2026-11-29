// Shrinkage ("merma no justificada"): units that disappeared between two counts without a registered use.
// scripts/alerts.mjs runs this function to write the admin's alerts.
import { detectShrinkage, type MovementSnapshot } from '@/utils/detectShrinkage';

const OCT_1 = new Date(2026, 9, 1).getTime();
const OCT_5 = new Date(2026, 9, 5).getTime();
const OCT_12 = new Date(2026, 9, 12).getTime();

/** A count with gauze and gloves at a given time. */
const count = (recordedAt: number, gasa: unknown, guantes: unknown = 10) => ({
  recordedAt,
  counts: [
    { itemName: 'Gasa', foundQty: gasa },
    { itemName: 'Guantes', foundQty: guantes },
  ],
});

/** A use or restock of gauze (by default on Oct 5, between the two counts). */
const move = (type: 'uso' | 'reposicion', quantity: number, recordedAt = OCT_5, itemName = 'Gasa'): MovementSnapshot => ({
  itemName,
  type,
  quantity,
  recordedAt,
});

describe('detectShrinkage (merma no justificada)', () => {
  test('nothing missing: no shrinkage', () => {
    expect(detectShrinkage(count(OCT_1, 20), count(OCT_12, 20), [])).toEqual({ items: [], invalid: [] });
  });

  test('units used and registered are not shrinkage', () => {
    const result = detectShrinkage(count(OCT_1, 20), count(OCT_12, 18), [move('uso', 2)]);
    expect(result.items).toEqual([]);
  });

  test('units missing without a registered use are shrinkage', () => {
    const result = detectShrinkage(count(OCT_1, 20), count(OCT_12, 12), [move('uso', 2)]);
    expect(result.items).toEqual([{ itemName: 'Gasa', expected: 18, found: 12, missing: 6 }]);
  });

  test('a restock in between raises what is expected', () => {
    const result = detectShrinkage(count(OCT_1, 5), count(OCT_12, 10), [move('reposicion', 10)]);
    expect(result.items).toEqual([{ itemName: 'Gasa', expected: 15, found: 10, missing: 5 }]);
  });

  test('movements outside the two counts are ignored', () => {
    const before = move('uso', 5, OCT_1 - 1);
    const after = move('uso', 5, OCT_12 + 1);
    const result = detectShrinkage(count(OCT_1, 20), count(OCT_12, 15), [before, after]);
    expect(result.items[0]).toMatchObject({ expected: 20, missing: 5 });
  });

  test('a supply missing from the new count counts as 0 found', () => {
    const current = { recordedAt: OCT_12, counts: [{ itemName: 'Guantes', foundQty: 10 }] };
    const result = detectShrinkage(count(OCT_1, 20), current, []);
    expect(result.items).toEqual([{ itemName: 'Gasa', expected: 20, found: 0, missing: 20 }]);
  });

  test('more found than expected is not shrinkage', () => {
    expect(detectShrinkage(count(OCT_1, 10), count(OCT_12, 12), []).items).toEqual([]);
  });

  test('registering more uses than there were does not create negative expectations', () => {
    const result = detectShrinkage(count(OCT_1, 3), count(OCT_12, 0), [move('uso', 10)]);
    expect(result.items).toEqual([]);
  });

  test.each([[-5], [2.5], ['20'], [null]])('a tampered count (%p) is reported as invalid, not hidden', (bad) => {
    const result = detectShrinkage(count(OCT_1, 20), count(OCT_12, bad), []);
    expect(result.invalid).toEqual(['Gasa']);
  });

  test('several supplies are checked independently', () => {
    const result = detectShrinkage(count(OCT_1, 20, 10), count(OCT_12, 18, 1), [move('uso', 2)]);
    expect(result.items).toEqual([{ itemName: 'Guantes', expected: 10, found: 1, missing: 9 }]);
  });
});

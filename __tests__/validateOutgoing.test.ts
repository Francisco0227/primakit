// Last check on the phone before a record enters the outbox. Same limits as firestore.rules.
import { validateOutgoing } from '@/utils/validateOutgoing';

const NOW = Date.now();
const use = { userId: 'ana', kitId: 'B01', itemName: 'Gasa', type: 'uso', quantity: 2 };
const counts = [{ itemId: 'gasa', itemName: 'Gasa', foundQty: 20, expiredOrDamaged: false }];
const check = { userId: 'ana', userName: 'Ana', kitId: 'B01', counts };
const report = { userId: 'ana', kitId: 'B01', type: 'Otro', description: 'Caja mojada' };

describe('validateOutgoing (last check before the outbox)', () => {
  test.each([
    ['a use', 'movements', use],
    ['a use with FRAP and note', 'movements', { ...use, frap: 'FRAP-2026-0412', note: 'Accidente' }],
    ['a restock with expiry', 'movements', { ...use, type: 'reposicion', expiry: '08/2027' }],
    ['a count', 'inventoryChecks', check],
    ['a report', 'reports', report],
  ] as const)('%s is valid', (_, collection, data) => {
    expect(validateOutgoing(collection, data, NOW)).toEqual([]);
  });

  test.each([
    ['quantity 0', { ...use, quantity: 0 }, 'invalid_quantity'],
    ['quantity 101', { ...use, quantity: 101 }, 'invalid_quantity'],
    ['an unknown type', { ...use, type: 'regalo' }, 'invalid_type'],
    ['an extra field (mass assignment)', { ...use, role: 'administrador' }, 'unknown_field'],
    ['an empty supply', { ...use, itemName: '  ' }, 'invalid_item'],
    ['a 600-character note', { ...use, note: 'x'.repeat(600) }, 'invalid_note'],
    ['a 50-character FRAP', { ...use, frap: 'F'.repeat(50) }, 'invalid_frap'],
    ['a long expiry', { ...use, expiry: '08/2027 y más' }, 'invalid_expiry'],
  ])('a movement with %s is rejected', (_, data, error) => {
    expect(validateOutgoing('movements', data, NOW)).toContain(error);
  });

  test.each([
    ['a negative count', [{ ...counts[0], foundQty: -1 }]],
    ['a count over 100', [{ ...counts[0], foundQty: 101 }]],
    ['a count that is text', [{ ...counts[0], foundQty: '20' }]],
    ['more than 100 supplies', Array(101).fill(counts[0])],
  ])('a count with %s is rejected', (_, bad) => {
    expect(validateOutgoing('inventoryChecks', { ...check, counts: bad }, NOW)).toContain('invalid_counts');
  });

  test('an empty or huge report is rejected', () => {
    expect(validateOutgoing('reports', { ...report, description: ' ' }, NOW)).toContain('invalid_description');
    expect(validateOutgoing('reports', { ...report, description: 'x'.repeat(501) }, NOW)).toContain('invalid_description');
    expect(validateOutgoing('reports', { ...report, type: 'x'.repeat(51) }, NOW)).toContain('invalid_report_type');
  });
});

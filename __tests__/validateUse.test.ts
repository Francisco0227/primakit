// "Tomar insumos" (M5): the screen's own check before a use is saved.
import { validateUse } from '@/utils/validateUse';

describe('validateUse', () => {
  test('a valid withdrawal has no errors', () => {
    const errors = validateUse({ quantity: 2, available: 5, reason: 'Caducado', frap: '' });
    expect(errors).toEqual([]);
  });

  test('an accident without a FRAP folio gives frap_missing', () => {
    const errors = validateUse({ quantity: 1, available: 5, reason: 'Accidente', frap: '   ' });
    expect(errors).toEqual(['frap_missing']);
  });

  test('taking more than is available gives too_many', () => {
    const errors = validateUse({ quantity: 6, available: 5, reason: 'Caducado', frap: '' });
    expect(errors).toEqual(['too_many']);
  });

  test('taking exactly what is available is valid', () => {
    const errors = validateUse({ quantity: 5, available: 5, reason: 'Caducado', frap: '' });
    expect(errors).toEqual([]);
  });

  test.each([0, -1, 1.5])('quantity %p gives invalid_quantity', (quantity) => {
    const errors = validateUse({ quantity, available: 5, reason: 'Caducado', frap: '' });
    expect(errors).toEqual(['invalid_quantity']);
  });

  test('reports an invalid quantity and a missing FRAP at the same time', () => {
    const errors = validateUse({ quantity: 0, available: 5, reason: 'Accidente', frap: '' });
    expect(errors).toEqual(['invalid_quantity', 'frap_missing']);
  });
});
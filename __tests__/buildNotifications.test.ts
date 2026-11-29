// "Notificaciones" (M10): which notices the phone shows, and in which order, from data it already has.
import type { Kit } from '@/types';
import { buildNotifications } from '@/utils/buildNotifications';

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date(2026, 10, 28, 12, 0).getTime();

function kit(id: string, overrides: Partial<Kit> = {}): Kit {
  return { id, name: `Kit ${id}`, location: '', status: 'completo', summary: 'Completo', lastCheckAt: NOW - DAY, ...overrides };
}

/** Nothing pending or discarded in the outbox. */
const quiet = { pending: 0, discarded: 0, now: NOW };

describe('buildNotifications', () => {
  test('complete kits counted recently and nothing pending: no notices', () => {
    expect(buildNotifications({ kits: [kit('B01'), kit('B05')], ...quiet })).toEqual([]);
  });

  test('a critical kit gives an alert that opens the kit', () => {
    const [n] = buildNotifications({ kits: [kit('B03', { status: 'critico', summary: 'Caducado o dañado' })], ...quiet });
    expect(n).toMatchObject({ kind: 'alerta', body: 'Caducado o dañado', target: '/kit/B03' });
  });

  test('a kit that was never counted needs a review', () => {
    const [n] = buildNotifications({ kits: [kit('B04', { status: 'sin_revisar', lastCheckAt: undefined })], ...quiet });
    expect(n).toMatchObject({ title: 'Revisión pendiente: B04', body: 'Nunca se ha contado' });
  });

  test.each([
    [14, 0],
    [15, 1],
    [40, 1],
  ])('a kit counted %i days ago gives %i review notices', (days, expected) => {
    const result = buildNotifications({ kits: [kit('B01', { lastCheckAt: NOW - days * DAY })], ...quiet });
    expect(result).toHaveLength(expected);
  });

  test('the admin can change how often kits must be reviewed', () => {
    const result = buildNotifications({ kits: [kit('B01', { lastCheckAt: NOW - 8 * DAY })], ...quiet, reviewEveryDays: 7 });
    expect(result[0].body).toBe('Han pasado 8 días desde su último conteo');
  });

  test('sync problems point to the Sincronización screen', () => {
    const result = buildNotifications({ kits: [], pending: 2, discarded: 1, now: NOW });
    expect(result.map((n) => [n.body, n.target])).toEqual([
      ['1 registro(s) no se subieron', '/sync'],
      ['2 esperando señal', '/sync'],
    ]);
  });

  test('the admin sees shrinkage alerts first, with what is missing and who counted', () => {
    const alert = {
      id: 'a1',
      kitId: 'B02',
      kitName: 'Cerro Colli',
      countedBy: 'María',
      recordedAt: new Date(2026, 9, 12, 10, 40).getTime(),
      items: [{ itemName: 'Gasa', expected: 18, found: 12, missing: 6 }],
      invalid: ['Guantes'],
    };
    const result = buildNotifications({ kits: [kit('B03', { status: 'critico' })], ...quiet, alerts: [alert] });
    expect(result[0]).toMatchObject({
      kind: 'admin',
      title: 'Merma no justificada: B02 Cerro Colli',
      body: 'Gasa -6, Guantes (conteo inválido) · contó María, 12 oct, 10:40',
    });
    expect(result[1].id).toBe('critico-B03');
  });

  test('the most urgent notices come first', () => {
    const result = buildNotifications({
      kits: [
        kit('B04', { status: 'sin_revisar', lastCheckAt: undefined }),
        kit('B02', { status: 'bajo', summary: 'Bajo' }),
        kit('B03', { status: 'critico', summary: 'Caducado' }),
      ],
      pending: 1,
      discarded: 0,
      now: NOW,
    });
    expect(result.map((n) => n.id)).toEqual(['critico-B03', 'bajo-B02', 'revision-B04', 'sync-pending']);
  });
});

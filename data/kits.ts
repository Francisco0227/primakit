/**
 * Demo data: the 5 sample kits and the last count of each one, so the app is not empty in the demo.
 * `npm run seed` writes them to Firestore; from there the admin edits them. The app never reads this file.
 */
export interface SampleKit {
  id: string;
  name: string;
  location: string;
  /** Sample count. Supplies not listed in `found` were counted complete. */
  lastCheck?: {
    by: string;
    date: string;
    found?: Record<string, number>;
    damaged?: string[];
  };
}

export const SAMPLE_KITS: SampleKit[] = [
  { id: 'B01', name: 'Las Planillas', location: '20.6801, 103.5602', lastCheck: { by: 'Luis', date: '2026-10-10T09:00:00' } },
  {
    id: 'B02',
    name: 'Cerro Colli',
    location: '20.6712, 103.5521',
    lastCheck: { by: 'María', date: '2026-10-12T10:40:00', found: { Gasa: 12, Guantes: 1 } },
  },
  {
    id: 'B03',
    name: 'Río Caliente',
    location: '20.6650, 103.5480',
    lastCheck: { by: 'María', date: '2026-10-12T10:40:00', found: { Agua: 0 }, damaged: ['Desinfectante'] },
  },
  { id: 'B04', name: 'El Pedernal', location: '20.6590, 103.5390' },
  { id: 'B05', name: 'Mesa Bola', location: '20.6733, 103.5655', lastCheck: { by: 'Juan', date: '2026-10-13T08:15:00' } },
];

/**
 * Older demo records for B02, so `npm run alerts` has something to find: a full count on Oct 1,
 * one registered use of 2 gauzes, and then the Oct 12 count above with gauzes and gloves missing.
 */
export const SAMPLE_HISTORY = {
  kitId: 'B02',
  previousCheck: { by: 'Luis', date: '2026-10-01T09:00:00' },
  uses: [{ itemName: 'Gasa', quantity: 2, date: '2026-10-05T12:00:00' }],
};

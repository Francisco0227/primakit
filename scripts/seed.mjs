/** Loads the supply catalog and the kits into Firestore. Safe to re-run: fixed ids overwrite with the same data. */
import { PRIMAKIT_INVENTORY } from '../constants/inventory.ts';
import { adminDb } from './admin.mjs';

// The 5 kits used by the app's sample data. The other 6 of the 11 are pending their official names.
const KITS = [
  { id: 'B01', name: 'Las Planillas', location: '20.6801, 103.5602' },
  { id: 'B02', name: 'Cerro Colli', location: '20.6712, 103.5521' },
  { id: 'B03', name: 'Río Caliente', location: '20.6650, 103.5480' },
  { id: 'B04', name: 'El Pedernal', location: '20.6590, 103.5390' },
  { id: 'B05', name: 'Mesa Bola', location: '20.6733, 103.5655' },
];
const DEFAULT_MAX_COUNT = 100;

/** "Jabón quirúrgico" -> "jabon-quirurgico" */
function slug(text) {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/\s+/g, '-');
}

const db = adminDb();
const batch = db.batch();

for (const item of PRIMAKIT_INVENTORY) {
  batch.set(db.doc(`items/${slug(item.name)}`), { name: item.name, active: true });
}
for (const kit of KITS) {
  batch.set(db.doc(`kits/${kit.id}`), { name: kit.name, location: kit.location, maxCount: DEFAULT_MAX_COUNT, active: true });
  for (const item of PRIMAKIT_INVENTORY) {
    const itemId = slug(item.name);
    batch.set(db.doc(`kitItems/${kit.id}_${itemId}`), {
      kitId: kit.id,
      itemId,
      itemName: item.name,
      expectedQty: item.expectedQty,
      minQty: item.minQty,
    });
  }
}

await batch.commit();
console.log(`Seeded ${PRIMAKIT_INVENTORY.length} items, ${KITS.length} kits and ${KITS.length * PRIMAKIT_INVENTORY.length} kit items.`);
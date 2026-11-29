/** Loads the supply catalog, the sample kits and their sample counts into Firestore. Safe to re-run: fixed ids overwrite with the same data. */
import { Timestamp } from 'firebase-admin/firestore';
import { PRIMAKIT_INVENTORY } from '../constants/inventory.ts';
import { SAMPLE_KITS } from '../data/kits.ts';
import { adminDb } from './admin.mjs';

// The 5 sample kits live in data/kits.ts. The other 6 of the 11 are pending their official names.
const DEFAULT_MAX_COUNT = 100;

/** "Jabón quirúrgico" -> "jabon-quirurgico" */
function slug(text) {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim().replace(/\s+/g, '-');
}

const db = adminDb();
const batch = db.batch();
let checks = 0;

for (const item of PRIMAKIT_INVENTORY) {
  batch.set(db.doc(`items/${slug(item.name)}`), { name: item.name, active: true });
}
for (const kit of SAMPLE_KITS) {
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
  // A sample count, so the demo shows every traffic-light color. A real count from the app replaces it as the latest.
  if (kit.lastCheck) {
    const { by, date, found = {}, damaged = [] } = kit.lastCheck;
    batch.set(db.doc(`inventoryChecks/demo-${kit.id}`), {
      userId: 'demo',
      userName: by,
      kitId: kit.id,
      counts: PRIMAKIT_INVENTORY.map((item) => ({
        itemId: slug(item.name),
        itemName: item.name,
        foundQty: found[item.name] ?? item.expectedQty,
        expiredOrDamaged: damaged.includes(item.name),
      })),
      createdAt: Timestamp.fromDate(new Date(date)),
      recordedAt: Timestamp.fromDate(new Date(date)),
      note: 'Conteo de ejemplo para la demo',
    });
    checks++;
  }
}

await batch.commit();
console.log(
  `Seeded ${PRIMAKIT_INVENTORY.length} items, ${SAMPLE_KITS.length} kits, ${SAMPLE_KITS.length * PRIMAKIT_INVENTORY.length} kit items and ${checks} sample counts.`,
);

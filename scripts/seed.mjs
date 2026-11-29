/**
 * Loads the supply catalog, the sample kits, their sample counts and a little history into Firestore.
 * Safe to re-run: fixed ids overwrite with the same data. Usage: npm run seed
 */
import { Timestamp } from 'firebase-admin/firestore';
import { PRIMAKIT_INVENTORY } from '../constants/inventory.ts';
import { SAMPLE_HISTORY, SAMPLE_KITS } from '../data/kits.ts';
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

// Older history for one kit, so `npm run alerts` can show a shrinkage alert in the demo.
const { kitId, previousCheck, uses } = SAMPLE_HISTORY;
const previousAt = Timestamp.fromDate(new Date(previousCheck.date));
batch.set(db.doc(`inventoryChecks/demo-${kitId}-prev`), {
  userId: 'demo',
  userName: previousCheck.by,
  kitId,
  counts: PRIMAKIT_INVENTORY.map((item) => ({ itemId: slug(item.name), itemName: item.name, foundQty: item.expectedQty, expiredOrDamaged: false })),
  createdAt: previousAt,
  recordedAt: previousAt,
  note: 'Conteo de ejemplo para la demo',
});
checks++;
uses.forEach((use, i) => {
  const at = Timestamp.fromDate(new Date(use.date));
  batch.set(db.doc(`movements/demo-${kitId}-use${i + 1}`), {
    userId: 'demo',
    kitId,
    itemName: use.itemName,
    type: 'uso',
    quantity: use.quantity,
    createdAt: at,
    recordedAt: at,
    note: 'Uso de ejemplo para la demo',
  });
});

await batch.commit();
console.log(
  `Seeded ${PRIMAKIT_INVENTORY.length} items, ${SAMPLE_KITS.length} kits, ${SAMPLE_KITS.length * PRIMAKIT_INVENTORY.length} kit items, ${checks} sample counts and ${uses.length} sample uses.`,
);

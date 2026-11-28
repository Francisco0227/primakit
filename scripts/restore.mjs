/**
 * Restores a backup file without overwriting anything: a document that still exists is skipped,
 * so restore can only bring back what was deleted. Usage: npm run restore -- backups/backup-....json
 */
import { readFileSync } from 'node:fs';
import { Timestamp } from 'firebase-admin/firestore';
import { adminDb } from './admin.mjs';

const file = process.argv[2];
if (!file) {
  throw new Error('Pass the backup file: npm run restore -- backups/backup-....json');
}
const backup = JSON.parse(readFileSync(file, 'utf8'), (_key, value) =>
  value && typeof value === 'object' && '__timestamp' in value ? Timestamp.fromDate(new Date(value.__timestamp)) : value,
);

const db = adminDb();
let restored = 0;
let skipped = 0;

for (const [collection, docs] of Object.entries(backup)) {
  for (const [id, data] of Object.entries(docs)) {
    try {
      await db.doc(`${collection}/${id}`).create(data);
      restored += 1;
    } catch (error) {
      if (error.code !== 6) throw error; // 6 = ALREADY_EXISTS
      skipped += 1;
    }
  }
}
console.log(`Restored ${restored} documents, skipped ${skipped} that already existed.`);
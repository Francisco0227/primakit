/** Free backup: copies every collection into backups/backup-<date>.json (git-ignored: it holds user data). */
import { mkdirSync, writeFileSync } from 'node:fs';
import { Timestamp } from 'firebase-admin/firestore';
import { adminDb, COLLECTIONS } from './admin.mjs';

const db = adminDb();
const backup = {};
let total = 0;

for (const name of COLLECTIONS) {
  const snapshot = await db.collection(name).get();
  backup[name] = {};
  for (const doc of snapshot.docs) {
    // Timestamps are tagged so restore can turn them back into Firestore timestamps.
    backup[name][doc.id] = JSON.parse(
      JSON.stringify(doc.data(), (_key, value) =>
        value instanceof Timestamp ? { __timestamp: value.toDate().toISOString() } : value,
      ),
    );
  }
  total += snapshot.size;
}

mkdirSync('backups', { recursive: true });
const file = `backups/backup-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
writeFileSync(file, JSON.stringify(backup, null, 2));
console.log(`Saved ${total} documents to ${file}`);
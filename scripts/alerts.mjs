/**
 * Simulated Cloud Function (Spark plan has none): the admin runs it on their computer to look for
 * "merma no justificada" between consecutive counts and write it to /alerts, which only the admin can read.
 * It runs here, on a trusted machine, so a phone cannot skip or fake an alert. Safe to re-run: each alert
 * has a fixed id and is created only once. Usage: npm run alerts
 */
import { FieldValue } from 'firebase-admin/firestore';
import { detectShrinkage } from '../utils/detectShrinkage.ts';
import { adminDb } from './admin.mjs';

const CHECKS_PER_KIT = 20;
const ALREADY_EXISTS = 6;

const db = adminDb();
const millis = (timestamp) => timestamp?.toMillis?.() ?? 0;
let created = 0;
let skipped = 0;

const kits = await db.collection('kits').where('active', '==', true).get();
for (const kit of kits.docs) {
  const checksSnap = await db
    .collection('inventoryChecks')
    .where('kitId', '==', kit.id)
    .orderBy('recordedAt', 'desc')
    .limit(CHECKS_PER_KIT)
    .get();
  const checks = checksSnap.docs.reverse(); // oldest first
  const movements = (await db.collection('movements').where('kitId', '==', kit.id).get()).docs.map((d) => ({
    ...d.data(),
    recordedAt: millis(d.data().recordedAt),
  }));

  for (let i = 1; i < checks.length; i++) {
    const previous = checks[i - 1].data();
    const current = checks[i].data();
    const result = detectShrinkage(
      { recordedAt: millis(previous.recordedAt), counts: previous.counts ?? [] },
      { recordedAt: millis(current.recordedAt), counts: current.counts ?? [] },
      movements,
    );
    if (result.items.length === 0 && result.invalid.length === 0) continue;

    try {
      await db.doc(`alerts/merma_${checks[i].id}`).create({
        type: 'merma',
        kitId: kit.id,
        kitName: kit.data().name,
        checkId: checks[i].id,
        previousCheckId: checks[i - 1].id,
        countedBy: current.userName ?? '',
        recordedAt: current.recordedAt,
        items: result.items,
        invalid: result.invalid,
        status: 'abierta',
        createdAt: FieldValue.serverTimestamp(),
      });
      created++;
      const missing = result.items.map((m) => `${m.itemName} -${m.missing}`).join(', ');
      console.log(`ALERT ${kit.id}: ${missing}${result.invalid.length ? ` | invalid: ${result.invalid.join(', ')}` : ''}`);
    } catch (error) {
      if (error.code !== ALREADY_EXISTS) throw error;
      skipped++;
    }
  }
}

// Leaves a trace of every run; the app cannot write or delete the audit log.
await db.collection('auditLogs').add({ action: 'alerts-run', created, skipped, at: FieldValue.serverTimestamp() });
console.log(`Checked ${kits.size} kits: ${created} new alerts, ${skipped} already existed.`);

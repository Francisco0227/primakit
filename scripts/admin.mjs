/** Shared Admin SDK setup for the maintenance scripts. Uses the emulator when FIRESTORE_EMULATOR_HOST is set. */
import { readFileSync } from 'node:fs';
import { cert, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

export const COLLECTIONS = ['kits', 'items', 'kitItems', 'movements', 'inventoryChecks', 'reports', 'users', 'alerts', 'auditLogs'];

export function adminDb() {
  if (process.env.FIRESTORE_EMULATOR_HOST) {
    initializeApp({ projectId: 'demo-primakit' });
    console.log(`Target: emulator (${process.env.FIRESTORE_EMULATOR_HOST})`);
  } else {
    const keyPath = process.env.PRIMAKIT_SERVICE_ACCOUNT;
    if (!keyPath) {
      throw new Error('Set PRIMAKIT_SERVICE_ACCOUNT in .env to the path of the service account key (outside the repo).');
    }
    const key = JSON.parse(readFileSync(keyPath, 'utf8'));
    initializeApp({ credential: cert(key) });
    console.log(`Target: REAL project ${key.project_id}`);
  }
  return getFirestore();
}
// Security Rules, run on the Firestore emulator: how records (uses, restocks, counts, reports) are written and read.
import { readFileSync } from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';

let testEnv: RulesTestEnvironment;

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: 'demo-primakit',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
});

beforeEach(async () => {
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), 'kits/B01'), { name: 'Las Planillas' });
    await setDoc(doc(context.firestore(), 'users/ana'), { email: 'ana@correo.com', name: 'Ana', role: 'paramedico', active: true });
    await setDoc(doc(context.firestore(), 'users/luis'), { email: 'luis@correo.com', name: 'Luis', role: 'paramedico', active: true });
  });
});

afterAll(async () => {
  await testEnv.cleanup();
});

/** Firestore as seen by a signed-in user with this uid. */
function asUser(uid: string) {
  return testEnv.authenticatedContext(uid).firestore();
}

/** A valid count by Ana; `overrides` changes fields to try invalid ones. */
function check(overrides: Record<string, unknown> = {}) {
  const counts = [{ itemId: 'gasa', itemName: 'Gasa', foundQty: 20, expiredOrDamaged: false }];
  return { userId: 'ana', userName: 'Ana', kitId: 'B01', counts, createdAt: serverTimestamp(), recordedAt: Timestamp.now(), ...overrides };
}

/** A valid use by Ana; `overrides` changes fields to try invalid ones. */
function movement(overrides: Record<string, unknown> = {}) {
  return { userId: 'ana', kitId: 'B01', itemName: 'Gasa', type: 'uso', quantity: 2, createdAt: serverTimestamp(), recordedAt: Timestamp.now(), ...overrides };
}

// The catalog is read-only for the team.
describe('Catalog and kits', () => {
  test('a signed-in user can read a kit', async () => {
    await assertSucceeds(getDoc(doc(asUser('ana'), 'kits/B01')));
  });

  test('a signed-in user cannot change a kit', async () => {
    await assertFails(setDoc(doc(asUser('ana'), 'kits/B01'), { name: 'Hackeado' }));
  });
});

// Uses and restocks: only created, by their author, with valid fields; never edited or deleted.
describe('Movements are append-only (R4)', () => {
  test('a user can create a valid movement of their own', async () => {
    await assertSucceeds(setDoc(doc(asUser('ana'), 'movements/m1'), movement()));
  });

  test('a user cannot create a movement in the name of someone else', async () => {
    await assertFails(setDoc(doc(asUser('ana'), 'movements/m1'), movement({ userId: 'luis' })));
  });

  test('a movement cannot be edited, deleted or sent again with the same id', async () => {
    const db = asUser('ana');
    await assertSucceeds(setDoc(doc(db, 'movements/m1'), movement()));
    await assertFails(updateDoc(doc(db, 'movements/m1'), { quantity: 1 }));
    await assertFails(deleteDoc(doc(db, 'movements/m1')));
    await assertFails(setDoc(doc(db, 'movements/m1'), movement()));
  });

  test('a user can read their own movements but not someone else’s', async () => {
    await assertSucceeds(setDoc(doc(asUser('ana'), 'movements/m1'), movement()));
    await assertSucceeds(getDoc(doc(asUser('ana'), 'movements/m1')));
    await assertFails(getDoc(doc(asUser('luis'), 'movements/m1')));
  });

  test.each([
    ['a negative quantity', { quantity: -1 }],
    ['a decimal quantity', { quantity: 2.5 }],
    ['text where a number goes', { quantity: '5' }],
    ['a quantity above the maximum', { quantity: 101 }],
    ['an unknown type', { type: 'borrar' }],
    ['an extra field such as a role', { role: 'administrador' }],
    ['a date chosen by the phone', { createdAt: new Date('2020-01-01') }],
    ['a note that is too long', { note: 'a'.repeat(501) }],
  ])('rejects %s', async (_label, overrides) => {
    await assertFails(setDoc(doc(asUser('ana'), 'movements/m1'), movement(overrides)));
  });

  test('Mi historial can list my own movements, but not everyone’s', async () => {
    const db = asUser('ana');
    await assertSucceeds(setDoc(doc(db, 'movements/m1'), movement()));
    await assertSucceeds(getDocs(query(collection(db, 'movements'), where('userId', '==', 'ana'))));
    await assertFails(getDocs(query(collection(db, 'movements'), where('userId', '==', 'luis'))));
    await assertFails(getDocs(collection(db, 'movements')));
  });

  test('a note with quotes and SQL is stored as plain text', async () => {
    await assertSucceeds(setDoc(doc(asUser('ana'), 'movements/m1'), movement({ note: `'; DROP TABLE kits; --` })));
  });
});

// Reports and counts follow the same rules, plus the record's real time (recordedAt) and restock fields.
describe('Reports and checks', () => {
  test('a user can create a report but not edit it', async () => {
    const db = asUser('ana');
    const report = { userId: 'ana', kitId: 'B01', type: 'candado', description: 'El candado estaba abierto', createdAt: serverTimestamp(), recordedAt: Timestamp.now() };
    await assertSucceeds(setDoc(doc(db, 'reports/r1'), report));
    await assertFails(updateDoc(doc(db, 'reports/r1'), { description: 'Nada pasó' }));
  });

  test('a user can create an inventory check but not delete it', async () => {
    const db = asUser('ana');
    await assertSucceeds(setDoc(doc(db, 'inventoryChecks/c1'), check()));
    await assertFails(deleteDoc(doc(db, 'inventoryChecks/c1')));
  });

  test('a check cannot be signed with someone else’s name', async () => {
    await assertFails(setDoc(doc(asUser('ana'), 'inventoryChecks/c1'), check({ userName: 'Luis' })));
  });

  test('every active user can read a check, so the whole team sees the kit status', async () => {
    await assertSucceeds(setDoc(doc(asUser('ana'), 'inventoryChecks/c1'), check()));
    await assertSucceeds(getDoc(doc(asUser('luis'), 'inventoryChecks/c1')));
    await assertFails(getDoc(doc(asUser('intruso'), 'inventoryChecks/c1')));
  });

  test('a record saved without signal keeps the time it happened, even if it is uploaded a day later', async () => {
    const yesterday = Timestamp.fromMillis(Date.now() - 24 * 60 * 60 * 1000);
    await assertSucceeds(setDoc(doc(asUser('ana'), 'movements/off1'), movement({ recordedAt: yesterday })));
  });

  test('a record cannot claim to have happened in the future', async () => {
    const inOneHour = Timestamp.fromMillis(Date.now() + 60 * 60 * 1000);
    await assertFails(setDoc(doc(asUser('ana'), 'movements/fut1'), movement({ recordedAt: inOneHour })));
    await assertFails(setDoc(doc(asUser('ana'), 'inventoryChecks/fut1'), check({ recordedAt: inOneHour })));
  });

  test('a restock may carry an expiry date, but not a long text in it', async () => {
    const db = asUser('ana');
    await assertSucceeds(setDoc(doc(db, 'movements/r1'), movement({ type: 'reposicion', expiry: '08/2027' })));
    await assertFails(setDoc(doc(db, 'movements/r2'), movement({ type: 'reposicion', expiry: 'x'.repeat(50) })));
  });
});

// Alerts, the audit log and profiles are written only by the admin scripts (Admin SDK).
describe('Server-only collections', () => {
  test.each(['auditLogs/l1', 'alerts/a1', 'users/ana'])('a client cannot write %s', async (path) => {
    await assertFails(setDoc(doc(asUser('ana'), path), { anything: true }));
  });
});
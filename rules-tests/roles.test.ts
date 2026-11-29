// Security Rules, run on the Firestore emulator: what each role may do (voluntario, paramédico, administrador).
import { readFileSync } from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, serverTimestamp, setDoc, Timestamp, updateDoc } from 'firebase/firestore';

let testEnv: RulesTestEnvironment;

// One profile per role, plus a deactivated one. "intruso" signs in but has no profile at all.
const PROFILES = {
  vol: { email: 'vol@correo.com', name: 'Vol', role: 'voluntario', active: true },
  para: { email: 'para@correo.com', name: 'Para', role: 'paramedico', active: true },
  admin: { email: 'admin@correo.com', name: 'Admin', role: 'administrador', active: true },
  baja: { email: 'baja@correo.com', name: 'Baja', role: 'paramedico', active: false },
};

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: 'demo-primakit',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
});

beforeEach(async () => {
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, 'kits/B01'), { name: 'Las Planillas', location: '20.68, 103.56', maxCount: 100, active: true });
    for (const [uid, profile] of Object.entries(PROFILES)) {
      await setDoc(doc(db, `users/${uid}`), profile);
    }
    await setDoc(doc(db, 'movements/m-para'), { userId: 'para', kitId: 'B01', itemName: 'Gasa', type: 'uso', quantity: 1 });
    await setDoc(doc(db, 'alerts/a1'), { type: 'LOW_STOCK', kitId: 'B01' });
  });
});

afterAll(async () => {
  await testEnv.cleanup();
});

/** Firestore as seen by a signed-in user with this uid. */
function asUser(uid: string) {
  return testEnv.authenticatedContext(uid).firestore();
}

function movement(userId: string, type: string) {
  return { userId, kitId: 'B01', itemName: 'Gasa', type, quantity: 2, createdAt: serverTimestamp(), recordedAt: Timestamp.now() };
}

// Signing in is not enough: an active profile created by the admin is required.
describe('Accounts without an active profile', () => {
  test('a self-registered account with no profile cannot read kits', async () => {
    await assertFails(getDoc(doc(asUser('intruso'), 'kits/B01')));
  });

  test('a deactivated user loses access', async () => {
    await assertFails(getDoc(doc(asUser('baja'), 'kits/B01')));
    await assertFails(setDoc(doc(asUser('baja'), 'movements/m1'), movement('baja', 'uso')));
  });
});

// Ken's permission matrix: who may restock, edit kits and read others' records or alerts.
describe('Role permissions (Ken permission matrix)', () => {
  test('a volunteer can register a use but not a restock', async () => {
    await assertSucceeds(setDoc(doc(asUser('vol'), 'movements/m1'), movement('vol', 'uso')));
    await assertFails(setDoc(doc(asUser('vol'), 'movements/m2'), movement('vol', 'reposicion')));
  });

  test('a paramedic can restock', async () => {
    await assertSucceeds(setDoc(doc(asUser('para'), 'movements/m1'), movement('para', 'reposicion')));
  });

  test('only the admin edits kits, and nobody deletes them', async () => {
    const kit = { name: 'Las Planillas', location: '20.68, 103.56', maxCount: 80, active: true };
    await assertFails(setDoc(doc(asUser('para'), 'kits/B01'), kit));
    await assertSucceeds(setDoc(doc(asUser('admin'), 'kits/B01'), kit));
    await assertFails(deleteDoc(doc(asUser('admin'), 'kits/B01')));
  });

  test('the admin cannot save a threshold above the expected quantity', async () => {
    const kitItem = { kitId: 'B01', itemId: 'gasa', itemName: 'Gasa', expectedQty: 20, minQty: 25 };
    await assertFails(setDoc(doc(asUser('admin'), 'kitItems/B01_gasa'), kitItem));
  });

  test('the admin reads everyone’s movements; a paramedic only their own', async () => {
    await assertSucceeds(getDoc(doc(asUser('admin'), 'movements/m-para')));
    await assertSucceeds(getDoc(doc(asUser('para'), 'movements/m-para')));
    await assertFails(getDoc(doc(asUser('vol'), 'movements/m-para')));
  });

  test('only the admin reads alerts', async () => {
    await assertSucceeds(getDoc(doc(asUser('admin'), 'alerts/a1')));
    await assertFails(getDoc(doc(asUser('para'), 'alerts/a1')));
  });
});

// The role lives in /users and only the admin writes it (R2).
describe('Profiles cannot be self-promoted (R2)', () => {
  test('a user reads their own profile but not someone else’s', async () => {
    await assertSucceeds(getDoc(doc(asUser('vol'), 'users/vol')));
    await assertFails(getDoc(doc(asUser('vol'), 'users/para')));
  });

  test('a user cannot make themselves admin', async () => {
    await assertFails(updateDoc(doc(asUser('vol'), 'users/vol'), { role: 'administrador' }));
    await assertFails(setDoc(doc(asUser('intruso'), 'users/intruso'), { email: 'x@y.com', name: 'X', role: 'administrador', active: true }));
  });

  test('the admin creates and deactivates profiles but cannot delete them', async () => {
    const db = asUser('admin');
    await assertSucceeds(setDoc(doc(db, 'users/nuevo'), { email: 'n@correo.com', name: 'Nuevo', role: 'voluntario', active: true }));
    await assertSucceeds(updateDoc(doc(db, 'users/nuevo'), { active: false }));
    await assertFails(deleteDoc(doc(db, 'users/nuevo')));
  });

  test('the admin cannot invent a role', async () => {
    await assertFails(setDoc(doc(asUser('admin'), 'users/nuevo'), { email: 'n@correo.com', name: 'N', role: 'superadmin', active: true }));
  });
});
/**
 * Removes a person's access without deleting their history: marks the profile inactive (the rules deny everything),
 * disables the account and signs them out of every device. Usage: npm run deactivate-user -- correo@ejemplo.com
 */
import { getAuth } from 'firebase-admin/auth';
import { adminDb } from './admin.mjs';

const [email] = process.argv.slice(2);
if (!email) {
  throw new Error('Usage: npm run deactivate-user -- correo@ejemplo.com');
}

const db = adminDb();
const auth = getAuth();
const user = await auth.getUserByEmail(email);
await db.doc(`users/${user.uid}`).update({ active: false });
await auth.updateUser(user.uid, { disabled: true });
await auth.revokeRefreshTokens(user.uid);
console.log(`Deactivated ${email}: profile inactive, account disabled, sessions revoked.`);
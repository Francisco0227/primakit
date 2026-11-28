/**
 * Invites a person: creates their account and role profile. There is no self sign-up.
 * The password is random and never shown; the person sets their own with "¿Olvidaste tu contraseña?".
 * Usage: npm run add-user -- correo@ejemplo.com paramedico "Nombre Apellido"
 */
import { randomBytes } from 'node:crypto';
import { getAuth } from 'firebase-admin/auth';
import { adminDb } from './admin.mjs';

const ROLES = ['voluntario', 'paramedico', 'administrador'];
const [email, role, name = ''] = process.argv.slice(2);
if (!email || !ROLES.includes(role)) {
  throw new Error(`Usage: npm run add-user -- correo@ejemplo.com <${ROLES.join('|')}> "Nombre"`);
}

const db = adminDb();
const user = await getAuth().createUser({ email, password: randomBytes(24).toString('base64url') });
await db.doc(`users/${user.uid}`).set({ email, name, role, active: true });
console.log(`Created ${role} ${email}. They must use "¿Olvidaste tu contraseña?" to set their password.`);
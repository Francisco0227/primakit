import { initializeApp } from 'firebase/app';
import { getReactNativePersistence, initializeAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { firebaseConfig } from '@/lib/firebaseConfig';
import { secureStorage } from '@/lib/secureStorage';

export const app = initializeApp(firebaseConfig);
// The session (including the refresh token) lives in the Android Keystore / iOS Keychain, not in plain storage (R1).
export const auth = initializeAuth(app, { persistence: getReactNativePersistence(secureStorage) });
export const db = getFirestore(app);
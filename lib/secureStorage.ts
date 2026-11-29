import * as SecureStore from 'expo-secure-store';
import type { ReactNativeAsyncStorage } from 'firebase/auth';

// SecureStore keys may only contain letters, digits, ".", "-" and "_"; Firebase's own keys contain ":".
const safeKey = (key: string) => key.replace(/[^A-Za-z0-9._-]/g, '_');

/** Firebase Auth storage backed by the Android Keystore / iOS Keychain (expo-secure-store). */
export const secureStorage: ReactNativeAsyncStorage = {
  getItem: (key) => SecureStore.getItemAsync(safeKey(key)),
  setItem: (key, value) => SecureStore.setItemAsync(safeKey(key), value),
  removeItem: (key) => SecureStore.deleteItemAsync(safeKey(key)),
};
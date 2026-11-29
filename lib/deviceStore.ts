/** Small key-value storage on the device. */
export interface KeyValueStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

// Web version (development only): the browser's localStorage, which is NOT encrypted.
// On Android and iOS, Metro picks deviceStore.native.ts (Keystore / Keychain) instead.
export const deviceStore: KeyValueStore = {
  getItem: async (key) => localStorage.getItem(key),
  setItem: async (key, value) => localStorage.setItem(key, value),
  removeItem: async (key) => localStorage.removeItem(key),
};

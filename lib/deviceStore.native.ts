import type { KeyValueStore } from '@/lib/deviceStore';
import { secureStorage } from '@/lib/secureStorage';

// Pending records can carry a FRAP folio, so on the phone they are encrypted in the Keystore / Keychain.
export const deviceStore: KeyValueStore = secureStorage;

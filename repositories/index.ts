import { collection, doc } from 'firebase/firestore';
import { deviceStore } from '@/lib/deviceStore';
import { auth, db } from '@/lib/firebase';
import { withOfflineCache } from '@/repositories/cachedKitRepository';
import { createFirestoreKitRepository, uploadRecord } from '@/repositories/firestoreKitRepository';
import { createOutbox, withTimeout } from '@/services/outbox';
import { createPendingStore } from '@/services/pendingStore';
import { validateOutgoing } from '@/utils/validateOutgoing';

/** The app's offline queue: records wait on the phone (encrypted) until they can be uploaded. */
export const outbox = createOutbox({
  store: createPendingStore(deviceStore),
  upload: (record) => withTimeout(uploadRecord(db, record), 15000),
  newId: (name) => doc(collection(db, name)).id,
  canSync: () => auth.currentUser !== null,
  validate: (name, data) => validateOutgoing(name, data, Date.now()),
});

/** The repository the app uses. Tests use createMemoryKitRepository instead. */
export const kitRepository = withOfflineCache(createFirestoreKitRepository(db, outbox), deviceStore);

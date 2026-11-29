import { db } from '@/lib/firebase';
import { createFirestoreKitRepository } from '@/repositories/firestoreKitRepository';

/** The repository the app uses. Tests use createMemoryKitRepository instead. */
export const kitRepository = createFirestoreKitRepository(db);

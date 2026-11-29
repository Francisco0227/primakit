import { OutboxFullError } from '@/services/outbox';

/** What to tell the user when a record could not even be saved on the phone. */
export function saveErrorMessage(error: unknown): string {
  if (error instanceof OutboxFullError) {
    return 'Hay demasiados registros sin subir. Conéctate a internet para que se suban y vuelve a intentarlo.';
  }
  return 'Intenta de nuevo.';
}

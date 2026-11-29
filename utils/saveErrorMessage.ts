import { InvalidRecordError, OutboxFullError } from '@/services/outbox';

/** What to tell the user when a record could not even be saved on the phone. */
export function saveErrorMessage(error: unknown): string {
  if (error instanceof OutboxFullError) {
    return 'Hay demasiados registros sin subir. Conéctate a internet para que se suban y vuelve a intentarlo.';
  }
  if (error instanceof InvalidRecordError) {
    return 'Algún dato no es válido (cantidad, nota o texto demasiado largo). Revísalo e intenta de nuevo.';
  }
  return 'Intenta de nuevo.';
}

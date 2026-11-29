import { DEFAULT_MAX_COUNT } from '@/utils/evaluateKitCheck';
import { MAX_NOTE_LENGTH, validateRecord, type RecordError } from '@/utils/validateRecord';

export type OutgoingError =
  | RecordError
  | 'invalid_item'
  | 'invalid_frap'
  | 'invalid_expiry'
  | 'invalid_counts'
  | 'invalid_description'
  | 'invalid_report_type';

type Collection = 'movements' | 'inventoryChecks' | 'reports';

// Same limits as firestore.rules, checked on the phone first (defense in depth: screen -> outbox -> server).
const MOVEMENT_FIELDS = ['userId', 'kitId', 'itemName', 'type', 'quantity', 'note', 'frap', 'expiry'];
const CHECK_FIELDS = ['userId', 'userName', 'kitId', 'counts', 'note'];
const REPORT_FIELDS = ['userId', 'kitId', 'type', 'description'];
const MAX_FRAP = 30;
const MAX_EXPIRY = 7;
const MAX_COUNTS = 100;
const MAX_REPORT_TYPE = 50;

const isText = (value: unknown, max: number) => typeof value === 'string' && value.trim() !== '' && value.length <= max;
const hasOnly = (data: Record<string, unknown>, allowed: string[]) => Object.keys(data).every((k) => allowed.includes(k));
const validNote = (note: unknown) => note === undefined || (typeof note === 'string' && note.length <= MAX_NOTE_LENGTH);

/**
 * Pure: last check before a record enters the outbox. An empty list means it may be queued.
 * Movements reuse validateRecord from Phase 3. Which supplies exist is decided by the admin's catalog
 * in Firestore (it can change), so here the item only has to be a non-empty name.
 */
export function validateOutgoing(collection: Collection, data: Record<string, unknown>, now: number): OutgoingError[] {
  const errors: OutgoingError[] = [];

  if (collection === 'movements') {
    const { userId, frap, expiry, ...rest } = data;
    const asRecord = { ...rest, id: 'outgoing', createdAt: new Date(now).toISOString() };
    errors.push(...validateRecord(asRecord, { knownItems: [String(data.itemName)], now }).filter((e) => e !== 'unknown_field'));
    if (!hasOnly(data, MOVEMENT_FIELDS) || typeof userId !== 'string') errors.push('unknown_field');
    if (!isText(data.itemName, 100)) errors.push('invalid_item');
    if (frap !== undefined && !isText(frap, MAX_FRAP)) errors.push('invalid_frap');
    if (expiry !== undefined && !isText(expiry, MAX_EXPIRY)) errors.push('invalid_expiry');
  }

  if (collection === 'inventoryChecks') {
    if (!hasOnly(data, CHECK_FIELDS)) errors.push('unknown_field');
    if (!isText(data.kitId, 50)) errors.push('invalid_kit');
    const counts = data.counts;
    const countsOk =
      Array.isArray(counts) &&
      counts.length <= MAX_COUNTS &&
      counts.every(
        (c) => isText(c?.itemName, 100) && Number.isInteger(c?.foundQty) && c.foundQty >= 0 && c.foundQty <= DEFAULT_MAX_COUNT,
      );
    if (!countsOk) errors.push('invalid_counts');
    if (!validNote(data.note)) errors.push('invalid_note');
  }

  if (collection === 'reports') {
    if (!hasOnly(data, REPORT_FIELDS)) errors.push('unknown_field');
    if (!isText(data.kitId, 50)) errors.push('invalid_kit');
    if (!isText(data.type, MAX_REPORT_TYPE)) errors.push('invalid_report_type');
    if (!isText(data.description, MAX_NOTE_LENGTH)) errors.push('invalid_description');
  }

  return errors;
}

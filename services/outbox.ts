export type RecordCollection = 'movements' | 'inventoryChecks' | 'reports';

/** A record saved on the phone that still has to be uploaded. */
export interface PendingRecord {
  /** Generated on the phone once. Uploading the same id twice is impossible (append-only rules). */
  id: string;
  collection: RecordCollection;
  data: Record<string, unknown>;
  /** When it happened on the phone (ms). Kept even if the upload happens hours later. */
  recordedAt: number;
}

/** Where the queue survives app restarts. */
export interface PendingStore {
  load(): Promise<PendingRecord[]>;
  save(records: PendingRecord[]): Promise<void>;
}

export interface OutboxState {
  pending: PendingRecord[];
  /** Records the server refused (or that were already saved): retrying would never work. */
  discarded: number;
  syncing: boolean;
  lastSync?: number;
}

export const MAX_PENDING = 50;

/** The phone already holds MAX_PENDING records waiting for signal. */
export class OutboxFullError extends Error {}

/** The record broke a rule before entering the outbox; `errors` says which. */
export class InvalidRecordError extends Error {
  constructor(readonly errors: string[]) {
    super(`Invalid record: ${errors.join(', ')}`);
  }
}

// Answers from the server that will never change by retrying.
const PERMANENT_ERRORS = ['permission-denied', 'invalid-argument', 'already-exists', 'failed-precondition'];

/** 'retry' for network problems (try again later); 'drop' when the server said no. */
export function classifySyncError(error: unknown): 'retry' | 'drop' {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === 'string' && PERMANENT_ERRORS.includes(code) ? 'drop' : 'retry';
}

/** Rejects with code 'deadline-exceeded' if the promise takes longer than `ms` (e.g. no signal). */
export function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(Object.assign(new Error('Timed out'), { code: 'deadline-exceeded' })), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

export interface OutboxOptions {
  store: PendingStore;
  upload: (record: PendingRecord) => Promise<void>;
  newId: (collection: RecordCollection) => string;
  /** Uploading without a signed-in user would be refused and the record lost, so it waits. */
  canSync?: () => boolean;
  /** Last check before queueing; returns the errors found (empty = valid). */
  validate?: (collection: RecordCollection, data: Record<string, unknown>) => string[];
  now?: () => number;
  max?: number;
}

/**
 * Offline queue: every record is first saved on the phone and then uploaded in order,
 * now or when the signal comes back. Dependencies are injected so tests need no phone or network.
 */
export function createOutbox({
  store,
  upload,
  newId,
  canSync = () => true,
  validate = () => [],
  now = Date.now,
  max = MAX_PENDING,
}: OutboxOptions) {
  let state: OutboxState = { pending: [], discarded: 0, syncing: false };
  const listeners = new Set<() => void>();
  let saving = Promise.resolve();
  let running: Promise<void> | undefined;
  let again = false;

  const setState = (patch: Partial<OutboxState>) => {
    state = { ...state, ...patch };
    listeners.forEach((listener) => listener());
  };
  // Saves run one after another and always write the newest queue.
  const persist = () => (saving = saving.then(() => store.save(state.pending)));
  const ready = store.load().then((pending) => setState({ pending }));

  async function run() {
    await ready;
    if (!canSync()) return;
    setState({ syncing: true });
    try {
      while (state.pending.length > 0) {
        const record = state.pending[0];
        try {
          await upload(record);
        } catch (error) {
          if (classifySyncError(error) === 'retry') return;
          setState({ discarded: state.discarded + 1 });
        }
        setState({ pending: state.pending.filter((r) => r.id !== record.id) });
        await persist();
      }
      setState({ lastSync: now() });
    } finally {
      setState({ syncing: false });
    }
  }

  /** Uploads everything pending. If called while a run is going, one more run follows (the signal may be back). */
  function sync(): Promise<void> {
    if (running) {
      again = true;
      return running;
    }
    running = (async () => {
      do {
        again = false;
        await run();
      } while (again);
    })().finally(() => {
      running = undefined;
    });
    return running;
  }

  /** Saves the record on the phone (resolves once it is safe there) and starts uploading in the background. */
  async function add(collection: RecordCollection, data: Record<string, unknown>): Promise<PendingRecord> {
    await ready;
    const errors = validate(collection, data);
    if (errors.length > 0) throw new InvalidRecordError(errors);
    if (state.pending.length >= max) {
      throw new OutboxFullError(`Too many pending records (max ${max}). Connect to the internet to upload them.`);
    }
    const record: PendingRecord = { id: newId(collection), collection, data, recordedAt: now() };
    setState({ pending: [...state.pending, record] });
    await persist();
    void sync();
    return record;
  }

  return {
    add,
    sync,
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export type Outbox = ReturnType<typeof createOutbox>;

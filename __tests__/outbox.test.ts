// The offline queue: records are saved on the phone first and uploaded later, once and in order.
import type { KeyValueStore } from '@/lib/deviceStore';
import { classifySyncError, createOutbox, withTimeout, type PendingRecord } from '@/services/outbox';
import { createPendingStore } from '@/services/pendingStore';

/** The phone's storage, simulated with a Map. */
function memoryKv(): KeyValueStore & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    getItem: async (key) => map.get(key) ?? null,
    setItem: async (key, value) => {
      map.set(key, value);
    },
    removeItem: async (key) => {
      map.delete(key);
    },
  };
}

const offline = Object.assign(new Error('offline'), { code: 'unavailable' });
const denied = Object.assign(new Error('denied'), { code: 'permission-denied' });

/** An outbox with a fake server: `online` and `uploaded` let each test control and inspect it. */
function setup(kv = memoryKv()) {
  let n = 0;
  const server = { online: false, uploaded: [] as PendingRecord[], refuse: false };
  const outbox = createOutbox({
    store: createPendingStore(kv),
    newId: () => `rec${++n}`,
    now: () => 1000,
    upload: async (record) => {
      if (!server.online) throw offline;
      if (server.refuse || server.uploaded.some((r) => r.id === record.id)) throw denied;
      server.uploaded.push(record);
    },
  });
  return { outbox, server, kv };
}

const use = { userId: 'ana', kitId: 'B01', itemName: 'Gasa', type: 'uso', quantity: 2 };

describe('Outbox (offline queue)', () => {
  test('without signal the record stays saved on the phone as pending', async () => {
    const { outbox, server } = setup();
    await outbox.add('movements', use);
    await outbox.sync();
    expect(outbox.getState().pending).toHaveLength(1);
    expect(server.uploaded).toHaveLength(0);
  });

  test('when the signal comes back, pending records are uploaded in order', async () => {
    const { outbox, server } = setup();
    await outbox.add('movements', use);
    await outbox.add('inventoryChecks', { kitId: 'B01' });
    server.online = true;
    await outbox.sync();
    expect(server.uploaded.map((r) => r.id)).toEqual(['rec1', 'rec2']);
    expect(outbox.getState()).toMatchObject({ pending: [], lastSync: 1000 });
  });

  test('pending records survive closing and reopening the app', async () => {
    const kv = memoryKv();
    await setup(kv).outbox.add('movements', use);
    const reopened = setup(kv);
    await reopened.outbox.sync();
    expect(reopened.outbox.getState().pending.map((r) => r.id)).toEqual(['rec1']);
  });

  test('the same record uploaded twice is stored once (idempotency)', async () => {
    const { outbox, server } = setup();
    const record = await outbox.add('movements', use);
    server.uploaded.push(record); // the server saved it, but the answer was lost on the way back
    server.online = true;
    await outbox.sync();
    expect(server.uploaded).toHaveLength(1);
    expect(outbox.getState()).toMatchObject({ pending: [], discarded: 1 });
  });

  test('a record the server refuses is discarded instead of retried forever', async () => {
    const { outbox, server } = setup();
    server.online = true;
    server.refuse = true;
    await outbox.add('movements', { ...use, type: 'reposicion' });
    await outbox.sync();
    expect(outbox.getState()).toMatchObject({ pending: [], discarded: 1 });
  });

  test('the queue has a limit, so the phone storage cannot be filled without end', async () => {
    const { outbox } = setup();
    for (let i = 0; i < 50; i++) await outbox.add('movements', use);
    await expect(outbox.add('movements', use)).rejects.toThrow('Too many pending records');
  });

  test('an invalid record never enters the queue', async () => {
    const outbox = createOutbox({
      store: createPendingStore(memoryKv()),
      newId: () => 'x1',
      upload: jest.fn(),
      validate: (_, data) => (data.quantity === 0 ? ['invalid_quantity'] : []),
    });
    await expect(outbox.add('movements', { ...use, quantity: 0 })).rejects.toMatchObject({ errors: ['invalid_quantity'] });
    expect(outbox.getState().pending).toHaveLength(0);
  });

  test('it does not upload while nobody is signed in', async () => {
    const upload = jest.fn();
    const outbox = createOutbox({ store: createPendingStore(memoryKv()), newId: () => 'x1', upload, canSync: () => false });
    await outbox.add('movements', use);
    await outbox.sync();
    expect(upload).not.toHaveBeenCalled();
  });

  test('corrupted or edited data on the phone is ignored when the app opens', async () => {
    const kv = memoryKv();
    kv.map.set('primakit_pending_index', JSON.stringify(['good1', 'bad1', 'bad2']));
    kv.map.set('primakit_pending_good1', JSON.stringify({ id: 'good1', collection: 'movements', data: use, recordedAt: 1 }));
    kv.map.set('primakit_pending_bad1', '{not json');
    kv.map.set('primakit_pending_bad2', JSON.stringify({ id: 'bad2', collection: 'users', data: { role: 'administrador' }, recordedAt: 1 }));
    const { outbox } = setup(kv);
    await outbox.sync();
    expect(outbox.getState().pending.map((r) => r.id)).toEqual(['good1']);
  });
});

// Which upload errors are worth retrying (network) and which are final (the server said no).
describe('classifySyncError', () => {
  test.each([
    ['unavailable', 'retry'],
    ['deadline-exceeded', 'retry'],
    ['permission-denied', 'drop'],
    ['invalid-argument', 'drop'],
  ])('%s -> %s', (code, expected) => {
    expect(classifySyncError({ code })).toBe(expected);
  });

  test('an unknown error is retried', () => {
    expect(classifySyncError(new Error('???'))).toBe('retry');
  });
});

// A request without an answer is treated as "no signal".
describe('withTimeout', () => {
  test('gives up on a request that never answers', async () => {
    await expect(withTimeout(new Promise(() => {}), 10)).rejects.toMatchObject({ code: 'deadline-exceeded' });
  });
});

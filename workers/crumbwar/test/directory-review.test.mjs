import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { HAUL_VERSION } from '../public/crumbwar/haul/wire.js';
import { PROTO } from '../public/crumbwar/shared/config.js';

// Exercise both RPC callers and the directory. Only Workers platform objects are replaced.
const base = 'export class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }';
const hook = registerHooks({ resolve(spec, context, next) {
  return spec === 'cloudflare:workers' ? { url: 'data:text/javascript,' + encodeURIComponent(base), shortCircuit: true } : next(spec, context);
} });
const { default: worker, Directory, Room } = await import('../src/index.mjs');
hook.deregister();

function harness(t, mode = 'classic') {
  const tasks = [], rooms = new Map();
  const ctx = { waitUntil: p => tasks.push(p), getWebSockets: () => [], acceptWebSocket() {},
    storage: { sql: { exec: () => ({ toArray: () => [] }) } } };
  const directory = new Directory({ ...ctx, id: { name: mode === 'classic' ? 'dir:enam' : `dir:${mode}:enam` } }, {});
  const env = { HUMAN_CAP: 60, DIRECTORY: { getByName: () => ({
    assign: async (...args) => directory.assign(...args), report: async (...args) => directory.report(...args),
    cancel: async (...args) => directory.cancel(...args),
  }) }, ROOM: { idFromName: n => n, get(name) {
    if (!rooms.has(name)) {
      const room = new Room(ctx, env);
      room.start = () => {};
      rooms.set(name, room);
    }
    return rooms.get(name);
  } } };
  const response = globalThis.Response, pair = globalThis.WebSocketPair;
  globalThis.WebSocketPair = class { constructor() { this[0] = {}; this[1] = { send() {} }; } };
  globalThis.Response = class extends response {
    constructor(body, init) { if (init?.status === 101) return { status: 101 }; super(body, init); }
  };
  t.after(() => { globalThis.Response = response; if (pair === undefined) delete globalThis.WebSocketPair; else globalThis.WebSocketPair = pair; });
  async function join(ip, query = '') {
    const res = await worker.fetch(new Request('https://game.test/crumbwar/play' + query,
      { headers: { Upgrade: 'websocket', Origin: 'https://game.test', 'CF-Connecting-IP': ip } }), env, ctx);
    await Promise.all(tasks.splice(0));
    return res.status;
  }
  return { directory, rooms, env, ctx, join };
}

test('reported joins fill all 58 assignable seats before opening another room', async t => {
  const { directory, rooms, join } = harness(t);
  for (let i = 0; i < 58; i++) assert.equal(await join('person-' + i), 101);
  assert.deepEqual([...rooms.keys()], ['enam-0']);
  assert.equal(directory.list()[0].pending, 0);
  assert.equal(await join('next'), 101);
  assert.equal(rooms.get('enam-1').people(), 1);
});

test('a refusal releases its reservation without changing the headcount', async t => {
  const { directory, join } = harness(t);
  for (let i = 0; i < 4; i++) assert.equal(await join('same'), 101);
  assert.equal(await join('same'), 429);
  const [r] = directory.list();
  assert.equal(r.people, 4);
  assert.equal(r.pending, 0);
});

test('an empty report preserves other joins still on their way', t => {
  const { directory } = harness(t);
  const reserve = id => directory.assign('enam', 2, [], PROTO, id);
  assert.equal(reserve('first'), 'enam-0');
  assert.equal(reserve('second'), 'enam-0');
  directory.report('enam-0', 0, PROTO);
  assert.equal(reserve('third'), 'enam-1');
  directory.report('enam-0', 1, PROTO, null, 'second');
  directory.report('enam-0', 1, PROTO, null, 'second');
  assert.equal(directory.list().find(r => r.name === 'enam-0').pending, 1, 'duplicates cannot clear a different reservation');
});

test('room headcounts reach the directory in order across join and departure', async t => {
  const { env, ctx } = harness(t);
  const arrivals = [], deliveries = [];
  // Calls sharing one RPC stub arrive in order. Different stubs may arrive in either order.
  env.DIRECTORY.getByName = () => {
    const batch = [];
    deliveries.push(batch);
    return { report: async (_name, people) => { batch.push(people); } };
  };
  const other = new Room(ctx, env);
  other.name = 'enam-0'; other.mode = 'classic';
  other.clients.set({}, {});
  other.report();
  other.clients.clear();
  other.report();
  for (const batch of deliveries.reverse()) arrivals.push(...batch);
  assert.deepEqual(arrivals, [1, 0]);
});

test('a late assignment survives the previous headcount going stale', async () => {
  const { assign } = await import('../src/assign.mjs');
  const rooms = new Map([['enam-0', { people: 1, at: 0, pending: [], proto: PROTO }]]);
  assert.equal(assign(rooms, 'enam', 2, [], 44_999, PROTO, 'late'), 'enam-0');
  assert.equal(assign(rooms, 'enam', 2, [], 45_001, PROTO, 'other'), 'enam-1');
  assert.equal(assign(rooms, 'enam', 2, ['enam-1'], 50_000, PROTO, 'after-timeout'), 'enam-0');
});

test('fresh reservations cannot keep a stale room eligible', async () => {
  const { assign } = await import('../src/assign.mjs');
  const rooms = new Map([['enam-0', { people: 1, at: 0, pending: [], proto: PROTO }]]);
  assert.equal(assign(rooms, 'enam', 58, [], 44_999, PROTO, 'in-flight'), 'enam-0');
  assert.equal(assign(rooms, 'enam', 58, [], 45_001, PROTO, 'next'), 'enam-1');
  assert.equal(rooms.get('enam-0').pending[0].id, 'in-flight');
});

for (const resume of [false, true]) {
  test(`a thrown ${resume ? 'resume' : 'assigned join'} RPC tries another room and preserves unrelated reservations`, async t => {
    const { directory, rooms, join } = harness(t);
    assert.equal(directory.assign('enam', 58, [], PROTO, 'unrelated'), 'enam-0');
    let failures = 0;
    rooms.set('enam-0', { async fetch() { failures++; throw new Error('room offline'); } });
    const errors = t.mock.method(console, 'error', () => {});
    const query = resume ? '?room=enam-0&resume=0123456789abcdef' : '';
    assert.equal(await join('next', query), 101);
    assert.equal(failures, 1);
    assert.equal(errors.mock.callCount(), 1);
    assert.equal(rooms.get('enam-1').people(), 1);
    assert.deepEqual(directory.rooms.get('enam-0').pending.map(p => p.id), ['unrelated']);
  });
}

test('directory status expires abandoned reservations without another join', t => {
  const { directory } = harness(t);
  t.mock.method(Date, 'now', () => 1_000_000);
  directory.assign('enam', 2, [], PROTO, 'abandoned');
  assert.equal(directory.list()[0].pending, 1);
  Date.now.mock.mockImplementation(() => 1_005_000);
  assert.equal(directory.list()[0].pending, 0);
});

test('a room reserves disconnected seats while reporting only connected people', t => {
  const { directory } = harness(t);
  directory.report('enam-0', 0, PROTO, null, null, 2);
  assert.equal(directory.assign('enam', 2, [], PROTO, 'newcomer'), 'enam-1');
  assert.equal(directory.list().find(r => r.name === 'enam-0').people, 0);
  assert.equal(directory.peak.peakPeople, 0);
  directory.report('enam-0', 0, PROTO);
  assert.ok(!directory.rooms.has('enam-0'), 'empty room disappears when the held seats expire');
});

test('new arrivals prefer a room with playing people over a room with more held seats', t => {
  const { directory } = harness(t);
  directory.report('enam-0', 0, PROTO, null, null, 2);
  directory.report('enam-1', 1, PROTO);
  assert.equal(directory.assign('enam', 58, [], PROTO, 'newcomer'), 'enam-1');
});

test('Haul reserves a disconnected seat, admits its owner, and seals a table after the join window', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 100000 });
  const { directory, rooms, join } = harness(t, 'haul');
  assert.equal(await join('first', '?mode=haul'), 101);
  assert.equal(await join('second', '?mode=haul'), 101);
  const room = rooms.get('haul:enam-0'), client = [...room.haul.clients.values()][0];
  room.webSocketClose(client.ws, 1006);
  assert.equal(directory.rooms.get('enam-0').heldSeats, 1);
  assert.equal(directory.rooms.get('enam-0').people, 1);
  assert.equal(await join('third', '?mode=haul'), 101);
  assert.equal(rooms.get('haul:enam-1').people(), 1);
  assert.equal(await join('first', '?mode=haul&room=enam-0&resume=' + client.token), 101);
  assert.equal([...room.haul.clients.values()].at(-1).seat, client.seat);
  const next = rooms.get('haul:enam-1').haul;
  for (let i = 0; i < 200; i++) next.tick();
  assert.equal(await join('fourth', '?mode=haul'), 101);
  assert.equal(rooms.get('haul:enam-2').people(), 1);
});

for (const failure of ['throw', 'stale', 'gone']) {
  test(`Haul resume when the designated room reports ${failure}`, async t => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const { directory, rooms, join } = harness(t, 'haul');
    directory.report('enam-0', 1, HAUL_VERSION);
    let calls = 0;
    rooms.set('haul:enam-0', { async fetch() {
      calls++;
      if (failure === 'throw') throw new Error('room offline');
      return new Response(null, { status: failure === 'stale' ? 421 : 410 });
    } });
    const errors = t.mock.method(console, 'error', () => {});
    const status = await join('first', '?mode=haul&room=enam-0&resume=0123456789abcdef');
    assert.equal(calls, 1);
    assert.equal(errors.mock.callCount(), failure === 'throw' ? 1 : 0);
    if (failure === 'gone') {
      assert.equal(status, 410);
      assert.equal(rooms.size, 1);
    } else {
      assert.equal(status, 101);
      assert.equal(rooms.get('haul:enam-1').people(), 1);
      assert.equal(directory.rooms.get('enam-1').pending.length, 0);
    }
  });
}

for (const mode of ['haul', 'haul-practice']) test('an empty ' + mode + ' room of another protocol stays out of circulation', t => {
  const { directory } = harness(t, mode);
  directory.report('enam-0', 0, HAUL_VERSION + 1);
  assert.equal(directory.assign('enam', 2, [], HAUL_VERSION, 'fresh'), 'enam-1');
  directory.report('enam-0', 0, HAUL_VERSION);
  assert.equal(directory.rooms.has('enam-0'), false);
});

test('concurrent Practice joins reserve separate tables before either player arrives', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 100000 });
  const { rooms, join } = harness(t, 'haul-practice');
  assert.deepEqual(await Promise.all([join('first', '?mode=haul-practice'), join('second', '?mode=haul-practice')]), [101, 101]);
  assert.equal(rooms.size, 2);
  for (const room of rooms.values()) {
    assert.equal(room.haul.state.mode, 'practice');
    assert.equal(room.people(), 1);
  }
});

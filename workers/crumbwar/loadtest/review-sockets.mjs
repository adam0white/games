// Run on a fresh local wrangler dev server at port 8799 with --var LOADTEST_KEY:local-review.
// The optional packing check expects HUMAN_CAP=60. No production key is used.
// Needs the `ws` package, kept out of the workspace so the shared lockfile stays unchanged:
// WS_DIR=<directory whose node_modules has ws> node workers/crumbwar/loadtest/review-sockets.mjs
import assert from 'node:assert/strict';
import { on, once } from 'node:events';
import { setTimeout as wait } from 'node:timers/promises';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { PROTO } from '../public/crumbwar/shared/config.js';
import { Reader, WELCOME, SNAP, writePing, readWelcome } from '../public/crumbwar/shared/proto.js';
import { HAUL_VERSION, PRACTICE_MODE, unpackFrame } from '../public/haul/play/wire.js';

const WebSocket = createRequire(process.env.WS_DIR ? join(resolve(process.env.WS_DIR), 'x.js') : import.meta.url)('ws');

const origin = 'http://127.0.0.1:8799';
const deadline = (t, ms) => AbortSignal.any([t.signal, AbortSignal.timeout(ms)]);
const packing = process.argv.includes('--packing');

function steps(label) {
  const start = performance.now();
  const elapsed = () => Math.round(performance.now() - start);
  return async (name, run) => {
    console.log(`[${label} +${elapsed()} ms] ${name}`);
    try { return await run(); }
    catch (cause) { throw new Error(`[${label} +${elapsed()} ms] ${name} failed`, { cause }); }
  };
}

async function enter(t, query) {
  const url = new URL('/crumbwar/play', origin);
  url.protocol = 'ws:';
  url.search = new URLSearchParams({ v: PROTO, ...query });
  // ws 8.21 starts this timer during closing. An open, silent peer still has the full
  // eviction deadline. Only a Close frame received from the peer can supply code 4004.
  const socket = new WebSocket(url, { headers: { Origin: origin }, closeTimeout: 2000 });
  let receivedFin = false;
  socket.once('upgrade', response => response.socket.once('end', () => { receivedFin = true; }));
  socket.binaryType = 'arraybuffer';
  t.after(() => {
    // Aborting a pending ws upgrade emits an error after the welcome listener has timed out.
    if (socket.readyState === WebSocket.CONNECTING) socket.once('error', () => {});
    socket.close();
  });
  const [data] = await once(socket, 'message', { signal: deadline(t, 6000) });
  const r = new Reader(data);
  assert.equal(r.u8(), WELCOME);
  const hello = readWelcome(r);
  assert.equal(hello.proto, PROTO, 'start wrangler dev on this checkout');
  return { socket, hello, receivedFin: () => receivedFin };
}

async function leave(t, socket) {
  const closed = once(socket, 'close', { signal: deadline(t, 5000) });
  socket.close();
  await closed;
}

async function haulSeat(t, query, path = '/haul/socket') {
  const url = new URL(path, origin);
  url.protocol = 'ws:';
  url.search = new URLSearchParams({ v: HAUL_VERSION, ...query });
  const socket = new WebSocket(url, { headers: { Origin: origin } });
  t.after(() => {
    if (socket.readyState === WebSocket.CONNECTING) socket.once('error', () => {});
    socket.close();
  });
  const [data] = await once(socket, 'message', { signal: deadline(t, 5000) });
  const welcome = JSON.parse(String(data));
  assert.equal(welcome.kind, 'welcome');
  return { socket, seat: welcome.seat, room: welcome.room };
}

test('simultaneous Practice joins each get their own bot', { timeout: 10_000 }, async t => {
  const join = () => haulSeat(t, { mode: PRACTICE_MODE });
  const players = await Promise.all([join(), join()]);
  assert.notEqual(players[0].room, players[1].room);
  await Promise.all(players.map(async ({ socket, seat }) => {
    assert.equal(seat, 0);
    const [data] = await once(socket, 'message', { signal: deadline(t, 3000) });
    const frame = unpackFrame(JSON.parse(String(data)));
    assert.deepEqual(frame.humans, [true, false]);
    assert.equal(frame.state.mode, 'practice');
  }));
});

test('canonical and legacy Haul sockets receive the same authoritative allocations', { timeout: 15_000 }, async t => {
  const room = 'lt-h' + Date.now().toString(36);
  const query = { mode: 'haul', room, lt: 'local-review' };
  const a = await haulSeat(t, query), b = await haulSeat(t, query, '/crumbwar/play');
  assert.deepEqual([a.room, b.room], [room, room]);
  assert.deepEqual([a.seat, b.seat], [0, 1]);
  async function orders(c) {
    const events = [];
    for await (const [data] of on(c.socket, 'message', { signal: deadline(t, 4000) })) {
      const message = JSON.parse(String(data));
      if (!Array.isArray(message)) continue;
      const frame = unpackFrame(message);
      events.push(...frame.events.filter(e => e.type === 'slider' && e.pull === 7 + e.seat));
      if (events.length === 2) return { events, pull: frame.state.pull };
    }
  }
  const received = Promise.all([orders(a), orders(b)]);
  for (const c of [a, b]) {
    c.socket.send(JSON.stringify([1, 'pull', 7 + c.seat]));
  }
  const [first, second] = await received;
  assert.deepEqual(first, second);
  assert.deepEqual(first.events.map(e => e.seat).sort(), [0, 1]);
  assert.deepEqual(first.pull, [7, 8]);
});

test('a short disconnect and lag eviction resume the ant, then its empty room expires', { timeout: 100_000 }, async t => {
  const step = steps('resume');
  const first = await step('join Rush', () => enter(t, { mode: 'rush' }));
  const back = { mode: 'rush', room: first.hello.room, resume: first.hello.token };
  async function roomStatus() {
    const url = new URL('/crumbwar/api/status', origin);
    url.search = new URLSearchParams({ mode: back.mode, room: back.room, lt: 'local-review' });
    const response = await fetch(url, { signal: deadline(t, 5000) });
    assert.equal(response.status, 200);
    return response.json();
  }
  async function resume() {
    const client = await enter(t, back);
    assert.ok(client.hello.token === back.resume, 'the server must resume the same ant');
    return client;
  }
  const before = await step('read the room counters before disconnect', roomStatus);
  await step('close the first socket', () => leave(t, first.socket));
  await step('stay disconnected for 9 seconds', () => wait(9000, undefined, { signal: t.signal }));
  const second = await step('resume after the short disconnect', resume);
  await step('wait for lag eviction with code 4004', async () => {
    let code;
    try {
      [code] = await once(second.socket, 'close', { signal: deadline(t, 15_000) });
    } finally {
      // Inspect after the wait so a status request cannot wake the room to trigger eviction.
      const state = await roomStatus();
      const kicks = state.kickNoPing - before.kickNoPing;
      console.log(`[resume] joinTick=${second.hello.tick} roomTick=${state.tick} people=${state.people} noPingDelta=${kicks} wsState=${second.socket.readyState} closeCode=${code ?? 'unobserved'} peerFin=${second.receivedFin()}`);
      assert.equal(kicks, 1, 'room counted the missing ping');
      assert.equal(state.people, 0, 'room released the resumed seat');
    }
    assert.equal(code, 4004, 'missing pings close this socket');
  });
  const third = await step('resume after lag eviction', resume);
  await step('close the resumed socket', () => leave(t, third.socket));
  await step('leave the room empty for 38 seconds', () => wait(38_000, undefined, { signal: t.signal }));
  await step('verify the empty room stopped before rejoining', async () => {
    const state = await roomStatus();
    assert.equal(state.people, 0);
    assert.equal(state.running, false);
  });
  await step('rejoin with the expired token and verify a new ant', async () => {
    const fresh = await enter(t, back);
    assert.ok(fresh.hello.token !== back.resume, 'after expiry the server admits a new ant');
  });
});

if (packing) {
  test('directory fills its 58 ordinary seats before opening the next room', { timeout: 45_000 }, async t => {
    const step = steps('packing');
    const rooms = [], sockets = [];
    for (let i = 0; i < 59; i++) {
      const { socket, hello } = await step(`join seat ${i + 1}/59`, () => enter(t, { mode: 'classic', lt: 'local-review' }));
      rooms.push(hello.room);
      sockets.push(socket);
      let pingAt = 0;
      socket.addEventListener('message', event => {
        const r = new Reader(event.data);
        if (r.u8() === SNAP && Date.now() >= pingAt && socket.readyState === WebSocket.OPEN) {
          socket.send(writePing(0, r.u32()));
          pingAt = Date.now() + 1000;
        }
      });
    }
    await step('verify 59 open sockets and the 58+1 split', () => {
      assert.ok(sockets.every(s => s.readyState === WebSocket.OPEN), 'all 59 people stayed connected');
      assert.equal(new Set(rooms.slice(0, 58)).size, 1);
      assert.notEqual(rooms[58], rooms[0]);
    });
  });
}

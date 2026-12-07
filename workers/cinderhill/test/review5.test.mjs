// Room and wire faults from the review of 2026-12-07 (workers/cinderhill and experiments/cinderhill/war/wire.js).
// Each test failed on the code before its fix. Helpers as in war.test.mjs: node:sqlite for SQLite, a fake clock,
// plain objects for sockets, and the page's own NetHost and roomLink.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { Hill, catchUp } from '../src/hill.mjs';
import { PROTO } from '../src/protocol.mjs';
import { CG, CMD } from '../../../experiments/cinderhill/war/sim.js';
import { NetHost, START, HELLO, encodeOrder, decodeOrder, roomLink, roomSim } from '../../../experiments/cinderhill/war/wire.js';

globalThis.Response = class { constructor(body, init) { this.status = init?.status; this.webSocket = init?.webSocket; } };
const OPTS = { seed: 77, mission: 'crossing', ai: {} };
const SIM = roomSim({ mission: 'crossing' });

function room({ clock = { t: 1000, timers: [] } } = {}) {
  const db = new DatabaseSync(':memory:'), sockets = [];
  const sql = { exec: (q, ...p) => { const rows = db.prepare(q).all(...p); return { toArray: () => rows, one: () => rows[0] }; } };
  const tx = { fail: 0 };
  const ctx = {
    storage: { sql, transactionSync: f => { db.exec('BEGIN'); try { if (tx.fail > 0) { tx.fail--; throw new Error('storage fault'); } const r = f(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } } },
    acceptWebSocket: ws => sockets.push(ws), getWebSockets: () => sockets.filter(s => s.open), id: { toString: () => 'test' },
  };
  const hill = new Hill(ctx, {}, { now: () => clock.t, setInterval: f => { clock.timers.push(f); return f; }, clearInterval: f => { clock.timers = clock.timers.filter(x => x !== f); } });
  const advance = ms => { for (let k = 0; k < ms; k += 50) { clock.t += 50; for (const f of clock.timers.slice()) f(); } };
  const orders = type => hill.log().commands.filter(c => c[3] === type);
  return { hill, advance, clock, tx, db, orders };
}

/** A page as in war.test.mjs: a NetHost on a stand-in socket. */
function page(hill, { team = 0, token = '' } = {}) {
  let server = null;
  const p = { text: [], token };
  p.net = new NetHost(OPTS, { send: text => { if (server?.open) hill.message(server, text); }, team });
  p.join = () => {
    let attachment; const mine = server = {
      open: true,
      send: d => {
        if (mine !== server) return;
        if (typeof d === 'string') { const m = JSON.parse(d); p.text.push(m); if (m.t === 'welcome') { p.token = m.token; p.net.welcome(m); } else if (m.t === 'ack') p.net.ack(m); return; }
        p.net.sealed(decodeSealedFrame(d)); p.net.run(1e6);
      },
      close: () => { mine.open = false; },
      serializeAttachment: a => { attachment = a; }, deserializeAttachment: () => attachment,
    };
    hill.join(new Request(`https://x/room/abcd/ws?${new URLSearchParams({ proto: PROTO, game: 'war', sim: SIM, seed: 77, have: p.net.have, ...(p.token ? { token: p.token } : {}) })}`), () => ({ 0: {}, 1: server }));
    p.server = server;
  };
  p.drop = () => { server.open = false; };
  p.join();
  return p;
}
import { decodeSealed as decodeSealedFrame } from '../src/protocol.mjs';

/** A page's real roomLink on stand-in sockets. `lose(m)` drops a text message from the room before the page sees it. */
function linked(hill, { store, side = 1, lose = () => false } = {}) {
  const p = { host: new NetHost(OPTS, { team: side }), timers: [], status: [] };
  class Socket {
    constructor(url) {
      const client = this; let attachment; this.readyState = 1;
      const server = {
        open: true,
        send: d => { if (!server.open) return; if (typeof d === 'string' && lose(JSON.parse(d), p)) return; client.onmessage?.({ data: d }); },
        close: code => { if (!server.open) return; server.open = false; client.readyState = 3; client.onclose?.({ code }); },
        serializeAttachment: a => { attachment = a; }, deserializeAttachment: () => attachment,
      };
      p.server = server; p.client = client;
      this.send = text => { if (server.open) hill.message(server, text); };
      this.close = () => server.close(1000);
      queueMicrotask(() => hill.join(new Request(url.replace(/^wss:/, 'https:')), () => ({ 0: {}, 1: server })));
    }
  }
  p.link = roomLink({ url: 'wss://x', code: 'ABCD', seed: 77, sim: SIM, host: () => p.host, store, side, Socket, onStatus: s => p.status.push(s),
    timers: { setTimeout: f => { p.timers.push(f); return f; }, clearTimeout: f => { p.timers = p.timers.filter(x => x !== f); } } });
  /** A network drop: the room loses the socket and the page hears 1006, so its link sets a reconnect timer. */
  p.drop = () => { p.server.open = false; p.client.readyState = 3; p.client.onclose?.({ code: 1006 }); };
  /** Fire the page's reconnect timer, as its backoff would. */
  p.retry = async () => { const fs = p.timers.splice(0); for (const f of fs) f(); await null; };
  return p;
}
const memoryStore = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };

test('F1: a seat that holds no colony cannot steer colony zero by leaving out the team', () => {
  const { hill, advance } = room();
  const a = page(hill, { team: 0 }), b = page(hill, { team: 1 });
  advance(500); a.net.begin(); advance(1000);
  const thief = page(hill, { team: 0 }); advance(500); // after the start: holds no colony
  for (const ints of [encodeOrder({ type: CMD.RECALL, on: 1 }), encodeOrder({ type: CMD.RECALL, team: 0, on: 1 })]) thief.net.post(ints);
  // An assigned seat that leaves the team out is refused too: its colony is 1, and the sim would read a missing team as 0.
  b.net.post(encodeOrder({ type: CMD.DIET, share: 4 }));
  advance(1000);
  assert.equal(a.net.sim.g(0, CG.RECALL), 0, 'colony 0 untouched by the watching seat');
  assert.equal(a.net.sim.g(0, CG.DIET), 0, 'colony 0 untouched by the seat of colony 1');
  assert.equal(a.net.sim.hash(), b.net.sim.hash());
});

test('F3: a catch-up never splits one tick across two frames, so a reconnect between them files no order twice', () => {
  const at = (tick, seat, id, ints) => Int32Array.from([tick, seat, id, ...ints]);
  const cmds = [at(1, 0, 1, [HELLO, 0, 0]), at(1, 0, 2, [START])];
  let id = 3;
  for (let t = 2; cmds.length < 70000; t++) for (let k = 0; k < 3; k++) cmds.push(at(t, k, id++, encodeOrder({ type: CMD.DIET, team: 0, share: 1 })));
  const frames = catchUp(cmds, 30000);
  assert.ok(frames.length > 1, 'the catch-up is split');
  for (const f of frames.slice(0, -1).map(decodeSealedFrame)) assert.ok(f.commands.every(c => c[0] <= f.through), 'a frame holds only ticks it seals');
  // A page that files the first frame, drops, and asks for the rest from its next tick.
  const host = new NetHost(OPTS, { team: 0, send: () => {} });
  host.seats.set(1, { team: 0 }); host.seats.set(2, { team: 0 });
  host.sealed(decodeSealedFrame(frames[0]));
  for (const f of catchUp(cmds.filter(c => c[0] >= host.have), 30000)) host.sealed(decodeSealedFrame(f));
  const counts = new Set([...host.byTick.values()].map(q => q.length));
  assert.deepEqual([...counts], [3], 'every tick holds its three orders once each');
});

test('F5: a page whose first welcome is lost takes the same seat on its retry', async () => {
  const { hill, db } = room();
  let lost = 0;
  const p = linked(hill, { store: memoryStore(), lose: m => m.t === 'welcome' && lost < 4 && ++lost > 0 });
  await null;
  for (let k = 0; k < 4; k++) { p.drop(); await p.retry(); }
  assert.equal(lost, 4);
  assert.equal(p.link.status, 'live');
  assert.equal(p.host.seat, 0);
  assert.equal(db.prepare('SELECT count(*) AS n FROM seats').get().n, 1, 'one seat, three left for others');
});

test('F2: an old tab\'s automatic retry does not take back a seat another tab reclaimed, nor resend a stored order under a new id', async () => {
  const { hill, advance, orders } = room();
  const store = memoryStore();
  let dropAck = 0;
  const a = linked(hill, { store, lose: m => m.t === 'ack' && m.id === dropAck });
  await null; advance(200);
  dropAck = a.host.nextId; a.host.order({ type: CMD.DIET, share: 1 }); advance(300); // stored, but its ack never reaches the page
  assert.equal(orders(CMD.DIET).length, 1);
  a.drop(); // a network drop: the old tab will retry
  const b = linked(hill, { store }); await null; advance(200); // the seat opened again in another tab, on purpose
  b.host.order({ type: CMD.DIET, share: 3 }); advance(300);
  await a.retry(); advance(500);
  assert.deepEqual(orders(CMD.DIET).map(c => decodeOrder(c, 3).share), [1, 3], 'each order stored once');
  assert.equal(b.link.status, 'live', 'the tab that took the seat keeps it');
  assert.equal(a.link.status, 'replaced', 'the old tab stops');
});

test('F8: a sealing transaction that fails loses no order: the retry is stored and acknowledged once', () => {
  const { hill, advance, tx, orders } = room();
  const a = page(hill, { team: 0 });
  advance(200);
  const id = a.net.post(encodeOrder({ type: CMD.DIET, team: 0, share: 2 }));
  tx.fail = 1;
  assert.throws(() => advance(200), /storage fault/);
  assert.equal(orders(CMD.DIET).length, 0);
  a.server.send.call; hill.message(a.server, a.net.unacked.get(id)); // the page resends its unacknowledged order
  advance(300);
  assert.equal(orders(CMD.DIET).length, 1, 'stored once');
  assert.ok(!a.net.unacked.has(id), 'acknowledged');
});

test('F10: a pending order resent on a new socket is acknowledged there', () => {
  const { hill, advance, orders } = room();
  const a = page(hill, { team: 0 });
  advance(200);
  const text = JSON.stringify({ t: 'cmd', id: 50, tick: hill.sealed + 100, cmd: { ints: encodeOrder({ type: CMD.DIET, team: 0, share: 2 }) } });
  hill.message(a.server, text);
  a.drop(); a.join(); // the same seat on a new socket, before that tick
  hill.message(a.server, text);
  advance(6000);
  assert.equal(orders(CMD.DIET).length, 1);
  assert.ok(a.text.some(m => m.t === 'ack' && m.id === 50), 'the new socket hears the ack');
});

test('F9: orders queued offline past the room\'s rate limit all land without another drop', () => {
  const { hill, advance, orders } = room();
  const a = page(hill, { team: 0 }), b = page(hill, { team: 1 });
  advance(500); a.net.begin(); advance(500);
  b.drop();
  for (let k = 0; k < 45; k++) b.net.order({ type: CMD.DIET, share: k % 5 });
  b.join(); advance(4000);
  assert.equal(b.net.unacked.size, 0, 'nothing left unacknowledged');
  assert.equal(orders(CMD.DIET).length, 45, 'each stored once');
});

test('F17: a nest stroke longer than the sim reads reaches the room, cut to the cells the sim applies', () => {
  const { hill, advance, orders } = room();
  const a = page(hill, { team: 0 });
  advance(200);
  const cells = []; for (let k = 0; k < 698; k++) cells.push(k % 40, 3 + (k >> 5));
  const bad = hill.stats().bad;
  a.net.order({ type: CMD.DIG, cells, on: 1 }); advance(300);
  assert.equal(hill.stats().bad, bad, 'not refused');
  const got = orders(CMD.DIG);
  assert.equal(got.length, 1);
  assert.deepEqual(decodeOrder(got[0], 3).cells, cells.slice(0, 512));
});

test('F24: a wall clock that steps back does not stall the room', () => {
  const clock = { t: 100000, timers: [] };
  const { hill, advance } = room({ clock });
  const a = page(hill, { team: 0 });
  advance(2000);
  const before = hill.sealed;
  clock.t -= 5000; // an NTP step back
  const id = a.net.post(encodeOrder({ type: CMD.DIET, team: 0, share: 2 }));
  advance(500);
  assert.ok(hill.sealed >= before + 8, `sealed ${hill.sealed - before} ticks in 500 ms after the step`);
  assert.ok(!a.net.unacked.has(id), 'the order was acknowledged');
});

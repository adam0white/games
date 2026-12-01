// Security review round 2 (2026-12-01): what one seat of a room can do to the room and to the other pages.
// Hashes for ticks the room has not sealed, the catch-up frame's command count, and orders for another colony.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { Hill } from '../src/hill.mjs';
import { PROTO, decodeSealed } from '../src/protocol.mjs';
import { NetHost, WIRE, encodeOrder, HELLO, START } from '../../../experiments/cinderhill/war/wire.js';

globalThis.Response = class { constructor(body, init) { this.status = init?.status; this.webSocket = init?.webSocket; } };

function room() {
  const db = new DatabaseSync(':memory:'), clock = { t: 1000, timers: [] }, sockets = [];
  const sql = { exec: (q, ...p) => { const rows = db.prepare(q).all(...p); return { toArray: () => rows, one: () => rows[0] }; } };
  const ctx = { storage: { sql, transactionSync: f => { db.exec('BEGIN'); try { const r = f(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } } }, acceptWebSocket: ws => sockets.push(ws), getWebSockets: () => sockets.filter(s => s.open), id: { toString: () => 'test' } };
  const hill = new Hill(ctx, {}, { now: () => clock.t, setInterval: f => { clock.timers.push(f); return f; }, clearInterval: f => { clock.timers = clock.timers.filter(x => x !== f); } });
  const advance = ms => { for (let k = 0; k < ms; k += 50) { clock.t += 50; for (const f of clock.timers.slice()) f(); } };
  const join = (q = {}) => {
    let att; const server = { open: true, sent: [], send: d => server.sent.push(d), close() { server.open = false; }, serializeAttachment: a => { att = a; }, deserializeAttachment: () => att };
    hill.join(new Request(`https://x/room/abcd/ws?${new URLSearchParams({ proto: PROTO, sim: WIRE * 100000, game: 'war', ...q })}`), () => ({ 0: {}, 1: server }));
    return server;
  };
  return { hill, advance, join, db };
}
const hash = (tick, h) => JSON.stringify({ t: 'hash', tick, h });
const desyncs = ws => ws.sent.filter(d => typeof d === 'string' && JSON.parse(d).t === 'desync').length;

test('a seat cannot grow the relay room\'s hash memory without bound', () => {
  const r = room(), bad = r.join();
  r.advance(1000);
  // One far-future tick first, so the ordered trim stops at it, then many more.
  r.hill.message(bad, hash(2_000_000_000, 1));
  for (let k = 1; k <= 20000; k++) r.hill.message(bad, hash(20 * (k + 100000), 1));
  assert.ok(r.hill.seen.size <= 64, `seen holds ${r.hill.seen.size} ticks`);
});

test('a seat cannot pre-post hashes for ticks not yet sealed, so honest pages get no desync from it', () => {
  const r = room(), bad = r.join(), good = r.join();
  r.advance(500);
  const ahead = r.hill.sealed - (r.hill.sealed % 20) + 200;
  r.hill.message(bad, hash(ahead, 12345));
  r.advance(15000);
  r.hill.message(good, hash(ahead, 777));
  assert.equal(desyncs(good), 0);
  // A hash for a sealed tick is still compared, as before.
  const t = r.hill.sealed - (r.hill.sealed % 20);
  r.hill.message(bad, hash(t, 1)); r.hill.message(good, hash(t, 2));
  assert.equal(desyncs(good), 1);
  // Review round 3: the relay cannot tell which page is right, so the page that reported first is told too.
  assert.equal(desyncs(bad), 1);
});

test('a catch-up after more than 65,535 stored orders reaches the page whole', () => {
  const r = room(), ws = r.join();
  r.advance(200);
  // Store orders directly (the per-seat rate would take half an hour of wall clock to get here).
  const insert = r.db.prepare('INSERT INTO orders VALUES (?, ?, ?, ?)');
  r.db.exec('BEGIN');
  for (let k = 0; k < 70000; k++) { const t = k % 3; insert.run(t, 0, k + 1, new Uint8Array(Int32Array.from([t, 0, k + 1, 7]).buffer)); }
  r.db.exec('COMMIT');
  const late = r.join({ token: JSON.parse(ws.sent[0]).token, have: 0 });
  const frames = late.sent.filter(d => typeof d !== 'string').map(decodeSealed);
  const got = frames.reduce((n, f) => n + f.commands.length, 0);
  assert.equal(got, 70000);
  assert.equal(frames.at(-1).through, r.hill.sealed);
  for (let k = 1; k < frames.length; k++) assert.ok(frames[k].through >= frames[k - 1].through);
});

test('an order a seat sends for the other colony is dropped on every page', () => {
  const net = new NetHost({ seed: 77, mission: 'crossing', ai: {} }, { send: () => {}, team: 0 });
  const trail = team => Int32Array.from([5, 1, 1, ...encodeOrder({ type: 1, team, kind: 1, points: [10, 10, 12, 12] })]);
  net.sealed({ through: 4, commands: [Int32Array.from([1, 0, 1, HELLO, 0, 0]), Int32Array.from([1, 1, 1, HELLO, 1, 0]), Int32Array.from([2, 0, 2, START])] });
  // Seat 1 said it plays team 1; an order it sends for team 0 must not be applied.
  net.sealed({ through: 5, commands: [trail(0)] });
  assert.equal(net.byTick.get(5), undefined);
  // Its own colony's orders pass.
  net.sealed({ through: 6, commands: [Int32Array.from([6, 1, 2, ...encodeOrder({ type: 1, team: 1, kind: 1, points: [10, 10, 12, 12] })])] });
  assert.equal(net.byTick.get(6)?.length, 1);
  // A second HELLO does not move a seat to the other colony.
  net.sealed({ through: 7, commands: [Int32Array.from([7, 1, 3, HELLO, 0, 0]), Int32Array.from([7, 1, 4, ...encodeOrder({ type: 1, team: 0, kind: 1, points: [1, 1, 2, 2] })])] });
  assert.equal(net.byTick.get(7), undefined);
  // A seat that never said hello orders nothing; a HELLO for a team outside the game is ignored.
  net.sealed({ through: 8, commands: [Int32Array.from([8, 2, 1, HELLO, 9, 0]), Int32Array.from([8, 2, 2, ...encodeOrder({ type: 1, team: 9, kind: 1, points: [1, 1, 2, 2] })]), Int32Array.from([8, 3, 1, ...encodeOrder({ type: 1, team: 0, kind: 1, points: [1, 1, 2, 2] })])] });
  assert.equal(net.byTick.get(8), undefined);
});

test('a seat cannot order the colony the machine plays on every phone', () => {
  const net = new NetHost({ seed: 77, mission: 'crossing', ai: { 1: 1 } }, { send: () => {}, team: 0 });
  net.sealed({ through: 4, commands: [Int32Array.from([1, 1, 1, HELLO, 1, 0]), Int32Array.from([2, 0, 2, START])] });
  net.sealed({ through: 5, commands: [Int32Array.from([5, 1, 2, ...encodeOrder({ type: 1, team: 1, kind: 1, points: [1, 1, 2, 2] })])] });
  assert.equal(net.byTick.get(5), undefined);
});

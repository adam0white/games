// Abuse limits on the hill room (security review 2026-11-30). A page may be edited, so the room bounds what one seat can
// make it store: new orders per seat per rolling second, and order bytes per room. Honest play is far below both.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import * as H from '../src/hill.mjs';
const { Hill } = H, CMD_PER_SECOND = H.CMD_PER_SECOND ?? 40, ROOM_BYTES = H.ROOM_BYTES ?? 16 * 1024 * 1024;
import { PROTO, SEATS } from '../src/protocol.mjs';
import { SIM_VERSION } from '../../../experiments/cinderhill/sim/sim.js';
import { register } from 'node:module';

// index.mjs re-exports the Durable Object class, which imports cloudflare:workers. Stand that module in for Node.
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, next) { return s === 'cloudflare:workers' ? { url: 'data:text/javascript,export class DurableObject {}', shortCircuit: true } : next(s, c); }`));
const { default: worker } = await import('../src/index.mjs');

globalThis.Response ??= class {};
const NodeResponse = globalThis.Response;

function setup() {
  const db = new DatabaseSync(':memory:'), clock = { t: 1000, timers: [] }, sockets = [];
  const sql = { exec: (q, ...p) => { const rows = db.prepare(q).all(...p); return { toArray: () => rows, one: () => rows[0] }; } };
  const ctx = {
    storage: { sql, transactionSync: f => { db.exec('BEGIN'); try { const r = f(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } } },
    acceptWebSocket: ws => sockets.push(ws), getWebSockets: () => sockets.filter(s => s.open), id: { toString: () => 'test' },
  };
  const hill = new Hill(ctx, {}, { now: () => clock.t, setInterval: f => { clock.timers.push(f); return f; }, clearInterval: () => {} });
  const tick = ms => { for (let k = 0; k < ms; k += 50) { clock.t += 50; for (const f of clock.timers.slice()) f(); } };
  const join = (q = {}) => {
    let att; const server = { open: true, sent: [], send: d => server.sent.push(d), close() { server.open = false; }, serializeAttachment: a => { att = a; }, deserializeAttachment: () => att };
    globalThis.Response = class { constructor(b, i) { this.status = i?.status; } };
    hill.join(new Request(`https://x/room/abcd/ws?${new URLSearchParams({ proto: PROTO, sim: SIM_VERSION, game: 'war', ...q })}`), () => ({ 0: {}, 1: server }));
    globalThis.Response = NodeResponse;
    return server;
  };
  const rows = () => db.prepare('SELECT count(*) AS n FROM orders').get().n;
  return { hill, tick, join, rows, db };
}
const cmd = (id, n = 4) => JSON.stringify({ t: 'cmd', id, tick: 0, cmd: { ints: Array(n).fill(7) } });

for (const seat of ['0', 0.5, NaN, null, -1, SEATS, undefined]) {
  test(`rejects a socket attachment with seat ${typeof seat} ${seat} before processing orders`, () => {
    const r = setup(), ws = r.join(), valid = ws.deserializeAttachment();
    ws.serializeAttachment({ seat });
    r.hill.message(ws, cmd(1));
    r.tick(50);
    assert.equal(r.rows(), 0);
    assert.equal(r.hill.stat.bad, 1);
    assert.equal(r.hill.rate.size, 0);
    assert.equal(r.hill.bytes.size, 0);
    ws.serializeAttachment(valid);
    r.hill.message(ws, cmd(1));
    r.tick(50);
    assert.equal(r.rows(), 1, 'seat zero can still use the same order id');
    ws.serializeAttachment({ seat });
    const before = ws.sent.length;
    r.hill.message(ws, cmd(1));
    assert.equal(ws.sent.length, before, 'no duplicate acknowledgement');
    assert.equal(r.hill.stat.bad, 2);
  });
}

test('one seat cannot flood the room with orders: at most CMD_PER_SECOND new orders a rolling second are kept', () => {
  const r = setup(), ws = r.join();
  for (let id = 1; id <= 1000; id++) r.hill.message(ws, cmd(id));
  r.tick(200);
  assert.equal(r.rows(), CMD_PER_SECOND);
  // A second later the seat may send again: the limit is a rate, not a ban.
  r.tick(1000);
  for (let id = 1001; id <= 1010; id++) r.hill.message(ws, cmd(id));
  r.tick(200);
  assert.equal(r.rows(), CMD_PER_SECOND + 10);
});

test('a reconnect that resends its unacknowledged orders is not limited: repeats are not new orders', () => {
  const r = setup(), ws = r.join();
  for (let id = 1; id <= 20; id++) r.hill.message(ws, cmd(id));
  r.tick(200);
  for (let k = 0; k < 5; k++) for (let id = 1; id <= 20; id++) r.hill.message(ws, cmd(id));
  for (let id = 21; id <= 30; id++) r.hill.message(ws, cmd(id));
  r.tick(200);
  assert.equal(r.rows(), 30);
});

test('a seat stores at most ROOM_BYTES / SEATS of orders, and a patient flooder cannot block the other seat', () => {
  const r = setup(), ws = r.join(), other = r.join(), big = 1400, cap = ROOM_BYTES / SEATS;
  let id = 1;
  for (let s = 0; s < Math.ceil(cap / (big * 4 * CMD_PER_SECOND)) + 5; s++) {
    for (let k = 0; k < CMD_PER_SECOND; k++) r.hill.message(ws, cmd(id++, big));
    r.tick(1000);
  }
  const bytes = r.db.prepare('SELECT coalesce(sum(length(body)), 0) AS b FROM orders').get().b;
  assert.ok(bytes <= cap, `${bytes} bytes stored`);
  assert.ok(bytes > cap - 64 * 1024, 'the cap, not something else, stopped it');
  // Review round 3: with one budget for the room, the honest seat's next order was dropped unacknowledged.
  const before = r.rows();
  r.hill.message(other, cmd(1));
  r.tick(200);
  assert.equal(r.rows(), before + 1, "the other seat's order is still stored");
});

// The Worker: a join from a foreign page is refused, a limiter error refuses, and stats share the join limit.
const env = (limit) => ({ JOIN_LIMIT: { limit }, ROOM: { getByName: () => ({ stats: async () => ({ ok: 1 }), fetch: async () => new NodeResponse('joined') }) } });
const ws = origin => new Request('https://h/room/abcd/ws', { headers: { Upgrade: 'websocket', ...(origin ? { Origin: origin } : {}) } });

test('a WebSocket join carrying a foreign Origin is refused; the site, localhost and no Origin (Node clients) pass', async () => {
  const ok = env(async () => ({ success: true }));
  assert.equal((await worker.fetch(ws('https://evil.example'), ok)).status, 403);
  // Lookalikes of the two hosts are refused (exact match, no suffix, prefix, port, scheme or case variants).
  for (const o of ['https://pocketpicnic.party.evil.example', 'https://evilpocketpicnic.party', 'https://x.pocketpicnic.party', 'http://pocketpicnic.party',
    'https://pocketpicnic.party:8443', 'https://pocketpicnic.partyx', 'https://pocketpicnicXparty', 'https://POCKETPICNIC.PARTY', 'https://play.adamwhite.work.evil.example',
    'https://play-adamwhite.work', 'null']) assert.equal((await worker.fetch(ws(o), ok)).status, 403, o);
  for (const o of ['https://play.adamwhite.work', 'https://pocketpicnic.party', 'http://localhost:5173', null]) assert.equal(await (await worker.fetch(ws(o), ok)).text(), 'joined');
});

test('a join limiter error refuses the join (fails closed)', async () => {
  const broken = env(async () => { throw new Error('limiter down'); });
  const out = await worker.fetch(ws('https://play.adamwhite.work'), broken);
  assert.equal(out.status, 429);
});

test('stats reads count against the join limit, so they cannot create rooms without bound', async () => {
  let calls = 0;
  const full = env(async () => { calls++; return { success: false }; });
  const out = await worker.fetch(new Request('https://h/room/zzzz9/stats'), full);
  assert.equal(out.status, 429);
  assert.equal(calls, 1);
});

test('a Worker deployed without its limiter binding refuses joins and stats reads (fails closed)', async () => {
  const bare = env(async () => ({ success: true })); delete bare.JOIN_LIMIT;
  const err = console.error; console.error = () => {};
  try {
    assert.equal((await worker.fetch(ws('https://play.adamwhite.work'), bare)).status, 429);
    assert.equal((await worker.fetch(new Request('https://h/room/zzzz9/stats'), bare)).status, 429);
  } finally { console.error = err; }
});

test('an IPv6 /64 is one limiter key, however its low bits or spelling change', async () => {
  const { addressKey } = await import('../src/index.mjs');
  const keys = ['2001:db8::1', '2001:db8:0:0:ffff::9', '2001:0db8:0000:0000:1:2:3:4', '::ffff:2001:db8'].map(addressKey);
  assert.equal(new Set(keys.slice(0, 3)).size, 1);
  assert.equal(keys[0], '2001:0db8:0000:0000::/64');
  assert.equal(addressKey('203.0.113.9'), '203.0.113.9');
});

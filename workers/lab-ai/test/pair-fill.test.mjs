import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import * as net from '../../../experiments/pair/net.js';

// Review 2026-12-07 F1: the details one Know Each Other player filled in for a partner must never go to the next partner.
// Since 2026-12-24 (PR 1253) they go to no partner: they stay on the phone, and move kind 8, which carried them, is retired.
// Phone A pairs with B at one table, then, without a reload, pairs with C at another table. The
// real experiments/pair/link.js and kit/room.js talk to the real Table class through in-memory sockets (as table.test.mjs).
let source = await readFile(new URL('../src/index.mjs', import.meta.url), 'utf8');
source = source.replace("import { DurableObject } from 'cloudflare:workers';", 'class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }')
  .replace(/from '(\.\/[^']+)'/g, (_, p) => `from '${new URL('../src/' + p, import.meta.url).href}'`);
const { Table } = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
const NativeResponse = globalThis.Response;
globalThis.Response = class { constructor(body, init) { return init?.status === 101 ? { ...init, body } : new NativeResponse(body, init); } };

class ServerSocket {
  constructor() { this.readyState = 1; this.frames = []; this.attachment = null; this.peer = null; }
  accept() {}
  send(text) { if (this.readyState !== 1) throw new Error('closed'); this.frames.push(JSON.parse(text)); this.peer?.deliver(text); }
  close(code) { if (this.readyState === 3) return; this.readyState = 3; this.closed = { code }; this.peer?.serverClosed(code); }
  serializeAttachment(c) { this.attachment = structuredClone(c); }
  deserializeAttachment() { return structuredClone(this.attachment); }
}
globalThis.WebSocketPair = class { constructor() { this[0] = { server: null }; this[1] = new ServerSocket(); this[0].server = this[1]; } };
const tables = new Map(), moves = [];
function tableAt(path) {
  if (!tables.has(path)) {
    const kept = new Map(), ctx = { sockets: [], getWebSockets() { return this.sockets; }, acceptWebSocket(ws) { this.sockets.push(ws); }, blockConcurrencyWhile: fn => fn(),
      storage: { get: async k => structuredClone(kept.get(k)), put: async (k, v) => { kept.set(k, structuredClone(v)); }, deleteAll: async () => kept.clear(), setAlarm: async () => {} } };
    tables.set(path, new Table(ctx, {}));
  }
  return tables.get(path);
}
globalThis.WebSocket = class PageSocket {
  constructor(address) {
    this.readyState = 0; const path = new URL(address.replace(/^ws/, 'http')).pathname; this.room = tableAt(path); this.path = path;
    this.room.fetch(new Request(`https://play.adamwhite.work${path}`, { headers: { Upgrade: 'websocket' } })).then(r => { this.server = r.webSocket.server; this.server.peer = this; this.readyState = 1; this.onopen?.(); });
  }
  send(text) { const q = JSON.parse(text); if (q.t === 'm') moves.push({ path: this.path, m: q.m }); this.room.webSocketMessage(this.server, text); }
  deliver(text) { queueMicrotask(() => this.onmessage?.({ data: text })); }
  serverClosed(code) { if (this.readyState === 3) return; this.readyState = 3; queueMicrotask(() => this.onclose?.({ code })); }
  close() { if (this.readyState === 3) return; this.readyState = 3; if (this.server?.readyState === 1) { this.server.readyState = 3; this.room.webSocketClose(this.server, 1000, ''); } }
};
globalThis.location = { protocol: 'https:', host: 'play.adamwhite.work', href: 'https://play.adamwhite.work/pair/' };
const { duo } = await import('../../../experiments/pair/link.js');

const quiet = { setTimeout: () => 0, clearTimeout() {} };
function phone(name, salt) {
  const ls = new Map(), keys = { keys: {} }, pairs = { pairs: [] }, local = { getItem: k => ls.get(k) ?? null, setItem: (k, v) => ls.set(k, String(v)), removeItem: k => ls.delete(k) };
  const store = { keys: () => keys, saveKeys: (code, jwk) => { if (jwk) keys.keys[code] = { jwk }; else delete keys.keys[code]; }, pairs: () => pairs,
    savePair: p => { const i = pairs.pairs.findIndex(x => x.id === p.id); const next = { ...(pairs.pairs[i] ?? {}), ...p }; if (i < 0) pairs.pairs.push(next); else pairs.pairs[i] = next; return next; },
    salt: () => new Uint8Array(16).fill(salt), past: null };
  let state = null;
  const d = duo({ me: () => ({ name, colour: 'coral', details: null }), store, timers: quiet, onChange: s => { state = s; } });
  // kit/room.js keeps its seat key in localStorage when a table opens: each phone has its own.
  const act = fn => { globalThis.localStorage = local; return fn(d); };
  return { d, act, keys, pairs, get state() { return state; } };
}
const settle = async (n = 40) => { for (let i = 0; i < n; i++) await new Promise(r => setTimeout(r, 0)); };
const RETIRED = 8, sent = path => moves.filter(x => x.path === path);

test('Know Each Other: details filled in for a partner are sent to nobody, across a change of partner', async () => {
  const a = phone('Ada', 1), b = phone('Ben', 2), c = phone('Cem', 3);
  a.act(d => d.make()); await settle();
  const first = a.state.code; b.act(d => d.join(first)); await settle();
  assert.ok(a.state.key && b.state.key, 'A and B are paired');
  a.act(d => d.start()); b.act(d => d.start()); await settle();
  assert.equal(a.d.fill, undefined, 'the link has no way to send details filled in for the partner');
  assert.ok(!Object.values(net).includes(RETIRED), 'no move takes the retired number');
  // Back to the menu without a reload: A makes a new pairing and C joins it.
  a.act(d => d.leave()); a.act(d => d.make()); await settle();
  const second = a.state.code; assert.notEqual(second, first);
  c.act(d => d.join(second)); await settle();
  assert.ok(a.state.key && c.state.key, 'A and C are paired');
  a.act(d => d.start()); c.act(d => d.start()); await settle();
  for (const code of [first, second]) {
    const seen = sent(`/lab-api/table/pair/${code}`);
    assert.ok(seen.some(x => x.m[0] === net.PROFILE), `${code}: the phones did send their moves`);
    assert.deepEqual(seen.filter(x => x.m[0] === RETIRED), [], `${code}: no details move`);
  }
});

// Review 2026-12-07 F11: a key exchange still running when the phone switches tables must not finish against the new table.
test('Know Each Other: a key exchange that finishes after a switch writes nothing for the new table', async () => {
  const subtle = globalThis.crypto.subtle, real = subtle.deriveBits.bind(subtle), held = [];
  const a = phone('Ada', 4), b = phone('Ben', 5);
  a.act(d => d.make()); await settle();
  const first = a.state.code;
  subtle.deriveBits = (...args) => new Promise(done => held.push(() => done(real(...args))));
  try {
    b.act(d => d.join(first)); await settle();
    assert.ok(held.length >= 1, 'the exchange at the first table is waiting on its key');
    a.act(d => d.leave()); a.act(d => d.make()); await settle();
    const second = a.state.code;
    assert.ok(a.keys.keys[second], 'the new table has its pending half');
    for (const go of held.splice(0)) go(); await settle();
    assert.ok(a.keys.keys[second], 'the old exchange did not delete the new table\'s half');
    assert.deepEqual(a.pairs.pairs.filter(p => p.code === second), [], 'and saved no pair under the new code');
    assert.equal(a.state.key, null, 'the new table has no key yet');
  } finally { subtle.deriveBits = real; }
});

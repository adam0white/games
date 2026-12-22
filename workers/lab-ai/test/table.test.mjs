import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { TABLE, tableName, tableMessage, freshTable, sit, move, again, shown, REFEREES } from '../src/table.mjs';
import { create, legal, apply, mulberry32 } from '../../../experiments/small/pitch/sim.js';
import { REFEREE_VERSION, sheetAfter } from '../../../experiments/small/pitch/referee.js';
import { table as kitTable, newCode, cleanCode, linkFor, codeFromLink } from '../../../experiments/kit/room.js';

// The class itself runs here with stand-ins for sockets, storage and the platform base class, as room.test.mjs does.
// The page side is the real experiments/kit/room.js, joined to the class by a pair of in-memory sockets.
let source = await readFile(new URL('../src/index.mjs', import.meta.url), 'utf8');
source = source.replace("import { DurableObject } from 'cloudflare:workers';", 'class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }')
  .replace(/from '(\.\/[^']+)'/g, (_, p) => `from '${new URL('../src/' + p, import.meta.url).href}'`);
const { Table, handleTable } = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
const NativeResponse = globalThis.Response;
globalThis.Response = class { constructor(body, init) { return init?.status === 101 ? { ...init, body } : new NativeResponse(body, init); } };

class ServerSocket {
  constructor() { this.readyState = 1; this.frames = []; this.attachment = null; this.peer = null; }
  accept() {}
  send(text) { if (this.readyState !== 1) throw new Error('closed'); this.frames.push(JSON.parse(text)); this.peer?.deliver(text); }
  close(code, reason) { if (this.readyState === 3) return; this.readyState = 3; this.closed = { code, reason }; this.peer?.serverClosed(code); }
  serializeAttachment(c) { this.attachment = structuredClone(c); }
  deserializeAttachment() { return structuredClone(this.attachment); }
}
globalThis.WebSocketPair = class { constructor() { this[0] = { server: null }; this[1] = new ServerSocket(); this[0].server = this[1]; } };
const context = () => {
  const kept = new Map();
  return { sockets: [], kept, alarmAt: null, getWebSockets() { return this.sockets; }, acceptWebSocket(ws) { this.sockets.push(ws); },
    blockConcurrencyWhile: fn => fn(),
    storage: { get: async k => structuredClone(kept.get(k)), put: async (k, v) => { kept.set(k, structuredClone(v)); }, deleteAll: async () => { kept.clear(); }, setAlarm: async at => { ctx.alarmAt = at; } } };
};
let ctx;
// The protocol tests play at pisti tables: pisti has no referee, so any small integers make a move. Paper Pitch's
// referee has its own tests below.
const url = 'https://play.adamwhite.work/lab-api/table/pisti/ABCD';
const request = (path = '/lab-api/table/pisti/ABCD', { origin = 'https://play.adamwhite.work', method = 'GET', upgrade = 'websocket' } = {}) => new Request(`https://play.adamwhite.work${path}`, { method, headers: { ...(origin ? { Origin: origin } : {}), ...(upgrade ? { Upgrade: upgrade } : {}), 'CF-Connecting-IP': '203.0.113.2' } });
const settle = () => new Promise(r => setTimeout(r, 0));
async function raw(room) { const r = await room.fetch(request()); return r.webSocket.server; }
const say = (room, ws, q) => room.webSocketMessage(ws, typeof q === 'string' ? q : JSON.stringify(q));
const key = c => c.repeat(20);

// A page-side socket joined to a table object: what the browser's WebSocket would be.
function socketsFor(room) {
  return class PageSocket {
    constructor(address) {
      this.readyState = 0; this.address = address; PageSocket.made.push(this);
      room.fetch(request(new URL(address.replace(/^ws/, 'http')).pathname)).then(r => {
        this.server = r.webSocket.server; this.server.peer = this;
        if (this.readyState === 3) return;
        if (this.server.readyState === 3) { this.serverClosed(this.server.closed.code); return; }
        this.readyState = 1; this.onopen?.();
      });
    }
    send(text) { if (this.readyState !== 1) throw new Error('not open'); room.webSocketMessage(this.server, text); }
    deliver(text) { queueMicrotask(() => this.onmessage?.({ data: text })); }
    serverClosed(code) { if (this.readyState === 3) return; this.readyState = 3; queueMicrotask(() => this.onclose?.({ code })); }
    close() { if (this.readyState === 3) return; this.readyState = 3; if (this.server && this.server.readyState === 1) { this.server.readyState = 3; room.webSocketClose(this.server, 1000, ''); } }
    // The network drops: no close frame reaches the page until it notices.
    cut() { this.readyState = 3; if (this.server) { this.server.readyState = 3; room.webSocketClose(this.server, 1006, ''); } queueMicrotask(() => this.onclose?.({ code: 1006 })); }
    static made = [];
  };
}
function player(room, Socket, store, name, version = 1, game = 'pisti') {
  const seen = { states: [], moves: [], seats: [], games: [], agains: [], status: [] };
  const timers = { waits: [], setTimeout(fn, ms) { this.waits.push({ fn, ms }); return this.waits.length; }, clearTimeout() {}, run() { const w = this.waits.splice(0); for (const x of w) x.fn(); } };
  const t = kitTable({ game, version, name: () => name, Socket, where: { protocol: 'https:', host: 'play.adamwhite.work', href: 'https://play.adamwhite.work/small/pitch/' }, store, timers,
    onState: s => seen.states.push(s), onMove: (s, m, i) => seen.moves.push([i, s, ...m]), onSeats: s => seen.seats.push(s), onGame: g => seen.games.push(g), onAgain: s => seen.agains.push(s), onStatus: s => seen.status.push(s) });
  return { t, seen, timers };
}
const memory = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => { m.set(k, String(v)); }, m }; };

test('table paths: listed games only, four uppercase letters, exact path', () => {
  assert.deepEqual(tableName('/lab-api/table/pitch/ABCD'), { game: 'pitch', code: 'ABCD', name: 'pitch/ABCD' });
  for (const bad of ['/lab-api/table/pitch/abcd', '/lab-api/table/pitch/ABCDE', '/lab-api/table/pitch/open', '/lab-api/table/lantern-race/ABCD', '/lab-api/table/pitch/ABCD/', '/lab-api/table/constructor/ABCD', '/lab-api/room/pitch/ABCD']) assert.equal(tableName(bad), null, bad);
});

test('frames: exact fields, small integers, cleaned names, a byte limit', () => {
  assert.deepEqual(tableMessage(JSON.stringify({ t: 'hi', n: '  Ada  ', k: key('a'), v: 3 })), { t: 'hi', n: 'Ada', k: key('a'), v: 3 });
  assert.equal(tableMessage(JSON.stringify({ t: 'hi', n: '', k: key('a'), v: 1 })).n, 'Friend');
  assert.deepEqual(tableMessage(JSON.stringify({ t: 'm', i: 0, m: [1, -2, 3] })), { t: 'm', i: 0, m: [1, -2, 3] });
  assert.deepEqual(tableMessage('{"t":"again"}'), { t: 'again' });
  for (const bad of [{ t: 'hi', n: 'A', k: 'short', v: 1 }, { t: 'hi', n: 'A', k: key('a'), v: 0 }, { t: 'hi', n: 'A', k: key('a') + '!', v: 1 }, { t: 'hi', n: 'A', k: key('a'), v: 1, x: 1 },
    { t: 'm', i: -1, m: [1] }, { t: 'm', i: 0, m: [] }, { t: 'm', i: 0, m: [1.5] }, { t: 'm', i: 0, m: ['1'] }, { t: 'm', i: 0, m: Array(TABLE.ints + 1).fill(1) }, { t: 'm', i: TABLE.moves + 1, m: [1] }, { t: 'm', i: 0, m: [TABLE.span + 1] },
    { t: 'again', x: 1 }, { t: 'other' }, [], null]) assert.equal(tableMessage(JSON.stringify(bad)), null, JSON.stringify(bad));
  assert.equal(tableMessage('not json'), null);
  assert.equal(tableMessage(JSON.stringify({ t: 'hi', n: 'é'.repeat(140), k: key('a'), v: 1 })), null, 'over the byte limit');
});

test('state: seats by key, one order of moves, a vote from every seat for another game', () => {
  const t = freshTable(2, 7, 1000);
  assert.deepEqual(sit(t, { n: 'Ada', k: key('a'), v: 1 }, [], 9, 1001), { seat: 0 });
  assert.equal(move(t, 0, { i: 0, m: [5] }, 1002), 'early', 'no moves before every seat is taken');
  assert.deepEqual(sit(t, { n: 'Ben', k: key('b'), v: 1 }, [0], 9, 1003), { seat: 1 });
  assert.deepEqual(sit(t, { n: 'Cy', k: key('c'), v: 1 }, [0, 1], 9, 1004), { refuse: 'full' });
  assert.deepEqual(sit(t, { n: 'Ada again', k: key('a'), v: 1 }, [1], 9, 1005), { seat: 0 }, 'the same key gets its seat back');
  assert.deepEqual(sit(t, { n: 'Old', k: key('b'), v: 2 }, [0], 9, 1006), { refuse: 'version' });
  assert.equal(move(t, 0, { i: 0, m: [5, 6] }, 1010), 'ok');
  assert.equal(move(t, 1, { i: 0, m: [7] }, 1011), 'stale', 'a move for a place already taken');
  assert.equal(move(t, 0, { i: 0, m: [5, 6] }, 1012), 'again', 'the same move resent');
  assert.equal(move(t, 0, { i: 0, m: [5] }, 1012), 'stale', 'a different move for the same place');
  assert.equal(move(t, 1, { i: 2, m: [7] }, 1013), 'stale', 'a move from the future');
  assert.equal(move(t, 1, { i: 1, m: [7] }, 1014), 'ok');
  assert.deepEqual(t.log, [[0, 5, 6], [1, 7]]);
  assert.deepEqual(shown(t, [1]), [{ n: 'Ada again', on: false }, { n: 'Ben', on: true }]);
  assert.ok(!JSON.stringify(shown(t, [0, 1])).includes(key('a')), 'keys are never shown');
  assert.equal(again(t, 0, 33, 1020), false); assert.equal(again(t, 0, 33, 1021), false, 'one seat cannot vote twice');
  assert.equal(again(t, 1, 44, 1022), true);
  assert.deepEqual([t.game, t.seed, t.log, t.again], [1, 44, [], []]);
  // Alone at the table with a newer page: the table starts again on that version.
  assert.deepEqual(sit(t, { n: 'Ben', k: key('b'), v: 2 }, [], 55, 1030), { seat: 0 });
  assert.deepEqual([t.v, t.game, t.seed, t.seats[1]], [2, 0, 55, null]);
});

test('the route: origin, method, upgrade and its own limiter', async () => {
  const env = { TABLE_JOIN: { limit: async () => ({ success: true }) }, TABLE: { idFromName: n => n, get: n => ({ fetch: async () => new NativeResponse('reached ' + n) }) } };
  assert.equal(await (await handleTable(request(), env)).text(), 'reached pisti/ABCD');
  assert.equal((await handleTable(request('/lab-api/table/nope/ABCD'), env)).status, 404);
  assert.equal((await handleTable(request(undefined, { origin: 'https://evil.example' }), env)).status, 403);
  assert.equal((await handleTable(request(undefined, { method: 'POST' }), env)).status, 405);
  assert.equal((await handleTable(request(undefined, { upgrade: '' }), env)).status, 426);
  assert.equal((await handleTable(request(), { ...env, TABLE_JOIN: { limit: async () => ({ success: false }) } })).status, 429);
  assert.equal((await handleTable(request(), { ...env, TABLE_JOIN: { limit: async () => { throw new Error('down'); } } })).status, 429);
});

test('an early move from a cached page gets a refusal at the same index', async () => {
  ctx = context(); const room = new Table(ctx, {}), a = await raw(room);
  await say(room, a, { t: 'hi', n: '', k: key('a'), v: 1 });
  await say(room, a, { t: 'm', i: 0, m: [0] });
  assert.deepEqual(a.frames.at(-1), { t: 'refused', i: 0 });
  assert.deepEqual(ctx.kept.get('table').log, []);
});

test('an empty seat and malformed moves never block the next valid move, even without a server refusal', async () => {
  ctx = context(); const room = new Table(ctx, {}), Socket = socketsFor(room);
  const a = player(room, Socket, memory(), ''), b = player(room, Socket, memory(), '');
  a.t.open('ABCD'); await settle();
  assert.equal(a.t.move([0]), false);
  assert.equal(a.t.waiting, false);
  b.t.open('ABCD'); await settle();
  for (const bad of [[], Array(1), ['1'], [1.5], [NaN], [-TABLE.span - 1], [TABLE.span + 1], Array(TABLE.ints + 1).fill(0)]) {
    assert.equal(a.t.move(bad), false);
    assert.equal(a.t.waiting, false);
  }
  const valid = Array(TABLE.ints).fill(TABLE.span); valid[0] = -TABLE.span;
  assert.equal(a.t.move(valid), true); await settle();
  assert.deepEqual(b.seen.moves, [[0, 0, ...valid]]);
  assert.equal(a.t.waiting, false);
});

test('two friends: join, play in one order, drop, come back with the whole game, play again', async () => {
  ctx = context(); const room = new Table(ctx, {}); const Socket = socketsFor(room);
  const adaStore = memory(), benStore = memory();
  const ada = player(room, Socket, adaStore, 'Ada'), ben = player(room, Socket, benStore, 'Ben');
  assert.equal(ada.t.open('abcd'), true); await settle(); await settle();
  assert.equal(ada.seen.states.at(-1).seat, 0);
  assert.deepEqual(ada.seen.states.at(-1).seats, [{ n: 'Ada', on: true }, null]);
  assert.equal(ada.t.move([1]), false); await settle();
  assert.deepEqual(ada.seen.moves, [], 'a move before the second player sits is not accepted');
  ada.t.leave(); await settle();
  const ada2 = player(room, Socket, adaStore, 'Ada'); ada2.t.open('ABCD'); await settle(); await settle();
  assert.equal(ada2.seen.states.at(-1).seat, 0, 'the saved key keeps the seat');
  ben.t.open('ABCD'); await settle(); await settle();
  assert.equal(ben.seen.states.at(-1).seat, 1);
  assert.deepEqual(ada2.seen.seats.at(-1), [{ n: 'Ada', on: true }, { n: 'Ben', on: true }]);
  assert.equal(ada2.seen.states.at(-1).seed, ben.seen.states.at(-1).seed);

  assert.equal(ada2.t.move([3, 4]), true); assert.equal(ada2.t.move([9]), false, 'one move at a time');
  await settle(); await settle();
  assert.deepEqual(ada2.seen.moves, [[0, 0, 3, 4]], 'the sender applies its own move from the echo');
  assert.deepEqual(ben.seen.moves, [[0, 0, 3, 4]]);
  ben.t.move([5]); await settle(); await settle();
  assert.deepEqual(ada2.seen.moves, ben.seen.moves);

  // Ben's phone loses the network. Ada sees the light go out and plays on; Ben returns and gets everything.
  Socket.made.at(-1).cut(); await settle(); await settle();
  assert.deepEqual(ada2.seen.seats.at(-1), [{ n: 'Ada', on: true }, { n: 'Ben', on: false }]);
  assert.equal(ben.seen.status.at(-1), 'waiting');
  ada2.t.move([6]); await settle();
  ben.timers.run(); await settle(); await settle();
  assert.equal(ben.seen.status.at(-1), 'live');
  assert.deepEqual(ben.seen.states.at(-1).log, [[0, 3, 4], [1, 5], [0, 6]]);
  assert.equal(ben.seen.states.at(-1).seat, 1);
  assert.deepEqual(ada2.seen.seats.at(-1), [{ n: 'Ada', on: true }, { n: 'Ben', on: true }]);
  ben.t.move([7]); await settle(); await settle();
  assert.deepEqual(ada2.seen.moves.at(-1), [3, 1, 7]);

  // A third person with the code is told the table is full and is not let in.
  const cy = player(room, Socket, memory(), 'Cy'); cy.t.open('ABCD'); await settle(); await settle(); await settle();
  assert.equal(cy.seen.status.at(-1), 'full'); assert.equal(cy.seen.states.length, 0);
  // A page with other rules is refused while the two are playing.
  const old = player(room, Socket, adaStore, 'Ada', 2); old.t.open('ABCD'); await settle(); await settle(); await settle();
  assert.equal(old.seen.status.at(-1), 'version');
  // A stolen code without the key cannot take a seat; the key never appears in any frame sent to a page.
  for (const ws of ctx.sockets) assert.ok(!JSON.stringify(ws.frames).includes(adaStore.getItem('kit-room:pisti:ABCD')), 'no key in any frame');

  // The whole table survives the object being put away: a new instance reads it from storage.
  const woken = new Table(ctx, {}); await woken.ready;
  assert.deepEqual(woken.table.log, [[0, 3, 4], [1, 5], [0, 6], [1, 7]]);

  ada2.t.again(); await settle(); assert.deepEqual(ben.seen.agains, [0]);
  ben.t.again(); await settle(); await settle();
  assert.equal(ada2.seen.games.at(-1).game, 1); assert.deepEqual(ada2.seen.games.at(-1), ben.seen.games.at(-1));
  ada2.t.move([1]); await settle(); await settle();
  assert.deepEqual(ben.seen.moves.at(-1), [0, 0, 1], 'the new game counts moves from zero');
});

test('a move sent while the table could not be reached goes out again, once', async () => {
  ctx = context(); const room = new Table(ctx, {}); const Socket = socketsFor(room);
  const ada = player(room, Socket, memory(), 'Ada'), ben = player(room, Socket, memory(), 'Ben');
  ada.t.open('WXYZ'); await settle(); await settle(); ben.t.open('WXYZ'); await settle(); await settle();
  const adaSocket = Socket.made[0]; adaSocket.cut(); await settle();
  assert.equal(ada.t.move([8]), true, 'kept while offline'); assert.equal(ada.t.waiting, true);
  ada.timers.run(); await settle(); await settle(); await settle();
  assert.deepEqual(ben.seen.moves, [[0, 0, 8]]);
  assert.equal(ada.t.waiting, false);
  assert.equal(ctx.kept.get('table').log.length, 1, 'not added twice');
  // The same seat opened in a second tab takes over; the first is told and stops.
  const tab = kitTable({ game: 'pisti', version: 1, name: () => 'Ada', Socket, where: { protocol: 'https:', host: 'x', href: 'https://x/' }, store: ada.t && { getItem: () => ctx.kept.get('table').seats[0].k, setItem() {} }, timers: ada.timers });
  tab.open('WXYZ'); await settle(); await settle(); await settle();
  assert.equal(ada.seen.status.at(-1), 'closed');
});

test('limits: a flood closes the socket, and an idle table is deleted by its alarm', async () => {
  ctx = context(); const room = new Table(ctx, {});
  const ws = await raw(room); await say(room, ws, { t: 'hi', n: 'Ada', k: key('a'), v: 1 });
  assert.equal(ws.frames[0].t, 'you'); assert.ok(ctx.alarmAt > Date.now() + TABLE.idleMs - 5000);
  for (let i = 0; i < TABLE.messages + 2; i++) await say(room, ws, 'junk');
  assert.equal(ws.closed.code, 1008);
  room.table.touched = Date.now() - TABLE.idleMs - 1;
  await room.alarm();
  assert.equal(ctx.kept.size, 0); assert.equal(room.table, null);
  // An alarm that fires early (a move came since) only sets itself again.
  const ws2 = await raw(room); await say(room, ws2, { t: 'hi', n: 'Ada', k: key('a'), v: 1 }); ctx.alarmAt = null;
  await room.alarm(); assert.ok(ctx.alarmAt); assert.equal(ctx.kept.size, 1);
});

// Storage cost (security review round 2, 2026-12-01): every put and every setAlarm is a billed row written. Before this,
// each hi and each vote wrote twice even when nothing changed, so one socket at the 12-a-second frame limit wrote 24 rows
// a second (about 2 million a day) and a sender could open 60 such sockets a minute.
test('writes: a repeated hi or a vote that changes nothing writes no row; moves and votes have a write budget', async () => {
  ctx = context(); let writes = 0;
  const { put, setAlarm } = ctx.storage;
  ctx.storage.put = async (k, v) => { writes++; return put(k, v); };
  ctx.storage.setAlarm = async at => { writes++; return setAlarm(at); };
  const realNow = Date.now; let clock = realNow.call(Date); Date.now = () => clock;
  try {
    const room = new Table(ctx, {});
    const a = await raw(room); await say(room, a, { t: 'hi', n: 'Ada', k: key('a'), v: 1 });
    const first = writes; assert.ok(first >= 1 && first <= 2, 'taking a seat writes the table (and arms the alarm once)');
    for (let i = 0; i < 10; i++) await say(room, a, { t: 'hi', n: i % 2 ? 'Ada' : 'Bea', k: key('a'), v: 1 });
    await say(room, a, { t: 'again' });
    assert.equal(writes, first, 'a second hi on a seated socket, and a vote before every seat is taken, write nothing');
    assert.equal(a.closed, undefined);
    clock += 1000;
    const b = await raw(room); await say(room, b, { t: 'hi', n: 'Ben', k: key('b'), v: 1 });
    const seated = writes; assert.ok(seated - first <= 1, 'the second seat writes once: the alarm is already set');
    await say(room, a, { t: 'again' }); const voted = writes; assert.equal(voted - seated, 1);
    await say(room, a, { t: 'again' }); assert.equal(writes, voted, 'the same vote again writes nothing');
    // Two seats held by one sender, moving as fast as the frame limit allows: the budget closes the socket.
    let i = room.table.log.length, sent = 0;
    for (let s = 0; s < 10 && a.readyState === 1; s++, clock += 1000) {
      for (let f = 0; f < 10 && a.readyState === 1; f++) { await say(room, a, { t: 'm', i, m: [1] }); i = room.table.log.length; sent++; }
    }
    assert.equal(a.closed?.code, 1008, 'a socket over the write budget is closed');
    assert.ok(writes - voted <= TABLE.writes, `moves wrote ${writes - voted} rows from one socket`);
  } finally { Date.now = realNow; }
});

test('codes and links', () => {
  for (let i = 0; i < 50; i++) assert.match(newCode(), /^[A-HJ-NP-Z]{4}$/);
  assert.equal(cleanCode(' ab-cd '), 'ABCD'); assert.equal(cleanCode('abc'), ''); assert.equal(cleanCode('ab1cd'), 'ABCD');
  const where = { href: 'https://play.adamwhite.work/small/pitch/?look=1#x' };
  assert.equal(linkFor('ABCD', where), 'https://play.adamwhite.work/small/pitch/?room=ABCD&src=friend'); // src=friend since 128c1db2 (kit/friend.js)
  assert.equal(codeFromLink({ href: 'https://play.adamwhite.work/small/pitch/?room=abcd' }), 'ABCD');
  assert.equal(codeFromLink({ href: 'https://play.adamwhite.work/small/pitch/' }), '');
});

// Paper Pitch's referee (lab-ny6, 2026-12-01). Before it, the server took any small integers as a move: a seat could
// fill the 800-move list with junk the pages throw away, and then the friend's real move was refused ('long').
const pitchTable = seed => { const t = freshTable(2, seed, 1000); sit(t, { n: 'Ada', k: key('a'), v: REFEREE_VERSION }, [], 0, 1000); sit(t, { n: 'Ben', k: key('b'), v: REFEREE_VERSION }, [0], 0, 1001); t.seed = seed; return t; };

test('pitch: a seat cannot fill the move list with moves that do not count', () => {
  const t = pitchTable(6); // seed 6: seat 0 moves first
  let refused = 0;
  for (let i = 0; i < TABLE.moves + 5; i++) if (move(t, 0, { i: t.log.length, m: [9] }, 2000, 'pitch') === 'illegal') refused++;
  assert.equal(t.log.length, 0, 'junk never enters the list');
  assert.equal(refused, TABLE.moves + 5);
  const d = legal(create(8, 10, 0))[0];
  assert.equal(move(t, 1, { i: 0, m: [d] }, 2001, 'pitch'), 'illegal', 'not your turn');
  assert.equal(move(t, 0, { i: 0, m: [d, 1] }, 2002, 'pitch'), 'illegal', 'one direction per move');
  assert.equal(move(t, 0, { i: 0, m: [d] }, 2003, 'pitch'), 'ok', 'the real move still goes in');
  assert.equal(move(t, 0, { i: 0, m: [d] }, 2004, 'pitch'), 'again', 'a resend is still recognised');
  // Another rules version is not refereed, so a page and server deployed at different times never refuse each other.
  const other = pitchTable(6); other.v = REFEREE_VERSION + 1;
  assert.equal(move(other, 0, { i: 0, m: [9] }, 2005, 'pitch'), 'ok');
  // A game with no referee keeps the frame checks only.
  assert.equal(move(pitchTable(6), 1, { i: 0, m: [9, 9] }, 2006, 'pisti'), 'ok');
  assert.deepEqual(Object.keys(REFEREES), ['pitch']);
});

test('pitch: the referee counts the same moves as the page, through goals, bounces and the end of a match', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const t = pitchTable(seed), rng = mulberry32(seed * 31);
    let s = create(8, 10, seed % 2); const score = [0, 0]; let over = false, played = 0;
    while (!over && t.log.length < TABLE.moves) {
      // Now and then a junk move or the wrong seat, which both sides must refuse.
      if (rng() < 0.2) assert.equal(move(t, 1 - s.turn, { i: t.log.length, m: [legal(s)[0]] }, 3000, 'pitch'), 'illegal');
      const options = legal(s), d = options[Math.floor(rng() * options.length)];
      assert.equal(move(t, s.turn, { i: t.log.length, m: [d] }, 3000, 'pitch'), 'ok', `seed ${seed}, move ${t.log.length}`);
      apply(s, d); played++;
      if (s.winner >= 0) { score[s.winner]++; if (score[s.winner] >= 2) over = true; else s = create(8, 10, (seed + score[0] + score[1]) % 2); }
    }
    assert.ok(over, `seed ${seed}: the match ended in ${played} moves`);
    assert.equal(sheetAfter(t.seed, t.log), null, 'nothing counts after the match');
    for (let d = 0; d < 8; d++) for (const seat of [0, 1]) assert.equal(move(t, seat, { i: t.log.length, m: [d] }, 3001, 'pitch'), 'illegal');
  }
});

test('pitch: the referee knows the rules version the page opens its table with', async () => {
  const page = await readFile(new URL('../../../experiments/small/pitch/main.js', import.meta.url), 'utf8');
  assert.match(page, new RegExp(`table\\(\\{\\s*game: 'pitch', version: ${REFEREE_VERSION},`));
});

test('pitch: a junk move over the socket is refused and only the sender hears it', async () => {
  ctx = context(); const room = new Table(ctx, {});
  room.seed = () => 6;
  const pitch = async () => { const r = await room.fetch(request('/lab-api/table/pitch/ABCD')); return r.webSocket.server; };
  const a = await pitch(), b = await pitch();
  await say(room, a, { t: 'hi', n: 'Ada', k: key('a'), v: REFEREE_VERSION }); await say(room, b, { t: 'hi', n: 'Ben', k: key('b'), v: REFEREE_VERSION });
  const seat = a.frames[0].seat, mover = room.table.seed % 2 === seat ? a : b;
  const before = b.frames.length;
  await say(room, mover, { t: 'm', i: 0, m: [42] });
  assert.equal(room.table.log.length, 0);
  assert.deepEqual(mover.frames.at(-1), { t: 'refused', i: 0 }, 'the sender is told the move was refused');
  assert.ok(!(mover === a ? b : a).frames.slice(before).some(f => f.t === 'm'), 'the friend hears nothing');
  await say(room, mover, { t: 'm', i: 0, m: [legal(create(8, 10, 0))[0]] });
  assert.equal(room.table.log.length, 1);
});

test('pitch: a refused move is forgotten by the page, not sent again', async () => {
  ctx = context(); const room = new Table(ctx, {}); room.seed = () => 6; // seat 0 moves first
  const Socket = socketsFor(room);
  const ada = player(room, Socket, memory(), 'Ada', REFEREE_VERSION, 'pitch'), ben = player(room, Socket, memory(), 'Ben', REFEREE_VERSION, 'pitch');
  ada.t.open('ABCD'); await settle(); await settle(); ben.t.open('ABCD'); await settle(); await settle();
  const sent = () => ctx.sockets.reduce((n, ws) => n + ws.frames.filter(f => f.t === 'refused').length, 0);
  assert.equal(ben.t.move([0]), true, 'out of turn'); for (let i = 0; i < 6; i++) await settle();
  assert.equal(sent(), 1, 'refused once, and the page did not send it again');
  assert.equal(ben.t.waiting, false, 'the page can move again');
  assert.equal(room.table.log.length, 0);
  const d = legal(create(8, 10, 0))[0];
  assert.equal(ada.t.move([d]), true); for (let i = 0; i < 4; i++) await settle();
  assert.deepEqual(ben.seen.moves, [[0, 0, d]]);
});

// The worker bundles pitch/sim.js when it is deployed; the page loads the live one. If the rules change, the referee on
// an older deploy would refuse honest moves, so a rules change must raise the version (main.js and referee.js) and
// deploy lab-ai with the site. This pins the rules the referee runs: it fails when they change, as a reminder.
test('pitch: the referee rules are pinned to their version', async () => {
  const sim = await import('../../../experiments/small/pitch/sim.js');
  const s = sim.create(8, 10, 0);
  const text = JSON.stringify([REFEREE_VERSION, sim.RULES, Array.from(s.g.next), Array.from(s.g.bound), s.g.centre]) + sim.legal + sim.apply + sim.bounces;
  let h = 0x811c9dc5; for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  assert.equal(h >>> 0, 3360212690, 'pitch rules changed: raise REFEREE_VERSION and main.js table version together, then pin the new hash here');
});

// Sweep 2026-12-02: every open socket counted toward the 16, with no deadline to take a seat, so silent sockets kept
// friends out of a table. Now an unseated socket past TABLE.helloMs gives its place up when another socket arrives.
test('silent sockets past the hello deadline give their places up; a seated socket stays', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 2, 12) });
  ctx = context(); const room = new Table(ctx, {});
  const seated = await raw(room); await say(room, seated, { t: 'hi', n: 'Ada', k: key('a'), v: 1 });
  const silent = []; for (let i = 0; i < 15; i++) silent.push(await raw(room));
  const early = await raw(room); assert.equal(early.closed?.code, 4001, 'full while the silent sockets are young');
  t.mock.timers.tick(TABLE.helloMs);
  const friend = await raw(room);
  assert.equal(friend.closed, undefined, 'a friend gets in');
  assert.ok(silent.every(ws => ws.closed?.code === 4005), 'the silent sockets are closed');
  assert.equal(seated.closed, undefined, 'the seated socket stays');
  await say(room, friend, { t: 'hi', n: 'Bo', k: key('b'), v: 1 });
  assert.equal(friend.frames[0].t, 'you'); assert.equal(friend.frames[0].seat, 1);
});

// Review 2026-12-07 F15: after TABLE.moves moves the next place is TABLE.moves; the page's move there was dropped by the
// parser, so the page waited for it forever and sent it again on every reconnect.
test('a move past the move limit is refused once, and the page can go on', async () => {
  ctx = context();
  ctx.kept.set('table', { ...freshTable(2, 7, Date.now()), v: 1, seats: [{ k: key('a'), n: 'Ada' }, { k: key('b'), n: 'Ben' }], log: Array.from({ length: TABLE.moves }, (_, i) => [i % 2, 1]) });
  const room = new Table(ctx, {}); await room.ready;
  const Socket = socketsFor(room);
  const ada = player(room, Socket, { getItem: () => key('a'), setItem() {} }, 'Ada');
  ada.t.open('ABCD'); for (let i = 0; i < 4; i++) await settle();
  assert.equal(ada.seen.states.at(-1)?.log.length, TABLE.moves, 'the page has the whole list');
  assert.equal(ada.t.move([1]), true); for (let i = 0; i < 6; i++) await settle();
  const refused = ctx.sockets.flatMap(ws => ws.frames).filter(f => f.t === 'refused');
  assert.deepEqual(refused, [{ t: 'refused', i: TABLE.moves }], 'one explicit refusal');
  assert.equal(ada.t.waiting, false, 'the page is not left waiting');
  assert.equal(room.table.log.length, TABLE.moves);
});

// Review 2026-12-07 F4 (part): with no seat online, a page on another version may start the table again only with a seat's
// own key once moves are played; a stranger with the code may not erase the paused game.
test('a stranger on another version cannot erase a paused game; a seat\'s own key still can', () => {
  const t = freshTable(2, 7, 1000);
  sit(t, { n: 'Ada', k: key('a'), v: 1 }, [], 9, 1001); sit(t, { n: 'Ben', k: key('b'), v: 1 }, [0], 9, 1002);
  assert.equal(move(t, 0, { i: 0, m: [5] }, 1003), 'ok');
  assert.deepEqual(sit(t, { n: 'Cy', k: key('c'), v: 2 }, [], 55, 1004), { refuse: 'version' });
  assert.deepEqual([t.v, t.seed, t.log, t.seats.map(s => s.n)], [1, 7, [[0, 5]], ['Ada', 'Ben']], 'the game and both seats stay');
  assert.deepEqual(sit(t, { n: 'Ben', k: key('b'), v: 2 }, [], 55, 1005), { seat: 0 }, 'a seat holder on the new version starts it again, as before');
  // A table with seats but no moves yet: a newer page may still take it over (a friend who reloaded after a deploy).
  const u = freshTable(2, 7, 1000); sit(u, { n: 'Ada', k: key('a'), v: 1 }, [], 9, 1001);
  assert.deepEqual(sit(u, { n: 'Ben', k: key('b'), v: 2 }, [], 55, 1002), { seat: 0 });
});

// The war build through the room, in Node: machine players whose orders travel the wire as a person's would,
// a page that joins late, and a page that loses an order (the room must notice).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { runInNewContext } from 'node:vm';
import { Hill } from '../src/hill.mjs';
import { PROTO, decodeSealed } from '../src/protocol.mjs';
import { Host } from '../../../experiments/cinderhill/war/host.js';
import { CASTE, CG, CMD, KIND } from '../../../experiments/cinderhill/war/sim.js';
import { NetHost, WIRE, encodeOrder, decodeOrder, roomLink, roomOptions, roomSim } from '../../../experiments/cinderhill/war/wire.js';

globalThis.Response = class { constructor(body, init) { this.status = init?.status; this.webSocket = init?.webSocket; } };
function room() {
  const db = new DatabaseSync(':memory:'), clock = { t: 1000, timers: [] }, sockets = [];
  const sql = { exec: (q, ...p) => { const rows = db.prepare(q).all(...p); return { toArray: () => rows, one: () => rows[0] }; } };
  const ctx = { storage: { sql, transactionSync: f => { db.exec('BEGIN'); try { const r = f(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } } }, acceptWebSocket: ws => sockets.push(ws), getWebSockets: () => sockets.filter(s => s.open), id: { toString: () => 'test' } };
  const hill = new Hill(ctx, {}, { now: () => clock.t, setInterval: f => { clock.timers.push(f); return f; }, clearInterval: f => { clock.timers = clock.timers.filter(x => x !== f); } });
  const advance = ms => { for (let k = 0; k < ms; k += 50) { clock.t += 50; for (const f of clock.timers.slice()) f(); } };
  return { hill, advance };
}
/** A page: a NetHost joined to the room. `lose` drops the nth order it is handed (a broken page). */
function page(hill, { team = 0, bot = null, sim = WIRE, lose = 0, token = '', options = { seed: 77, mission: 'crossing', ai: {} } } = {}) {
  let n = 0, server = null;
  const p = { desync: 0, closed: null, text: [], token };
  p.net = new NetHost(options, { send: text => { if (server?.open) hill.message(server, text); }, team, bot });
  /** Join, or join again after a drop with the seat's token and the next tick this page needs. */
  p.join = () => {
    let attachment; const mine = server = {
      open: true,
      send: d => {
        if (mine !== server) return;
        if (typeof d === 'string') { const m = JSON.parse(d); p.text.push(m); if (m.t === 'welcome') { p.token = m.token; p.net.welcome(m); } else if (m.t === 'ack') p.net.ack(m); else if (m.t === 'desync') p.desync++; return; }
        const f = decodeSealed(d);
        if (lose) f.commands = f.commands.filter(c => c[3] <= 0 || ++n !== lose);
        p.net.sealed(f); p.net.run(1e6);
      },
      close: (code, why) => { mine.open = false; p.closed = { code, why }; },
      serializeAttachment: a => { attachment = a; }, deserializeAttachment: () => attachment,
    };
    hill.join(new Request(`https://x/room/abcd/ws?${new URLSearchParams({ proto: PROTO, game: 'war', sim, seed: 77, have: p.net.have, ...(p.token ? { token: p.token } : {}) })}`), () => ({ 0: {}, 1: server }));
  };
  p.drop = () => { server.open = false; };
  p.inFlight = m => hill.message(server, JSON.stringify(m));
  p.join();
  return p;
}

test('an order survives the wire: every field and list comes back as it went', () => {
  const o = { type: 8, team: 1, kind: 3, dig: 1, cells: [4, 5, 6, 7], on: false, x: -3 };
  assert.deepEqual(decodeOrder(encodeOrder(o)), { ...o, on: 0 });
  assert.deepEqual(decodeOrder(encodeOrder({ type: 1, points: [1, 2, 3, 4], under: [] })), { type: 1, points: [1, 2, 3, 4], under: [] });
});

test('the room load test requires completed seats and a compared hash', async () => {
  const source = readFileSync(new URL('../loadtest/warbot.mjs', import.meta.url), 'utf8').replace(/^import .*$/m, '');
  for (const [tick, result, compared, want] of [[0, 0, 0, 1], [20, 0, 0, 1], [20, 0, 1, 0], [12, 1, 1, 0]]) {
    let now = 0, exit;
    const timers = [];
    runInNewContext(source, {
      process: { argv: ['--ticks', '20'], exit: code => { exit = code; } },
      console: { log() {} },
      Date: { now: () => now },
      setInterval: fn => timers.push(fn),
      clearInterval() {},
      fetch: async () => ({ json: async () => ({ compared, mismatches: 0 }) }),
      NetHost: class { sim = { tick, result }; desync = null; post() {} },
      roomLink: ({ onStatus }) => { onStatus('live'); return { leave() {} }; },
      roomOptions: () => ({}), roomSim: () => 1,
    });
    now = 32000;
    await timers.at(-1)();
    assert.equal(exit, want, `tick ${tick}, result ${result}, compared ${compared}`);
  }
});

test('two machine players in a room stay identical for five minutes, and a late page catches up to them', () => {
  const { hill, advance } = room();
  const a = page(hill, { team: 0, bot: { team: 0, mind: 2 } }), b = page(hill, { team: 1, bot: { team: 1, mind: 1 } });
  advance(500); assert.equal(a.net.started, false, 'the lobby holds the sim');
  assert.equal(a.net.seats.size, 2); a.net.begin(); advance(3000 * 50);
  const late = page(hill, { team: 0 }); advance(3000 * 50);
  const s = hill.stats();
  assert.ok(a.net.sim.tick > 5900, `ran ${a.net.sim.tick}`);
  // The orders each page applied from the wire, not only the ones the room received (review 2026-12-07: `log.length >= 0`).
  const applied = net => net.log.map(o => `${o.tick}:${o.id}:${o.type}`);
  assert.ok(s.cmds > 20 && a.net.log.length > 20, `orders through the room: ${s.cmds}, applied: ${a.net.log.length}`);
  assert.deepEqual(applied(a.net), applied(b.net)); assert.deepEqual(applied(late.net), applied(a.net));
  assert.equal(s.mismatches, 0); assert.ok(s.compared > 200, `hashes compared: ${s.compared}`);
  assert.equal(a.net.sim.hash(), b.net.sim.hash()); assert.equal(late.net.sim.tick, a.net.sim.tick); assert.equal(late.net.sim.hash(), a.net.sim.hash());
});

test('a returning seat replays same-cell combat with the opposite spawn order', () => {
  const { hill, advance } = room();
  const options = { seed: 77, mission: 'crossing', ai: {}, blank: true, ants: 0, eggs: 0, larvae: 0, pupae: 0 };
  const seat = team => {
    const p = page(hill, { team, options, sim: roomSim(options) }), s = p.net.sim;
    for (const t of [team, 1 - team]) for (let k = 0; k < 10; k++) s.spawn(t, CASTE.MAJOR, 20 * s.L.sw + 74);
    return p;
  };
  const a = seat(0), b = seat(1);
  advance(500); b.drop(); a.net.begin(); advance(500);
  a.net.order({ type: CMD.DIET, share: 2 });
  advance(600 * 50);
  assert.equal(b.net.sim.tick, 0);
  b.join();
  assert.ok(a.net.sim.tick >= 600);
  assert.equal(b.net.sim.g(0, CG.DIET), 2);
  assert.deepEqual(b.net.hashes, a.net.hashes);
  assert.equal(b.net.sim.hash(), a.net.sim.hash());
  assert.ok(hill.stats().compared > 0);
  assert.equal(hill.stats().mismatches, 0);
});

test('a page that loses one order is told it has drifted', () => {
  const { hill, advance } = room();
  const a = page(hill, { team: 0, bot: { team: 0, mind: 2 } }), b = page(hill, { team: 1, lose: 3 });
  a.net.begin(); advance(1500 * 50);
  assert.ok(hill.stats().mismatches > 0, 'the room saw the difference'); assert.ok(a.desync + b.desync > 0);
  assert.notEqual(a.net.sim.hash(), b.net.sim.hash());
});

test('a page of another version, or of the other game, is sent away', () => {
  const { hill } = room();
  page(hill); const old = page(hill, { sim: WIRE + 1 });
  assert.equal(old.closed?.code, 4005);
});

test('a page that drops and comes back keeps its seat, and an order sent while it was away lands once', () => {
  const { hill, advance } = room();
  const a = page(hill, { team: 0, bot: { team: 0, mind: 2 } }), b = page(hill, { team: 1 });
  a.net.begin(); advance(400 * 50);
  const seat = b.net.seat; b.drop(); advance(100 * 50);
  assert.ok(a.net.sim.tick > b.net.sim.tick + 90, 'the room did not wait');
  b.net.order({ type: 4, team: 1, level: 2 }); /* typed while offline: kept, sent after the next welcome */
  const from = () => hill.log().commands.filter(c => c[1] === seat && c[3] > 0).length, before = from(); b.join(); advance(300 * 50);
  assert.equal(b.net.seat, seat); assert.equal(from(), before + 1, 'the order went through once');
  assert.equal(b.net.sim.tick, a.net.sim.tick); assert.equal(b.net.sim.hash(), a.net.sim.hash());
  assert.equal(hill.stats().mismatches, 0); assert.equal(a.desync + b.desync, 0);
});

test('a link with other rules cannot share the room', () => {
  const { hill } = room();
  const rules = { mission: 'crossing', bot: 2 };
  assert.notEqual(roomSim(rules), roomSim({ mission: 'crossing' })); assert.notEqual(roomSim(rules), roomSim({ mission: 'summer', bot: 2 })); assert.notEqual(roomSim(rules), roomSim({ ...rules, botSide: 0 }));
  const first = page(hill, { sim: roomSim(rules) }), same = page(hill, { sim: roomSim({ ...rules, botSide: 1 }) }), other = page(hill, { sim: roomSim({ mission: 'crossing' }) });
  assert.equal(first.closed, null); assert.equal(same.closed, null); assert.equal(other.closed?.code, 4005);
});

test('a Crossing room rejects revision 2 and current peers agree on the timid raid', () => {
  const { hill } = room();
  const rules = { mission: 'crossing', bot: 0 };
  const options = roomOptions({ code: 'ABCD', ...rules }), sim = roomSim(rules);
  const a = page(hill, { sim, options }), b = page(hill, { sim, options });
  const old = page(hill, { sim: 200372 }); // revision 2 handshake for Crossing, timid rival on side 1
  assert.equal(old.closed?.code, 4005);
  assert.equal(a.closed, null);
  assert.equal(b.closed, null);
  for (const { net } of [a, b]) {
    const s = net.sim;
    for (let i = 0; i < 3; i++) s.spawn(1, CASTE.MAJOR, s.door[1]);
    s.census();
    s.tick = s.cfg.duskTick * 0.6;
    net.inner.run(120);
    assert.ok(net.log.some(o => o.type === CMD.TRAIL && o.kind === KIND.RAID && o.team === 1));
  }
  assert.equal(a.net.sim.hash(), b.net.sim.hash());
});

test('the same orders played without a room give the same hill (the wire changes nothing)', () => {
  const { hill, advance } = room();
  const a = page(hill, { team: 0, bot: { team: 0, mind: 2 } }); page(hill, { team: 1, bot: { team: 1, mind: 0 } });
  a.net.begin(); advance(2000 * 50);
  const direct = new Host({ seed: 77, mission: 'crossing', ai: {} }), log = hill.log().commands;
  const rows = (Array.isArray(log) ? log : []).map(c => Array.from(c));
  const startAt = a.net.startAt; let k = 0;
  const orders = rows.filter(c => c[3] > 0 && c[0] > startAt).sort((x, y) => x[0] - y[0] || x[1] - y[1] || x[2] - y[2]);
  while (direct.sim.tick < a.net.sim.tick) { const r = startAt + 1 + direct.sim.tick; while (k < orders.length && orders[k][0] === r) { const c = orders[k++]; direct.sim.order({ ...decodeOrder(c, 3), id: c[2] * 4 + c[1], tick: direct.sim.tick }); } direct.tick(); }
  assert.ok(orders.length > 10, `orders in the room's log: ${orders.length}`);
  assert.equal(direct.sim.hash(), a.net.sim.hash());
});

test('a seat gives orders only to the colony its first HELLO named', async () => {
  const { CMD, CG } = await import('../../../experiments/cinderhill/war/sim.js');
  const { hill, advance } = room();
  const a = page(hill, { team: 0 }), b = page(hill, { team: 1 });
  advance(500); a.net.begin(); advance(500);
  // A page that writes the other team into its integers, and a second HELLO that claims the other side.
  b.net.post([-1, 0, 0]);
  b.net.post(encodeOrder({ type: CMD.RECALL, team: 0, on: 1 }));
  advance(1000);
  const g = (net, t, k) => net.sim.cg[t * CG.SIZE + k];
  assert.equal(g(a.net, 0, CG.RECALL), 0, 'team 0 untouched by seat of team 1');
  assert.equal(g(b.net, 0, CG.RECALL), 0);
  assert.equal(a.net.sim.hash(), b.net.sim.hash());
});

test('a page that reloads takes up its seat\'s order ids where they stopped', async () => {
  const { CG } = await import('../../../experiments/cinderhill/war/sim.js');
  const { hill, advance } = room();
  const a = page(hill, { team: 0 }), b = page(hill, { team: 1 });
  advance(500); a.net.begin(); advance(500);
  for (let k = 0; k < 4; k++) { b.net.order({ type: 4, share: 1 }); advance(200); }
  // Reload: a new page with the seat's token, its ids from 1 again.
  b.drop();
  const c = page(hill, { team: 1, token: b.token });
  assert.ok(c.text.find(m => m.t === 'welcome').next > 4);
  const dups = hill.stats().dups;
  c.net.order({ type: 4, share: 3 }); advance(1000);
  assert.equal(hill.stats().dups, dups, 'not taken for an order the room already has');
  assert.equal(a.net.sim.cg[1 * CG.SIZE + CG.DIET], 3, 'the order after the reload is applied');
});

test('reclaiming a live seat displaces the old page and preserves pending orders', () => {
  const { hill, advance } = room();
  const sim = roomSim({ mission: 'crossing' });
  const a = page(hill, { team: 0, sim }), b = page(hill, { team: 1, sim });
  advance(500); a.net.begin(); advance(500);
  b.net.order({ type: CMD.DIET, share: 1 });
  const c = page(hill, { team: 1, sim, token: b.token });
  // Even a message already in flight from the old socket cannot take the new page's next id.
  b.inFlight({ t: 'cmd', id: c.net.nextId, tick: hill.sealed + 1, cmd: { ints: encodeOrder({ type: CMD.DIET, team: 1, share: 0 }) } });
  c.net.order({ type: CMD.DIET, share: 3 });
  advance(1000);
  const orders = hill.log().commands.filter(o => o[1] === c.net.seat && o[3] === CMD.DIET);
  assert.deepEqual(orders.map(o => decodeOrder(o, 3).share), [1, 3]);
  assert.equal(b.closed?.code, 4006);
  assert.equal(a.net.sim.g(1, CG.DIET), 3);
  assert.equal(a.net.sim.hash(), c.net.sim.hash());
});

test('a displaced room link reports its status without reconnecting', () => {
  let ws, retries = 0;
  class Socket { constructor() { ws = this; } }
  const host = new NetHost();
  const link = roomLink({
    url: 'wss://x', code: 'ABCD', seed: 77, host: () => host, Socket,
    timers: { clearTimeout() {}, setTimeout() { retries++; } },
  });
  ws.onclose({ code: 4006 });
  assert.equal(link.status, 'replaced');
  assert.equal(retries, 0);
});

/** A page's real room link, joined to the room through a stand-in socket. `retries` counts reconnect timers. */
function linked(hill, sim) {
  const p = { retries: 0, host: new NetHost({ seed: 77, mission: 'crossing', ai: {} }) };
  class Socket {
    constructor(url) {
      const client = this; let attachment; this.readyState = 1;
      const server = {
        open: true,
        send: data => client.onmessage?.({ data }),
        close: code => { server.open = false; client.readyState = 3; client.onclose?.({ code }); },
        serializeAttachment: a => { attachment = a; }, deserializeAttachment: () => attachment,
      };
      this.send = text => { if (server.open) hill.message(server, text); };
      queueMicrotask(() => hill.join(new Request(url.replace(/^wss:/, 'https:')), () => ({ 0: {}, 1: server })));
    }
  }
  p.link = roomLink({ url: 'wss://x', code: 'ABCD', seed: 77, sim, host: () => p.host, Socket, timers: { clearTimeout() {}, setTimeout() { p.retries++; } } });
  return p;
}

test('a page and a room of different revisions part with the version message, in both directions', async () => {
  const rev = n => n * 100000 + (roomSim({ mission: 'crossing' }) % 100000);
  assert.equal(rev(WIRE), roomSim({ mission: 'crossing' }));
  for (const [roomRev, pageRev] of [[2, 3], [3, 2], [3, WIRE], [WIRE, 3]]) {
    const { hill, advance } = room();
    const first = linked(hill, rev(roomRev)); await null;
    const late = linked(hill, rev(pageRev)); await null;
    assert.equal(first.link.status, 'live', `revision ${roomRev} room`);
    assert.equal(late.link.status, 'version', `revision ${pageRev} page in a revision ${roomRev} room`);
    assert.equal(late.retries, 0, 'the refused page does not knock again');
    assert.equal(hill.stats().joins, 1); assert.equal(hill.stats().refused, 1);
    // The refused page changed nothing: the room keeps its revision, and the first page still plays.
    assert.equal(hill.stats().cfg.sim, rev(roomRev));
    first.host.begin(); advance(500); first.host.order({ type: CMD.DIET, share: 2 }); advance(1000);
    assert.deepEqual(hill.log().commands.filter(o => o[3] === CMD.DIET).map(o => decodeOrder(o, 3).share), [2]);
    assert.equal(first.link.status, 'live'); assert.equal(first.retries, 0);
  }
});

test('a page whose rules, map or rival come from another release than its room code gets another room number', async () => {
  const { probe } = await import('../../../experiments/cinderhill/war/wire.js'), { Host } = await import('../../../experiments/cinderhill/war/host.js');
  const whole = probe('stones');
  assert.equal(probe('stones'), whole, 'the same files give the same number');
  // An older map: one pile a cell nearer to one hill, as before rules version 10.
  const older = probe('stones', o => { const h = new Host(o), p = [...h.sim.pileAmount].findIndex(n => n > 0); h.sim.pileCell[p]++; return h; });
  assert.notEqual(older, whole);
  // An older rule: ants hatch with one health less.
  assert.notEqual(probe('stones', o => { const h = new Host(o); h.sim.hp[0]--; return h; }), whole);
});

test('a revision 2 room never displaces a seat, because a revision 2 page would retry a 4006 and take the seat back', () => {
  const { hill } = room();
  const sim = 200000 + (roomSim({ mission: 'crossing' }) % 100000);
  const a = page(hill, { team: 1, sim }), again = page(hill, { team: 1, sim, token: a.token });
  assert.equal(again.net.seat, a.net.seat);
  assert.equal(a.closed, null); assert.equal(again.closed, null);
});

test('a hash for a tick the room has not sealed sets no reference', () => {
  const { hill, advance } = room();
  const a = page(hill, { team: 0 }), b = page(hill, { team: 1 });
  advance(500); a.net.begin(); advance(500);
  const fake = [];
  for (let t = Math.ceil((hill.sealed + 40) / 20) * 20, k = 0; k < 20; k++, t += 20) fake.push(t);
  for (const t of fake) b.net.send(JSON.stringify({ t: 'hash', tick: t, h: 12345 }));
  advance(3000);
  assert.equal(a.desync, 0, 'the honest page is never told it drifted');
});

test('after the start, a new seat cannot join a colony another seat plays, and its orders for it are dropped', () => {
  const { hill, advance } = room();
  const a = page(hill, { team: 0 }), b = page(hill, { team: 1 });
  advance(500); a.net.begin(); advance(1000);
  const thief = page(hill, { team: 0 }); advance(500);
  thief.net.order({ type: 6, on: true }); thief.net.order({ type: 4, share: 0 }); advance(1000);
  assert.equal(a.net.seats.size, 2, 'the late seat holds no colony');
  assert.equal(a.net.sim.cg[0 * CG.SIZE + CG.RECALL] | 0, 0, 'its recall never reached colony 0');
  assert.equal(a.net.sim.hash(), b.net.sim.hash());
});

test('a flood of trail orders from one seat is cut to TRAILS_PER_SECOND a room second, on every page alike', () => {
  const { hill, advance } = room();
  const a = page(hill, { team: 0 }), b = page(hill, { team: 1 });
  advance(500); a.net.begin(); advance(1000);
  // The review's crafted order: points alternating between the two doors, each a map-wide search, ending on a closed cell.
  const sim = a.net.sim, sw = sim.L.sw, d = sim.door, far = [];
  for (let k = 0; k < 349; k++) far.push(d[k % 2] % sw, Math.floor(d[k % 2] / sw));
  far.push(0, 0);
  const t0 = Date.now();
  for (let k = 0; k < 39; k++) b.net.order({ type: 1, kind: 1, level: 2, points: far });
  advance(2000);
  assert.ok(Date.now() - t0 < 2500, `applying the flood took ${Date.now() - t0} ms`);
  assert.equal(a.net.sim.hash(), b.net.sim.hash());
  // The cap itself, with trails the sim would take (the crafted ones above are refused as too long by the sim anyway;
  // review 2026-12-07): 20 in one room second reach the sim at most 8 at a time, on both pages.
  const trails = net => net.log.filter(o => o.type === CMD.TRAIL && o.team === 1).length, before = trails(a.net);
  for (let k = 0; k < 20; k++) b.net.order({ type: CMD.TRAIL, kind: 1, level: 2, points: [d[1] % sw, Math.floor(d[1] / sw) + 1] });
  advance(1000);
  const sent = trails(a.net) - before;
  assert.ok(sent >= 1 && sent <= 2 * 8, `trails that reached the sim: ${sent}`); // the 20 can straddle two room seconds
  assert.equal(trails(b.net), trails(a.net)); assert.equal(a.net.sim.hash(), b.net.sim.hash());
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { HAUL_VERSION, unpackFrame } from '../public/haul/play/wire.js';
import { createHaul, stepHaul, setPull, ROUND_TICKS } from '../public/haul/play/sim.js';
import { practiceOrders } from '../public/haul/play/practice.js';
import { ARENA_API, POOL } from '../src/arena-config.mjs';
import { arenaFetch } from '../src/arena-http.mjs';
import { newGuest } from '../src/arena-identity.mjs';
import { FINAL_HARVEST_SPEED } from '../public/haul/play/rules.js';
import { setup, eloDelta } from './helpers/arena.mjs';

const mockBase = 'export class DurableObject { constructor(ctx,env) { this.ctx=ctx; this.env=env; } }';
const hook = registerHooks({ resolve(spec, context, next) {
  if (spec === 'cloudflare:workers') return { url: 'data:text/javascript,' + encodeURIComponent(mockBase), shortCircuit: true };
  return next(spec, context);
} });
const { ArenaMatch } = await import('../src/arena-match.mjs');
hook.deregister();

// Drive Worker upgrades, events and timers in-process. The simulation and wire codec are real.
function arena(t, kind = 'ranked', settings = {}, backingLadder) {
  if (!backingLadder) t.mock.timers.enable({ apis: ['Date', 'setInterval', 'setTimeout'], now: 100_000 });
  class Socket extends EventTarget {
    sent = [];
    accept() {}
    send(text) { this.sent.push(JSON.parse(text)); }
    close(code) { this.closed = code; this.dispatchEvent(new Event('close')); }
    input(data) { this.dispatchEvent(new MessageEvent('message', { data })); }
    frames() { return this.sent.filter(Array.isArray).map(unpackFrame); }
    result() { return this.sent.find(frame => frame.kind === 'result'); }
  }
  const originalResponse = globalThis.Response, originalPair = globalThis.WebSocketPair;
  let last;
  globalThis.WebSocketPair = class { 0 = {}; 1 = last = new Socket(); };
  globalThis.Response = class extends originalResponse {
    constructor(body, init) { if (init.status === 101) return init; super(body, init); }
  };
  t.after(() => {
    globalThis.Response = originalResponse;
    if (originalPair) globalThis.WebSocketPair = originalPair;
    else delete globalThis.WebSocketPair;
  });
  const players = settings.players ?? [crypto.randomUUID(), ['practice', 'bot'].includes(kind) ? null : crypto.randomUUID()];
  const claim = { id: crypto.randomUUID(), pool: POOL, season: 'opening', players, kind, expiresAt: Date.now() + 45_000, ...settings };
  let saved, alarmAt;
  const extra = new Map();
  const tasks = [];
  const ctx = { id: { name: claim.id, toString: () => 'arena-' + claim.id }, waitUntil(promise) { tasks.push(promise); }, storage: {
    kv: {
      get: key => structuredClone(key === 'match' ? saved : extra.get(key)),
      put(key, data) { if (key === 'match') saved = structuredClone(data); else extra.set(key, structuredClone(data)); },
      delete: key => extra.delete(key),
    },
    async setAlarm(at) { alarmAt = at; }, async deleteAlarm() { alarmAt = null; },
    async deleteAll() { saved = undefined; extra.clear(); },
  } };
  const ladder = backingLadder ?? {
    starts: 0, calls: [], receipts: new Map(), allow: true,
    async start(issued) {
      assert.deepEqual(issued, claim);
      assert.ok(alarmAt > Date.now(), 'durable recovery was armed before ladder confirmed start');
      this.starts++;
      return this.allow && Date.now() < issued.expiresAt;
    },
    async settle(issued, outcome) {
      assert.deepEqual(issued, claim);
      assert.deepEqual(saved.result, outcome, 'persist before delivery');
      this.calls.push(structuredClone(outcome));
      const prior = this.receipts.get(issued.id);
      if (prior) assert.deepEqual(outcome, prior, 'a retry cannot change a committed result');
      else this.receipts.set(issued.id, structuredClone(outcome));
      if (this.loseAck) { this.loseAck = false; throw new Error('lost ack'); }
      return { ok: true, applied: !prior };
    },
  };
  const metrics = [];
  const env = { METRICS: { writeDataPoint: point => metrics.push(point) },
    ARENA: { getByName: name => { assert.equal(name, POOL); return ladder; } } };
  let match = new ArenaMatch(ctx, env);
  return {
    players, claim, ladder, env, metrics, storage: ctx.storage,
    get match() { return match; }, get saved() { return saved; }, get alarmAt() { return alarmAt; },
    restart() { clearInterval(match.timer); match = new ArenaMatch(ctx, env); },
    async flush() { while (tasks.length) await Promise.all(tasks.splice(0)); },
    async upgrade(player, candidate = claim) {
      const response = await match.fetch(new Request('https://match/play', { headers: {
        Upgrade: 'websocket', 'x-arena-match': claim.id, 'x-arena-claim': JSON.stringify(candidate), 'x-arena-player': player,
      } }));
      return { status: response.status, socket: last };
    },
    async enter(seat) {
      const res = await this.upgrade(players[seat]);
      assert.equal(res.status, 101);
      await this.flush();
      return res.socket;
    },
    advance(ms, sockets = []) {
      // Keep virtual time and timer callbacks in step, independent of wall-clock scheduling.
      for (let elapsed = 0; elapsed < ms; elapsed += 50) {
        if (elapsed % 3000 === 0) for (const ws of sockets) ws.input('p');
        t.mock.timers.tick(Math.min(50, ms - elapsed));
      }
    },
  };
}

test('only reserved guests enter, and both must connect before the ladder confirms tick zero', async t => {
  const a = arena(t);
  assert.equal((await a.upgrade(crypto.randomUUID())).status, 403);
  assert.equal(a.saved, undefined);
  const left = await a.enter(0);
  left.input('[1,"pull",20]');
  a.advance(5000, [left]);
  assert.equal(left.frames().length, 0);
  assert.equal(a.ladder.starts, 0);
  const right = await a.enter(1);
  assert.equal(a.ladder.starts, 1);
  assert.equal(left.frames()[0].state.tick, 0);
  assert.deepEqual(right.frames()[0].state.pull, [0, 0]);
  assert.deepEqual(right.frames()[0].humans, [true, true]);
  assert.equal((await a.upgrade(crypto.randomUUID())).status, 403);
  left.input('[1,"pull",7]');
  right.input('[1,"pull",12]');
  a.advance(250);
  assert.deepEqual(left.frames().at(-1).state.pull, [7, 12]);
});

test('a rejected start produces a void without any simulation ticks', async t => {
  const a = arena(t);
  const left = await a.enter(0);
  a.ladder.allow = false;
  await a.enter(1);
  assert.equal(left.frames().length, 0);
  assert.deepEqual(left.result(), { kind: 'result', reason: 'void', winner: null });
  assert.equal(a.metrics.find(point => point.blobs[1] === 'terminal').blobs[5], 'refused');
});

test('an expired pre-start roster never launches and clears the waiting seat', async t => {
  const a = arena(t), left = await a.enter(0);
  a.advance(57_000);
  await a.match.alarm();
  assert.equal(a.ladder.starts, 0);
  assert.equal(left.frames().length, 0);
  assert.equal(left.result().reason, 'void');
  assert.ok(a.alarmAt > Date.now());
});

test('a settled match retains the result for a day, then releases its storage', async t => {
  const a = arena(t), day = 86_400_000;
  await a.enter(0);
  t.mock.timers.setTime(a.claim.expiresAt);
  await a.match.alarm();
  const settledAt = Date.now();
  assert.ok(Math.abs(a.alarmAt - settledAt - day) <= day / 4, 'cleanup alarm falls within 25% of one day');
  const deadline = a.alarmAt;
  a.restart();
  t.mock.timers.setTime(settledAt + day / 2);
  await a.match.alarm(); // A previously queued watchdog may arrive early.
  assert.equal((await a.enter(0)).result().reason, 'void');
  assert.equal(a.alarmAt, deadline);
  t.mock.timers.setTime(deadline);
  const purge = a.storage.deleteAll;
  a.storage.deleteAll = async () => { throw new Error('cleanup unavailable'); };
  await assert.rejects(a.match.alarm(), /cleanup unavailable/);
  assert.equal(a.saved.phase, 'settled');
  a.storage.deleteAll = purge;
  await a.match.alarm();
  assert.equal(a.saved, undefined);
  assert.equal((await a.upgrade(a.players[0])).status, 410);
  a.restart();
  await a.match.alarm();
  assert.equal(a.ladder.calls.length, 1);
});

test('the settlement retry alarm recovers a failed cleanup alarm write', async t => {
  const a = arena(t);
  await a.enter(0);
  const arm = a.storage.setAlarm;
  a.storage.setAlarm = async at => {
    if (at - Date.now() > 3_600_000) throw new Error('alarm unavailable');
    await arm(at);
  };
  t.mock.method(console, 'error', () => {});
  t.mock.timers.setTime(a.claim.expiresAt);
  await assert.rejects(a.match.alarm(), /alarm unavailable/);
  a.storage.setAlarm = arm;
  t.mock.timers.setTime(a.alarmAt);
  a.restart();
  await a.match.alarm();
  assert.ok(a.alarmAt - Date.now() > 18 * 3_600_000);
  assert.equal(a.saved.phase, 'settled');
  assert.equal(a.ladder.calls.length, 1);
});

test('revisiting a match settled before cleanup was introduced arms its alarm', async t => {
  const a = arena(t);
  a.storage.kv.put('match', { claim: a.claim, phase: 'settled', result: { reason: 'void', winner: null } });
  a.restart();
  assert.equal((await a.enter(0)).result().reason, 'void');
  assert.ok(a.alarmAt > Date.now());
  t.mock.timers.setTime(a.alarmAt);
  await a.match.alarm();
  assert.equal(a.saved, undefined);
  assert.equal(a.ladder.calls.length, 0);
});

test('a silent waiting connection must return before the other player can start', async t => {
  const a = arena(t), abandoned = await a.enter(0);
  a.advance(16_000);
  const right = await a.enter(1);
  assert.equal(abandoned.closed, 4004);
  assert.equal(a.ladder.starts, 0);
  assert.equal(right.frames().length, 0);
  const back = await a.enter(0);
  assert.equal(a.ladder.starts, 1);
  assert.equal(back.frames()[0].state.tick, 0);
});

test('reconnect resumes the same seat and allocation; replacing a socket ignores stale input and close', async t => {
  const a = arena(t), left = await a.enter(0), right = await a.enter(1);
  right.input('[1,"pull",12]');
  a.advance(1500, [left, right]);
  const frame = left.frames().at(-1);
  right.close(1000);
  a.advance(8000, [left]);
  assert.equal(left.frames().at(-1).state.tick, frame.state.tick);
  const back = await a.enter(1), replacement = await a.enter(1);
  assert.equal(back.closed, 4001);
  back.input('[1,"pull",0]');
  back.close(1000);
  assert.deepEqual(replacement.frames()[0].state, frame.state);
  a.advance(250, [left, replacement]);
  assert.equal(replacement.frames().at(-1).state.tick, frame.state.tick + 5);
  assert.deepEqual(replacement.frames().at(-1).state.pull, [0, 12]);
  replacement.close(1000);
  a.advance(5050, [left]); // 8s + 5.05s exceeds this seat's cumulative 12s.
  await a.flush();
  assert.deepEqual(left.result(), { kind: 'result', reason: 'forfeit', winner: 0 });
  assert.deepEqual(a.metrics.map(point => point.blobs), [
    [POOL, 'reconnect', 'ranked'], [POOL, 'terminal', 'ranked', 'forfeit', 'left'],
  ]);
});

test('a double drop waits for both reconnect windows and then voids', async t => {
  const a = arena(t), left = await a.enter(0), right = await a.enter(1);
  left.close(1000);
  a.advance(5000, [right]);
  right.close(1000);
  a.advance(8000);
  assert.equal(a.ladder.calls.length, 0);
  assert.equal((await a.upgrade(a.players[0])).status, 410);
  a.advance(5500);
  await a.flush();
  assert.deepEqual(a.ladder.calls, [{ reason: 'void', winner: null }]);
  assert.equal(a.metrics.find(point => point.blobs[1] === 'terminal').blobs[5], 'both-left');
});

test('the later leaver can still reclaim their seat and win by forfeit', async t => {
  const a = arena(t), left = await a.enter(0), right = await a.enter(1);
  left.input('[1,"pull",3]');
  left.close(1000);
  a.advance(8000, [right]);
  right.close(1000);
  a.advance(5500);
  const back = await a.enter(1);
  assert.deepEqual(back.result(), { kind: 'result', reason: 'forfeit', winner: 1 });
});

test('an interrupted running round is voided even when the object wakes only for its alarm', async t => {
  const a = arena(t);
  await a.enter(0); await a.enter(1);
  a.advance(1000);
  a.restart();
  await a.match.alarm();
  assert.deepEqual(a.ladder.calls, [{ reason: 'void', winner: null }]);
  assert.deepEqual(a.saved.result, { reason: 'void', winner: null }, 'the cause is not stored');
  assert.equal(a.metrics.find(point => point.blobs[1] === 'terminal').blobs[5], 'reset');
});

test('a missing initial watchdog leaves the guest able to retry admission', async t => {
  const a = arena(t);
  const arm = a.storage.setAlarm;
  a.storage.setAlarm = async () => { throw new Error('storage unavailable'); };
  await assert.rejects(a.upgrade(a.players[0]), /storage unavailable/);
  assert.equal(a.saved, undefined);
  assert.equal(a.ladder.starts, 0);
  a.storage.setAlarm = arm;
  await a.enter(0); await a.enter(1);
  assert.equal(a.ladder.starts, 1);
});

test('a server stall beyond the heartbeat timeout voids before either guest can forfeit', async t => {
  const a = arena(t), left = await a.enter(0), right = await a.enter(1);
  left.close(1000);
  t.mock.timers.setTime(Date.now() + 16_000);
  // A message can reach the remaining socket before the delayed server timer runs.
  right.input('p');
  a.match.wake();
  await a.flush();
  assert.deepEqual(right.result(), { kind: 'result', reason: 'void', winner: null });
  assert.equal(a.metrics.find(point => point.blobs[1] === 'terminal').blobs[5], 'stall');
});

test('a persisted horn survives a lost settlement acknowledgment, reset, retry and terminal reconnect', async t => {
  const a = arena(t), left = await a.enter(0), right = await a.enter(1);
  const direct = createHaul(1, { layout: 'short-haul' });
  setPull(direct, 0, 20);
  left.input('[1,"pull",20]');
  // Arena runs the forced harvest after a cracker bank at FINAL_HARVEST_SPEED ticks per wall tick.
  let walls = 0;
  while (!direct.result) {
    const steps = direct.cracker.owner !== null ? FINAL_HARVEST_SPEED : 1;
    for (let i = 0; i < steps && !direct.result; i++) stepHaul(direct);
    walls++;
  }
  assert.ok(walls < ROUND_TICKS, 'a banked cracker speeds up the duel clock');
  a.ladder.loseAck = true;
  const logged = t.mock.method(console, 'error', () => {});
  a.advance(walls * 50, [left, right]);
  await a.flush();
  const expected = { reason: 'horn', winner: direct.result.winner };
  assert.deepEqual(a.saved.result, expected);
  assert.deepEqual(left.frames().at(-1).state.banks, direct.banks);
  assert.equal(left.frames().at(-1).state.tick, ROUND_TICKS);
  assert.equal(left.result(), undefined);
  assert.equal(a.saved.phase, 'terminal');
  assert.equal(logged.mock.calls[0].arguments[0].message, 'Arena settlement pending retry');
  assert.ok(a.alarmAt > Date.now());
  a.restart();
  await a.match.alarm();
  assert.deepEqual(a.ladder.calls, [expected, expected]);
  assert.equal(a.ladder.receipts.size, 1);
  assert.deepEqual(a.metrics, [{ indexes: ['arena'], blobs: [POOL, 'terminal', 'ranked', 'horn',
    ['left', 'right'][expected.winner] ?? 'draw'], doubles: [1, Math.abs(direct.banks[0] - direct.banks[1]), 1] }]);
  const back = await a.enter(0);
  assert.deepEqual(back.sent, [{ kind: 'welcome', mode: 'ranked', seat: 0 }, { kind: 'result', ...expected }]);
});

test('Practice keeps its novice seat, follows the casual preset and reports the verified test retry', async t => {
  const a = arena(t, 'practice');
  a.env.ARENA_TEST_RETRY = '1';
  const left = await a.enter(0);
  assert.equal((await a.upgrade(crypto.randomUUID())).status, 403);
  assert.equal(left.sent[0].mode, 'practice');
  const expected = createHaul(1, { layout: 'short-haul' });
  for (let i = 0; i < ROUND_TICKS; i++) { practiceOrders(expected, 1); stepHaul(expected); }
  a.advance(45_000, [left]);
  await a.flush();
  const end = left.frames().at(-1);
  assert.deepEqual(end.state.banks, expected.banks);
  assert.deepEqual(end.humans, [true, false]);
  assert.deepEqual(end.state.result, expected.result);
  assert.equal(left.result().testRetryApplied, false);
  assert.equal(a.ladder.calls.length, 2);
  assert.equal(a.ladder.receipts.size, 1);
});

test('a queue bot uses its pinned layout, permits reconnect and wins after rated abandonment', async t => {
  const a = arena(t, 'bot', { bot: { id: 'tug', k: 16 }, layout: 'short-sugar', seed: 499 });
  const left = await a.enter(0);
  assert.equal(left.sent[0].mode, 'practice');
  assert.deepEqual(left.frames()[0].humans, [true, false]);
  assert.equal(left.frames()[0].state.layout, 'short-sugar');
  left.input('[1,"pull",4]');
  a.advance(2000, [left]);
  left.close(1000);
  a.advance(2500);
  const back = await a.enter(0);
  assert.equal(back.frames()[0].state.tick, left.frames().at(-1).state.tick);
  back.close(1000);
  a.advance(16_000);
  await a.flush();
  assert.deepEqual(a.ladder.calls, [{ reason: 'forfeit', winner: 1 }]);
  assert.equal((await a.enter(0)).result().reason, 'forfeit');
});

test('an abandoned unrated challenge voids after reconnect grace', async t => {
  const a = arena(t, 'bot', { bot: { id: 'tug', k: 0 } });
  const left = await a.enter(0);
  left.close(1000);
  a.advance(16_000);
  await a.flush();
  assert.deepEqual(a.ladder.calls, [{ reason: 'void', winner: null }]);
});

test('closing a ranked seat without an opening move voids for both seats', async t => {
  const a = arena(t), left = await a.enter(0);
  left.input('[1,"pull",20]'); // Before a live frame this cannot start a rated game.
  const right = await a.enter(1);
  right.input('p');
  right.input('[1,"pull",0]'); // No change to the starting allocation.
  right.close(1000);
  a.advance(15_000, [left]);
  await a.flush();
  assert.deepEqual(a.ladder.calls, [{ reason: 'void', winner: null }]);
  assert.equal((await a.enter(1)).result().reason, 'void');
  assert.equal(a.metrics.find(point => point.blobs[1] === 'terminal').blobs[5], 'no-move');
});

for (const recovery of ['restart', 'timer', 'watchdog']) test('abandonment survives a failed terminal write and ' + recovery + ' retry', async t => {
  const a = arena(t), left = await a.enter(0), right = await a.enter(1);
  left.input('[1,"pull",5]');
  right.close(1000);
  const put = a.storage.kv.put;
  let failures = recovery === 'restart' ? 1 : 2;
  a.storage.kv.put = (key, value) => {
    if (value.phase === 'terminal' && failures > 0) {
      failures--;
      throw new Error('write failed');
    }
    put(key, value);
  };
  t.mock.method(console, 'error', () => {});
  a.advance(12_000, [left]);
  if (recovery === 'restart') {
    assert.deepEqual(a.saved.result, { reason: 'forfeit', winner: 0 });
    await a.flush();
    a.restart();
    assert.equal((await a.enter(0)).result().reason, 'forfeit');
    return;
  }
  assert.equal(a.saved.phase, 'running');
  assert.deepEqual(a.ladder.calls, []);
  if (recovery === 'timer') a.advance(50);
  else {
    t.mock.timers.setTime(a.alarmAt + 1);
    await a.match.alarm();
  }
  await a.flush();
  assert.deepEqual(a.ladder.calls, [{ reason: 'forfeit', winner: 0 }]);
  assert.equal(left.result().reason, 'forfeit');
});

test('bot socket admission checks the reservation pinned on the first connection', async t => {
  const bot = { id: 'tug', elo: 1500, version: 'test', k: 32, day: 42 };
  const a = arena(t, 'bot', { bot });
  const original = await a.enter(0);
  for (const [key, value] of Object.entries({ id: 'pollen', elo: 1501, version: 'later', k: 0, day: 43 })) {
    assert.equal((await a.upgrade(a.players[0], { ...a.claim, bot: { ...bot, [key]: value } })).status, 409);
  }
  a.advance(250);
  assert.ok(original.frames().at(-1).state.tick > 0);
  assert.equal(original.closed, undefined);
});

test('leaving a rated bot opening before any order applies the loss after grace', async t => {
  const h = setup(t, 100_000, ['Date', 'setInterval']);
  const before = h.lobby(0), terms = before.bots.find(bot => bot.id === 'tug');
  const { match } = h.lobby(0, 'challenge', terms);
  const claim = h.arena.roster(match.id, h.ids[0]);
  const a = arena(t, 'bot', claim, h.arena);
  const left = await a.enter(0);
  assert.equal(left.frames()[0].state.tick, 0);
  left.close(1000);
  a.advance(11_950);
  assert.equal(h.lobby(0).recent.length, 0);
  a.advance(50);
  await a.flush();
  const { profile, recent } = h.lobby(0);
  const delta = eloDelta(before.profile.rating, terms.elo, 0, terms.k);
  assert.ok(delta < 0);
  assert.deepEqual([recent[0].reason, recent[0].delta, profile.rating, profile.botGames],
    ['forfeit', delta, before.profile.rating + delta, 1]);
  assert.deepEqual((await a.enter(0)).result(), { kind: 'result', reason: 'forfeit', winner: 1 });
});

test('a failed opening frame in a rated bot duel still voids after grace', async t => {
  const a = arena(t, 'bot', { bot: { id: 'tug', k: 32 } });
  const start = a.ladder.start.bind(a.ladder);
  a.ladder.start = async claim => {
    const ws = a.match.peers[0].ws;
    ws.send = () => { throw new Error('socket closed before the first frame'); };
    return start(claim);
  };
  t.mock.method(console, 'error', () => {});
  const left = await a.enter(0);
  assert.equal(left.frames().length, 0);
  assert.equal(left.closed, 1011);
  a.advance(12_000);
  await a.flush();
  assert.deepEqual(a.ladder.calls, [{ reason: 'void', winner: null }]);
});

// Anti-cheat round 2 (DECISIONS.md, "Anti-cheat, round 2"). The seed fixes a bot's opening: Marshal on seed 7
// commits 20 ants on the long layout, 16 on most seeds. On wrangler dev a page read the seed from the opening frame,
// predicted the opening, left and got a void. The frame now carries 0; the bot still plays from the real seed.
test('anti-cheat round 2: match frames hide the seed and the bot still plays its seeded opening', async t => {
  const a = arena(t, 'bot', { bot: { id: 'marshal', k: 16 }, layout: 'short-haul', seed: 7 });
  const left = await a.enter(0);
  a.advance(12_000, [left]);
  const frames = left.frames();
  assert.ok(frames.every(frame => frame.state.seed === 0));
  assert.equal(Math.max(...frames.map(frame => frame.state.pull[1])), 20, 'Marshal kept the opening drawn from seed 7');
});

// On wrangler dev, closing and reopening the match socket 8 times in 2.5 s applied 140 slider orders, against an
// allowance of about 45 (burst 20, then 10 a second), because each new socket started with a full allowance.
test('anti-cheat round 2: a fresh socket does not refill the seat message allowance', async t => {
  const a = arena(t, 'practice');
  let socket = await a.enter(0);
  for (let n = 0; n < 19; n++) socket.input('p');
  socket.close(1000);
  socket = await a.enter(0);
  socket.input('p');
  socket.input('p');
  assert.equal(socket.closed, 1008, 'the second socket inherits the drained allowance');
});

for (const reconnect of [false, true]) test(reconnect
  ? 'a started Arena match cannot forfeit a late reconnect to a stalled ledger'
  : 'a second player arriving at 13.5 seconds starts the reserved match despite a stalled ledger', async t => {
  const h = setup(t, Date.UTC(2026, 11, 22), ['Date', 'setInterval', 'setTimeout']);
  const a = arena(t, 'ranked', h.pair(0, 1), h.arena);
  const left = await a.enter(0);
  if (reconnect) {
    const right = await a.enter(1);
    left.input('[1,"pull",7]');
    right.close(1006);
    a.advance(10_500, [left]);
  } else {
    a.advance(13_500, [left]);
    assert.equal(a.claim.expiresAt - Date.now(), 1500);
  }
  t.mock.method(console, 'error', () => {});
  // No time advances until both lobby calls and the socket upgrade return.
  // An awaited refresh would leave the test pending with the fake clock stopped.
  const status = t.mock.fn(() => new Promise(() => {}));
  a.env.ROOM_LEDGER = { getByName: () => ({ status }) };
  a.env.ARENA_MATCH = { getByName: () => a.match };
  a.env.ARENA_SECRET = crypto.randomUUID();
  const guest = await newGuest(a.env.ARENA_SECRET, Date.now(), a.players[1]);
  const origin = 'https://arena.test';
  const refresh = new Request(origin + ARENA_API + 'status', { headers: { Origin: origin, Cookie: guest.pair } });
  assert.equal((await (await arenaFetch(refresh, a.env)).json()).match.id, a.claim.id);
  const retry = new Request(origin + ARENA_API + 'join', { method: 'POST', headers: { Origin: origin, Cookie: guest.pair } });
  assert.equal((await (await arenaFetch(retry, a.env)).json()).match.id, a.claim.id);
  const request = new Request(origin + ARENA_API + 'play?match=' + a.claim.id + '&v=' + HAUL_VERSION,
    { headers: { Origin: origin, Cookie: guest.pair, Upgrade: 'websocket' } });
  assert.equal((await arenaFetch(request, a.env)).status, 101);
  await a.flush();
  a.advance(2000, [left]);
  assert.equal(a.saved.phase, 'running');
  if (reconnect) assert.equal(a.match.remaining[1], 1500);
  else assert.equal(left.frames()[0].state.tick, 0);
  assert.equal(status.mock.callCount(), 1, 'both lobby calls shared a single stalled refresh');
});

test('Arena counts waiting, grace and delayed settlement and finishes a round after closure', async t => {
  const a = arena(t);
  const reports = [];
  a.env.ROOM_LEDGER = { getByName: () => ({ report(row) {
    reports.push(row);
    return { open: false, reason: 'budget-day', until: 86_400_000 };
  } }) };
  t.mock.method(console, 'error', () => {});
  const left = await a.enter(0);
  a.advance(10_000, [left]);
  const right = await a.enter(1);
  a.advance(2000, [left, right]);
  right.close(1000);
  a.advance(10_000, [left]);
  const back = await a.enter(1);
  a.advance(38_000, [left, back]);
  await a.flush();
  assert.equal(reports.length, 1);
  assert.equal(reports[0].objectKey, 'arena-' + a.claim.id);
  assert.ok(reports[0].epoch);
  assert.equal(reports[0].totalMs, 60_000);
  assert.equal(a.saved.phase, 'running');
  a.ladder.loseAck = true;
  a.advance(5000, [left, back]);
  await a.flush();
  assert.equal(a.saved.phase, 'terminal');
  a.advance(5000);
  await a.match.alarm();
  await a.flush();
  assert.equal(left.result().reason, 'horn');
  assert.equal(reports.length, 2);
  assert.deepEqual(reports[1], { ...reports[0], totalMs: 70_000 });
});

test('Arena leaves its result cleanup alarm alone after one failed final report', async t => {
  const a = arena(t, 'practice');
  const attempts = [];
  t.mock.method(console, 'error', () => {});
  a.env.ROOM_LEDGER = { getByName: () => ({ report(row) {
    attempts.push(row);
    if (attempts.length === 1) throw new Error('unavailable');
    return { open: true };
  } }) };
  const left = await a.enter(0);
  a.advance(45_000, [left]);
  await a.flush();
  assert.equal(left.result().reason, 'horn');
  assert.equal(a.alarmAt, a.saved.deleteAt);
  assert.equal(attempts.length, 1);
  a.advance(1000);
  await a.flush();
  assert.equal(attempts.length, 1);
  assert.equal(attempts[0].totalMs, 45_000);
  assert.equal(a.alarmAt, a.saved.deleteAt);
});

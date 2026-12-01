import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { handleBoard, LIMITS, BOARD, DAILY, BOT_NAMES } from '../src/board.mjs';
import { slingBots, slingGarden, slingProof, slingSeed, seederFor, proverFor } from '../src/bots.mjs';
import { DT, daily, solve, create, select, choose, launch, resolve, step, score } from '../../../experiments/sling/sim.js';
import { PROOF, readProof, replay, judge } from '../../../experiments/sling/proof.mjs';
import { play } from '../../../experiments/sling/policies.mjs';

// Sling's daily board with a server-side proof (2026-11-30). The Board class runs as in the Worker (index.mjs loaded with a
// stand-in for the platform base class, as pulse.test.mjs does), on real SQLite.
let source = await readFile(new URL('../src/index.mjs', import.meta.url), 'utf8');
source = source.replace("import { DurableObject } from 'cloudflare:workers';", 'class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }')
  .replace(/from '(\.\/[^']+)'/g, (_, p) => `from '${new URL('../src/' + p, import.meta.url).href}'`);
const { Board } = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));

const DAY = '2026-11-30', T0 = Date.UTC(2026, 10, 30, 12), ID = n => `player-${String(n).padStart(4, '0')}-0123456789abcdef`, R = n => `run-${String(n).padStart(20, '0')}`;
function fakeSql() {
  const db = new DatabaseSync(':memory:');
  return { db, exec: (q, ...binds) => { const st = db.prepare(q); const rows = /^\s*SELECT/i.test(q) ? st.all(...binds) : (st.run(...binds), []); return { toArray: () => rows }; } };
}
function fakeEnv() {
  const objects = new Map();
  return {
    objects,
    PER_IP: { limit: async () => ({ success: true }) },
    BOARD: { idFromName: n => n, get: id => {
      if (!objects.has(id)) { const sql = fakeSql(); const b = new Board({ storage: { sql } }, {}); b.sql = sql; objects.set(id, b); }
      const b = objects.get(id);
      return { top: async (...a) => b.top(...a), put: async (...a) => b.put(...a), remove: async (...a) => b.remove(...a), start: async (...a) => b.start(...a), pulse: async (...a) => b.pulse(...a) };
    } },
  };
}
const ctx = () => ({ waitUntil() {} });
const post = (body, game = 'sling-daily') => new Request(`https://play.adamwhite.work/lab-api/board/${game}`, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers: { Origin: 'https://play.adamwhite.work', 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.5' } });
const get = game => new Request(`https://play.adamwhite.work/lab-api/board/${game}`);

// A player as the page records one (main.js fling): aim ticks of waiting before each throw, then [tick, flower, kind,
// dx, dy] with the pull rounded to 1/100, then launch. In the steady pace the page's clock is at least ticks / 60 s, so the
// score it shows is score(seeds, ticks / 60).
function player(l, shots, aim = 0) {
  const s = create(l), t = [];
  for (const sh of shots) {
    for (let i = 0; i < aim + (sh.wait || 0); i++) step(s);
    select(s, sh.from); choose(s, sh.kind || 'd');
    const dx = Math.round(sh.dx * 100) / 100, dy = Math.round(sh.dy * 100) / 100;
    t.push([s.tick, s.selected, s.kind, dx, dy]); launch(s, dx, dy); resolve(s);
  }
  return { s, p: { d: l.daily, t }, sc: score(s.seeds, s.tick * DT) };
}
const garden = daily(DAY), route = solve(garden).shots;
// Aiming time that leaves the wind and the bird where the route expects them: whole periods of both (240 and the bird's).
const gcd = (a, b) => (b ? gcd(b, a % b) : a), CYCLE = garden.birds.reduce((c, b) => c * b.period / gcd(c, b.period), garden.windPeriod);

test('a real run replays to its own score; the shape and the bounds', () => {
  for (const aim of [0, CYCLE, 2 * CYCLE]) {
    const { s, p, sc } = player(garden, route, aim);
    assert.equal(s.status, 'won', `aim ${aim}: the route wins on the page`);
    assert.deepEqual(judge(garden, p, sc), { why: '', ticks: s.tick }, `aim ${aim}: the replay agrees`);
    assert.equal(judge(garden, JSON.parse(JSON.stringify(p)), sc).why, '', 'and after a trip through JSON');
    assert.equal(judge(garden, p, sc - 7).why, '', 'more seconds than the clock needed (a slow aimer) is fine');
  }
  // In the quick pace a tick spent aiming is 1/81 s of the clock: a run that aimed is allowed that many fewer seconds.
  const { p, s } = player(garden, route, CYCLE);
  const flight = player(garden, route, 0).s.tick, quick = score(s.seeds, ((s.tick - flight) / PROOF.fast + flight) * DT);
  assert.equal(judge(garden, p, quick).why, '', 'the quick pace is not refused');
  const bad = [null, [], {}, { d: DAY }, { d: DAY, t: [] }, { d: DAY, t: p.t, x: 1 }, { d: 'today', t: p.t }, { d: DAY, t: [[1, 0, 'd', 1]] },
    { d: DAY, t: [[1.5, 0, 'd', 1, 1]] }, { d: DAY, t: [[-1, 0, 'd', 1, 1]] }, { d: DAY, t: [[5, 0, 'x', 1, 1]] }, { d: DAY, t: [[5, 0, 'd', NaN, 1]] },
    { d: DAY, t: [[5, 0, 'd', 1, 2000]] }, { d: DAY, t: [[5, 99, 'd', 1, 1]] }, { d: DAY, t: [[PROOF.ticks + 1, 0, 'd', 1, 1]] }, { d: DAY, t: [[9, 0, 'd', 1, 1], [9, 0, 'd', 1, 1]] },
    { d: DAY, t: Array.from({ length: PROOF.throws + 1 }, (_, i) => [i * 100, 0, 'd', -40, 60]) }];
  for (const b of bad) assert.equal(readProof(b), null, JSON.stringify(b)?.slice(0, 80));
});

test('forged scores and forged throws are refused', () => {
  const { p, sc, s } = player(garden, route, CYCLE);
  // The clock may have run at the quick pace while aiming, so a claim is refused when it is under the run's ticks at
  // that pace (less a tick per throw); two seconds under is always refused.
  const forged = score(s.seeds, Math.floor(s.tick * DT / PROOF.fast) - 2);
  assert.equal(judge(garden, p, forged).why, 'time', 'fewer seconds than the run took');
  assert.equal(judge(garden, p, score(s.seeds, 0)).why, 'time', 'no time at all');
  const tight = player(garden, route, 0);
  assert.equal(judge(garden, tight.p, score(tight.s.seeds, Math.floor(tight.s.tick * DT) - 2)).why, 'time', 'a run with no aiming: two seconds under');
  assert.equal(judge(garden, p, 999_000).why, 'seeds', 'the best score a garden allows');
  assert.equal(judge(garden, p, sc + 1000).why, 'seeds', 'one seed fewer');
  assert.equal(judge(garden, p, sc - 1000).why, 'seeds', 'one seed more is not this run either');
  assert.equal(judge(garden, { ...p, t: p.t.slice(0, -1) }, sc).why, 'lost', 'the last throw left out: the garden is not won');
  const nudged = p.t.map((x, i) => (i === 0 ? [x[0], x[1], x[2], x[3] + 40, x[4] - 30] : x));
  assert.notEqual(judge(garden, { ...p, t: nudged }, sc).why, '', 'a different first pull is a different run');
  // A throw while the last seed is still flying, from a flower that does not exist, of a kind not in the pouch.
  assert.equal(judge(garden, { ...p, t: [p.t[0], [p.t[0][0] + 2, 0, 'd', -40, 60], ...p.t.slice(1)] }, sc).why, 'throw');
  assert.equal(judge(garden, { ...p, t: [[p.t[0][0], 9, 'd', p.t[0][3], p.t[0][4]], ...p.t.slice(1)] }, sc).why, 'throw');
  assert.equal(judge(garden, { ...p, t: [[p.t[0][0], 0, 'a', p.t[0][3], p.t[0][4]], ...p.t.slice(1)] }, sc).why, 'throw');
  // Another day's garden, or the right day named on another garden.
  assert.equal(judge(garden, { ...p, d: '2026-12-01' }, sc).why, 'day');
  assert.notEqual(judge(daily('2026-12-01'), { ...p, d: '2026-12-01' }, sc).why, '');
  assert.equal(s.status, 'won');
});

test('mutation: with the time or seed check taken out of proof.mjs, the forged scores above get through', async () => {
  const text = await readFile(new URL('../../../experiments/sling/proof.mjs', import.meta.url), 'utf8');
  const mutate = async (...swaps) => {
    let src = text;
    for (const [from, to] of swaps) { assert.ok(src.includes(from), 'the mutation applies'); src = src.replace(from, to); }
    src = src.replace("from './sim.js'", `from '${new URL('../../../experiments/sling/sim.js', import.meta.url).href}'`);
    return (await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'))).judge;
  };
  const { p, sc, s } = player(garden, route, CYCLE), forged = score(s.seeds, 0);
  assert.equal(judge(garden, p, forged).why, 'time');
  const noTime = await mutate(["if (sc > r.best) return no('time');", '']);
  assert.equal(noTime(garden, p, forged).why, '', 'without the time check the forged time passes: the check is what refuses it');
  const noSeeds = await mutate(["Math.floor((1_000_000 - sc) / 1000) !== r.seeds", 'false']);
  assert.equal(noSeeds(garden, p, sc - 1000).why, '', 'without the seed check another seed count passes');
  // launch() itself refuses a throw while a seed flies; replay must not let such a throw pass silently.
  const noLaunch = await mutate(['if (!launch(s, dx, dy)) return null;', 'launch(s, dx, dy);'], [' || busy(s)) return null;', ') return null;']);
  assert.equal(noLaunch(garden, { ...p, t: [p.t[0], [p.t[0][0] + 2, 0, 'd', -40, 60], ...p.t.slice(1)] }, sc).why, '', 'without the launch check a throw in flight is ignored and the post passes');
});

test('replay cost: the longest proof the bounds allow', () => {
  // The route's throws, the last one at the tick cap: about PROOF.ticks sim steps, most of them idle aiming.
  const t = player(garden, route, 0).p.t, last = t.length - 1, shift = PROOF.ticks - t[last][0];
  const s = create(garden, { extra: PROOF.extra }); let worst = 0;
  const long = { d: DAY, t: t.map((x, i) => (i === last ? [x[0] + shift, ...x.slice(1)] : x)) };
  for (let k = 0; k < 3; k++) { const t0 = performance.now(); judge(garden, long, 1); worst = Math.max(worst, performance.now() - t0); }
  console.log(`replay of ${PROOF.ticks} ticks: ${worst.toFixed(0)} ms (worst of 3)`);
  assert.ok(worst < 2000, `${worst.toFixed(0)} ms`);
  assert.ok(s.left.d >= 2);
  // The body cap holds the longest proof the page can make: PROOF.throws throws with 6-digit ticks and long pulls.
  const body = { id: ID(1), n: 'ÇÇÇÇÇÇÇÇÇÇÇÇÇÇÇÇ', s: 999_000, r: 'r'.repeat(64), p: { d: DAY, t: Array.from({ length: PROOF.throws }, (_, i) => [299_000 + i, 12, 'd', -100.25, -100.25]) } };
  assert.ok(new TextEncoder().encode(JSON.stringify(body)).length <= BOARD.proofBody, `${new TextEncoder().encode(JSON.stringify(body)).length} bytes`);
});

test('the bots are real runs, and a Quick bot run replays as a proof to its own score', () => {
  assert.equal(seederFor('sling-daily'), slingBots); assert.equal(seederFor('sling'), null);
  assert.equal(proverFor('sling-daily'), slingProof); assert.equal(proverFor('sling'), slingProof); assert.equal(proverFor('lantern-daily'), null);
  const rows = slingBots(DAY), runs = play(garden, slingSeed(DAY));
  assert.deepEqual(rows.map(r => r.id), Object.keys(runs).filter(k => runs[k].status === 'won').map(k => `bot:${k}`));
  for (const r of rows) { assert.equal(r.n, BOT_NAMES[r.id.slice(4)]); assert.equal(r.s, score(runs[r.id.slice(4)])); }
  assert.equal(rows[0].s, player(garden, route, 0).sc, 'Quick bot is the solver route at par');
  for (let i = 1; i < rows.length; i++) assert.ok(rows[i].s < rows[i - 1].s, 'Quick, Careful, Shaky: each below the one before');
  assert.deepEqual(slingBots(DAY), rows, 'the same day gives the same rows');
  const quick = player(garden, route, 0);
  assert.equal(judge(garden, quick.p, rows[0].s).why, '', "the replay accepts the bot's own score");
});

test('the garden is kept in the board\'s storage and read back', () => {
  const sql = fakeSql(); sql.exec('CREATE TABLE meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)');
  assert.deepEqual(slingGarden(DAY, sql), garden);
  const kept = JSON.parse(sql.db.prepare("SELECT v FROM meta WHERE k = 'garden'").get().v); assert.equal(kept.daily, DAY);
  // A kept garden is what is read: a mark put into it comes back (the sim's own cache is fed from storage).
  sql.exec("UPDATE meta SET v = ? WHERE k = 'garden'", JSON.stringify({ ...kept, idea: 'from storage' }));
  slingGarden('2026-12-01'); assert.equal(slingGarden(DAY, sql).idea, 'from storage');
  slingGarden('2026-12-01', sql); assert.equal(JSON.parse(sql.db.prepare("SELECT v FROM meta WHERE k = 'garden'").get().v).daily, '2026-12-01', 'a new day replaces it');
});

test('through the Worker: tickets, proofs, old pages, bots ranked apart, the body cap', async () => {
  assert.ok(DAILY.includes('sling-daily')); assert.deepEqual(LIMITS['sling-daily'], LIMITS.sling);
  const env = fakeEnv(); let now = T0; const deps = { now: () => now };
  const send = async (body, game) => { const res = await handleBoard(post(body, game), env, ctx(), deps); return { status: res.status, body: await res.json() }; };
  const { p, sc, s } = player(garden, route, CYCLE);
  // An old page: a ticket, a real wait, a score and no throws. Refused on the old board and on the new one.
  for (const game of ['sling', 'sling-daily']) {
    assert.equal((await send({ start: true, r: R(1) }, game)).status, 200);
    now += 60_000; assert.deepEqual(await send({ id: ID(1), n: 'Old', s: 994_000, r: R(1) }, game), { status: 422, body: { error: 'run' } }, `${game}: no throws`);
  }
  // A proof needs a ticket; p is refused outright on a board without proofs and when it is not an object.
  assert.equal((await send({ id: ID(2), n: 'Ada', s: sc, p }, 'sling-daily')).status, 400);
  assert.equal((await send({ id: ID(2), n: 'Ada', s: 5, r: R(2), p: { d: DAY, t: [[1, 0, 'd', 1, 1]] } }, 'lantern-daily')).status, 400);
  assert.equal((await send({ id: ID(2), n: 'Ada', s: sc, r: R(2), p: [1] }, 'sling-daily')).status, 400);
  // The script from the ticket review: take a ticket, wait 0.5 s, post 999,000. Now refused, with any throws it can name.
  await send({ start: true, r: R(3) }); now += 500;
  assert.equal((await send({ id: ID(3), n: 'Mallory', s: 999_000, r: R(3), p }, 'sling-daily')).status, 422);
  // A real run: ticket at the start, the score with its throws after the run's own time.
  await send({ start: true, r: R(4) }); now += Math.ceil(s.tick * 1000 / 60) + 900;
  assert.equal((await send({ id: ID(4), n: 'Ada', s: score(s.seeds, 0), r: R(4), p })).status, 422, 'the forged score is refused and spends nothing');
  const ok = await send({ id: ID(4), n: 'Ada', s: sc, r: R(4), p });
  assert.equal(ok.status, 200); assert.equal(ok.body.place, 1, 'a place counts people only');
  assert.deepEqual(ok.body.rows.filter(r => !r.b), [{ n: 'Ada', s: sc }]);
  assert.ok(ok.body.rows.some(r => r.b === 1 && r.n === 'Quick bot' && r.s > sc), 'the Quick bot sits above with its label');
  assert.deepEqual(await send({ id: ID(4), n: 'Ada', s: sc, r: R(4), p }), ok, 'the same post again is answered again');
  // A ticket younger than the replay's ticks at the quick pace is refused, though the throws are good.
  await send({ start: true, r: R(5) }); now += 200;
  assert.equal((await send({ id: ID(5), n: 'Bo', s: sc, r: R(5), p })).status, 422, 'a proof does not make a ticket old enough');
  // A run that started on yesterday's garden does not score today; neither does today's proof on yesterday's ticket.
  const read = await (await handleBoard(get('sling-daily'), env, ctx(), deps)).json();
  assert.deepEqual(read.rows.filter(r => r.b === 1).map(r => r.n), slingBots(DAY).map(r => r.n));
  assert.equal(env.objects.get('sling-daily').sql.db.prepare('SELECT COUNT(*) AS c FROM days').get().c, 1, 'one person counted against the cap; no bot');
  // The body cap: 2,048 bytes on a proof board, still 256 on the others.
  const big = JSON.stringify({ id: ID(6), n: 'Big', s: sc, r: R(6), p: { d: DAY, t: Array.from({ length: 80 }, (_, i) => [i * 1000, 0, 'd', -40.25, 60.25]) } });
  assert.ok(big.length > BOARD.proofBody); assert.equal((await send(big)).status, 413);
  assert.equal((await send(JSON.stringify({ id: ID(6), n: 'x'.repeat(300), s: 5 }), 'lantern')).status, 413);
});

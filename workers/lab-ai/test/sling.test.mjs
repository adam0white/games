import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { handleBoard, LIMITS, BOARD, DAILY, BOT_NAMES } from '../src/board.mjs';
import { CLUB } from '../src/club.mjs';
import { slingBots, slingBuild, slingGarden, slingProof, slingSeed, slingBotScore, SLING_AIM, seederFor, proverFor, SEEDERS } from '../src/bots.mjs';
import { DT, daily, dailyRoute, solve, guide, create, select, choose, launch, resolve, step, score } from '../../../experiments/sling/sim.js';
import { PROOF, readProof, replay, judge } from '../../../experiments/sling/proof.mjs';
import { play, THUMB } from '../../../experiments/sling/policies.mjs';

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
function fakeEnv({ alarms = false } = {}) {
  const objects = new Map();
  return {
    objects,
    PER_IP: { limit: async () => ({ success: true }) },
    BOARD: { idFromName: n => n, get: id => {
      if (!objects.has(id)) {
        const sql = fakeSql(), storage = { sql };
        // With alarms, the stand-in storage keeps the alarm's time; the test runs the alarm itself.
        if (alarms) { storage.setAlarm = t => { storage.alarm = t; return Promise.resolve(); }; storage.deleteAll = () => { storage.deleted = true; return Promise.resolve(); }; }
        const b = new Board({ storage }, {}); b.sql = sql; b.storage = storage; objects.set(id, b);
      }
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
  // The shift is whole wind and bird cycles (CYCLE), so the route still wins with the last throw that late.
  const t = player(garden, route, 0).p.t, last = t.length - 1, shift = Math.floor((PROOF.ticks - t[last][0]) / CYCLE) * CYCLE;
  const s = create(garden, { extra: PROOF.extra }); let worst = 0;
  const long = { d: DAY, t: t.map((x, i) => (i === last ? [x[0] + shift, ...x.slice(1)] : x)) };
  // The long proof is a real win (review 2026-12-07: the score was 1, so a judge that refused it at once passed the timing).
  // Each timed judge must finish the whole replay and accept the score that replay earns.
  const full = replay(garden, long.t);
  assert.ok(full && full.won && full.ticks >= PROOF.ticks - CYCLE, `the long proof wins at the tick cap (${full?.ticks} ticks, won ${full?.won}, cycle ${CYCLE})`);
  for (let k = 0; k < 3; k++) {
    const t0 = performance.now(), out = judge(garden, long, full.best); worst = Math.max(worst, performance.now() - t0);
    assert.deepEqual(out, { why: '', ticks: full.ticks }, 'the judge replayed all of it and accepted');
  }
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
  const rows = slingBots(DAY), runs = play(garden, route, slingSeed(DAY));
  assert.deepEqual(rows.map(r => r.id), Object.keys(runs).filter(k => runs[k].s.status === 'won').map(k => `bot:${k}`));
  for (const r of rows) { assert.equal(r.n, BOT_NAMES[r.id.slice(4)]); assert.equal(r.s, slingBotScore(r.id.slice(4), runs[r.id.slice(4)].s)); }
  const exact = player(garden, route, 0);
  assert.equal(Math.floor((1e6 - rows[0].s) / 1000), garden.par, 'Quick bot is the solver route at par');
  // The known bad case (2026-12-03): the bots' clock was the flights alone, a time no person's run can show.
  assert.ok(score(runs.quick.s) >= exact.sc && rows[0].s <= exact.sc - garden.par * SLING_AIM.quick, 'Quick bot pays aiming time for each seed');
  assert.ok(rows[0].s < exact.sc, 'a person throwing the route at once beats Quick bot');
  for (let i = 1; i < rows.length; i++) assert.ok(rows[i].s < rows[i - 1].s, 'Quick, Careful, Shaky: each below the one before');
  assert.deepEqual(slingBots(DAY), rows, 'the same day gives the same rows');
  const quick = player(garden, route, 0);
  assert.equal(judge(garden, quick.p, rows[0].s).why, '', "the replay accepts the bot's own score");
});

test('the garden is kept in the board\'s storage with its route, and read back', () => {
  const sql = fakeSql(); sql.exec('CREATE TABLE meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)');
  // The same throws (a shot's key also names the pouch, which solve() fills larger than the garden's own).
  const throws = r => r.map(({ from, kind, dx, dy, wait }) => ({ from, kind, dx, dy, wait }));
  daily(DAY); assert.deepEqual(throws(dailyRoute(DAY)), throws(route), "the route daily() found is the solver's route");
  const made = slingBuild(DAY, sql); assert.deepEqual(made.l, garden); assert.deepEqual(throws(made.route), throws(route));
  const kept = JSON.parse(sql.db.prepare("SELECT v FROM meta WHERE k = 'garden'").get().v); assert.equal(kept.l.daily, DAY); assert.deepEqual(kept.route, made.route);
  // A kept garden is what is read: a mark put into it comes back (the sim's own cache is fed from storage).
  sql.exec("UPDATE meta SET v = ? WHERE k = 'garden'", JSON.stringify({ l: { ...kept.l, idea: 'from storage' }, route: kept.route.slice(0, 1) }));
  slingGarden('2026-12-01'); const back = slingBuild(DAY, sql);
  assert.equal(back.l.idea, 'from storage'); assert.equal(back.route.length, 1);
  // A garden handed to the sim from storage has no route of its own; a build that finds it so runs the solver again.
  const other = fakeSql(); other.exec('CREATE TABLE meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)');
  assert.deepEqual(slingBuild(DAY, other).route.length, route.length);
  slingGarden('2026-12-01', sql); assert.equal(JSON.parse(sql.db.prepare("SELECT v FROM meta WHERE k = 'garden'").get().v).l.daily, '2026-12-01', 'a new day replaces it');
});

// The bound asked for on 2026-11-30: seeding a day must stay far under the Worker's CPU limit, whatever the plan. The bots
// run no search (no guide, no solve) and share THUMB.budget ticks; the garden's build is the alarm's, not the request's.
test('seeding cost: over 150 days the three bots stay within the tick budget and 50 ms', async () => {
  const policies = await readFile(new URL('../../../experiments/sling/policies.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(policies.match(/^import[^;]+;/m)[0], /\b(guide|solve|options)\b/, 'the bots import no search');
  const days = Array.from({ length: 150 }, (_, i) => new Date(Date.UTC(2026, 11, 1) + i * 864e5).toISOString().slice(0, 10));
  const built = days.map(d => { const l = daily(d); return [d, l, dailyRoute(d)]; });
  let worst = 0, ticks = 0, quick = 0;
  for (const [d, l, r] of built) {
    let best = Infinity, out;
    for (let k = 0; k < 3; k++) { const t = performance.now(); out = play(l, r, slingSeed(d)); best = Math.min(best, performance.now() - t); }
    const used = Object.values(out).reduce((a, x) => a + x.ticks, 0);
    assert.ok(used <= THUMB.budget, `${d}: ${used} ticks`);
    worst = Math.max(worst, best); ticks = Math.max(ticks, used); quick += out.quick.s.status === 'won' && out.quick.s.seeds === l.par;
  }
  console.log(`sling seeding: worst day ${worst.toFixed(2)} ms, ${ticks} ticks; Quick bot at par on ${quick} of 150`);
  assert.ok(worst < 50, `worst day ${worst.toFixed(1)} ms`);
  assert.equal(quick, 150, 'Quick bot finishes every garden at par');
  // The known bad case: the bots before this bound planned each throw with the guide. One such run on a windy day
  // (2026-12-04, the slowest of the 150) takes longer than all three bounded runs on any day.
  const [, l4] = built.find(([d]) => d === '2026-12-04');
  const t = performance.now(), s = create(l4);
  for (let k = 0; k < 40 && s.status === 'play'; k++) {
    for (let i = 0; i < 120; i++) step(s);
    const shot = guide(s, { robustOnly: true }) || guide(s);
    if (!shot) break;
    for (let i = 0; i < (shot.wait || 0); i++) step(s);
    select(s, shot.from); choose(s, shot.kind || 'd'); launch(s, shot.dx, shot.dy); resolve(s);
  }
  assert.ok(performance.now() - t > 50, 'the guide-planned bot is over the bound');
});

test('through the Worker: tickets, proofs, old pages, bots ranked apart, the body cap', async () => {
  assert.ok(DAILY.includes('sling-daily')); assert.deepEqual(LIMITS['sling-daily'], LIMITS.sling);
  const env = fakeEnv(); let now = T0; const deps = { now: () => now };
  const send = async (body, game) => { const res = await handleBoard(post(body, game), env, ctx(), deps); return { status: res.status, body: await res.json() }; };
  const { p, sc, s } = player(garden, route, CYCLE);
  // An old page: a ticket, a real wait, a score and no throws. The old board is closed (410); the new one refuses it.
  assert.deepEqual(await send({ start: true, r: R(1) }, 'sling'), { status: 410, body: { error: 'closed' } });
  assert.deepEqual(await send({ id: ID(1), n: 'Old', s: 994_000, r: R(1) }, 'sling'), { status: 410, body: { error: 'closed' } });
  assert.equal((await send({ start: true, r: R(1) }, 'sling-daily')).status, 200);
  now += 60_000; assert.deepEqual(await send({ id: ID(1), n: 'Old', s: 994_000, r: R(1) }, 'sling-daily'), { status: 422, body: { error: 'run' } }, 'no throws');
  // A proof needs a ticket; p is refused outright on a board without proofs and when it is not an object.
  assert.equal((await send({ id: ID(2), n: 'Ada', s: sc, p }, 'sling-daily')).status, 400);
  assert.equal((await send({ id: ID(2), n: 'Ada', s: 5, r: R(2), p: { d: DAY, t: [[1, 0, 'd', 1, 1]] } }, 'lantern-daily')).status, 400);
  assert.equal((await send({ id: ID(2), n: 'Ada', s: sc, r: R(2), p: [1] }, 'sling-daily')).status, 400);
  // The script from the ticket review: take a ticket, wait 0.5 s, post 999,000. Now refused, with any throws it can name.
  await send({ start: true, r: R(3) }); now += 500;
  assert.equal((await send({ id: ID(3), n: 'Mallory', s: 999_000, r: R(3), p }, 'sling-daily')).status, 422);
  // A real run: ticket at the start, the score with its throws after the run's own time.
  await send({ start: true, r: R(4) }); now += Math.ceil(s.tick * 1000 / 60) + 900;
  assert.equal((await send({ id: ID(4), n: 'Ada', s: score(s.seeds, 0), r: R(4), p })).status, 422, 'the forged score is refused');
  // A failed proof spends its ticket (2026-12-01): the good proof on the same ticket is refused, and the ticket does not open again.
  assert.equal((await send({ id: ID(4), n: 'Ada', s: sc, r: R(4), p })).status, 422, 'one ticket, one replay');
  assert.equal((await send({ start: true, r: R(4) })).status, 200); assert.equal((await send({ id: ID(4), n: 'Ada', s: sc, r: R(4), p })).status, 422, 'a spent ticket stays spent');
  await send({ start: true, r: R(7) }); now += Math.ceil(s.tick * 1000 / 60) + 900;
  const ok = await send({ id: ID(4), n: 'Ada', s: sc, r: R(7), p });
  assert.equal(ok.status, 200); assert.equal(ok.body.place, 1, 'a place counts people only');
  assert.deepEqual(ok.body.rows.filter(r => !r.b), [{ n: 'Ada', s: sc }]);
  assert.ok(ok.body.rows.some(r => r.b === 1 && r.n === 'Quick bot' && r.s > sc), 'the Quick bot sits above with its label');
  assert.deepEqual(await send({ id: ID(4), n: 'Ada', s: sc, r: R(7), p }), ok, 'the same post again is answered again');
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

test('the bots wait for the garden: the request sets the alarm, the alarm writes them', async () => {
  const env = fakeEnv({ alarms: true }), deps = { now: () => T0 };
  daily('2026-12-01');   // the sim's own cache holds another day, so nothing about DAY is built yet
  const first = await (await handleBoard(get('sling-daily'), env, ctx(), deps)).json();
  assert.deepEqual(first.rows, [], 'the first read answers at once, with no bots yet');
  const b = env.objects.get('sling-daily');
  assert.ok(Number.isFinite(b.storage.alarm), 'the alarm is set');
  assert.equal(b.sql.db.prepare("SELECT COUNT(*) AS c FROM meta WHERE k = 'garden'").get().c, 0, 'the request built no garden');
  await b.alarm();
  const next = await (await handleBoard(get('sling-daily'), env, ctx(), deps)).json();
  assert.deepEqual(next.rows.map(r => r.n), slingBots(DAY).map(r => r.n), 'after the alarm the bots are there');
  b.storage.alarm = null; await b.alarm(); assert.equal(b.storage.alarm, null, 'a second alarm finds nothing to do');
});

test('a seeder that throws never fails the board: reads and posts are answered', async () => {
  const keep = SEEDERS['sling-daily'];
  SEEDERS['sling-daily'] = () => { throw new Error('seed down'); };
  const error = console.error; console.error = () => {};
  try {
    const env = fakeEnv({ alarms: true }); let now = T0; const deps = { now: () => now };
    const res = await handleBoard(get('sling-daily'), env, ctx(), deps);
    assert.equal(res.status, 200); assert.deepEqual(await res.json(), { rows: [] });
    const { p, sc, s } = player(garden, route, 0);
    await handleBoard(post({ start: true, r: R(9) }), env, ctx(), deps); now += Math.ceil(s.tick * 1000 / 60) + 900;
    const out = await handleBoard(post({ id: ID(9), n: 'Ada', s: sc, r: R(9), p }), env, ctx(), deps);
    assert.equal(out.status, 200); assert.deepEqual((await out.json()).rows, [{ n: 'Ada', s: sc }]);
    await env.objects.get('sling-daily').alarm();
  } finally { SEEDERS['sling-daily'] = keep; console.error = error; }
});

// The Board class has one alarm for two kinds of object (2026-11-30, with friends' clubs): a club's expiry and a public
// board's bot seeding. Neither may do the other's work.
test('one alarm, two kinds of object: a board alarm never deletes, a club alarm never seeds', async t => {
  let now = T0;
  const env = fakeEnv({ alarms: true }), deps = { now: () => now };
  // Both alarms read the platform clock. Keep it on the same timeline as the requests.
  t.mock.method(Date, 'now', deps.now);
  daily('2026-12-01');
  // A public board with a person on it and its bots pending: the alarm seeds and deletes nothing.
  await handleBoard(get('sling-daily'), env, ctx(), deps);
  const board = env.objects.get('sling-daily');
  board.sql.exec("INSERT INTO scores (id, n, s, t, b) VALUES ('p', 'Ada', 5, 1, 0)");
  // On the board's own day: an older day's people go at midnight (retention, 2026-12-02).
  await board.alarm();
  assert.equal(board.storage.deleted, undefined, 'a board alarm never deletes');
  assert.equal(board.sql.db.prepare('SELECT COUNT(*) AS c FROM scores WHERE b = 0').get().c, 1, 'the person stays');
  assert.ok(board.sql.db.prepare('SELECT COUNT(*) AS c FROM scores WHERE b = 1').get().c > 0, 'the bots are written');
  // A club with the same pending note in its storage (it can never get one: no board call reaches a club): its alarm
  // sets its next expiry check and seeds nothing.
  env.BOARD.get('club:TEST');
  const club = env.objects.get('club:TEST');
  await club.clubMake('Friends', 'k-0123456789', T0);
  club.sql.exec('CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)');
  club.sql.exec("INSERT INTO meta (k, v) VALUES ('later', ?), ('day', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v", JSON.stringify(['sling-daily', DAY]), DAY);
  club.storage.alarm = null;
  now = T0 + CLUB.idleMs - 1;
  await club.alarm();
  assert.equal(club.storage.deleted, undefined, 'the club survives until its expiry');
  assert.equal(club.storage.alarm, T0 + CLUB.idleMs, 'the club looks again at its expiry');
  assert.equal(club.sql.db.prepare("SELECT COUNT(*) AS c FROM sqlite_master WHERE name = 'scores'").get().c, 0, 'no board tables, no bot rows');
  assert.equal(club.sql.db.prepare("SELECT COUNT(*) AS c FROM meta WHERE k = 'garden'").get().c, 0, 'no garden built');
  now = T0 + CLUB.idleMs;
  await club.alarm();
  assert.equal(club.storage.deleted, true, 'the club expires on time');
});

// Review 2026-12-01: a ticket too young for the run's last throw is refused before the garden is built or replayed.
test('a ticket younger than the last throw is refused before any garden is built', () => {
  const { p, sc } = player(garden, route, CYCLE), last = p.t.at(-1)[0];
  assert.ok(last > 200, 'a run long enough for the bound to matter');
  daily('2026-12-01');
  const sql = fakeSql(); sql.exec('CREATE TABLE meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)');
  assert.equal(slingProof(sql, DAY, p, sc, 0), false);
  assert.equal(sql.db.prepare("SELECT COUNT(*) AS c FROM meta WHERE k = 'garden'").get().c, 0, 'no garden built for a refusal');
  assert.equal(slingProof(sql, DAY, p, sc, 3600_000), true, 'the same proof with an old ticket replays and passes');
  assert.equal(sql.db.prepare("SELECT COUNT(*) AS c FROM meta WHERE k = 'garden'").get().c, 1);
});

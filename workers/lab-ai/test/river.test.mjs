import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { handleRiver, validateRiver, isoWeek, riverRead, riverStart, riverAdd, riverWho, riverSweep, RIVER, THEMES } from '../src/river.mjs';

function fakeSql() {
  const db = new DatabaseSync(':memory:');
  return { db, exec: (q, ...binds) => { const st = db.prepare(q); const rows = /^\s*SELECT/i.test(q) ? st.all(...binds) : (st.run(...binds), []); return { toArray: () => rows }; } };
}
// One object per name on its own SQLite, as env.DAILY would give; the limiter counts per key.
function fakeEnv({ perIp = 1000 } = {}) {
  const objects = new Map(), counts = {}, keys = [];
  return {
    objects, keys,
    PER_IP: { limit: async ({ key }) => { keys.push(key); counts[key] = (counts[key] || 0) + 1; return { success: counts[key] <= perIp }; } },
    DAILY: { idFromName: n => n, get: id => { if (!objects.has(id)) { const sql = fakeSql(); objects.set(id, { sql, riverRead: async w => riverRead(sql, w), riverStart: async (r, now, ip) => riverStart(sql, r, now, ip), riverAdd: async (q, now, w) => riverAdd(sql, q, now, w) }); } return objects.get(id); } },
  };
}
const ID = n => `player-${String(n).padStart(4, '0')}-0123456789abcdef`, RUN = n => `run-${String(n).padStart(6, '0')}-0123456789abcdef`;
function req(body, { method = 'POST', origin = 'https://play.adamwhite.work', ip = '203.0.113.5', type = 'application/json' } = {}) {
  return new Request('https://play.adamwhite.work/lab-api/river', { method, body: method === 'POST' ? JSON.stringify(body) : undefined, headers: { ...(origin ? { Origin: origin } : {}), ...(method === 'POST' ? { 'Content-Type': type } : {}), 'CF-Connecting-IP': ip } });
}
const get = () => req(null, { method: 'GET', origin: null });
const MON = Date.UTC(2026, 11, 7); // Monday 2026-12-07 00:00 UTC
// A clock the test moves by hand.
const clock = (t = MON + 3600_000) => { const c = { t, now: () => c.t }; return c; };
const call = async (env, c, body, opts = {}, extra = {}) => { const res = await handleRiver(body === null ? get() : req(body, opts), env, undefined, { now: c.now, ...extra }); return { status: res.status, body: await res.json() }; };
async function run(env, c, id, r, m, secs) { assert.equal((await call(env, c, { start: true, r })).status, 200); c.t += secs * 1000; return call(env, c, { id, r, m }); }

test('ISO weeks in UTC, Monday to Sunday, across year ends', () => {
  assert.equal(isoWeek(Date.UTC(2026, 10, 30)), '2026-W49'); // Monday
  assert.equal(isoWeek(Date.UTC(2026, 11, 6, 23, 59, 59)), '2026-W49'); // Sunday night
  assert.equal(isoWeek(Date.UTC(2026, 11, 7)), '2026-W50');
  assert.equal(isoWeek(Date.UTC(2026, 11, 21)), '2026-W52'); // the solstice
  assert.equal(isoWeek(Date.UTC(2026, 11, 27)), '2026-W52');
  assert.equal(isoWeek(Date.UTC(2026, 11, 28)), '2026-W53'); // 2026 has 53 weeks: Jan 1 2026 is a Thursday
  assert.equal(isoWeek(Date.UTC(2027, 0, 3)), '2026-W53');
  assert.equal(isoWeek(Date.UTC(2027, 0, 4)), '2027-W01');
  assert.equal(isoWeek(Date.UTC(2024, 11, 30)), '2025-W01');
  assert.equal(THEMES[isoWeek(Date.UTC(2026, 11, 21, 12))], 'solstice');
});

test('validation: a ticket, or an id, a ticket and whole metres; nothing else', () => {
  assert.deepEqual(validateRiver({ start: true, r: RUN(1) }), { start: true, r: RUN(1) });
  assert.deepEqual(validateRiver({ id: ID(1), r: RUN(1), m: 500 }), { id: ID(1), r: RUN(1), m: 500 });
  for (const bad of [null, [], {}, { start: true }, { start: true, r: 'x' }, { id: ID(1), m: 5 }, { id: ID(1), r: RUN(1), m: 0 }, { id: ID(1), r: RUN(1), m: 1.5 },
    { id: ID(1), r: RUN(1), m: RIVER.perRun + 1 }, { id: ID(1), r: RUN(1), m: '5' }, { id: ID(1), r: RUN(1), m: 5, n: 'Ada' }, { id: 'short', r: RUN(1), m: 5 }]) assert.equal(validateRiver(bad), null, JSON.stringify(bad));
});

test('GET answers the week, total, goal, people and done; no Origin needed for a read', async () => {
  const env = fakeEnv(), c = clock();
  assert.deepEqual((await call(env, c, null)).body, { week: '2026-W50', total: 0, goal: RIVER.goal, people: 0, done: false });
  const ok = await run(env, c, ID(1), RUN(1), 600, 60);
  assert.equal(ok.status, 200); assert.deepEqual(ok.body, { week: '2026-W50', total: 600, goal: RIVER.goal, people: 1, done: false });
  await run(env, c, ID(2), RUN(2), 900, 60);
  await run(env, c, ID(1), RUN(3), 300, 60);
  assert.deepEqual((await call(env, c, null)).body, { week: '2026-W50', total: 1800, goal: RIVER.goal, people: 2, done: false });
  // Nothing about a player is in the store: the id appears only as a hash with the week.
  const sql = env.objects.get('river').sql, dump = JSON.stringify(sql.db.prepare('SELECT * FROM river_people').all());
  assert.ok(!dump.includes(ID(1)) && dump.includes(await riverWho(ID(1), '2026-W50')));
});

test('a contribution needs a ticket, and the ticket works once', async () => {
  const env = fakeEnv(), c = clock();
  assert.deepEqual(await call(env, c, { id: ID(1), r: RUN(9), m: 50 }), { status: 422, body: { error: 'run' } }); // no ticket
  const first = await run(env, c, ID(1), RUN(1), 600, 60);
  assert.equal(first.status, 200);
  // The same post again (its answer was lost) gets the state and adds nothing; another player or number on it is refused.
  assert.equal((await call(env, c, { id: ID(1), r: RUN(1), m: 600 })).body.total, 600);
  assert.equal((await call(env, c, { id: ID(2), r: RUN(1), m: 600 })).status, 422);
  assert.equal((await call(env, c, { id: ID(1), r: RUN(1), m: 700 })).status, 422);
  // A used ticket does not open again.
  assert.equal((await call(env, c, { start: true, r: RUN(1) })).status, 200);
  assert.equal((await call(env, c, { id: ID(1), r: RUN(1), m: 1 })).status, 422); // still used: nothing new is added
  assert.equal((await call(env, c, null)).body.total, 600);
});

test('a run adds no more metres than its time allows; a stale ticket is refused', async () => {
  const env = fakeEnv(), c = clock();
  assert.equal((await run(env, c, ID(1), RUN(1), 60 * RIVER.perSecond + RIVER.slack + 1, 60)).status, 422);
  assert.equal((await call(env, c, { id: ID(1), r: RUN(1), m: 60 * RIVER.perSecond + RIVER.slack })).status, 200);
  assert.equal((await call(env, c, { start: true, r: RUN(2) })).status, 200);
  c.t += RIVER.hours * 3600_000 + 1;
  assert.equal((await call(env, c, { id: ID(1), r: RUN(2), m: 10 })).status, 422);
});

test('flood from one device: parallel tickets cannot overlap, the limiter refuses bursts', async () => {
  const env = fakeEnv(), c = clock();
  // Ten tickets at once from one address: the address keeps its newest RIVER.perAddress. All posted 60 s later under one
  // id: only the first kept one gets the minute; the rest find no time left.
  for (let i = 0; i < 10; i++) assert.equal((await call(env, c, { start: true, r: RUN(i) })).status, 200);
  c.t += 60_000;
  const answers = [];
  for (let i = 0; i < 10; i++) answers.push((await call(env, c, { id: ID(1), r: RUN(i), m: 2000 })).status);
  assert.equal(RIVER.perAddress, 4);
  assert.deepEqual(answers, [422, 422, 422, 422, 422, 422, 200, 422, 422, 422]);
  assert.equal((await call(env, c, null)).body.total, 2000);
  // The limiter is asked for every post, under keys of the river's own, apart from the board's.
  assert.ok(env.keys.every(k => /^river(run)?:203\.0\.113\.5$/.test(k)));
  const tight = fakeEnv({ perIp: 6 }), c2 = clock(), statuses = [];
  for (let i = 0; i < 8; i++) statuses.push((await call(tight, c2, { start: true, r: RUN(i) })).status);
  assert.deepEqual(statuses, [200, 200, 200, 200, 200, 200, 429, 429]);
  assert.equal((await call(tight, c2, { start: true, r: RUN(99) }, { ip: '198.51.100.7' })).status, 200);
});

test('the week resets at Monday 00:00 UTC, and only moves forward', async () => {
  const env = fakeEnv(), c = clock(MON + 7 * 86400_000 - 120_000); // Sunday 23:58
  await run(env, c, ID(1), RUN(1), 1000, 30);
  assert.deepEqual((await call(env, c, null)).body, { week: '2026-W50', total: 1000, goal: RIVER.goal, people: 1, done: false });
  // A run started before midnight and finished after counts for the new week.
  assert.equal((await call(env, c, { start: true, r: RUN(2) })).status, 200);
  c.t = MON + 7 * 86400_000 + 30_000;
  assert.deepEqual((await call(env, c, { id: ID(1), r: RUN(2), m: 500 })).body, { week: '2026-W51', total: 500, goal: RIVER.goal, people: 1, done: false });
  // A request stamped in the old week, arriving late, does not empty or go back.
  const sql = env.objects.get('river').sql;
  assert.deepEqual(riverRead(sql, '2026-W50'), { week: '2026-W51', total: 500, goal: RIVER.goal, people: 1, done: false });
});

test('done when the goal is reached; the solstice week carries its theme', async () => {
  const env = fakeEnv(), c = clock(Date.UTC(2026, 11, 21, 1)), n = Math.ceil(RIVER.goal / 2000);
  for (let i = 0; i < n; i++) assert.equal((await run(env, c, ID(i), RUN(i), 2000, 60)).status, 200);
  const out = (await call(env, c, null)).body;
  assert.equal(out.week, '2026-W52'); assert.equal(out.theme, 'solstice'); assert.equal(out.done, true); assert.equal(out.people, n);
});

test('the kill switch makes the river read-only', async () => {
  const env = fakeEnv(), c = clock();
  await run(env, c, ID(1), RUN(1), 600, 60);
  assert.deepEqual(await call(env, c, { start: true, r: RUN(2) }, {}, { readOnly: true }), { status: 503, body: { error: 'paused' } });
  assert.deepEqual(await call(env, c, { id: ID(1), r: RUN(2), m: 5 }, {}, { readOnly: true }), { status: 503, body: { error: 'paused' } });
  assert.equal((await call(env, c, null, {}, { readOnly: true })).body.total, 600);
  assert.equal(env.keys.length, 2); // a paused post never reaches the limiter or the object
});

test('origins, methods and body size', async () => {
  const env = fakeEnv(), c = clock();
  assert.equal((await call(env, c, { start: true, r: RUN(1) }, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await call(env, c, { start: true, r: RUN(1) }, { origin: null })).status, 403);
  assert.equal((await call(env, c, { start: true, r: RUN(1) }, { type: 'text/plain' })).status, 400);
  const big = await handleRiver(new Request('https://play.adamwhite.work/lab-api/river', { method: 'POST', body: 'x'.repeat(RIVER.body + 1), headers: { Origin: 'https://play.adamwhite.work', 'Content-Type': 'application/json' } }), env, undefined, { now: c.now });
  assert.equal(big.status, 413);
  const put = await handleRiver(new Request('https://play.adamwhite.work/lab-api/river', { method: 'PUT', headers: { Origin: 'https://play.adamwhite.work' } }), env, undefined, { now: c.now });
  assert.equal(put.status, 405);
});

test('the pages read the answer the server gives, in English and Turkish', async () => {
  const kit = await import('../../../experiments/kit/river.js');
  assert.equal(kit.RIVER_PER_RUN, RIVER.perRun);
  assert.deepEqual(Object.keys(kit.RIVER_WORDS.tr).sort(), Object.keys(kit.RIVER_WORDS.en).sort());
  const env = fakeEnv(), c = clock(Date.UTC(2026, 11, 22));
  await run(env, c, ID(1), RUN(1), 12_345, 310);
  const m = kit.riverModel((await call(env, c, null)).body);
  assert.deepEqual({ ...m }, { week: '2026-W52', total: 12_345, goal: RIVER.goal, people: 1, done: false, frac: 12_345 / RIVER.goal, theme: 'solstice' });
  assert.equal(kit.riverText(m, 'en'), "This week's river: 12 of 100 km · 1 player");
  assert.equal(kit.riverText({ ...m, total: RIVER.goal + 4000, done: true, people: 3 }, 'tr'), 'Nehir aydınlandı! Bu hafta 104 km · 3 oyuncu');
  for (const bad of [null, {}, { week: 'x', total: 1, goal: 1, people: 0 }, { week: '2026-W50', total: -1, goal: 10, people: 0 }, { week: '2026-W50', total: 1, goal: 0, people: 0 }]) assert.equal(kit.riverModel(bad), null);
});

// Security review 2026-12-01, finding 1: a fresh board id per run skipped the overlap rule, and a ticket lived 6 h, so one
// address with four tickets reached the 100 km goal in about 8 minutes (30,000 m each after a 500 s wait).
test('review 2026-12-01: fresh ids cannot claim 30,000 m after a 500 s wait', async () => {
  const env = fakeEnv(), c = clock();
  for (let i = 0; i < 4; i++) assert.equal((await call(env, c, { start: true, r: RUN(i) })).status, 200);
  c.t += 500_000;
  for (let i = 0; i < 4; i++) await call(env, c, { id: ID(100 + i), r: RUN(i), m: 30_000 });
  const total = (await call(env, c, null)).body.total;
  assert.ok(total < RIVER.goal, `total ${total} reached the goal`);
  assert.equal(total, 0, '30,000 m in 500 s is faster than the boat goes');
  // A ticket holds a run id, a time and a hash of (day, address) for RIVER.perAddress: never the address itself.
  const sql = env.objects.get('river').sql;
  assert.deepEqual(sql.db.prepare('PRAGMA table_info(river_runs)').all().map(x => x.name).sort(), ['ip', 'r', 't']);
  assert.ok(!JSON.stringify(sql.db.prepare('SELECT * FROM river_runs').all()).includes('203.0.113'));
});

test('review 2026-12-01: a ticket lives two hours, not six', async () => {
  const env = fakeEnv(), c = clock();
  assert.equal((await call(env, c, { start: true, r: RUN(1) })).status, 200);
  c.t += 2 * 3600_000 + 1;
  assert.equal((await call(env, c, { id: ID(1), r: RUN(1), m: 10 })).status, 422);
  assert.equal((await call(env, c, { start: true, r: RUN(2) })).status, 200);
  c.t += 2 * 3600_000;
  assert.equal((await call(env, c, { id: ID(1), r: RUN(2), m: 10 })).status, 200, 'a ticket exactly two hours old still counts');
});

// The bound must not refuse a real run. Lantern's own sim, without hazards, taking a boost at every place a power can be
// (one per 26 river units, the closest sim.js lays them): the fastest night, the top tower level and the endless river.
// The ticket may reach the server up to 4 s after the run starts (BOARD_WAIT in the page), so the window is 4 s shorter.
test('review 2026-12-01: the river speed bound covers the fastest honest runs, with the ticket 4 s late', async () => {
  const { create, speed, DT, NIGHTS, LEVELS, SECTORS, GOAL, FLOORS, startAt } = await import('../../../experiments/lantern/sim.js');
  const fastest = (s, until) => { let next = 10, b = 0, t = 0; while (until(s, t)) { if (s.y >= next) { b = 2.5; next = s.y + 26; } s.boost = b > 0 ? b : 0; s.y += speed(s) * DT; s.t += DT; t += DT; b = Math.max(0, b - DT); } return t; };
  const runs = [];
  for (const reborn of [0, 5]) { const s = create(1, NIGHTS, false, undefined, {}, 1, reborn); runs.push([`night ${NIGHTS} reborn ${reborn}`, fastest(s, s => s.y < GOAL), GOAL * 10]); }
  { const s = create(1, 1, 'tower', undefined, {}, LEVELS * SECTORS); runs.push(['top tower level', fastest(s, s => s.y < GOAL), GOAL * 10]); }
  // A try that starts part-way up the level (startAt): the page takes the ticket after it, so the metres count from there.
  for (let f = 1; f < FLOORS; f++) { const s = startAt(create(1, 1, 'tower', undefined, {}, LEVELS * SECTORS), f), y0 = s.y; runs.push([`top tower level from floor ${f}`, fastest(s, s => s.y < GOAL), Math.floor((GOAL - y0) * 10)]); }
  { const s = create(1, 1, true); const t = fastest(s, s => s.y * 10 < RIVER.perRun); runs.push(['endless to perRun', t, RIVER.perRun]); }
  for (const [name, secs, m] of runs) assert.ok(m <= Math.max(0, secs - 4) * RIVER.perSecond + RIVER.slack, `${name}: ${m} m in ${secs.toFixed(1)} s`);
});

// Finding 2: a full ticket table refused new tickets (503), so 20,000 open tickets refused every honest run. Now it drops
// its oldest, as boardStart does since PR 559.
test('review 2026-12-01: a full ticket table drops its oldest ticket instead of refusing', () => {
  const sql = fakeSql(), keep = RIVER.keep; RIVER.keep = 2;
  try {
    for (let i = 0; i < 3; i++) assert.equal(riverStart(sql, RUN(i), MON + i).ok, true, `ticket ${i}`);
    assert.deepEqual(sql.db.prepare('SELECT r FROM river_runs ORDER BY t').all().map(x => x.r), [RUN(1), RUN(2)]);
  } finally { RIVER.keep = keep; }
});

// Review 2026-12-01: a board id is made on the phone, so the no-overlap rule per id does not bound a sender who uses many.
test('one address holds at most RIVER.perAddress open tickets: many ids count as that many boats, not more', async () => {
  const env = fakeEnv(), c = clock();
  for (let i = 0; i < 10; i++) assert.equal((await call(env, c, { start: true, r: RUN(i) })).status, 200);
  for (let i = 0; i < 2; i++) assert.equal((await call(env, c, { start: true, r: RUN(50 + i) }, { ip: '198.51.100.7' })).status, 200);
  c.t += 60_000;
  const ok = [];
  for (let i = 0; i < 10; i++) ok.push((await call(env, c, { id: ID(i), r: RUN(i), m: 2000 })).status === 200);
  assert.equal(ok.filter(Boolean).length, RIVER.perAddress, 'ten phones on one address add as four boats');
  for (let i = 0; i < 2; i++) assert.equal((await call(env, c, { id: ID(50 + i), r: RUN(50 + i), m: 2000 }, { ip: '198.51.100.7' })).status, 200, 'another address is not touched');
  assert.equal((await call(env, c, null)).body.total, (RIVER.perAddress + 2) * 2000);
  // A ticket started again while it is held drops nothing.
  const sql = env.objects.get('river').sql;
  for (let i = 0; i < 4; i++) await call(env, c, { start: true, r: RUN(100 + i) });
  await call(env, c, { start: true, r: RUN(100) });
  assert.equal(sql.db.prepare('SELECT COUNT(*) AS c FROM river_runs WHERE r LIKE ?').get('run-0001%').c, 4);
  // Only a hash of the day and the address is kept, never the address.
  const dump = JSON.stringify(sql.db.prepare('SELECT * FROM river_runs').all());
  assert.ok(!dump.includes('203.0.113') && !dump.includes('198.51.100') && /"ip":"[0-9a-f]{32}"/.test(dump));
});

test('a full ticket table drops its oldest ticket; it does not refuse new runs', async () => {
  const keep = RIVER.keep; RIVER.keep = 3;
  try {
    const env = fakeEnv(), c = clock();
    for (let i = 0; i < 5; i++) { assert.equal((await call(env, c, { start: true, r: RUN(i) }, { ip: `192.0.2.${i + 1}` })).status, 200, `ticket ${i}`); c.t += 1000; }
    c.t += 60_000;
    assert.equal((await call(env, c, { id: ID(1), r: RUN(0), m: 100 }, { ip: '192.0.2.1' })).status, 422, 'the oldest went');
    assert.equal((await call(env, c, { id: ID(4), r: RUN(4), m: 100 }, { ip: '192.0.2.5' })).status, 200, 'the newest is held');
  } finally { RIVER.keep = keep; }
});

test('a river from before 2026-12-01: its ticket table gets the address column once', () => {
  const sql = fakeSql();
  sql.exec('CREATE TABLE river_runs (r TEXT PRIMARY KEY, t INTEGER NOT NULL)');
  sql.exec('INSERT INTO river_runs (r, t) VALUES (?, ?)', RUN(1), MON);
  assert.deepEqual(riverStart(sql, RUN(2), MON + 1000, 'a'.repeat(32)), { ok: true });
  assert.deepEqual(sql.db.prepare('SELECT r, ip FROM river_runs ORDER BY t').all().map(x => ({ ...x })), [{ r: RUN(1), ip: '' }, { r: RUN(2), ip: 'a'.repeat(32) }]);
  assert.deepEqual(riverStart(sql, RUN(3), MON + 2000, 'a'.repeat(32)), { ok: true });
});

// Tickets and last week's rows go when their time is up, also when nobody starts another run.
test('an idle river forgets tickets after RIVER.hours and last week\'s rows when the week turns', async () => {
  const sql = fakeSql(), H = 3600_000, t0 = MON + H, week = isoWeek(t0);
  const count = table => sql.exec(`SELECT COUNT(*) AS c FROM ${table}`).toArray()[0].c;
  riverStart(sql, RUN(1), t0, 'tag-a');
  riverStart(sql, RUN(2), t0 + 60_000, 'tag-a');
  const who = await riverWho(ID(1), week);
  assert.equal(riverAdd(sql, { who, r: RUN(2), m: 100 }, t0 + 120_000, week).ok, true);
  assert.equal(riverSweep(sql, t0 + H), t0 + RIVER.hours * H + 1, 'the next sweep is the first ticket\'s expiry');
  // A stale ticket is refused and its row goes with the refusal.
  assert.equal(riverAdd(sql, { who, r: RUN(1), m: 10 }, t0 + 3 * H, week).ok, false);
  assert.equal(count('river_runs'), 0);
  riverRead(sql, week);
  assert.equal(riverSweep(sql, t0 + 3 * H), MON + 7 * 24 * H, 'with tickets gone, the next sweep is Monday, for the player row');
  assert.equal(count('river_done'), 0, 'the used-ticket row went too');
  assert.equal(count('river_people'), 1);
  assert.equal(riverSweep(sql, MON + 7 * 24 * H), null, 'nothing left to sweep');
  assert.equal(count('river_people'), 0, 'the week\'s player rows went when the week turned, with no read or post');
  // An untouched ticket goes by the sweep alone.
  riverStart(sql, RUN(3), MON + 8 * 24 * H, '');
  assert.equal(riverSweep(sql, MON + 8 * 24 * H + RIVER.hours * H + 1), null);
  assert.equal(count('river_runs'), 0);
});

test('a failed column add leaves the river schema unmarked so the next call tries again', async () => {
  const sql = fakeSql(), exec = sql.exec, week = isoWeek(Date.UTC(2026, 11, 1));
  sql.exec = (q, ...b) => { if (/ALTER TABLE river_runs/i.test(q)) throw new Error('SQLITE_BUSY: database is locked'); return exec(q, ...b); };
  await assert.rejects(async () => riverRead(sql, week), /locked/);
  assert.equal(sql.db.prepare("SELECT v FROM river_meta WHERE k = 'schema'").all().length, 0);
  sql.exec = exec;
  await riverRead(sql, week);
  assert.equal(sql.db.prepare("SELECT v FROM river_meta WHERE k = 'schema'").get().v, '2');
});

test('a Sunday finish that arrives after the river moved to Monday does not add a player to the new week', async () => {
  const sql = fakeSql(), sun = MON - 600_000, sunWeek = isoWeek(sun), monWeek = isoWeek(MON + 60_000);
  riverStart(sql, RUN(1), sun - 120_000, 'a');
  riverRead(sql, monWeek); // the object turns to Monday first
  const late = riverAdd(sql, { who: await riverWho('p-1', sunWeek), r: RUN(1), m: 100 }, MON + 60_000, sunWeek);
  assert.equal(late.ok, false);
  const state = riverRead(sql, monWeek);
  assert.equal(state.people, 0);
  assert.equal(state.total, 0);
});

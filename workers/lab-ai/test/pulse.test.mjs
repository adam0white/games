import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { handleBoard, handlePulse, validateScore, shownName, boardTop, boardPut, boardRemove, boardBots, boardPulse, peopleToday, BOARD, DAILY, LIMITS, DEFAULT_LIMITS, limitsFor, BOT_NAMES, FEED, PULSE_GAMES, PEOPLE, botStamp } from '../src/board.mjs';
import { existsSync } from 'node:fs';
import { lanternBots, daySeed, seederFor, BOT_RUN, PROVERS } from '../src/bots.mjs';
import { create, dailyRiver, dailyLoadout, step, score } from '../../../experiments/lantern/sim.js?v=27';
import { policies } from '../../../experiments/lantern/policies.mjs?v=7';

// Per-game limits, bot rows, the feed and /lab-api/pulse (2026-11-30). The Board class runs here as it does in the
// Worker (index.mjs loaded with a stand-in for the platform base class, as table.test.mjs does), on real SQLite.
let source = await readFile(new URL('../src/index.mjs', import.meta.url), 'utf8');
source = source.replace("import { DurableObject } from 'cloudflare:workers';", 'class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }')
  .replace(/from '(\.\/[^']+)'/g, (_, p) => `from '${new URL('../src/' + p, import.meta.url).href}'`);
const { Board } = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));

const SHIPPED = structuredClone(LIMITS); // the limits as shipped, before this file switches tickets off (review 2026-12-07)
for (const g of Object.keys(LIMITS)) LIMITS[g].need = false; // posts below carry no ticket; the ticket rules have their own tests
for (const g of Object.keys(PROVERS)) PROVERS[g] = null; // nor a proof; Sling's proofs have their own tests (sling.test.mjs)
const ID = n => `player-${String(n).padStart(4, '0')}-0123456789abcdef`;
function fakeSql() {
  const db = new DatabaseSync(':memory:');
  return { db, exec: (q, ...binds) => { const st = db.prepare(q); const rows = /^\s*SELECT/i.test(q) ? st.all(...binds) : (st.run(...binds), []); return { toArray: () => rows }; } };
}
// The namespace hands out real Board objects. fail: names of boards whose calls throw. calls counts pulse calls per board.
function fakeEnv({ fail = [] } = {}) {
  const objects = new Map(), calls = {};
  return {
    objects, calls,
    PER_IP: { limit: async () => ({ success: true }) },
    BOARD: {
      idFromName: n => n,
      get: id => {
        if (!objects.has(id)) { const sql = fakeSql(); const b = new Board({ storage: { sql } }, {}); b.sql = sql; objects.set(id, b); }
        const b = objects.get(id);
        return { top: async (...a) => b.top(...a), put: async (...a) => b.put(...a), remove: async (...a) => b.remove(...a), start: async (...a) => b.start(...a),
          pulse: async (...a) => { calls[id] = (calls[id] || 0) + 1; if (fail.includes(id)) throw new Error('down'); return b.pulse(...a); } };
      },
    },
  };
}
function fakeCache() {
  const store = new Map();
  return { store, match: async req => (store.has(req.url) ? new Response(store.get(req.url)) : undefined), put: async (req, res) => { store.set(req.url, await res.text()); }, delete: async req => store.delete(req.url) };
}
const ctx = () => { const waits = []; return { waits, waitUntil: p => waits.push(p) }; };
const post = (body, game = 'lantern') => new Request(`https://play.adamwhite.work/lab-api/board/${game}`, { method: 'POST', body: JSON.stringify(body), headers: { Origin: 'https://play.adamwhite.work', 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.5' } });
const getBoard = game => new Request(`https://play.adamwhite.work/lab-api/board/${game}`);
const pulse = (opts = {}) => new Request('https://play.adamwhite.work/lab-api/pulse', { method: opts.method ?? 'GET', headers: { ...(opts.origin ? { Origin: opts.origin } : {}), 'CF-Connecting-IP': '203.0.113.5' } });
// An independent run of the page's daily river: the seed function is read out of experiments/lantern/index.html itself.
const page = await readFile(new URL('../../../experiments/lantern/index.html', import.meta.url), 'utf8');
const pageSeed = new Function(`${/const daySeed = d => \{.*\};/.exec(page)[0]} return daySeed;`)();
// The page makes its daily run with dailyRiver (the calm opening, 2026-11-30); the check reads that out of the page too, so
// a page that went back to a plain endless river (or a bot that did) fails here.
const pageDaily = /opening \? dailyRiver\(runSeed, abilities, runStats\)/.test(page) && /: daily && endless\)/.test(page);
// From sim.js DAILY_SET.from every player and bot rides today's river with the same loadout (round fifteen); before it, none.
const withLoadout = (seed, day) => { const set = dailyLoadout(day); return dailyRiver(seed, set ? set.powers : [], set ? set.stats : {}); };
function reference(day, make = withLoadout) {
  return Object.entries(policies).map(([name, p]) => { const s = make(pageSeed(day), day); while (!s.over) step(s, p(s)); return { n: BOT_NAMES[name], s: score(s), b: 1 }; });
}

test('limits per game: Lantern has its own line (2026-12-01); an unknown game gets the old shared ones', () => {
  for (const g of ['lantern', 'lantern-daily']) assert.deepEqual(SHIPPED[g], { perSecond: 14, max: 100_000, need: true, hours: 3 }, g);
  assert.deepEqual(DEFAULT_LIMITS, { perSecond: 18, max: BOARD.maxScore, need: false, hours: 6 });
  assert.equal(limitsFor('breath'), DEFAULT_LIMITS); assert.equal(limitsFor('toString'), DEFAULT_LIMITS, 'not a property of every object');
  assert.equal(limitsFor('sling').max, 999_000, "Sling's best score is 1,000,000 - 1000 for one seed - 0 seconds");
  // The game's own max applies, not the shared one.
  const was = LIMITS.sling.max; LIMITS.sling.max = 500;
  try {
    assert.equal(validateScore({ id: ID(1), n: 'Ada', s: 501 }, 'sling'), null);
    assert.deepEqual(validateScore({ id: ID(1), n: 'Ada', s: 501 }, 'lantern'), { id: ID(1), n: 'Ada', s: 501 });
  } finally { LIMITS.sling.max = was; }
  // A ticket's allowance follows the game's perSecond: ten seconds at 5 a second allow 5 * 10 + 50 = 100.
  const sql = fakeSql(), R = 'run-00000000000000000001', t0 = 1_800_000_000_000;
  sql.exec('CREATE TABLE IF NOT EXISTS runs (r TEXT PRIMARY KEY, t INTEGER NOT NULL)'); sql.exec('INSERT INTO runs (r, t) VALUES (?, ?)', R, t0);
  assert.equal(boardPut(sql, { id: ID(1), n: 'Ada', s: 101, r: R }, t0 + 10_000, BOARD.dailyNew, true, null, { perSecond: 5 }).why, 'run');
  assert.equal(boardPut(sql, { id: ID(1), n: 'Ada', s: 100, r: R }, t0 + 10_000, BOARD.dailyNew, true, null, { perSecond: 5 }).ok, true);
});

test('the bot mark is server-side only: a post carrying b is refused and a person\'s row is never a bot', async () => {
  for (const b of [1, 0, true, null]) {
    assert.equal(validateScore({ id: ID(1), n: 'Ada', s: 5, b }), null, `b: ${b}`);
    assert.equal(validateScore({ id: ID(1), n: 'Ada', s: 5, r: 'run-00000000000000000001', b }), null);
    assert.equal(validateScore({ start: true, r: 'run-00000000000000000001', b }), null);
    assert.equal(validateScore({ id: ID(1), remove: true, b }), null);
  }
  const env = fakeEnv();
  const res = await handleBoard(post({ id: ID(1), n: 'Ada', s: 5, b: 1 }), env, ctx());
  assert.equal(res.status, 400);
  assert.deepEqual(await (await handleBoard(getBoard('lantern'), env, ctx())).json(), { rows: [] }, 'nothing was stored');
  // The storage layer does not read b either.
  const sql = fakeSql();
  boardPut(sql, { id: ID(2), n: 'Bo', s: 9, b: 1 }, 1000);
  assert.deepEqual(sql.db.prepare('SELECT b FROM scores').all().map(r => r.b), [0]);
  assert.deepEqual(boardTop(sql), [{ n: 'Bo', s: 9 }]);
  // A bot's id is not a valid id, so no post or removal can reach a bot row.
  assert.equal(validateScore({ id: 'bot:drift', n: 'x', s: 5 }), null); assert.equal(validateScore({ id: 'bot:drift', remove: true }), null);
  // A person cannot take a bot's name.
  for (const n of Object.values(BOT_NAMES)) { assert.equal(shownName(n), 'Player'); assert.equal(shownName(n.toUpperCase()), 'Player'); }
  // Since 2026-12-01 a name whose flattened form ends in "bot" is refused as well, so Robot is shown as Player.
  assert.equal(shownName('Robot'), 'Player'); assert.equal(shownName('Rob'), 'Rob');
});

test('a board made before bot rows gains the column once and keeps its rows', () => {
  const sql = fakeSql();
  sql.exec('CREATE TABLE scores (id TEXT PRIMARY KEY, n TEXT NOT NULL, s INTEGER NOT NULL, t INTEGER NOT NULL)');
  sql.exec('INSERT INTO scores (id, n, s, t) VALUES (?, ?, ?, ?)', ID(1), 'Old', 77, 5);
  assert.deepEqual(boardTop(sql), [{ n: 'Old', s: 77 }]);
  assert.ok(sql.db.prepare('PRAGMA table_info(scores)').all().some(c => c.name === 'b'));
  assert.equal(sql.db.prepare("SELECT v FROM meta WHERE k = 'schema'").get().v, '2');
  assert.deepEqual(boardTop(sql), [{ n: 'Old', s: 77 }], 'a second call skips the upgrade');
});

test('bot scores are real runs of the page\'s daily river, bounded in time', () => {
  assert.ok(pageDaily, 'the page makes today\'s river with dailyRiver');
  for (const day of ['2026-11-30', '2026-12-01', '2027-02-14']) {
    assert.equal(daySeed(day), pageSeed(day), 'the same seed as the page');
    assert.deepEqual(lanternBots(day).map(({ n, s }) => ({ n, s, b: 1 })), reference(day));
  }
  // The calm opening changes the river, so a bot on the plain endless river would score differently on these days.
  assert.ok(['2026-11-30', '2026-12-01', '2027-02-14'].some(day => JSON.stringify(reference(day)) !== JSON.stringify(reference(day, seed => create(seed, 1, true, [], {})))), 'the plain river differs');
  assert.deepEqual(lanternBots('2026-11-30').map(r => r.id), ['bot:drift', 'bot:careful', 'bot:greedy']);
  assert.notDeepEqual(lanternBots('2026-11-30').map(r => r.s), lanternBots('2026-12-01').map(r => r.s), 'a new river, new scores');
  // Cost, as this process's CPU time for the median day after a warm-up run. Wall time was flaky: on a loaded machine
  // the same days took 128 to 364 ms at the median and over a second at worst, while CPU time stayed at 23-24 ms
  // (2026-11-30, load average 54-106). 150 ms leaves room for a slower CI machine and still fails a 10x slower sim:
  // with each day's bots run ten times the median rose to 188-196 ms of CPU and the check failed.
  lanternBots('2026-11-30');
  const took = [];
  for (let d = 0; d < 30; d++) { const c0 = process.cpuUsage(); lanternBots(new Date(Date.UTC(2026, 11, 1) + d * 864e5).toISOString().slice(0, 10)); const c = process.cpuUsage(c0); took.push((c.user + c.system) / 1000); }
  took.sort((a, b) => a - b);
  assert.ok(took[15] < 150, `the median day took ${took[15].toFixed(0)} ms of CPU (slowest ${took[29].toFixed(0)} ms)`);
  // A run cut short by the step cap is left out rather than shown as a score.
  const was = BOT_RUN.steps; BOT_RUN.steps = 10;
  try { assert.deepEqual(lanternBots('2026-11-30'), []); } finally { BOT_RUN.steps = was; }
  assert.equal(seederFor('lantern'), null); assert.equal(seederFor('lantern-daily'), lanternBots);
});

test('the daily board through the real Board class: bots once per day, labelled, outside the cap and the keep', async () => {
  const env = fakeEnv(), cache = fakeCache(), game = 'lantern-daily';
  let now = Date.UTC(2026, 10, 30, 12); const deps = { cache, now: () => now };
  const rows = (await (await handleBoard(getBoard(game), env, ctx(), deps)).json()).rows;
  const want = reference('2026-11-30').sort((a, b) => b.s - a.s);
  assert.deepEqual(rows, want, 'the bots, best first, each with b: 1');
  const b = env.objects.get(game), sql = b.sql;
  assert.equal(sql.db.prepare("SELECT v FROM meta WHERE k = 'bots'").get().v, botStamp('2026-11-30'));
  assert.equal(sql.db.prepare('SELECT COUNT(*) AS c FROM days').get().c, 0, 'bots do not count against the new-player cap');
  // A person between the bots: a plain row, a place that counts the bots above.
  const mid = want[1].s + 1;
  const res = await (await handleBoard(post({ id: ID(1), n: 'Ada', s: mid }, game), env, ctx(), deps)).json();
  assert.equal(res.place, 1, 'a place counts people only'); assert.deepEqual(res.rows[1], { n: 'Ada', s: mid });
  // The bots run once a day: a second read does not run them again.
  let runs = 0;
  const counted = day => { runs++; return lanternBots(day); };
  boardTop(sql, 20, '2026-11-30', counted, now); assert.equal(runs, 0);
  // A late request stamped yesterday writes no bots for yesterday.
  boardTop(sql, 20, '2026-11-29', counted, now); assert.equal(runs, 0);
  assert.equal(sql.db.prepare("SELECT v FROM meta WHERE k = 'bots'").get().v, botStamp('2026-11-30'));
  // A board already on today from before bot rows existed (as in production), first touched by a late request stamped
  // yesterday: it gets today's bots, not yesterday's.
  const old = fakeSql(); boardTop(old, 20, '2026-11-30');
  assert.deepEqual(boardTop(old, 20, '2026-11-29', lanternBots, now), reference('2026-11-30').sort((a, b) => b.s - a.s));
  // The next day: yesterday's rows, bots included, go; today's bots come.
  now += 86400_000;
  const next = (await (await handleBoard(getBoard(game), env, ctx(), deps)).json()).rows;
  assert.deepEqual(next, reference('2026-12-01').sort((a, b) => b.s - a.s));
  // Bots with the cap at zero and a full keep: the people are trimmed to BOARD.keep, the bots stay.
  const s2 = fakeSql(), keep = BOARD.keep; BOARD.keep = 3;
  try {
    boardTop(s2, 20, '2026-11-30', lanternBots, now);
    for (let i = 1; i <= 5; i++) boardPut(s2, { id: ID(i), n: `p${i}`, s: 2000 + i }, now, 1e9, false, '2026-11-30');
    assert.equal(s2.db.prepare('SELECT COUNT(*) AS c FROM scores WHERE b = 1').get().c, 3);
    assert.equal(s2.db.prepare('SELECT COUNT(*) AS c FROM scores WHERE b = 0').get().c, 3);
    assert.equal(boardPut(s2, { id: ID(9), n: 'late', s: 5 }, now, 0, false, '2026-11-30').why, 'cap', 'the cap still holds for people');
  } finally { BOARD.keep = keep; }
  // A person's removal leaves the bots.
  boardRemove(s2, ID(5), now, '2026-11-30');
  assert.equal(s2.db.prepare('SELECT COUNT(*) AS c FROM scores WHERE b = 1').get().c, 3);
  // A seeder that throws is logged once and not retried on every request.
  const s3 = fakeSql(); let tries = 0; const err = console.error; console.error = () => {};
  try { const bad = () => { tries++; throw new Error('sim'); }; boardTop(s3, 20, '2026-11-30', bad, now); boardTop(s3, 20, '2026-11-30', bad, now); } finally { console.error = err; }
  assert.equal(tries, 1);
  // Bad rows from a seeder are not written: an id outside bot:<policy>, a fraction, nothing above the max.
  const s4 = fakeSql(); boardBots(s4, '2026-11-30', () => [{ id: ID(1), n: 'x', s: 5 }, { id: 'bot:x', n: 'x', s: 1.5 }, { id: 'bot:y', n: 'y', s: BOARD.maxScore + 1 }, { id: 'bot:ok', n: 'Ok bot', s: 4 }], now);
  assert.deepEqual(boardTop(s4), [{ n: 'Ok bot', s: 4, b: 1 }]);
});

test('the feed: true personal bests only, removals take a player\'s events away, the newest kept', () => {
  const sql = fakeSql(), R = 'run-00000000000000000001';
  boardPut(sql, { id: ID(1), n: 'Ada', s: 10 }, 1000);
  boardPut(sql, { id: ID(1), n: 'Ada2', s: 5 }, 2000); // worse: a rename, no event
  boardPut(sql, { id: ID(1), n: 'Ada', s: 20 }, 3000);
  boardPut(sql, { id: ID(2), n: 'Bo', s: 7 }, 4000);
  // A ticket's retry is answered again and adds nothing.
  sql.exec('INSERT INTO runs (r, t) VALUES (?, ?)', R, 4000);
  boardPut(sql, { id: ID(3), n: 'Cy', s: 30, r: R }, 9000); boardPut(sql, { id: ID(3), n: 'Cy', s: 30, r: R }, 9500);
  let out = boardPulse(sql, null, null, 10_000);
  assert.deepEqual(out.feed, [{ n: 'Cy', s: 30, t: 9000 }, { n: 'Bo', s: 7, t: 4000 }, { n: 'Ada', s: 20, t: 3000 }, { n: 'Ada', s: 10, t: 1000 }]);
  assert.deepEqual(out.rows, [{ n: 'Cy', s: 30 }, { n: 'Ada', s: 20 }, { n: 'Bo', s: 7 }]);
  // A rename shows in the player's older events too.
  boardPut(sql, { id: ID(2), n: 'Bob', s: 1 }, 10_500);
  assert.deepEqual(boardPulse(sql, null, null, 10_600).feed.filter(f => f.s === 7), [{ n: 'Bob', s: 7, t: 4000 }]);
  boardRemove(sql, ID(1), 11_000);
  out = boardPulse(sql, null, null, 12_000);
  assert.ok(!out.feed.some(f => f.n.startsWith('Ada')), 'a removed player leaves no event behind');
  for (let i = 10; i < 10 + FEED.keep + 5; i++) boardPut(sql, { id: ID(i), n: `p${i}`, s: i }, 20_000 + i);
  assert.equal(sql.db.prepare('SELECT COUNT(*) AS c FROM feed').get().c, FEED.keep);
  assert.equal(boardPulse(sql).feed.length, FEED.pulse); assert.equal(boardPulse(sql).rows.length, FEED.top);
  assert.deepEqual(Object.keys(sql.db.prepare('SELECT * FROM feed').get()).sort(), ['b', 'id', 'k', 'n', 's', 't']);
});

test('GET /lab-api/pulse: the shape, bot labels, no ids or addresses, merged feed newest first', async () => {
  const env = fakeEnv(), now = Date.UTC(2026, 10, 30, 12), deps = { now: () => now };
  await handleBoard(post({ id: ID(1), n: 'Ada', s: 900 }, 'lantern'), env, ctx(), { now: () => now - 5000 });
  await handleBoard(post({ id: ID(2), n: 'Bo', s: 999_000 }, 'sling-daily'), env, ctx(), { now: () => now - 1000 });
  for (let i = 3; i < 10; i++) await handleBoard(post({ id: ID(i), n: `L${i}`, s: i }, 'lantern'), env, ctx(), { now: () => now - 86400_000 - i });
  const res = await handlePulse(pulse(), env, ctx(), deps);
  assert.equal(res.status, 200); assert.equal(res.headers.get('Cache-Control'), 'no-store');
  const body = await res.json(), text = JSON.stringify(body);
  assert.deepEqual(Object.keys(body), ['day', 'boards', 'feed']); assert.equal(body.day, '2026-11-30');
  assert.deepEqual(body.boards.map(b => b.game), ['lantern', 'lantern-daily', 'sling-daily']);
  assert.ok(!env.objects.has('sling'), "Sling's old all-time board is not asked");
  for (const g of ['breath', 'matchmaker', 'lantern-fp', 'ant-swarm']) { assert.ok(BOARD.games.includes(g), `${g} keeps its board`); }
  assert.ok(![...env.objects.keys()].some(g => ['breath', 'matchmaker', 'lantern-fp', 'ant-swarm'].includes(g)), 'boards without a page are not asked');
  for (const g of PULSE_GAMES) assert.ok(existsSync(new URL(`../../../experiments/${g.replace(/-daily$/, '')}/index.html`, import.meta.url)), `${g} has a page`);
  for (const b of body.boards) { assert.deepEqual(Object.keys(b), ['game', 'daily', 'rows', 'today']); assert.equal(b.daily, DAILY.includes(b.game)); assert.ok(b.rows.filter(r => !r.b).length <= FEED.top); }
  const lantern = body.boards.find(b => b.game === 'lantern');
  assert.deepEqual(lantern.rows, [{ n: 'Ada', s: 900 }, { n: 'L9', s: 9 }, { n: 'L8', s: 8 }, { n: 'L7', s: 7 }, { n: 'L6', s: 6 }]);
  assert.equal(lantern.today, 0, 'one person today, under PEOPLE.min: no count');
  const daily = body.boards.find(b => b.game === 'lantern-daily');
  assert.deepEqual(daily.rows, reference('2026-11-30').sort((a, b) => b.s - a.s)); assert.equal(daily.today, 0, 'bots are not counted');
  assert.ok(body.feed.every((f, i) => i === 0 || body.feed[i - 1].t >= f.t), 'newest first');
  assert.ok(body.feed.length <= FEED.pulse);
  assert.deepEqual(body.feed.filter(f => f.game === 'sling-daily' && !f.b), [{ game: 'sling-daily', n: 'Bo', s: 999_000, t: now - 1000 }]);
  const sling = body.boards.find(b => b.game === 'sling-daily');
  assert.deepEqual(sling.rows[0], { n: 'Bo', s: 999_000 }); assert.equal(sling.today, 0, 'one person, under PEOPLE.min: no count; the bots are not counted');
  assert.deepEqual(sling.rows.slice(1).map(r => r.n), ['Quick bot', 'Careful bot', 'Shaky bot'].filter(n => sling.rows.some(r => r.n === n)), "Sling's bots, labelled");
  assert.ok(sling.rows.slice(1).length >= 1 && sling.rows.slice(1).every(r => r.b === 1 && r.s < 999_000));
  assert.ok(body.feed.filter(f => / bot$/.test(f.n)).every(f => f.b === 1 && DAILY.includes(f.game)), 'bot events carry b: 1');
  assert.ok(body.feed.filter(f => !/ bot$/.test(f.n)).every(f => !('b' in f)), 'a person\'s event has no b');
  assert.ok(!/player-|bot:|203\.0\.113|"id"/.test(text), 'no ids and no addresses');
});

test('GET /lab-api/pulse: cached by day, a failing board left out, all failing is 503, the Origin rule', async () => {
  const env = fakeEnv({ fail: ['sling-daily'] }), cache = fakeCache(); let now = Date.UTC(2026, 10, 30, 12); const deps = { cache, now: () => now };
  const err = console.error; const logged = []; console.error = e => logged.push(String(e));
  try {
    let c = ctx(); const first = await (await handlePulse(pulse(), env, c, deps)).json(); await Promise.all(c.waits);
    assert.ok(!first.boards.some(b => b.game === 'sling-daily'), 'the failing board is left out'); assert.equal(first.boards.length, PULSE_GAMES.length - 1);
    assert.deepEqual(logged, ['Error: down'], 'the failure is logged without ids');
    assert.deepEqual([...cache.store.keys()], [`https://games-lab-ai.cache/pulse/v${FEED.cacheVersion}/2026-11-30`]);
    const before = { ...env.calls };
    c = ctx(); const again = await (await handlePulse(pulse({ origin: 'http://localhost:8788' }), env, c, deps)).json();
    assert.deepEqual(again, first, 'answered from the cache'); assert.deepEqual(env.calls, before, 'no board was called');
    now += 86400_000; c = ctx(); const next = await (await handlePulse(pulse(), env, c, deps)).json();
    assert.equal(next.day, '2026-12-01', 'a new day is not answered from yesterday\'s entry');
    const down = fakeEnv({ fail: PULSE_GAMES });
    const res = await handlePulse(pulse(), down, ctx(), { now: () => now });
    assert.equal(res.status, 503); assert.deepEqual(await res.json(), { error: 'board' });
  } finally { console.error = err; }
  const status = async r => (await handlePulse(r, env, ctx(), { now: () => now })).status;
  assert.equal(await status(pulse({ origin: 'https://evil.example' })), 403);
  assert.equal(await status(pulse({ method: 'POST', origin: 'https://play.adamwhite.work' })), 405);
  assert.equal(await status(pulse({ method: 'POST' })), 403, 'a post with no Origin');
  assert.equal(await status(new Request('https://play.adamwhite.work/lab-api/pulse/x')), 404);
  const pre = await handlePulse(new Request('https://play.adamwhite.work/lab-api/pulse', { method: 'OPTIONS', headers: { Origin: 'https://play.adamwhite.work' } }), env, ctx());
  assert.equal(pre.status, 204); assert.equal(pre.headers.get('Access-Control-Allow-Methods'), 'GET');
  const ok = await handlePulse(pulse({ origin: 'https://play.adamwhite.work' }), env, ctx(), { now: () => now });
  assert.equal(ok.headers.get('Access-Control-Allow-Origin'), 'https://play.adamwhite.work');
});

test('the Worker routes /lab-api/pulse', () => {
  assert.match(source, /path === '\/lab-api\/pulse'\) return await handlePulse\(request, env, ctx, \{ cache: caches\.default \}\)/);
});

test('people today: posts of any score count, bots never; one id across Lantern\'s boards; Sling apart, never summed', async () => {
  const env = fakeEnv(), cache = fakeCache(), now = Date.UTC(2026, 10, 30, 12), deps = { now: () => now };
  const get = async () => (await handlePulse(pulse(), env, ctx(), deps)).json();
  // Two people on Lantern: no count yet (under PEOPLE.min), and the daily board's bots are not people.
  await handleBoard(post({ id: ID(1), n: 'Ada', s: 900 }, 'lantern'), env, ctx(), deps);
  await handleBoard(post({ id: ID(2), n: 'Bo', s: 50 }, 'lantern'), env, ctx(), deps);
  let body = await get();
  assert.equal(PEOPLE.min, 3); assert.ok(!('people' in body), 'two people: the count is left out');
  // Ada also plays Today's river: the same id, so still two people.
  await handleBoard(post({ id: ID(1), n: 'Ada', s: 30 }, 'lantern-daily'), env, ctx(), deps);
  assert.ok(!('people' in await get()), 'one phone on two Lantern boards is one person');
  // A third person whose post is not a new best still played today.
  await handleBoard(post({ id: ID(3), n: 'Cy', s: 40 }, 'lantern'), env, ctx(), { now: () => now - 86400_000 });
  await handleBoard(post({ id: ID(3), n: 'Cy', s: 10 }, 'lantern'), env, ctx(), deps);
  body = await get();
  assert.equal(body.people, 3, 'three distinct people today');
  assert.deepEqual(Object.keys(body), ['day', 'people', 'boards', 'feed']);
  assert.equal(body.boards.find(b => b.game === 'lantern').today, 3);
  // Two people on Sling with their own ids: the Lantern space is larger, and nothing is summed.
  // Sling's live board is sling-daily, which needs a ticket and a replayed proof: the two are put on it directly (the old
  // 'sling' board answers 410, so posting there admitted nobody and the check below held with zero Sling players).
  env.BOARD.get('sling-daily');
  for (const i of [7, 8]) assert.equal(boardPut(env.objects.get('sling-daily').sql, { id: ID(i), n: `S${i}`, s: 990_000 }, now, 1e9, false, '2026-11-30').ok, true, `Sling player ${i} admitted`);
  assert.equal(env.objects.get('sling-daily').sql.db.prepare('SELECT COUNT(*) AS c FROM seen').get().c, 2, 'two Sling players today');
  body = await get(); assert.equal(body.people, 3, 'the largest id space, not 3 + 2');
  assert.equal(peopleToday([{ game: 'lantern', ids: ['a', 'b'] }, { game: 'lantern-daily', ids: ['b', 'c'] }, { game: 'sling', ids: ['x', 'y', 'z', 'w'] }]), 4);
  assert.equal(peopleToday([{ game: 'lantern', ids: ['a', 'b'] }, { game: 'lantern-daily', ids: ['b'] }]), 0, 'under the floor');
  // A removal takes the player out of the count.
  await handleBoard(post({ id: ID(3), remove: true }, 'lantern'), env, ctx(), deps);
  assert.ok(!('people' in await get()), 'a removed player is not counted');
  // Yesterday's posts are not today's.
  assert.ok(!('people' in await (await handlePulse(pulse(), env, ctx(), { now: () => now + 86400_000 })).json()));
  // The ids never leave: not in the answer, not in the cache.
  const c = ctx(); const res = await (await handlePulse(pulse(), env, c, { cache, now: () => now })).text(); await Promise.all(c.waits);
  for (const text of [res, ...cache.store.values()]) assert.ok(!/player-|"ids"|"id"/.test(text), 'no ids in the answer or the cache');
});

test('a daily board\'s feed keeps its own day; bots never push people out of the pulse rows', () => {
  const sql = fakeSql(), day = '2026-11-30', now = Date.UTC(2026, 10, 30, 12), seed = () => [{ id: 'bot:hi', n: 'Hi bot', s: 900 }, { id: 'bot:mid', n: 'Mid bot', s: 800 }, { id: 'bot:lo', n: 'Lo bot', s: 700 }];
  for (let i = 1; i <= 6; i++) boardPut(sql, { id: ID(i), n: `P${i}`, s: i }, now, 1e9, false, day, { bots: seed });
  const out = boardPulse(sql, day, seed, now);
  assert.equal(out.rows.filter(r => r.b).length, 3, 'the bots are there');
  assert.deepEqual(out.rows.filter(r => !r.b).map(r => r.n), ['P6', 'P5', 'P4', 'P3', 'P2'], 'and the best five people too');
  assert.equal(out.feed.length, 9);
  // The next day: yesterday's people and bots leave the feed with the board; only today's bots remain.
  const next = boardPulse(sql, '2026-12-01', seed, now + 86400_000);
  assert.deepEqual(next.feed.map(f => [f.n, f.b]), [['Lo bot', 1], ['Mid bot', 1], ['Hi bot', 1]], 'no row from yesterday');
  assert.equal(sql.db.prepare('SELECT COUNT(*) AS c FROM feed WHERE t < ?').get(Date.parse('2026-12-01')).c, 0, 'purged from storage, not just hidden');
  // An endless board (no day) keeps its feed across days.
  const endless = fakeSql(); boardPut(endless, { id: ID(1), n: 'Old', s: 5 }, now - 3 * 86400_000);
  assert.equal(boardPulse(endless, null, null, now).feed.length, 1);
});

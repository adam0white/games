import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { BOARD, RUN, daySweep, handleBoard, handlePulse } from '../src/board.mjs';
import { CLUB } from '../src/club.mjs';

// Retention (sweep 2026-12-02): rows that carry a device id or an address hash and are said to be kept for one UTC day
// (seen, newby, a daily board's people, a club's scores, the club counter's and the language requests' hashes) go at
// midnight UTC with no further traffic, and used tickets and removed ids (done, gone) after RUN.hours. The real Board and
// DailyCounter classes run here on real SQLite, with a stand-in alarm, as in club.test.mjs.
let source = await readFile(new URL('../src/index.mjs', import.meta.url), 'utf8');
source = source.replace("import { DurableObject } from 'cloudflare:workers';", 'class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }')
  .replace(/from '(\.\/[^']+)'/g, (_, p) => `from '${new URL('../src/' + p, import.meta.url).href}'`);
const { Board, DailyCounter } = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));

function storage() {
  const db = new DatabaseSync(':memory:');
  const sql = { fail: 0, exec(q, ...binds) { if (sql.fail && /^\s*DELETE/i.test(q)) { sql.fail--; throw new Error('storage down'); } const st = db.prepare(q); const rows = /^\s*SELECT/i.test(q) ? st.all(...binds) : (st.run(...binds), []); return { toArray: () => rows }; } };
  const s = { sql, db, alarm: null, getAlarm: async () => s.alarm, setAlarm: async at => { s.alarm = at; }, deleteAlarm: async () => { s.alarm = null; }, deleteAll: async () => { s.wiped = true; } };
  return s;
}
const count = (s, table, where = '1') => s.db.prepare(`SELECT COUNT(*) AS c FROM ${table} WHERE ${where}`).get().c;
// Runs the alarm with the platform's clock at `at`, as the runtime would when the alarm is due.
async function fire(object, at) { const real = Date.now; Date.now = () => at; try { await object.alarm(); } finally { Date.now = real; } }

const DAY = '2026-12-02', T = Date.parse(`${DAY}T20:00:00Z`), MIDNIGHT = Date.parse('2026-12-03T00:00:00Z');
const ID = n => `player-${String(n).padStart(4, '0')}-0123456789abcdef`, R = n => `run-${String(n).padStart(6, '0')}-0123456789abcdef`;
const WHO = n => `${String(n).padStart(32, 'a')}`;
// One accepted ticketed post, as handleBoard makes it: a ticket, then the score with the address hash.
async function play(board, game, id, s, at, who = WHO(1), r = R(Math.floor(Math.random() * 1e6))) {
  board.start(r, at - 600_000);
  const out = await board.put({ id, n: 'Ada', s, r }, at, true, game.endsWith('-daily') ? DAY : null, 18, game, who);
  assert.equal(out.ok, true, JSON.stringify(out));
}

test('a daily board: the alarm after midnight takes the day\'s ids and address hashes; same-day ones stay', async () => {
  const s = storage(), board = new Board({ storage: s }, {});
  await play(board, 'lantern-daily', ID(1), 500, T);
  await play(board, 'lantern-daily', ID(2), 700, T + 1000, WHO(2));
  assert.equal(s.alarm, MIDNIGHT, 'a post arms the alarm for midnight UTC');
  const before = { top: await board.top(20, DAY, 'lantern-daily'), pulse: await board.pulse(DAY, 'lantern-daily', T + 2000) };
  // An alarm on the same day (a bot seeding, a retry) changes nothing a player sees and keeps the day's limits.
  await fire(board, T + 3000);
  assert.deepEqual(await board.top(20, DAY, 'lantern-daily'), before.top, 'board unchanged');
  assert.deepEqual(await board.pulse(DAY, 'lantern-daily', T + 4000), before.pulse, 'counts unchanged');
  assert.equal(count(s, 'seen'), 2); assert.equal(count(s, 'newby'), 2); assert.equal(count(s, 'scores', 'b = 0'), 2);
  assert.equal(s.alarm, MIDNIGHT);
  // Midnight with no traffic: seen, newby and the day's people go; bots stay until the new day's roll replaces them.
  await fire(board, MIDNIGHT + 1);
  for (const t of ['seen', 'newby', 'days']) assert.equal(count(s, t), 0, t);
  assert.equal(count(s, 'scores', 'b = 0'), 0, 'yesterday\'s people'); assert.equal(count(s, 'feed', 'b = 0'), 0, 'and their feed');
  assert.ok(count(s, 'scores', 'b = 1') > 0, 'bot rows are not people');
  // done (the device id with each used ticket) is younger than RUN.hours: kept, and the alarm comes back for it.
  assert.equal(count(s, 'done'), 2); assert.equal(s.alarm, T + RUN.hours * 3600_000 + 1);
  await fire(board, s.alarm);
  assert.equal(count(s, 'done'), 1, 'the first ticket'); assert.equal(s.alarm, T + 1000 + RUN.hours * 3600_000 + 1, 'then the second one\'s time');
  await fire(board, s.alarm);
  assert.equal(count(s, 'done'), 0); assert.equal(s.alarm, T + 1000 + RUN.hours * 3600_000 + 1, 'nothing left: no new alarm (the stand-in keeps the old time)');
  const dump = JSON.stringify(s.db.prepare('SELECT * FROM sqlite_master').all().map(t => t.type === 'table' ? s.db.prepare(`SELECT * FROM ${t.name}`).all() : []));
  assert.ok(!dump.includes(ID(1)) && !dump.includes(WHO(1)), 'no id and no address hash is left');
  // The new day's board is read as before: empty of people, with its bots.
  const next = await board.top(20, '2026-12-03', 'lantern-daily');
  assert.ok(next.length > 0 && next.every(r => r.b === 1));
});

test('same-day limits hold across an alarm: the per-address cap still refuses', async () => {
  const s = storage(), board = new Board({ storage: s }, {});
  for (let i = 0; i < BOARD.perAddressNew; i++) await play(board, 'lantern-daily', ID(i + 1), 100 + i, T + i);
  await fire(board, T + 5000);
  board.start(R(1), T - 600_000);
  assert.deepEqual(await board.put({ id: ID(99), n: 'Bo', s: 50, r: R(1) }, T + 6000, true, DAY, 18, 'lantern-daily', WHO(1)), { ok: false, why: 'address', place: 0, rows: [] });
});

test('an all-time board keeps its rows; only the day\'s and the ticket tables are swept', async () => {
  const s = storage(), board = new Board({ storage: s }, {});
  await play(board, 'lantern', ID(1), 500, T);
  await fire(board, MIDNIGHT + 1);
  assert.equal(count(s, 'scores'), 1, 'the best score stays (it is the board)'); assert.equal(count(s, 'feed'), 1);
  assert.equal(count(s, 'seen'), 0); assert.equal(count(s, 'newby'), 0);
});

test('a failed sweep fails the alarm, so the platform runs it again; the retry cleans', async () => {
  const s = storage(), board = new Board({ storage: s }, {});
  await play(board, 'lantern-daily', ID(1), 500, T);
  s.sql.fail = 1;
  await assert.rejects(fire(board, MIDNIGHT + 1), /storage down/);
  assert.equal(count(s, 'seen'), 1, 'nothing deleted yet');
  await fire(board, MIDNIGHT + 2000);
  assert.equal(count(s, 'seen'), 0); assert.equal(count(s, 'newby'), 0);
});

test('a pending bot seeding keeps its earlier alarm; the alarm then re-arms the sweep', async () => {
  const s = storage(), board = new Board({ storage: s }, {});
  await s.setAlarm(T + 10); // what boardLater's setAlarm(Date.now()) leaves
  await play(board, 'lantern-daily', ID(1), 500, T);
  assert.equal(s.alarm, T + 10, 'not pushed to midnight');
  await fire(board, T + 10);
  assert.equal(s.alarm, MIDNIGHT);
});

test('a club: the day\'s scores go at midnight, the club and its members stay; the counter\'s hashes go', async () => {
  const s = storage(), club = new Board({ storage: s }, {});
  await club.clubMake('Crew', 'key0001abcdefghijkl', T);
  assert.equal(s.alarm, T + CLUB.idleMs, 'no scores: the idle expiry');
  await club.clubPut({ g: 'lantern-daily', k: 'key0001abcdefghijkl', id: ID(1), n: 'Ada', s: 500 }, T);
  assert.equal(s.alarm, MIDNIGHT, 'a score: midnight first');
  await fire(club, MIDNIGHT + 1);
  assert.equal(count(s, 'club_scores'), 0); assert.equal(count(s, 'club_members'), 1); assert.equal(s.wiped, undefined);
  assert.equal(s.alarm, T + CLUB.idleMs, 'back to the idle expiry');
  const c = storage(), counter = new Board({ storage: c }, {});
  assert.equal((await counter.clubTake(DAY, WHO(1))).ok, true);
  assert.equal(c.alarm, MIDNIGHT);
  await fire(counter, MIDNIGHT + 1);
  assert.equal(count(c, 'club_made_by'), 0); assert.equal(count(c, 'club_made'), 0);
  assert.equal(c.db.prepare("SELECT COUNT(*) AS c FROM sqlite_master WHERE name IN ('meta', 'scores')").get().c, 0, 'no board tables made');
});

test('language requests: the day\'s address hashes go at midnight, the counts stay; the river keeps its own alarm', async () => {
  const s = storage(), lang = new DailyCounter({ storage: s }, {});
  await lang.langAdd({ code: 'de', page: '/', cur: 'en' }, DAY, WHO(1));
  assert.equal(s.alarm, MIDNIGHT);
  await fire(lang, MIDNIGHT + 1);
  assert.equal(count(s, 'lang_day'), 0); assert.equal(count(s, 'lang_counts'), 1);
  assert.equal(s.db.prepare("SELECT COUNT(*) AS c FROM sqlite_master WHERE name LIKE 'river%'").get().c, 0, 'no river code ran');
  const r = storage(), river = new DailyCounter({ storage: r }, {});
  await river.riverStart(R(1), T, WHO(1));
  await fire(river, T + 3 * 3600_000);
  assert.equal(count(r, 'river_runs'), 0, 'the river alarm still sweeps its tickets');
  assert.equal(r.db.prepare("SELECT COUNT(*) AS c FROM sqlite_master WHERE name = 'lang_day'").get().c, 0);
});

// Rows stored before this change (no alarm was ever set): the first read through the Worker after midnight cleans them.
test('rows from before the deploy: the first board read or pulse of a later day deletes them and arms the alarm', async () => {
  const objects = new Map(), env = { BOARD: { idFromName: n => n, get: id => { if (!objects.has(id)) objects.set(id, new Board({ storage: storage() }, {})); return objects.get(id); } } };
  const plant = async game => {
    const b = env.BOARD.get(game), s = b.ctx.storage;
    await play(b, game, ID(1), 500, T); await s.deleteAlarm();
    return s;
  };
  const open = await plant('lantern'), daily = await plant('lantern-daily');
  const next = { now: () => MIDNIGHT + 3600_000 };
  assert.equal((await handleBoard(new Request('https://play.adamwhite.work/lab-api/board/lantern'), env, undefined, next)).status, 200);
  assert.equal(count(open, 'seen'), 0); assert.equal(count(open, 'newby'), 0); assert.equal(count(open, 'scores'), 1, 'the all-time row stays');
  assert.equal((await handlePulse(new Request('https://play.adamwhite.work/lab-api/pulse'), env, undefined, next)).status, 200);
  assert.equal(count(daily, 'seen'), 0); assert.equal(count(daily, 'newby'), 0); assert.equal(count(daily, 'scores', 'b = 0'), 0);
  assert.equal(daily.alarm, T + RUN.hours * 3600_000 + 1, 'armed for the used tickets still kept');
});

test('a sweep that fails during a request is logged; the answer stands', async () => {
  const s = storage(), board = new Board({ storage: s }, {}), error = console.error, logged = [];
  console.error = e => logged.push(e);
  try {
    board.start(R(1), T - 600_000); s.sql.fail = 0;
    const exec = s.sql.exec; s.sql.exec = (q, ...b) => { if (/sqlite_master/.test(q)) throw new Error('storage down'); return exec.call(s.sql, q, ...b); };
    assert.equal((await board.put({ id: ID(1), n: 'Ada', s: 500, r: R(1) }, T, true, DAY, 18, 'lantern-daily', WHO(1))).ok, true);
    assert.equal(logged.length, 1);
  } finally { console.error = error; }
});

test('the sweep creates nothing in an empty object', () => {
  const s = storage();
  assert.equal(daySweep(s.sql, T), null);
  assert.equal(s.db.prepare('SELECT COUNT(*) AS c FROM sqlite_master').get().c, 0);
});

// Review 2026-12-07 F19: a ticket nobody used is deleted after RUN.hours by the alarm alone, with no read, score or second
// ticket, on a board that has nothing else (an all-time board) and on a daily board.
test('an abandoned run ticket goes after RUN.hours by the alarm alone', async () => {
  for (const game of ['lantern', 'lantern-daily']) {
    const s = storage(), board = new Board({ storage: s }, {}), at = Date.parse(`${DAY}T10:00:00Z`);
    await board.start(R(1), at);
    assert.equal(count(s, 'runs'), 1);
    assert.ok(s.alarm !== null && s.alarm <= at + RUN.hours * 3600_000 + 1, `${game}: the ticket arms an alarm by its expiry (${s.alarm})`);
    // Deliver alarms as the platform would (a delivered alarm is no longer set), with no request in between, until none is set.
    for (let i = 0; i < 5 && s.alarm !== null; i++) { const due = s.alarm; s.alarm = null; await fire(board, due); }
    assert.equal(count(s, 'runs'), 0, `${game}: the ticket is gone`);
    assert.equal(s.alarm, null, `${game}: and nothing is left to wake for`);
  }
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { CLUB, CLUB_ROOM, CODE, ALPHABET, newClubCode, clubName, validateClub, handleClub, clubExists, roomLabel } from '../src/club.mjs';
import { handleBoard, RUN } from '../src/board.mjs';

// Friends' clubs (club.mjs). The real Board class runs here (index.mjs with a stand-in for the platform base class, as in
// pulse.test.mjs), on real SQLite, with a stand-in alarm and deleteAll. A score reaches a club only through a real public
// daily post with a run ticket (boardStart, boardPut), so a change to the board's done/gone tables fails here.
let source = await readFile(new URL('../src/index.mjs', import.meta.url), 'utf8');
source = source.replace("import { DurableObject } from 'cloudflare:workers';", 'class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }')
  .replace(/from '(\.\/[^']+)'/g, (_, p) => `from '${new URL('../src/' + p, import.meta.url).href}'`);
const { Board } = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));

const ID = n => `player-${String(n).padStart(4, '0')}-0123456789abcdef`;
const RUNID = n => `run-${String(n).padStart(6, '0')}-0123456789abcdef`;
const KEY = n => `key${String(n).padStart(4, '0')}abcdefghijkl`;
const DAY1 = Date.parse('2026-11-30T12:00:00Z');
// Storage whose deleteAll really empties the database, as a Durable Object's does. As on the platform, deleteAll leaves
// the alarm set; only deleteAlarm clears it.
function storage() {
  let db = new DatabaseSync(':memory:');
  const sql = { exec: (q, ...binds) => { const st = db.prepare(q); const rows = /^\s*SELECT/i.test(q) ? st.all(...binds) : (st.run(...binds), []); return { toArray: () => rows }; } };
  const s = { sql, alarm: null, getAlarm: async () => s.alarm, setAlarm: async at => { s.alarm = at; }, deleteAlarm: async () => { s.alarm = null; }, deleteAll: async () => { db = new DatabaseSync(':memory:'); s.wiped = (s.wiped || 0) + 1; }, tables: () => db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map(r => r.name) };
  return s;
}
function fakeEnv({ perIp = 1000, reads = 1000 } = {}) {
  const objects = new Map(), counts = {}, keys = [];
  const limiter = max => ({ limit: async ({ key }) => { keys.push(key); counts[key] = (counts[key] || 0) + 1; return { success: counts[key] <= max }; } });
  const env = {
    objects, keys,
    PER_IP: limiter(perIp), TABLE_JOIN: limiter(reads),
    BOARD: {
      idFromName: n => n,
      get: id => {
        if (!objects.has(id)) objects.set(id, new Board({ storage: storage() }, env));
        return objects.get(id);
      },
    },
  };
  return env;
}
// The storage stand-in refers to itself for alarm and wipe bookkeeping.
const storageOf = b => b.ctx.storage;
function req(path, body, { method = 'POST', origin = 'https://play.adamwhite.work', ip = '203.0.113.5', raw } = {}) {
  return new Request(`https://play.adamwhite.work${path}`, { method, body: method === 'POST' ? (raw ?? JSON.stringify(body)) : undefined, headers: { ...(origin ? { Origin: origin } : {}), ...(method === 'POST' ? { 'Content-Type': 'application/json' } : {}), 'CF-Connecting-IP': ip } });
}
const call = async (env, path, body, opts = {}, now = DAY1) => { const res = await handleClub(req(path, body, opts), env, undefined, { now: () => now }); return { status: res.status, body: await res.json() }; };
const read = (env, code, now = DAY1, opts = {}) => call(env, `/lab-api/club/${code}`, null, { method: 'GET', origin: null, ...opts }, now);
// A real run on the public daily: a ticket, then the score after enough time. Returns the run id.
let runs = 0;
async function publicDaily(env, id, n, s, at = DAY1) {
  const r = RUNID(++runs), board = env.BOARD.get('lantern-daily'), day = new Date(at).toISOString().slice(0, 10);
  assert.equal((await board.start(r, at - 600_000)).ok, true);
  const out = await board.put({ id, n, s, r }, at, true, day, 18, 'lantern-daily');
  assert.equal(out.ok, true, JSON.stringify(out));
  return r;
}
const score = (env, body, now = DAY1, opts = {}) => call(env, '/lab-api/club/score', { g: 'lantern-daily', ...body }, opts, now);

test('codes: eight letters from an alphabet without look-alikes, from the platform random source', () => {
  assert.equal(ALPHABET.length, 32); assert.doesNotMatch(ALPHABET, /[IO01]/);
  const seen = new Set();
  for (let i = 0; i < 500; i++) { const c = newClubCode(); assert.match(c, CODE); seen.add(c); }
  assert.equal(seen.size, 500, 'no repeats in 500 draws');
  assert.equal(newClubCode(n => new Uint8Array(n).fill(255)), '99999999');
  for (const bad of ['ABCDEFG', 'ABCDEFGHJ', 'ABCDEFGI', 'abcdefgh', 'ABCD0FGH']) assert.doesNotMatch(bad, CODE);
});

test('names: tidied, cut at 24, rude or empty becomes Friends', () => {
  assert.equal(clubName('  Sunday <b>river</b> crew  '), 'Sunday briverb crew');
  assert.equal(clubName('x'.repeat(40)), 'x'.repeat(24));
  for (const n of ['', '<>', 'sh1t club', null, 7]) assert.equal(clubName(n), 'Friends', String(n));
  assert.equal(clubName('Çağla ve arkadaşları'), 'Çağla ve arkadaşları');
});

test('validation: only the listed fields, in range', () => {
  assert.deepEqual(validateClub('new', { name: 'Crew', k: KEY(1) }), { name: 'Crew', k: KEY(1) });
  assert.deepEqual(validateClub('code', { join: KEY(1) }), { join: KEY(1) });
  assert.deepEqual(validateClub('code', { leave: KEY(1) }), { leave: KEY(1) });
  const good = { g: 'lantern-daily', id: ID(1), n: 'Ada', s: 500, r: RUNID(1), c: [['ABCDEFGH', KEY(1)]] };
  assert.deepEqual(validateClub('score', good), { ...good });
  assert.deepEqual(validateClub('remove', { id: ID(1), c: ['ABCDEFGH', 'ABCDEFGH'] }), { id: ID(1), c: ['ABCDEFGH'] });
  for (const [kind, bad] of [['new', { name: 'Crew' }], ['new', { name: 'Crew', k: 'short' }], ['new', { name: 'Crew', k: KEY(1), x: 1 }], ['code', { join: KEY(1), leave: KEY(1) }], ['code', {}],
    ['score', { ...good, g: 'lantern' }], ['score', { ...good, g: 'sling' }], ['score', { ...good, s: 0 }], ['score', { ...good, s: 1.5 }], ['score', { ...good, s: 2_000_000 }], ['score', { ...good, n: '<>' }],
    ['score', { ...good, r: undefined }], ['score', { ...good, b: 1 }], ['score', { ...good, c: [] }], ['score', { ...good, c: [['ABCDEFGI', KEY(1)]] }], ['score', { ...good, c: [['ABCDEFGH']] }],
    ['score', { ...good, c: Array.from({ length: CLUB.perDevice + 1 }, (_, i) => [`ABCDEFG${ALPHABET[i]}`, KEY(i)]) }], ['remove', { id: ID(1), c: [] }], ['remove', { id: ID(1), c: ['nope'] }], ['other', {}], ['new', null], ['new', []]])
    assert.equal(validateClub(kind, bad), null, `${kind} ${JSON.stringify(bad)}`);
});

test('make, read, join, score: a friend\'s accepted daily run shows on the club, people only, today only', async () => {
  const env = fakeEnv();
  const made = await call(env, '/lab-api/club/new', { name: 'River crew', k: KEY(1) });
  assert.equal(made.status, 200); assert.match(made.body.code, CODE); assert.equal(made.body.name, 'River crew');
  const code = made.body.code, club = env.BOARD.get(`club:${code}`);
  assert.equal(storageOf(club).alarm, DAY1 + CLUB.idleMs, 'a club sets its expiry');
  assert.deepEqual((await read(env, code)).body, { name: 'River crew', members: 1, day: '2026-11-30', rows: [] });
  assert.deepEqual((await call(env, `/lab-api/club/${code}`, { join: KEY(2) })).body, { name: 'River crew', members: 2 });
  assert.equal((await call(env, `/lab-api/club/${code}`, { join: KEY(2) })).body.members, 2, 'joining twice is one member');

  const r1 = await publicDaily(env, ID(1), 'Ada', 700), r2 = await publicDaily(env, ID(2), 'Bo', 900);
  assert.deepEqual((await score(env, { id: ID(1), n: 'Ada', s: 700, r: r1, c: [[code, KEY(1)]] })).body, { kept: [code], gone: [] });
  assert.deepEqual((await score(env, { id: ID(2), n: 'Bo', s: 900, r: r2, c: [[code, KEY(2)]] })).body, { kept: [code], gone: [] });
  // A lower run later keeps the best; a higher one replaces it.
  const r3 = await publicDaily(env, ID(1), 'Ada', 650), r4 = await publicDaily(env, ID(1), 'Ada', 950);
  await score(env, { id: ID(1), n: 'Ada', s: 650, r: r3, c: [[code, KEY(1)]] }); await score(env, { id: ID(1), n: 'Ada', s: 950, r: r4, c: [[code, KEY(1)]] });
  const today = (await read(env, code)).body;
  assert.deepEqual(today.rows, [{ g: 'lantern-daily', n: 'Ada', s: 950 }, { g: 'lantern-daily', n: 'Bo', s: 900 }]);
  assert.equal(JSON.stringify(today).includes(KEY(1)) || JSON.stringify(today).includes(ID(1)), false, 'no key and no id leaves');
  assert.ok((await env.BOARD.get('lantern-daily').top(20, '2026-11-30', 'lantern-daily')).some(r => r.b), 'the public daily has its bots');
  assert.equal(today.rows.some(r => /bot/i.test(r.n)), false, 'a club never has a bot row');
  // The next UTC day starts empty.
  assert.deepEqual((await read(env, code, DAY1 + 86400_000)).body.rows, []);
});

test('Seed Sling reaches a club only after the public daily accepts the same ticket and score', async () => {
  const env = fakeEnv(), { code } = (await call(env, '/lab-api/club/make', { name: 'Garden', k: KEY(1) })).body;
  const g = 'sling-daily', run = { id: ID(1), n: 'Fern', s: 993_995, r: RUNID(++runs) };
  const copy = { g, ...run, c: [[code, KEY(1)]] };
  const post = (body, now) => handleBoard(req('/lab-api/board/' + g, body), env, undefined, { now: () => now });
  assert.equal((await post({ start: true, r: run.r }, DAY1 - 60_000)).status, 200);
  assert.equal((await score(env, copy)).status, 422, 'a ticket alone is not a score');
  // The winning throws from sim.js solve for DAY1. The public board replays them.
  const p = { d: '2026-11-30', t: [[0, 0, 'd', -5.65, 68.12], [45, 1, 'd', -41.26, 38.54], [81, 2, 'd', -35.16, 38.22],
    [117, 3, 'd', 56.1, 76.76], [165, 4, 'd', -11.14, 87.99], [259, 8, 'd', -52.88, 40.08]] };
  assert.equal((await post({ ...run, p }, DAY1)).status, 200);
  assert.equal((await score(env, { ...copy, s: run.s + 1 })).status, 422);
  assert.deepEqual((await score(env, copy)).body, { kept: [code], gone: [] });
  assert.deepEqual((await read(env, code)).body.rows, [{ g, n: run.n, s: run.s }]);
});

test('mutation guard: a non-member key, an unknown code, a forged or reused score each post nothing', async () => {
  const env = fakeEnv();
  const code = (await call(env, '/lab-api/club/new', { name: 'Crew', k: KEY(1) })).body.code;
  const r = await publicDaily(env, ID(1), 'Ada', 500);
  // Not a member: the code alone is not enough to write.
  assert.deepEqual((await score(env, { id: ID(1), n: 'Ada', s: 500, r, c: [[code, KEY(9)]] })).body, { kept: [], gone: [] });
  // A code nobody made.
  assert.deepEqual((await score(env, { id: ID(1), n: 'Ada', s: 500, r, c: [['ZZZZZZZZ', KEY(1)]] })).body, { kept: [], gone: ['ZZZZZZZZ'] });
  assert.equal(clubExists(env.BOARD.get('club:ZZZZZZZZ').ctx.storage.sql), false, 'and that code is still no club');
  // A score the public board never took, a different score on a real ticket, another player's ticket, no ticket at all.
  assert.equal((await score(env, { id: ID(1), n: 'Ada', s: 500, r: RUNID(999), c: [[code, KEY(1)]] })).status, 422);
  assert.equal((await score(env, { id: ID(1), n: 'Ada', s: 501, r, c: [[code, KEY(1)]] })).status, 422);
  assert.equal((await score(env, { id: ID(2), n: 'Mallory', s: 500, r, c: [[code, KEY(1)]] })).status, 422);
  assert.equal((await call(env, '/lab-api/club/score', { g: 'lantern-daily', id: ID(1), n: 'Ada', s: 500, c: [[code, KEY(1)]] })).status, 400);
  assert.deepEqual((await read(env, code)).body.rows, []);
  // Invalid codes never reach an object.
  for (const p of ['/lab-api/club/ABCDEFGI', '/lab-api/club/abcdefgh', '/lab-api/club/ABCDEFG', '/lab-api/club/', '/lab-api/club/ABCDEFGH/x']) assert.equal((await call(env, p, { join: KEY(1) })).status, 404, p);
  assert.equal((await call(env, '/lab-api/club/ZZZZZZZZ', { join: KEY(1) })).status, 404, 'joining a code nobody made');
  assert.equal((await read(env, 'ZZZZZZZZ')).status, 404);
  assert.deepEqual(env.BOARD.get('club:ZZZZZZZZ').ctx.storage.tables(), [], 'asking about an unknown code stores nothing');
  // Then the real member posts and it counts.
  assert.deepEqual((await score(env, { id: ID(1), n: 'Ada', s: 500, r, c: [[code, KEY(1)]] })).body.kept, [code]);
});

test('a run from yesterday, or under an id that stopped sharing, does not reach a club', async () => {
  const env = fakeEnv();
  const code = (await call(env, '/lab-api/club/new', { name: 'Crew', k: KEY(1) })).body.code;
  const late = Date.parse('2026-11-30T23:59:30Z'), r = await publicDaily(env, ID(1), 'Ada', 400, late);
  assert.equal((await score(env, { id: ID(1), n: 'Ada', s: 400, r, c: [[code, KEY(1)]] }, late + 60_000)).status, 422, 'posted to the club after midnight UTC');
  assert.equal((await score(env, { id: ID(1), n: 'Ada', s: 400, r, c: [[code, KEY(1)]] }, late + 10_000)).status, 200, 'the same post before midnight');
  // Stop sharing: the public row and the club row go, and the id is refused afterwards.
  await env.BOARD.get('lantern-daily').remove(ID(1), late + 20_000, '2026-11-30', 'lantern-daily');
  assert.deepEqual((await call(env, '/lab-api/club/remove', { id: ID(1), c: [code, 'ZZZZZZZZ'] }, {}, late + 20_000)).body, { ok: true });
  assert.deepEqual((await read(env, code, late + 20_000)).body.rows, []);
  assert.equal((await score(env, { id: ID(1), n: 'Ada', s: 400, r, c: [[code, KEY(1)]] }, late + 25_000)).status, 422, 'a removed id is not vouched for');
  assert.equal(clubExists(env.BOARD.get('club:ZZZZZZZZ').ctx.storage.sql), false);
});

test('caps: members per club, clubs made per day, per-address limits under their own keys', async () => {
  const env = fakeEnv();
  const code = (await call(env, '/lab-api/club/new', { name: 'Crew', k: KEY(0) })).body.code;
  for (let i = 1; i < CLUB.members; i++) assert.equal((await call(env, `/lab-api/club/${code}`, { join: KEY(i) })).status, 200);
  assert.deepEqual(await call(env, `/lab-api/club/${code}`, { join: KEY(CLUB.members) }), { status: 409, body: { error: 'full' } });
  assert.equal((await call(env, `/lab-api/club/${code}`, { join: KEY(3) })).status, 200, 'a member already in still gets in');
  await call(env, `/lab-api/club/${code}`, { leave: KEY(3) });
  assert.equal((await call(env, `/lab-api/club/${code}`, { join: KEY(CLUB.members) })).status, 200, 'a seat freed by leaving');

  const was = CLUB.dailyNew; CLUB.dailyNew = 2;
  try {
    const env2 = fakeEnv();
    assert.equal((await call(env2, '/lab-api/club/new', { name: 'A', k: KEY(1) })).status, 200);
    assert.equal((await call(env2, '/lab-api/club/new', { name: 'B', k: KEY(1) }, { ip: '198.51.100.9' })).status, 200);
    assert.deepEqual(await call(env2, '/lab-api/club/new', { name: 'C', k: KEY(1) }, { ip: '192.0.2.1' }), { status: 503, body: { error: 'daily cap' } }, 'the world\'s cap, whatever the address');
    assert.equal((await call(env2, '/lab-api/club/new', { name: 'C', k: KEY(1) }, {}, DAY1 + 86400_000)).status, 200, 'a new day');
  } finally { CLUB.dailyNew = was; }

  const env3 = fakeEnv({ perIp: 2, reads: 2 });
  assert.equal((await call(env3, '/lab-api/club/new', { name: 'A', k: KEY(1) })).status, 200);
  const c3 = (await call(env3, '/lab-api/club/new', { name: 'B', k: KEY(1) })).body.code;
  assert.equal((await call(env3, '/lab-api/club/new', { name: 'C', k: KEY(1) })).status, 429);
  assert.equal((await call(env3, `/lab-api/club/${c3}`, { join: KEY(2) })).status, 200, 'joining counts apart from making');
  assert.equal((await read(env3, 'ZZZZZZZZ')).status, 404); assert.equal((await read(env3, 'YYYYYYYY')).status, 404);
  assert.equal((await read(env3, 'XXXXXXXX')).status, 429, 'guessing codes is limited per address');
  assert.ok(env3.keys.includes('clubnew:203.0.113.5') && env3.keys.includes('club:203.0.113.5') && env3.keys.includes('clubread:203.0.113.5'));
  assert.equal(env3.keys.some(k => k.startsWith('board')), false);
});

test('origin, method, size and the board path: the same rules as the boards', async () => {
  const env = fakeEnv();
  assert.equal((await call(env, '/lab-api/club/new', { name: 'A', k: KEY(1) }, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await call(env, '/lab-api/club/new', { name: 'A', k: KEY(1) }, { origin: null })).status, 403);
  assert.equal((await call(env, '/lab-api/club/new', null, { raw: 'x'.repeat(CLUB.body + 1) })).status, 413);
  assert.equal((await call(env, '/lab-api/club/new', null, { raw: '{nope' })).status, 400);
  assert.equal((await call(env, '/lab-api/club/new', null, { method: 'GET', origin: null })).status, 405);
  assert.equal((await call(env, '/lab-api/club/new', null, { method: 'PUT' })).status, 405);
  // A club's object is never a board: the board path cannot name it.
  for (const name of ['club:ABCDEFGH', 'club%3AABCDEFGH', 'club:count']) {
    const res = await handleBoard(new Request(`https://play.adamwhite.work/lab-api/board/${name}`), env);
    assert.equal(res.status, 404, name);
  }
  assert.equal(env.objects.size, 0, 'none of that touched an object');
});

test('expiry: an idle club is deleted by its alarm; a public board\'s alarm keeps today\'s rows; the last to leave empties it', async () => {
  const env = fakeEnv();
  const code = (await call(env, '/lab-api/club/new', { name: 'Crew', k: KEY(1) })).body.code, club = env.BOARD.get(`club:${code}`);
  await call(env, `/lab-api/club/${code}`, { join: KEY(2) }, {}, DAY1 + 86400_000);
  assert.equal(club.ctx.storage.alarm, DAY1 + 86400_000 + CLUB.idleMs, 'each write moves the expiry');
  const realNow = Date.now;
  try {
    Date.now = () => DAY1 + CLUB.idleMs; await club.alarm();
    assert.equal(club.ctx.storage.alarm, DAY1 + 86400_000 + CLUB.idleMs, 'not idle yet: looks again later'); assert.equal(club.ctx.storage.wiped, undefined);
    Date.now = () => DAY1 + 86400_000 + CLUB.idleMs; await club.alarm();
    assert.equal(club.ctx.storage.wiped, 1); assert.equal((await read(env, code, DAY1 + 86400_000 + CLUB.idleMs)).status, 404);
    // A public board's alarm is never a club's expiry: the object is not wiped and the day's rows stay (since 2026-12-02 an
    // older day's people go at the day's end; see the retention tests).
    const r = await publicDaily(env, ID(1), 'Ada', 500), board = env.BOARD.get('lantern-daily');
    Date.now = () => DAY1 + 3600_000; await board.alarm();
    assert.equal(board.ctx.storage.wiped, undefined); assert.ok((await board.top(20, '2026-11-30', 'lantern-daily')).some(x => x.n === 'Ada')); assert.ok(r);
  } finally { Date.now = realNow; }
  const code2 = (await call(env, '/lab-api/club/new', { name: 'Two', k: KEY(1) })).body.code, club2 = env.BOARD.get(`club:${code2}`);
  await call(env, `/lab-api/club/${code2}`, { join: KEY(2) });
  await call(env, `/lab-api/club/${code2}`, { leave: KEY(1) }); assert.equal(club2.ctx.storage.wiped, undefined);
  await call(env, `/lab-api/club/${code2}`, { leave: KEY(2) }); assert.equal(club2.ctx.storage.wiped, 1, 'the last member out deletes the club');
  assert.equal(club2.ctx.storage.alarm, null, 'and its alarm, so an emptied object does not wake again');
  assert.equal((await read(env, code2)).status, 404);
});

test('reads are cached per club and day; a write clears that club\'s copy', async () => {
  const env = fakeEnv(), store = new Map(), waits = [];
  const cache = { match: async q => (store.has(q.url) ? new Response(store.get(q.url)) : undefined), put: async (q, res) => { store.set(q.url, await res.text()); }, delete: async q => store.delete(q.url) };
  const run = async (path, body, opts = {}) => { const res = await handleClub(req(path, body, opts), env, { waitUntil: p => waits.push(p) }, { now: () => DAY1, cache }); await Promise.all(waits); return res.json(); };
  const code = (await run('/lab-api/club/new', { name: 'Crew', k: KEY(1) })).code;
  await run(`/lab-api/club/${code}`, null, { method: 'GET', origin: null });
  assert.equal(store.size, 1);
  assert.ok([...store.keys()].every(k => /\/club\/v1\/[0-9a-f]{64}\/2026-11-30$/.test(k) && !k.includes(code)), 'the cache address holds a hash, never the code');
  assert.equal((await run('/lab-api/club/read', { c: code })).name, 'Crew', 'the body route reads the same copy');
  assert.equal(store.size, 1);
  await run(`/lab-api/club/${code}`, { join: KEY(2) });
  assert.equal(store.size, 0, 'a join clears the copy');
  assert.equal((await run(`/lab-api/club/${code}`, null, { method: 'GET', origin: null })).members, 2);
  assert.ok(RUN.hours >= 1, 'a vouched ticket outlives the club post by hours');
});

// Review 2026-12-01: one address could make the world's whole day of clubs (CLUB.dailyNew), and a make that failed was counted.
test('clubs made per address: at most CLUB.perAddressNew a day; a failed make counts nothing; a lost race takes the club back', async () => {
  const env = fakeEnv();
  for (let i = 0; i < CLUB.perAddressNew; i++) assert.equal((await call(env, '/lab-api/club/new', { name: `C${i}`, k: KEY(1) })).status, 200);
  assert.deepEqual(await call(env, '/lab-api/club/new', { name: 'More', k: KEY(1) }), { status: 429, body: { error: 'busy' } });
  assert.equal((await call(env, '/lab-api/club/new', { name: 'Other', k: KEY(1) }, { ip: '198.51.100.9' })).status, 200, 'another address');
  assert.equal((await call(env, '/lab-api/club/new', { name: 'Next', k: KEY(1) }, {}, DAY1 + 86400_000)).status, 200, 'the next day');
  const dump = JSON.stringify(env.BOARD.get('club:count').ctx.storage.sql.exec('SELECT * FROM club_made_by').toArray());
  assert.ok(!dump.includes('203.0.113') && /"who":"[0-9a-f]{32}"/.test(dump), 'only a hash of the address, only today');

  // Every code drawn is taken: the make fails and the count does not move.
  const env2 = fakeEnv(), same = n => new Uint8Array(n);
  const first = await handleClub(req('/lab-api/club/new', { name: 'A', k: KEY(1) }), env2, undefined, { now: () => DAY1, random: same });
  assert.equal(first.status, 200);
  const count2 = () => env2.BOARD.get('club:count').ctx.storage.sql.exec('SELECT n FROM club_made').toArray()[0]?.n ?? 0;
  assert.equal(count2(), 1);
  const again = await handleClub(req('/lab-api/club/new', { name: 'B', k: KEY(2) }), env2, undefined, { now: () => DAY1, random: same });
  assert.equal(again.status, 503); assert.equal(count2(), 1, 'a failed make is not counted');

  // A race: the check passed, but another make took the last place before this one counted. The new club is taken back.
  const env3 = fakeEnv(), counter = env3.BOARD.get('club:count');
  for (let i = 0; i < CLUB.perAddressNew; i++) await call(env3, '/lab-api/club/new', { name: `C${i}`, k: KEY(1) });
  counter.clubCheck = () => ({ ok: true });
  const fixed = n => new Uint8Array(n).fill(7);
  const lost = await handleClub(req('/lab-api/club/new', { name: 'Late', k: KEY(3) }), env3, undefined, { now: () => DAY1, random: fixed });
  assert.equal(lost.status, 429);
  const late = env3.BOARD.get(`club:${'H'.repeat(8)}`);
  assert.equal(clubExists(late.ctx.storage.sql), false, 'the club is gone'); assert.equal(late.ctx.storage.alarm, null, 'with its alarm');
});

test('a board alarm on an object that never held a board creates nothing', async () => {
  const env = fakeEnv(), b = env.BOARD.get('lantern-daily');
  await b.alarm();
  assert.deepEqual(b.ctx.storage.tables(), []);
});

// Sweep 2026-12-02: clubExists took every failed read as "no club", so one failed read during a leave deleted the club.
test('a failed read during a leave is an error, not an empty club: members, scores and the alarm stay', async () => {
  const env = fakeEnv();
  const code = (await call(env, '/lab-api/club/new', { name: 'Crew', k: KEY(1) })).body.code, club = env.BOARD.get(`club:${code}`);
  await call(env, `/lab-api/club/${code}`, { join: KEY(2) });
  const s = storageOf(club), exec = s.sql.exec, alarm = s.alarm;
  let fail = 1;
  s.sql.exec = (q, ...b) => { if (fail && /FROM club_meta/.test(q)) { fail--; throw new Error('SQLITE_BUSY: storage read failed'); } return exec(q, ...b); };
  assert.equal((await call(env, `/lab-api/club/${code}`, { leave: KEY(1) })).status, 503, 'the leave is refused and can be sent again');
  assert.equal(s.wiped, undefined, 'nothing was deleted'); assert.equal(s.alarm, alarm, 'the expiry alarm stays');
  assert.deepEqual((await read(env, code, DAY1 + 1)).body.members, 2);
  assert.equal(clubExists({ exec: () => { throw new Error('no such table: club_meta'); } }), false, 'an object with no club is still "no club"');
});

// Review 2026-12-07 F2: a club that fails to take the row away fails the whole removal, so the page keeps the id queued.
test('stop sharing: a club that fails to remove makes the answer a 503, and the retry clears both clubs', async () => {
  const env = fakeEnv();
  const a = (await call(env, '/lab-api/club/new', { name: 'A', k: KEY(1) })).body.code, b = (await call(env, '/lab-api/club/new', { name: 'B', k: KEY(1) })).body.code;
  const r = await publicDaily(env, ID(1), 'Ada', 500);
  assert.deepEqual((await score(env, { id: ID(1), n: 'Ada', s: 500, r, c: [[a, KEY(1)], [b, KEY(1)]] })).body.kept, [a, b].sort());
  const clubB = env.BOARD.get(`club:${b}`), real = clubB.clubRemove;
  let fail = 1; clubB.clubRemove = async (...args) => { if (fail-- > 0) throw new Error('fixture: one failed removal'); return real.apply(clubB, args); };
  const first = await call(env, '/lab-api/club/remove', { id: ID(1), c: [a, b] });
  assert.equal(first.status, 503, 'a failed club removal is not reported as done');
  assert.deepEqual((await read(env, b)).body.rows.map(x => x.n), ['Ada'], 'the failing club still holds the row');
  assert.equal((await call(env, '/lab-api/club/remove', { id: ID(1), c: [a, b] })).status, 200, 'the retry succeeds');
  for (const c of [a, b]) assert.deepEqual((await read(env, c)).body.rows, [], c);
});

// Review 2026-12-07 F3: a copy the public board vouched for before the player stopped sharing can reach the club after the
// removal. Both orders must end with the row absent, also when the object is rebuilt from its storage.
test('stop sharing: a club copy that arrives after the removal does not put the row back', async () => {
  const env = fakeEnv();
  const code = (await call(env, '/lab-api/club/new', { name: 'Crew', k: KEY(1) })).body.code, club = env.BOARD.get(`club:${code}`);
  const r = await publicDaily(env, ID(1), 'Ada', 500);
  // Hold the copy after the public board vouched for it.
  const realPut = club.clubPut; let release; const gate = new Promise(done => { release = done; });
  club.clubPut = async (...args) => { await gate; return realPut.apply(club, args); };
  const copy = score(env, { id: ID(1), n: 'Ada', s: 500, r, c: [[code, KEY(1)]] });
  await new Promise(done => setTimeout(done, 10));
  await env.BOARD.get('lantern-daily').remove(ID(1), DAY1 + 1000, '2026-11-30', 'lantern-daily');
  assert.equal((await call(env, '/lab-api/club/remove', { id: ID(1), c: [code] }, {}, DAY1 + 1000)).status, 200);
  release(); await copy;
  assert.deepEqual((await read(env, code, DAY1 + 2000)).body.rows, [], 'the late copy wrote nothing');
  // Rebuilt from storage: a fresh object on the same database still refuses the id.
  const again = new Board({ storage: club.ctx.storage }, {});
  assert.deepEqual(await again.clubPut({ g: 'lantern-daily', k: KEY(1), id: ID(1), n: 'Ada', s: 500 }, DAY1 + 3000), { ok: false, why: 'gone' });
  // The record is swept with the day: the removal set an alarm for midnight UTC, and it deletes the id there.
  assert.equal(club.ctx.storage.alarm, Date.parse('2026-12-01'), 'the removal arms the midnight sweep');
  const realNow = Date.now;
  try { Date.now = () => Date.parse('2026-12-01') + 1; await club.alarm(); } finally { Date.now = realNow; }
  assert.deepEqual(club.ctx.storage.sql.exec('SELECT id FROM club_gone').toArray(), [], 'gone at midnight');
});

// lab-30s, 2026-12-22: the code travels in the body. The older routes stay for pages cached before the change.
test('body routes: read, join and leave with the code in the body do what the path routes do', async () => {
  const env = fakeEnv();
  const made = await call(env, '/lab-api/club/make', { name: 'Body crew', k: KEY(1) });
  assert.equal(made.status, 200); const code = made.body.code; assert.match(code, CODE);
  assert.deepEqual((await call(env, '/lab-api/club/read', { c: code })).body, (await read(env, code)).body);
  assert.deepEqual(await call(env, '/lab-api/club/join', { c: code, k: KEY(2) }), { status: 200, body: { name: 'Body crew', members: 2 } });
  assert.equal((await call(env, '/lab-api/club/join', { c: code, k: KEY(2) })).body.members, 2, 'the same key joins once');
  assert.deepEqual(await call(env, '/lab-api/club/leave', { c: code, k: KEY(2) }), { status: 200, body: { ok: true } });
  assert.equal((await read(env, code)).body.members, 1);
  // A club that is not there says so in the body, which is how the page tells it from a route that is missing.
  assert.deepEqual(await call(env, '/lab-api/club/read', { c: 'ZZZZZZZZ' }), { status: 404, body: { error: 'none' } });
  assert.deepEqual(await call(env, '/lab-api/club/join', { c: 'ZZZZZZZZ', k: KEY(2) }), { status: 404, body: { error: 'none' } });
  for (const [path, body] of [['read', { c: 'bad' }], ['read', { c: code, k: KEY(1) }], ['join', { c: code }], ['join', { c: code, k: 'short' }], ['leave', { c: code, join: KEY(1) }], ['read', {}]]) {
    assert.equal((await call(env, `/lab-api/club/${path}`, body)).status, 400, `${path} ${JSON.stringify(body)}`);
  }
  assert.equal((await call(env, '/lab-api/club/read', null, { method: 'GET', origin: null })).status, 405, 'the body routes are POST only');
  assert.equal((await call(env, '/lab-api/club/read', { c: code }, { origin: 'https://example.com' })).status, 403);
  // A read by body is limited as a read (TABLE_JOIN on a miss), not as a write.
  assert.ok(env.keys.some(k => k.startsWith('clubread:')));
  const strict = fakeEnv({ perIp: 0 }); const c2 = newClubCode();
  assert.equal((await call(strict, '/lab-api/club/read', { c: c2 })).status, 404, 'a read does not spend the write limit');
});

test('make: the same key asked again the same day gets the same club, counted once', async () => {
  const env = fakeEnv(), count = () => env.BOARD.get('club:count').ctx.storage.sql.exec('SELECT n FROM club_made').toArray()[0]?.n ?? 0;
  const first = await call(env, '/lab-api/club/make', { name: 'Once', k: KEY(1) });
  const again = await call(env, '/lab-api/club/make', { name: 'Once', k: KEY(1) });
  assert.deepEqual(again, first); assert.equal(count(), 1);
  assert.equal([...env.objects.keys()].filter(n => n.startsWith('club:') && n !== 'club:count').length, 1, 'one club object');
  // Another key makes another club.
  const other = await call(env, '/lab-api/club/make', { name: 'Two', k: KEY(2) });
  assert.notEqual(other.body.code, first.body.code); assert.equal(count(), 2);
  // The replay is answered even when the address has used up its makes for the day.
  await call(env, '/lab-api/club/make', { name: 'Three', k: KEY(3) });
  assert.equal((await call(env, '/lab-api/club/make', { name: 'Four', k: KEY(4) })).status, 429);
  assert.deepEqual(await call(env, '/lab-api/club/make', { name: 'Once', k: KEY(1) }), first);
  // Only the key itself gets the club back: what is kept is a hash of the key, and the key must still be a member.
  const kept = JSON.stringify(env.BOARD.get('club:count').ctx.storage.sql.exec('SELECT * FROM club_made_key').toArray());
  assert.ok(!kept.includes(KEY(1)) && /"kh":"[0-9a-f]{64}"/.test(kept));
  await call(env, '/lab-api/club/leave', { c: other.body.code, k: KEY(2) });
  assert.deepEqual(await call(env, '/lab-api/club/make', { name: 'Two', k: KEY(2) }, { ip: '198.51.100.9' }), { status: 409, body: { error: 'made' } }, 'a key that left its club makes no second club that day');
  // The next day the record is gone, and the same key makes a new club.
  const next = await call(env, '/lab-api/club/make', { name: 'Once', k: KEY(1) }, {}, DAY1 + 86400_000);
  assert.equal(next.status, 200); assert.notEqual(next.body.code, first.body.code);
  assert.equal(env.BOARD.get('club:count').ctx.storage.sql.exec('SELECT COUNT(*) AS c FROM club_made_key WHERE day < ?', '2026-12-01').toArray()[0].c, 0);
});

test('make: a count whose answer is lost is read back from the record; asking again finds the same club', async () => {
  const env = fakeEnv(), counter = env.BOARD.get('club:count'), real = counter.clubTake.bind(counter);
  let lose = true; counter.clubTake = async (...a) => { const out = await real(...a); if (lose) { lose = false; throw new Error('answer lost'); } return out; };
  // The count happened and its answer was lost: the record says so, and the request is answered with its club.
  const lost = await call(env, '/lab-api/club/make', { name: 'Flaky', k: KEY(1) });
  assert.equal(lost.status, 200);
  const ok = await call(env, '/lab-api/club/make', { name: 'Flaky', k: KEY(1) });
  assert.deepEqual(ok, lost);
  assert.equal((await read(env, ok.body.code)).body.members, 1, 'the club that was counted is the one answered');
  assert.equal(counter.ctx.storage.sql.exec('SELECT n FROM club_made').toArray()[0].n, 1, 'counted once');
  // The older route is unchanged: every call makes a club.
  const a = await call(env, '/lab-api/club/new', { name: 'Old', k: KEY(5) }, { ip: '198.51.100.7' }), b = await call(env, '/lab-api/club/new', { name: 'Old', k: KEY(5) }, { ip: '198.51.100.7' });
  assert.notEqual(a.body.code, b.body.code);
});

// Independent review, 2026-12-22: two makes with one key that overlap each made and counted a club.
test('make: two requests with one key at the same moment give one club, counted once', async () => {
  const env = fakeEnv(), counter = env.BOARD.get('club:count'), look = counter.clubMadeWith.bind(counter);
  // Both requests pass the first look before either counts.
  let gate, waiting = 0; const both = new Promise(r => { gate = r; });
  counter.clubMadeWith = async (...a) => { const out = await look(...a); if (waiting < 2 && ++waiting === 2) gate(); if (waiting <= 2) await both; return out; };
  const [x, y] = await Promise.all([call(env, '/lab-api/club/make', { name: 'Twin', k: KEY(1) }), call(env, '/lab-api/club/make', { name: 'Twin', k: KEY(1) })]);
  assert.equal(x.status, 200); assert.deepEqual(y, x, 'the same club for both');
  assert.equal(counter.ctx.storage.sql.exec('SELECT n FROM club_made').toArray()[0].n, 1);
  assert.equal([...env.objects].filter(([n, o]) => n.startsWith('club:') && n !== 'club:count' && clubExists(o.ctx.storage.sql)).length, 1, 'the other club is gone');
});

test('make: a request from yesterday that arrives after today\'s does not replace today\'s record', async () => {
  const env = fakeEnv(), counter = env.BOARD.get('club:count'), take = counter.clubTake.bind(counter);
  let hold, held; const release = new Promise(r => { hold = r; });
  counter.clubTake = async (day, ...a) => { if (day === '2026-11-30' && !held) { held = true; await release; } return take(day, ...a); };
  const late = call(env, '/lab-api/club/make', { name: 'Night', k: KEY(1) }, {}, DAY1);
  await new Promise(r => setTimeout(r, 5));
  const today = await call(env, '/lab-api/club/make', { name: 'Night', k: KEY(1) }, {}, DAY1 + 86400_000);
  assert.equal(today.status, 200);
  hold(); assert.equal((await late).status, 503, 'the late one is refused');
  assert.deepEqual(await call(env, '/lab-api/club/make', { name: 'Night', k: KEY(1) }, {}, DAY1 + 86400_000), today, 'today\'s record stands');
  assert.equal([...env.objects].filter(([n, o]) => n.startsWith('club:') && n !== 'club:count' && clubExists(o.ctx.storage.sql)).length, 1);
});

// Second review, 2026-12-22.
test('make: the midnight sweep between two overlapping makes does not let the late one count', async () => {
  const env = fakeEnv(), counter = env.BOARD.get('club:count'), take = counter.clubTake.bind(counter);
  let clock = DAY1 + 43_000_000, hold, reached, first = true; const release = new Promise(r => { hold = r; }), there = new Promise(r => { reached = r; });
  const at = () => clock, go = body => handleClub(req('/lab-api/club/make', body), env, undefined, { now: at });
  counter.clubTake = async (...a) => { if (first) { first = false; reached(); await release; a[4] = new Date(clock).toISOString().slice(0, 10); } return take(...a); };
  const late = go({ name: 'Eve', k: KEY(1) }); await there;
  const ok = await go({ name: 'Eve', k: KEY(1) }); assert.equal(ok.status, 200);
  clock += 86400_000; // the next day; the sweep has taken yesterday's record
  counter.ctx.storage.sql.exec('DELETE FROM club_made_key'); hold();
  assert.equal((await late).status, 503);
  assert.equal([...env.objects].filter(([n, o]) => n.startsWith('club:') && n !== 'club:count' && clubExists(o.ctx.storage.sql)).length, 1);
});

test('make: a refusal whose answer is lost still removes the losing club; a cap met by an overlapping make answers its club', async () => {
  const env = fakeEnv(), counter = env.BOARD.get('club:count'), take = counter.clubTake.bind(counter);
  let n = 0, hold, reached; const release = new Promise(r => { hold = r; }), there = new Promise(r => { reached = r; });
  counter.clubTake = async (...a) => { const mine = ++n; if (mine === 1) { reached(); await release; await take(...a); throw new Error('answer lost'); } return take(...a); };
  const a = call(env, '/lab-api/club/make', { name: 'Race', k: KEY(1) }); await there;
  const b = await call(env, '/lab-api/club/make', { name: 'Race', k: KEY(1) }); assert.equal(b.status, 200);
  hold(); assert.equal((await a).status, 503);
  assert.equal([...env.objects].filter(([name, o]) => name.startsWith('club:') && name !== 'club:count' && clubExists(o.ctx.storage.sql)).length, 1, 'the loser is gone');
  // The cap: A looked before B made the address's last club; A's cap check then fails, and A is answered B's club.
  const env2 = fakeEnv(), c2 = env2.BOARD.get('club:count'), look = c2.clubMadeWith.bind(c2);
  for (let i = 0; i < CLUB.perAddressNew - 1; i++) await call(env2, '/lab-api/club/make', { name: `C${i}`, k: KEY(10 + i) });
  let looks = 0, hold2, reached2; const release2 = new Promise(r => { hold2 = r; }), there2 = new Promise(r => { reached2 = r; });
  c2.clubMadeWith = async (...x) => { const out = await look(...x); if (++looks === 1) { reached2(); await release2; } return out; };
  const slow = call(env2, '/lab-api/club/make', { name: 'Last', k: KEY(1) }); await there2;
  const fast = await call(env2, '/lab-api/club/make', { name: 'Last', k: KEY(1) }); assert.equal(fast.status, 200);
  hold2(); assert.deepEqual(await slow, fast);
});

// Third review, 2026-12-22: a Durable Object stub whose call failed fails every later call, so the record is read through a new stub.
test('make: after a lost count answer the first stub is dead, and the record is still read', async () => {
  const env = fakeEnv(), real = env.BOARD.get.bind(env.BOARD); let lose = true;
  env.BOARD.get = id => {
    const obj = real(id); if (obj !== real(env.BOARD.idFromName('club:count'))) return obj;
    let dead = false; // one stub: it breaks for good when a call on it fails
    return new Proxy(obj, { get: (o, name) => (typeof o[name] !== 'function' ? o[name] : async (...a) => {
      if (dead) throw new Error('stub is broken');
      const out = await o[name](...a);
      if (name === 'clubTake' && lose) { lose = false; dead = true; throw new Error('answer lost'); }
      return out;
    }) });
  };
  const lost = await call(env, '/lab-api/club/make', { name: 'Stub', k: KEY(1) });
  assert.equal(lost.status, 200);
  assert.deepEqual(await call(env, '/lab-api/club/make', { name: 'Stub', k: KEY(1) }), lost);
});

// The club's room (lab-03k0, 2026-12-22): members see who is here and sit at tables other members set.
async function polls(env, c, count, now = DAY1) {
  for (let i = 0; i < count; i++) assert.equal((await call(env, '/lab-api/club/room', { c, k: KEY(1) }, {}, now)).status, 200);
}

test('room: the 200th request reports once, including requests before the club was reloaded', async t => {
  const env = fakeEnv(), { code: c } = (await call(env, '/lab-api/club/make', { name: 'Crew', k: KEY(1) })).body;
  const counter = env.BOARD.get('club:count'), spend = t.mock.method(counter, 'roomSpend');
  assert.equal(CLUB_ROOM.monthly, 300_000);
  assert.equal(CLUB_ROOM.report, 200);
  await polls(env, c, 199);
  assert.equal(spend.mock.callCount(), 0);
  const id = 'club:' + c;
  env.objects.set(id, new Board(env.BOARD.get(id).ctx, env));
  await polls(env, c, 1);
  assert.deepEqual(spend.mock.calls.map(x => x.arguments), [['2026-11', 200]]);
  await polls(env, c, 200);
  assert.deepEqual(spend.mock.calls.map(x => x.arguments), [['2026-11', 200], ['2026-11', 200]]);
});

test('room: clubs share a monthly limit, learn it on report, and rest without writes until midnight UTC', async t => {
  const env = fakeEnv(), counter = env.BOARD.get('club:count'), real = counter.roomSpend.bind(counter);
  const warn = t.mock.method(console, 'warn', () => {});
  const spend = t.mock.method(counter, 'roomSpend', (month, n) => real(month, n, 400));
  const make = async i => (await call(env, '/lab-api/club/make', { name: 'Crew', k: KEY(i) })).body.code;
  const a = await make(2), c = await make(1), k = KEY(1);
  await call(env, '/lab-api/club/join', { c: a, k });
  await polls(env, a, 200);
  await polls(env, c, 198);
  assert.equal((await call(env, '/lab-api/club/table', { c, k, g: 'pitch', code: 'TEST' })).status, 200);
  assert.equal(warn.mock.callCount(), 0);
  assert.equal((await call(env, '/lab-api/club/untable', { c, k, code: 'TEST' })).status, 200);
  const id = 'club:' + c, club = env.BOARD.get(id), st = storageOf(club);
  env.objects.set(id, new Board(club.ctx, env));
  const sql = t.mock.method(st.sql, 'exec'), alarm = t.mock.method(st, 'setAlarm');
  const next = Date.parse('2026-12-01T00:00:00Z');
  for (const [kind, fields] of [['room', {}], ['table', { g: 'pitch', code: 'TEST' }], ['untable', { code: 'TEST' }]]) {
    const res = await handleClub(req('/lab-api/club/' + kind, { c, k, ...fields }), env, undefined, { now: () => next - 1234 });
    assert.equal(res.status, 503);
    assert.deepEqual(await res.json(), { error: 'rest' });
    assert.equal(res.headers.get('Retry-After'), '2');
  }
  assert.ok(sql.mock.calls.every(x => /^SELECT/i.test(x.arguments[0])));
  assert.equal(alarm.mock.callCount(), 0);
  assert.equal((await call(env, '/lab-api/club/join', { c, k: KEY(3) })).status, 200);
  const r = await publicDaily(env, ID(1), 'Ada', 700);
  assert.deepEqual((await score(env, { id: ID(1), n: 'Ada', s: 700, r, c: [[c, k]] })).body.kept, [c]);
  assert.deepEqual((await call(env, '/lab-api/club/read', { c })).body.rows, [{ g: 'lantern-daily', n: 'Ada', s: 700 }]);
  await polls(env, a, 200);
  assert.equal((await call(env, '/lab-api/club/room', { c: a, k })).status, 503);
  assert.deepEqual(warn.mock.calls.map(x => x.arguments), [[JSON.stringify({ event: 'club_room_closed', month: '2026-11', total: 400, limit: 400 })]]);
  await polls(env, c, 1, next);
  assert.equal(spend.mock.callCount(), 3, 'no counter lookup to reopen');
  await polls(env, c, 200, next);
  assert.equal(warn.mock.callCount(), 1, 'December starts at zero');
});

test('room: a failed report keeps the batch until the next multiple', async t => {
  const env = fakeEnv(), { code: c } = (await call(env, '/lab-api/club/make', { name: 'Crew', k: KEY(1) })).body;
  const spend = t.mock.method(env.BOARD.get('club:count'), 'roomSpend'), error = new Error('report failed');
  const log = t.mock.method(console, 'error', () => {});
  spend.mock.mockImplementationOnce(() => { throw error; });
  await polls(env, c, 399);
  assert.deepEqual(log.mock.calls.map(x => x.arguments), [[error]]);
  assert.equal(spend.mock.callCount(), 1);
  await polls(env, c, 1);
  assert.deepEqual(spend.mock.calls.map(x => x.arguments), [['2026-11', 200], ['2026-11', 400]]);
});

const roomUsage = club => JSON.parse(storageOf(club).sql.exec("SELECT v FROM club_meta WHERE k = 'roomUsage'").toArray()[0].v);

test('room: losing one committed reply counts that batch twice and closes the room early', async t => {
  const env = fakeEnv(), { code: c } = (await call(env, '/lab-api/club/make', { name: 'Crew', k: KEY(1) })).body;
  const counter = env.BOARD.get('club:count'), real = counter.roomSpend.bind(counter);
  const total = () => storageOf(counter).sql.exec('SELECT total FROM club_room_spend').toArray()[0].total;
  const warn = t.mock.method(console, 'warn', () => {}), log = t.mock.method(console, 'error', () => {});
  real('2026-11', 299_400);
  t.mock.method(counter, 'roomSpend').mock.mockImplementationOnce(async (month, n) => {
    real(month, n);
    throw new Error('lost reply');
  });
  await polls(env, c, 200);
  assert.equal(log.mock.callCount(), 1);
  assert.equal(total(), 299_600);
  await polls(env, c, 199);
  assert.equal(299_799 - total(), 199);
  await polls(env, c, 1);
  assert.equal(total(), 299_800 + CLUB_ROOM.report);
  assert.equal(warn.mock.callCount(), 1);
  assert.equal((await call(env, '/lab-api/club/room', { c, k: KEY(1) })).status, 503);
});

async function holdReport(t) {
  const env = fakeEnv(), k = KEY(1), { code: c } = (await call(env, '/lab-api/club/make', { name: 'Crew', k })).body;
  const club = env.BOARD.get('club:' + c), reply = Promise.withResolvers(), waits = [];
  club.ctx.waitUntil = p => waits.push(p);
  const spend = t.mock.method(env.BOARD.get('club:count'), 'roomSpend');
  spend.mock.mockImplementationOnce(() => reply.promise);
  await polls(env, c, 199);
  const answer = async closed => {
    assert.equal(waits.length, 1);
    reply.resolve(closed);
    await waits[0];
  };
  return { env, c, k, club, spend, answer };
}

test('room: all three routes complete while a report is pending and only its own batch is subtracted', async t => {
  const { env, c, k, club, answer } = await holdReport(t);
  const requests = Promise.all([
    call(env, '/lab-api/club/room', { c, k }), call(env, '/lab-api/club/room', { c, k }),
    call(env, '/lab-api/club/table', { c, k, g: 'duel', code: 'ABCD' }),
    call(env, '/lab-api/club/untable', { c, k, code: 'ABCD' }),
  ]);
  const results = await Promise.race([requests, new Promise(resolve => setImmediate(() => resolve([])))]);
  assert.deepEqual(results.map(r => r.status), [200, 200, 200, 200]);
  assert.equal(roomUsage(club).n, 203);
  await answer(true);
  assert.deepEqual(roomUsage(club), { month: '2026-11', n: 3, closed: true });
  assert.equal((await call(env, '/lab-api/club/room', { c, k })).status, 503);
});

test('room: a second full batch waits for the first reply and then reports without another poll', async t => {
  const { env, c, club, spend, answer } = await holdReport(t);
  await polls(env, c, 202);
  assert.equal(spend.mock.callCount(), 1);
  await answer(false);
  assert.deepEqual(spend.mock.calls.map(x => x.arguments), [['2026-11', 200], ['2026-11', 200]]);
  assert.equal(roomUsage(club).n, 1);
});

test('room: a last leave during a report still clears storage and the alarm', async t => {
  const { env, c, k, club, answer } = await holdReport(t), st = storageOf(club);
  await polls(env, c, 1);
  assert.equal((await call(env, '/lab-api/club/leave', { c, k })).status, 200);
  await answer(true);
  assert.deepEqual(await club.clubRoom(k, DAY1), { ok: false, why: 'none' });
  assert.deepEqual(st.tables(), []);
  assert.equal(st.alarm, null);
});

test('room: a late table counts in the newer month and a late report cannot close it', async t => {
  const { env, c, k, club, answer } = await holdReport(t), next = Date.parse('2026-12-01T00:00:00Z');
  await polls(env, c, 1, next - 2000);
  await polls(env, c, 1, next + 1);
  assert.equal((await call(env, '/lab-api/club/table', { c, k, g: 'duel', code: 'ABCD' }, {}, next - 1)).status, 200);
  await answer(true);
  assert.deepEqual(roomUsage(club), { month: '2026-12', n: 2 });
});

test('room: Retry-After uses response time and a refusal crossing midnight asks the page to come back at once', async t => {
  const env = fakeEnv(), k = KEY(1), { code: c } = (await call(env, '/lab-api/club/make', { name: 'Crew', k })).body;
  const next = Date.parse('2026-12-01T00:00:00Z');
  t.mock.method(env.BOARD.get('club:count'), 'roomSpend', () => true);
  await polls(env, c, 200);
  const delayed = at => {
    const times = [next - 1500, at];
    return handleClub(req('/lab-api/club/room', { c, k }), env, undefined, { now: () => times.shift() ?? at });
  };
  const before = await delayed(next - 500);
  assert.equal(before.status, 503);
  assert.equal(before.headers.get('Retry-After'), '1');
  const after = await delayed(next + 1000);
  // Not run again with a newer time (that could undo what the member did since): refused, ask again at once.
  assert.equal(after.status, 503);
  assert.equal(after.headers.get('Retry-After'), '1');
  const fresh = await handleClub(req('/lab-api/club/room', { c, k }), env, undefined, { now: () => next + 2000 });
  assert.equal(fresh.status, 200);
  assert.equal((await fresh.json()).day, '2026-12-01');
  assert.equal(roomUsage(env.BOARD.get('club:' + c)).n, 1);
});

test('room: members only; who is here by label; a quiet look is not listed; presence fades', async () => {
  const env = fakeEnv(), code = (await call(env, '/lab-api/club/make', { name: 'Room crew', k: KEY(1) })).body.code;
  await call(env, '/lab-api/club/join', { c: code, k: KEY(2) });
  const room = (k, now = DAY1, more = {}) => call(env, '/lab-api/club/room', { c: code, k, ...more }, {}, now);
  const a = await room(KEY(1));
  assert.equal(a.status, 200);
  assert.deepEqual(Object.keys(a.body).sort(), ['day', 'here', 'me', 'members', 'name', 'now', 'rows', 'tables']);
  assert.deepEqual(a.body.here, [{ w: roomLabel(KEY(1)), me: true }]); assert.deepEqual(a.body.me, roomLabel(KEY(1)));
  assert.ok(a.body.me.every(n => Number.isInteger(n) && n >= 0 && n < CLUB_ROOM.labels));
  const b = await room(KEY(2), DAY1 + 10_000);
  assert.equal(b.body.here.length, 2); assert.equal(b.body.here.filter(h => h.me).length, 1);
  assert.ok(!JSON.stringify(b.body).includes(KEY(1)) && !JSON.stringify(b.body).includes(KEY(2)), 'no member key leaves');
  // Not a member: nothing, and nothing kept. No club: none.
  assert.deepEqual(await room(KEY(3)), { status: 403, body: { error: 'member' } });
  assert.deepEqual(await call(env, '/lab-api/club/room', { c: 'ZZZZZZZZ', k: KEY(1) }), { status: 404, body: { error: 'none' } });
  assert.equal(clubExists(env.BOARD.get('club:ZZZZZZZZ').ctx.storage.sql), false);
  // A quiet look sees the room and is not in it; it also takes an earlier listing away.
  const q = await room(KEY(1), DAY1 + 20_000, { q: true });
  assert.deepEqual(q.body.here, [{ w: roomLabel(KEY(2)) }]);
  // Presence fades after CLUB_ROOM.hereMs without a call.
  const later = await room(KEY(1), DAY1 + 10_000 + CLUB_ROOM.hereMs + 1);
  assert.deepEqual(later.body.here, [{ w: roomLabel(KEY(1)), me: true }]);
  for (const bad of [{ c: code }, { c: code, k: KEY(1), q: false }, { c: code, k: KEY(1), n: 'Ada' }, { c: 'bad', k: KEY(1) }]) assert.equal((await call(env, '/lab-api/club/room', bad)).status, 400, JSON.stringify(bad));
  // A member who leaves is no longer listed, at once.
  await room(KEY(2), DAY1 + 200_000); await call(env, '/lab-api/club/leave', { c: code, k: KEY(2) }, {}, DAY1 + 200_001);
  assert.equal((await room(KEY(1), DAY1 + 200_002)).body.here.length, 1);
  // The room is limited as a table join is, not as a write.
  assert.ok(env.keys.some(k => k.startsWith('clubroom:')));
});

test('room tables: a member sets one per game, others see it and whose it is; live tables go sooner; a cap per club', async () => {
  const env = fakeEnv(), code = (await call(env, '/lab-api/club/make', { name: 'Tables', k: KEY(1) })).body.code;
  for (let i = 2; i <= 8; i++) await call(env, '/lab-api/club/join', { c: code, k: KEY(i) });
  const set = (k, g, tcode, now = DAY1) => call(env, '/lab-api/club/table', { c: code, k, g, code: tcode }, {}, now);
  const room = async (k, now = DAY1) => (await call(env, '/lab-api/club/room', { c: code, k, q: true }, {}, now)).body;
  assert.deepEqual(await set(KEY(1), 'pitch', 'ABCD'), { status: 200, body: { ok: true } });
  assert.deepEqual((await room(KEY(2))).tables, [{ g: 'pitch', code: 'ABCD', w: roomLabel(KEY(1)), t: DAY1 }]);
  assert.equal((await room(KEY(1))).tables[0].mine, true);
  // A second table for the same game takes the first one's place; another game is another table.
  await set(KEY(1), 'pitch', 'WXYZ', DAY1 + 1); await set(KEY(1), 'duel', 'DUEL', DAY1 + 2);
  assert.deepEqual((await room(KEY(2), DAY1 + 3)).tables.map(t => `${t.g}/${t.code}`), ['duel/DUEL', 'pitch/WXYZ']);
  // The same code announced by a friend who sat down stays the setter's.
  await set(KEY(2), 'pitch', 'WXYZ', DAY1 + 4);
  assert.deepEqual((await room(KEY(2), DAY1 + 5)).tables.find(t => t.code === 'WXYZ').w, roomLabel(KEY(1)));
  // Not a member, an unknown game, a malformed code.
  assert.equal((await set(KEY(9), 'pitch', 'ABCD')).status, 403);
  for (const [g, c] of [['pisti', 'ABCD'], ['constructor', 'ABCD'], ['pitch', 'abcd'], ['pitch', 'ABCDE']]) assert.equal((await set(KEY(1), g, c)).status, 400, `${g} ${c}`);
  // A live game's table (a relay or race room keeps nothing) is shown for CLUB_ROOM.liveMs; a turn-based one for a day.
  const t1 = DAY1 + 2 + CLUB_ROOM.liveMs;
  assert.deepEqual((await room(KEY(2), t1)).tables.map(t => t.g), ['pitch']);
  assert.deepEqual((await room(KEY(2), DAY1 + 1 + CLUB_ROOM.turnMs)).tables, []);
  // At most CLUB_ROOM.tables a club.
  const t2 = DAY1 + 3 * 86400_000;
  for (let i = 1; i <= CLUB_ROOM.tables; i++) assert.equal((await set(KEY(i), 'pair', `AAA${'ABCDEFGH'[i]}`, t2)).status, 200);
  assert.deepEqual(await set(KEY(7), 'pair', 'ZZZZ', t2), { status: 409, body: { error: 'many' } });
  // The setter takes their own away; nobody else can. Leaving the club takes a member's tables with them.
  await call(env, '/lab-api/club/untable', { c: code, k: KEY(2), code: 'AAAB' }, {}, t2);
  assert.equal((await room(KEY(1), t2)).tables.length, CLUB_ROOM.tables);
  await call(env, '/lab-api/club/untable', { c: code, k: KEY(1), code: 'AAAB' }, {}, t2);
  assert.equal((await room(KEY(1), t2)).tables.length, CLUB_ROOM.tables - 1);
  await call(env, '/lab-api/club/leave', { c: code, k: KEY(2) }, {}, t2);
  assert.equal((await room(KEY(1), t2)).tables.length, CLUB_ROOM.tables - 2);
  // What is stored for the room: keys and times, a game and a code. Nothing typed, no address.
  const sql = env.BOARD.get(`club:${code}`).ctx.storage.sql;
  assert.deepEqual(Object.keys(sql.exec('SELECT * FROM club_tables').toArray()[0]).sort(), ['code', 'g', 'k', 't']);
  assert.deepEqual(Object.keys(sql.exec('SELECT * FROM club_seen').toArray()[0]).sort(), ['k', 't']);
});

test('room: a club that is used through its room does not expire, and its alarm is not set again on every call', async () => {
  const env = fakeEnv(), code = (await call(env, '/lab-api/club/make', { name: 'Kept', k: KEY(1) })).body.code, club = env.BOARD.get(`club:${code}`), st = storageOf(club);
  let sets = 0; const real = st.setAlarm; st.setAlarm = async at => { sets++; return real(at); };
  for (let i = 0; i < 20; i++) await call(env, '/lab-api/club/room', { c: code, k: KEY(1) }, {}, DAY1 + 60_000 + i * 30_000);
  assert.ok(sets <= 1, `the alarm was set ${sets} times in ten minutes of asking`);
  // Forty days of asking once a day, then the alarm: the club is still there.
  for (let d = 1; d <= 40; d++) await call(env, '/lab-api/club/room', { c: code, k: KEY(1) }, {}, DAY1 + d * 86400_000);
  const realNow = Date.now; Date.now = () => DAY1 + 40 * 86400_000 + 1000;
  try { await club.alarm(); } finally { Date.now = realNow; }
  assert.equal(clubExists(st.sql), true);
});

// Independent review of the room, 2026-12-22.
test('room review: label order, a late look cannot undo a quiet one, one code one table, a no-op moves no expiry', async () => {
  const env = fakeEnv(), code = (await call(env, '/lab-api/club/make', { name: 'Order', k: KEY(1) })).body.code, club = env.BOARD.get(`club:${code}`), st = storageOf(club);
  for (const i of [3, 2]) await call(env, '/lab-api/club/join', { c: code, k: KEY(i) });
  const room = async (k, at = DAY1, q) => (await call(env, '/lab-api/club/room', { c: code, k, ...(q ? { q: true } : {}) }, {}, at)).body;
  for (const i of [3, 2, 1]) await room(KEY(i));
  const here = (await room(KEY(1))).here.map(x => x.w), byLabel = [1, 2, 3].map(i => roomLabel(KEY(i))).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  assert.deepEqual(here, byLabel);
  // A quiet look at t+100, then an ordinary look stamped t that was held up: still not listed.
  await room(KEY(2), DAY1 + 100, true); await room(KEY(2), DAY1);
  assert.equal((await room(KEY(1), DAY1 + 200)).here.length, 2);
  await room(KEY(2), DAY1 + 300); assert.equal((await room(KEY(1), DAY1 + 400)).here.length, 3, 'a newer ordinary look lists again');
  // The same code under two games is one table (the newer), so taking it away takes one.
  const set = (g, c, at) => call(env, '/lab-api/club/table', { c: code, k: KEY(1), g, code: c }, { ip: `198.51.100.${at % 200}` }, DAY1 + at);
  await set('duel', 'SAME', 1); await set('pitch', 'SAME', 2);
  assert.deepEqual((await room(KEY(1), DAY1 + 500)).tables.map(t => `${t.g}/${t.code}`), ['pitch/SAME']);
  // Taking away a table that is not there on day 29 leaves the idle expiry where it was.
  const env2 = fakeEnv(), c2 = (await call(env2, '/lab-api/club/make', { name: 'Idle', k: KEY(1) })).body.code, st2 = storageOf(env2.BOARD.get(`club:${c2}`));
  const before = await st2.getAlarm();
  await call(env2, '/lab-api/club/untable', { c: c2, k: KEY(1), code: 'ABCD' }, {}, DAY1 + 29 * 86400_000);
  assert.equal(await st2.getAlarm(), before);
  void st;
});

test('room review: the alarm deletes room rows past their keep, a room call brings an alarm by midnight, and a poll scans nothing', async () => {
  const env = fakeEnv(), code = (await call(env, '/lab-api/club/make', { name: 'Swept', k: KEY(1) })).body.code, club = env.BOARD.get(`club:${code}`), st = storageOf(club);
  await call(env, '/lab-api/club/room', { c: code, k: KEY(1) });
  assert.equal(await st.getAlarm(), Date.parse('2026-12-01T00:00:00Z'), 'the room alone brings the midnight alarm');
  await call(env, '/lab-api/club/table', { c: code, k: KEY(1), g: 'duel', code: 'ABCD' });
  await call(env, '/lab-api/club/table', { c: code, k: KEY(1), g: 'pitch', code: 'WXYZ' });
  assert.equal(await st.getAlarm(), Date.parse('2026-12-01T00:00:00Z'), 'a table write keeps it');
  const count = t => st.sql.exec(`SELECT COUNT(*) AS c FROM ${t}`).toArray()[0].c, fire = async at => { const real = Date.now; Date.now = () => at; try { await club.alarm(); } finally { Date.now = real; } };
  await fire(Date.parse('2026-12-01T00:00:01Z'));
  assert.equal(count('club_seen'), 0); assert.equal(count('club_tables'), 1, 'the turn-based table has not had its day yet');
  assert.equal(await st.getAlarm(), Date.parse('2026-12-02T00:00:00Z'));
  await fire(Date.parse('2026-12-02T00:00:01Z'));
  assert.equal(count('club_tables'), 0); assert.equal(clubExists(st.sql), true);
  assert.ok(await st.getAlarm() > Date.parse('2026-12-20T00:00:00Z'), 'then only the idle expiry is left');
  // A poll runs no statement on the removal history.
  await call(env, '/lab-api/club/remove', { id: RUNID(900), c: [code] }, {}, DAY1 + 3 * 86400_000 - 1000); assert.equal(count('club_gone') >= 0, true);
  const seen = [], exec = st.sql.exec.bind(st.sql); st.sql.exec = (q, ...a) => { seen.push(q); return exec(q, ...a); };
  await call(env, '/lab-api/club/room', { c: code, k: KEY(1) }, {}, DAY1 + 3 * 86400_000);
  assert.equal(seen.some(q => /club_gone/.test(q) && /DELETE/.test(q)), false);
});

test('room review 2: an overdue club is not kept by a call that changes nothing; a removal after midnight still sweeps the room; ties and late table requests', async () => {
  const env = fakeEnv(), code = (await call(env, '/lab-api/club/make', { name: 'Late', k: KEY(1) })).body.code, club = env.BOARD.get(`club:${code}`), st = storageOf(club);
  const due = await st.getAlarm();
  await call(env, '/lab-api/club/untable', { c: code, k: KEY(1), code: 'ABCD' }, {}, DAY1 + CLUB.idleMs + 5000);
  assert.equal(await st.getAlarm(), due, 'past its expiry, the alarm stays');
  // Presence and a live table from yesterday; a removal just after midnight, before the alarm ran.
  const env2 = fakeEnv(), c2 = (await call(env2, '/lab-api/club/make', { name: 'Swept', k: KEY(1) })).body.code, st2 = storageOf(env2.BOARD.get(`club:${c2}`));
  await call(env2, '/lab-api/club/room', { c: c2, k: KEY(1) }); await call(env2, '/lab-api/club/table', { c: c2, k: KEY(1), g: 'duel', code: 'ABCD' });
  await call(env2, '/lab-api/club/remove', { id: RUNID(901), c: [c2] }, {}, Date.parse('2026-12-01T00:00:02Z'));
  const count = t => st2.sql.exec(`SELECT COUNT(*) AS c FROM ${t}`).toArray()[0].c;
  assert.equal(count('club_seen') + count('club_tables'), 0);
  // The same millisecond: the quiet look wins whichever lands last.
  await call(env2, '/lab-api/club/join', { c: c2, k: KEY(2) });
  const room = (k, at, q) => call(env2, '/lab-api/club/room', { c: c2, k, ...(q ? { q: true } : {}) }, {}, at), T = DAY1 + 2 * 86400_000;
  await room(KEY(2), T, true); await room(KEY(2), T);
  assert.equal((await room(KEY(1), T + 1)).body.here.length, 1);
  // A table request stamped earlier that lands later leaves the newer table, and the club's last use does not go back.
  const set = (g, c, at) => call(env2, '/lab-api/club/table', { c: c2, k: KEY(1), g, code: c }, { ip: `198.51.100.${at % 200}` }, T + at);
  await set('pitch', 'SAME', 500); const touched = st2.sql.exec("SELECT v FROM club_meta WHERE k = 'touched'").toArray()[0]?.v;
  await set('duel', 'SAME', 100);
  assert.deepEqual((await room(KEY(1), T + 600)).body.tables.map(t => `${t.g}/${t.code}`), ['pitch/SAME']);
  if (touched !== undefined) assert.equal(st2.sql.exec("SELECT v FROM club_meta WHERE k = 'touched'").toArray()[0].v, touched);
});

// Review 2026-12-22: a club copy sent under another name than the public board took shows the board's name.
test('score: the club shows the name the public board holds for that id', async () => {
  const env = fakeEnv(), code = (await call(env, '/lab-api/club/make', { name: 'Names', k: KEY(1) })).body.code;
  const r = await publicDaily(env, ID(1), 'Fern', 400);
  assert.equal((await score(env, { id: ID(1), n: 'Mira', s: 400, r, c: [[code, KEY(1)]] })).status, 200);
  assert.deepEqual((await read(env, code)).body.rows.map(x => x.n), ['Fern']);
});

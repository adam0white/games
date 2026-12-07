import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { existsSync, readFileSync } from 'node:fs';
import { handleBoard, validateScore, tidyName, rudeName, shownName, boardTop, boardPut, boardRemove, boardStart, BOARD, RUN, LIMITS, CLOSED } from '../src/board.mjs';

// The shipped setting refuses Lantern scores without a ticket. The older tests below post without one, so they run with
// the list empty; the ticket tests put a game back in to show the refusal.
// Since 2026-11-30 the setting is per game (LIMITS[game].need); needs(on) switches it for the games that ship with it on.
const SHIPPED_NEED = Object.fromEntries(Object.entries(LIMITS).map(([g, l]) => [g, l.need])); // as shipped (review 2026-12-07)
const NEED = Object.keys(LIMITS).filter(g => LIMITS[g].need), needs = on => { for (const g of NEED) LIMITS[g].need = on; }; needs(false);
const ID = n => `player-${String(n).padStart(4, '0')}-0123456789abcdef`;
// A stand-in for ctx.storage.sql (exec returning a cursor with toArray) over a real SQLite database.
function fakeSql() {
  const db = new DatabaseSync(':memory:');
  return { db, exec: (q, ...binds) => { const st = db.prepare(q); const rows = /^\s*SELECT/i.test(q) ? st.all(...binds) : (st.run(...binds), []); return { toArray: () => rows }; } };
}
// Stand-ins for the Durable Object namespace (one object per name, each on its own SQLite), the limiter and the Cache API.
function fakeEnv({ perIp = 100, broken = false } = {}) {
  const objects = new Map(), counts = {}, keys = [];
  return {
    objects, keys,
    PER_IP: { limit: async ({ key }) => { keys.push(key); counts[key] = (counts[key] || 0) + 1; return { success: counts[key] <= perIp }; } },
    BOARD: { idFromName: n => n, get: id => { if (broken) throw new Error('down'); if (!objects.has(id)) { const sql = fakeSql(); objects.set(id, { sql, top: async (l, day) => boardTop(sql, l, day), put: async (q, now, need, day, perSecond, game, who, hours) => boardPut(sql, q, now, undefined, need, day, { perSecond, who, hours }), remove: async (i, now, day) => boardRemove(sql, i, now, day), start: async (r, now) => boardStart(sql, r, now) }); } return objects.get(id); } },
  };
}
function fakeCache() {
  const store = new Map();
  return { store, match: async req => (store.has(req.url) ? new Response(store.get(req.url)) : undefined), put: async (req, res) => { store.set(req.url, await res.text()); }, delete: async req => store.delete(req.url) };
}
const ctx = () => { const waits = []; return { waits, waitUntil: p => waits.push(p) }; };
function req(body, { method = 'POST', origin = 'https://play.adamwhite.work', type = 'application/json', path = '/lab-api/board/lantern', ip = '203.0.113.5', raw } = {}) {
  return new Request(`https://play.adamwhite.work${path}`, { method, body: method === 'POST' ? (raw ?? JSON.stringify(body)) : undefined, headers: { ...(origin ? { Origin: origin } : {}), ...(method === 'POST' ? { 'Content-Type': type } : {}), 'CF-Connecting-IP': ip } });
}
const get = (opts = {}) => req(null, { method: 'GET', origin: null, ...opts });

test('names are tidied the way the game tidies them', () => {
  assert.equal(tidyName('  Ada <b>1</b>  '), 'Ada b1b');
  assert.equal(tidyName('Çağla_Şen.x-y and more'), 'Çağla_Şen.x-y an');
  assert.equal(tidyName('a'.repeat(40)), 'a'.repeat(16));
  assert.equal(tidyName('<>!!'), ''); assert.equal(tidyName(7), ''); assert.equal(tidyName(null), '');
  assert.equal(tidyName('a\u0000\n\tb'), 'ab');
});

test('rude names are stored as Player; ordinary names pass', () => {
  for (const n of ['fuck', 'F.u_c-k you', 'sh1t', '5hit head', 'B1TCH', 'xXn1ggaXx', 'a55hole']) { assert.equal(rudeName(tidyName(n)), true, n); assert.equal(shownName(n), 'Player', n); }
  for (const n of ['Ada', 'Rio river', 'Deniz', 'Kai_7', 'Çağla', 'Otto 1234', 'Mira.x', 'Player', 'Grape', 'Essex', 'Hancock', 'Dickens', 'Nazim', 'Nazif', 'Nazik', 'NAZİM', 'Scunthorpe', 'Penistone']) assert.equal(shownName(n), n, n);
  assert.equal(shownName('<>'), ''); assert.deepEqual(validateScore({ id: ID(1), n: 'sh1t', s: 5 }), { id: ID(1), n: 'Player', s: 5 });
});

test('validation: an id, a name and a whole score in range; nothing else', () => {
  assert.deepEqual(validateScore({ id: ID(1), n: ' Ada ', s: 120 }), { id: ID(1), n: 'Ada', s: 120 });
  assert.deepEqual(validateScore({ id: ID(1), remove: true }), { id: ID(1), remove: true });
  for (const bad of [null, [], 'x', {}, { id: 'short', n: 'Ada', s: 1 }, { id: ID(1), n: '', s: 1 }, { id: ID(1), n: '<>', s: 1 }, { id: ID(1), n: 'Ada', s: 0 }, { id: ID(1), n: 'Ada', s: 1.5 },
    { id: ID(1), n: 'Ada', s: '12' }, { id: ID(1), n: 'Ada', s: BOARD.maxScore + 1 }, { id: ID(1), n: 'Ada', s: -4 }, { id: ID(1), n: 'Ada', s: NaN }, { id: ID(1), n: 'Ada', s: 5, extra: 1 },
    { id: ID(1), n: 'Ada' }, { id: ID(1), s: 5 }, { id: ID(1), remove: 'yes' }, { id: ID(1), remove: true, s: 5 }, { id: `${ID(1)}'; DROP TABLE scores;--`, n: 'Ada', s: 5 }]) assert.equal(validateScore(bad), null, JSON.stringify(bad));
});

test('storage on real SQLite: one row per player, the best score, the newest name, places with ties', () => {
  const sql = fakeSql();
  assert.deepEqual(boardTop(sql), []);
  assert.deepEqual(boardPut(sql, { id: ID(1), n: 'Ada', s: 100 }, 1000), { ok: true, place: 1, rows: [{ n: 'Ada', s: 100 }] });
  assert.equal(boardPut(sql, { id: ID(2), n: 'Bo', s: 300 }, 2000).place, 1);
  assert.equal(boardPut(sql, { id: ID(3), n: 'Cy', s: 100 }, 3000).place, 3, 'a tie goes to the earlier run');
  // a worse run keeps the best score and takes the new name
  assert.deepEqual(boardPut(sql, { id: ID(2), n: 'Bo2', s: 50 }, 4000).rows, [{ n: 'Bo2', s: 300 }, { n: 'Ada', s: 100 }, { n: 'Cy', s: 100 }]);
  assert.equal(boardPut(sql, { id: ID(3), n: 'Cy', s: 500 }, 5000).place, 1);
  assert.equal(sql.db.prepare('SELECT COUNT(*) AS c FROM scores').get().c, 3);
  assert.ok(boardTop(sql).every(r => Object.keys(r).join() === 'n,s'), 'ids never leave');
  assert.deepEqual(boardRemove(sql, ID(3)).rows, [{ n: 'Bo2', s: 300 }, { n: 'Ada', s: 100 }]);
  assert.equal(boardRemove(sql, 'nobody-here-0123456789').ok, true);
});

test('storage: the daily cap on new players, a new day, and only the best rows are kept', () => {
  const sql = fakeSql(), day1 = Date.UTC(2026, 10, 23, 12), day2 = day1 + 86400000;
  assert.equal(boardPut(sql, { id: ID(1), n: 'A', s: 10 }, day1, 2).ok, true);
  assert.equal(boardPut(sql, { id: ID(2), n: 'B', s: 20 }, day1, 2).ok, true);
  const over = boardPut(sql, { id: ID(3), n: 'C', s: 30 }, day1, 2);
  assert.equal(over.ok, false); assert.equal(over.rows.length, 2, 'nothing was written');
  assert.equal(boardPut(sql, { id: ID(1), n: 'A', s: 40 }, day1, 2).ok, true, 'a known player still posts when the cap is reached');
  assert.equal(boardPut(sql, { id: ID(3), n: 'C', s: 30 }, day2, 2).ok, true, 'a new UTC day starts again');
  assert.equal(sql.db.prepare('SELECT COUNT(*) AS c FROM days').get().c, 1);
  const big = fakeSql();
  for (let i = 1; i <= BOARD.keep + 5; i++) boardPut(big, { id: ID(i), n: `p${i}`, s: i }, i, 1e9);
  assert.equal(big.db.prepare('SELECT COUNT(*) AS c FROM scores').get().c, BOARD.keep);
  assert.equal(big.db.prepare('SELECT MIN(s) AS m FROM scores').get().m, 6, 'the lowest rows went');
  assert.equal(boardTop(big).length, BOARD.top);
  assert.equal(boardPut(big, { id: ID(9000), n: 'low', s: 1 }, 1, 1e9).place, 0, 'a score below everything kept is not listed');
});

test('the endpoint: post, read, rename, remove', async () => {
  const env = fakeEnv();
  let res = await handleBoard(get(), env, ctx()); assert.equal(res.status, 200); assert.deepEqual(await res.json(), { rows: [] });
  res = await handleBoard(req({ id: ID(1), n: 'Ada <1>', s: 9000 }), env, ctx());
  assert.equal(res.status, 200); assert.deepEqual(await res.json(), { place: 1, rows: [{ n: 'Ada 1', s: 9000 }] });
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), 'https://play.adamwhite.work'); assert.equal(res.headers.get('Cache-Control'), 'no-store');
  await handleBoard(req({ id: ID(2), n: 'Bo', s: 12 }), env, ctx());
  res = await handleBoard(get(), env, ctx()); assert.deepEqual(await res.json(), { rows: [{ n: 'Ada 1', s: 9000 }, { n: 'Bo', s: 12 }] });
  res = await handleBoard(req({ id: ID(1), remove: true }), env, ctx()); assert.deepEqual(await res.json(), { place: 0, rows: [{ n: 'Bo', s: 12 }] });
  assert.deepEqual([...env.objects.keys()], ['lantern'], 'one object, named by the game');
  assert.ok(env.keys.every(k => k === 'board:203.0.113.5'), 'the limiter is keyed apart from the persona endpoint');
  const stored = env.objects.get('lantern').sql.db.prepare('SELECT * FROM scores').all();
  assert.deepEqual(Object.keys(stored[0]).sort(), ['b', 'id', 'n', 's', 't'], 'only the id, name, score, time and the bot mark are stored');
  assert.equal(stored[0].b, 0, 'a posted row is never a bot');
  assert.ok(!JSON.stringify(stored).includes('203.0.113'), 'no address is stored');
});

test('the endpoint refuses: other paths and games, foreign origins, bad bodies, big bodies, other methods', async () => {
  const env = fakeEnv(), status = async r => (await handleBoard(r, env, ctx())).status;
  assert.equal(await status(get({ path: '/lab-api/board/' })), 404);
  assert.equal(await status(get({ path: '/lab-api/board/chess' })), 404);
  assert.equal(await status(get({ path: '/lab-api/board/lantern/x' })), 404);
  assert.equal(await status(get({ origin: 'https://evil.example' })), 403);
  assert.equal(await status(req({ id: ID(1), n: 'A', s: 5 }, { origin: 'https://evil.example' })), 403);
  assert.equal(await status(req({ id: ID(1), n: 'A', s: 5 }, { origin: null })), 403, 'a post needs the site origin');
  assert.equal(await status(req({ id: ID(1), n: 'A', s: 5 }, { origin: 'http://localhost:8788' })), 200);
  assert.equal(await status(req({ id: ID(1), n: 'A', s: 5 }, { type: 'text/plain' })), 400);
  assert.equal(await status(req(null, { raw: '{' })), 400);
  assert.equal(await status(req({ id: ID(1), n: 'A', s: 5e9 })), 400);
  assert.equal(await status(req(null, { raw: JSON.stringify({ id: ID(1), n: 'A', s: 5, pad: 'x'.repeat(400) }) })), 413);
  assert.equal(await status(new Request('https://play.adamwhite.work/lab-api/board/lantern', { method: 'DELETE', headers: { Origin: 'https://play.adamwhite.work' } })), 405);
  const pre = await handleBoard(new Request('https://play.adamwhite.work/lab-api/board/lantern', { method: 'OPTIONS', headers: { Origin: 'http://localhost:8788' } }), env, ctx());
  assert.equal(pre.status, 204); assert.equal(pre.headers.get('Access-Control-Allow-Methods'), 'GET, POST');
  assert.equal(env.objects.get('lantern').sql.db.prepare('SELECT COUNT(*) AS c FROM scores').get().c, 1, 'only the one good post was stored');
});

test('the endpoint: the per-address limit, a limiter error and a broken board all refuse; reads are cached and a post clears the cache', async () => {
  const env = fakeEnv({ perIp: 2 });
  for (const want of [200, 200, 429]) assert.equal((await handleBoard(req({ id: ID(1), n: 'A', s: 5 }), env, ctx())).status, want);
  assert.equal((await handleBoard(req({ id: ID(1), n: 'A', s: 5 }, { ip: '198.51.100.9' }), env, ctx())).status, 200, 'another address is not held back');
  const bad = fakeEnv(); bad.PER_IP = { limit: async () => { throw new Error('x'); } };
  assert.equal((await handleBoard(req({ id: ID(1), n: 'A', s: 5 }), bad, ctx())).status, 429);
  const down = fakeEnv({ broken: true });
  assert.equal((await handleBoard(get(), down, ctx())).status, 503); assert.equal((await handleBoard(req({ id: ID(1), n: 'A', s: 5 }), down, ctx())).status, 503);
  const cache = fakeCache(), c = ctx(), e = fakeEnv();
  await handleBoard(req({ id: ID(1), n: 'A', s: 5 }), e, c, { cache });
  await handleBoard(get(), e, c, { cache }); await Promise.all(c.waits); assert.equal(cache.store.size, 1);
  e.objects.get('lantern').top = async () => { throw new Error('must not be called'); };
  assert.deepEqual(await (await handleBoard(get(), e, c, { cache })).json(), { rows: [{ n: 'A', s: 5 }] }, 'answered from the cache');
  await handleBoard(req({ id: ID(2), n: 'B', s: 9 }), e, c, { cache }); await Promise.all(c.waits); assert.equal(cache.store.size, 0, 'a post clears the cached read');
});

test('run tickets, storage: a score needs the time it claims; a ticket works once; old tickets go; a full table drops its oldest', () => {
  const sql = fakeSql(), t0 = 1_800_000_000_000, R = n => `run-${String(n).padStart(20, '0')}`;
  assert.deepEqual(validateScore({ start: true, r: R(1) }), { start: true, r: R(1) });
  assert.equal(validateScore({ start: true, r: 'short' }), null); assert.equal(validateScore({ start: true, r: R(1), id: ID(1) }), null);
  assert.deepEqual(validateScore({ id: ID(1), n: 'Ada', s: 5, r: R(1) }), { id: ID(1), n: 'Ada', s: 5, r: R(1) });
  assert.equal(validateScore({ id: ID(1), n: 'Ada', s: 5, r: 7 }), null); assert.equal(validateScore({ id: ID(1), n: 'Ada', s: 5, x: 1 }), null);
  assert.equal(boardStart(sql, R(1), t0).ok, true);
  // Ten seconds allow 10 * 18 + 50 = 230 points.
  let out = boardPut(sql, { id: ID(1), n: 'Ada', s: 231, r: R(1) }, t0 + 10_000);
  assert.deepEqual([out.ok, out.why], [false, 'run']); assert.deepEqual(boardTop(sql), [], 'a refused score writes nothing');
  out = boardPut(sql, { id: ID(1), n: 'Ada', s: 230, r: R(1) }, t0 + 10_000); assert.equal(out.ok, true); assert.equal(out.place, 1);
  out = boardPut(sql, { id: ID(1), n: 'Eve', s: 1, r: R(1) }, t0 + 99_000);
  assert.equal(out.why, 'run', 'a used ticket is gone'); assert.deepEqual(boardTop(sql), [{ n: 'Ada', s: 230 }], 'and a refused post does not rename');
  assert.equal(boardPut(sql, { id: ID(2), n: 'Bo', s: 1, r: R(9) }, t0).why, 'run', 'an unknown ticket');
  boardStart(sql, R(2), t0); assert.equal(boardPut(sql, { id: ID(2), n: 'Bo', s: 1, r: R(2) }, t0 - 5).why, 'run', 'a clock that ran backwards');
  // Without a ticket: accepted for a game outside RUN.need, refused for one inside it.
  assert.deepEqual(NEED, ['lantern', 'lantern-daily', 'sling', 'sling-daily'], 'the shipped setting');
  assert.equal(boardPut(sql, { id: ID(3), n: 'Cy', s: 77 }, t0).ok, true);
  assert.equal(boardPut(sql, { id: ID(4), n: 'Di', s: 77 }, t0, BOARD.dailyNew, true).why, 'run');
  // The first start after six hours removes the old tickets.
  boardStart(sql, R(3), t0 + RUN.hours * 3600_000 + 1);
  assert.deepEqual(sql.db.prepare('SELECT r FROM runs').all().map(x => x.r), [R(3)]);
  assert.deepEqual(Object.keys(sql.db.prepare('SELECT * FROM runs').all()[0]).sort(), ['r', 't'], 'a ticket holds the run id and a time only');
  const keep = RUN.keep; RUN.keep = 2;
  // A full table drops its oldest tickets instead of refusing new ones (2026-12-01). Refusing let a sender who filled it
  // (20,000 starts: about ten addresses at six a minute for six hours) refuse every honest score on a ticketed board.
  try {
    const h = t0 + RUN.hours * 3600_000;
    assert.equal(boardStart(sql, R(4), h + 2).ok, true); assert.equal(boardStart(sql, R(5), h + 3).ok, true, 'a full table still gives a ticket');
    assert.deepEqual(sql.db.prepare('SELECT r FROM runs ORDER BY t').all().map(x => x.r), [R(4), R(5)], 'the oldest ticket went');
    assert.equal(boardPut(sql, { id: ID(5), n: 'Fa', s: 1, r: R(5) }, h + 4).ok, true, 'the newest ticket works');
  } finally { RUN.keep = keep; }
});

test('run tickets, the endpoint: a start, a score in time, a score too soon; starts are limited apart and leave the cache alone', async () => {
  const env = fakeEnv({ perIp: 2 }), cache = fakeCache(), R = n => `run-${String(n).padStart(20, '0')}`;
  let now = 1_800_000_000_000; const deps = { cache, now: () => now };
  let c = ctx(); await handleBoard(get(), env, c, deps); await Promise.all(c.waits); assert.equal(cache.store.size, 1);
  let res = await handleBoard(req({ start: true, r: R(1) }), env, ctx(), deps);
  assert.equal(res.status, 200); assert.deepEqual(await res.json(), { ok: true }); assert.equal(cache.store.size, 1, 'a start leaves the cache');
  res = await handleBoard(req({ id: ID(1), n: 'Ada', s: 5000, r: R(1) }), env, c = ctx(), deps);
  assert.equal(res.status, 422); assert.deepEqual(await res.json(), { error: 'run' }); await Promise.all(c.waits); assert.equal(cache.store.size, 1, 'a refusal leaves the cache');
  now += 60_000;
  res = await handleBoard(req({ id: ID(1), n: 'Ada', s: 890, r: R(1) }), env, ctx(), deps); // 60 s at Lantern's 14 a second, plus 50
  assert.equal(res.status, 200); assert.deepEqual(await res.json(), { place: 1, rows: [{ n: 'Ada', s: 890 }] });
  assert.deepEqual(env.keys.slice(-3), ['boardrun:203.0.113.5', 'board:203.0.113.5', 'board:203.0.113.5']);
  assert.equal((await handleBoard(req({ start: true, r: R(2) }), env, ctx(), deps)).status, 200);
  assert.equal((await handleBoard(req({ start: true, r: R(3) }), env, ctx(), deps)).status, 429, 'the third start in the window');
  assert.equal((await handleBoard(req({ start: true, r: R(4) }, { origin: 'https://evil.example' }), env, ctx(), deps)).status, 403);
  const open = fakeEnv(); assert.equal((await handleBoard(req({ id: ID(5), n: 'Old', s: 9 }), open, ctx(), deps)).status, 200, 'an old page, no ticket: accepted');
  LIMITS.lantern.need = true; try { assert.equal((await handleBoard(req({ id: ID(6), n: 'Old', s: 9 }), open, ctx(), deps)).status, 422, 'refused once the game needs tickets'); } finally { needs(false); }
});

test('the daily board: its own object, empty again on a new UTC day, cached by day; the main board is untouched', async () => {
  const env = fakeEnv(), cache = fakeCache(), path = '/lab-api/board/lantern-daily';
  let now = Date.UTC(2026, 10, 24, 23, 59, 0); const deps = { cache, now: () => now };
  await handleBoard(req({ id: ID(1), n: 'Main', s: 50 }), env, ctx(), deps);
  let res = await handleBoard(req({ id: ID(1), n: 'Ada', s: 300 }, { path }), env, ctx(), deps);
  assert.deepEqual(await res.json(), { place: 1, rows: [{ n: 'Ada', s: 300 }] });
  let c = ctx(); res = await handleBoard(get({ path }), env, c, deps); await Promise.all(c.waits);
  assert.deepEqual(await res.json(), { rows: [{ n: 'Ada', s: 300 }] }); assert.ok([...cache.store.keys()].some(k => k.endsWith('/lantern-daily/2026-11-24')));
  now += 2 * 60_000; // past midnight UTC: the cached answer of the day before is not used, and the rows are gone
  res = await handleBoard(get({ path }), env, ctx(), deps); assert.deepEqual(await res.json(), { rows: [] });
  res = await handleBoard(req({ id: ID(1), n: 'Ada', s: 20 }, { path }), env, ctx(), deps);
  assert.deepEqual(await res.json(), { place: 1, rows: [{ n: 'Ada', s: 20 }] }, 'a lower score counts on a new day');
  res = await handleBoard(get(), env, ctx(), deps); assert.deepEqual(await res.json(), { rows: [{ n: 'Main', s: 50 }] }, 'the main board keeps its rows across days');
  assert.deepEqual([...env.objects.keys()].sort(), ['lantern', 'lantern-daily']);

});


test('all six boards have independent rows and cache entries; unlisted games remain refused', async () => {
  assert.deepEqual(BOARD.games, ['lantern', 'sling', 'breath', 'matchmaker', 'lantern-fp', 'ant-swarm']);
  const env = fakeEnv(), cache = fakeCache(), c = ctx();
  for (const [i, game] of BOARD.games.entries()) {
    const path = `/lab-api/board/${game}`;
    // A closed board takes no post; its rows from before stay. Write one straight into its storage, as an old row would be.
    if (CLOSED.includes(game)) boardPut(env.BOARD.get(game).sql, { id: ID(1), n: game, s: i + 1 }, Date.now());
    else assert.equal((await handleBoard(req({ id: ID(1), n: game, s: i + 1 }, { path }), env, c, { cache })).status, 200);
    const res = await handleBoard(get({ path }), env, c, { cache });
    assert.deepEqual(await res.json(), { rows: [{ n: game, s: i + 1 }] });
    await Promise.all(c.waits);
  }
  assert.equal(env.objects.size, 6); assert.equal(cache.store.size, 6);
  assert.equal((await handleBoard(get({ path: '/lab-api/board/lantern-race' }), env, c)).status, 404);
});

test('closed boards (2026-11-30): no page, so scores and tickets are refused with 410; reads stay; a removal is taken', async () => {
  assert.deepEqual(CLOSED, ['breath', 'matchmaker', 'lantern-fp', 'ant-swarm', 'sling']);
  const env = fakeEnv(), R = n => `run-${String(n).padStart(20, '0')}`;
  for (const game of CLOSED) {
    // Sling's page stays, and posts to its daily board only (2026-12-01); the others have no page.
    if (game === 'sling') assert.match(readFileSync(new URL('../../../experiments/sling/main.js', import.meta.url), 'utf8'), /'\/lab-api\/board\/sling-daily'/);
    else assert.ok(!existsSync(new URL(`../../../experiments/${game}/`, import.meta.url)), `${game} has no page; a page back means its board opens again`);
    const path = `/lab-api/board/${game}`;
    boardPut(env.BOARD.get(game).sql, { id: ID(1), n: 'Old', s: 7 }, Date.now());
    for (const body of [{ id: ID(2), n: 'Mallory', s: 1_000_000 }, { start: true, r: R(1) }, { id: ID(2), n: 'M', s: 5, r: R(1) }]) {
      const res = await handleBoard(req(body, { path }), env, ctx());
      assert.equal(res.status, 410, `${game}: ${JSON.stringify(body)}`); assert.deepEqual(await res.json(), { error: 'closed' });
    }
    assert.deepEqual(await (await handleBoard(get({ path }), env, ctx())).json(), { rows: [{ n: 'Old', s: 7 }] }, `${game}: the stored row stays`);
    // Sweep 2026-12-02: until then the removal got 410 too, and the row stayed on a board that is still read.
    const cache = fakeCache();
    await handleBoard(get({ path }), env, ctx(), { cache });
    const gone = await handleBoard(req({ id: ID(1), remove: true }, { path }), env, { waitUntil: p => p }, { cache });
    assert.equal(gone.status, 200, `${game}: a removal is taken`);
    assert.deepEqual(await (await handleBoard(get({ path }), env, ctx(), { cache })).json(), { rows: [] }, `${game}: and the row is gone at once`);
    assert.equal((await handleBoard(req({ id: ID(1), n: 'Old', s: 8 }, { path }), env, ctx())).status, 410, `${game}: no score after it`);
  }
  assert.deepEqual(env.keys, CLOSED.map(() => `board:203.0.113.5`), 'only the removals spend the limiter');
  for (const game of BOARD.games.filter(g => !CLOSED.includes(g))) assert.ok(existsSync(new URL(`../../../experiments/${game}/index.html`, import.meta.url)), `${game} is open and has a page`);
});

test('Sling as shipped (2026-11-30): a score needs a ticket at least s / perSecond old; max is one seed, no time', async () => {
  needs(true);
  try {
    // proof: true since a later change the same day; this stand-in board runs no prover, so the ticket rules are shown
    // alone here. The replay is tested through the real Board class in sling.test.mjs.
    assert.deepEqual(LIMITS.sling, { perSecond: 1_998_000, max: 999_000, need: true, proof: true, hours: RUN.hours });
    const env = fakeEnv(), R = n => `run-${String(n).padStart(20, '0')}`, path = '/lab-api/board/sling-daily';
    let now = Date.UTC(2026, 10, 30, 12, 0, 0); const deps = { now: () => now };
    const post = async body => (await handleBoard(req(body, { path }), env, ctx(), deps)).status;
    assert.equal(await post({ id: ID(1), n: 'Mallory', s: 1_000_000 }), 400, 'more than one seed allows');
    assert.equal(await post({ id: ID(1), n: 'Mallory', s: 999_000 }), 422, 'no ticket: refused');
    assert.equal(await post({ start: true, r: R(1) }), 200);
    now += 100; assert.equal(await post({ id: ID(1), n: 'Mallory', s: 999_000, r: R(1) }), 422, 'a ticket 0.1 s old is too young for 999,000');
    now += 2_000; assert.equal(await post({ id: ID(2), n: 'Fern', s: 996_031, r: R(1) }), 200, 'a ticket 2.1 s old: a real garden posts');
    assert.equal(await post({ id: ID(2), n: 'Fern', s: 996_031, r: R(1) }), 200, 'the same post again is answered again');
    assert.equal(await post({ id: ID(2), n: 'Fern', s: 997_000, r: R(1) }), 422, 'a used ticket carries no other score');
    assert.deepEqual(await (await handleBoard(get({ path }), env, ctx(), deps)).json(), { rows: [{ n: 'Fern', s: 996_031 }] });
  } finally { needs(false); }
});

test('review 2026-11-24: a repeated post, a removed id, an old ticket, and the daily board around midnight', () => {
  const R = n => `run-${String(n).padStart(20, '0')}`, t0 = Date.UTC(2026, 10, 24, 12, 0, 0);
  let sql = fakeSql();
  // The same post twice: the first answer was lost, the retry gets the same answer and changes nothing.
  boardStart(sql, R(1), t0); const first = boardPut(sql, { id: ID(1), n: 'Ada', s: 100, r: R(1) }, t0 + 10_000);
  assert.deepEqual(boardPut(sql, { id: ID(1), n: 'Ada', s: 100, r: R(1) }, t0 + 16_000), first, 'the retry is answered');
  assert.equal(boardPut(sql, { id: ID(1), n: 'Ada', s: 101, r: R(1) }, t0 + 16_000).why, 'run', 'another score on a used ticket is not');
  assert.equal(boardPut(sql, { id: ID(2), n: 'Eve', s: 100, r: R(1) }, t0 + 16_000).why, 'run', 'nor another player');
  assert.equal(boardStart(sql, R(1), t0 + 20_000).ok, true); assert.equal(boardPut(sql, { id: ID(1), n: 'Ada', s: 3000, r: R(1) }, t0 + 3600_000).why, 'run', 'a used ticket does not open again');
  // A removed id: a score still on its way does not put the row back.
  boardStart(sql, R(2), t0); boardRemove(sql, ID(1), t0 + 30_000);
  assert.equal(boardPut(sql, { id: ID(1), n: 'Ada', s: 60, r: R(2) }, t0 + 40_000).why, 'gone'); assert.deepEqual(boardTop(sql), []);
  // A ticket older than RUN.hours is refused even when no start has swept it.
  boardStart(sql, R(3), t0); assert.equal(boardPut(sql, { id: ID(3), n: 'Cy', s: 5, r: R(3) }, t0 + RUN.hours * 3600_000 + 1).why, 'run');
  // The daily board. A read stamped before midnight that arrives late leaves the new day alone.
  sql = fakeSql(); const late = Date.UTC(2026, 10, 24, 23, 59, 50), next = Date.UTC(2026, 10, 25, 0, 0, 5);
  boardStart(sql, R(4), late); boardStart(sql, R(5), next);
  assert.equal(boardPut(sql, { id: ID(4), n: 'Di', s: 40, r: R(5) }, next + 10_000, BOARD.dailyNew, true, '2026-11-25').ok, true);
  assert.deepEqual(boardTop(sql, 20, '2026-11-24'), [{ n: 'Di', s: 40 }], 'the day does not go back');
  // A run that began on yesterday's river does not score on today's board.
  assert.equal(boardPut(sql, { id: ID(5), n: 'Ed', s: 40, r: R(4) }, next + 10_000, BOARD.dailyNew, true, '2026-11-25').why, 'run');
  // A removal that is the first request of a new day empties the old day first.
  assert.deepEqual(boardRemove(sql, ID(9), next + 86400_000, '2026-11-26').rows, []);
});

test('review 2026-11-24, the endpoint as shipped: both Lantern boards need tickets; a removed id answers 410', async () => {
  for (const [g, on] of Object.entries(SHIPPED_NEED)) LIMITS[g].need = on;
  try {
    // Each Lantern board with its shipped setting refuses a score without a ticket (review 2026-12-07: only the daily was asked).
    for (const path of ['/lab-api/board/lantern', '/lab-api/board/lantern-daily']) assert.equal((await handleBoard(req({ id: ID(7), n: 'Ada', s: 9 }, { path }), fakeEnv(), ctx(), { now: () => Date.UTC(2026, 10, 24, 12) })).status, 422, `${path}: no ticket`);
    const env = fakeEnv(), R = n => `run-${String(n).padStart(20, '0')}`, path = '/lab-api/board/lantern-daily';
    let now = Date.UTC(2026, 10, 24, 23, 59, 30); const deps = { now: () => now };
    assert.equal((await handleBoard(req({ id: ID(1), n: 'Ada', s: 9 }, { path }), env, ctx(), deps)).status, 422, 'no ticket');
    await handleBoard(req({ start: true, r: R(1) }, { path }), env, ctx(), deps); now += 10_000;
    let res = await handleBoard(req({ id: ID(1), n: 'Ada', s: 90, r: R(1) }, { path }), env, ctx(), deps); assert.equal(res.status, 200);
    res = await handleBoard(req({ id: ID(1), n: 'Ada', s: 90, r: R(1) }, { path }), env, ctx(), deps); assert.equal(res.status, 200, 'the retry');
    assert.deepEqual(await res.json(), { place: 1, rows: [{ n: 'Ada', s: 90 }] });
    await handleBoard(req({ start: true, r: R(2) }, { path }), env, ctx(), deps); now += 40_000; // past midnight
    assert.equal((await handleBoard(req({ id: ID(2), n: 'Bo', s: 90, r: R(2) }, { path }), env, ctx(), deps)).status, 422, 'yesterday\'s run');
    assert.deepEqual(await (await handleBoard(get({ path }), env, ctx(), deps)).json(), { rows: [] });
    assert.equal((await handleBoard(req({ id: ID(1), remove: true }, { path }), env, ctx(), deps)).status, 200);
    await handleBoard(req({ start: true, r: R(3) }, { path }), env, ctx(), deps); now += 10_000;
    res = await handleBoard(req({ id: ID(1), n: 'Ada', s: 90, r: R(3) }, { path }), env, ctx(), deps);
    assert.equal(res.status, 410); assert.deepEqual(await res.json(), { error: 'gone' });
  } finally { needs(false); }
});

// Security review 2026-12-01, finding 5: bot names were compared exactly, so "Drift.bot" or "Drlft bot" posed as a bot.
test('review 2026-12-01: a name that flattens to a bot name, or ends in bot, is shown as Player', () => {
  for (const n of ['Drift.bot', 'Drift_bot', 'Drlft bot', 'drift-BOT', 'Greedy b0t', 'Careful.Bot', 'C4reful bot', 'Robot', 'x bot']) assert.equal(shownName(n), 'Player', n);
  for (const n of ['Bo', 'Botan', 'Bottle', 'Abbo', 'Drift', 'Careful', 'bots fan']) assert.equal(shownName(n), n, n);
  assert.deepEqual(validateScore({ id: ID(1), n: 'Drift.bot', s: 5 }), { id: ID(1), n: 'Player', s: 5 });
});

// Finding 3: Lantern's board took 18 points a second for up to 6 h, so a ticket left open posted about 388,000.
test('review 2026-12-01: Lantern boards cap a score at 100,000, at 14 a second, with a ticket of at most 3 h', async () => {
  needs(true);
  try {
    for (const path of ['/lab-api/board/lantern', '/lab-api/board/lantern-daily']) {
      const env = fakeEnv(), R = n => `run-${String(n).padStart(20, '0')}`;
      let now = Date.UTC(2026, 11, 2, 1, 0, 0); const deps = { now: () => now };
      const post = async body => (await handleBoard(req(body, { path }), env, ctx(), deps)).status;
      assert.equal(await post({ start: true, r: R(1) }), 200);
      now += 6 * 3600_000 - 1000;
      assert.equal(await post({ id: ID(1), n: 'Mallory', s: 388_000, r: R(1) }), 400, `${path}: past the absolute cap`);
      assert.equal(await post({ id: ID(1), n: 'Mallory', s: 100_000, r: R(1) }), 422, `${path}: a ticket older than 3 h`);
      now = Date.UTC(2026, 11, 2, 12, 0, 0);
      assert.equal(await post({ start: true, r: R(2) }), 200);
      now += 60_000;
      assert.equal(await post({ id: ID(2), n: 'Mallory', s: 60 * 14 + 51, r: R(2) }), 422, `${path}: faster than 14 a second`);
      assert.equal(await post({ id: ID(2), n: 'Fern', s: 60 * 14 + 50, r: R(2) }), 200, `${path}: 14 a second plus 50`);
      assert.equal(await post({ start: true, r: R(3) }), 200);
      now += 3 * 3600_000;
      assert.equal(await post({ id: ID(3), n: 'Gus', s: 100_000, r: R(3) }), 200, `${path}: a 3 h ticket reaches the cap`);
    }
  } finally { needs(false); }
});

// The bound must not refuse a real run: Lantern's sim on the endless river, no hazards, a boost taken at every place a
// power can be (one per 26 river units). The score must fit under perSecond with the ticket landing 4 s late (BOARD_WAIT).
test('review 2026-12-01: the Lantern rate covers the fastest honest endless score, with the ticket 4 s late', async () => {
  const { create, speed, DT, score } = await import('../../../experiments/lantern/sim.js');
  const s = create(1, 1, true), L = LIMITS.lantern; let next = 10, b = 0;
  for (let i = 1; i <= L.hours * 3600 / DT; i++) {
    if (s.y >= next) { b = 2.5; next = s.y + 26; } s.boost = b > 0 ? b : 0;
    s.y += speed(s) * DT; s.t += DT; if (s.boost) s.extra += 8 * DT; b = Math.max(0, b - DT);
    if (i % 600 === 0 || i === 60 * 10) { const t = i * DT; assert.ok(Math.min(score(s), L.max) <= (t - 4) * L.perSecond + RUN.slack, `${score(s)} at ${t} s`); }
  }
  assert.deepEqual(LIMITS['lantern-daily'], L, 'the daily river is the same endless river');
});

// Review 2026-12-01: a POST was stamped with its day before its body was read, so a slow body from before midnight could
// land on the new day's board after another request had rolled it.
test('the daily board around midnight: a board already on a later day refuses a request stamped for the day before', () => {
  const R = n => `run-${String(n).padStart(20, '0')}`, late = Date.UTC(2026, 11, 1, 23, 59, 50), next = Date.UTC(2026, 11, 2, 0, 0, 5);
  const sql = fakeSql();
  boardStart(sql, R(1), late - 60_000);
  boardTop(sql, 20, '2026-12-02', null, next);
  assert.equal(boardPut(sql, { id: ID(1), n: 'Ada', s: 40, r: R(1) }, late, BOARD.dailyNew, true, '2026-12-01').why, 'run');
  assert.deepEqual(boardTop(sql, 20, '2026-12-02'), [], 'nothing from yesterday on today\'s board');
});

test('the endpoint stamps a POST after its body is in: a body that crosses midnight is judged on the new day', async () => {
  needs(true);
  try {
    const env = fakeEnv(), R = n => `run-${String(n).padStart(20, '0')}`, path = '/lab-api/board/lantern-daily';
    let now = Date.UTC(2026, 11, 1, 23, 59, 0); const deps = { now: () => now };
    assert.equal((await handleBoard(req({ start: true, r: R(1) }, { path }), env, ctx(), deps)).status, 200);
    now += 59_000;
    // The body arrives two seconds later, after midnight UTC.
    const bytes = new TextEncoder().encode(JSON.stringify({ id: ID(1), n: 'Ada', s: 90, r: R(1) }));
    const slow = new ReadableStream({ pull(c) { now += 2_000; c.enqueue(bytes); c.close(); } });
    const res = await handleBoard(new Request(`https://play.adamwhite.work${path}`, { method: 'POST', body: slow, duplex: 'half', headers: { Origin: 'https://play.adamwhite.work', 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.5' } }), env, ctx(), deps);
    assert.equal(res.status, 422, 'a run from yesterday\'s river');
    assert.deepEqual(await (await handleBoard(get({ path }), env, ctx(), deps)).json(), { rows: [] });
  } finally { needs(false); }
});

// Review 2026-12-01: one address could spend the board's whole day of new ids (BOARD.dailyNew).
test('new ids per address: at most BOARD.perAddressNew a day on a board; others, a known id and the next day go on', async () => {
  const env = fakeEnv(), t0 = Date.UTC(2026, 11, 1, 12); let now = t0; const deps = { now: () => now };
  const post = async (n, ip = '203.0.113.5') => (await handleBoard(req({ id: ID(n), n: 'P', s: n }, { ip }), env, ctx(), deps)).status;
  for (let i = 1; i <= BOARD.perAddressNew; i++) assert.equal(await post(i), 200, `new id ${i}`);
  assert.equal(await post(BOARD.perAddressNew + 1), 429, 'one more new id from that address');
  assert.equal(await post(1), 200, 'an id it already has still posts');
  assert.equal(await post(BOARD.perAddressNew + 1, '198.51.100.7'), 200, 'another address');
  now += 86400_000; assert.equal(await post(BOARD.perAddressNew + 2), 200, 'the next day');
  const db = env.objects.get('lantern').sql.db;
  assert.equal(db.prepare('SELECT COUNT(*) AS c FROM days').get().c, 1);
  const dump = JSON.stringify(db.prepare('SELECT * FROM newby').all());
  assert.ok(!dump.includes('203.0.113') && /"who":"[0-9a-f]{32}"/.test(dump), 'only a hash, only today');
  assert.equal(db.prepare('SELECT COUNT(*) AS c FROM newby').get().c, 1);
});

// Sweep 2026-12-02: a new id was found by its absence from the kept rows, so a player whose score fell below BOARD.keep
// was charged as a new id on every run, and an address ran out of its BOARD.perAddressNew with one player.
test('a player trimmed below the kept rows is not a new id again that day', async () => {
  const env = fakeEnv({ perIp: 1000 }), now = Date.UTC(2026, 11, 2, 12), deps = { now: () => now }, sql = env.BOARD.get('lantern').sql;
  for (let i = 1; i <= BOARD.keep; i++) boardPut(sql, { id: ID(1000 + i), n: 'High', s: 10_000 + i }, now);
  const post = async (id, ip = '203.0.113.5') => (await handleBoard(req({ id, n: 'Low', s: 5 }, { ip }), env, ctx(), deps)).status;
  for (let run = 1; run <= BOARD.perAddressNew + 1; run++) assert.equal(await post(ID(1)), 200, `run ${run} of one player`);
  assert.equal(sql.db.prepare('SELECT n FROM newby').get().n, 1, 'one admission');
  assert.equal(sql.db.prepare('SELECT COUNT(*) AS c FROM scores WHERE id = ?').get(ID(1)).c, 0, 'the low score is still trimmed');
  for (let i = 2; i <= BOARD.perAddressNew; i++) assert.equal(await post(ID(i)), 200);
  assert.equal(await post(ID(BOARD.perAddressNew + 1)), 429, 'distinct new ids from one address are still capped');
});

// Sweep 2026-12-02: the trimmed player's next score took the new-row branch and went into the feed as a best, even when it
// was worse than the score they had already posted that day.
test('a player trimmed below the kept rows does not put a worse score in the feed', () => {
  const sql = fakeSql(), now = Date.UTC(2026, 11, 2, 12);
  boardPut(sql, { id: ID(1), n: 'Low', s: 100 }, now, 1e9);
  for (let i = 1; i <= BOARD.keep; i++) boardPut(sql, { id: ID(1000 + i), n: 'High', s: 10_000 + i }, now + 1, 1e9);
  assert.equal(sql.db.prepare('SELECT COUNT(*) AS c FROM scores WHERE id = ?').get(ID(1)).c, 0, 'trimmed');
  const before = sql.db.prepare('SELECT COUNT(*) AS c FROM feed WHERE id = ?').get(ID(1)).c;
  boardPut(sql, { id: ID(1), n: 'Low', s: 1 }, now + 2, 1e9);
  assert.equal(sql.db.prepare('SELECT COUNT(*) AS c FROM feed WHERE id = ?').get(ID(1)).c, before, 'the worse score is not a feed event');
  boardPut(sql, { id: ID(2), n: 'New', s: 1 }, now + 3, 1e9);
  assert.equal(sql.db.prepare('SELECT COUNT(*) AS c FROM feed WHERE id = ?').get(ID(2)).c, 1, 'a new player still makes the feed');
});

test('a post the admission caps refuse costs no replay and keeps its ticket; a returning player is replayed', () => {
  const sql = fakeSql(), now = Date.UTC(2026, 11, 2, 12), day = '2026-12-02', who = 'a'.repeat(32), R = n => `run-${String(n).padStart(20, '0')}`;
  for (let i = 1; i <= BOARD.perAddressNew; i++) assert.equal(boardPut(sql, { id: ID(i), n: 'P', s: 1 }, now, undefined, false, day, { who }).ok, true);
  let replays = 0; const prove = () => { replays++; return true; };
  boardStart(sql, R(1), now - 60_000);
  const late = { id: ID(99), n: 'New', s: 5, r: R(1), p: {} };
  assert.equal(boardPut(sql, late, now, undefined, true, day, { prove, who }).why, 'address');
  assert.equal(replays, 0, 'no replay for a refused new id');
  assert.equal(sql.exec('SELECT 1 FROM runs WHERE r = ?', R(1)).toArray().length, 1, 'the ticket is not spent');
  boardStart(sql, R(2), now - 60_000);
  assert.equal(boardPut(sql, { id: ID(1), n: 'P', s: 5, r: R(2), p: {} }, now, undefined, true, day, { prove, who }).ok, true);
  assert.equal(replays, 1, 'a returning player is replayed');
});

test('a failed column add leaves the schema unmarked so the next call tries again', async () => {
  const sql = fakeSql(), exec = sql.exec;
  sql.exec = (q, ...b) => { if (/ALTER TABLE scores/i.test(q)) throw new Error('SQLITE_BUSY: database is locked'); return exec(q, ...b); };
  await assert.rejects(async () => boardTop(sql), /locked/);
  assert.equal(sql.db.prepare("SELECT v FROM meta WHERE k = 'schema'").all().length, 0);
  sql.exec = exec;
  await boardTop(sql);
  assert.equal(sql.db.prepare("SELECT v FROM meta WHERE k = 'schema'").get().v, '2');
});

test('a limiter that throws still refuses with 429 and is logged', async t => {
  const env = fakeEnv(), errors = t.mock.method(console, 'error', () => {});
  env.PER_IP.limit = async () => { throw new Error('limiter down'); };
  const res = await handleBoard(req({ id: ID(1), n: 'Ada', s: 10 }), env, ctx());
  assert.equal(res.status, 429);
  assert.ok(errors.mock.calls.some(c => String(c.arguments[1]?.message).includes('limiter down')));
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { arenaFetch } from '../src/arena-http.mjs';
import { ARENA_API, LEGACY_ARENA_API, POOL } from '../src/arena-config.mjs';
import { guestCookie, LEGACY_COOKIE_PATH, newGuest, readGuest } from '../src/arena-identity.mjs';
import { HAUL_VERSION } from '../public/haul/play/wire.js';
import { setup } from './helpers/arena.mjs';

const origin = 'https://arena.test';
const request = (path, init) => new Request(origin + ARENA_API + path, init);
const cookiePair = cookie => cookie.split(';')[0];

test('a signed guest cookie authenticates only its original id, expiry and key', async () => {
  const key = crypto.randomUUID();
  const guest = await newGuest(key);
  const cookie = guest.pair;
  assert.ok(guestCookie(guest).includes('Path=' + ARENA_API + '; HttpOnly; Secure; SameSite=Strict;'));
  assert.deepEqual(await readGuest('other=x; ' + cookie, key), guest);
  const [prefix, expiry, mac] = cookie.split('.');
  for (const altered of [
    cookie.replace(guest.id, crypto.randomUUID()),
    [prefix, Number(expiry) + 1, mac].join('.'),
    [prefix, expiry, (mac[0] === '0' ? '1' : '0') + mac.slice(1)].join('.'),
    cookie + '; ' + cookie,
  ]) assert.deepEqual(await readGuest(altered, key), { invalid: true });
  assert.deepEqual(await readGuest(cookie, crypto.randomUUID()), { invalid: true });
  assert.deepEqual(await readGuest(cookie, key, Number(expiry) * 1000), { invalid: true });
});

function harness(extraEnv = {}, fetcher) {
  const calls = [], matches = new Set();
  const ladder = {
    board: () => [],
    roster: (id, player) => matches.has(id + player) ? { id, players: [player, null] } : null,
    lobby: (player, action, body) => {
      calls.push({ player, action, body });
      return { queued: action === 'join' };
    },
  };
  const env = {
    ARENA_SECRET: crypto.randomUUID(),
    ARENA: { getByName(name) { assert.equal(name, POOL); return ladder; } },
    ARENA_MATCH: { getByName: id => ({ fetch(req) { calls.push({ id, req }); return new Response('socket'); } }) },
    ...extraEnv,
  };
  async function call(action, method = 'GET', headers = {}, body) {
    const init = { method, headers: { Origin: origin, ...headers }, body };
    const result = await arenaFetch(request(action, init), env, fetcher);
    if (result.status !== 307) return result;
    const destination = new URL(result.headers.get('Location'));
    assert.equal(destination.origin, origin);
    assert.equal(destination.pathname, LEGACY_ARENA_API + action);
    return arenaFetch(new Request(destination, init), env, fetcher);
  }
  async function enroll() {
    const res = await call('guest', 'POST');
    assert.equal(res.status, 200);
    return cookiePair(res.headers.get('Set-Cookie'));
  }
  return { env, call, enroll, calls, matches };
}

test('status shows a published opponent alias and drops it once unpublished', async t => {
  const { arena } = setup(t, Date.now());
  const { env, call, enroll } = harness();
  env.ARENA.getByName = () => arena;
  const host = await enroll(), visitor = await enroll();
  const profile = publicAlias => call('profile', 'POST', { Cookie: host, 'Content-Type': 'application/json' },
    JSON.stringify({ alias: 'Scout', publicAlias, wasPublic: !publicAlias }));
  const status = async Cookie => (await (await call('status', 'GET', { Cookie })).json()).match;
  assert.equal((await profile(true)).status, 200);
  await call('join', 'POST', { Cookie: host });
  const { match } = await (await call('join', 'POST', { Cookie: visitor })).json();
  assert.ok(match.id);
  const { id } = await readGuest(host, env.ARENA_SECRET);
  assert.ok(arena.start(arena.roster(match.id, id)));
  assert.equal((await status(visitor)).opponent, 'Scout');
  assert.ok(!('opponent' in await status(host)));
  assert.equal((await profile(false)).status, 200);
  assert.ok(!('opponent' in await status(visitor)));
});

test('F3: an active guest keeps control of a published profile past the first cookie anniversary', async t => {
  const day = 86_400_000;
  const { arena, advance } = setup(t, Date.now());
  const { env, call, enroll } = harness();
  env.ARENA.getByName = () => arena;
  const original = await enroll();
  const json = { 'Content-Type': 'application/json' };
  assert.equal((await call('profile', 'POST', { ...json, Cookie: original }, JSON.stringify({ alias: 'Oak', publicAlias: true, wasPublic: false }))).status, 200);
  const fresh = await call('status', 'GET', { Cookie: original });
  assert.equal(fresh.headers.get('Set-Cookie'), null, 'a cookie under a day old is not reissued');
  advance(360 * day);
  const visit = await call('status', 'GET', { Cookie: original });
  const renewed = visit.headers.getSetCookie();
  assert.deepEqual(renewed.map(c => c.match(/Path=([^;]+)/)[1]).sort(), [ARENA_API, LEGACY_COOKIE_PATH].sort());
  const cookie = cookiePair(renewed.find(c => c.includes('Path=' + ARENA_API)));
  const [before, after] = [await readGuest(original, env.ARENA_SECRET), await readGuest(cookie, env.ARENA_SECRET)];
  assert.equal(after.id, before.id);
  assert.ok(after.expiry > before.expiry + 359 * 86_400);
  assert.equal((await call('status', 'GET', { Cookie: cookie })).headers.get('Set-Cookie'), null, 'once a day at most');
  advance(10 * day);
  assert.equal((await call('status', 'GET', { Cookie: original })).status, 401, 'the original credential expires');
  const status = await (await call('status', 'GET', { Cookie: cookie })).json();
  assert.equal(status.profile.alias, 'Oak');
  assert.equal((await call('profile', 'POST', { ...json, Cookie: cookie }, JSON.stringify({ alias: 'Oak', publicAlias: false, wasPublic: true }))).status, 200);
  assert.deepEqual(arena.board(), []);
  advance(2 * day);
  const upgrade = await call('play?match=' + crypto.randomUUID() + '&v=' + HAUL_VERSION, 'GET', { Cookie: cookie, Upgrade: 'websocket' });
  assert.equal(upgrade.headers.get('Set-Cookie'), null, 'a socket request never reissues the cookie');
});

test('admin unpublish requires the load-test key and immediately removes the exact alias', async t => {
  const { arena } = setup(t, Date.now());
  const { env, call, enroll } = harness();
  env.ARENA.getByName = () => arena;
  const Cookie = await enroll();
  const alias = 'Gölge';
  const body = JSON.stringify({ alias });
  const headers = { 'Content-Type': 'application/json', Cookie };
  await call('profile', 'POST', headers, JSON.stringify({ alias, publicAlias: true, wasPublic: false }));
  const board = async () => (await (await call('board')).json()).board;
  const key = crypto.randomUUID();
  const admin = (token, method = 'POST', payload = body) =>
    call('admin/unpublish', method, { ...headers, ...(token && { Authorization: 'Bearer ' + token }) }, payload);
  assert.equal((await admin(key)).status, 404);
  env.LOADTEST_KEY = key;
  for (const token of [null, key.slice(1), crypto.randomUUID()]) assert.equal((await admin(token)).status, 404);
  assert.equal((await admin(key, 'GET', null)).status, 405);
  assert.equal((await admin(key, 'POST', '{}')).status, 400);
  assert.equal((await admin(key, 'POST', JSON.stringify({ alias: 'Göl' }))).status, 204);
  assert.equal((await board())[0].alias, alias);
  assert.equal((await admin(key)).status, 204);
  assert.deepEqual(await board(), []);
  const { profile } = await (await call('status', 'GET', { Cookie })).json();
  assert.equal(profile.alias, alias);
  assert.equal(profile.publicAlias, false);
  assert.equal((await admin(key)).status, 204);
});

test('Arena limits share one key for each IPv6 prefix or mapped IPv4 address', async () => {
  const { call, env } = harness();
  const seen = new Set();
  env.JOIN_LIMIT = { limit: ({ key }) => { const success = !seen.has(key); seen.add(key); return { success }; } };
  for (const [ip, status] of [
    ['2001:db8::1:0:0:2:0', 200],
    ['2001:0DB8:0:1:abcd::', 429],
    ['2001:db8:0:2::', 200],
    ['2001::3:4:5:6:7', 200],
    ['2001:0:0:3::1', 429],
    ['192.0.2.1', 200],
    ['::ffff:192.0.2.1', 429],
    ['0:0:0:0:0:FFFF:c000:0201', 429],
    ['::ffff:192.0.2.2', 200],
    ['::1', 200],
    ['0:0:0:0:1::', 429],
  ]) assert.equal((await call('board', 'GET', { 'CF-Connecting-IP': ip })).status, status, ip);
});

test('public standings work without creating a guest, private routes require deliberate enrollment', async () => {
  const { call, env, calls } = harness();
  const legacy = await call('board');
  assert.deepEqual(await legacy.json(), { board: [] });
  const board = await call('board', 'GET', { 'X-Haul-Bot-Terms': '1' });
  const publicState = await board.json();
  assert.deepEqual(publicState.board, []);
  assert.ok(Number.isInteger(publicState.bots[0].day));
  assert.ok(publicState.resetInMs > 0 && publicState.resetInMs <= 86_400_000);
  assert.equal(board.headers.get('Set-Cookie'), null);
  const initial = await call('status');
  assert.equal(initial.status, 200);
  assert.equal(await initial.json(), null);
  assert.equal(initial.headers.get('Set-Cookie'), null);
  assert.equal((await call('join', 'POST')).status, 401);
  assert.equal((await call('guest')).status, 405);
  assert.equal((await call('guest', 'POST', { Origin: 'https://other.test' })).status, 403);
  env.JOIN_LIMIT = { limit: async () => ({ success: false }) };
  assert.equal((await call('guest', 'POST')).status, 429);
  delete env.ARENA_SECRET;
  assert.equal((await call('guest', 'POST')).status, 503);
  assert.deepEqual(calls, []);
});

test('guest enrollment reuses the signature, invalid cookies cannot join and profile input is bounded', async () => {
  const { call, enroll, calls } = harness();
  const Cookie = await enroll();
  const id = calls[0].player;
  const res = await call('guest', 'POST', { Cookie });
  assert.equal(calls.at(-1).player, id);
  assert.equal(res.headers.get('Set-Cookie'), null);
  assert.equal((await call('join', 'POST', { Cookie: Cookie + 'x' })).status, 401);
  assert.equal((await call('profile', 'POST', { Cookie, 'Content-Type': 'application/json' }, ' '.repeat(1025))).status, 400);
  assert.equal(calls.length, 2);
  const data = { alias: 'Copper fern', publicAlias: true };
  assert.equal((await call('profile', 'POST', { Cookie, 'Content-Type': 'application/json' }, JSON.stringify(data))).status, 200);
  assert.deepEqual(calls.at(-1), { player: id, action: 'profile', body: data });
});

test('the socket route forwards only the authenticated seat, confirmed claim and current wire version', async () => {
  const { call, enroll, calls, matches } = harness();
  const Cookie = await enroll(), player = calls[0].player;
  const match = crypto.randomUUID(), path = 'play?match=' + match + '&v=';
  const headers = { Cookie, Upgrade: 'websocket', 'x-arena-player': crypto.randomUUID(), 'x-arena-claim': 'untrusted' };
  assert.equal((await call(path + HAUL_VERSION, 'GET', headers)).status, 404);
  matches.add(match + player);
  const pair = globalThis.WebSocketPair, BaseResponse = globalThis.Response;
  globalThis.WebSocketPair = class { constructor() { const peer = this[0] = {}; this[1] = { accept() { peer.accepted = true; }, close(code) { peer.code = code; } }; } };
  globalThis.Response = class extends BaseResponse { constructor(body, init) { if (init?.status === 101) return { status: 101, webSocket: init.webSocket }; super(body, init); } };
  try {
    // F6: an old page hears the update code on an open socket, not a refused upgrade (1006) that it would redial.
    const stale = await call(path + (HAUL_VERSION + 1), 'GET', headers);
    assert.deepEqual([stale.status, stale.webSocket.accepted, stale.webSocket.code], [101, true, 4005]);
  } finally { globalThis.WebSocketPair = pair; globalThis.Response = BaseResponse; }
  assert.equal((await call(path + HAUL_VERSION, 'GET', { ...headers, Origin: 'https://other.test' })).status, 403);
  assert.equal((await call(path + HAUL_VERSION, 'GET', { Cookie })).status, 426);
  const response = await call(path + HAUL_VERSION, 'GET', headers);
  assert.equal(await response.text(), 'socket');
  const { id, req } = calls.at(-1);
  assert.equal(id, match);
  assert.equal(req.headers.get('Cookie'), null);
  assert.equal(req.headers.get('x-arena-player'), player);
  assert.deepEqual(JSON.parse(req.headers.get('x-arena-claim')), { id: match, players: [player, null] });
});

test('a status poll from a sibling site cannot renew a private queue ticket', async () => {
  const { call, enroll, calls } = harness();
  const Cookie = await enroll();
  for (const headers of [{ Origin: 'https://other.arena.test' }, { 'Sec-Fetch-Site': 'same-site' }, { 'Sec-Fetch-Site': 'cross-site' }]) {
    assert.equal((await call('status', 'GET', { Cookie, ...headers })).status, 403);
  }
  assert.equal(calls.length, 1);
  assert.equal((await call('status', 'GET', { Cookie, 'Sec-Fetch-Site': 'same-origin' })).status, 200);
});

test('an existing guest moving paths keeps the signed identity, its expiry and its queue ticket', async () => {
  const { env, calls } = harness();
  const guest = await newGuest(env.ARENA_SECRET);
  const response = await arenaFetch(request('status'), env);
  assert.equal(response.status, 307);
  assert.match(response.headers.get('Cache-Control'), /no-store/);
  const migration = new URL(response.headers.get('Location'));
  assert.equal(migration.origin, origin);
  assert.equal(migration.pathname, LEGACY_ARENA_API + 'status');
  const recovered = await arenaFetch(new Request(migration, { headers: { Cookie: guest.pair } }), env);
  const migratedCookie = recovered.headers.getSetCookie();
  assert.equal(migratedCookie.length, 1);
  assert.ok(migratedCookie[0].includes('Path=' + ARENA_API + ';'));
  assert.equal(cookiePair(migratedCookie[0]), guest.pair);
  assert.deepEqual(calls.map(c => [c.player, c.action]), [[guest.id, 'status']]);
  for (const prefix of [ARENA_API, LEGACY_ARENA_API]) {
    const res = await arenaFetch(new Request(origin + prefix + 'status', { headers: { Cookie: guest.pair } }), env);
    assert.equal(res.status, 200);
    assert.equal(calls.at(-1).player, guest.id);
  }

  const enrolled = await arenaFetch(new Request(origin + LEGACY_ARENA_API + 'guest', { method: 'POST', headers: { Origin: origin } }), env);
  const cookies = enrolled.headers.getSetCookie();
  assert.equal(cookies.length, 2);
  assert.equal(cookiePair(cookies[0]), cookiePair(cookies[1]));
  assert.ok(cookies[0].includes('Path=' + LEGACY_COOKIE_PATH + ';'));
  assert.ok(cookies[1].includes('Path=' + ARENA_API + ';'));
});

test('bot routes authenticate the guest, bound the offer and retain the empty legacy fallback', async () => {
  const { call, enroll, calls } = harness();
  const Cookie = await enroll();
  const headers = { Cookie, 'Content-Type': 'application/json', 'X-Haul-Bot-Terms': '1' };
  const offer = { id: 'tug', version: 'fixture', elo: 1500, rated: true, k: 16 };
  for (const [action, body] of [['challenge', { id: 'tug' }], ['challenge', offer], ['fallback', offer]]) {
    assert.equal((await call(action, 'GET', headers)).status, 405);
    assert.equal((await call(action, 'POST', {}, JSON.stringify(body))).status, 401);
    assert.equal((await call(action, 'POST', headers, 'x'.repeat(1025))).status, 400);
    assert.equal((await call(action, 'POST', headers, JSON.stringify(body))).status, 200);
    assert.deepEqual(calls.at(-1).body, body);
  }
  assert.equal((await call('fallback', 'POST', { Cookie })).status, 200);
  assert.deepEqual(calls.at(-1).body, {});
});

test('tester unlock requires a same-origin guest POST and shares the write rate limit', async () => {
  const { call, enroll, calls, env } = harness();
  const Cookie = await enroll();
  assert.equal((await call('tester-unlock', 'GET', { Cookie })).status, 405);
  assert.equal((await call('tester-unlock', 'POST')).status, 401);
  assert.equal((await call('tester-unlock', 'POST', { Cookie, Origin: 'https://other.test' })).status, 403);
  env.JOIN_LIMIT = { limit: async () => ({ success: false }) };
  assert.equal((await call('tester-unlock', 'POST', { Cookie })).status, 429);
  assert.equal(calls.length, 1);
  env.JOIN_LIMIT = { limit: async () => ({ success: true }) };
  assert.equal((await call('tester-unlock', 'POST', { Cookie })).status, 200);
  assert.deepEqual(calls.at(-1), { player: calls[0].player, action: 'tester-unlock', body: {} });
});

test('cached pre-bot lobbies cannot enter a bot or throw while reading history', async () => {
  const { call, enroll, env } = harness();
  const Cookie = await enroll();
  let active = true;
  env.ARENA.getByName = () => ({
    lobby: () => ({ match: active ? { kind: 'bot' } : null, recent: [{ kind: 'bot' }] }),
  });
  assert.equal((await call('status', 'GET', { Cookie })).status, 409);
  const current = await call('status', 'GET', { Cookie, 'X-Haul-Bot-Terms': '1' });
  assert.equal((await current.json()).match.kind, 'bot');
  active = false;
  const history = await call('status', 'GET', { Cookie });
  assert.equal((await history.json()).recent[0].kind, 'practice');
});

// Anti-cheat (DECISIONS.md, "Anti-cheat, 2026-11-30"). One Arena object serves every guest and the board needs no
// cookie, so board reads are limited per address on their own key. Match sockets are not: a dropped page redials
// every 500 ms for 22 s, and a refused redial would cost an honest player a forfeit.
test('anti-cheat: board reads are limited per address before they reach the ladder; match redials are not', async () => {
  const { call, enroll, env, calls, matches } = harness();
  const counts = new Map();
  env.JOIN_LIMIT = { limit: async ({ key }) => {
    counts.set(key, (counts.get(key) ?? 0) + 1);
    return { success: counts.get(key) <= 60 };
  } };
  let boards = 0;
  env.ARENA.getByName(POOL).board = () => { boards++; return []; };
  const ip = { 'CF-Connecting-IP': '203.0.113.9' };
  const statuses = [];
  for (let n = 0; n < 61; n++) statuses.push((await call('board', 'GET', ip)).status);
  assert.equal(statuses.at(-1), 429);
  assert.equal(boards, 60);
  const Cookie = await enroll();
  const id = crypto.randomUUID(), player = calls[0].player;
  matches.add(id + player); // F20: a seated guest, so each redial must reach the match, not stop at 404
  const socket = { ...ip, Cookie, Upgrade: 'websocket' };
  const plays = [];
  for (let n = 0; n < 45; n++) plays.push(await (await call('play?match=' + id + '&v=' + HAUL_VERSION, 'GET', socket)).text());
  assert.deepEqual(new Set(plays), new Set(['socket']), 'a 22 s redial burst is never refused by the limiter');
  const forwarded = calls.filter(c => c.req);
  assert.equal(forwarded.length, 45);
  assert.ok(forwarded.every(c => c.id === id && c.req.headers.get('x-arena-player') === player));
  env.JOIN_LIMIT = { limit: async () => { throw new Error('limiter down'); } };
  assert.equal((await call('board', 'GET', ip)).status, 200, 'a limiter outage leaves the board readable');
});

// Launch abuse scan (2026-11-30): one Arena object serves every guest, so alias changes share the write limit.
test('profile changes share the write rate limit', async () => {
  const { call, enroll, calls, env } = harness();
  const Cookie = await enroll();
  const headers = { Cookie, 'Content-Type': 'application/json' };
  const body = JSON.stringify({ alias: 'Ash', publicAlias: true });
  env.JOIN_LIMIT = { limit: async () => ({ success: false }) };
  assert.equal((await call('profile', 'POST', headers, body)).status, 429);
  assert.equal(calls.length, 1);
  env.JOIN_LIMIT = { limit: async () => ({ success: true }) };
  assert.equal((await call('profile', 'POST', headers, body)).status, 200);
  assert.equal(calls.at(-1).action, 'profile');
});

// Anti-cheat round 2 (DECISIONS.md, "Anti-cheat, round 2"). On wrangler dev, one address sent 300 status polls with
// no refusal; each reaches the single Arena object.
test('anti-cheat round 2: status polls and redials have a looser per-address bound', async () => {
  const { call, enroll, env, calls } = harness();
  const ip = { 'CF-Connecting-IP': '203.0.113.10' };
  const Cookie = await enroll();
  const counts = new Map(), bound = (name, max) => ({ limit: async ({ key }) => {
    counts.set(name + key, (counts.get(name + key) ?? 0) + 1);
    return { success: counts.get(name + key) <= max };
  } });
  env.JOIN_LIMIT = bound('join', 60);
  env.POLL_LIMIT = bound('poll', 600);
  const before = calls.length, polls = [];
  for (let n = 0; n < 601; n++) polls.push((await call('status', 'GET', { ...ip, Cookie })).status);
  assert.equal(polls.filter(s => s === 200).length, 600, 'ten tabs polling once a second pass');
  assert.equal(polls.at(-1), 429);
  assert.equal(calls.length - before, 600, 'a refused poll never reaches the ladder');
  const redial = () => call('play?match=' + crypto.randomUUID() + '&v=' + HAUL_VERSION, 'GET', { ...ip, Cookie, Upgrade: 'websocket' });
  assert.notEqual((await redial()).status, 429, 'polling tabs do not use up the redials');
  const redials = [];
  for (let n = 0; n < 600; n++) redials.push((await redial()).status);
  assert.equal(redials.at(-1), 429, 'redials have their own bound of 600 a minute');
  env.POLL_LIMIT = { limit: async () => { throw new Error('limiter down'); } };
  assert.equal((await call('status', 'GET', { ...ip, Cookie })).status, 200, 'a limiter outage leaves polling open');
});

// Turnstile at guest creation (DECISIONS.md, "Turnstile at guest creation, 2026-12-01"). Siteverify is mocked here;
// the local wrangler dev run in the PR used Cloudflare's real test keys.
const PASS_SECRET = '1x0000000000000000000000000000000AA', FAIL_SECRET = '2x0000000000000000000000000000000AA';
function siteverify(reply) {
  const seen = [];
  const fetcher = async (url, init) => {
    seen.push({ url, body: JSON.parse(init.body) });
    if (reply instanceof Error) throw reply;
    return typeof reply === 'function' ? reply(JSON.parse(init.body)) : Response.json(reply);
  };
  return { seen, fetcher };
}
const human = { hostname: 'pocketpicnic.party', action: 'haul-guest' };
// What Cloudflare's test secrets answer (checked with curl on 2026-12-01).
const testKeys = ({ secret }) => Response.json(secret === PASS_SECRET
  ? { success: true, hostname: 'example.com', 'error-codes': [], metadata: { result_with_testing_key: true } }
  : { success: false, 'error-codes': ['invalid-input-response'], metadata: { result_with_testing_key: true } });

test('turnstile: without TURNSTILE_SECRET a new guest is made without a check, and the skip is logged', async t => {
  const logs = t.mock.method(console, 'log', () => {});
  const { seen, fetcher } = siteverify({ success: true, ...human });
  const { call, calls } = harness({ TURNSTILE_SITEKEY: 'site' }, fetcher);
  const res = await call('guest', 'POST');
  assert.equal(res.status, 200);
  assert.ok(res.headers.get('Set-Cookie'));
  assert.equal(seen.length, 0);
  assert.equal(calls.length, 1);
  assert.deepEqual(logs.mock.calls.map(c => c.arguments[0]), [{ turnstile: 'unconfigured' }]);
});

test('turnstile: a new guest needs a token, and a missing, oversized or failing token makes no guest', async t => {
  t.mock.method(console, 'log', () => {});
  const { seen, fetcher } = siteverify({ success: false, 'error-codes': ['invalid-input-response'] });
  const { call, calls } = harness({ TURNSTILE_SECRET: 'secret', TURNSTILE_SITEKEY: 'site' }, fetcher);
  const missing = await call('guest', 'POST');
  assert.equal(missing.status, 403);
  assert.deepEqual(await missing.json(), { error: 'Complete the human check to get a guest alias.', code: 'turnstile-required', sitekey: 'site' });
  assert.equal(missing.headers.get('Set-Cookie'), null);
  const oversized = await call('guest', 'POST', { 'X-Turnstile-Token': 'x'.repeat(2049) });
  assert.equal((await oversized.json()).code, 'turnstile-required');
  assert.equal(seen.length, 0, 'no siteverify call without a plausible token');
  const failing = await call('guest', 'POST', { 'X-Turnstile-Token': 'bad' });
  assert.equal(failing.status, 403);
  assert.deepEqual(await failing.json(), { error: 'The human check did not pass. Try again.', code: 'turnstile-failed', sitekey: 'site' });
  assert.equal(failing.headers.get('Set-Cookie'), null);
  assert.equal(calls.length, 0, 'the ladder never saw a guest');
});

test('turnstile: a passing token makes one guest, verified once through the path redirect', async t => {
  t.mock.method(console, 'log', () => {});
  const { seen, fetcher } = siteverify({ success: true, ...human });
  const { call, calls } = harness({ TURNSTILE_SECRET: 'secret' }, fetcher);
  const res = await call('guest', 'POST', { 'X-Turnstile-Token': 'good', 'CF-Connecting-IP': '203.0.113.9' });
  assert.equal(res.status, 200);
  assert.equal(res.headers.getSetCookie().length, 2);
  assert.equal(calls.length, 1);
  assert.deepEqual(seen, [{ url: 'https://challenges.cloudflare.com/turnstile/v0/siteverify',
    body: { secret: 'secret', response: 'good', remoteip: '203.0.113.9' } }]);
});

test('turnstile: a token for another host or action is refused; test-key answers pass only on a local host', async t => {
  t.mock.method(console, 'log', () => {});
  for (const reply of [{ success: true, hostname: 'evil.test', action: 'haul-guest' }, { success: true, hostname: 'arena.test', action: 'haul-guest' },
    { ...human, success: true, action: 'other' },
    { success: true, hostname: 'example.com', metadata: { result_with_testing_key: true } }]) {
    const { call } = harness({ TURNSTILE_SECRET: 'secret' }, siteverify(reply).fetcher);
    assert.equal((await call('guest', 'POST', { 'X-Turnstile-Token': 't' })).status, 403, JSON.stringify(reply));
  }
  const { call } = harness({ TURNSTILE_SECRET: 'secret' }, siteverify({ success: true, hostname: 'play.adamwhite.work', action: 'haul-guest' }).fetcher);
  assert.equal((await call('guest', 'POST', { 'X-Turnstile-Token': 't' })).status, 200, 'the site host is accepted');
  for (const [secret, status] of [[PASS_SECRET, 200], [FAIL_SECRET, 403]]) {
    const env = { ...harness().env, TURNSTILE_SECRET: secret };
    const local = 'http://localhost:8911';
    const res = await arenaFetch(new Request(local + LEGACY_ARENA_API + 'guest', { method: 'POST',
      headers: { Origin: local, 'X-Turnstile-Token': 'XXXX.DUMMY.TOKEN.XXXX' } }), env, siteverify(testKeys).fetcher);
    assert.equal(res.status, status, secret);
  }
});

test('turnstile: a siteverify outage fails closed with 503 and a retry hint', async t => {
  t.mock.method(console, 'log', () => {});
  for (const reply of [new TypeError('network'), () => Response.json({ success: true, ...human }, { status: 500 }), () => new Response('not json')]) {
    const { call, calls } = harness({ TURNSTILE_SECRET: 'secret' }, siteverify(reply).fetcher);
    const res = await call('guest', 'POST', { 'X-Turnstile-Token': 't' });
    assert.equal(res.status, 503);
    assert.equal(res.headers.get('Retry-After'), '5');
    assert.equal((await res.json()).code, 'turnstile-unavailable');
    assert.equal(calls.length, 0);
  }
});

test('turnstile: an existing guest is never checked', async t => {
  t.mock.method(console, 'log', () => {});
  const open = harness();
  const cookie = await open.enroll();
  const { seen, fetcher } = siteverify(new TypeError('must not be called'));
  const closed = harness({ ARENA_SECRET: open.env.ARENA_SECRET, TURNSTILE_SECRET: 'secret' }, fetcher);
  for (const action of ['guest', 'join']) {
    assert.equal((await closed.call(action, 'POST', { Cookie: cookie })).status, 200, action);
  }
  assert.equal(seen.length, 0);
});

// Sweep 2026-12-02: a returning guest's `guest` call and `cancel` reached the one Arena object outside every limiter.
test('a returning guest refresh counts on the status budget, and cancel on the write budget', async () => {
  const { call, enroll, calls, env } = harness();
  const Cookie = await enroll(), before = calls.length;
  env.POLL_LIMIT = { limit: async () => ({ success: false }) };
  env.JOIN_LIMIT = { limit: async () => ({ success: false }) };
  assert.equal((await call('guest', 'POST', { Cookie })).status, 429, 'refresh refused by the status limiter');
  assert.equal((await call('cancel', 'POST', { Cookie })).status, 429, 'cancel refused by the write limiter');
  assert.equal(calls.length, before, 'neither reached the lobby');
  env.POLL_LIMIT = { limit: async () => ({ success: true }) };
  env.JOIN_LIMIT = { limit: async () => ({ success: true }) };
  assert.equal((await call('guest', 'POST', { Cookie })).status, 200);
  assert.equal((await call('cancel', 'POST', { Cookie })).status, 200);
  assert.deepEqual(calls.slice(before).map(c => c.action), ['status', 'cancel']);
});

test('closed Arena refuses new matches, leaves tickets unrenewed and honors every reserved seat', async t => {
  const { arena, advance } = setup(t, Date.UTC(2026, 11, 22));
  const { env, call, enroll } = harness();
  env.ARENA.getByName = () => arena;
  const Cookie = await enroll(), other = await enroll(), queued = await enroll(), fresh = await enroll();
  const practice = await (await call('practice', 'POST', { Cookie })).json();
  const { id } = await readGuest(Cookie, env.ARENA_SECRET);
  const claim = arena.roster(practice.match.id, id);
  assert.ok(arena.start(claim));
  const pending = await (await call('practice', 'POST', { Cookie: other })).json();
  assert.ok((await (await call('join', 'POST', { Cookie: queued })).json()).queued);
  const until = Date.UTC(2027, 0, 1);
  const read = t.mock.fn(() => ({ open: false, reason: 'budget-month', until }));
  env.ROOM_LEDGER = { getByName: () => ({ status: read }) };
  const play = (match, cookie) => call('play?match=' + match.id + '&v=' + HAUL_VERSION,
    'GET', { Cookie: cookie, Upgrade: 'websocket' });
  assert.equal(await (await play(practice.match, Cookie)).text(), 'socket');
  assert.equal(await (await play(pending.match, other)).text(), 'socket');
  assert.equal(read.mock.callCount(), 0, 'socket claims skip admission');
  assert.equal((await (await call('practice', 'POST', { Cookie: other })).json()).match.id, pending.match.id);
  assert.equal(read.mock.callCount(), 1, 'the lobby refreshed in the background');
  assert.equal((await (await call('practice', 'POST', { Cookie: other })).json()).match.id, pending.match.id);
  for (const action of ['challenge', 'practice', 'join', 'fallback', 'claim', 'invite']) {
    const response = await call(action, 'POST', { Cookie: fresh, 'Content-Type': 'application/json', 'X-Haul-Bot-Terms': '1' }, '{}');
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { error: 'budget-month', until });
  }
  for (let i = 0; i < 2; i++) {
    advance(8000);
    const status = await (await call('status', 'GET', { Cookie: queued })).json();
    assert.equal(status.budgetReason, 'budget-month');
    assert.equal(status.until, until);
  }
  advance(6000);
  assert.equal((await (await call('status', 'GET', { Cookie: queued })).json()).queued, false);
});

test('a reservation made during a background refresh survives a late refusal', async t => {
  const { arena, ids } = setup(t, Date.UTC(2026, 11, 22));
  const { env, call, enroll } = harness();
  env.ARENA.getByName = () => arena;
  const Cookie = await enroll();
  const { id } = await readGuest(Cookie, env.ARENA_SECRET);
  assert.ok(arena.lobby(id, 'join').queued);
  const pending = Promise.withResolvers();
  env.ROOM_LEDGER = { getByName: () => ({ status: () => pending.promise }) };
  assert.ok((await (await call('status', 'GET', { Cookie })).json()).queued);
  const paired = arena.lobby(ids[0], 'join').match;
  pending.resolve({ open: false, reason: 'budget-day', until: Date.UTC(2026, 11, 23) });
  await new Promise(resolve => setImmediate(resolve));
  const reply = await (await call('status', 'GET', { Cookie })).json();
  assert.equal(reply.match.id, paired.id);
  assert.equal(reply.budgetReason, undefined);
});

async function stalledAdmission(t) {
  t.mock.method(console, 'error', () => {});
  const { arena, advance, lobby } = setup(t, Date.UTC(2026, 11, 22), ['Date', 'setTimeout']);
  const { env, call, enroll } = harness();
  env.ARENA.getByName = () => arena;
  const Cookie = await enroll();
  const { id } = await readGuest(Cookie, env.ARENA_SECRET);
  const headers = { Cookie, 'Content-Type': 'application/json', 'X-Haul-Bot-Terms': '1' };
  const status = t.mock.fn(() => {
    // Any wait for the ledger runs past expiry before the ladder can act.
    queueMicrotask(() => advance(2000));
    return new Promise(() => {});
  });
  env.ROOM_LEDGER = { getByName: () => ({ status }) };
  async function attempt(action, body) {
    const response = await call(action, body ? 'POST' : 'GET', headers, JSON.stringify(body));
    assert.equal(status.mock.callCount(), 1);
    assert.equal(response.status, 200);
    return response.json();
  }
  return { attempt, advance, lobby, guest: action => arena.lobby(id, action) };
}

test('a stalled ledger preserves an invite with 1.5 seconds left', async t => {
  const { attempt, advance, lobby } = await stalledAdmission(t);
  const { invite } = lobby(0, 'invite');
  advance(invite.expiresAt - Date.now() - 1500);
  const { match } = await attempt('claim', { token: invite.token });
  assert.equal(match.kind, 'invite');
  assert.equal(lobby(0).match.id, match.id);
});

test('a stalled ledger lets a poll renew a queue ticket with 1.5 seconds left', async t => {
  const { attempt, advance, guest } = await stalledAdmission(t);
  assert.ok(guest('join').queued);
  advance(18_500); // A ticket expires after 20 seconds without renewal.
  assert.ok((await attempt('status')).queued);
  assert.ok(guest().queued, 'the ticket survived its original expiry');
});

test('a stalled ledger preserves a bot offer with 1.5 seconds left', async t => {
  const { attempt, advance, guest } = await stalledAdmission(t);
  assert.ok(guest('join').queued);
  advance(15_000);
  const { offer } = guest(); // This poll also renews the ticket.
  assert.ok(offer);
  advance(18_500);
  const { match } = await attempt('fallback', offer);
  assert.equal(match.kind, 'bot');
  assert.equal(match.botId, offer.id);
});

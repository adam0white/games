// The account Worker (games bead lab-72tc), run in Node against the real migration in an in-memory SQLite, with the real
// WebAuthn verification and a software passkey (authenticator.mjs). Written from the spec before the Worker.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { handle, sweep, MAX_BODY, MAX_GROUPS, MAX_TOTAL, MAX_NEW_PER_HOUR, MAX_NEW_PER_ADDRESS, SITE_MAX, CONFIRM_MS, TRANSPORTS } from '../src/core.mjs';
import { Authenticator, ORIGIN } from './authenticator.mjs';

const TABLES = ['accounts', 'credentials', 'sessions', 'challenges', 'groups'];

// In-memory D1 with the real migration, and rate limiters that say yes until told otherwise.
function fakeEnv(extra = {}) {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(readFileSync(new URL('../migrations/0001_init.sql', import.meta.url), 'utf8'));
  const prepare = (sql, args = []) => ({
    bind: (...next) => prepare(sql, next),
    first: async () => sqlite.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: sqlite.prepare(sql).all(...args) }),
    run: async () => { const s = sqlite.prepare(sql); if (/\bRETURNING\b/i.test(sql)) { const rows = s.all(...args); return { results: rows, meta: { changes: rows.length } }; } const info = s.run(...args); return { results: [], meta: { changes: Number(info.changes) } }; },
  });
  const limiter = () => { const l = { asked: [], allow: true, limit: async ({ key }) => { l.asked.push(key); return { success: l.allow }; } }; return l; };
  return {
    sqlite,
    DB: { prepare, batch: async statements => { sqlite.exec('BEGIN'); try { const out = []; for (const s of statements) out.push(await s.run()); sqlite.exec('COMMIT'); return out; } catch (e) { sqlite.exec('ROLLBACK'); throw e; } } },
    CREATE_LIMIT: limiter(), SIGNIN_LIMIT: limiter(), WRITE_LIMIT: limiter(),
    ...extra,
  };
}
const count = (env, table, where = '') => env.sqlite.prepare(`SELECT COUNT(*) AS n FROM "${table}" ${where}`).get().n;

let clock = Date.parse('2026-12-10T12:00:00Z');
const now = () => clock;
// A request as the account page sends it: JSON, the site's Origin, the cookie when there is one.
function call(env, path, { method = 'POST', body, cookie, account, origin = ORIGIN, type = 'application/json', raw, ip = '203.0.113.7' } = {}) {
  const headers = { 'CF-Connecting-IP': ip };
  if (account) headers['X-Account'] = account;
  if (origin !== null) headers.Origin = origin;
  if (cookie) headers.Cookie = cookie;
  if (body !== undefined || raw !== undefined) headers['Content-Type'] = type;
  return handle(new Request(`https://pocketpicnic.party/account-api/${path}`, { method, headers, body: raw ?? (body === undefined ? undefined : JSON.stringify(body)) }), env, { now });
}
const cookieOf = response => /^(__Host-acct=[^;]*)/.exec(response.headers.get('Set-Cookie') ?? '')?.[1] ?? null;

async function register(env, passkey = new Authenticator(), opts = {}) {
  const start = await call(env, 'register/options', { body: {} });
  assert.equal(start.status, 200);
  assert.equal(start.headers.get('Set-Cookie'), null, 'no cookie before a verified passkey');
  const { id, options } = await start.json();
  const done = await call(env, 'register/verify', { body: { id, response: passkey.create(options, opts) } });
  return { done, cookie: cookieOf(done), passkey, id, options };
}
async function signIn(env, passkey, getOpts = {}, callOpts = {}) {
  const start = await call(env, 'signin/options', { body: {}, ...callOpts });
  const { id, options } = await start.json();
  const done = await call(env, 'signin/verify', { body: { id, response: passkey.get(options, getOpts) }, ...callOpts });
  return { done, cookie: cookieOf(done), id, options };
}
const put = (env, cookie, slug, base, body) => call(env, `group/${slug}`, { method: 'PUT', cookie, body: { base, body } });

test('one manual Exile copy is private to this account, versioned across removal and outside ordinary sync', async () => {
  const env = fakeEnv(), { cookie } = await register(env), other = await register(env);
  const state = async () => (await call(env, 'state', { method: 'GET', cookie })).json();
  const { account } = await state();
  const copy = (method, base, body, opts) => call(env, 'household', {
    method, account, cookie, body: method === 'GET' ? undefined : { base, body }, ...opts,
  });
  const current = async () => (await copy('GET')).json();
  assert.equal((await copy('GET', null, null, { cookie: null })).status, 401);
  assert.equal((await current()).version, 0);
  assert.equal((await copy('PUT', 0, 'zFIRST')).status, 200);
  for (const method of ['GET', 'PUT', 'DELETE']) {
    for (const opts of [{ account: null }, { cookie: other.cookie }])
      assert.equal((await copy(method, 1, 'zOTHER', opts)).status, 409);
  }
  assert.equal((await copy('PUT', 0, 'zSTALE')).status, 409);
  assert.equal((await copy('PUT', 1, 'zSECOND')).status, 200);
  assert.equal((await current()).body, 'zSECOND');
  assert.equal((await state()).householdVersion, 2);
  assert.deepEqual((await state()).groups, []);
  assert.equal((await call(env, 'reset', { cookie, body: { slugs: ['exile'] } })).status, 200);
  assert.equal((await call(env, 'reset', { cookie, body: { slugs: ['@exile'] } })).status, 400);
  assert.equal((await call(env, 'group/@exile', { method: 'GET', cookie })).status, 400);
  assert.equal((await copy('DELETE', 1)).status, 409);
  assert.equal((await current()).body, 'zSECOND');
  assert.equal((await copy('DELETE', 2)).status, 200);
  assert.equal(env.sqlite.prepare('SELECT bytes FROM stored').get().bytes, 0, 'both bodies erased');
  assert.equal(env.sqlite.prepare('SELECT updated_at FROM "groups"').get().updated_at, 0);
  assert.equal((await current()).version, 3);
  assert.equal((await copy('PUT', 0, 'zSTALE')).status, 409);
  assert.equal((await copy('PUT', 3, 'zTHIRD')).status, 200);
  assert.equal((await call(env, 'delete', { cookie, body: {} })).status, 200);
  assert.equal(count(env, 'groups'), 0);
  assert.equal(count(env, 'accounts'), 1);
});

test('manual copies share the existing write limits, site and account quotas', async () => {
  const env = fakeEnv(), { cookie } = await register(env);
  const { account } = await (await call(env, 'state', { method: 'GET', cookie })).json();
  const copy = (method, base, body, opts) => call(env, 'household', { method, account, cookie, body: { base, body }, ...opts });
  const large = 'z' + 'a'.repeat(MAX_BODY - 1);
  assert.equal((await copy('PUT', 0, large + 'A')).status, 413);
  assert.equal((await copy('PUT', 0, 'zA', { origin: null })).status, 403);
  env.sqlite.prepare('UPDATE stored SET bytes = ? WHERE id = 1').run(SITE_MAX);
  assert.equal((await copy('PUT', 0, 'zA')).status, 413);
  env.sqlite.prepare('UPDATE stored SET bytes = 0 WHERE id = 1').run();
  assert.equal((await copy('PUT', 0, large)).status, 200);
  for (let i = 1; i < MAX_TOTAL / MAX_BODY; i++)
    assert.equal((await put(env, cookie, 'game' + i, 0, large)).status, 200);
  assert.equal((await put(env, cookie, 'new', 0, 'zAA')).status, 413);
  assert.equal((await copy('PUT', 1, 'zB')).status, 200);
  assert.equal((await put(env, cookie, 'new', 0, 'zAA')).status, 200);
  assert.equal((await copy('PUT', 2, large)).status, 413);
  const stored = await call(env, 'household', { method: 'GET', cookie, account });
  assert.equal((await stored.json()).body, 'zB');
  env.WRITE_LIMIT.allow = false;
  for (const method of ['PUT', 'DELETE']) {
    const n = env.WRITE_LIMIT.asked.length;
    assert.equal((await copy(method, 2, 'zC', { raw: '{' })).status, 429);
    assert.equal(env.WRITE_LIMIT.asked.length, n + 2);
  }
});

test('register: discoverable passkey, fixed name, a hardened cookie only after verification, state and groups', async () => {
  const env = fakeEnv();
  const { done, cookie, options } = await register(env);
  assert.equal(done.status, 200);
  assert.equal(options.rp.id, 'pocketpicnic.party');
  assert.equal(options.authenticatorSelection.residentKey, 'required');
  assert.equal(options.authenticatorSelection.requireResidentKey, true);
  assert.equal(options.authenticatorSelection.userVerification, 'preferred');
  assert.match(options.user.name, /^Pocket Picnic Party player [A-Za-z0-9]{4}$/);
  assert.equal(options.user.displayName, options.user.name);
  const set = done.headers.get('Set-Cookie');
  for (const part of ['HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/', `Max-Age=${90 * 86400}`]) assert.ok(set.includes(part), part);
  assert.match(cookie, /^__Host-acct=[A-Za-z0-9_-]{43}$/);
  // Only the hash of the token is stored.
  const token = cookie.split('=')[1];
  assert.equal(count(env, 'sessions', `WHERE token_hash = '${token}'`), 0);
  assert.equal(count(env, 'sessions'), 1);
  const state = await (await call(env, 'state', { method: 'GET', cookie })).json();
  assert.deepEqual(state.groups, []);
  assert.equal(state.passkeys, 1);
  assert.equal((await put(env, cookie, 'lantern', 0, 'zAAAA')).status, 200);
  assert.equal((await put(env, cookie, 'site', 0, 'zBBBB')).status, 200);
  const after = await (await call(env, 'state', { method: 'GET', cookie })).json();
  assert.deepEqual(after.groups.map(g => [g.slug, g.version]), [['lantern', 1], ['site', 1]]);
  const got = await (await call(env, 'group/lantern', { method: 'GET', cookie })).json();
  assert.equal(got.body, 'zAAAA'); assert.equal(got.version, 1);
  assert.equal((await call(env, 'group/vine', { method: 'GET', cookie })).status, 404);
});

test('a replayed, expired or wrong-kind challenge is refused', async () => {
  const env = fakeEnv();
  const passkey = new Authenticator();
  const start = await (await call(env, 'register/options', { body: {} })).json();
  const response = passkey.create(start.options);
  assert.equal((await call(env, 'register/verify', { body: { id: start.id, response } })).status, 200);
  const again = await call(env, 'register/verify', { body: { id: start.id, response } });
  assert.equal(again.status, 400, 'a used registration challenge');
  assert.equal(count(env, 'accounts'), 1);
  // Sign-in: the same assertion twice.
  const s = await (await call(env, 'signin/options', { body: {} })).json();
  const assertion = passkey.get(s.options);
  assert.equal((await call(env, 'signin/verify', { body: { id: s.id, response: assertion } })).status, 200);
  assert.equal((await call(env, 'signin/verify', { body: { id: s.id, response: assertion } })).status, 400, 'a used sign-in challenge');
  // A sign-in challenge offered to registration, and the other way round.
  const s2 = await (await call(env, 'signin/options', { body: {} })).json();
  assert.equal((await call(env, 'register/verify', { body: { id: s2.id, response: new Authenticator().create({ challenge: s2.options.challenge, rp: { id: 'pocketpicnic.party' } }) } })).status, 400);
  const r2 = await (await call(env, 'register/options', { body: {} })).json();
  assert.equal((await call(env, 'signin/verify', { body: { id: r2.id, response: passkey.get({ challenge: r2.options.challenge }) } })).status, 400);
  // Five minutes and a second later.
  const s3 = await (await call(env, 'signin/options', { body: {} })).json();
  clock += 5 * 60_000 + 1000;
  assert.equal((await call(env, 'signin/verify', { body: { id: s3.id, response: passkey.get(s3.options) } })).status, 400, 'an expired challenge');
  // A response signed for another challenge.
  const s4 = await (await call(env, 'signin/options', { body: {} })).json();
  assert.equal((await call(env, 'signin/verify', { body: { id: s4.id, response: passkey.get(s4.options, { challenge: s2.options.challenge }) } })).status, 401);
});

test('every state-changing request needs JSON and the exact Origin; a cross-site form POST does nothing', async () => {
  const env = fakeEnv();
  const { cookie } = await register(env);
  const cases = [
    { origin: 'https://evil.example' },
    { origin: null },
    { origin: 'https://play.adamwhite.work' }, // accounts live on pocketpicnic.party only
    { origin: 'http://pocketpicnic.party' },
    { origin: 'https://pocketpicnic.party.evil.example' },
    { origin: 'null' },
    { type: 'text/plain' },
    { type: 'application/x-www-form-urlencoded', raw: 'base=0&body=x', origin: 'https://evil.example' },
    { type: 'multipart/form-data; boundary=x', raw: '--x--', origin: 'https://evil.example' },
  ];
  for (const opts of cases) {
    for (const [path, method] of [['register/options', 'POST'], ['signin/options', 'POST'], ['signout', 'POST'], ['delete', 'POST'], ['group/lantern', 'PUT'], ['passkey/options', 'POST']]) {
      const response = await call(env, path, { method, cookie, body: { base: 0, body: 'zX' }, ...opts });
      assert.equal(response.status, 403, `${method} ${path} ${JSON.stringify(opts)}`);
    }
  }
  assert.equal(count(env, 'groups'), 0);
  assert.equal(count(env, 'sessions'), 1, 'the session survived');
  assert.equal(count(env, 'challenges'), 1, 'only the registration challenge was made');
  // A passkey made on another origin, sent with the right header, fails verification.
  const start = await (await call(env, 'register/options', { body: {} })).json();
  assert.equal((await call(env, 'register/verify', { body: { id: start.id, response: new Authenticator().create(start.options, { origin: 'https://evil.example' }) } })).status, 400);
  const rp = await (await call(env, 'register/options', { body: {} })).json();
  assert.equal((await call(env, 'register/verify', { body: { id: rp.id, response: new Authenticator().create(rp.options, { rpId: 'evil.example' }) } })).status, 400);
  assert.equal(count(env, 'accounts'), 1);
});

test('one session cannot read or write another account\'s groups', async () => {
  const env = fakeEnv();
  const a = await register(env), b = await register(env);
  assert.equal((await put(env, b.cookie, 'lantern', 0, 'zBEE')).status, 200);
  assert.equal((await call(env, 'group/lantern', { method: 'GET', cookie: a.cookie })).status, 404, 'A sees no lantern group');
  assert.equal((await put(env, a.cookie, 'lantern', 1, 'zAAA')).status, 409, 'A\'s write is against A\'s own (missing) row');
  assert.equal((await put(env, a.cookie, 'lantern', 0, 'zAAA')).status, 200);
  const bRow = env.sqlite.prepare('SELECT body, version FROM "groups" WHERE body = ?').get('zBEE');
  assert.deepEqual({ ...bRow }, { body: 'zBEE', version: 1 });
  assert.equal((await (await call(env, 'group/lantern', { method: 'GET', cookie: b.cookie })).json()).body, 'zBEE');
  assert.deepEqual((await (await call(env, 'state', { method: 'GET', cookie: a.cookie })).json()).groups.map(g => g.slug), ['lantern']);
  // No session, a made-up token, a malformed cookie.
  for (const cookie of [undefined, '__Host-acct=' + 'A'.repeat(43), '__Host-acct=../../x', 'acct=' + a.cookie.split('=')[1]]) {
    assert.equal((await call(env, 'state', { method: 'GET', cookie })).status, 401, String(cookie));
    assert.equal((await put(env, cookie, 'lantern', 1, 'zZZ')).status, 401, String(cookie));
  }
});

test('an expired session is refused and removed', async () => {
  const env = fakeEnv();
  const { cookie } = await register(env);
  clock += 90 * 86400_000 + 1000;
  assert.equal((await call(env, 'state', { method: 'GET', cookie })).status, 401);
  assert.equal(count(env, 'sessions'), 0);
});

test('bodies over the cap, bad slugs, too many groups and bad versions are refused', async () => {
  const env = fakeEnv();
  const { cookie } = await register(env);
  const big = 'z' + 'A'.repeat(MAX_BODY);
  const over = await put(env, cookie, 'exile', 0, big);
  assert.equal(over.status, 413);
  assert.equal((await over.json()).error, 'too large');
  assert.equal((await put(env, cookie, 'exile', 0, 'z' + 'A'.repeat(MAX_BODY - 1))).status, 200, 'exactly the cap is kept');
  for (const slug of ['Lantern', 'lan_tern', 'a'.repeat(41), '%2e%2e', 'lantern%2Fx', '', 'lantern/x']) assert.notEqual((await put(env, cookie, slug, 0, 'zA')).status, 200, slug);
  assert.equal((await put(env, cookie, 'Lantern', 0, 'zA')).status, 400);
  assert.equal((await put(env, cookie, 'a'.repeat(40), 0, 'zA')).status, 200);
  for (const base of [-1, 1.5, '1', null]) assert.equal((await put(env, cookie, 'vine', base, 'zA')).status, 400, String(base));
  for (const body of ['', 'xAAA', 'z+/=', 7, null]) assert.equal((await put(env, cookie, 'vine', 0, body)).status, 400, String(body));
  for (let i = count(env, 'groups'); i < MAX_GROUPS; i++) assert.equal((await put(env, cookie, `g${i}`, 0, 'zA')).status, 200);
  const extra = await put(env, cookie, 'one-too-many', 0, 'zA');
  assert.equal(extra.status, 409);
  assert.equal((await extra.json()).error, 'too many groups');
  assert.equal(count(env, 'groups'), MAX_GROUPS);
});

test('a write against an old version gets 409 with the current one; the previous body is kept', async () => {
  const env = fakeEnv();
  const { cookie } = await register(env);
  assert.equal((await put(env, cookie, 'vine', 0, 'zONE')).status, 200);
  const two = await put(env, cookie, 'vine', 1, 'zTWO');
  assert.deepEqual(await two.json(), { ok: true, version: 2 });
  for (const base of [0, 1, 3]) {
    const conflict = await put(env, cookie, 'vine', base, 'zLOST');
    assert.equal(conflict.status, 409, String(base));
    assert.equal((await conflict.json()).version, 2);
  }
  const row = env.sqlite.prepare('SELECT body, prev_body, version FROM "groups"').get();
  assert.deepEqual({ ...row }, { body: 'zTWO', prev_body: 'zONE', version: 2 });
});

test('sign-out ends the session and clears the cookie; sign-in rotates the token', async () => {
  const env = fakeEnv();
  const { cookie, passkey } = await register(env);
  const again = await signIn(env, passkey, {}, { cookie });
  assert.equal(again.done.status, 200);
  assert.notEqual(again.cookie, cookie, 'a new token');
  assert.equal((await call(env, 'state', { method: 'GET', cookie })).status, 401, 'the old token ended with the sign-in');
  const out = await call(env, 'signout', { body: {}, cookie: again.cookie });
  assert.equal(out.status, 200);
  assert.match(out.headers.get('Set-Cookie'), /^__Host-acct=; .*Max-Age=0/);
  assert.equal((await call(env, 'state', { method: 'GET', cookie: again.cookie })).status, 401);
  assert.equal(count(env, 'sessions'), 0);
  assert.equal(count(env, 'accounts'), 1, 'signing out deletes nothing else');
});

test('delete removes every row of the account in every table, and nothing of another account', async () => {
  const env = fakeEnv();
  const keep = await register(env);
  await put(env, keep.cookie, 'lantern', 0, 'zKEEP');
  const gone = await register(env);
  await put(env, gone.cookie, 'lantern', 0, 'zGONE'); await put(env, gone.cookie, 'site', 0, 'zGONE');
  // A second passkey and an open challenge for it.
  const add = await (await call(env, 'passkey/options', { body: {}, cookie: gone.cookie })).json();
  assert.equal((await call(env, 'passkey/verify', { body: { id: add.id, response: gone.passkey.create(add.options) }, cookie: gone.cookie })).status, 200);
  await call(env, 'passkey/options', { body: {}, cookie: gone.cookie });
  const response = await call(env, 'delete', { body: {}, cookie: gone.cookie });
  assert.equal(response.status, 200);
  assert.match(response.headers.get('Set-Cookie'), /Max-Age=0/);
  const kept = env.sqlite.prepare('SELECT id FROM accounts').get().id;
  for (const table of TABLES) {
    const column = table === 'accounts' ? 'id' : 'account_id';
    assert.equal(count(env, table, `WHERE ${column} IS NOT NULL AND ${column} != '${kept}'`), 0, `${table} has no row of the deleted account`);
  }
  // What is left is the other account's: its account, passkey, session, registration challenge and group.
  assert.deepEqual(Object.fromEntries(TABLES.map(t => [t, count(env, t)])), { accounts: 1, credentials: 1, sessions: 1, challenges: 1, groups: 1 });
  assert.equal((await (await call(env, 'group/lantern', { method: 'GET', cookie: keep.cookie })).json()).body, 'zKEEP');
  assert.equal((await call(env, 'state', { method: 'GET', cookie: gone.cookie })).status, 401);
  assert.equal((await signIn(env, gone.passkey)).done.status, 401, 'the passkey no longer opens anything');
});

test('a signature counter that goes backwards is refused and the stored counter stays', async () => {
  const env = fakeEnv();
  const { passkey } = await register(env);
  assert.equal((await signIn(env, passkey, { counter: 5 })).done.status, 200);
  assert.equal(env.sqlite.prepare('SELECT counter FROM credentials').get().counter, 5);
  for (const counter of [5, 4]) assert.equal((await signIn(env, passkey, { counter })).done.status, 401, String(counter));
  assert.equal(env.sqlite.prepare('SELECT counter FROM credentials').get().counter, 5);
  assert.equal((await signIn(env, passkey, { counter: 6 })).done.status, 200);
  // A passkey that always sends 0 (Apple's, Google's) keeps working.
  const zero = await register(env);
  for (let i = 0; i < 3; i++) assert.equal((await signIn(env, zero.passkey, { counter: 0 })).done.status, 200);
});

test('account creation and sign-in attempts are rate limited per address (an IPv6 /64 counts as one)', async () => {
  const env = fakeEnv();
  const { passkey } = await register(env);
  // Options (both ceremonies) count on SIGNIN_LIMIT under options:, a new account on CREATE_LIMIT, a sign-in under signin:.
  env.SIGNIN_LIMIT.allow = false;
  assert.equal((await call(env, 'register/options', { body: {} })).status, 429);
  assert.equal((await call(env, 'signin/options', { body: {} })).status, 429);
  env.SIGNIN_LIMIT.allow = true;
  const r = await (await call(env, 'register/options', { body: {} })).json();
  env.CREATE_LIMIT.allow = false;
  assert.equal((await call(env, 'register/verify', { body: { id: r.id, response: new Authenticator().create(r.options) } })).status, 429);
  const s = await (await call(env, 'signin/options', { body: {} })).json();
  env.SIGNIN_LIMIT.allow = false;
  assert.equal((await call(env, 'signin/verify', { body: { id: s.id, response: passkey.get(s.options) } })).status, 429);
  env.SIGNIN_LIMIT.allow = true;
  await call(env, 'signin/options', { body: {}, ip: '2001:db8:1:2:aaaa::1' });
  await call(env, 'signin/options', { body: {}, ip: '2001:db8:1:2:bbbb::9' });
  const keys = env.SIGNIN_LIMIT.asked.slice(-2);
  assert.equal(keys[0], keys[1]);
  assert.ok(env.CREATE_LIMIT.asked.every(k => k.startsWith('create:')));
  assert.ok(env.SIGNIN_LIMIT.asked.every(k => k.startsWith('options:') || k.startsWith('signin:')));
  assert.equal(count(env, 'accounts'), 1);
  // The limit is asked before the body is read: a refused request with a body that is not JSON is a 429, not a 400.
  env.SIGNIN_LIMIT.allow = false;
  assert.equal((await call(env, 'signin/verify', { raw: '{not json' })).status, 429);
});

test('a second passkey: only while signed in, bound to that account, and it signs in to the same account', async () => {
  const env = fakeEnv();
  const { cookie, passkey } = await register(env);
  assert.equal((await call(env, 'passkey/options', { body: {} })).status, 401);
  const add = await (await call(env, 'passkey/options', { body: {}, cookie })).json();
  assert.equal(add.options.excludeCredentials.length, 1);
  const other = await register(env);
  // Another account's session cannot finish this account's ceremony.
  assert.equal((await call(env, 'passkey/verify', { body: { id: add.id, response: new Authenticator().create(add.options) }, cookie: other.cookie })).status, 400);
  const second = new Authenticator();
  const add2 = await (await call(env, 'passkey/options', { body: {}, cookie })).json();
  assert.equal((await call(env, 'passkey/verify', { body: { id: add2.id, response: second.create(add2.options) }, cookie })).status, 200);
  assert.equal((await (await call(env, 'state', { method: 'GET', cookie })).json()).passkeys, 2);
  await put(env, cookie, 'vine', 0, 'zMINE');
  const viaSecond = await signIn(env, second);
  assert.equal((await (await call(env, 'group/vine', { method: 'GET', cookie: viaSecond.cookie })).json()).body, 'zMINE');
  assert.ok(passkey);
});

test('nothing it logs holds a body, token, credential id or account id', async () => {
  const env = fakeEnv();
  const logged = [];
  const saved = { log: console.log, error: console.error, warn: console.warn, info: console.info };
  for (const k of Object.keys(saved)) console[k] = (...a) => logged.push(a.map(x => (x instanceof Error ? `${x.message} ${x.stack}` : typeof x === 'string' ? x : JSON.stringify(x))).join(' '));
  try {
    const { cookie, passkey } = await register(env);
    await put(env, cookie, 'vine', 0, 'zSECRETBODY');
    await signIn(env, passkey, { counter: 0 });
    // A failing database makes the Worker report the error.
    const broken = { ...env, DB: { prepare: () => { throw new Error('database down'); }, batch: () => { throw new Error('database down'); } } };
    assert.equal((await call(broken, 'state', { method: 'GET', cookie })).status, 500);
    const secrets = [cookie.split('=')[1], passkey.credentials[0].id, env.sqlite.prepare('SELECT id FROM accounts').get().id, 'SECRETBODY'];
    assert.ok(logged.length >= 1, 'the failure was reported');
    for (const line of logged) for (const secret of secrets) assert.ok(!line.includes(secret), `logged: ${line}`);
  } finally { Object.assign(console, saved); }
});

test('a localhost origin works only under the dev variable, with the localhost RP ID', async () => {
  const dev = 'http://localhost:8790';
  const env = fakeEnv();
  assert.equal((await call(env, 'register/options', { body: {}, origin: dev })).status, 403);
  const devEnv = fakeEnv({ DEV_ORIGIN: dev });
  const start = await (await call(devEnv, 'register/options', { body: {}, origin: dev })).json();
  assert.equal(start.options.rp.id, 'localhost');
  const done = await call(devEnv, 'register/verify', { origin: dev, body: { id: start.id, response: new Authenticator().create(start.options, { origin: dev, rpId: 'localhost' }) } });
  assert.equal(done.status, 200);
  // A dev variable that is not a localhost origin is ignored.
  const bad = fakeEnv({ DEV_ORIGIN: 'https://evil.example' });
  assert.equal((await call(bad, 'register/options', { body: {}, origin: 'https://evil.example' })).status, 403);
});

test('the Worker config: one route on pocketpicnic.party, no dev variable, D1 and the three limiters, observability on', () => {
  const text = readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8');
  const patterns = [...text.matchAll(/"pattern"\s*:\s*"([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(patterns, ['pocketpicnic.party/account-api/*']);
  assert.ok(!text.includes('play.adamwhite.work'), 'never on the first host');
  assert.ok(!/DEV_ORIGIN/.test(text.replace(/\/\/.*$/gm, '')), 'the dev origin is never set in the deployed config');
  for (const name of ['"binding": "DB"', '"name": "CREATE_LIMIT"', '"name": "SIGNIN_LIMIT"', '"name": "WRITE_LIMIT"', '"migrations_dir": "./migrations"']) assert.ok(text.includes(name), name);
});

// ---- Review round 2026-12-09 (PR 841). ----

test('writes are limited per account and per address, before the body is read', async () => {
  const env = fakeEnv();
  const { cookie } = await register(env);
  assert.equal((await put(env, cookie, 'vine', 0, 'zA')).status, 200);
  const asked = env.WRITE_LIMIT.asked.slice(-2);
  assert.equal(asked.length, 2);
  assert.ok(asked.some(k => /^write:acct:[a-f0-9]{16}$/.test(k)) && asked.some(k => k.startsWith('write:ip:')), asked.join());
  const id = env.sqlite.prepare('SELECT id FROM accounts').get().id;
  assert.ok(asked.every(k => !k.includes(id)), 'the account id itself is not the key');
  env.WRITE_LIMIT.allow = false;
  assert.equal((await call(env, 'group/vine', { method: 'PUT', cookie, raw: '{not json' })).status, 429);
  assert.equal((await put(env, cookie, 'vine', 1, 'zB')).status, 429);
});

test('an account holds at most MAX_TOTAL bytes, the previous copies included', async () => {
  const env = fakeEnv();
  const { cookie } = await register(env);
  const body = (n, c = 'A') => 'z' + c.repeat(n - 1);
  const stored = () => env.sqlite.prepare('SELECT COALESCE(SUM(length(body) + COALESCE(length(prev_body), 0)), 0) AS n FROM "groups"').get().n;
  // x: a group with a previous copy (1,000 + 1,000).
  assert.equal((await put(env, cookie, 'x', 0, body(1000))).status, 200);
  assert.equal((await put(env, cookie, 'x', 1, body(1000, 'B'))).status, 200);
  let i = 0;
  while (MAX_TOTAL - stored() > MAX_BODY) assert.equal((await put(env, cookie, `g${i++}`, 0, body(MAX_BODY))).status, 200);
  const room = MAX_TOTAL - stored();
  const over = await put(env, cookie, 'last', 0, body(room + 1));
  assert.equal(over.status, 413); assert.equal((await over.json()).error, 'account full');
  assert.equal((await put(env, cookie, 'last', 0, body(room))).status, 200, 'exactly at the cap is kept');
  assert.equal(stored(), MAX_TOTAL);
  // An update counts the body it pushes into prev_body: x replaces 1,000 with 1,000, the same total.
  assert.equal((await put(env, cookie, 'x', 2, body(1000, 'C'))).status, 200);
  assert.equal(env.sqlite.prepare('SELECT length(prev_body) AS n FROM "groups" WHERE slug = \'x\'').get().n, 1000);
  // At the cap an update still works: the previous copy is dropped when keeping it would pass the cap.
  const grow = await put(env, cookie, 'x', 3, body(1500, 'D'));
  assert.equal(grow.status, 200);
  assert.equal(env.sqlite.prepare('SELECT prev_body FROM "groups" WHERE slug = \'x\'').get().prev_body, null);
  assert.ok(stored() <= MAX_TOTAL, String(stored()));
  // Even without a previous copy the new body must fit: x has 1,500 and no prev, so 2,001 more than the room is refused.
  const room2 = MAX_TOTAL - stored();
  const over2 = await put(env, cookie, 'x', 4, body(1500 + room2 + 1, 'E'));
  assert.equal(over2.status, 413); assert.equal((await over2.json()).error, 'account full');
  assert.equal((await put(env, cookie, 'x', 4, body(1500 + room2, 'E'))).status, 200, 'exactly at the cap, without a previous copy');
  assert.equal(stored(), MAX_TOTAL);
});

test('a passkey record keeps only known transports, at most eight, and a credential id of at most 1,023 bytes', async () => {
  const env = fakeEnv();
  const passkey = new Authenticator();
  const start = await (await call(env, 'register/options', { body: {} })).json();
  const response = passkey.create(start.options);
  response.response.transports = ['internal', 'hybrid', 'x'.repeat(5000), 'usb', 'internal', 'nfc', 'ble', 'smart-card', 'cable', 'carrier-pigeon'];
  assert.equal((await call(env, 'register/verify', { body: { id: start.id, response } })).status, 200);
  const stored = JSON.parse(env.sqlite.prepare('SELECT transports FROM credentials').get().transports);
  assert.ok(stored.every(t => TRANSPORTS.includes(t)) && stored.length <= 8 && new Set(stored).size === stored.length, JSON.stringify(stored));
  const long = new Authenticator({ idLength: 1100 });
  const s2 = await (await call(env, 'register/options', { body: {} })).json();
  assert.equal((await call(env, 'register/verify', { body: { id: s2.id, response: long.create(s2.options) } })).status, 400);
  assert.equal(count(env, 'credentials'), 1);
});

test('new accounts are capped per hour for the whole site', async () => {
  const env = fakeEnv();
  const t = clock;
  const insert = env.sqlite.prepare('INSERT INTO accounts (id, created_at) VALUES (?, ?)');
  for (let i = 0; i < MAX_NEW_PER_HOUR; i++) insert.run(`old${i}`, t - 1000);
  const start = await (await call(env, 'register/options', { body: {} })).json();
  const refused = await call(env, 'register/verify', { body: { id: start.id, response: new Authenticator().create(start.options) } });
  assert.equal(refused.status, 429);
  clock += 3600_000;
  assert.equal((await register(env)).done.status, 200, 'an hour later');
});

test('adding a passkey, removing one and deleting the account need this account\'s passkey in the last five minutes', async () => {
  const env = fakeEnv();
  const a = await register(env), b = await register(env);
  // Just registered: the new passkey counts as fresh.
  assert.equal((await call(env, 'passkey/options', { body: {}, cookie: a.cookie })).status, 200);
  clock += CONFIRM_MS + 1000;
  for (const path of ['passkey/options', 'delete']) assert.equal((await call(env, path, { body: {}, cookie: a.cookie })).status, 428, path);
  // Another account's passkey does not confirm this session.
  const c1 = await (await call(env, 'confirm/options', { body: {}, cookie: a.cookie })).json();
  assert.deepEqual(c1.options.allowCredentials.map(x => x.id), [a.passkey.credentials[0].id]);
  assert.equal((await call(env, 'confirm/verify', { body: { id: c1.id, response: b.passkey.get(c1.options) }, cookie: a.cookie })).status, 401);
  assert.equal((await call(env, 'passkey/options', { body: {}, cookie: a.cookie })).status, 428);
  // A confirm challenge cannot be used to sign in, nor a sign-in challenge to confirm.
  const c2 = await (await call(env, 'confirm/options', { body: {}, cookie: a.cookie })).json();
  assert.equal((await call(env, 'signin/verify', { body: { id: c2.id, response: a.passkey.get(c2.options) } })).status, 400);
  // Its own passkey does.
  const c3 = await (await call(env, 'confirm/options', { body: {}, cookie: a.cookie })).json();
  assert.equal((await call(env, 'confirm/verify', { body: { id: c3.id, response: a.passkey.get(c3.options) }, cookie: a.cookie })).status, 200);
  const add = await (await call(env, 'passkey/options', { body: {}, cookie: a.cookie })).json();
  const second = new Authenticator();
  assert.equal((await call(env, 'passkey/verify', { body: { id: add.id, response: second.create(add.options) }, cookie: a.cookie })).status, 200);
  // The list: when each was made, and a reference that is not the credential id.
  const keys = (await (await call(env, 'state', { method: 'GET', cookie: a.cookie })).json()).keys;
  assert.equal(keys.length, 2);
  for (const k of keys) { assert.match(k.ref, /^[a-f0-9]{16}$/); assert.ok(Number.isFinite(k.createdAt)); assert.ok(!a.passkey.credentials[0].id.includes(k.ref) && !second.credentials[0].id.includes(k.ref)); }
  // Two removes at once, of both passkeys: exactly one passes, and the account keeps one.
  const results = await Promise.all(keys.map(k => call(env, 'passkey/remove', { body: { ref: k.ref }, cookie: a.cookie })));
  assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
  // If the one removed opened a.cookie's session, that session ended with it: sign in again with the one left.
  const kept = env.sqlite.prepare('SELECT credential_id FROM credentials WHERE account_id = (SELECT account_id FROM credentials WHERE credential_id = ?) OR account_id = (SELECT account_id FROM credentials WHERE credential_id = ?)').all(a.passkey.credentials[0].id, second.credentials[0].id);
  assert.equal(kept.length, 1);
  const cookie = (await signIn(env, kept[0].credential_id === second.credentials[0].id ? second : a.passkey)).cookie;
  const left = (await (await call(env, 'state', { method: 'GET', cookie })).json()).keys;
  assert.equal(left.length, 1);
  const last = await call(env, 'passkey/remove', { body: { ref: left[0].ref }, cookie });
  assert.equal(last.status, 409); assert.equal((await last.json()).error, 'last passkey');
  assert.equal((await call(env, 'passkey/remove', { body: { ref: 'f'.repeat(16) }, cookie })).status, 404);
  // Stale again: removing and deleting are refused.
  clock += CONFIRM_MS + 1000;
  assert.equal((await call(env, 'passkey/remove', { body: { ref: left[0].ref }, cookie })).status, 428);
  assert.equal(count(env, 'accounts'), 2);
});

test('rows of a deleted account cannot come back: a late passkey, group or session finds no account', async () => {
  const env = fakeEnv();
  const { cookie } = await register(env);
  const add = await (await call(env, 'passkey/options', { body: {}, cookie })).json();
  const id = env.sqlite.prepare('SELECT id FROM accounts').get().id;
  // The delete lands between this request's session check and its insert: simulated by removing the account row only.
  env.sqlite.prepare('DELETE FROM accounts WHERE id = ?').run(id);
  assert.equal((await call(env, 'state', { method: 'GET', cookie })).status, 401, 'a session of a deleted account is no session');
  env.sqlite.prepare('INSERT INTO accounts (id, created_at) VALUES (?, ?)').run(id, clock);
  const realPrepare = env.DB.prepare;
  let armed = true;
  env.DB.prepare = sql => { if (armed && /^INSERT INTO (credentials|"groups")/.test(sql)) { armed = false; env.sqlite.prepare('DELETE FROM accounts WHERE id = ?').run(id); } return realPrepare(sql); };
  await call(env, 'passkey/verify', { body: { id: add.id, response: new Authenticator().create(add.options) }, cookie });
  assert.equal(count(env, 'credentials', `WHERE account_id = '${id}'`), 1, 'only the first passkey');
  env.sqlite.prepare('INSERT INTO accounts (id, created_at) VALUES (?, ?)').run(id, clock);
  armed = true;
  await put(env, cookie, 'vine', 0, 'zA');
  assert.equal(count(env, 'groups'), 0);
});

test('expired sessions and challenges are cleared a few at a time by the ceremonies', async () => {
  const env = fakeEnv();
  const ins = env.sqlite.prepare('INSERT INTO sessions (token_hash, account_id, expires_at, confirmed_at) VALUES (?, ?, ?, 0)');
  for (let i = 0; i < 30; i++) ins.run(`old${i}`, 'gone', clock - 1);
  const ch = env.sqlite.prepare('INSERT INTO challenges (id, challenge, kind, account_id, expires_at) VALUES (?, ?, ?, NULL, ?)');
  for (let i = 0; i < 30; i++) ch.run(`c${i}`, 'x', 'signin', clock - 1);
  await call(env, 'signin/options', { body: {} });
  assert.equal(count(env, 'sessions', `WHERE expires_at <= ${clock}`), 0);
  assert.equal(count(env, 'challenges', `WHERE expires_at <= ${clock}`), 0);
});

// ---- Review round two 2026-12-09 (PR 841). ----

test('the caps: 400,000 characters a body and 2,000,000 an account, the same as the page\'s', () => {
  assert.equal(MAX_BODY, 400_000); assert.equal(MAX_TOTAL, 2_000_000); assert.equal(MAX_NEW_PER_HOUR, 500); assert.equal(MAX_NEW_PER_ADDRESS, 3);
  assert.equal(SITE_MAX, 2_000_000_000);
});

test('one address makes at most three accounts a UTC day, kept as a keyed hash of the day and address that goes the next day', async () => {
  const env = fakeEnv();
  clock = Date.parse('2026-12-11T10:00:00Z');
  for (let i = 0; i < MAX_NEW_PER_ADDRESS; i++) assert.equal((await register(env)).done.status, 200, `account ${i + 1}`);
  const fourth = await register(env);
  assert.equal(fourth.done.status, 429); assert.equal((await fourth.done.json()).error, 'daily limit');
  assert.equal(count(env, 'accounts'), MAX_NEW_PER_ADDRESS);
  // Another address, and the same address's other /64, are counted apart; the same /64 is the same address.
  const other = await call(env, 'register/options', { body: {}, ip: '198.51.100.9' });
  const o = await other.json();
  assert.equal((await call(env, 'register/verify', { ip: '198.51.100.9', body: { id: o.id, response: new Authenticator().create(o.options) } })).status, 200);
  // What is stored: no address, and one value per address for the day.
  const rows = env.sqlite.prepare('SELECT day, who, n FROM made_by ORDER BY n DESC').all();
  assert.deepEqual(rows.map(r => [r.day, r.n]), [['2026-12-11', 3], ['2026-12-11', 1]]);
  for (const r of rows) { assert.match(r.who, /^[a-f0-9]{32}$/); } // 32 hex digits: no dotted address fits. (A substring check for '203' or '198' failed by chance about one run in thirty.)
  assert.equal(count(env, 'day_keys'), 1);
  // The next UTC day: allowed again, and the ceremony's tidy step removed the past day's counts and key.
  clock = Date.parse('2026-12-12T00:00:05Z');
  assert.equal((await register(env)).done.status, 200);
  assert.deepEqual(env.sqlite.prepare('SELECT DISTINCT day FROM made_by').all().map(r => r.day), ['2026-12-12']);
  assert.deepEqual(env.sqlite.prepare('SELECT day FROM day_keys').all().map(r => r.day), ['2026-12-12']);
  // With no ceremony at all the next day, the daily run (wrangler.jsonc triggers) deletes them.
  clock = Date.parse('2026-12-13T00:05:00Z');
  const old = env.sqlite.prepare('INSERT INTO made_by (day, who, n) VALUES (?, ?, 1)');
  for (let i = 0; i < 60; i++) old.run('2026-12-12', `w${i}`);
  await sweep(env, clock);
  assert.equal(count(env, 'made_by'), 0); assert.equal(count(env, 'day_keys'), 0);
  const config = readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8');
  assert.match(config, /"crons": \["5 0 \* \* \*"\]/);
});

test('the site-wide byte ceiling refuses new accounts and new groups, never updates or deletes, and the counter is exact', async () => {
  const env = fakeEnv();
  const { cookie } = await register(env);
  const total = () => env.sqlite.prepare('SELECT bytes FROM stored WHERE id = 1').get().bytes;
  const sum = () => env.sqlite.prepare('SELECT COALESCE(SUM(length(body) + COALESCE(length(prev_body), 0)), 0) AS n FROM "groups"').get().n;
  assert.equal((await put(env, cookie, 'vine', 0, 'zAAAA')).status, 200);
  assert.equal((await put(env, cookie, 'vine', 1, 'zBBBBBB')).status, 200);
  assert.equal((await put(env, cookie, 'site', 0, 'zCC')).status, 200);
  assert.equal(total(), sum()); assert.equal(total(), 5 + 7 + 3);
  // Near the ceiling.
  env.sqlite.prepare('UPDATE stored SET bytes = ? WHERE id = 1').run(SITE_MAX - 4);
  const newGroup = await put(env, cookie, 'lantern', 0, 'zDDDD');
  assert.equal(newGroup.status, 413); assert.equal((await newGroup.json()).error, 'site full');
  assert.equal((await put(env, cookie, 'vine', 2, 'zEEEEEEEEEEEE')).status, 200, 'an update still works');
  const start = await (await call(env, 'register/options', { body: {} })).json();
  const refused = await call(env, 'register/verify', { body: { id: start.id, response: new Authenticator().create(start.options) } });
  assert.equal(refused.status, 503); assert.equal((await refused.json()).error, 'site full');
  assert.equal(count(env, 'accounts'), 1);
  const before = total();
  assert.equal((await call(env, 'delete', { body: {}, cookie })).status, 200, 'a delete still works');
  assert.equal(total(), before - (13 + 7) - 3, 'the delete took its bytes off the counter');
});

test('a session records the passkey that opened it; removing that passkey ends those sessions in the same step', async () => {
  const env = fakeEnv();
  const a = await register(env);
  const add = await (await call(env, 'passkey/options', { body: {}, cookie: a.cookie })).json();
  const second = new Authenticator();
  assert.equal((await call(env, 'passkey/verify', { body: { id: add.id, response: second.create(add.options) }, cookie: a.cookie })).status, 200);
  const viaSecond = await signIn(env, second);
  const viaFirst = await signIn(env, a.passkey, {}, { ip: '198.51.100.20' });
  assert.equal(env.sqlite.prepare('SELECT COUNT(DISTINCT credential_id) AS n FROM sessions WHERE credential_id IS NOT NULL').get().n, 2);
  const keys = (await (await call(env, 'state', { method: 'GET', cookie: a.cookie })).json()).keys;
  const secondRef = keys[1].ref;
  // a.cookie was opened by the first passkey (registration): removing the second ends only viaSecond.
  const gone = await call(env, 'passkey/remove', { body: { ref: secondRef }, cookie: a.cookie });
  assert.equal(gone.status, 200);
  assert.equal((await call(env, 'state', { method: 'GET', cookie: viaSecond.cookie })).status, 401, 'the removed passkey\'s session ended');
  assert.equal((await call(env, 'state', { method: 'GET', cookie: a.cookie })).status, 200);
  assert.equal((await call(env, 'state', { method: 'GET', cookie: viaFirst.cookie })).status, 200);
  // Removing the passkey that opened this very session signs this browser out (it needs two passkeys to remove one).
  const add2 = await (await call(env, 'passkey/options', { body: {}, cookie: a.cookie })).json();
  const third = new Authenticator();
  assert.equal((await call(env, 'passkey/verify', { body: { id: add2.id, response: third.create(add2.options) }, cookie: a.cookie })).status, 200);
  const firstRef = (await (await call(env, 'state', { method: 'GET', cookie: a.cookie })).json()).keys[0].ref;
  const self = await call(env, 'passkey/remove', { body: { ref: firstRef }, cookie: a.cookie });
  assert.equal(self.status, 200); assert.equal((await self.json()).signedOut, true);
  assert.match(self.headers.get('Set-Cookie'), /Max-Age=0/);
  for (const c of [a.cookie, viaFirst.cookie]) assert.equal((await call(env, 'state', { method: 'GET', cookie: c })).status, 401);
  // The last passkey is refused and no session goes with it.
  const viaThird = await signIn(env, third);
  const lastRef = (await (await call(env, 'state', { method: 'GET', cookie: viaThird.cookie })).json()).keys[0].ref;
  assert.equal((await call(env, 'passkey/remove', { body: { ref: lastRef }, cookie: viaThird.cookie })).status, 409);
  assert.equal((await call(env, 'state', { method: 'GET', cookie: viaThird.cookie })).status, 200);
});

test('a confirm or add-passkey ceremony belongs to the session that started it, not only to the account', async () => {
  const env = fakeEnv();
  const a = await register(env);
  const other = await signIn(env, a.passkey);
  for (const kind of ['confirm', 'passkey']) {
    const start = await (await call(env, `${kind}/options`, { body: {}, cookie: a.cookie })).json();
    const response = kind === 'confirm' ? a.passkey.get(start.options) : new Authenticator().create(start.options);
    assert.equal((await call(env, `${kind}/verify`, { body: { id: start.id, response }, cookie: other.cookie })).status, 400, kind);
  }
});

// ---- Review round three 2026-12-10. ----

// A statement hook on the D1 stand-in: after a statement whose SQL matches, `then` runs on the database, as another
// request's statement landing between two of this request's would.
function between(env, match, then) {
  const prepare = env.DB.prepare;
  env.DB.prepare = sql => {
    const wrap = s => ({ ...s, bind: (...a) => wrap(s.bind(...a)), run: async () => { const r = await s.run(); if (match.test(sql)) then(env.sqlite); return r; }, first: async () => { const r = await s.first(); if (match.test(sql)) then(env.sqlite); return r; } });
    return wrap(prepare(sql));
  };
}

test('L1: the day\'s key read in one statement, so a sweep landing just after it cannot turn a verified passkey into a 500', async () => {
  const env = fakeEnv();
  clock = Date.parse('2026-12-14T23:59:59Z');
  // Another request's tidy step (the next UTC day) deletes this day's key right after this request made or found it.
  between(env, /day_keys/i, db => { if (!globalThis.sweeping) { globalThis.sweeping = true; db.exec('DELETE FROM day_keys'); globalThis.sweeping = false; } });
  const r = await register(env);
  assert.equal(r.done.status, 200);
  assert.equal(count(env, 'accounts'), 1);
});

test('L2: an account the hourly cap refuses after the address\'s daily slot was taken gives the slot back', async () => {
  const env = fakeEnv();
  clock = Date.parse('2026-12-15T10:00:00Z');
  // The site fills its hour between this request's own check and its account insert (many addresses at once).
  let filled = false;
  between(env, /INSERT INTO made_by/i, db => {
    if (filled) return; filled = true;
    const ins = db.prepare('INSERT INTO accounts (id, created_at) VALUES (?, ?)');
    for (let i = 0; i < MAX_NEW_PER_HOUR; i++) ins.run(`rush${i}`, clock - 1000);
  });
  const refused = await register(env);
  assert.equal(refused.done.status, 429); assert.equal((await refused.done.json()).error, 'busy');
  assert.equal(env.sqlite.prepare('SELECT COALESCE(SUM(n), 0) AS n FROM made_by').get().n, 0, 'the slot is given back');
  // An hour later the address still has all three of its accounts for the day.
  env.sqlite.exec("DELETE FROM accounts WHERE id LIKE 'rush%'");
  for (let i = 0; i < MAX_NEW_PER_ADDRESS; i++) assert.equal((await register(env)).done.status, 200, `account ${i + 1}`);
});

// 2026-12-10: the page deletes a group whose keys it no longer sends (kit/account.js, account-sync.js disowned).
test('DELETE group: only this account\'s row, only signed in, JSON from the site, write-limited, and a missing row is fine', async () => {
  const env = fakeEnv();
  const a = await register(env), b = await register(env);
  assert.equal((await put(env, a.cookie, 'misc-kit-room', 0, 'zA')).status, 200);
  assert.equal((await put(env, a.cookie, 'misc-kit-room', 1, 'zA2')).status, 200, 'a second write, so the row has a previous copy');
  assert.equal((await put(env, b.cookie, 'misc-kit-room', 0, 'zB')).status, 200);
  const del = (cookie, opts = {}) => call(env, 'group/misc-kit-room', { method: 'DELETE', cookie, body: {}, ...opts });
  assert.equal((await del(undefined)).status, 401);
  assert.equal((await del(a.cookie, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await del(a.cookie, { type: 'text/plain' })).status, 403);
  assert.equal((await call(env, 'group/BAD', { method: 'DELETE', cookie: a.cookie, body: {} })).status, 400);
  env.WRITE_LIMIT.allow = false;
  assert.equal((await del(a.cookie)).status, 429);
  env.WRITE_LIMIT.allow = true;
  assert.equal(count(env, 'groups'), 2);
  const r = await del(a.cookie);
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { ok: true });
  assert.equal(count(env, 'groups'), 1);
  assert.equal(env.sqlite.prepare('SELECT body FROM "groups"').get().body, 'zB', 'B\'s group of the same name stays');
  assert.equal((await call(env, 'group/misc-kit-room', { method: 'GET', cookie: a.cookie })).status, 404);
  assert.equal((await del(a.cookie)).status, 200, 'deleting again is no error');
  // A new group of that name starts again at version 1.
  assert.equal((await (await put(env, a.cookie, 'misc-kit-room', 0, 'zC')).json()).version, 1);
  // Other methods on a group are still refused.
  assert.equal((await call(env, 'group/misc-kit-room', { method: 'PATCH', cookie: a.cookie, body: {} })).status, 405);
});

// A reset on the page (experiments/you/local-saves.js, kit/account.js refuseEarlierUploads): the version moves on, the
// save does not, so an upload built before the reset is refused.
test('POST reset: moves on the versions of this account\'s named groups only and keeps every save', async () => {
  const env = fakeEnv();
  const a = await register(env), b = await register(env);
  for (const { cookie } of [a, b]) { await put(env, cookie, 'lantern', 0, 'zONE'); await put(env, cookie, 'lantern', 1, 'zTWO'); await put(env, cookie, 'vine', 0, 'zVINE'); }
  const rows = () => env.sqlite.prepare('SELECT account_id, slug, version, updated_at, body, prev_body FROM "groups" ORDER BY rowid').all().map(r => ({ ...r }));
  const bytes = () => env.sqlite.prepare('SELECT bytes FROM stored WHERE id = 1').get().bytes;
  const before = rows(), size = bytes(), reset = (cookie, body, opts) => call(env, 'reset', { cookie, body, ...opts });
  assert.equal((await reset(undefined, { slugs: ['lantern'] })).status, 401);
  assert.equal((await reset(a.cookie, { slugs: ['lantern'] }, { origin: 'https://evil.example' })).status, 403);
  for (const slugs of [undefined, [], 'lantern', ['BAD'], [7], Array(MAX_GROUPS + 1).fill('g')]) assert.equal((await reset(a.cookie, { slugs })).status, 400);
  env.WRITE_LIMIT.allow = false; assert.equal((await reset(a.cookie, { slugs: ['lantern'] })).status, 429); env.WRITE_LIMIT.allow = true;
  assert.deepEqual(rows(), before);
  assert.equal((await reset(a.cookie, { slugs: ['lantern', 'nothing-kept'] })).status, 200);
  assert.deepEqual(rows(), before.map((r, i) => (i === 0 ? { ...r, version: 3 } : r)));
  assert.equal(bytes(), size);
  const late = await put(env, a.cookie, 'lantern', 2, 'zLATE');
  assert.equal(late.status, 409);
  assert.equal((await late.json()).version, 3);
  assert.equal((await put(env, a.cookie, 'lantern', 3, 'zNEW')).status, 200);
});

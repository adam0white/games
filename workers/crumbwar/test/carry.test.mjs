import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ARENA_API, LEGACY_ARENA_API, POOL } from '../src/arena-config.mjs';
import { arenaFetch } from '../src/arena-http.mjs';
import { newGuest, readGuest, signCarry } from '../src/arena-identity.mjs';
import { carryArena, continueCarry } from '../public/haul/carry.js';
import { CARRY_PATH, NEW_ORIGIN, OLD_ORIGIN } from '../public/haul/carry-protocol.js';

const secret = 'test-secret', nonce = '89abcdef'.repeat(4), otherNonce = '01234567'.repeat(4);
const issue = ARENA_API + 'carry-issue', legacyIssue = LEGACY_ARENA_API + 'carry-issue';
const redeem = ARENA_API + 'carry-redeem', legacyRedeem = LEGACY_ARENA_API + 'carry-redeem';
const mark = 'kit:move:haul-attempted', pending = 'kit:move:haul-pending';
const hour = 60 * 60 * 1000;
const off = 'hf-lab-recording-off', eventsOff = 'hf-lab-events-off:crumbwar';
const globalCleanup = ['hf-lab-player', 'hf-lab-player-from', 'hf-lab-privacy-override',
  'hf-lab-privacy-override:crumbwar', 'hf-lab-kit-queue'];
const pair = res => res.headers.get('Set-Cookie')?.split(';')[0];
const send = (base, path, body, cookie, env = { ARENA_SECRET: secret }, origin = base) => arenaFetch(new Request(base + path, {
  method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json', ...(cookie && { Cookie: cookie }) }, body: JSON.stringify(body),
}), env);

test('primary and legacy OLD cookies carry the same authenticated guest into the existing NEW ladder', async () => {
  const guest = await newGuest(secret), points = [];
  const env = { ARENA_SECRET: secret, METRICS: { writeDataPoint: p => points.push(p) }, ARENA: { getByName: pool => {
    assert.equal(pool, POOL);
    return { lobby: (id, action) => ({ same: id === guest.id, action }) };
  } } };
  for (const path of [issue, legacyIssue]) {
    const reply = await send(OLD_ORIGIN, path, { nonce }, guest.pair, env);
    assert.equal(reply.status, 200);
    assert.equal(reply.headers.get('Set-Cookie'), null);
    assert.equal(reply.headers.get('Cache-Control'), 'private, no-store');
    const { token } = await reply.json();
    const moved = await send(NEW_ORIGIN, redeem, { nonce, token }, null, env);
    assert.equal(moved.status, 204);
    assert.match(moved.headers.get('Set-Cookie'), /Path=\/haul\/api\/arena\/; HttpOnly; Secure; SameSite=Strict;/);
    assert.doesNotMatch(moved.headers.get('Set-Cookie'), /Domain=/i);
    const status = await arenaFetch(new Request(NEW_ORIGIN + ARENA_API + 'status', { headers: { Cookie: pair(moved) } }), env);
    assert.deepEqual(await status.json(), { same: true, action: 'status' });
  }
  assert.deepEqual(points.map(point => point.blobs), [['issue', 'issued'], ['redeem', 'carried'], ['issue', 'issued'], ['redeem', 'carried']]);
});

test('carry refuses the wrong nonce, expired and altered MACs, altered fields and a cookie in place of a token', async () => {
  const guest = await newGuest(secret), token = await signCarry(secret, guest.id, nonce);
  const [id, expiry, bound, hex] = token.split('.');
  for (const [signature, suppliedNonce, status] of [
    [token, otherNonce, 401], [token, undefined, 400],
    [await signCarry(secret, guest.id, nonce, Date.now() - 60_000), nonce, 401],
    [[id, expiry, bound, (hex[0] === '0' ? '1' : '0') + hex.slice(1)].join('.'), nonce, 401],
    [[id, expiry, otherNonce, hex].join('.'), otherNonce, 401],
    [[crypto.randomUUID(), expiry, bound, hex].join('.'), nonce, 401],
    [guest.pair.split('=')[1], nonce, 401],
  ]) {
    const result = await send(NEW_ORIGIN, redeem, { nonce: suppliedNonce, token: signature });
    assert.equal(result.status, status);
    assert.equal(result.headers.get('Set-Cookie'), null);
  }
  const cookieName = guest.pair.split('=')[0];
  assert.deepEqual(await readGuest(`${cookieName}=${token}`, secret), { invalid: true });
  assert.deepEqual(await readGuest(`${cookieName}=${id}.${expiry}.${hex}`, secret), { invalid: true }, 'even without the nonce field');
  assert.equal((await send(NEW_ORIGIN, redeem, { nonce, token: `${id}.${guest.expiry}.${nonce}.${guest.pair.split('.').at(-1)}` })).status, 401);
});

test('carry keeps an existing NEW guest and cannot mint without an OLD cookie or cross either origin check', async () => {
  const [old, current] = await Promise.all([newGuest(secret), newGuest(secret)]);
  const token = await signCarry(secret, old.id, nonce);
  const kept = await send(NEW_ORIGIN, redeem, { nonce, token }, current.pair);
  assert.equal(kept.status, 204);
  assert.equal(kept.headers.get('Set-Cookie'), null);
  assert.equal((await send(OLD_ORIGIN, issue, { nonce })).status, 204);
  assert.equal((await send(OLD_ORIGIN, issue, { nonce }, current.pair + 'x')).status, 401);
  assert.equal((await send(NEW_ORIGIN, issue, { nonce }, old.pair)).status, 404);
  assert.equal((await send(OLD_ORIGIN, redeem, { nonce, token })).status, 404);
  for (const cookie of [current.pair, null]) {
    const refused = await send(NEW_ORIGIN, legacyRedeem, { nonce, token }, cookie);
    assert.equal(refused.status, 404);
    assert.equal(refused.headers.get('Set-Cookie'), null);
  }
  assert.equal((await send(OLD_ORIGIN, issue, { nonce }, old.pair, undefined, NEW_ORIGIN)).status, 403);
  assert.equal((await send(NEW_ORIGIN, redeem, { nonce, token }, null, undefined, OLD_ORIGIN)).status, 403);
  assert.equal((await arenaFetch(new Request(OLD_ORIGIN + issue), { ARENA_SECRET: secret })).status, 405);
  for (const [base, path, body, cookie] of [[OLD_ORIGIN, issue, { nonce }, old.pair], [NEW_ORIGIN, redeem, { nonce, token }, null]]) {
    const blocked = await send(base, path, body, cookie, { ARENA_SECRET: secret, JOIN_LIMIT: { limit: () => ({ success: false }) } });
    assert.equal(blocked.status, 429);
    assert.equal(blocked.headers.get('Retry-After'), '60');
    const down = await send(base, path, body, cookie, { ARENA_SECRET: secret, JOIN_LIMIT: { limit: () => { throw new Error(); } } });
    assert.equal(down.status, 503);
  }
});

function storage() {
  const entries = new Map();
  return { getItem: key => entries.get(key) ?? null, setItem: (key, value) => entries.set(key, value), removeItem: key => entries.delete(key) };
}

function browser(t, initial) {
  const nav = [], cleaned = [], oldStore = storage(), newStore = storage(), session = storage();
  const win = Object.assign(new EventTarget(), { stop: t.mock.fn() });
  win.top = win;
  const fs = new Map();
  const set = (key, value) => {
    if (!fs.has(key)) fs.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, value });
  };
  const land = (input, state = null) => {
    const url = new URL(input);
    set('location', Object.assign(url, { replace: href => nav.push(href) }));
    set('history', { state, replaceState(state, _, next) {
      this.state = state;
      url.href = new URL(next, url).href;
      cleaned.push(next);
    } });
    set('localStorage', url.origin === OLD_ORIGIN ? oldStore : newStore);
    set('sessionStorage', url.origin === OLD_ORIGIN ? storage() : session);
  };
  t.after(() => { for (const [key, descriptor] of fs) if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key]; });
  set('window', win);
  land(initial);
  return { nav, cleaned, land, newStore, win };
}

test('browser carries the guest and opt-outs once before game startup and goes directly to the whole target', async t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: new Date() });
  const to = '/crumbwar/rush/?lang=tr&src=friend#invite=a%2Bb&mode=rush';
  const { nav, land, cleaned, newStore } = browser(t, NEW_ORIGIN + to);
  for (const key of globalCleanup) newStore.setItem(key, 'existing');
  const guest = await newGuest(secret), calls = [];
  let carried;
  t.mock.method(globalThis, 'fetch', async (path, init) => {
    calls.push({ path, method: init.method, credentials: init.credentials });
    if (init.method === 'HEAD') return new Response(null, { status: 200 });
    const response = await send(location.origin, path, JSON.parse(init.body), path === legacyIssue ? guest.pair : null);
    if (path === redeem) carried = pair(response);
    return response;
  });
  let started = false;
  const bootstrap = carryArena().then(() => { started = true; });
  await Promise.resolve();
  assert.equal(started, false, 'the old identity has priority over lobby initialization');
  assert.equal(new URL(nav[0]).origin, OLD_ORIGIN);
  land(nav[0]);
  localStorage.setItem('haul:finished-casual', '2');
  localStorage.setItem(off, '1');
  localStorage.setItem(eventsOff, '1');
  localStorage.setItem('kit:lang', 'tr');
  await continueCarry({});
  const answer = new URL(nav[1]);
  assert.equal(answer.origin, NEW_ORIGIN);
  assert.equal(answer.search, '');
  assert.match(answer.hash, /&token=[a-f0-9.-]+&/);
  assert.deepEqual([...new URLSearchParams(answer.hash.slice(1)).keys()].sort(), ['eventsOff', 'nonce', 'off', 'to', 'token']);
  land(answer);
  await continueCarry({});
  assert.equal((await readGuest(carried, secret)).id, guest.id);
  assert.equal(nav[2], NEW_ORIGIN + to);
  assert.equal(newStore.getItem('haul:finished-casual'), null);
  assert.equal(newStore.getItem('kit:lang'), null);
  assert.equal(newStore.getItem(off), '1');
  assert.equal(newStore.getItem(eventsOff), '1');
  for (const key of globalCleanup) assert.equal(newStore.getItem(key), null, key);
  assert.deepEqual(cleaned, [CARRY_PATH]);
  assert.deepEqual(calls.map(call => call.path), [OLD_ORIGIN + CARRY_PATH, issue, legacyIssue, redeem]);
  assert.equal(calls[0].credentials, 'omit');
  assert.equal(calls[1].credentials, 'same-origin');
  land(NEW_ORIGIN + to);
  t.mock.timers.tick(1500);
  await bootstrap;
  t.mock.timers.tick(hour);
  await carryArena();
  assert.equal(nav.length, 3, 'no second attempt after landing');
  assert.equal(calls.length, 4, 'a completed carry never retries');
});

test('an unavailable old address leaves the game playable and a crafted answer cannot redeem', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date() });
  const original = NEW_ORIGIN + '/haul/?lang=tr#invite=hello';
  const { nav, land, newStore } = browser(t, original);
  newStore.setItem(mark, '1');
  const start = Date.now();
  const fetch = t.mock.method(globalThis, 'fetch', async () => { throw new Error('unavailable'); });
  await carryArena();
  t.mock.timers.tick(hour - 1);
  await carryArena();
  assert.equal(fetch.mock.callCount(), 1);
  assert.equal(nav.length, 0);
  assert.equal(location.href, original);
  assert.equal(newStore.getItem(mark), String(start));
  t.mock.timers.tick(1);
  await carryArena();
  assert.equal(newStore.getItem(mark), String(start + hour));
  for (const to of ['//other.test/haul/', '/\\other.test/haul/', '/haul/../move/', '/haul/carry/']) {
    land(`${NEW_ORIGIN}${CARRY_PATH}#${new URLSearchParams({ nonce, token: 'stolen', off: '1', eventsOff: '1', to })}`);
    await continueCarry({});
    assert.equal(nav.at(-1), NEW_ORIGIN + '/haul/');
  }
  assert.equal(fetch.mock.callCount(), 2, 'a crafted return never sends a redeem request');
  assert.equal(newStore.getItem(off), null);
  assert.equal(newStore.getItem(eventsOff), null);
});

test('a slow provisional navigation times out and an embedded practice page never starts the carry', async t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: new Date() });
  const { nav, win } = browser(t, NEW_ORIGIN + '/haul/play/?mode=practice');
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 200 }));
  win.top = {};
  await carryArena();
  assert.equal(fetch.mock.callCount(), 0);
  win.top = win;
  let resumed = false;
  const boot = carryArena().then(() => { resumed = true; });
  await Promise.resolve();
  assert.equal(resumed, false);
  assert.equal(nav.length, 1);
  t.mock.timers.tick(1500);
  await boot;
  assert.equal(win.stop.mock.callCount(), 1);
  assert.equal(resumed, true);
  await carryArena();
  assert.equal(nav.length, 1);
  t.mock.timers.tick(hour);
  const retry = carryArena();
  await Promise.resolve();
  assert.equal(nav.length, 2);
  t.mock.timers.tick(1500);
  await retry;
});

for (const probing of [true, false]) {
  test(`a persisted pageshow starts the game during the ${probing ? 'probe' : 'provisional navigation'}`, async t => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const { nav, win } = browser(t, NEW_ORIGIN + '/haul/');
    let answerProbe;
    const probe = new Promise(resolve => { answerProbe = () => resolve(new Response(null, { status: 200 })); });
    t.mock.method(globalThis, 'fetch', () => probe);
    let started = false;
    const boot = carryArena().then(() => { started = true; });
    if (!probing) answerProbe();
    await new Promise(setImmediate);
    assert.equal(nav.length, probing ? 0 : 1);
    win.dispatchEvent(new Event('pagehide'));
    const show = persisted => win.dispatchEvent(Object.assign(new Event('pageshow'), { persisted }));
    show(false);
    await new Promise(setImmediate);
    assert.equal(started, false);
    show(true);
    await new Promise(setImmediate);
    assert.equal(started, true);
    answerProbe();
    await boot;
    t.mock.timers.tick(1500);
    assert.equal(win.stop.mock.callCount(), 0);
    assert.equal(nav.length, probing ? 0 : 1);
  });
}

for (const [label, issueStatus, redeemStatus, retries, optOutFailure] of [
  ['no guest', 204, null, false],
  ['issue unavailable', 503, null, true],
  ['invalid OLD cookie', 401, null, true],
  ['redeem unavailable', 200, 503, true],
  ['NEW keeps its guest', 200, 204, false],
  ['OLD cannot read opt-outs', 204, null, true, 'OLD'],
  ['NEW cannot apply opt-outs', 204, null, true, 'NEW'],
]) {
  test(`${label} ${retries ? 'allows' : 'ends'} automatic retries after the cooldown`, async t => {
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: new Date() });
    const to = '/haul/?lang=tr#invite=abc';
    const { nav, land, win } = browser(t, NEW_ORIGIN + to);
    const fetch = t.mock.method(globalThis, 'fetch', async (path, init) => {
      if (init.method === 'HEAD') return new Response(null, { status: 200 });
      if (path === redeem) return new Response(null, { status: redeemStatus });
      if (issueStatus === 200) return Response.json({ token: 'fixture' });
      return new Response(null, { status: issueStatus });
    });
    const boot = carryArena();
    await new Promise(setImmediate);
    win.dispatchEvent(new Event('pagehide'));
    land(nav[0]);
    localStorage.setItem(eventsOff, '1');
    if (optOutFailure === 'OLD') t.mock.method(localStorage, 'getItem', () => { throw new Error('unavailable'); });
    await continueCarry({});
    land(nav[1]);
    if (optOutFailure === 'NEW') {
      const { setItem } = localStorage;
      t.mock.method(localStorage, 'setItem', (key, value) => {
        if (key === eventsOff) throw new Error('unavailable');
        setItem(key, value);
      });
    }
    await continueCarry({});
    assert.equal(localStorage.getItem(eventsOff), optOutFailure ? null : '1');
    assert.equal(nav[2], NEW_ORIGIN + to);
    const calls = fetch.mock.callCount();
    land(nav[2]);
    t.mock.timers.tick(hour - 1);
    await carryArena();
    assert.equal(fetch.mock.callCount(), calls, 'the game does not immediately navigate again');
    t.mock.timers.tick(1);
    const retry = carryArena();
    await new Promise(setImmediate);
    assert.equal(fetch.mock.callCount(), calls + Number(retries));
    t.mock.timers.tick(1500);
    await retry;
    win.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }));
    await boot;
  });
}

test('reloading OLD keeps the nonce and original invite available for issuance', async t => {
  const to = '/haul/?lang=tr#invite=a%2Bb';
  const initial = OLD_ORIGIN + CARRY_PATH + '#' + new URLSearchParams({ nonce, to });
  const { nav, land } = browser(t, initial);
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({ token: 'fixture' }));
  await continueCarry({});
  land(location.href, history.state);
  await continueCarry({});
  assert.equal(fetch.mock.callCount(), 2);
  assert.equal(nav[1], nav[0]);
  assert.equal(new URLSearchParams(new URL(nav[1]).hash.slice(1)).get('to'), to);
});

test('NEW removes the token before redeeming and a reload keeps the saved invite', async t => {
  const to = '/haul/?lang=tr#invite=a%2Bb';
  const { nav, land } = browser(t, NEW_ORIGIN + CARRY_PATH + '#' + new URLSearchParams({ nonce, token: 'fixture', to: '/haul/' }));
  sessionStorage.setItem(pending, JSON.stringify({ nonce, to }));
  let finishRedeem;
  const fetch = t.mock.method(globalThis, 'fetch', () => {
    assert.equal(location.hash, '');
    return new Promise(resolve => { finishRedeem = () => resolve(new Response(null, { status: 204 })); });
  });
  const first = continueCarry({});
  land(location.href, history.state);
  await continueCarry({});
  assert.equal(fetch.mock.callCount(), 1);
  assert.deepEqual(nav, [NEW_ORIGIN + to]);
  finishRedeem();
  await first;
});

test('OLD sends only explicit opt-outs, and NEW accepts them only for the pending nonce', async t => {
  const to = '/haul/?lang=tr#invite=abc';
  const { nav, land, newStore } = browser(t, OLD_ORIGIN + CARRY_PATH + '#' + new URLSearchParams({ nonce, to }));
  newStore.setItem('hf-lab-player', 'existing');
  localStorage.setItem(off, '0');
  localStorage.setItem(eventsOff, '1');
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 204 }));
  await continueCarry({});
  assert.equal(fetch.mock.callCount(), 2, 'both cookie paths were checked');
  const answer = new URL(nav[0]);
  const params = new URLSearchParams(answer.hash.slice(1));
  assert.equal(answer.origin, NEW_ORIGIN);
  assert.equal(params.get('to'), to);
  assert.equal(params.get('token'), '');
  assert.equal(params.get('noGuest'), '1');
  assert.equal(params.has('off'), false);
  assert.equal(params.get('eventsOff'), '1');
  assert.equal(params.has('move'), false);

  land(answer);
  sessionStorage.setItem('kit:move:haul-pending', JSON.stringify({ nonce: otherNonce, to }));
  await continueCarry({});
  assert.equal(newStore.getItem(eventsOff), null);
  assert.equal(nav.at(-1), NEW_ORIGIN + to);

  params.set('move', '1');
  land(NEW_ORIGIN + CARRY_PATH + '#' + params);
  sessionStorage.setItem('kit:move:haul-pending', JSON.stringify({ nonce, to }));
  await continueCarry({});
  assert.equal(newStore.getItem(off), null);
  assert.equal(newStore.getItem(eventsOff), '1');
  assert.equal(newStore.getItem('hf-lab-player'), 'existing');
  assert.equal(nav.at(-1), NEW_ORIGIN + to);
  assert.equal(fetch.mock.callCount(), 2, 'no guest redemption without a token');

  newStore.setItem(off, '1');
  params.set('off', '0');
  params.set('eventsOff', '0');
  land(NEW_ORIGIN + CARRY_PATH + '#' + params);
  sessionStorage.setItem('kit:move:haul-pending', JSON.stringify({ nonce, to }));
  await continueCarry({});
  assert.equal(newStore.getItem(off), '1');
  assert.equal(newStore.getItem(eventsOff), '1');
});

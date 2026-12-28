// kit/visit.js, the page side of the anonymous visit count: the beacon leaves the browser with the page's first path
// segment and a campaign token from the Worker's list (or "other"), never the full path or a free-form token, and a
// browser privacy signal sends nothing. src/visit.mjs checks the same again for other callers (worker-first.test.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SOURCES, pageOf, sourceOf } from '../src/visit.mjs';

const SOURCE = readFileSync(new URL('../experiments/kit/visit.js', import.meta.url), 'utf8');

async function beacon({ path, search = '', gpc = false, source = SOURCE, press, off = false, trusted = true, type = 'click', button = 0 }) {
  const sent = [], listeners = {};
  const globals = {
    window: globalThis, innerWidth: 400, document: { referrer: 'https://news.ycombinator.com/item?id=1',
      addEventListener: (name, fn) => { listeners[name] = fn; } },
    localStorage: { getItem(key) { assert.equal(key, 'hf-lab-recording-off'); return off ? '1' : null; } },
    location: { hostname: 'play.adamwhite.work', pathname: path, search },
    navigator: { globalPrivacyControl: gpc, doNotTrack: null, webdriver: false, sendBeacon: (url, body) => { sent.push([url, body, {}]); return true; } },
    fetch: async (url, { body, ...options }) => { sent.push([url, body, options]); },
  };
  for (const [k, value] of Object.entries(globals)) Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
  delete globalThis.__visitSent;
  await import(`data:text/javascript;base64,${Buffer.from(source + `\n//${Math.random()}`).toString('base64')}`);
  if (press) listeners[type]?.({ type, isTrusted: trusted, button,
    target: { closest: () => ({ dataset: { interest: press }, href: '/notes/?private_data' }) } });
  return sent.map(([url, body, options]) => [url, Object.fromEntries(new URLSearchParams(body)), options]);
}

const check = async source => {
  const [[url, body]] = await beacon({ path: '/small/night-sand/', search: '?src=private_marker_479', source });
  assert.equal(url, '/r');
  assert.deepEqual(body, { p: '/small/', ref: 'news.ycombinator.com', src: 'other', d: 'phone' }, 'first segment and "other" leave the browser');
  assert.ok(!JSON.stringify(body).includes('private_marker_479') && !JSON.stringify(body).includes('night-sand'));
};

test('the beacon carries only the first path segment and a listed campaign token', async () => {
  await check();
  assert.deepEqual((await beacon({ path: '/', search: '?src=HN' }))[0][1], { p: '/', ref: 'news.ycombinator.com', src: 'hn', d: 'phone' });
  assert.deepEqual((await beacon({ path: '/lantern/index.html' }))[0][1].src, '');
  // What the Worker stores from it is unchanged.
  assert.equal(pageOf('/small/'), pageOf('/small/night-sand/'));
  assert.equal(sourceOf('other'), sourceOf('private_marker_479'));
});

test('a page opened as an agent run is not counted as a visit, whatever the browser says about automation', async () => {
  assert.equal((await beacon({ path: '/lantern/', search: '?lang=en&labRunSource=agent' })).length, 0);
  assert.equal((await beacon({ path: '/lantern/', search: '?labRunSource=person' })).length, 1);
});

test('the page list of campaign tokens is the Worker list', () => {
  const list = SOURCE.match(/const SOURCES = (\[[^\]]*\])/)?.[1];
  assert.ok(list, 'visit.js names its list');
  assert.deepEqual(JSON.parse(list.replace(/'/g, '"')), SOURCES);
});

test('Global Privacy Control sends no beacon', async () => {
  assert.equal((await beacon({ path: '/lantern/', gpc: true })).length, 0);
});

test('the visit request suppresses the page referrer and credentials', async () => {
  const [[, , options]] = await beacon({ path: '/duel/', search: '?room=FIXTURE' });
  assert.deepEqual(options, { method: 'POST', keepalive: true, referrerPolicy: 'no-referrer', credentials: 'omit' });
});

test('known bad case: the old beacon sent the full path and the raw token', async () => {
  const old = SOURCE.replace("p: first ? `/${first}/` : '/', ref, src, d", "p: location.pathname, ref, src: raw, d");
  assert.notEqual(old, SOURCE);
  await assert.rejects(() => check(old), /first segment/);
});

test('Notes counts only deliberate link use, before navigation, separately from a Party visit', async () => {
  for (const [path, press] of [['/party/', 'party-notes'], ['/', 'settings-notes'], ['/party/notes/', 'tester-notes']]) {
    const visits = await beacon({ path });
    assert.equal(visits.length, +(press !== 'tester-notes'));
    for (const [type, button] of [['click', 0], ['auxclick', 1]]) {
      const sent = await beacon({ path, press, type, button });
      assert.deepEqual(sent, [...visits, ['/r', { interest: press }, {
        method: 'POST', keepalive: true, referrerPolicy: 'no-referrer', credentials: 'omit',
      }]]);
    }
    for (const change of [{ trusted: false }, { off: true }, { type: 'auxclick', button: 2 }, { press: 'email' }]) {
      assert.deepEqual(await beacon({ path, press, ...change }), visits);
    }
    for (const change of [{ gpc: true }, { search: '?labRunSource=agent' }]) {
      assert.deepEqual(await beacon({ path, press, ...change }), []);
    }
  }
});

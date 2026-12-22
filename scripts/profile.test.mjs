import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { setImmediate as tick } from 'node:timers/promises';
import { collectSite, OLD } from '../experiments/kit/move.js';
import { splitBundle } from '../experiments/kit/account-sync.js';
import { resetGames, savedGames } from '../experiments/you/local-saves.js';

import { read, write, adopt } from '../experiments/kit/profile.js';
import { afterSignOut } from '../experiments/kit/check/name-page.mjs';

function stub(t, key, value) {
  const old = Object.getOwnPropertyDescriptor(globalThis, key);
  Object.defineProperty(globalThis, key, { configurable: true, value });
  t.after(() => old ? Object.defineProperty(globalThis, key, old) : delete globalThis[key]);
}
function storage(t, initial = {}) {
  const data = new Map(Object.entries(initial));
  stub(t, 'localStorage', {
    get length() { return data.size; }, key: i => [...data.keys()][i] ?? null,
    getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)), removeItem: k => data.delete(k),
  });
  return data;
}

test('the name travels with site settings on a host move and account sync', async t => {
  const site = { 'kit:name': 'Nora', 'kit:lang': 'en' };
  const initial = { ...site, 'sling-name': 'Fern' };
  stub(t, 'location', { origin: OLD });
  storage(t, initial);
  assert.deepEqual((await collectSite(localStorage, { mode: 'same-browser' })).localStorage, initial);
  const groups = splitBundle(await collectSite(localStorage, { mode: 'another-device' }));
  assert.deepEqual(groups.site.localStorage, site);
  assert.deepEqual(groups.sling.localStorage, { 'sling-name': 'Fern' });
});

test('profile cleans on read without rewriting and saves up to 16 Unicode code points', t => {
  const raw = '  <A\u0000\u007f\u0085>   e\u0301\u00a0  Ç  ';
  const data = storage(t, { 'kit:name': raw });
  assert.equal(read(), 'A é Ç');
  assert.equal(data.get('kit:name'), raw);
  write('  <A>   e\u0301 ' + '🌱'.repeat(13));
  assert.equal(data.get('kit:name'), 'A é ' + '🌱'.repeat(12));
  assert.equal(read(), data.get('kit:name'));
  write('a'.repeat(15) + ' b');
  assert.equal(read(), 'a'.repeat(15));
});

test('adoption ignores empty candidates and leaves an existing name alone', t => {
  const data = storage(t, { 'sling-name': 'Local', 'kit:name': ' <> ' });
  adopt([null, undefined, ' <>\n', ' <Zoe\u0308> ', 'Other']);
  adopt(['Later']);
  assert.equal(read(), 'Zoë');
  assert.deepEqual(Object.fromEntries(data), { 'sling-name': 'Local', 'kit:name': 'Zoë' });
});

test('blocked storage never throws and a failed read cannot authorize replacement', t => {
  let attempts = 0;
  stub(t, 'localStorage', { getItem() { throw Error('blocked'); }, setItem() { attempts++; throw Error('full'); } });
  assert.equal(read(), '');
  adopt(['Other']);
  assert.equal(attempts, 0);
  assert.equal(write('Fern'), false);
  assert.equal(attempts, 1);
});

// Load the actual page with inert drawing and a stub board. Only inject a finished daily.
let load = 0;
async function sling(t, initial, search = '', webdriver = false) {
  const data = storage(t, initial), requests = [], nodes = {};
  const element = () => ({ firstElementChild: {}, children: [], classList: { add() {}, toggle() {} },
    dataset: {}, style: {}, prepend() {}, getContext() {}, querySelector() {}, querySelectorAll: () => [],
    addEventListener(k, f) { this['on' + k] = f; }, setAttribute() {},
    replaceChildren() { this.children = []; }, append(...items) { this.children.push(...items); } });
  const get = id => nodes[id] ??= element();
  const globals = {
    document: { ...element(), body: element(), head: element(), documentElement: element(), createElement: element, getElementById: get },
    window: {}, addEventListener() {}, requestAnimationFrame() {}, getComputedStyle: () => ({}),
    innerWidth: 360, innerHeight: 660, devicePixelRatio: 1, matchMedia: () => ({ matches: true }),
    location: new URL('https://example.org/sling/?hint=0&' + search.slice(1)), navigator: { webdriver },
    // The board has randomUUID. No getRandomValues, so the lab recorder stays off.
    crypto: { randomUUID: crypto.randomUUID.bind(crypto) },
  };
  for (const [key, value] of Object.entries(globals)) stub(t, key, value);
  const rows = [{ n: 'Par', s: 999990, b: 1 }];
  stub(t, 'fetch', async (url, options) => {
    assert.equal(url, '/lab-api/board/sling-daily');
    requests.push(options.body ? JSON.parse(options.body) : 'GET');
    return Response.json({ rows, place: 1 });
  });
  const url = new URL('../experiments/sling/main.js?test=' + ++load, import.meta.url).href;
  const hooks = registerHooks({ load(id, context, next) {
    const result = next(id, context);
    if (id !== url) return result;
    result.source += `
      export function wonDaily() {
        date = '2026-12-22'; isDaily = true; finalScore = 999999;
        s = { status: 'won', seeds: 1, level: { platforms: [] }, left: {} };
        save.days[date] = { seeds: 1, seconds: 1, score: finalScore };
        settled = { won: true, stars: 0 };
        boardTicket(); finish();
      }`;
    return result;
  } });
  try {
    const { wonDaily } = await import(url);
    const win = async () => { wonDaily(); await tick(); };
    await win();
    return { data, requests, get, win, rows, share: () => get('share').onclick() };
  } finally { hooks.deregister(); }
}

test('Sling prefill is read-only, even with a conflicting or deliberately cleared local name', async t => {
  const p = await sling(t, { 'kit:name': 'Fern' });
  assert.equal(p.get('name').value, 'Fern');
  assert.deepEqual(Object.fromEntries(p.data), { 'kit:name': 'Fern' });
  assert.deepEqual(p.requests, ['GET']);
  p.data.set('kit:name', 'A'.repeat(15) + '🌱');
  await p.win();
  assert.equal(p.get('name').value, 'A'.repeat(15), 'the 16-unit field never cuts a suggestion mid-surrogate');
  for (const own of ['Ivy', '']) {
    p.data.set('sling-name', own);
    await p.win();
    assert.equal(p.get('name').value, own);
  }
});

test('Sling adopts the finished edit, not the first keystroke, without sharing', async t => {
  const p = await sling(t, {});
  const field = p.get('name');
  for (const name of ['F', 'Fe', 'Fern']) {
    field.value = name; field.oninput();
    assert.equal(p.data.get('sling-name'), name);
  }
  field.onchange();
  assert.equal(p.data.get('kit:name'), 'Fern');
  assert.deepEqual(p.requests, ['GET']);
});

test('Sling rejects emoji-only edits before Share can adopt them', async t => {
  const p = await sling(t, {});
  const field = p.get('name');
  field.value = '🌱'; field.oninput(); field.onchange();
  await p.share();
  assert.equal(p.get('boardStatus').textContent, 'Use letters or digits in your name.');
  assert.equal(p.data.has('kit:name'), false);
  assert.equal(p.data.has('sling-board-id'), false);
});

test('clearing a matching name survives a Sling reset, even when erased one letter at a time', async t => {
  const p = await sling(t, { 'kit:name': 'Fern' });
  const field = p.get('name');
  for (const value of ['Fer', 'Fe', 'F', '']) { field.value = value; field.oninput(); }
  field.onchange();
  assert.equal(p.data.get('sling-name'), '');
  assert.equal(read(), 'Fern', 'the suggestion did not belong to this page');
  assert.equal(await resetGames(await savedGames()), true);
  assert.equal(p.data.has('sling-name'), false);
  await p.win();
  assert.equal(field.value, '');
});

test('Sling undo restores a missing save, and whitespace clears only a committed edit', async t => {
  const p = await sling(t, { 'kit:name': 'Alice' });
  const field = p.get('name');
  p.data.delete('kit:name');
  field.value = 'Alic'; field.oninput();
  field.value = 'Alice '; field.oninput(); field.onchange();
  assert.equal(p.data.has('sling-name'), false);
  assert.equal(p.data.has('kit:name'), false);
  field.value = 'Ada'; field.oninput(); field.onchange();
  field.value = ' '; field.oninput();
  assert.equal(read(), 'Ada');
  field.onchange();
  assert.equal(read(), '');
  assert.equal(p.data.get('sling-name'), '');
});

test('clearing a different Sling name or failing to save the clear keeps the suggestion', async t => {
  const p = await sling(t, { 'kit:name': 'Fern', 'sling-name': 'Ivy' });
  const field = p.get('name');
  field.value = ''; field.oninput(); field.onchange();
  assert.equal(read(), 'Fern');
  p.data.set('sling-name', 'Fern');
  await p.win();
  const save = localStorage.setItem;
  localStorage.setItem = (key, value) => { if (key === 'sling-name') throw Error('full'); save(key, value); };
  field.value = ''; field.oninput(); field.onchange();
  assert.equal(read(), 'Fern');
});

test('after Alice signs out, another player sharing her saved Sling name cannot restore it', async t => {
  const saves = await afterSignOut(t, { 'sling-name': 'Alice', 'sling-board-id': 'a'.repeat(32) });
  const p = await sling(t, saves);
  assert.equal(p.get('name').value, 'Alice');
  await p.share();
  assert.equal(p.requests.at(-1).n, 'Alice');
  assert.equal(p.data.has('kit:name'), false);
});

test('Sling change needs a new edit, including after undo and after a previous commit', async t => {
  const p = await sling(t, { 'sling-name': 'Ａlice' });
  const field = p.get('name');
  field.onchange();
  assert.equal(p.data.has('kit:name'), false);
  field.value = 'Alic'; field.oninput();
  field.value = 'Alice '; field.oninput(); field.onchange();
  assert.equal(p.data.get('sling-name'), 'Ａlice');
  assert.equal(p.data.has('kit:name'), false);
  field.value = 'Bob'; field.oninput();
  await p.share();
  assert.equal(read(), 'Bob');
  p.data.delete('kit:name');
  field.onchange();
  assert.equal(p.data.has('kit:name'), false);
});

test('Share never adopts an untouched Sling suggestion after sign-out', async t => {
  const p = await sling(t, { 'kit:name': 'Alice', 'sling-board-id': 'a'.repeat(32) });
  p.data.delete('kit:name');
  await p.share();
  assert.equal(p.requests.at(-1).n, 'Alice');
  assert.equal(p.data.has('kit:name'), false);
});

test('Share respects a clear while posting and never adopts a later saved name', async t => {
  const p = await sling(t, { 'sling-name': 'Fern', 'sling-board-id': 'a'.repeat(32) });
  const pending = p.share();
  assert.equal(read(), '');
  const field = p.get('name');
  field.value = ''; field.oninput(); field.onchange();
  await pending;
  assert.equal(read(), '');
  p.data.set('sling-name', 'Çınar');
  await p.win();
  await p.share();
  assert.equal(p.requests.at(-1).n, 'Çınar');
  assert.equal(p.data.has('kit:name'), false);
});

test('Share saves once, then uses the existing ticket and score format even with keyboard assist', async t => {
  const p = await sling(t, {}, '?keys=1');
  const field = p.get('name');
  field.value = ' Ｆern 🌱 '; field.oninput(); field.onchange();
  assert.equal(p.data.get('kit:name'), 'Fern');
  await p.share();
  assert.equal(p.data.get('sling-name'), 'Fern');
  assert.equal(p.data.get('kit:name'), 'Fern');
  assert.deepEqual(p.requests, ['GET']);
  await p.win();
  const [, ticket] = p.requests;
  assert.deepEqual(p.requests, ['GET', { start: true, r: ticket.r }, 'GET']);
  p.get('name').value = 'Ivy';
  await p.share();
  assert.equal(p.data.get('kit:name'), 'Fern');
  assert.equal(p.data.get('sling-name'), 'Ivy');
  assert.deepEqual(p.requests[3], { id: p.data.get('sling-board-id'), n: 'Ivy', s: 999999, r: ticket.r, p: { d: '2026-12-22', t: [] } });
});

for (const [source, search, driven] of [['agent', '?labRunSource=agent', false], ['WebDriver', '?lang=tr', true]]) {
  test(`Sling ${source} reads the board with bot rows but sends neither a ticket nor a score`, async t => {
    const p = await sling(t, { 'sling-board-id': 'a'.repeat(32), 'sling-name': 'Fern' }, search, driven);
    assert.equal(p.get('share').disabled, true);
    p.get('share').disabled = false; // The handler must also refuse a direct invocation.
    await p.share();
    assert.deepEqual(p.requests, ['GET']);
    assert.equal(p.get('rows').children[0].className, 'bot');
    assert.equal(p.data.has('kit:name'), false, 'the disabled Share cannot adopt a name');
    const status = driven ? 'Test oyunlarının puanları paylaşılmaz.' : 'Scores from test runs are not posted.';
    const withBots = p.get('boardStatus').textContent;
    p.rows.length = 0;
    await p.win();
    assert.deepEqual([withBots, p.get('boardStatus').textContent], [status, status]);
  });
}

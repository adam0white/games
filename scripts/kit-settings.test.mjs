// kit/settings.js: a choice holds on the page when storage is blocked; a pressed button keeps focus; rows are named groups.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { home, homeResult, homeStarted } from '../experiments/kit/home.js';
import { mark } from '../experiments/small/marks.js';

function el(tag) {
  const e = { tagName: tag.toUpperCase(), children: [], attrs: {}, dataset: {}, listeners: {}, className: '', id: '',
    set textContent(t) { if (t === '') e.children = []; e._text = t; }, get textContent() { return e._text ?? ''; },
    append(...k) { for (const c of k) { c.parent = e; e.children.push(c); } },
    setAttribute(k, v) { e.attrs[k] = String(v); }, getAttribute(k) { return e.attrs[k]; },
    addEventListener(t, f) { e.listeners[t] = f; },
    focus() { globalThis.document.activeElement = e; },
    all() { return e.children.flatMap(c => [c, ...c.all()]); },
    querySelector(sel) { const m = sel.match(/\[data-setting="(.+?)"\] \[data-value="(.+?)"\]/);
      return e.all().find(c => c.dataset.value === m[2] && c.parent?.dataset.setting === m[1]) ?? null; } };
  return e;
}
function page(storage) {
  globalThis.document = { createElement: el, activeElement: null };
  globalThis.localStorage = storage;
}
const blocked = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
const memory = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), m }; };

test('the hub records new results after malformed or non-object saves', () => {
  const store = memory(); page(store);
  for (const bad of ['{', '[]', '42', 'null']) {
    store.setItem('hub:results', bad);
    assert.equal(homeResult('grapevine', 'won'), true, bad);
    assert.equal(homeResult('grapevine', 'left'), true);
    const { runs, wins, last } = JSON.parse(store.getItem('hub:results')).grapevine;
    assert.deepEqual({ runs, wins, last }, { runs: 2, wins: 1, last: 'left' });
  }
});

test('a started run marks the game opened for the homes, and keeps an entry already there', () => {
  const store = memory(); page(store);
  assert.equal(mark('pitch').cls, 'new');
  const calls = [], rec = home({ start: (...a) => calls.push(a), end() {} }, { slug: 'pitch' });
  rec.start({ mode: 'a' }); rec.start({ mode: 'b' });
  assert.deepEqual(calls, [[{ mode: 'a' }], [{ mode: 'b' }]], 'the recorder still gets every start');
  assert.match(JSON.parse(store.getItem('hub:opened')).pitch, /^\d{4}-\d{2}-\d{2}$/, 'the UTC day, the form small/marks.js writes');
  assert.equal(mark('pitch').cls, 'opened', 'a game played from a direct link no longer reads New');
  store.setItem('hub:opened', JSON.stringify({ duel: 1797000000000 }));
  assert.equal(homeStarted('duel', Date.UTC(2026, 11, 15)), false); assert.equal(JSON.parse(store.getItem('hub:opened')).duel, 1797000000000, 'a time the root page wrote stays');
  for (const bad of ['{', '[]', '42']) { store.setItem('hub:opened', bad); assert.equal(homeStarted('ring', Date.UTC(2026, 11, 15)), true, bad); assert.equal(JSON.parse(store.getItem('hub:opened')).ring, '2026-12-15'); }
  assert.equal(homeStarted('../x'), false); page(blocked); assert.equal(homeStarted('ring'), false, 'blocked storage: nothing kept, no throw');
});

test('with storage blocked, a choice still holds on the page and the button shows it', async () => {
  page(blocked);
  const { settings } = await import(`../experiments/kit/settings.js?${Math.random()}`);
  const set = settings('t', { look: { values: ['wall', 'stage', 'list'], def: 'wall' } });
  const host = el('div'); set.panel(host);
  const list = host.all().find(b => b.dataset.value === 'list');
  list.listeners.click();
  assert.equal(set.get('look'), 'list');
  assert.equal(host.all().find(b => b.dataset.value === 'list').getAttribute('aria-pressed'), 'true');
});

test('a choice is saved, and a new page reads it back', async () => {
  const store = memory(); page(store);
  const { settings } = await import(`../experiments/kit/settings.js?${Math.random()}`);
  settings('t', { look: { values: ['wall', 'list'], def: 'wall' } }).set('look', 'list');
  assert.equal(store.m.get('t:set:look'), 'list');
  assert.equal(settings('t', { look: { values: ['wall', 'list'], def: 'wall' } }).get('look'), 'list');
});

test('changing either panel updates the selected choice and pressed state in both', async () => {
  page(memory());
  const { settings } = await import('../experiments/kit/settings.js');
  const set = settings('t', { speed: { values: ['1', '1.4'], def: '1' } });
  const menu = el('div'), pause = el('div');
  set.panel(menu); set.panel(pause);
  const button = (host, value) => host.all().find(b => b.dataset.value === value);
  for (const [host, value, other] of [[menu, '1.4', '1'], [pause, '1', '1.4']]) {
    button(host, value).focus();
    button(host, value).listeners.click();
    assert.equal(set.get('speed'), value);
    for (const panel of [menu, pause]) {
      assert.equal(button(panel, value).className, 'on');
      assert.equal(button(panel, value).getAttribute('aria-pressed'), 'true');
      assert.equal(button(panel, other).getAttribute('aria-pressed'), 'false');
    }
    assert.equal(document.activeElement, button(host, value));
  }
});

test('pressing a button keeps keyboard focus on the redrawn button; a row is a named group', async () => {
  page(memory());
  const { settings } = await import(`../experiments/kit/settings.js?${Math.random()}`);
  const set = settings('t', { look: { values: ['wall', 'stage'], def: 'wall' } });
  const host = el('div'); set.panel(host, { label: () => 'Look' });
  const stage = host.all().find(b => b.dataset.value === 'stage');
  stage.focus(); stage.listeners.click();
  const now = document.activeElement;
  assert.notEqual(now, stage, 'the old button is gone');
  assert.equal(now.dataset.value, 'stage'); assert.equal(now.getAttribute('aria-pressed'), 'true');
  const row = host.children[0], head = row.children[0];
  assert.equal(row.getAttribute('role'), 'group'); assert.equal(row.getAttribute('aria-labelledby'), head.id); assert.ok(head.id);
});

test('a function default is kept from the first visit; with live: true it follows the system until the player picks', async () => {
  const store = memory(); page(store);
  const { settings } = await import(`../experiments/kit/settings.js?${Math.random()}`);
  let reduce = false; const motion = live => ({ motion: { values: ['full', 'calm'], def: () => reduce ? 'calm' : 'full', live } });
  assert.equal(settings('t', motion(false)).get('motion'), 'full');
  reduce = true;
  assert.equal(settings('t', motion(false)).get('motion'), 'full', 'kept: a new or returning player keeps the first answer');
  const set = settings('t', motion(true));
  assert.equal(set.get('motion'), 'calm', 'live: the system changed to reduce, and so does the default');
  assert.deepEqual(set.changed(), []);
  reduce = false; assert.equal(set.get('motion'), 'full', 'live: and back, on the same page');
  set.set('motion', 'calm'); reduce = false;
  assert.equal(settings('t', motion(true)).get('motion'), 'calm', 'a saved choice wins over the system');
});

test('quiet(fn) records nothing per setting and returns every change once (round twenty-two)', async () => {
  page(memory());
  const { settings } = await import(`../experiments/kit/settings.js?${Math.random()}`);
  const seen = [], rec = { event: (type, data) => seen.push([type, data]) };
  const set = settings('t', { a: { values: ['1', '2', '3'], def: '1' }, b: { values: ['x', 'y'], def: 'x' }, c: { values: ['p', 'q'], def: 'p' } }, { rec });
  const changed = set.quiet(() => { set.set('a', '2'); set.set('a', '3'); set.set('b', 'y'); set.set('c', 'q'); set.set('c', 'p'); set.quiet(() => set.set('b', 'x')); });
  assert.deepEqual(seen, [], 'nothing is recorded inside quiet');
  assert.deepEqual(changed, { a: ['1', '3'] }, 'a key changed and changed back, inner quiet included, is left out');
  set.set('b', 'y');
  assert.deepEqual(seen.map(([t, d]) => [t, d.name]), [['setting', 'b']], 'outside quiet a change records as before');
});

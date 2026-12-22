import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import * as sim from './sim.js';
import { readJson, writeJson } from '../../kit/save.js';

// Run each tab's real save, move and daily code with shared storage and Web Locks. Omit drawing and timers.
const page = readFileSync(new URL('main.js', import.meta.url), 'utf8');
const part = (from, to) => page.slice(page.indexOf(from), page.indexOf(to, page.indexOf(from)));
const code = part('const loaded =', '// New state') + part('function startSegment(', 'function settle(')
  + part('// ---------- daily', 'function dailyMiss(');
const KEY = 'pitch:v1', CHAIN = 'pitch:chain', day = '2026-12-22';
const noop = () => {};
function setup() {
  const disk = new Map();
  const storage = {
    getItem: k => disk.get(k) ?? null, removeItem: k => disk.delete(k),
    setItem(k, v) { if (k === this.fail) throw Error('full'); disk.set(k, v); },
  };
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
  writeJson(KEY, { daily: { [day]: { used: 2, solved: false } } });
  async function open(date = day) {
    const tab = {
      ...sim, KEY, readJson, writeJson, localStorage: storage, navigator, URLSearchParams, location: { search: '?date=' + date },
      $: () => ({ classList: { add: noop } }), recStart: noop, recEnd: noop, snd: { unlock: noop },
      show: () => { tab.screen = 'play'; }, screen: 'menu', dailyResult: () => { tab.ended = true; },
      toMenu: () => { tab.screen = 'menu'; }, layout: noop, updateHud: noop, fx: noop, help: { done: noop }, isBot: () => false, redrawInk: noop,
      settle: () => { tab.anim = null; }, canTap: () => !tab.ended, ladderMine: false, inked: 0,
      today: null, s: null, mode: 'demo', clock: 0,
    };
    runInNewContext(code, tab);
    await tab.startDaily();
    tab.draw = async d => {
      if (tab.ended) return;
      assert.ok(sim.legal(tab.s).includes(d));
      await tab.startSegment(d, 150);
    };
    return tab;
  }
  return { open, storage };
}

test('a tab cannot score after another tab misses on the same third try', async () => {
  const { open } = setup(), a = await open();
  await a.draw(0);
  const b = await open();
  await a.draw(3);
  for (const d of [6, 7, 0, 1]) await b.draw(d);
  assert.deepEqual(readJson(KEY).daily[day], { used: 3, solved: false });
  assert.ok(b.ended);
});

test('a queued move validates the entire rebound prefix inside the save lock', async () => {
  const { open } = setup(), a = await open();
  await a.draw(0);
  const b = await open();
  let move;
  await navigator.locks.request(KEY, () => {
    move = b.draw(6);
    writeJson(CHAIN, { date: day, used: 3, dirs: [0, 1] });
  });
  await move;
  assert.equal(b.s.ball, (await open()).s.ball);
  assert.deepEqual(readJson(CHAIN).dirs, [0, 1]);
});

test('an older open daily cannot replace the new day’s third rebound', async () => {
  const { open } = setup(), old = await open('2026-12-21'), today = await open();
  await today.draw(0);
  await old.draw(0);
  assert.deepEqual(readJson(CHAIN), { date: day, used: 3, dirs: [0] });
  assert.equal((await open()).ended, false);
});

for (const [d, kind] of [[3, 'cleanup'], [6, 'extension']]) {
  test('a failed chain ' + kind + ' cannot reload an earlier rebound', async () => {
    const { open, storage } = setup(), a = await open();
    await a.draw(0);
    storage.fail = CHAIN;
    await a.draw(d);
    assert.ok((await open()).ended);
    if (d === 6) {
      await a.draw(7);
      assert.ok(a.ended, 'once reload shows the answer, the old tab cannot keep playing');
    }
  });
}

test('a transient write failure restores the longer rebound and the same try can score', async () => {
  const { open, storage } = setup(), a = await open();
  await a.draw(0);
  const set = storage.setItem;
  storage.setItem = function () { this.setItem = set; throw Error('full'); };
  await a.draw(6);
  assert.deepEqual(readJson(CHAIN).dirs, [0, 6]);
  const b = await open();
  for (const d of [7, 0, 1]) await b.draw(d);
  assert.equal(readJson(KEY).daily[day].solved, true);
  assert.equal(readJson(KEY).daily[day].used, 3);
  assert.equal(readJson(CHAIN), null);
});

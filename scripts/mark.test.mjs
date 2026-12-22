import test from 'node:test';
import assert from 'node:assert/strict';
import { SITE_NAME } from '../experiments/all/site.js';
import { markVariant, markWords, needsPlum, tabVariant } from '../experiments/kit/mark.js';

test('choose a single digit, otherwise default to the room title', () => {
  for (const n of [1, 2, 3, 4]) {
    assert.equal(markVariant(String(n)), n);
    assert.equal(markVariant(n), n);
  }
  for (const bad of [null, undefined, '', '0', '5', ' 2', '01', '2.0', '3x']) {
    assert.equal(markVariant(bad), 1);
  }
});

test('only the current URL selects a preview', t => {
  let accesses = 0;
  const before = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  t.after(() => {
    if (before) Object.defineProperty(globalThis, 'sessionStorage', before);
    else delete globalThis.sessionStorage;
  });
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, get() { accesses++; } });
  assert.equal(tabVariant('?lang=tr&mark=3'), 3);
  assert.equal(tabVariant('?mark=0'), 1);
  assert.equal(tabVariant('?mark=2'), 2);
  assert.equal(tabVariant(''), 1);
  assert.equal(accesses, 0);
});

test('the title in small, maker credit, rule and full room name in both languages', () => {
  const looks = lang => [1, 2, 3, 4].map(n => markWords(lang, n));
  assert.deepEqual(looks('en'), ['pocket picnic party', 'a pocket picnic game', 'pocket picnic', 'pocket picnic party']);
  assert.deepEqual(looks('tr'), ['pocket picnic party', 'bir pocket picnic oyunu', 'pocket picnic', 'pocket picnic party']);
  assert.equal(markWords('tr-TR', 2), 'bir pocket picnic oyunu');
  assert.equal(markWords('xx', 1), 'pocket picnic party');
  for (const lang of Object.keys(SITE_NAME)) assert.equal(markWords(lang, 1), SITE_NAME.en.toLowerCase());
});

test('gold can stand alone on dusk, but needs plum on paper, bright hues and uncertain backgrounds', () => {
  for (const bg of ['rgb(27, 22, 48)', 'rgb(0,0,0)', 'rgba(20, 25, 44, 1)', 'rgb(0, 0, 255)'])
    assert.equal(needsPlum(bg), false, bg);
  for (const bg of ['rgb(255, 246, 234)', 'rgb(0, 255, 0)', 'rgb(90, 90, 90)', 'rgba(0, 0, 0, 0.2)', 'transparent', ''])
    assert.equal(needsPlum(bg), true, bg);
});

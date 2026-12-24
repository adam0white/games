import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { SITES } from './sites.js';
import { niches } from './art.js';
import { newRun } from './sim.js';
import { tables } from './words.js';

// Every spot must have a digit key, because the numbers on the field are the keys that choose them.
test('every place has at most nine spots', () => {
  for (const [name, site] of Object.entries(SITES)) assert.ok(site.niches.length <= 9, `${name}: ${site.niches.length}`);
});

test('the spots carry their numbers only while someone plays by keys', () => {
  const said = numbers => {
    const out = [], g = new Proxy({}, { get: (_, k) => k === 'fillText' ? text => out.push(text) : () => ({ addColorStop() {} }), set: () => true });
    niches(g, newRun(), 0, null, null, null, null, null, numbers);
    return out;
  };
  assert.deepEqual(said(false), []);
  assert.deepEqual(said(true), SITES.gut.niches.map((_, n) => String(n + 1)));
});

test('the key line and the spoken spot exist in both languages, and touch play turns the numbers off', () => {
  for (const lang of ['en', 'tr']) for (const k of ['keys', 'spotSay', 'spotEmpty']) assert.ok(tables[lang][k], `${lang} ${k}`);
  const page = readFileSync(new URL('./main.js', import.meta.url), 'utf8');
  assert.match(page, /addEventListener\('pointerdown', \(\) => \{ keyed = keyAssist\(\);/);
  assert.match(page, /choose\(n - 1\); canvas\.focus/, 'a digit brings focus back to the field, so Enter works for the next spot too');
});

test('the spoken level is the level on the screen (levels are stored from 0)', () => {
  const page = readFileSync(new URL('./main.js', import.meta.url), 'utf8');
  assert.match(page.match(/const spotLine = .*/)[0], /t\('level', \{ n: p\.lv \+ 1 \}\)/);
});

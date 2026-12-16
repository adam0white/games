// kit/seed.js replaced copies in eleven pages (2026-12-02). These values come from the copies as they were on main before the
// move (Borrowed's rng, Face Shift's daySeed, the small games' home seeded), so a change to the shared code that would move
// anyone's daily or seeded run fails here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mulberry32, fnv1a, seeded, askedDay } from '../experiments/kit/seed.js';
import * as score from '../experiments/kit/music.js';

const three = r => [r(), r(), r()];

test('mulberry32 keeps the old sequences, seed 0 included', () => {
  assert.deepEqual(three(mulberry32(0)), [0.26642920868471265, 0.0003297457005828619, 0.2232720274478197]);
  assert.deepEqual(three(mulberry32(1)), [0.6270739405881613, 0.002735721180215478, 0.5274470399599522]);
  assert.deepEqual(three(mulberry32(0xffffffff)), [0.8964226141106337, 0.189478256739676, 0.7156526781618595]);
  assert.deepEqual(three(mulberry32(-1)), three(mulberry32(0xffffffff)), 'a seed is taken as an unsigned 32-bit number');
});

test('the score keeps its tunes and exposes no second random generator', () => {
  assert.deepEqual([0, 1, -1, 0x2545f491].map(score.tune), [
    [4, 5, 6, 4, 5, 6, 6, 5, 4, 5, 6, 4, 3, 4, 3, 4],
    [2, 3, 5, 6, 6, 4, 5, 1, 2, 3, 5, 6, 5, 6, 5, 4],
    [2, 2, 0, 1, 3, 3, 2, 1, 2, 2, 0, 1, 0, 0, 1, 0],
    [4, 6, 6, 6, 6, 4, 6, 1, 4, 6, 6, 6, 5, 4, 3, 4],
  ]);
  assert.equal(Object.hasOwn(score, 'rng'), false);
});

test('fnv1a keeps the old day seeds, read by code point', () => {
  assert.deepEqual(['2026-12-02', 'pocket 2026-12-02', '', 'çay', '😀'].map(fnv1a), [3189693218, 1403407394, 2166136261, 3686631252, 931276136]);
  assert.equal(fnv1a(20261202), fnv1a('20261202'));
});

test('seeded is the small games\' home generator', () => {
  const r = seeded('pocket 2026-12-02');
  assert.deepEqual([r(), r()], [0.6548540904186666, 0.44031329778954387]);
});

test('askedDay takes a YYYY-MM-DD override, else the fallback or today in UTC', () => {
  assert.equal(askedDay('2026-11-26'), '2026-11-26');
  assert.equal(askedDay('2026-99-99'), '2026-99-99', 'only the shape is checked, as before');
  for (const bad of [null, undefined, '', '2026-1-2', 'x2026-12-02', '2026-12-02x']) assert.equal(askedDay(bad, 'K'), 'K');
  assert.match(askedDay(null), /^\d{4}-\d{2}-\d{2}$/);
});

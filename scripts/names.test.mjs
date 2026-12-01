// The kit's rude-name filter (experiments/kit/names.js) and the boards' (workers/lab-ai/src/board.mjs) give the same answer,
// and a dare link or a Haul alias cannot carry a listed word onto another player's screen.
import assert from 'node:assert/strict';
import test from 'node:test';
import { RUDE, rudeName } from '../experiments/kit/names.js';
import { rudeName as boardRude } from '../workers/lab-ai/src/board.mjs';
import { dareName, dareRead } from '../experiments/kit/dare.js';

const samples = [...RUDE, ...RUDE.map(w => w.toUpperCase()), 'Sh1t head', 'N.a.z.i', 'b1tch', 'f u c k', 'Sam', 'Essex', 'Dickens', 'Hancock', 'grape', 'Gölge-7', 'Ash'];

test('the kit filter and the board filter agree', () => {
  for (const name of samples) assert.equal(rudeName(name), boardRude(name), name);
  for (const name of ['Sam', 'Essex', 'Dickens', 'Hancock', 'grape', 'Gölge-7']) assert.equal(rudeName(name), false, name);
});

test('a dare link drops a rude name and keeps the dare', () => {
  const at = q => ({ href: `https://play.adamwhite.work/lantern/?dare=${q}` });
  assert.deepEqual(dareRead(at('k2j9x.412.5.Sam')), { seed: parseInt('k2j9x', 36), score: 412, extra: 5, name: 'Sam' });
  assert.deepEqual(dareRead(at('k2j9x.412.5.N4zi%20Sam')), { seed: parseInt('k2j9x', 36), score: 412, extra: 5, name: '' });
  assert.equal(dareName('fuck you'), '');
  // Markup never survives either way.
  assert.equal(dareRead(at('k2j9x.412.5.%3Cimg%20src%3Dx%3E')).name, 'img srcx');
});

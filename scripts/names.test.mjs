// The kit's rude-name filter (experiments/kit/names.js) and the boards' (workers/lab-ai/src/board.mjs) give the same answer,
// and a dare link or a Haul alias cannot carry a listed word onto another player's screen.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { RUDE, rudeName } from '../experiments/kit/names.js';
import { rudeName as boardRude } from '../workers/lab-ai/src/board.mjs';
import { dareName, dareRead } from '../experiments/kit/dare.js';

// Real names the old anywhere-in-the-name rule refused (lab-b7o, 2026-11-30); Turkish players are an audience.
const INNOCENT = ['Nazim', 'Nazif', 'Nazik', 'NAZİM', 'NAZIM', 'Nazım', 'nazik_7', 'Scunthorpe', 'Penistone', 'Shital', 'Slutsky', 'Pornchai', 'Yamashita', 'Niggli',
  'Sam', 'Essex', 'Dickens', 'Hancock', 'grape', 'Gölge-7', 'Ash', 'Çağla'];
const OFFENSIVE = ['Sh1t head', 'N.a.z.i', 'b1tch', 'f u c k', 'F.u_c-k you', 'sh1t', '5hit head', 'B1TCH', 'xXn1ggaXx', 'a55hole', 'N4zi Sam', 'Sh1t-7', 'Ａｓｓｈｏｌｅ',
  'NaziFan', 'nAzI', 'Nazis', 'motherfucker', 'shithead', 'SH1T', 'Pen1s', 'cuntface', 'ImANazi'];
const samples = [...RUDE, ...RUDE.map(w => w.toUpperCase()), ...INNOCENT, ...OFFENSIVE];

test('the kit filter and the board filter agree', () => {
  for (const name of samples) assert.equal(rudeName(name), boardRude(name), name);
  for (const name of INNOCENT) assert.equal(rudeName(name), false, name);
  for (const name of [...RUDE, ...OFFENSIVE]) assert.equal(rudeName(name), true, name);
});

test('the kit and the board carry the same list and code, line for line', () => {
  const rule = f => readFileSync(new URL(f, import.meta.url), 'utf8').split('\n').filter(l => /^(export )?const (ANY|START|WORD|ALLOW|SWAPS|nameWords|rudeName) /.test(l));
  const kit = rule('../experiments/kit/names.js');
  assert.equal(kit.length, 7);
  assert.deepEqual(rule('../workers/lab-ai/src/board.mjs'), kit);
});

test('a dare link drops a rude name and keeps the dare', () => {
  const at = q => ({ href: `https://play.adamwhite.work/lantern/?dare=${q}` });
  assert.deepEqual(dareRead(at('k2j9x.412.5.Sam')), { seed: parseInt('k2j9x', 36), score: 412, extra: 5, name: 'Sam' });
  assert.deepEqual(dareRead(at('k2j9x.412.5.N4zi%20Sam')), { seed: parseInt('k2j9x', 36), score: 412, extra: 5, name: '' });
  assert.equal(dareName('fuck you'), '');
  // Markup never survives either way.
  assert.equal(dareRead(at('k2j9x.412.5.%3Cimg%20src%3Dx%3E')).name, 'img srcx');
});

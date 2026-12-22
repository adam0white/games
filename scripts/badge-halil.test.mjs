import { test } from 'node:test';
import assert from 'node:assert/strict';
import { halilEnded } from '../experiments/all/badge-halil.js';
import { badges } from '../experiments/all/badges.js';
import { accepts, apply, begin } from '../games/murmur/src/campaign/halil/view.ts';
import { encode, decode, HALIL_SAVE } from '../games/murmur/src/campaign/halil/save.ts';

function play(pick) {
  const inputs = [];
  let story = begin();
  while (story.step.kind !== 'last') {
    assert.ok(inputs.length < 100);
    const input = pick(accepts(story));
    inputs.push(input);
    story = apply(story, input);
  }
  return inputs;
}

function compare(save) {
  assert.equal(halilEnded(save), decode(JSON.stringify(save)).story?.step.kind === 'last');
}

test('Halil alone earns The last page only after the final tap', () => {
  const inputs = play(options => options[0]);
  const ending = taps => {
    const save = JSON.parse(encode(taps));
    return badges({ json: k => k === HALIL_SAVE ? save : null, text: () => null }, Date.now())
      .find(b => b.id === 'ending').earned;
  };
  assert.equal(ending(inputs.slice(0, -1)), false);
  assert.equal(ending(inputs), true);
  assert.equal(ending([...inputs, 'go']), false);
  const save = JSON.parse(encode(inputs));
  for (const invalid of [null, {}, { ...save, format: 'other' }, { ...save, rules: 'h1' }, { ...save, inputs: null }])
    compare(invalid);
});

test('the badge agrees with Murmur on varied paths, interrupted months and altered taps', () => {
  let seed = 123;
  const pick = options => {
    seed = seed * 16807 % 2147483647;
    return options[Math.floor(seed / 2147483647 * options.length)];
  };
  const lengths = new Set();
  for (const choose of [options => options[0], options => options.at(-1), ...Array(20).fill(pick)]) {
    const inputs = play(choose);
    lengths.add(inputs.length);
    const save = JSON.parse(encode(inputs));
    compare(save);
    compare({ ...save, inputs: inputs.slice(0, -1) });
    compare({ ...save, inputs: [...inputs, 'go'] });
    for (let i = 0; i < inputs.length; i += 5) {
      compare({ ...save, inputs: inputs.with(i, inputs[i] === 'go' ? 'quiet' : 'go') });
    }
  }
  assert.ok(lengths.size > 1);
});

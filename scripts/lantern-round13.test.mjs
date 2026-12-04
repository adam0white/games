// Lantern round thirteen (experiments/lantern/NOTES.md, "Round thirteen"): the simulation fixes from the code review, each a case that
// failed on the build before it. Difficulty is untouched: speeds, density, collision, catch radius, grace and prices are as they were.
import test from 'node:test';
import assert from 'node:assert/strict';
import { create, step } from '../experiments/lantern/sim.js?v=25';
import { places } from '../experiments/lantern/modes/race-sim.js?v=10';

const bare = (seed = 7) => { const s = create(seed, 1, false, []); s.rocks = []; s.embers = []; s.powers = []; s.safe = 1e9; s.next = Infinity; return s; };

test('a heart picked up with four hearts keeps four (review F13)', () => {
  const s = bare(); s.hearts = 4;
  const heart = { x: s.x, y: s.y + 0.01, got: false, kind: 'heart' }; s.embers.push(heart);
  for (let i = 0; i < 30 && !heart.got; i++) step(s, s.x);
  assert.equal(heart.got, true, 'the heart was picked up');
  assert.equal(s.hearts, 4, 'a heart never takes one away');
});

test('a heart below the cap still adds one, up to three', () => {
  const s = bare(); s.hearts = 2;
  const heart = { x: s.x, y: s.y + 0.01, got: false, kind: 'heart' }; s.embers.push(heart);
  for (let i = 0; i < 30 && !heart.got; i++) step(s, s.x);
  assert.equal(s.hearts, 3);
});

test('a Flare taken on the tick the flame runs out keeps the run (review F14)', () => {
  const s = bare(); s.light = 1e-9; s.warm = 0;
  s.powers.push({ x: s.x, y: s.y + 0.005, got: false, kind: 'flare', big: false });
  step(s, s.x);
  assert.equal(s.powers[0].got, true, 'the Flare was taken on that tick');
  assert.equal(s.over, null, 'the run goes on');
  step(s, s.x);
  assert.equal(s.light, 1, 'and the next tick fills the flame');
});

test('with no Flare an empty flame still ends the run in the dark', () => {
  const s = bare(); s.light = 1e-9; s.warm = 0;
  step(s, s.x);
  assert.equal(s.over, 'dark');
});

test('race places: equal distance and time share a place (review F7)', () => {
  assert.deepEqual(places([{ d: 100, s: 50 }, { d: 100, s: 50 }, { d: 80, s: 0 }]), [1, 1, 3]);
  assert.deepEqual(places([{ d: 100, s: 50 }, { d: 100, s: 60 }, { d: 80, s: 0 }]), [1, 2, 3]);
});

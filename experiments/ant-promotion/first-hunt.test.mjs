import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ANT, HUNT_FROM, HUNT_WARM, SPAWN_WEIGHTS, create, optionsFor, revive, step } from './sim.js';
import { COVER } from './cover.js';

const stack = level => { const st = [ANT]; while (st.length < level) st.push(optionsFor(st.length)[0].id); return st; };
// The player stands still and cannot be caught, so only the clock and the level decide.
function firstHunt(level, seconds, from = 0) {
  const s = create(4, stack(level), 0, SPAWN_WEIGHTS, true);
  s.t = from;
  for (let i = 0; i < seconds * 60; i++) {
    s.player.safe = 0; step(s, null);
    if (s.events.some(e => e.t === 'hunt')) return s.t - from;
    if (s.dead) revive(s, false), s.player.stack = stack(level);
  }
  return null;
}

test('Wild hunts wait for the level that has cover', () => {
  assert.equal(HUNT_FROM, COVER.from);
  for (const level of [1, 2, 3]) assert.equal(firstHunt(level, 150), null, `level ${level}`);
});

test('from that level the hunts come as before', () => {
  const at = firstHunt(HUNT_FROM, 60);
  assert.ok(at >= 44.9 && at < 60, `first hunt at ${at}`);
});

test('a player who climbs late gets a pause before the first hunt', () => {
  const s = create(4, stack(3), 0, SPAWN_WEIGHTS, true); s.t = 300; s.player.safe = 0; step(s, null);
  s.player.stack = stack(4);
  assert.ok(s.huntAt - s.t > HUNT_WARM - 0.1);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { fillPracticeBar } from '../experiments/kit/check/ant-practice.mjs';
import { create, step, SPAWN_WEIGHTS, FORMS, powerOf } from '../experiments/ant-promotion/sim.js';
import { practiceStack, practiceStage } from '../experiments/ant-promotion/practice.js';

test('Wolf practice reset is observable after six steps in one WebKit frame', () => {
  const wolf = FORMS.find(f => f.name === 'Wolf');
  const s = create(35, practiceStack(wolf), 0, SPAWN_WEIGHTS, true, null, [], { cover: true, teach: false });
  practiceStage(s, wolf);
  step(s, { power: true });
  const prey = s.mobs.find(m => powerOf(m) < wolf.power);
  Object.assign(prey, { x: s.player.x, y: s.player.y });
  step(s, {});
  assert.equal(s.eaten, 1);
  fillPracticeBar(s);
  step(s, {});
  assert.ok(s.events.some(e => e.t === 'full'));
  // index.html handles 'full' inside the step loop. A 100 ms frame can still have five steps left.
  s.choosing = null;
  s.player.xp = 0;
  for (let i = 0; i < 5; i++) step(s, {});
  assert.equal(s.player.xp, 0);
});

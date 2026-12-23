import test from 'node:test';
import assert from 'node:assert/strict';
import { fillPracticeBar } from '../experiments/kit/check/ant-practice.mjs';
import { create, step, SPAWN_WEIGHTS, FORMS, powerOf } from '../experiments/ant-promotion/sim.js';
import { practiceStack, practiceStage, practiceTick } from '../experiments/ant-promotion/practice.js';
import { animals, inert, tryOnce } from '../experiments/ant-promotion/practice-bots.mjs';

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

// lab-jsy: the prey stopped running on the first step, because nothing notices a player who is still safe.
test('the Raptor finds running prey whenever it presses', () => {
  const raptor = FORMS.find(f => f.name === 'Raptor');
  for (const delay of [0, 1, 15, 60, 120, 240]) for (let seed = 1; seed <= 50; seed++) {
    const s = create(seed, practiceStack(raptor), 0, SPAWN_WEIGHTS, false, null, [], { cover: true, teach: false });
    practiceStage(s, raptor);
    const prey = s.mobs.find(m => m.staged && powerOf(m) < raptor.power), away = () => Math.hypot(prey.x - s.player.x, prey.y - s.player.y);
    for (let i = 0; i < delay; i++) {
      const { x, y } = prey; step(s, {}); practiceTick(s);
      assert.ok(prey.alert && Math.hypot(prey.x - x, prey.y - y) * 60 > 80, `seed ${seed}, step ${i}: it is running`);
    }
    const from = away(); step(s, { power: true }); practiceTick(s);
    assert.ok(s.events.some(e => e.t === 'power'), `delay ${delay}, seed ${seed}: the skill works`);
    assert.equal(prey.fx?.go, 'to', 'and has hold of the staged prey');
    for (let i = 0; i < 90 && !prey.gone; i++) { step(s, {}); practiceTick(s); }
    assert.ok(prey.gone || away() < from - 30, `delay ${delay}, seed ${seed}: the prey runs to you`);
  }
});

// Walking at the staged prey eats it within about two seconds. Another must be running, or the skill has nothing to turn.
test('a Raptor that walks at the prey and eats it still finds running prey', () => {
  const raptor = FORMS.find(f => f.name === 'Raptor'); let ate = 0;
  for (const delay of [1, 60, 120, 150]) for (let seed = 1; seed <= 50; seed++) {
    const s = create(seed, practiceStack(raptor), 0, SPAWN_WEIGHTS, false, null, [], { cover: true, teach: false });
    practiceStage(s, raptor);
    const first = s.practicePrey; let dir = { x: 1, y: 0 };
    for (let i = 0; i < delay; i++) {
      const prey = s.mobs.find(m => m.id === first), a = prey && Math.atan2(prey.y - s.player.y, prey.x - s.player.x);
      if (prey) dir = { x: Math.cos(a), y: Math.sin(a) }; // once it is eaten the stick stays where it was
      step(s, dir); practiceTick(s);
    }
    if (!s.mobs.some(m => m.id === first)) ate++;
    step(s, { ...dir, power: true });
    assert.ok(s.events.some(e => e.t === 'power'), `delay ${delay}, seed ${seed}: the skill works`);
  }
  assert.ok(ate >= 100, 'the walk does eat the first prey');
});

// One seed of practice-bots.mjs, which runs eight: every skill shows its own effect, and one that fires and does nothing does not.
test('every practice skill does what it says, and an inert one is caught', () => {
  assert.equal(animals.length, 51);
  for (const F of animals) {
    assert.deepEqual(tryOnce(F, 1), { fired: true, shown: true }, F.name);
    assert.deepEqual(inert(F, () => tryOnce(F, 1)), { fired: true, shown: false }, `${F.name}, inert`);
  }
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { centre, create, DT, half } from './sim.js?v=19';
import { createTutor, startTutor, stepTutor, tutorCanSkip } from './tutorial.js?v=1';

function practice(seed = 2026) {
  const s = create(seed, 1, false, []), tutor = createTutor();
  startTutor(s, tutor);
  return { s, tutor, start: s.x };
}

function steer(run) {
  const { s, tutor, start } = run;
  if (tutor.at === 0) return start + 0.19;
  if (!tutor.item) return s.x;
  const { x, y } = tutor.item;
  if (tutor.at !== 4) return x;
  const c = centre(s, y);
  return c + (x > c ? -1 : 1) * half(s, y) * 0.51;
}

function takeStep(run, aim) {
  const { s, tutor } = run, wanted = aim(run);
  if (Math.abs(wanted - s.x) > 0.014) tutor.steering = true;
  return stepTutor(s, tutor, wanted);
}

function until(run, condition, aim = steer, seconds = 35) {
  for (let i = 0; i < seconds / DT; i++) {
    if (condition(run)) return;
    takeStep(run, aim);
  }
  assert.ok(condition(run), `stalled in lesson ${run.tutor.at} at ${run.s.t}s, repeats ${run.tutor.repeats}`);
}

const stopped = ({ s }) => s.x;

test('six lessons require deliberate actions, using the river simulation', () => {
  for (const seed of [1, 3, 99, 2026, 0x7fffffff]) {
    const run = practice(seed), { s, tutor } = run;
    until(run, () => tutor.at === 4);
    assert.deepEqual(tutor.repeats, [0, 0, 0, 0, 0, 0]);
    assert.equal(s.taken, 3);
    assert.equal(s.hearts, 3);
    until(run, () => tutor.at === 6);
    assert.ok(s.events.includes('push'));
    assert.equal(tutor.item.on, false, 'the practice rock breaks when the field makes contact');
    assert.equal(s.over, null);
    assert.deepEqual(tutor.repeats, [0, 0, 0, 0, 0, 0]);
  }
});

test('waiting never teaches steering, retries slow the water, and Skip is also available after three repeats', () => {
  const run = practice(), { s, tutor } = run, speeds = [s.calm];
  for (let n = 1; n <= 4; n++) {
    until(run, () => tutor.repeats[0] === n, stopped);
    assert.equal(tutor.at, 0);
    assert.equal(s.over, null);
    speeds.push(s.calm);
  }
  assert.ok(speeds[0] > speeds[1] && speeds[1] > speeds[2] && speeds[2] > speeds[3]);
  assert.equal(speeds[3], speeds[4]);
  assert.equal(tutorCanSkip(s, tutor), true);
});

test('getting an ember without steering to it fails after two chances, and a low flame repeats in place', () => {
  const run = practice(), { s, tutor } = run;
  until(run, () => tutor.at === 2 && tutor.item);
  for (let i = 0; i < 2; i++) {
    const ember = tutor.item;
    ember.x = s.x;
    ember.y = s.y + 0.025;
    takeStep(run, stopped);
    assert.equal(ember.got, true, 'the river collected it');
    assert.equal(tutor.at, 2, 'the lesson still requires steering');
    until(run, () => tutor.item && tutor.item !== ember, stopped);
  }
  assert.equal(tutor.repeats[2], 1);
  s.light = 0.11;
  const y = s.y;
  assert.equal(takeStep(run, stopped), 'retry');
  assert.equal(tutor.at, 2);
  assert.ok(s.y > y);
  assert.equal(tutor.repeats[2], 2);
  assert.equal(s.over, null);
  until(run, () => tutor.repeats[2] === 3, stopped);
  assert.equal(tutorCanSkip(s, tutor), true);
});

test('rock impact retries the same lesson without moving the boat back, then three clean dodges advance', () => {
  const run = practice(), { s, tutor } = run;
  until(run, () => tutor.at === 4 && tutor.item);
  const rock = tutor.item, at = s.t;
  const collide = ({ s }) => tutor.item?.x ?? s.x;
  until(run, () => tutor.repeats[4] === 1, collide);
  assert.ok(s.events.includes('hurt'));
  assert.equal(s.impact.cause, 'rock');
  assert.equal(tutor.at, 4);
  assert.ok(Math.abs(s.x - rock.x) < 0.002);
  assert.ok(s.t > at && s.y > rock.y - 0.075);
  assert.equal(s.over, null);
  until(run, () => tutor.at === 5);
  assert.deepEqual(tutor.repeats, [0, 0, 0, 0, 1, 0]);
});

test('a second rock hit shows the lost heart before the next rock arrives', () => {
  const run = practice(), { s, tutor } = run;
  until(run, () => tutor.at === 4 && tutor.item);
  const collide = ({ s }) => tutor.item?.x ?? s.x;
  until(run, () => tutor.repeats[4] === 1, collide);
  assert.equal(s.hearts, 2);
  until(run, () => tutor.repeats[4] === 2, collide);
  assert.equal(s.hearts, 1);
  until(run, () => tutor.item, stopped);
  assert.equal(s.hearts, 2);
});

test('a rock passed without steering and an expired field both require another attempt', () => {
  const run = practice(), { s, tutor } = run;
  until(run, () => tutor.at === 4 && tutor.item);
  const rock = tutor.item;
  rock.x = rock.x0 = s.x + 0.18;
  rock.y = rock.y0 = s.y + 0.07;
  until(run, () => s.y - rock.y > 0.1, stopped);
  assert.equal(tutor.repeats[4], 1, 'passing this rock while idle repeats the lesson');
  assert.ok(!s.events.includes('hurt'));
  assert.equal(tutor.at, 4);
  until(run, () => tutor.at === 5 && tutor.field);
  s.field = DT;
  assert.equal(takeStep(run, stopped), 'retry');
  assert.ok(s.events.includes('fieldEnd'));
  assert.equal(tutor.at, 5);
  until(run, () => tutor.at === 6);
  assert.ok(s.events.includes('push'));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { crossingTrip } from './exile-timetable.mjs';
import { restore } from '../experiments/exile/frontier/simulation.js';
import { snapshot, reopen, forSeat } from '../experiments/exile/hf/host.js';
import { ISLANDS, tideLevel } from '../experiments/exile/frontier/tidewater.js';
import { PLACES } from '../experiments/exile/frontier/valley.js';
import { portLedger } from '../experiments/exile/frontier/coast.js';
import { clockAt } from '../experiments/exile/frontier/mechanics.js';
import { seaVisit, seaGoal } from '../experiments/exile/frontier/story/straits.js';
import { customs, coatPractice, balance } from '../experiments/exile/frontier/story/coat.js';
import { lowWater } from '../experiments/exile/frontier/story/coat-islands.js';
import { deposits } from '../experiments/exile/frontier/story/coat-post.js';
import { mends } from '../experiments/exile/frontier/story/coat-work.js';
import { act, ask, atMill, finish, household, reject, stand, view } from './exile-coat-fixture.mjs';

// Make point-to-point positions explicit. A real voyage would also update
// these two landing counters at the pier. Do not complete a hearing here.
function at(p, site, spot = 'goal') {
  const { x, z } = ISLANDS[site][spot];
  Object.assign(p, { x, z });
  if (!p.coasts.includes(site)) {
    p.coasts.push(site);
    p.stats.landings++;
  }
}
const note = (w, p, id) => ({ kind: 'straits', id, choice: seaVisit(w, p, id).coat.id });

test('Reading at South Roads leaves cargo, declared course, the hearing, xp and other players alone', () => {
  const { w, p } = household(2);
  act(w, p, ask(w, p, 'ivo', 'open'));
  Object.assign(p, { x: PLACES.harbour.x, z: PLACES.harbour.z });
  crossingTrip(w, p, { kind: 'passage' });
  const id = 'roads', next = portLedger(w, p, id).run;
  act(w, p, { kind: 'quaytrade', method: 'load', day: w.day, id, to: next.to });
  act(w, p, { kind: 'course', id: next.to === 'light' ? 'green' : 'light' });
  const old = structuredClone([p.cargo, p.course, w.ports, p.bag, p.xp, p.straits, w.signals, seaGoal(w, p)]);
  const action = note(w, p, id);
  reject(w, p, action); // still on the pier
  at(p, id);
  const projection = forSeat(w, p.id);
  assert.deepEqual(note(projection, projection.players.p1, id), action);
  const info = act(w, p, action);
  assert.match(info.message, /Westlight.*Orchard Priory.*free/);
  assert.equal(coatPractice(info), null);
  assert.deepEqual([p.cargo, p.course, w.ports, p.bag, p.xp, p.straits, w.signals, seaGoal(w, p)], old);
  assert.equal(seaVisit(w, p, id).coat, undefined);
  assert.equal(forSeat(w, 'p2').players.p1.story.coat, undefined);
  reject(w, p, action);
  const after = reopen(snapshot(w)), q = after.players.p1;
  assert.deepEqual([q.cargo, q.course, after.ports, q.bag, q.xp, q.straits, after.signals, seaGoal(after, q)], old);
});

test('A lesson belongs to one physical station and one household. A fresh chart is required after a shared signal.', () => {
  const { w, p } = household(2);
  act(w, p, ask(w, p, 'ivo', 'open'));
  at(p, 'light');
  const stale = note(w, p, 'light');
  const page = seaVisit(w, p, 'light');
  assert.ok(page.choices.length <= 4);
  const lamp = page.choices.find(q => q.key === 'raise');
  assert.ok(lamp);
  act(w, p, { kind: 'straits', id: 'light', choice: lamp.id });
  reject(w, p, stale);
  const reading = note(w, p, 'light');
  at(p, 'green');
  reject(w, p, reading);
  reject(w, p, { ...reading, id: 'green' });
  at(p, 'light');
  const other = w.players.p2;
  at(other, 'light');
  reject(w, other, reading);
  const xp = p.xp, old = structuredClone(p.straits);
  act(w, p, reading);
  assert.deepEqual(p.straits, old);
  assert.equal(p.xp, xp);
  reject(w, p, reading);
  assert.deepEqual(customs(w, p), []);
  const piece = p.gear.find(g => g.id === p.worn.body);
  piece.wear = 41;
  const [work] = mends(w, p);
  assert.deepEqual(work.cost, { rope: 1 });
  const bag = structuredClone(p.bag);
  assert.equal(coatPractice(act(w, p, work.action)), 'seam');
  assert.equal(piece.wear, 100);
  assert.deepEqual(p.bag, { ...bag, rope: bag.rope - 1 });
  assert.deepEqual(reopen(snapshot(w)).players.p1.story.coat, p.story.coat);
});

test('Only real island lessons grant extra choices after the last scene. Partial payments restore after a real Priory visit.', () => {
  const { w, p } = atMill({ loan: true });
  act(w, p, ask(w, p, 'nell', 'tell'));
  assert.deepEqual(customs(w, p), ['tell']);
  stand(w, p, 'dena');
  assert.equal(deposits(w, p).length, 1);
  at(p, 'green');
  assert.deepEqual(customs(w, p), ['tell']);
  act(w, p, note(w, p, 'green'));
  assert.deepEqual(customs(w, p), ['bundle', 'tell']);
  stand(w, p, 'dena');
  act(w, p, deposits(w, p)[1].action);
  assert.equal(balance(p.story.coat), 1);
  assert.deepEqual(reopen(snapshot(w)).players.p1.story.coat, p.story.coat);
  at(p, 'light');
  act(w, p, note(w, p, 'light'));
  assert.deepEqual(customs(w, p), ['seam', 'bundle', 'tell']);
  const changed = structuredClone(w), old = changed.players.p1;
  old.coasts = ['light'];
  old.stats.landings = 1;
  assert.deepEqual(customs(changed, old), []);
  assert.throws(() => restore(JSON.stringify(changed)));
  const invented = structuredClone(w);
  invented.players.p1.story.coat.visits.light.day = w.day + 1;
  assert.throws(() => restore(JSON.stringify(invented)));
  const absent = structuredClone(w);
  delete absent.players.p1.story.coat.visits.green;
  assert.throws(() => restore(JSON.stringify(absent)));
});

test('The passenger rehearses on the wreck with a closed pilot. The new household chooses how to touch the cloth.', () => {
  const { w, p } = household();
  act(w, p, ask(w, p, 'ivo', 'open'));
  at(p, 'arch');
  const before = note(w, p, 'arch');
  w.deceased = ['soren'];
  reject(w, p, before);
  const written = act(w, p, note(w, p, 'arch'));
  assert.doesNotMatch(written.message, /Soren|says|told me/);
  delete w.deceased;
  finish(w, p, 'home', 'tenant plan sign');
  act(w, p, ask(w, p, 'home', 'ask'));
  stand(w, p, 'ivo');
  const scene = view(w, p, 'ivo');
  assert.equal(scene.choices[0].label, 'Hold the pocket');
  assert.equal(scene.choices[1].key, 'watch');
  assert.deepEqual(customs(w, p), []);
});

test('The next low water matches a tick-by-tick reference even one tick before, at and after a low', () => {
  function reference(w) {
    let prior = tideLevel(w);
    for (let dt = 1; dt <= w.dayLength; dt++) {
      const tick = w.tick + dt, value = tideLevel({ ...w, tick });
      if (prior > value && value <= tideLevel({ ...w, tick: tick + 1 })) return tick;
      prior = value;
    }
    assert.fail('No low water within one day');
  }
  for (const seed of [0, 1, 9, 258, 0xffffffff]) {
    const base = { seed, tick: 0, dayLength: 6000 };
    const first = reference(base);
    for (const tick of [0, first - 1, first, first + 1, 5999, 6000, 630321]) {
      const w = { ...base, tick };
      assert.equal(lowWater(w), reference(w));
    }
  }
  const { w, p } = household();
  act(w, p, ask(w, p, 'ivo', 'open'));
  at(p, 'salt');
  const expected = reference({ seed: w.seed, dayLength: w.dayLength, tick: w.tick });
  const text = act(w, p, note(w, p, 'salt')).message;
  assert.ok(text.includes(clockAt(w, expected)));
  assert.ok(text.includes(Math.abs(tideLevel(w)).toFixed(2)));
  assert.doesNotMatch(text, /safe|storm|weather/i);
});

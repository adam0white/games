import assert from 'node:assert/strict';
import test from 'node:test';
import { addPlayer, command, createWorld, tick } from '../experiments/exile/frontier/simulation.js';
import { residentSpot } from '../experiments/exile/frontier/economy.js';
import { visitOffer } from '../experiments/exile/frontier/errands.js';
import { CAST } from '../experiments/exile/frontier/story/people.js';
import { LEARNING_HF } from '../experiments/exile/frontier/rules.js';
import { ensemble } from '../experiments/exile/hf/ensemble.js';
import { at, due, townsfolk } from '../experiments/exile/hf/ensemble-cast.js';
import { books } from '../experiments/exile/hf/ensemble-work.js';
import { effort, stance } from '../experiments/exile/hf/ensemble-watch.js';
import { smith } from '../experiments/exile/hf/forge.js';
import { attach, checkpoint } from '../experiments/exile/hf/kernel.js';
import { time } from '../experiments/exile/hf/people-cast.js';
import { crew, roadBoundary, roadEligible, roadView } from '../experiments/exile/hf/people-roads.js';
import { freeFor } from '../experiments/exile/hf/people-time.js';
import { refresh } from '../experiments/exile/hf/people-world.js';
import { travellers } from '../experiments/exile/hf/travellers.js';

const hour = 3_600_000;
function start(dayLength, difficulty = 'road') {
  const w = createWorld({ seed: 1, full: true, lived: true, difficulty, hf: LEARNING_HF, dayLength });
  return Object.assign(w, { hf: LEARNING_HF, dayLength });
}
function set(w, tick) {
  w.tick = w.dayTime = tick;
}

test('A partial observation reopens on its own calendar. Public finish times round up once.', () => {
  assert.equal(at(125), 8.5 * hour);
  assert.equal(due(8.5 * hour), 125);
  for (const [dayLength, half, ms] of [[6000, 125, 14400], [12000, 250, 7200]]) {
    const w = start(dayLength), group = ensemble(w);
    assert.equal(at(half, w), 8.5 * hour);
    assert.equal(due(8.5 * hour + 1, w), half + 1);
    set(w, 11);
    group.commit(w, w.tick);
    const saved = group.checkpoint();
    assert.equal(saved.civilians.h.until, 8.5 * hour + 4 * ms);
    assert.equal(saved.road.h.until, 8 * hour + (8 + 125) * ms);
    assert.equal(group.activity(w).lev.until, 4 + 4 * half + 1);
    const copy = structuredClone(w), restored = ensemble(copy, saved);
    set(w, 139);
    set(copy, 139);
    group.commit(w, w.tick);
    restored.commit(copy, copy.tick);
    assert.deepEqual(restored.checkpoint(), group.checkpoint());
    assert.deepEqual(restored.activity(copy), group.activity(w));
  }
});

test('Guard alarms and rising keep their physical deadlines', () => {
  for (const w of [start(6000), start(12000)]) {
    const r = { asleep: true, strain: 0 };
    effort(w, r, 'strike', 1);
    assert.equal(r.rising, 9);
    set(w, 249);
    assert.equal(stance(w, r, false).asleep, false);
    set(w, 250);
    assert.equal(stance(w, r, false).asleep, true);
  }
});

test('The drover needs a half hour for lashings and wakes when the wagon leaves', () => {
  const w = start(12000), driver = townsfolk(w).find(c => c.id === 'drover');
  function offer(tick, action) {
    set(w, tick);
    const r = { version: 0, meals: 1 };
    books(w, driver, r, time(w));
    return r.recipes.find(a => a.action === action);
  }
  assert.equal(offer(529, 'check').duration, hour / 2);
  assert.equal(offer(530, 'check'), undefined);
  assert.equal(offer(7200, 'sleep').duration, (9500 - 7200) * 7200);
});

test('Workshop road offers, breaks and public positions use the same rest hour', () => {
  const w = start(12000), c = w.carriers[0], people = crew(w).map(c => c.id);
  const h = { live: true, crew: people, posts: Object.fromEntries(people.map(id => [id, {}])) };
  // 1500 ticks walking, split around a 500-tick break.
  c.trip = { depart: 100, end: 2100, rests: true, to: 'camp' };
  set(w, 100);
  assert.equal(roadBoundary(w, time(w), 20 * hour), 8 * hour + 850 * 7200);
  const accept = ticks => roadEligible(w, h, people[0], { action: 'rest', duration: ticks * 7200 }, time(w));
  set(w, 849);
  assert.equal(accept(500), false);
  set(w, 850);
  assert.equal(roadView(w, h)[0].label, 'Resting on the road');
  assert.equal(accept(250), false);
  assert.equal(accept(500), true);
  assert.equal(roadBoundary(w, time(w), 20 * hour), 8 * hour + 1350 * 7200);
  set(w, 1350);
  assert.match(roadView(w, h)[0].label, /^Walking/);
});

test('Fetching timber and calling on a neighbour take the same ticks. A work shift takes three hours.', () => {
  for (const [dayLength, ms] of [[6000, 14400], [12000, 7200]]) {
    const w = start(dayLength);
    addPlayer(w, 'p1').story.opening = true;
    w.market.crossing.wood = 0;
    w.market.camp.wood = 7;
    w.market.camp.grain = 1;
    const h = { live: true, posts: { ivo: { version: 0, worked: 0 }, mara: { version: 0, worked: 0, notice: true } } };
    function offers(id) {
      return refresh(w, h, CAST.find(c => c.id === id), time(w)).offers;
    }
    assert.equal(offers('ivo').find(a => a.actionId === 'seek').durationMs, 250 * ms);
    const mara = offers('mara'), visit = visitOffer(w, 'mara');
    assert.equal(mara.find(a => a.actionId === 'call').durationMs, (visit.leave + visit.duration) * ms);
    assert.equal(mara.find(a => a.actionId === 'haul').durationMs, 3 * hour);
    Object.assign(w.market.camp, { grain: 0, bread: 0, fish: 0, meal: 0 });
    h.posts.mara.meals = 0;
    h.posts.nell = { notice: false };
    assert.equal(offers('mara').find(a => a.actionId === 'glean').durationMs, 375 * ms);
  }
});

test('A smith needs all 36 bench ticks before the next commitment and time to close the shift', () => {
  const w = start(12000, 'hearth'), seats = travellers(w, {});
  attach(w, undefined, { travellers: seats });
  const p = addPlayer(w, 'p1'), { x, z } = residentSpot(w, 'tam');
  w.tech.push('kiln', 'smith');
  Object.assign(p, { x: x + 1, z });
  Object.assign(p.bag, { wood: 9, iron: 9, coal: 6 });
  tick(w);
  const { h } = checkpoint(w), forge = h.posts.tam.active;
  assert.equal(forge.action, 'smelt');
  const post = { holds: [[37, 70, 'care']] };
  assert.ok(freeFor(w, 'tam', post, time(w), 36 * 7200));
  assert.ok(!freeFor(w, 'tam', post, time(w), 37 * 7200));
  forge.duration = 37 * 7200;
  assert.equal(smith({ w, h }, p), undefined);
  forge.duration += 7200;
  assert.deepEqual(smith({ w, h }, p), { since: 0 });
  // The real clock still holds the original, unmodified shift.
  assert.ok(command(w, p.id, { kind: 'craft', id: 'hammer', smithAt: 0 }).ok);
  for (let i = 0; i < 35; i++) tick(w);
  assert.equal(p.training.skills.bench, undefined);
  tick(w);
  assert.deepEqual(seats.pending(p.id).lastPractice, { bench: 4 });
  assert.equal(seats.checkpoint().p1.h.smithLesson, true);
});

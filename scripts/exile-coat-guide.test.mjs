import test from 'node:test';
import assert from 'node:assert/strict';
import { crossingTrip } from './exile-timetable.mjs';
import { addPlayer } from '../experiments/exile/frontier/simulation.js';
import { context, interactions, nearby } from '../experiments/exile/frontier/life.js';
import { currentGoal, missionPin, pinnedMission, playerGoal } from '../experiments/exile/frontier/wayfinding.js';
import { panelStateKey } from '../experiments/exile/frontier/live-panel.js';
import { mapReading } from '../experiments/exile/frontier/overland.js';
import { entries } from '../experiments/exile/frontier/story/coat-scenes.js';
import { leadMission } from '../experiments/exile/frontier/story/lead.js';
import { deposits } from '../experiments/exile/frontier/story/coat-post.js';
import { sailingLead, seaGoal } from '../experiments/exile/frontier/story/straits.js';
import { openValley, snapshot, reopen } from '../experiments/exile/hf/host.js';
import { ISLANDS } from '../experiments/exile/frontier/tidewater.js';
import { roadBearing } from '../experiments/exile/frontier/bearing.js';
import { HZ, intent, moveHero } from '../experiments/exile/frontier/mechanics.js';
import { bearing, blocked, homeFor, PLACES } from '../experiments/exile/frontier/valley.js';
import { portLedger } from '../experiments/exile/frontier/coast.js';
import { act, ask, finish, household, passOn, row, stand, view } from './exile-coat-fixture.mjs';

function route(w, p, id, site, pin) {
  const list = entries(w, p, context(w, p));
  const lead = leadMission(p, list, pin);
  const goal = playerGoal({ w, p, pin });
  assert.equal(lead.id, id);
  assert.equal(lead.site, site);
  assert.equal(goal.id, id);
  assert.equal(goal.site, site);
  assert.equal(mapReading(w, p, {}, goal).selected, site);
  return goal;
}

test('Opening choice leads to the right charter. An optional entry cannot steal an active commitment.', () => {
  for (const [key, story, site] of [['grain', 'bread', 'mill'], ['cart', 'bread', 'mill'], ['case', 'crown', 'fort']]) {
    const w = openValley({ seed: 258, difficulty: 'hearth' }), p = addPlayer(w, 'p1');
    route(w, p, 'opening', 'camp');
    finish(w, p, 'opening', key);
    route(w, p, story, site);
    const a = { id: 'table', optional: true }, b = { id: 'letter' };
    assert.equal(leadMission(p, [a, b]), b);
    assert.equal(leadMission(p, [a, b], missionPin(p, a)), a);
    assert.equal(leadMission(p, [{ id: 'coatReturn', optional: true }]), undefined);
  }
});

test('The arrow, map and journal move together. Repayment has no default pin and clears only on payment.', () => {
  const { w, p } = household();
  route(w, p, 'coat', 'crossing');
  act(w, p, ask(w, p, 'ivo', 'open'));
  route(w, p, 'coat', 'hill');
  act(w, p, ask(w, p, 'dena', 'borrow'));
  route(w, p, 'keys', 'camp');
  const pay = missionPin(p, row(w, p, 'coatReturn'));
  assert.equal(route(w, p, 'coatReturn', 'hill', pay).here, true);
  stand(w, p, 'home');
  assert.equal(route(w, p, 'coatReturn', 'hill', pay).route, true);
  finish(w, p, 'home', 'tenant plan sign');
  assert.equal(pinnedMission(w, p, pay), null);
  route(w, p, 'coat', 'camp', pay);
  act(w, p, ask(w, p, 'home', 'ask'));
  const family = missionPin(p, row(w, p));
  route(w, p, 'coat', 'crossing');
  route(w, p, 'bread', 'mill', missionPin(p, row(w, p, 'bread')));
  w.unavailable = ['ivo'];
  route(w, p, 'coat', 'camp', family);
  delete w.unavailable;
  route(w, p, 'coat', 'crossing', family);
  const later = missionPin(p, row(w, p, 'coatReturn'));
  stand(w, p, 'dena');
  assert.equal(view(w, p, 'dena').returnSite, 'hill');
  const key = () => panelStateKey(w, p, 'market');
  const before = key();
  act(w, p, deposits(w, p)[0].action);
  assert.notEqual(before, key());
  assert.equal(pinnedMission(w, p, later), null);
  route(w, p, 'coat', 'crossing', later);
  act(w, p, ask(w, p, 'ivo', 'hand'));
  route(w, p, 'bread', 'mill');
  passOn(w, p);
  route(w, p, 'coat', 'mill');
  const saved = reopen(snapshot(w));
  route(saved, saved.players.p1, 'coat', 'mill');
});

test('Holding forward reaches the household chest around the cart and tents, on foot and mounted', () => {
  const { w, p } = household();
  const pin = missionPin(p, row(w, p, 'keys'));
  for (const [x, z] of [[-23, 15], [-50, 23], [-33, 39]]) for (const mounted of [false, true]) {
    const player = { ...p, x, z, mounted, horse: { x, z } };
    const read = () => currentGoal(w, player, pin);
    const road = roadBearing(), radius = mounted ? .57 : .34;
    assert.ok(!blocked(w, x, z, radius) && !nearby(w, player, 'home'));
    road.face(read().point, read);
    for (let i = 0; i < 12 * HZ; i++) {
      const step = road.steer({ x: 0, z: -1 }, i * 1000 / HZ);
      if (step.stop) break;
      assert.ok(step.point.x !== player.x || step.point.z !== player.z, 'The route must lead away from the current position');
      const yaw = bearing(player, step.point);
      moveHero(w, player, intent({ yaw, x: Math.sin(yaw), z: -Math.cos(yaw) }));
      assert.ok(!blocked(w, player.x, player.z, radius));
    }
    assert.ok(!road.active && nearby(w, player, 'home'), 'Chest out of reach from ' + [x, z, mounted]);
    assert.deepEqual(read().point, homeFor('home'));
    assert.ok(interactions(w, player).some(a => a.kind === 'talk' && a.npc === 'home'));
  }
});

test('An active relay owns the road temporarily and leaves a chosen story intact', () => {
  const { w, p } = household();
  stand(w, p, 'home');
  const app = { w, p, pin: missionPin(p, row(w, p)) };
  act(w, p, { kind: 'trial', id: 'relay' });
  assert.equal(playerGoal(app).trial, true);
  assert.equal(pinnedMission(w, p, app.pin).npc, 'ivo');
  w.trial = null; // The full relay acceptance and finish are covered by exile-trial-road.
  assert.equal(playerGoal(app).npc, 'ivo');
});

test('The sea chart keeps an explicit course above its cargo suggestion. Neither changes the investigation.', () => {
  const { w, p } = household();
  Object.assign(p, { x: PLACES.harbour.x, z: PLACES.harbour.z });
  crossingTrip(w, p, { kind: 'passage' });
  const first = seaGoal(w, p), id = 'roads', to = portLedger(w, p, id).run.to;
  act(w, p, { kind: 'quaytrade', id, method: 'load', day: w.day, to });
  assert.equal(sailingLead(w, p).site, to);
  assert.equal(currentGoal(w, p).site, to);
  const course = to === 'light' ? 'green' : 'light';
  act(w, p, { kind: 'course', id: course });
  assert.equal(sailingLead(w, p).site, course);
  assert.equal(currentGoal(w, p).site, course);
  assert.equal(currentGoal(w, p).point, ISLANDS.roads.dock);
  assert.equal(p.cargo.to, to);
  assert.deepEqual(seaGoal(w, p), first);
});

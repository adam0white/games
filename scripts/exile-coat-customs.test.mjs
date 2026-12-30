import assert from 'node:assert/strict';
import test from 'node:test';
import { move, newGamePlus, settle } from '../experiments/exile/hf/playback.js';
import { packPage } from '../experiments/exile/frontier/inventory.js';
import { warningText } from '../experiments/exile/frontier/field-notices.js';
import { panelStateKey } from '../experiments/exile/frontier/live-panel.js';
import { mends } from '../experiments/exile/frontier/story/coat-work.js';
import { fire, landing } from '../experiments/exile/frontier/story/coat-pages.js';
import { act, ask, atMill, finish, founder, reject, view } from './exile-coat-fixture.mjs';

test('An inherited stitch warms a cold traveller on the first day without changing the coat or healing', () => {
  const parent = atMill();
  act(parent.w, parent.p, ask(parent.w, parent.p, 'nell', 'seam'));
  const record = { look: parent.p.look, moves: [] };
  const { w } = newGamePlus({ w: parent.w, record }, { seed: 1, difficulty: 'winter', lived: true }, 'seam');
  const p = w.players.p1;
  const pack = () => packPage({ w, p, panel: {} });
  const gear = () => panelStateKey(w, p, 'gear');
  const warm = gear();
  assert.deepEqual(mends(w, p), []);
  Object.assign(p, { health: 70, warmth: 24, hunger: 60, stamina: 45 });
  const [offer] = mends(w, p);
  assert.ok(offer);
  assert.notEqual(gear(), warm);
  assert.match(pack(), /Line coat/);
  assert.match(pack(), /Warmth \+25/);
  assert.deepEqual(offer.cost, { wool: 1, herb: 1 });
  const before = structuredClone(p.gear);
  for (const change of [{ warmth: 34 }, { swimming: true }, { recovering: true },
    { tradeSlip: { key: 'wool', amount: 1, sold: 0, to: 'mill' } }]) {
    const key = Object.keys(change)[0], prior = p[key];
    Object.assign(p, change);
    reject(w, p, offer.action);
    assert.doesNotMatch(pack(), /Line coat/);
    if (prior === undefined) delete p[key];
    else p[key] = prior;
  }
  act(w, p, offer.action);
  assert.deepEqual([p.warmth, p.health, p.hunger, p.stamina, p.xp], [49, 70, 60, 45, 0]);
  assert.deepEqual(p.gear, before);
  assert.deepEqual([p.bag.wool, p.bag.herb], [0, 0]);
  assert.equal(p.story.opening, null);
  reject(w, p, offer.action);
});

test('A Westlight splice needs real rope, even on Hearth', () => {
  const { w, p } = atMill();
  p.warmth = 20;
  p.bag.fish = p.bag.meal = 0;
  assert.deepEqual(mends(w, p), []);
  p.story.coat.visits = { light: { day: w.day, generation: p.story.generation } };
  p.bag.rope = 1;
  assert.match(warningText({ w, p }), /Pack → Line coat/);
  const [q] = mends(w, p);
  assert.deepEqual(q.cost, { rope: 1 });
  act(w, p, q.action);
  assert.equal(p.bag.rope, 0);
  assert.equal(p.warmth, 45);
});

test('The passenger adds first-hand evidence at the ferry and the fire, even with closed posts', () => {
  const { w, p } = atMill();
  for (const [scene, npc, words] of [[landing, 'ivo', /ferryman.*my name/], [fire, 'nell', /smoke.*ferryman/]]) {
    for (const where of [npc, 'home']) {
      delete w.custom;
      const before = scene(w, p, where);
      w.custom = 'tell';
      const after = scene(w, p, where);
      assert.doesNotMatch(before.text, words);
      assert.match(after.text, words);
      assert.deepEqual(after.choices.map(c => c.key).sort(), before.choices.map(c => c.key).sort());
    }
  }
});

test('Signing discloses what the next holder keeps and what they must practise', () => {
  const game = settle({ seed: 258, difficulty: 'hearth', lived: true });
  const { w } = game, p = w.players.p1;
  move(game, 125, { x: -1 });
  assert.ok(p.training.skills.trail.minutes > 0);
  founder(w, p);
  act(w, p, { kind: 'study', id: 'wind' });
  finish(w, p, 'home', 'tenant plan');
  const text = view(w, p, 'home', 'home').text;
  assert.match(text, /Keeps .*XP, points, talents and your standing with traders\./);
  assert.match(text, /Fresh start Practice and friendships reset\./);
  const xp = p.xp;
  finish(w, p, 'home', 'sign');
  assert.equal(p.xp, xp);
  assert.deepEqual(p.skills, ['wind']);
  assert.deepEqual(p.training.skills, {});
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, addAnt, removeAnt, addFood, foodNear, step, standings } from '../src/sim.mjs';
import { scores } from '../src/net.mjs';
import { NESTS } from '../public/crumbwar/shared/config.js';
import { SCORES, Reader, readScores } from '../public/crumbwar/shared/proto.js';

function board(w, me) {
  const r = new Reader(scores(w, standings(w), me, 2));
  assert.equal(r.u8(), SCORES);
  const s = readScores(r);
  assert.equal(r.n, r.v.byteLength);
  return s;
}

test('Classic closes scoring on the cutoff tick', () => {
  const w = createWorld(1), blue = addAnt(w, 1, false, 0, 0);
  [blue.x, blue.y] = NESTS[1];
  blue.carry = 2;
  w.colonyScore = [100, 99, 0, 0];
  w.tick = w.roundEnd - 1;
  step(w);
  assert.deepEqual([w.lastWinner, ...w.colonyScore, blue.carry], [0, 100, 99, 0, 0, 2]);
});

test('queued lethal bites retain the damage of both attackers', () => {
  const w = createWorld(1);
  for (const colony of [0, 1]) {
    const ant = addAnt(w, colony, false, 0, 0);
    Object.assign(ant, { x: 800 + 20 * colony, y: 800, heading: Math.PI * colony, tier: 2, hp: 2, protectUntil: 0 });
  }
  step(w);
  assert.deepEqual(w.ants.slice(0, 2).map(a => [a.alive, a.kills]), [[false, 1], [false, 1]]);
});

test('pickup at a rounded cell edge preserves the adjacent crumb and free list', () => {
  const w = createWorld(1), a = addAnt(w, 0, false, 0, 0);
  a.x = 300; a.y = 350;
  const picked = addFood(w, 300 - 1e-6, 350, 1), neighbor = addFood(w, 390, 350, 2);
  assert.equal(w.fx[picked], 300);
  step(w);
  assert.equal(a.carry, 1);
  assert.equal(w.fgrid.some(list => list.includes(picked)), false);
  const ids = [];
  foodNear(w, 345, 350, 100, id => ids.push(id));
  assert.deepEqual(ids, [neighbor]);
  a.carry = 0;
  step(w);
  assert.equal(new Set(w.freeFood).size, w.freeFood.length);
});

test('Feast break results retain the exact-mass winner across departure and seat reuse', () => {
  const w = createWorld(1, 'feast'), a = addAnt(w, 0, false, 1, 1), b = addAnt(w, 0, false, 2, 2);
  Object.assign(a, { mass: 30.1, score: 30 });
  Object.assign(b, { mass: 30.8, score: 30 });
  w.tick = w.roundEnd - 1;
  step(w);
  assert.equal(w.lastWinner, b.id);
  assert.deepEqual(board(w, b).winner, { nameA: 2, nameB: 2, bot: false, you: true, score: 30 });
  assert.equal(board(w, b).rank, 1, 'F10: the winner is first in the placement too');
  assert.equal(board(w, a).rank, 2);
  removeAnt(w, b);
  const replacement = addAnt(w, 0, false, 2, 2);
  assert.equal(replacement.id, b.id);
  step(w);
  assert.deepEqual(board(w, replacement).winner, { nameA: 2, nameB: 2, bot: false, you: false, score: 30 });
  w.tick = w.breakUntil - 1;
  step(w);
  assert.equal(board(w, a).winner, undefined);
});

test('F9: a tied colony lead has no single winner at the horn', () => {
  for (const [mode, banks, winner] of [['rush', [143, 126, 143, 143], 255], ['classic', [5, 9, 9, 1], 255],
    ['rush', [143, 126, 140, 143], 255], ['classic', [5, 9, 8, 1], 1], ['rush', [3, 3, 3, 3], 255]]) {
    const w = createWorld(1, mode);
    w.colonyScore = [...banks];
    w.tick = w.roundEnd - 1;
    step(w);
    assert.equal(w.lastWinner, winner, mode + ' ' + banks);
    assert.deepEqual(w.events.find(e => e[0] === 2), [2, winner, 0]);
  }
});

test('Rush award counts and holders survive departure and duplicate names', () => {
  const w = createWorld(1, 'rush'), a = addAnt(w, 0, false, 4, 9), b = addAnt(w, 1, false, 4, 9);
  a.deliveries = 8; b.kills = 4;
  w.tick = w.roundEnd - 1;
  step(w);
  removeAnt(w, a);
  step(w);
  const s = board(w, b);
  assert.deepEqual(s.awards.map(p => [p.count, p.you]), [[8, false], [4, true]]);
});

test('Feast rejects crumbs whose stored coordinates lie inside grass', () => {
  const w = createWorld(1, 'feast');
  const x = 1260 + (90 + 1e-7) * Math.cos(4), y = 1420 + (90 + 1e-7) * Math.sin(4);
  assert.ok(Math.hypot(x - 1260, y - 1420) > 90);
  assert.ok(Math.hypot(Math.fround(x) - 1260, Math.fround(y) - 1420) < 90);
  assert.equal(addFood(w, x, y, 1), -1);
});

test('chewing a new cake in a recycled food slot starts at the first tick', () => {
  const w = createWorld(1, 'feast'), late = addAnt(w, 0, false, 0, 0), first = addAnt(w, 0, false, 1, 1);
  first.x = 800; first.y = 800;
  const cake = addFood(w, 800, 800, 3);
  step(w);
  late.x = 800; late.y = 800;
  for (let i = 1; i < 60; i++) step(w);
  assert.deepEqual([late.chew, first.delivered], [59, 1]);
  assert.equal(addFood(w, 800, 800, 3), cake);
  step(w);
  assert.deepEqual([late.chew, late.delivered, w.fkind[cake]], [1, 0, 3]);
});

test('simultaneous Rush bites on one carrier both count toward the bite goal', () => {
  const w = createWorld(1, 'rush');
  const left = addAnt(w, 0, false, 0, 0), right = addAnt(w, 0, false, 1, 1);
  const carrier = addAnt(w, 1, false, 2, 2);
  Object.assign(left, { x: 780, y: 800, heading: 0, protectUntil: 0, goal: 3, goalIndex: 3 });
  Object.assign(right, { x: 820, y: 800, heading: Math.PI, protectUntil: 0, goal: 3, goalIndex: 3 });
  Object.assign(carrier, { x: 800, y: 800, carry: 1, hp: 1, protectUntil: 0 });
  step(w);
  assert.deepEqual([left.goalIndex, right.goalIndex, carrier.deaths], [4, 4, 1]);
});

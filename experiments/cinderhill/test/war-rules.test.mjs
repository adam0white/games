// Six rules of the war that the page promised and the sim broke (lab-9bu). Each test sets its case up by hand, so a later
// change of map or balance cannot move the case away from what it tests.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, CG, CMD, KIND, MODE, CASTE, TASK, EVENT, MAT, FOOD, REASON, DRAW, TRAILS, PATH_MAX, SURFACE, NEST } from '../war/sim.js';
import { MISSIONS } from '../war/tables.js';

const EMPTY = { seed: 1, blank: true, ants: 0, eggs: 0, larvae: 0, pupae: 0, duskTick: 0 };
const xy = (s, c) => [c % s.L.sw, Math.floor(c / s.L.sw)];
const cell = (s, x, y) => y * s.L.sw + x;
const results = s => { const e = s.drainEvents(), out = []; for (let k = 0; k < e.length; k += 4) if (e[k] === EVENT.RESULT) out.push([e[k + 1], e[k + 2]]); return out; };

test('a full raid takes its soldiers and its workers, whoever stands first in line', () => {
  for (const soldiersFirst of [false, true]) {
    const s = new Sim({ ...EMPTY, sugar: 200 });
    const add = (caste, n) => { for (let k = 0; k < n; k++) s.task[s.spawn(0, caste, s.store[0])] = caste === CASTE.WORKER ? TASK.REST : TASK.GUARD; };
    if (soldiersFirst) { add(CASTE.MAJOR, 6); add(CASTE.WORKER, 40); } else { add(CASTE.WORKER, 40); add(CASTE.MAJOR, 6); }
    s.order({ team: 0, type: CMD.TRAIL, kind: KIND.RAID, level: 3, points: [79, 28] });
    for (let k = 0; k < 40; k++) s.step();
    let majors = 0, workers = 0;
    for (let i = 0; i < s.n; i++) if (s.team[i] === 0 && s.tr[i] === 0) { if (s.caste[i] === CASTE.WORKER) workers++; else majors++; }
    assert.equal(majors, 6, `every soldier goes on a full raid (${soldiersFirst})`);
    assert.equal(workers, 10, 'and a quarter of the workers, no more');
    assert.equal(s.crew[0], 16); assert.equal(s.want[0], 16);
  }
});

test('two hills that starve in the same tick: nobody wins, and hunger is the reason', () => {
  const s = new Sim({ ...EMPTY, sugar: 0, protein: 0, mission: 'summer', seed: 1 });
  for (let k = 0; k < 24000 && !s.result; k++) s.step();
  assert.equal(s.g(0, CG.QUEEN_HP) + s.g(1, CG.QUEEN_HP), 0);
  assert.equal(s.result, DRAW); assert.equal(s.why, REASON.STARVED);
  assert.deepEqual(results(s), [[-1, REASON.STARVED]]);
  for (const t of [0, 1]) assert.ok(!s.deeds(t).some(Boolean), 'no deed is done');
});

test('a queen who starves was not killed; two queens bitten to death in one tick are a draw', () => {
  const starved = new Sim({ ...EMPTY, sugar: 0, mission: 'summer' });
  starved.spawn(0, CASTE.WORKER, starved.store[0]); starved.cg[CG.SUGAR] = 60000;
  for (let k = 0; k < 24000 && !starved.result; k++) starved.step();
  assert.equal(starved.result, 1); assert.equal(starved.why, REASON.STARVED);
  assert.equal(starved.deeds(0)[MISSIONS.summer.deeds.findIndex(d => d.why === 'QUEEN')], false, 'the deed is for killing her');
  const both = new Sim({ ...EMPTY, sugar: 100 }), killed = new Sim({ ...EMPTY, sugar: 100 });
  for (const t of [0, 1]) both.cg[t * CG.SIZE + CG.QUEEN_HP] = 1;
  killed.cg[CG.SIZE + CG.QUEEN_HP] = 1;
  for (const [s, teams] of [[both, [0, 1]], [killed, [0]]]) for (const t of teams) s.spawn(t, CASTE.MAJOR, s.queen[1 - t]);
  both.step(); killed.step();
  assert.equal(both.result, DRAW); assert.equal(both.why, REASON.QUEEN); assert.deepEqual(results(both), [[-1, REASON.QUEEN]]);
  assert.equal(killed.result, 1); assert.equal(killed.why, REASON.QUEEN);
});

test('a raid switched to Hold comes out of the nest and leaves the queen be; one left to press does not', () => {
  const run = hold => {
    const s = new Sim({ ...EMPTY, sugar: 500, tiers: false, traits: [['hold'], []] }), [dx, dy] = xy(s, s.door[1]);
    s.order({ team: 0, type: CMD.TRAIL, kind: KIND.RAID, level: 3, points: [dx, dy] }); s.step();
    for (let k = 0; k < 6; k++) { const i = s.spawn(0, CASTE.MAJOR, s.queen[1]); s.tr[i] = 0; s.task[i] = TASK.OUT; s.inv[i] = 2; }
    for (let k = 0; k < 20; k++) s.step();
    const before = s.g(1, CG.QUEEN_HP); assert.ok(before < s.cfg.queenHp, 'they are at the queen');
    if (hold) s.order({ team: 0, type: CMD.CREW, trail: 0, mode: MODE.HOLD });
    s.step(); const at = s.g(1, CG.QUEEN_HP);
    for (let k = 0; k < 600; k++) s.step();
    let inside = 0, out = 0;
    for (let i = 0; i < s.n; i++) if (s.team[i] === 0 && s.tr[i] === 0) { if (s.layer[i] === NEST && s.owner(s.cellOf(i) - s.L.nestBase) === 1) inside++; else out++; }
    return { lost: at - s.g(1, CG.QUEEN_HP), inside, out };
  };
  assert.deepEqual(run(true), { lost: 0, inside: 0, out: 6 });
  const press = run(false); assert.ok(press.lost > 0, JSON.stringify(press));
});

test('ants walk round a hairpin the player drew, out and home, and a plain trail is as quick as before', () => {
  const s = new Sim({ ...EMPTY, sugar: 200 });
  for (const [x, y] of [[36, 56], [50, 56], [50, 57], [36, 57]]) for (let q = -2; q <= 2; q++) for (let p = -2; p <= 2; p++) s.mat[cell(s, x + p, y + q)] = MAT.OPEN;
  for (let x = 34; x <= 52; x++) for (const y of [55, 56, 57, 58]) s.mat[cell(s, x, y)] = MAT.OPEN;
  s.dirty = true; s.step();
  s.order({ team: 0, type: CMD.TRAIL, kind: KIND.FORAGE, level: 2, points: [36, 56, 50, 56, 50, 57, 36, 57] }); s.step();
  assert.equal(s.trLive[0], 1);
  const F = s.trF[0], P = [...s.trPath.subarray(0, s.trLen[0])], bend = seen => seen.some(c => c % s.L.sw >= 49), start = cell(s, 36, 56), end = cell(s, 36, 57);
  const walk = (from, to, up) => { const seen = [from]; let c = from; while (c !== to && seen.length < 200) { c = s.next(F, c, up); assert.ok(c >= 0, 'there is a next cell'); seen.push(c); } assert.equal(c, to); return seen; };
  assert.ok(bend(walk(start, end, false)), 'out: she goes round the bend');
  assert.ok(bend(walk(end, start, true)), 'home: she comes back round it');
  assert.ok(walk(P[0], end, false).length <= P.length);
  // Straight and slanting trails are walked cell for cell, a corner between two open cells still cut.
  const plain = new Sim({ ...EMPTY, sugar: 200 }), [dx, dy] = xy(plain, plain.door[0]);
  const G = plain.field(null, [cell(plain, dx + 6, dy)]); let c = plain.door[0], n = 0;
  while (G[c] > 0 && n < 50) { c = plain.next(G, c); n++; }
  assert.ok(n <= 6 + 4, `took ${n} steps`);
});

test('The Hunt: only meat off the beetle counts, whether ants died beside the body or before it fell', () => {
  for (const early of [false, true]) {
    const s = new Sim({ ...EMPTY, mission: 'hunt', sugar: 200, seed: 4 }), bc = s.beast[1], meat = s.mission.beast.meat;
    s.pileCell.fill(-1); s.pileAmount.fill(0);
    const corpses = () => { for (let k = 0; k < 30; k++) for (const at of [bc - 1, bc]) s.drop(at, FOOD.PROTEIN, 1); };
    if (early) corpses();
    s.beast[0] = 0; s.beastFalls();
    if (!early) corpses();
    const all = [...s.pileAmount].reduce((a, b) => a + b, 0); assert.equal(all, meat + 60, 'nothing is lost');
    // Workers of team 1 (behind on the head start or not) carry every load off, one by one.
    const o = CG.SIZE + CG.MEAT0, was = s.cg[o]; s.trLive[TRAILS] = 1; s.trKind[TRAILS] = KIND.FORAGE; s.crew[TRAILS] = 0; s.want[TRAILS] = 99;
    let first = 0;
    for (let k = 0; k < all; k++) {
      const i = s.spawn(1, CASTE.WORKER, bc); s.tr[i] = 0; s.task[i] = TASK.OUT; s.atEnd(i, bc, 1, TRAILS); assert.ok(s.carry[i]);
      s.layer[i] = NEST; s.tr[i] = -1; s.trLive[TRAILS] = 0; s.decide(i, s.store[1], 1, CG.SIZE, -1); s.trLive[TRAILS] = 1; s.n--;
      if (k === meat - 1) first = s.cg[o] - was;
    }
    assert.equal(s.cg[o] - was, meat, 'the beetle is worth its own meat, no more');
    assert.equal(first, meat, 'and a worker sent to the body takes that first');
  }
});

test('spitters on either side of a stone walk round it and meet; with a clear line they stand and spit', () => {
  for (const h of [1, 3, 5]) for (const foe of [CASTE.SPITTER, CASTE.MAJOR]) {
    const s = new Sim(EMPTY); for (let y = 30 - h; y <= 30 + h; y++) s.mat[cell(s, 74, y)] = MAT.STONE; s.dirty = true;
    s.spawn(0, CASTE.SPITTER, cell(s, 73, 30)); s.spawn(1, foe, cell(s, 75, 30));
    let hurt = false;
    for (let k = 0; k < 600 && !hurt; k++) { s.step(); hurt = s.n < 2 || s.hp[0] < s.stat[0].hp[s.caste[0]] || s.hp[1] < s.stat[1].hp[s.caste[1]]; }
    assert.ok(hurt, `stone ${2 * h + 1} long, ${foe === CASTE.MAJOR ? 'soldier' : 'spitter'}: nobody was ever hit`);
  }
  const s = new Sim(EMPTY); s.spawn(0, CASTE.SPITTER, cell(s, 72, 30)); s.spawn(1, CASTE.WORKER, cell(s, 74, 30)); s.hp[1] = 200;
  s.step(); const x = s.x[0]; s.step(); s.step();
  assert.equal(s.x[0], x, 'she stands at her reach'); assert.ok(s.hp[1] < 200);
});

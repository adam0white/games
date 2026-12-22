import assert from 'node:assert/strict';
import { create, step, stars, callable, QUACK_CALL, LAST_STAGE, DT, SPEED, GAP, R_MOM, R_DUCK, LINE_MAX, QUACK_TIME, QUACK_SQUEEZE, TRAITS,
  hitAny, moveMom, pathAt, stepDelay, duskRate, WAIT_APART, SETTLE, endlessAhead } from './sim.js';
import { bands, checkpointsReached, routeCheck } from './route.mjs';
import { LEVELS } from './levels.js';
import { G, stageRows } from './difficulty.js';
import { roamX } from './sim.js';
export const HAND_TUNED = 24; // stages 1-24 are hand-placed; 25 on are rows from the endless builder
import { PARS, swift } from './pars.js';
import { LONG_HIDE, LONG_ROAM_ROW, TOUCH, BRUSH } from './sim.js';
import { writeFileSync } from 'node:fs';
import { starFeedback, warningOnScreen, nestMarkerShows, padCueShows, leafLeft, leafQuackCue, LEAF_QUACK, driftMarks } from './feedback.js';

assert.equal(warningOnScreen(-450, 640), false, 'a distant upstream hazard stays quiet');
assert.equal(warningOnScreen(900, 640), false, 'a hazard behind the screen stays quiet');
assert.equal(warningOnScreen(200, 640), true, 'a visible hazard can sound its warning');
// 390 px wide at 3x: the marker top is 79 px below a 47 px inset, and the nest is drawn about .12 pond widths tall below its center.
assert.equal(nestMarkerShows(378 - 40, 378, 1170), false, 'the nest marker stays away while the nest itself shows below it');
assert.equal(nestMarkerShows(378 - 200, 378, 1170), true, 'the nest marker appears once the nest is above the screen');
assert.equal(padCueShows(false, 40, 3.2, 2.4), true, 'the lily-pad cue returns when she swims back down the pond');
assert.equal(padCueShows(false, 40, 3.2, 3.0), false, 'the lily-pad cue stays away while she swims on');

for (const [arrived, hits, scatters, expected] of [
  [3, 0, 0, ['nest']],
  [4, 1, 0, ['heart']],
  [4, 0, 1, ['scatter']],
  [3, 1, 1, ['nest', 'heart', 'scatter']],
  [4, 0, 0, []],
]) {
  assert.deepEqual(starFeedback({ total: 4, arrived: Array(arrived), hits, scatters }), expected);
}


const LOOK = 0.15, STEPS = 30; // sample the next 4.5 s for the whole flock
const DIRS = 10;
const REACTIVE_SAMPLES = 7;

// Where to go next: the nearest waiting duckling not far behind, else the nest (or onward, on the endless pond).
function goalOf(s, careful) { return stepping(s, wantOf(s, careful)); }
// Cross one hazard band at a time: if a band lies between her and the goal, aim for the free water just past it,
// so she can stop there and let the line bunch before the next band (a person sees those calm strips too).
let bandCache = null;
function stepping(s, goal) {
  if (!bandCache || bandCache.s !== s || bandCache.n !== s.hazards.length) bandCache = { s, n: s.hazards.length, list: bands(s, -1, 1e9) };
  const m = s.mom;
  if (goal.y > m.y) { const b = bandCache.list.find(b => b.b > m.y + 0.02 && b.a < goal.y); if (b && b.b + 0.04 < goal.y) return { x: goal.x, y: b.b + 0.04 }; }
  else { const b = [...bandCache.list].reverse().find(b => b.a < m.y - 0.02 && b.b > goal.y); if (b && b.a - 0.04 > goal.y) return { x: goal.x, y: b.a - 0.04 }; }
  return goal;
}
function wantOf(s, careful) {
  const m = s.mom; let best = null, bestD = Infinity;
  if (s.line.length < LINE_MAX) for (const l of s.lost) {
    if (l.y < m.y - 1.6) continue;
    if (!careful && (Math.abs(l.x - m.x) > .16 || l.y < m.y - .12 || l.y > m.y + .70)) continue;
    const d = Math.hypot(l.x - m.x, (l.y - m.y) * (l.y < m.y ? 1.5 : 1));
    if (d < bestD) { bestD = d; best = { x: l.x, y: l.y }; }
  }
  if (best) return best;
  return s.nest ? { x: s.nest.x, y: s.nest.y } : { x: 0.5, y: m.y + 1.5 };
}

// Score one way of moving: go in `dir` (or wait) for a moment, then head for the goal.
function score(s, world, dir, goal, quack, careful) {
  const m = { x: s.mom.x, y: s.mom.y, vx: s.mom.vx, vy: s.mom.vy }, trail = [{ x: m.x, y: m.y }];
  const first = dir === 'wait' ? { x: m.x, y: m.y } : null;
  let cost = 0, momHit = false;
  const ticks = 2;
  const samples = careful ? STEPS : REACTIVE_SAMPLES;
  const delays = s.line.map(f => f.delay), hitF = s.line.map(() => false);
  let qT = quack ? QUACK_TIME : s.quackT;
  for (let j = 1; j <= samples; j++) {
    const phase1 = j * LOOK <= 0.9;
    for (let k = 0; k < ticks; k++) {
      const tt = s.t + ((j - 1) * ticks + k + 1) * LOOK / ticks;
      const target = phase1 ? (first ?? (dir === 'goal' ? goal : { x: m.x + Math.cos(dir) * 0.3, y: m.y + Math.sin(dir) * 0.3 })) : goal;
      moveMom(world, m, target, tt, LOOK / ticks, false);
    }
    trail.push({ x: m.x, y: m.y });
    cost += 1.2 * Math.hypot(goal.x - m.x, goal.y - m.y); // sooner is better
    const t = s.t + j * LOOK, fade = 1 / (1 + j * 0.03);
    if (!momHit && s.safe < j * LOOK && hitAny(world, t, m.x, m.y, R_MOM + 0.02)) { momHit = true; cost += 1000 * fade; }
    if (!careful) continue;
    // each duckling: where it will be at time t, on the old trail or on the new one
    qT = Math.max(0, qT - LOOK); let D = 0;
    for (let i = 0; i < delays.length; i++) {
      D += GAP * TRAITS[s.line[i].trait].gap * (qT > 0 ? QUACK_SQUEEZE : 1);
      delays[i] = stepDelay(delays[i], D, LOOK);
      if (hitF[i]) continue;
      const rel = j * LOOK - delays[i]; let p;
      if (rel <= 0) p = pathAt(s, -rel);
      else { const a = rel / LOOK, i0 = Math.floor(a), f = a - i0, A = trail[i0], B = trail[Math.min(i0 + 1, trail.length - 1)]; p = { x: A.x + (B.x - A.x) * f, y: A.y + (B.y - A.y) * f }; }
      if (hitAny(world, t, p.x, p.y, R_DUCK + 0.015, true)) { hitF[i] = true; cost += 300 * fade; }
    }
  }
  cost += 6 * Math.hypot(goal.x - m.x, goal.y - m.y);
  if (quack) cost += 2; // a quack is spent only when it helps
  return cost;
}

function localWorld(s, careful) {
  const reach = (careful ? STEPS : REACTIVE_SAMPLES) * LOOK * SPEED + .25;
  const gap = Math.max(0, ...s.line.map(f => f.delay));
  // History and future positions are both within these bounds at any sampling time.
  const low = s.mom.y - reach - gap * SPEED;
  const high = s.mom.y + reach + gap * SPEED;
  const hazards = s.hazards.filter(h => h.y0 <= high && h.y1 >= low);
  return { hazards, rocks: s.rocks, reeds: s.reeds, gusts: s.gusts, nest: s.nest };
}

export function planner(careful) {
  let next = 0, choice = null, quackNow = false;
  return s => {
    if (s.t >= next) {
      next = s.t + (careful ? 0.28 : 0.4);
      const goal = goalOf(s, careful), world = localWorld(s, careful);
      const options = ['goal', 'wait'];
      for (let i = 0; i < DIRS; i++) options.push(i / DIRS * Math.PI * 2);
      let best = Infinity; quackNow = false;
      for (const dir of options) for (const q of (careful && s.quackCool <= 0 && s.line.length > 1 ? [false, true] : [false])) {
        const c = score(s, world, dir, goal, q, careful);
        if (c < best) { best = c; choice = dir; quackNow = q; }
      }
      // keep the chosen heading as a point ahead, as a finger would
      choice = { dir: choice, goal };
    } else quackNow = false;
    const m = s.mom, d = choice.dir;
    const target = d === 'wait' ? { x: m.x, y: m.y } : d === 'goal' ? choice.goal : { x: m.x + Math.cos(d) * 0.3, y: m.y + Math.sin(d) * 0.3 };
    return { target, quack: quackNow };
  };
}
// Waypoints are separate from the campaign data. They drive the same eased steering
// and tick loop as a held thumb. A number is a wait at the preceding waypoint.
export const ROUTES = [
  null,
  [],
  [[.73, .86]],
  [[.19, .83], [.23, 1.26]],
  [[.22, .86], [.27, 1.29], [.76, 1.53], [.64, 1.91], [.30, 1.91]],
  [[.50, .83], 0.65, [.50, 1.46]],
  [[.50, .79], [.50, 1.49], 0.8, [.34, 2.20]],
  [[.31, .78], [.22, 1.45]],
  [[.58, .75], [.73, 1.33], [.64, 1.71], .2, [.27, 2.42]],
  [[.84, .80], [.84, 1.30]],
  [[.49, .82], [.59, 1.40]],
  [[.64, .86], [.70, 1.35], [.34, 1.55], [.30, 2.07]],
  [[.77, .81], [.77, 1.34]],
  [[.59, .78], [.58, 1.08], [.30, 1.35], [.38, 1.95], [.82, 2.08]],
  [[.47, .86], [.47, 1.38], [.30, 1.55]],
  [[.76, .90], [.75, 1.53], [.23, 1.91]],
  [[.77, .86], [.77, 1.38]],
  [[.66, .78], [.64, 1.15], [.33, 1.26], [.32, 1.93]],
  [[.51, 1.30], [.51, 1.76], [.26, 1.98]],
  [[.30, 1.46], [.18, 1.80], [.20, 2.10], [.45, 2.55]],
  [],
  [[.45, .70], [.58, 1.20], [.25, 1.55], [.24, 1.94]],
  [[.31, .79], [.21, 1.39], [.18, 2.14], [.37, 2.38], [.74, 2.28]],
  [[.25, .83], [.23, 1.25], [.24, 2.40], [.40, 2.70], [.80, 2.62]],
  [[.73, .76], [.72, .91], [.72, 1.43], [.34, 1.51], [.32, 2.12], [.24, 2.73], [.39, 3.40]],
];

function waypoints(points) {
  let index = 0, until = null;
  return s => {
    const point = points[index];
    if (typeof point === 'number') {
      until ??= s.t + point;
      if (s.t >= until) { index++; until = null; }
      return { target: null };
    }
    if (!point) return { target: s.nest };
    const [x, y] = point;
    if (Math.hypot(s.mom.x - x, s.mom.y - y) < 0.045) index++;
    return { target: { x, y } };
  };
}

const straight = s => ({ target: s.nest });
const idle = () => ({ target: null });
export const SAME_FEEL = [7, 9, 11, 13, 14, 18, 22, 23, 24];
// Tap where the opening ghost taps (or straight ahead when a stage has none), then hold on the nest.
function ghostThenNest() {
  let i = 0;
  return s => {
    const points = LEVELS[s.stage].guide ?? [[.5, .65]];
    if (i < points.length) {
      const [x, y] = points[i];
      if (Math.hypot(s.mom.x - x, s.mom.y - y) < .045) i++;
      else return { target: { x, y } };
    }
    return { target: s.nest };
  };
}
// The same opening, then short taps toward the nest: she stops at each tap, and the next comes a moment later.
function tapper() {
  const opening = ghostThenNest();
  let dest = null, arrived = null;
  return s => {
    const first = opening(s);
    if (first.target !== s.nest) return first;
    if (dest && Math.hypot(s.mom.x - dest.x, s.mom.y - dest.y) < .045) {
      arrived ??= s.t;
      if (s.t - arrived >= .25) dest = null;
    }
    if (!dest) {
      const dx = s.nest.x - s.mom.x, dy = s.nest.y - s.mom.y, k = Math.min(1, .35 / Math.hypot(dx, dy));
      dest = { x: s.mom.x + dx * k, y: s.mom.y + dy * k }; arrived = null;
    }
    return { target: dest };
  };
}
function play(opts, act, limit = 135, sample) {
  const s = create(opts);
  let trace = 0;
  while (!s.over && s.t < limit) {
    const { target, quack } = act(s);
    step(s, target, quack);
    trace = (trace * 31 + Math.round(s.mom.x * 1e4) + Math.round(s.mom.y * 1e4)) % 1e9;
    sample?.(s);
  }
  return { s, trace };
}

// The opening ghost is the first thing a player copies. Follow it, keep its heading for a few seconds,
// and the flock must come through unharmed. Stages 1, 2 and 5 draw their own guides.
export function ghostHarm(stage) {
  const s = create({ stage }), points = LEVELS[stage].guide ?? [[.5, .65]];
  let i = 0;
  while (!s.over && s.t < 12 && i < points.length) {
    const [x, y] = points[i];
    if (Math.hypot(s.mom.x - x, s.mom.y - y) < .045) { i++; continue; }
    step(s, { x, y });
  }
  const last = points.at(-1), prev = points.at(-2) ?? [.5, .35];
  const dx = last[0] - prev[0], dy = last[1] - prev[1], length = Math.hypot(dx, dy);
  const ahead = { x: last[0] + dx / length * .5, y: last[1] + dy / length * .5 }, until = s.t + 3.5;
  while (!s.over && s.t < until) step(s, ahead);
  return s.hits + s.scatters;
}

function campaign() {
  const table = [];
  for (let stage = 1; stage <= HAND_TUNED; stage++) {
    const points = ROUTES[stage], { s } = play({ stage }, waypoints(points), 28);
    const direct = play({ stage }, straight, 28).s;
    table.push({
      level: stage, home: `${s.arrived.length}/${s.total}`, stars: stars(s), seconds: s.t.toFixed(1),
      straight: stars(direct), hits: s.hits, scares: s.scatters,
    });
    assert.equal(play({ stage }, idle, 20).s.arrived.length, 0, `level ${stage} idle`);
  }
  console.table(table);
  assert.ok(table.every(row => row.stars === 3), 'every level has a clean, full-flock route');
  const misled = table.map(row => row.level).filter(stage => ![1, 2, 5].includes(stage) && ghostHarm(stage) > 0);
  assert.deepEqual(misled, [], 'following the opening ghost never leads the flock into harm');
  assert.ok(table.filter(row => row.straight < 3).length >= 14, 'holding straight is worse than route choice');
  // Stages the audit found same-feel or trivial: neither holding straight for the nest nor tapping the default
  // heading (the opening ghost's points, then the nest) may earn two stars. Each still has a 3-star route above.
  const naive = SAME_FEEL.map(stage => ({ stage, straight: stars(play({ stage }, straight, 40).s),
    ghost: stars(play({ stage }, ghostThenNest(), 40).s), taps: stars(play({ stage }, tapper(), 40).s) }));
  console.table(naive);
  assert.deepEqual(naive.filter(row => Math.max(row.straight, row.ghost, row.taps) >= 2).map(row => row.stage), [],
    'no same-feel stage gives two stars to holding straight or tapping the default heading');
  // The search planner from the endless pond also finds the full flock on the retuned stages (it cannot clear 13, a weed stage).
  for (const stage of [9, 14, 18, 23]) assert.equal(stars(play({ stage }, planner(true), 40).s), 3, `planner clears stage ${stage}`);
  const sticky = play({ stage: 12 }, straight, 12).s;
  assert.equal(sticky.hits, 0, 'the mother crosses the weeds unharmed');
  assert.equal(sticky.scatters, 2, 'both followers scatter from the same path');
  const folding = play({ stage: 16 }, straight, 12).s;
  assert.ok(folding.arrived.length < folding.total, 'the line is too long for the folding leaves');
  let pressed = false;
  const closeUp = play({ stage: 16 }, s => {
    const trigger = s.hazards[0].triggeredAt;
    const quack = !pressed && trigger !== null && s.t - trigger > .4;
    pressed ||= quack;
    return { target: s.nest, quack };
  }, 12).s;
  assert.equal(stars(closeUp), 3, 'quacking on the leaf rustle gets the whole line through');
  // The green part of the leaf countdown is the quack that brings all three home while she keeps swimming:
  // a quack on its first tick, and one on its last tick, both give three stars.
  for (const at of ['first', 'last']) {
    let done = false;
    const cued = play({ stage: 16 }, s => {
      const h = s.hazards[0], next = leafQuackCue(h.triggeredAt, s.t + DT);
      const quack = !done && leafQuackCue(h.triggeredAt, s.t) && (at === 'first' || !next);
      done ||= quack;
      return { target: s.nest, quack };
    }, 12).s;
    assert.ok(done, `the leaf cue opened (${at} tick)`);
    assert.equal(stars(cued), 3, `quacking on the ${at} tick of the leaf cue brings all three home`);
  }
  assert.equal(leafLeft(null, 1.55, 3), null, 'untouched leaves show no countdown');
  assert.equal(leafLeft(2, 1.55, 2), 1, 'the countdown starts full');
  assert.ok(Math.abs(leafLeft(2, 1.55, 2 + 1.55 * .75) - .25) < 1e-9, 'the countdown empties as the leaves fold');
  assert.equal(leafLeft(2, 1.55, 3.6), null, 'folded leaves show no countdown');
  assert.ok(LEAF_QUACK.to < 1.55, 'the quack cue closes before the leaves fold');
  // Current: the marks in the water move at the current's own velocity, so they show its direction and strength.
  for (const stage of [18, 19, 20, 21, 23, 24]) for (const h of LEVELS[stage].hazards.filter(h => h.kind === 'current')) {
    const a = driftMarks(h, 3), b = driftMarks(h, 3.1);
    const moved = a.map((m, i) => [b[i].x - m.x, b[i].y - m.y]).filter(([dx, dy]) => dy > 0);
    assert.ok(moved.length >= a.length - 3, `stage ${stage}: most marks keep drifting over a tenth of a second`);
    for (const [dx, dy] of moved) {
      assert.ok(Math.abs(dx - h.dx * .1) < 1e-9 && Math.abs(dy - h.dy * .1) < 1e-9, `stage ${stage}: a mark moves with the current`);
    }
    assert.ok(a.every(m => m.y >= h.y0 && m.y <= h.y1 && Math.abs(m.x - h.x) < h.w + Math.abs(h.dx) * (h.y1 - h.y0) / h.dy), `stage ${stage}: marks stay in the current`);
  }
  const weak = driftMarks({ x: .5, y0: 0, y1: 1, w: .2, dx: 0, dy: .29 }, 1)[0], strong = driftMarks({ x: .5, y0: 0, y1: 1, w: .2, dx: .1, dy: .29 }, 1)[0];
  assert.ok(strong.len > weak.len && strong.angle > weak.angle, 'a stronger, slanted current draws longer, tilted marks');
  const dash = play({ stage: 20 }, s => {
    s.hazards.length = 0;
    return straight(s);
  }, 10).s;
  assert.equal(dash.why, 'dusk', 'the direct dash times out without the current');

  nestDropOff();
  marshLake();

  const opts = { stage: 24, seed: 0xffffffff };
  const a = play(opts, waypoints(ROUTES[24]));
  const b = play(opts, waypoints(ROUTES[24]));
  assert.equal(a.trace, b.trace, 'campaign fixed-tick determinism');
  assert.deepEqual(a.s, b.s, 'campaign resulting state');
}

// Marsh and Lake (stages 25-40). Each must be finishable by the search planner using the player's own input (a
// target point and the quack), an idle player must bring nobody home, and holding straight for the nest must do
// worse than the planner on most stages. Each new idea is then switched off (--off) on its lesson stage, and the
// outcome for a plain player must move: the idea changes what happens, it is not scenery.
// A quack calls the waiting ducklings inside the ring (QUACK_CALL). One outside stays, one with a log in between goes
// back unharmed, and calling alone gives no same-feel stage away.
function calling() {
  const pond = (x, y, extra) => { const s = create({ stage: 2 }); s.hazards = []; s.rocks = []; s.line = []; s.arrived = [{}, {}, {}]; s.lost = [{ ...s.lost[0], x, y, flee: 0 }]; Object.assign(s.mom, { x: .5, y: .5, vx: 0, vy: 0 }); extra?.(s); return s; };
  const wait = s => { const seen = []; step(s, null, true); seen.push(...s.events); for (let i = 0; i < 120; i++) { step(s, null); seen.push(...s.events); } return seen.map(e => e.type); };
  const near = pond(.5 + QUACK_CALL - .01, .5), far = pond(.5 + QUACK_CALL + .01, .5);
  assert.ok(wait(near).includes('join') && near.line.length === 1, 'a duckling inside the ring swims to her');
  assert.ok(!wait(far).includes('quack') && far.lost.length === 1 && far.quackCool === 0, 'one outside stays, and the quack is not spent');
  const row = create({ stage: 25 }).hazards.find(h => h.kind === 'log');
  const cut = pond(.5, .5, s => { s.safe = 99; s.hazards = [{ ...row, half: 2, y: .6, y0: .54, y1: .66 }]; s.lost[0].y = .5 + QUACK_CALL - .01; }), home = cut.lost[0].y;
  let back = false; for (let i = 0; i < 1200 && !back; i++) { step(cut, null, true); back = cut.events.some(e => e.type === 'uncall'); }
  assert.ok(back && cut.lost.length === 1 && cut.lost[0].y === home && !cut.lost[0].scared && !cut.scatters, 'a log in between sends it back unharmed');
  const held = act => s => ({ ...act(s), quack: callable(s).length > 0 });
  assert.deepEqual(SAME_FEEL.filter(stage => Math.max(...[straight, tapper()].map(a => stars(play({ stage }, held(a), 40).s))) >= 2), [], 'straight on with a quack for every duckling in the ring earns no two stars there');
  console.log('calling: ring, refusal, log and same-feel stages pass');
}

function marshLake() {
  const table = [], first = HAND_TUNED + 1;
  for (let stage = first; stage <= LAST_STAGE; stage++) {
    const p = play({ stage }, planner(true), 90).s, d = play({ stage }, straight, 90).s, i = play({ stage }, idle, 60).s;
    table.push({ stage, need: LEVELS[stage].need, total: p.total, planner: `${stars(p)}★ ${p.arrived.length}/${p.total}`, seconds: +p.t.toFixed(1),
      straight: `${stars(d)}★ ${d.arrived.length}`, idle: i.arrived.length, ps: stars(p), ds: stars(d) });
  }
  console.table(table.map(({ ps, ds, ...row }) => row));
  assert.ok(table.every(r => r.ps === 3), 'the planner brings the whole flock home unharmed on every Marsh and Lake stage: three stars are possible');
  assert.ok(table.every(r => r.idle === 0), 'an idle player brings nobody home');
  assert.ok(table.filter(r => r.ds < r.ps).length >= 13, 'holding straight for the nest is worse than choosing a route');
  // Difficulty: every scalar on the one gradient is sane from the first row to far past the last stage.
  assert.deepEqual(G.problems([0, 1, 2, 4, 6, 10, 15, 20, 40, 80]), [], 'the gradient hardens early, keeps moving and keeps its promises');
  assert.ok(G.at(stageRows(LAST_STAGE)).logSpeed <= 0.21 && G.at(1e6).pikeW <= 1.4, 'promises hold far past the top');
  // ...and on the hazards themselves, after each row's own variation (sweep 2026-12-02: endless seed 1 laid a 4.40 s
  // pike lap at row 114 and a 0.2115 log at row 278). 400 endless rows on six seeds.
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const s = create({ endless: true, seed });
    for (let k = 0; k < 400; k++) { s.mom.y = s.top - 3.49; endlessAhead(s); }
    const logs = s.hazards.filter(h => h.kind === 'log'), pikes = s.hazards.filter(h => h.kind === 'pike');
    assert.ok(logs.every(h => h.speed <= 0.21 + 1e-12), `seed ${seed}: a log at ${Math.max(...logs.map(h => h.speed)).toFixed(4)} widths a second`);
    assert.ok(pikes.every(h => 2 * Math.PI / Math.abs(h.w) >= 4.5 - 1e-9), `seed ${seed}: a pike lap of ${(2 * Math.PI / Math.max(...pikes.map(h => Math.abs(h.w)))).toFixed(3)} s`);
  }

  // Each idea switched off on its lesson stage. A plain player (straight for the nest) must fare differently.
  const off = {
    log: s => { s.hazards = s.hazards.filter(h => h.kind !== 'log'); },
    pike: s => { s.hazards = s.hazards.filter(h => h.kind !== 'pike'); },
    turtle: s => { s.hazards = s.hazards.filter(h => h.kind !== 'turtle'); },
    bike: s => { s.hazards = s.hazards.filter(h => h.kind !== 'bike'); },
    heron: s => { s.hazards = s.hazards.filter(h => h.kind !== 'heron'); },
    gust: s => { s.hazards = s.hazards.filter(h => h.kind !== 'gust'); s.gusts = []; },
  };
  // Across 12 layouts of each lesson stage (seeds 1-12), a plain player who sweeps up the waiting birds by height and
  // then swims home is harmed (a hit or a scare) far more often with the new thing than with it switched off.
  const sweep = s => { const l = [...s.lost].sort((a, b) => a.y - b.y)[0]; return { target: l ? { x: l.x, y: l.y } : s.nest }; };
  const rows = [];
  for (let stage = first; stage <= LAST_STAGE; stage++) {
    const kind = LEVELS[stage].lesson; if (!off[kind]) continue;
    let harmOn = 0, harmOff = 0, tOn = 0, tOff = 0;
    for (let seed = 1; seed <= 12; seed++) for (const cut of [false, true]) {
      const s = create({ stage, seed }); if (cut) off[kind](s);
      while (!s.over && s.t < 40) step(s, sweep(s).target);
      const harmed = s.hits + s.scatters > 0 ? 1 : 0;
      if (cut) { harmOff += harmed; tOff += s.t; } else { harmOn += harmed; tOn += s.t; }
    }
    // The layout the stage ships with (its own seed): the sweeper is harmed with the thing, unharmed without it.
    const own = cut => { const s = create({ stage }); if (cut) off[kind](s); while (!s.over && s.t < 40) step(s, sweep(s).target); return s.hits + s.scatters; };
    assert.ok(own(false) > 0 && own(true) === 0, `stage ${stage}: on its own layout, the ${kind} is what costs the plain player`);
    rows.push({ stage, kind, harmedOn: `${harmOn}/12`, harmedOff: `${harmOff}/12`, secondsOn: +(tOn / 12).toFixed(1), secondsOff: +(tOff / 12).toFixed(1),
      moved: harmOn - harmOff >= 3 });
  }
  console.table(rows);
  assert.deepEqual(rows.filter(r => !r.moved).map(r => r.kind), [], 'every new hazard changes a plain player\'s outcome on its lesson stage');
  // The straggler: a player who swims to where it was at the start, looks for half a second, then heads home,
  // misses it while it paddles; with it held still the same player takes it.
  const stage = LEVELS.findIndex(l => l?.lesson === 'roam');
  const aimFirst = () => { let spot = null, there = null; return s => {
    if (!spot) { const l = s.lost.find(l => l.roam) ?? s.lost[0]; spot = { x: l.x, y: l.y }; }
    if (there == null && Math.hypot(s.mom.x - spot.x, s.mom.y - spot.y) < .03) there = s.t;
    return { target: there == null || s.t - there < .5 ? spot : s.nest }; }; };
  // Over 12 layouts of the stage: how often the straggler came home with this player, moving and held still.
  let moving = 0, held = 0;
  for (let seed = 1; seed <= 12; seed++) for (const hold of [false, true]) {
    const s = create({ stage, seed }), id = s.lost.find(l => l.roam)?.id; if (hold) for (const l of s.lost) delete l.roam;
    const act = aimFirst(); while (!s.over && s.t < 40) step(s, act(s).target);
    const home = s.arrived.some(f => f.id === id) ? 1 : 0; if (hold) held += home; else moving += home;
  }
  console.log(`straggler stage ${stage}, 12 layouts: aim at its first spot -> taken ${moving}/12; held still -> ${held}/12`);
  assert.ok(held - moving >= 4, 'a straggler that paddles away is missed by a player who aims where it was');
  assert.ok(Math.abs(roamX({ cx: .5, ax: .3, w: 1, ph: 0 }, Math.PI / 2) - .8) < 1e-9, 'roamX swings to the far side');
}

// Second cold play: the level ended the moment she brushed the nest, while the player was steering past it
// for a last waiting duckling (stages 4, 8 and 9 each ended at one star). The nest is a drop-off now.
function nestDropOff() {
  // Stage 4: follow the authored route but end it in the nest before the last duckling, then go back for it.
  const route = ROUTES[4], last = route.at(-1);
  let phase = 0, i = 0, settledAt = null;
  const s = create({ stage: 4 });
  while (!s.over && s.t < 40) {
    let target;
    if (phase === 0) { // the route up to the last waypoint, then the nest
      if (i < route.length - 1) { const [x, y] = route[i]; if (Math.hypot(s.mom.x - x, s.mom.y - y) < .045) i++; target = { x, y }; }
      else target = s.nest;
      if (s.home && !s.line.length) phase = 1;
    } else if (phase === 1) { // out of the nest to the last waiting bird, then home
      target = s.lost.length ? { x: s.lost[0].x, y: s.lost[0].y } : s.nest;
      if (!s.lost.length) phase = 2;
    } else target = s.nest;
    step(s, target);
  }
  assert.equal(s.over, 'nest', 'stage 4: leaving the nest for the last duckling still ends at the nest');
  assert.equal(s.arrived.length, s.total, 'stage 4: the birds dropped at the nest stay home while she fetches the last');
  assert.equal(stars(s), 3, 'stage 4: the fetched duckling counts for the third star');
  assert.ok(last, 'stage 4 has a route');
  // Staying in the nest with enough home and a bird still waiting ends the level after SETTLE seconds, not at once.
  const stay = create({ stage: 4 });
  for (const [x, y] of route.slice(0, 3)) while (!stay.over && Math.hypot(stay.mom.x - x, stay.mom.y - y) >= .045) step(stay, { x, y });
  while (!stay.over && stay.t < 40) {
    step(stay, stay.nest);
    if (stay.home && !stay.line.length && settledAt === null) settledAt = stay.t;
  }
  assert.equal(stay.over, 'nest', 'staying in the nest with enough home ends the level');
  assert.ok(stay.lost.length > 0 && stay.arrived.length >= LEVELS[4].need, 'it ended with a duckling still waiting');
  assert.ok(Math.abs(stay.t - settledAt - SETTLE) < .05, `it ended ${SETTLE} s after the line was home, not at once`);
  // Birds dropped at the nest stay won: leaving with enough home and running out of time still clears the level.
  const late = create({ stage: 4 });
  for (const [x, y] of route.slice(0, 3)) while (!late.over && Math.hypot(late.mom.x - x, late.mom.y - y) >= .045) step(late, { x, y });
  while (!late.over && !(late.home && !late.line.length)) step(late, late.nest);
  assert.ok(!late.over && late.arrived.length >= LEVELS[4].need && late.lost.length > 0, 'enough home with one still waiting');
  late.time = late.t + 3; // stage 4 has no clock; give it one that runs out while she is away
  while (!late.over) step(late, { x: late.nest.x, y: late.nest.y - .4 });
  assert.equal(late.over, 'nest', `leaving the nest with enough home and running out (${late.why}) still clears the level`);
  assert.equal(stars(late), 1);
  // Too few birds left anywhere to make the minimum ends the level at once, with the reason.
  const doomed = create({ stage: 8 });
  step(doomed, null);
  doomed.lost.length = 0; doomed.line.length = 1;
  step(doomed, null);
  assert.equal(doomed.why, 'short', 'a level that can no longer be won ends as short at once');
}

// Let the game decide the sunset tick. Move a pad under the stationary flock on each scheduled tick.
function checkRouteSunlight() {
  function simulate(arrivals) {
    const s = create({ endless: true, seed: 202 });
    let tick = 0, reached = 0;
    while (!s.over) {
      tick++;
      if (arrivals.includes(tick)) s.checkpoints.push({ y: s.mom.y - 0.01, got: false });
      step(s, null);
      reached += s.events.filter(e => e.type === 'check').length;
    }
    assert.equal(s.why, 'dusk');
    return { tick, reached };
  }
  const last = simulate([]).tick;
  const extended = simulate([last]).tick;
  for (const arrivals of [[last], [last + 1], [last, extended], [last, extended + 1]]) {
    assert.equal(checkpointsReached(arrivals, 2), simulate(arrivals).reached, `route sunlight on ticks ${arrivals}`);
  }
}

function endless() {
  const table = [], totals = { competent: [], average: [] };
  const times = [25, 50, 75, 100], cuts = Object.fromEntries(times.map(t => [t, [0, 0]]));
  for (let k = 1; k <= 12; k++) {
    const seed = k * 101;
    const out = { seed };
    for (const [i, label] of ['competent', 'average'].entries()) {
      const { s } = play({ endless: true, seed }, planner(i === 0));
      totals[label].push(s);
      out[label] = `${s.t.toFixed(1)}s / ${s.score} / ${s.why ?? 'alive'}`;
      for (const t of times) if (s.t >= t) cuts[t][i]++;
    }
    table.push(out);
  }
  console.table(table);
  console.table(times.map(t => ({ seconds: t, drain: duskRate(t).toFixed(2), competent: cuts[t][0], average: cuts[t][1] })));
  const repeat = () => play({ endless: true, seed: 202 }, planner(true));
  assert.equal(repeat().trace, repeat().trace, 'endless fixed-tick determinism');
  // A scattered duckling that swims back is a rescue, not new points: scattering must not pay.
  let rejoins = 0, rejoinPoints = 0;
  for (let k = 1; k <= 12 && rejoins < 3; k++) {
    let before = 0;
    play({ endless: true, seed: k * 101 }, planner(true), 135, s => {
      const again = s.events.filter(e => e.type === 'join' && e.again).length;
      if (again && !s.events.some(e => e.type !== 'join')) { rejoins += again; rejoinPoints += s.score - before; }
      before = s.score;
    });
  }
  assert.ok(rejoins > 0, 'the competent planner re-rescues at least one scattered duckling');
  assert.equal(rejoinPoints, 0, 're-rescuing a scattered duckling scores nothing');
  const idleRun = play({ endless: true, seed: 101 }, idle).s;
  assert.equal(idleRun.score, 0);
  // On the curve (difficulty.js) the medians are where the old linear rule left them (competent 71.6 s before, 70.0 s
  // now; average 42.3 s before, 43.5 s now) but the spread is wider: one hard layout (seed 707) ends at 47 s.
  for (const [label, lo, hi] of [['competent', 45, 120], ['average', 25, 65]]) {
    const runs = totals[label];
    assert.ok(runs.every(s => s.over), `${label}: runs reach an ending`);
    assert.ok(runs.every(s => s.t >= lo && s.t <= hi), `${label}: all 12 runs inside the duration range`);
  }
  assert.ok(totals.competent.filter((s, i) => s.score > totals.average[i].score).length >= 9);
  const route = routeCheck(202, { yEnd: 15, n: 10 });
  assert.ok(route.ok, 'full-flock route on the double-log regression seed');
  assert.equal(route.checkpoints, 1, 'only the first of four pads can refill this route');
  assert.equal(route.dusk, 6.66, 'the second pad is beyond dusk');
  for (const yEnd of [10.13, 15]) {
    assert.equal(routeCheck(202, { yEnd, n: 6 }).checkpoints, 3, 'the wait at the next band cannot delay the third pad');
  }
  checkRouteSunlight();
  removals();
}

// Endless "vanished" ducklings: log every removal from the line with its reason over many seeds.
// Every removal must come with an event the page draws, and a scattered bird must wait where it can be
// counted, apart from the other waiting birds (two birds on one spot read as one, so the other vanished).
function removals() {
  const chaser = s => {
    const m = s.mom, near = s.lost.filter(l => l.y > m.y - .3).sort((a, b) => Math.hypot(a.x - m.x, a.y - m.y) - Math.hypot(b.x - m.x, b.y - m.y))[0];
    return { target: near ? { x: near.x, y: near.y } : { x: .5, y: m.y + .5 } };
  };
  let scatters = 0, silent = 0, stacked = 0;
  for (let k = 1; k <= 24; k++) for (const act of [chaser, planner(false)]) {
    let before = new Set();
    play({ endless: true, seed: k * 37 + 11 }, act, 90, s => {
      const told = new Set(s.events.filter(e => ['scatter', 'gone', 'arrive'].includes(e.type)).map(e => e.id));
      for (const id of before) if (!s.line.some(f => f.id === id) && !told.has(id)) silent++;
      for (const e of s.events.filter(e => e.type === 'scatter')) {
        scatters++;
        if (s.lost.some(l => l.id !== e.id && Math.hypot(l.x - e.tx, l.y - e.ty) < WAIT_APART)) stacked++;
      }
      before = new Set(s.line.map(f => f.id));
    });
  }
  console.log(`endless removals: ${scatters} scatters, ${silent} without an event, ${stacked} on top of another waiting bird`);
  assert.ok(scatters > 100, 'the removal search sees enough scatters');
  assert.equal(silent, 0, 'every duckling that leaves the line has a drawn reason');
  assert.equal(stacked, 0, 'a scattered duckling never waits on top of another waiting duckling');
}

// ---------------------------------------------------------------- time feathers (2026-12-22)
// A par for every stage (pars.js): the authored route's time (1 to 24) or the planner's (25 to 40) times PAR_SLACK,
// rounded up to a whole second. `node bots.mjs pars` rewrites pars.js; a plain run fails when the file is stale.
export const PAR_SLACK = 1.25;
const bestOf = stage => ROUTES[stage] ? waypoints(ROUTES[stage]) : planner(true);
// The same hands, every decision LAG ticks late: a player who reacts 150 ms after the bot would.
const lagged = (act, ticks) => { const q = []; return s => { q.push(act(s)); return q.length > ticks ? q.shift() : { target: null }; }; };
const parOf = stage => Math.ceil(play({ stage }, bestOf(stage)).s.t * PAR_SLACK - 1e-9);
function feathers() {
  const made = Array.from({ length: LAST_STAGE }, (_, i) => parOf(i + 1));
  assert.deepEqual(PARS.slice(1), made, 'pars.js is what `node bots.mjs pars` writes');
  const earns = (stage, act, limit = 135) => { const { s } = play({ stage }, act, limit); return stars(s) === 3 && swift(stage, s.t); };
  const who = { best: [], lag: [], straight: [], hurried: [] };
  for (let stage = 1; stage <= LAST_STAGE; stage++) {
    if (earns(stage, bestOf(stage))) who.best.push(stage);
    if (earns(stage, lagged(bestOf(stage), 9))) who.lag.push(stage);
    if (earns(stage, straight, 60)) who.straight.push(stage);
    if (earns(stage, planner(false), 60)) who.hurried.push(stage);
  }
  console.log(`time feathers: route or planner ${who.best.length}/${LAST_STAGE}, 150 ms late ${who.lag.length}/${LAST_STAGE}, straight for the nest on ${who.straight.join(' ') || 'none'}, hurried bot on ${who.hurried.join(' ') || 'none'}`);
  assert.equal(who.best.length, LAST_STAGE, 'the route or the planner earns every feather');
  assert.ok(who.lag.length >= 34, 'a hand 150 ms late still earns at least 34 feathers');
  // Stages 1, 3, 10 and 20 give three stars to holding straight for the nest at the route's own pace (the plan's line was 3).
  assert.ok(who.straight.length <= 4, 'holding straight for the nest earns a feather on at most 4 stages');
  assert.ok(who.hurried.length <= 8, 'the hurried bot earns a feather on at most 8 stages');
}
// ---------------------------------------------------------------- Long day (2026-12-22)
// The extra endless mode: a steady sun, stragglers from row 12, and an end at nine hidden ducklings. Its pass lines:
// a competent player lasts minutes and some pass minute 5, nobody passes minute 12, and the average bot scores far less.
function longDay() {
  const runs = { competent: [], average: [] };
  for (let k = 1; k <= 12; k++) for (const [label, careful] of [['competent', true], ['average', false]]) {
    runs[label].push(play({ endless: true, seed: k * 101, rule: 'long' }, planner(careful), 800).s);
  }
  const median = list => { const a = [...list].sort((x, y) => x - y); return (a[5] + a[6]) / 2; };
  const row = label => {
    const list = runs[label], t = list.map(s => s.t), why = {};
    for (const s of list) why[s.why ?? 'alive'] = (why[s.why ?? 'alive'] || 0) + 1;
    return { bot: label, 'seconds min': Math.min(...t).toFixed(0), median: median(t).toFixed(0), max: Math.max(...t).toFixed(0), 'past 5 min': t.filter(v => v >= 300).length, 'past 12 min': t.filter(v => v >= 720).length, 'median score': median(list.map(s => s.score)), ends: JSON.stringify(why) };
  };
  console.log('Long day, 12 seeds');
  console.table([row('competent'), row('average')]);
  const ct = runs.competent.map(s => s.t), at = runs.average.map(s => s.t);
  assert.ok(median(ct) >= 180 && median(ct) <= 300, `Long day: the competent median is 3 to 5 minutes (${median(ct).toFixed(0)} s)`);
  assert.ok(ct.filter(v => v >= 300).length >= 2, 'Long day: at least 2 of 12 competent runs pass minute 5');
  assert.ok([...ct, ...at].every(v => v < 720), 'Long day: no run passes minute 12');
  assert.ok(runs.competent.concat(runs.average).every(s => s.over), 'Long day: every run ends');
  assert.ok(median(runs.average.map(s => s.score)) < median(runs.competent.map(s => s.score)) / 2, 'Long day: the average bot scores under half the competent bot');
  assert.ok(runs.competent.some(s => s.lost.some(l => l.roam) || s.rowCount > LONG_ROAM_ROW), 'Long day: the pond reaches the straggler rows');
  // The same seed without the rule is the endless pond, key for key: the rule adds its key only when asked for.
  assert.ok(!('long' in create({ endless: true, seed: 202 })), 'the endless pond carries no Long day key');
  assert.equal(JSON.stringify(create({ endless: true, seed: 202, rule: 'none' })), JSON.stringify(create({ endless: true, seed: 202 })), 'an unknown rule is the endless pond');
}
// ---------------------------------------------------------------- Brush pickup (setting reach, 2026-12-22)
// A pass 0.10 from a waiting bird takes it with the brush radius and not with the default one; the default state has no key.
function reach() {
  const pass = opts => {
    const s = create({ stage: 2, seed: 1, ...opts }), l = s.lost[0], x = l.x + 0.10;
    s.mom.x = x; s.mom.y = l.y - 0.2;
    for (let i = 0; i < 90 && !s.over; i++) step(s, { x, y: l.y + 0.3 }, false);
    return s.joins;
  };
  assert.ok(TOUCH < 0.10 && 0.10 < BRUSH);
  assert.equal(pass({}), 0, 'reach: the default pickup does not take a bird 0.10 away');
  assert.ok(pass({ reach: BRUSH }) >= 1, 'reach: the brush pickup takes it');
  assert.ok(!('reach' in create({ stage: 1, seed: 1 })) && !('reach' in create({ stage: 1, seed: 1, reach: TOUCH })), 'reach: the default state has no key');
  console.log('brush pickup: a pass 0.10 away takes the bird with the setting on, and not without it');
}
function writePars() {
  const pars = Array.from({ length: LAST_STAGE }, (_, i) => parOf(i + 1));
  const text = `// Time feathers: a par time for every stage, in game seconds from the first touch. Three stars within the par earns
// the stage's feather. Written by \`node bots.mjs pars\`: each par is the time of the stage's authored route (1 to 24)
// or of the bots' planner (25 to 40), times ${PAR_SLACK}, rounded up to a whole second. bots.mjs fails when this file and
// that rule disagree, so do not edit a number here by hand.
export const PARS = [null, ${pars.join(', ')}];
// A time on the par counts (a tick is 1/60 s, so times are never closer than that to a whole second by accident).
export const swift = (stage, seconds) => Number.isFinite(seconds) && seconds > 0 && seconds <= PARS[stage] + 1e-6;
`;
  writeFileSync(new URL('./pars.js', import.meta.url), text);
  console.log(`pars.js written: ${pars.join(' ')}`);
}

if (process.argv[1]?.endsWith('bots.mjs') && process.argv[2] === 'pars') writePars();
else if (process.argv[1]?.endsWith('bots.mjs')) {
  const start = performance.now();
  if (process.argv[2] !== 'endless') { campaign(); calling(); feathers(); }
  if (process.argv[2] !== 'campaign') { endless(); longDay(); }
  reach();
  console.log(`Passed in ${((performance.now() - start) / 1000).toFixed(2)}s`);
}

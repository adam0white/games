// Pass line for the formulas kit (written with the code, 2026-11-28; docs/design/principles.md):
// relief never passes the easy start and never makes more progress easier; sawtooth rises inside a period, drops at
// its edge and rises on trend; hitChance matches the normal table and windowFor inverts it; nudge settles at its
// target; catchUp is bounded; gradient keeps its promises under any mode and reports a broken one; prices, levels
// and fair luck match their closed forms or a simulation; follow is the same at 30, 60 and 120 frames a second and
// lags by 1/rate; a spring does not overshoot; forgive takes an early or a late press once.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { grade, toward, relief, sawtooth, hitChance, windowFor, nudge, catchUp, gradient, geometric } from '../experiments/kit/curve.js';
import { cost, bulkCost, maxBuy, xpFor, levelAt, share, stack, fairC, fairChance, bag } from '../experiments/kit/econ.js';
import { follow, trail, lagMs, rateForLag, spring, forgive, shake, cool } from '../experiments/kit/feel.js';

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} is not within ${eps} of ${b}`);
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

test('relief eases, never past the start, never out of order', () => {
  assert.equal(relief(0.5), 0.5); assert.equal(relief(0.5, { minus: 2 }), 0); near(relief(1, { over: 2 }), 0.5);
  assert.equal(relief(1, { over: 0.5 }), 1, 'an upgrade cannot harden');
  assert.equal(relief(1, { minus: -3 }), 1, 'nor by a negative minus');
  let last = -1; for (const p of [0, 1, 2, 5, 20, 400]) { const d = relief(grade(p, 6), { minus: 0.3, over: 1.5 }); assert.ok(d >= last); last = d; }
  assert.ok(toward(420, 140, relief(grade(4, 6), { minus: 0.3 })) > toward(420, 140, grade(4, 6)), 'a window is wider with the upgrade');
  assert.ok(toward(420, 140, relief(grade(1e9, 6), { minus: 0.3 })) < 141, 'with minus the gradient still wins in the end');
});

test('sawtooth: rises inside a period, rests at its edge, rises on trend', () => {
  assert.equal(sawtooth(7, 0, 2), 7); assert.equal(sawtooth(7, 5, 0), 7);
  assert.ok(sawtooth(4.99, 5, 2) > sawtooth(4, 5, 2), 'rises inside');
  assert.ok(sawtooth(5, 5, 2) < sawtooth(4.99, 5, 2), 'drops at the edge');
  near(sawtooth(5, 5, 2), 3); near(sawtooth(4.999999, 5, 2), 5, 1e-5);
  for (let k = 1; k < 8; k++) assert.ok(sawtooth(5 * (k + 1), 5, 2) > sawtooth(5 * k, 5, 2), 'each rest is harder than the last');
  assert.ok(sawtooth(0.1, 5, 2) >= 0);
});

test('hitChance is the normal table; windowFor inverts it', () => {
  near(hitChance(200, 100), 0.6826894921, 1e-6); near(hitChance(400, 100), 0.9544997361, 1e-6);
  near(hitChance(413.3, 100), 0.9612, 1e-3);                  // the Fitts convention: a target 4.133 sd wide takes about 96%
  assert.equal(hitChance(0, 100), 0); assert.equal(hitChance(100, 0), 1); assert.equal(hitChance(100, 0, 80), 0);
  assert.ok(hitChance(200, 100, 60) < hitChance(200, 100), 'a steady bias costs hits');
  for (const c of [0.5, 0.8, 0.95]) near(hitChance(windowFor(c, 70, 20), 70, 20), c, 1e-6);
});

test('nudge settles where the player wins the target share', () => {
  const skill = 5, win = (level, r) => r() < 1 / (1 + Math.exp(level - skill));   // harder level, fewer wins
  for (const target of [0.6, 0.8]) {
    const r = rng(7); let level = 0, wins = 0, n = 0;
    for (let i = 0; i < 60000; i++) { const w = win(level, r); if (i > 5000) { n++; wins += w; } level = nudge(level, w, { target, step: 0.2 }); }
    near(wins / n, target, 0.02);
  }
  assert.equal(nudge(9.9, true, { hi: 10 }), 10); assert.equal(nudge(0.1, false, { lo: 0 }), 0);
});

test('catchUp is 1 with no gap, halfway at half, never past max', () => {
  assert.equal(catchUp(0), 1); assert.equal(catchUp(-4), 1); near(catchUp(3, 1.4, 3), 1.2); assert.ok(catchUp(1e12, 1.4, 3) <= 1.4);
});

test('gradient: order of pace, relief, mode and the promise; problems finds a broken one', () => {
  const spec = { fall: { start: 2.26, limit: 0.6 }, fry: { start: 420, limit: 160, rate: 1.2, hard: [150, Infinity] } };
  const g = gradient({ half: 6 }, spec);
  assert.deepEqual(g.problems(), []);
  near(g.at(6).fall, (2.26 + 0.6) / 2); near(g.at(3, { pace: 2 }).fall, g.at(6).fall);
  near(g.at(4, { mode: { fall: 0.5 } }).fall, g.at(4).fall / 2);
  assert.ok(g.at(4, { relief: { fry: { minus: 0.2 } } }).fry > g.at(4).fry);
  assert.equal(g.at(1e9, { mode: { fry: 0.5 } }).fry, 150, 'the promise holds whatever a mode multiplies');
  assert.equal(g.table([0, 1]).length, 2);
  // Known bad cases must be reported (the spec is changed, not the checker).
  assert.match(gradient({ half: 6 }, { x: { start: 1, limit: 1 } }).problems().join(), /never moves/);
  const capped = gradient({ half: 6 }, { x: { start: 400, limit: 100, hard: [300, Infinity] } });       // a cap that flattens it early
  assert.match(capped.problems().join(), /held by its promise from 4/); assert.match(capped.problems().join(), /stopped hardening/);
  assert.match(g.problems(undefined, { mode: { fry: 0.5 } }).join(), /fry: held by its promise/, 'a mode that pushes past the promise is reported');
  assert.deepEqual(g.problems(undefined, { mode: { fall: 1.5 }, relief: { fry: { minus: 0.2, over: 1.3 }, fall: { minus: 0.4 } } }), [], 'upgrades and a mode inside the promises pass');
  assert.match(gradient({ half: 6 }, { w: { start: 400, limit: 500 } }).problems(undefined, { mode: { w: -1 } }).join(), /easier at/);
});

test('prices: the next one, a batch, and how many the coins buy', () => {
  near(cost(10, 1.15, 3), 10 * 1.15 ** 3);
  let sum = 0; for (let i = 3; i < 10; i++) sum += cost(10, 1.15, i); near(bulkCost(10, 1.15, 3, 7), sum, 1e-9);
  assert.equal(bulkCost(10, 1, 3, 7), 70); assert.equal(bulkCost(10, 1.15, 3, 0), 0);
  for (const coins of [0, 9, 15.2, 15.21, 1000, 1e9]) {
    const n = maxBuy(10, 1.15, 3, coins);
    assert.ok(bulkCost(10, 1.15, 3, n) <= coins && bulkCost(10, 1.15, 3, n + 1) > coins, `coins ${coins} buy ${n}`);
  }
  assert.equal(maxBuy(10, 1, 0, 95), 9); assert.equal(maxBuy(10, 1.15, 0, Infinity), 0); assert.equal(maxBuy(10, 0.9, 0, 50), 0);
});

test('levels, diminishing returns and stacking', () => {
  assert.equal(xpFor(3), 900); assert.equal(levelAt(899), 2); assert.equal(levelAt(900), 3); assert.equal(levelAt(0), 0);
  for (let L = 0; L < 60; L++) assert.equal(levelAt(xpFor(L, 40, 2.6), 40, 2.6), L);
  near(share(100, 100), 0.5); assert.ok(share(1e12, 100) < 1); assert.equal(share(-5, 100), 0);
  near(stack(100, [0.1, 0.1], [1.5, 2]), 360);
});

test('fair luck keeps the long-run rate and ends cold runs', () => {
  near(fairC(0.25), 0.0847, 2e-4);                             // the published constant for a nominal 25%
  for (const p of [0.1, 0.25, 0.5]) {
    const C = fairC(p), r = rng(11); let hits = 0, misses = 0, worst = 0; const N = 200000;
    for (let i = 0; i < N; i++) { if (r() < fairChance(C, misses)) { hits++; misses = 0; } else { misses++; worst = Math.max(worst, misses); } }
    near(hits / N, p, 0.01); assert.ok(worst < Math.ceil(1 / C), `no run of misses past ${Math.ceil(1 / C)}`);
  }
  assert.equal(fairC(0), 0); assert.equal(fairC(1), 1); near(fairC(0.0005) / fairC(0.002), 1 / 16, 0.004); assert.equal(levelAt(Infinity), 0);
  const next = bag(['a', 'b', 'c'], rng(3)), seen = []; for (let i = 0; i < 6; i++) seen.push(next());
  assert.deepEqual(seen.slice(0, 3).sort(), ['a', 'b', 'c']); assert.deepEqual(seen.slice(3).sort(), ['a', 'b', 'c']);
});

test('follow is the same at any frame rate and lags by 1/rate', () => {
  const run = fps => { let x = 0; for (let i = 0; i < fps; i++) x = follow(x, 1, 1 / fps, 8); return x; };
  near(run(30), run(60), 1e-12); near(run(60), run(120), 1e-12); near(run(60), 1 - Math.exp(-8), 1e-12);
  const naive = fps => { let x = 0; for (let i = 0; i < fps; i++) x += (1 - x) * 0.1; return x; };
  assert.ok(Math.abs(naive(30) - naive(120)) > 0.04, 'the known bad case: a fixed share per frame depends on frame rate');
  const behind = fps => { let x = 0, t = 0; const rate = rateForLag(30), dt = 1 / fps; for (let i = 0; i < fps * 10; i++) { t += dt; x = follow(x, 500 * t, dt, rate); } return (500 * t - x) / 500 * 1000; };
  near(behind(20000), 30, 0.05); near(lagMs(rateForLag(30)), 30);   // 30 ms behind a target moving at a steady 500 px/s
  near(behind(60), (1000 / 60) / Math.expm1(1 / (60 * 0.030)), 0.01);   // stepped once a frame it reads less: dt / (e^(rate dt) - 1), here 22 ms
});

test('a critical spring arrives without overshoot at any frame rate', () => {
  for (const fps of [30, 144]) {
    let x = 0, v = 0, top = 0; for (let i = 0; i < fps * 3; i++) { [x, v] = spring(x, v, 1, 1 / fps, 12); top = Math.max(top, x); }
    assert.ok(top <= 1 + 1e-9); near(x, 1, 1e-6);
  }
  let a = [0, 0], b = [0, 0]; for (let i = 0; i < 30; i++) a = spring(a[0], a[1], 1, 1 / 30, 12); for (let i = 0; i < 120; i++) b = spring(b[0], b[1], 1, 1 / 120, 12);
  near(a[0], b[0], 1e-9);
});

test('forgive: a press a little early or a little late counts once', () => {
  const f = forgive({ coyote: 0.1, buffer: 0.12 });
  f.able(1.0); f.press(1.08); assert.equal(f.take(1.08), true, 'late by 80 ms'); assert.equal(f.take(1.09), false, 'only once');
  f.press(2.0); assert.equal(f.take(2.05), false); f.able(2.1); assert.equal(f.take(2.1), true, 'early by 100 ms');
  f.able(3.0); f.press(3.2); assert.equal(f.take(3.2), false, 'late by 200 ms is a miss');
  f.press(4.0); f.able(4.2); assert.equal(f.take(4.2), false, 'early by 200 ms is a miss');
  near(shake(0.5), 0.25); assert.equal(shake(7), 1); near(cool(0.5, 0.25, 1), 0.25); assert.equal(cool(0.1, 1), 0);
});

// Second review round (2026-11-28): cases two outside reviewers showed the first tests let through.
test('review round: edges and independent reference values', () => {
  near(hitChance(200, 100, 60), 0.60062245, 2e-6);                       // Phi(0.4) - Phi(-1.6)
  assert.equal(hitChance(100, 0, 50), 1); assert.equal(windowFor(0.5, 0, 50), 100);
  near(sawtooth(43 * 0.1, 0.1, 0.05), 4.25, 1e-9);                        // 43 * 0.1 / 0.1 is not quite 43
  assert.ok(catchUp(1e308, 3, 1) <= 3); near(catchUp(1, 3, 1), 2, 1e-12); assert.equal(catchUp(0), 1);
  near(share(1e308, 1e308), 0.5, 1e-12); assert.equal(share(0), 0);
  assert.throws(() => gradient({}, { D: { start: 1, limit: 2 } })); assert.throws(() => gradient({}, { progress: { start: 1, limit: 2 } }));
  assert.match(gradient({}, { x: { start: 1, limit: 2, rate: NaN } }).problems().join(), /not a number/);
  assert.match(gradient({ half: 6 }, { fry: { start: 420, limit: 140, hard: [150, Infinity] } }).problems().join(), /will be held by its promise later/);
  assert.deepEqual(gradient({}, { x: { start: 0, limit: 1 } }).problems([0, 1, 2], { relief: { x: { minus: 0.69 } } }), [], 'an upgrade that holds the first steps flat is not a late-hardening curve');
  const row = gradient({}, { x: { start: 4, limit: 2, rate: 2 } }).table([1], { mode: { x: 0.5 } })[0];
  near(row.D, Math.LN2, 1e-12); near(row.x, 1.25, 1e-12); assert.equal(row.progress, 1);
});

test('review round: prices, levels and luck', () => {
  const c = cost(3, 1.01, 11); assert.equal(bulkCost(3, 1.01, 11, 1), c); assert.equal(maxBuy(3, 1.01, 11, c), 1);
  assert.ok(Number.isFinite(maxBuy(1, 1, 0, 2 ** 53))); assert.ok(Number.isFinite(maxBuy(1, 10, 0, 1e308))); assert.equal(maxBuy(1, 10, 0, 1e308), 308);
  assert.ok(Number.isFinite(levelAt(2 ** 53, 1, 1)));
  assert.equal(xpFor(3, 7, 3), 189); assert.equal(levelAt(188, 7, 3), 2); assert.equal(levelAt(189, 7, 3), 3);
  assert.equal(fairChance(0.25, 4), 1); assert.equal(fairChance(0.25, 2), 0.75);
  const t = performance.now(); fairC(0.001); assert.ok(performance.now() - t < 20, 'fairC just above the cut-off is quick');
  const seq = seed => { let x = seed; return () => (x = (x * 1103515245 + 12345) % 2147483648) / 2147483648; };
  const deal = seed => { const next = bag(['a', 'b', 'c', 'd', 'e'], seq(seed)); return Array.from({ length: 10 }, next).join(''); };
  assert.notEqual(deal(1), deal(7), 'the bag uses the random source it is given');
  assert.notEqual(deal(1).slice(0, 5), deal(1).slice(5), 'and uses it again on the refill');
  const two = bag(['a', 'b'], seq(3)); let prev; for (let i = 0; i < 200; i++) { const x = two(); assert.notEqual(x, prev); prev = x; }
});

test('review round: spring path and a late press polled a frame later', () => {
  const [x, v] = spring(0, 0, 1, 0.25, 4); near(x, 1 - 2 / Math.E, 1e-12); near(v, 4 / Math.E, 1e-12);
  assert.ok(spring(0, 30, 1, 0.1, 12)[0] > 1, 'arriving with speed, it passes the target once (documented)');
  const f = forgive(); f.able(1); f.press(1.095); assert.equal(f.take(1.11), true); assert.equal(f.take(1.12), false);
  const g = forgive(); g.press(1); g.able(1.09); assert.equal(g.take(1.2), true);
  const h = forgive(); h.able(1); h.press(1.2); assert.equal(h.take(1.2), false, 'a press too late still misses');
});

// Decisions round (2026-11-28): a geometric scalar where it is the better fit, and a lag that is the same on every screen.
test('geometric: equal ratio steps, bounded inside a gradient', () => {
  near(geometric(2, 1.5, 0), 2); near(geometric(2, 1.5, 3), 6.75); near(geometric(2, 1.5, 4, 2), 4.5);
  near(geometric(1, 1.1, 7) / geometric(1, 1.1, 6), 1.1, 1e-12);
  const g = gradient({ half: 6 }, { speed: { start: 1, ratio: 1.2, per: 2, hard: [0, 20] }, fry: { start: 420, limit: 160, hard: [150, Infinity] } });
  near(g.at(4).speed, 1.44); near(g.at(4, { mode: { speed: 2 }, pace: 0.5 }).speed, 2.4); assert.equal(g.at(1e6).speed, 20);
  assert.ok(g.at(4, { relief: { speed: { minus: 1 } } }).speed < g.at(4).speed);
  assert.deepEqual(g.problems(), []);
  assert.match(g.problems([0, 10, 20, 40]).join(), /speed: held by its promise from 40/);
  assert.match(gradient({}, { s: { start: 1, ratio: 1.2 } }).problems().join(), /needs a hard bound/);
  assert.match(gradient({}, { s: { start: 1, ratio: 1, hard: [0, 9] } }).problems().join(), /never moves/);
});

test('trail: the stated lag behind a steady target at 30, 60 and 120 frames a second', () => {
  for (const fps of [30, 60, 120]) for (const lag of [0.022, 0.042]) {
    let x = 0, t = 0; const dt = 1 / fps, speed = 3;
    for (let i = 0; i < fps * 3; i++) { t += dt; x = trail(x, speed * t, dt, lag); }
    near((speed * t - x) / speed, lag, 1e-9);
    let y = 0; t = 0; for (let i = 0; i < fps * 3; i++) { t += dt; y = follow(y, speed * t, dt, 1 / lag); }
    assert.ok((speed * t - y) / speed < lag - 0.002, 'follow runs short of the stated lag, which is why trail exists');
  }
  assert.equal(trail(1, 5, 0.016, 0), 5); assert.equal(trail(1, 5, 0, 0.03), 1);
  let z = 0; for (let i = 0; i < 600; i++) z = trail(z, 1, 1 / 60, 0.042); near(z, 1, 1e-6);
});

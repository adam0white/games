import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const file = new URL('./sim.js', import.meta.url);
let sim = await import(file);
// --mutate breaks the mesh (coarse grains pass). --mutate=hand makes the hand lose the grains it pours.
// --mutate=trickle stops a held handful from pouring until the finger lifts. --mutate=wind stills the wind of the far beds.
// Each must fail a claim below. --long plays 200 far beds and 400 days instead of 48 and 60.
const mutation = process.argv.find(a => a.startsWith('--mutate'))?.split('=')[1] ?? (process.argv.includes('--mutate') ? 'mesh' : null);
if (mutation) {
  const code = await readFile(file, 'utf8');
  const cuts = {
    mesh: ["const solid = grain < 5 ? 0 : 2;", 'const solid = 2;'],
    hand: ["      const particle = grains.pop();\n      s.cells[i] = particle % 16;", "      const particle = grains.pop();\n      if (grains.length % 9 === 0) continue;\n      s.cells[i] = particle % 16;"],
    trickle: ["  if (!s.scoop.length || (h.moved < 4 && h.age < 30)) return;", "  return;"],
    wind: ["  const gust = s.wind && s.ticks % s.windEvery === 0 ? s.wind : 0;", "  const gust = 0;"],
  };
  const [from, to] = cuts[mutation] || [];
  assert.ok(from && code.includes(from), 'could not locate the rule for mutation ' + mutation);
  const broken = code.replace(from, to);
  sim = await import('data:text/javascript;base64,' + Buffer.from(broken).toString('base64'));
  console.log('Mutation:', mutation);
}
const { W, H, create, step, press, move, release, BEDS } = sim;
function wait(s, ticks) { for (let i = 0; i < ticks && s.status === 'play'; i++) step(s); }
function stroke(s, x, y, toX, toY, ticks = 14) {
  press(s, x, y);
  for (let j = 1; j <= ticks; j++) {
    move(s, x + (toX - x) * j / ticks, y + (toY - y) * j / ticks);
    step(s);
  }
  release(s);
}

const count = cells => cells.reduce((n, val) => n + Number(val !== 0), 0);
const mass = s => count(s.cells) + s.scoop.length + s.spill.reduce((n, b) => n + b.grains.length, 0) + (s.waste || 0);
function emptyTray() {
  const s = create(4); // the sieve bed has no board, so the step does not wait for a first touch
  s.cells.fill(0);
  s.walls.fill(0);
  for (let y = 0; y < H; y++) s.walls[y * W] = s.walls[y * W + W - 1] = 1;
  for (let x = 0; x < W; x++) s.walls[(H - 1) * W + x] = 1;
  return s;
}

// Independent test bed: equal quantities hit a level screen, with no holes around its sides.
const tray = emptyTray();
for (let x = 1; x < W - 1; x++) tray.walls[91 * W + x] = 2;
for (let x = 18; x < 48; x++) for (let y = 50; y < 60; y++) {
  tray.cells[y * W + x] = 1;
  tray.cells[y * W + x + 50] = 5;
}
wait(tray, 350);
const below = tray.cells.subarray(W * 92);
assert.equal(below.filter(g => g > 0 && g < 5).length, 0, 'the mesh retains every coarse grain');
assert.equal(below.filter(g => g >= 5).length, 300, 'all fine grains pass the mesh');
assert.equal(count(tray.cells), 600);
console.log('Horizontal mesh: 300/300 fine through, 0/300 coarse through');
// Gravity (2026-11-26): one grain dropped 150 cells lands in well under 150 ticks and speeds up on the way;
// without gravity it falls one cell a tick. Mass is kept either way.
function dropTicks(gravity) {
  const t = emptyTray(); t.gravity = gravity; t.cells[5 * W + 60] = 1; const ys = [];
  let n = 0; while (!t.cells[(H - 2) * W + 60] && n < 400) { step(t); n++; ys.push(t.cells.findIndex(g => g) / W | 0); }
  assert.equal(count(t.cells), 1, 'a falling grain is never lost or doubled');
  return { n, first: ys[0] - 5, top: Math.max(...ys.slice(1).map((y, k) => y - ys[k])) };
}
const fast = dropTicks(true), slow = dropTicks(false);
assert.equal(slow.n, H - 2 - 5, 'without gravity a grain falls one cell a tick');
assert.ok(fast.n < slow.n * 0.4 && fast.first === 1 && fast.top === sim.MAX_FALL, `with gravity it speeds up: ${fast.n} ticks against ${slow.n}`);
console.log(`Gravity: a grain falls ${H - 7} cells in ${fast.n} ticks (${slow.n} without)`);

function pile(colour) {
  const s = emptyTray();
  for (let y = 20; y < 100; y++) for (let x = 50; x < 60; x++) s.cells[y * W + x] = colour;
  wait(s, 1600);
  assert.equal(s.flow, 0, 'the pile comes to rest');
  assert.equal(count(s.cells), 800);
  const heights = Array.from({ length: W }, (_, x) => {
    let h = 0;
    for (let y = 1; y < H - 1; y++) if (s.cells[y * W + x]) h++;
    return h;
  });
  return { s, height: Math.max(...heights), foot: heights.filter(Boolean).length };
}
const coarse = pile(2), fine = pile(6);
assert.ok(coarse.foot > 40 && coarse.height > 14);
assert.ok(fine.foot > coarse.foot * 1.5 && fine.height < coarse.height * 0.7, 'fine grains run farther and settle flatter');
let peak = 0;
const mound = coarse.s;
press(mound, 60, H - 7);
move(mound, 22, 98);
assert.ok(mound.hand.load > 80, 'the scoop lifts part of the resting mound');
for (let i = 0; i < 60; i++) { step(mound); peak = Math.max(peak, mound.flow); }
assert.ok(peak > 30, 'a cut face avalanches before the carried sand is released');
release(mound);
wait(mound, 1200);
assert.equal(mass(mound), 800);
console.log('800-grain settled piles: coarse', coarse.foot, 'wide ×', coarse.height, 'high; fine', fine.foot, '×', fine.height, '; avalanche peak', peak, 'moves/tick');

const scores = [];
const garden = create(0, 17);
for (const x of [23, W - 1 - 23]) {
  stroke(garden, x, 81, x, 135, 27);
  wait(garden, 70);
  scores.push(garden.score);
  assert.equal(mass(garden), garden.total);
}
assert.equal(scores[0], 0);
assert.ok(scores[1] >= 96);
assert.equal(garden.status, 'play');
console.log('Garden, one stroke then its reflection:', scores, 'points; grains', garden.total);

const curved = create(0, 3);
for (const reflected of [false, true]) {
  for (let j = 0; j < 45; j++) {
    const left = 24 + 12 * Math.sin(j / 15);
    const x = reflected ? W - 1 - left : left;
    if (!j) press(curved, x, 84);
    else move(curved, x, 84 + j);
    step(curved);
  }
  release(curved);
  wait(curved, 60);
  assert.equal(curved.score, reflected ? 100 : 0);
  assert.equal(mass(curved), curved.total);
}
console.log('Mirrored curved rake strokes: 0 then 100');
for (const [offset, expected] of [[1, 90], [2, 0]]) {
  const shifted = create(0);
  stroke(shifted, 23, 81, 23, 141);
  stroke(shifted, 96 + offset, 81, 96 + offset, 141);
  step(shifted);
  assert.equal(shifted.score, expected);
}

// A handful released above the target is not a floor-supported pile.
{
  const s = create(7, 7350);
  press(s, 8, 148);
  move(s, 52, 148);
  move(s, 60, 11);
  release(s);
  wait(s, 30);
  assert.equal(s.status, 'play', 'a stream in flight cannot win the pile bed');
  assert.ok(s.progress < 1);
}

// The informed player follows the moving hint: each stroke starts on sand that is there now.
function play(level, seed, settle = 60) {
  const s = create(level, seed);
  const initial = s.total;
  wait(s, settle);
  assert.equal(s.status, 'play');
  const start = s.ticks;
  for (let attempt = 0; attempt < 40 && s.status === 'play'; attempt++) {
    const h = s.hint;
    stroke(s, h.x, h.y, h.toX, h.toY);
    assert.equal(mass(s), initial, 'mass in the field, hand, pouring batches and waste');
    if (s.goal.topLine) {
      // The shut-in-time bed: wait for the sand, then follow the hint back.
      wait(s, 16);
      for (let i = 0; i < 900 && s.status === 'play' && s.progress < 0.95 && Math.abs(s.gate.x - s.goal.x) > 10; i++) step(s);
    } else wait(s, s.gate && s.kind === 'glass' ? 1000 : 120);
    assert.equal(mass(s), initial, 'mass after the pour');
  }
  wait(s, 600);
  assert.equal(s.status, 'won', 'campaign level ' + level + ', seed ' + seed);
  return s.ticks - start;
}

const seeds = [1, 17, 717, 7109, 65537];
for (let level = 1; level <= 10; level++) {
  const times = [...seeds, 553 + level * 971].map(seed => play(level, seed));
  console.log('Level', level, BEDS[level].kind, (seeds.length + 1) + '/' + (seeds.length + 1), 'won, ticks after the first touch', Math.min(...times), 'to', Math.max(...times));
}

// Bed 7's pile must stand after the win, and a careful pour must win too. Before 2026-12-15 only a quick flick won,
// by a column that slumped 14 cells below the star right after.
for (const [name, ticks, limit] of [['quick', 14, 8], ['half-second', 30, 8], ['one-second', 60, 20]]) for (const seed of [1, 717]) {
  const s = create(7, seed); wait(s, 60);
  let n = 0;
  for (; n < limit && s.status === 'play'; n++) { stroke(s, s.hint.x, s.hint.y, s.hint.toX, s.hint.toY, ticks); wait(s, 200); }
  assert.equal(s.status, 'won', `bed 7 by ${name} carries, seed ${seed}`);
  s.status = 'play';
  for (let i = 0; i < 400; i++) { s.stable = -1; step(s); }
  let y = H - 2; while (s.cells[y * W + s.goal.x]) y--;
  assert.ok(y + 1 <= s.goal.y + 1, `the pile still stands at the star after a win (${name}, seed ${seed}): top ${y + 1}`);
  console.log('Bed 7 by', name, 'carries:', n, 'and the pile stands at', y + 1, 'under a star at', s.goal.y);
}

// The verb: a press on the sand puts grains in the hand; a still hand over air pours them.
const verb = create(1, 1524);
press(verb, 60, 95);
const held = verb.scoop.length;
assert.ok(held >= 40, 'the first press gathers a visible handful');
move(verb, 30, 40);
for (let i = 0; i < 10; i++) step(verb);
const carried = verb.scoop.length;
for (let i = 0; i < 40; i++) step(verb);
assert.ok(carried >= 40 && verb.scoop.length < carried / 4, 'a hand held still over open air pours while the finger is down');
release(verb);
wait(verb, 200);
assert.equal(mass(verb), verb.total);
console.log('First press gathered', held, 'grains; a still hand poured', carried - verb.scoop.length, 'in 40 ticks');

const reach = create(1, 1524);
press(reach, 60, columnTop(reach, 60) - 12);
assert.ok(reach.scoop.length > 0, 'a press just above the surface reaches down to it');
const sky = create(1, 1524);
press(sky, 13, 22); move(sky, 46, 9); release(sky);
wait(sky, 180);
assert.equal(sky.status, 'play');
assert.equal(mass(sky), sky.total);
assert.equal(sky.lifted, 0, 'a stroke high in the sky gathers nothing');
const idle = create(1, 8);
wait(idle, 3600);
assert.equal(idle.status, 'play');

// Bed 1 must fall to a clumsy player: random drags that know nothing of the lamp.
function rng(seed) { let n = seed >>> 0 || 1; return () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296; }
function surface(s, x) { for (let y = 1; y < H - 1; y++) if (s.cells[y * W + x]) return y; return H - 2; }
function clumsy(level, seed, limit = 60 * 180) {
  const s = create(level, 553 + level * 971), r = rng(seed);
  let t = 0;
  while (s.status === 'play' && t < limit) {
    let x = 2 + Math.floor(r() * (W - 4)), y;
    if (s.gate) { x = s.gate.x + (r() - 0.5) * 20; y = s.gate.y; }
    else y = r() < 0.7 ? surface(s, x) + Math.floor(r() * 10) - 2 : 10 + r() * (H - 20);
    const angle = r() * Math.PI * 2, length = 10 + r() * 50;
    const toX = x + Math.cos(angle) * length, toY = s.gate ? y : y + Math.sin(angle) * length;
    const n = 8 + Math.floor(r() * 25);
    press(s, x, y);
    for (let i = 1; i <= n && s.status === 'play'; i++) { move(s, x + (toX - x) * i / n, y + (toY - y) * i / n); step(s); t++; }
    release(s);
    const pause = 20 + Math.floor(r() * 60);
    for (let i = 0; i < pause && s.status === 'play'; i++) { step(s); t++; }
  }
  return s.status === 'won' ? t / 60 : Infinity;
}
const clumsyTimes = Array.from({ length: 15 }, (_, i) => clumsy(1, 1000 + i * 7919)).sort((a, b) => a - b);
const clumsyMedian = clumsyTimes[7];
assert.ok(clumsyMedian < 45, 'a clumsy player clears bed 1 in a median under 45 seconds');
console.log('Clumsy player, bed 1:', clumsyTimes.filter(Number.isFinite).length + '/15 won, median', clumsyMedian.toFixed(1), 's');

// Bed 3: the glass waits for the first touch; a board left open spills past the upper mark.
const untouched = create(3, 1);
wait(untouched, 2400);
assert.equal(untouched.status, 'play', 'the hourglass waits for the first touch');
// A press high on the slope takes the board. Even after a long pause the entire charge
// must still be above it, and the board must still open and close in either direction.
for (const dir of [-1, 1]) {
  const s = create(3, 3466);
  press(s, 34, 26);
  assert.ok(s.hand.board && !s.lifted, 'the upper bulb is not scoopable');
  wait(s, 1800);
  assert.equal(count(s.cells.subarray(0, s.gate.y * W)), s.total, 'a closed board retains every grain');
  assert.equal(s.status, 'play');
  move(s, 34 + dir * 32, 26);
  for (let i = 0; i < 600 && s.status === 'play' && s.progress < .95; i++) step(s);
  // Fractional pointer input. The last covered column must count the same for flow and success.
  move(s, 34 + dir * 10.25, 26);
  release(s);
  wait(s, 600);
  assert.equal(s.status, 'won', 'the board still opens and shuts after waiting');
  assert.equal(mass(s), s.total);
}
const open = create(3, 1);
stroke(open, open.gate.x, open.gate.y, open.gate.x + 32, open.gate.y);
wait(open, 3000);
assert.equal(open.status, 'lost', 'a board left open spills past the upper mark');
assert.equal(open.ending, 'overfill');
assert.equal(mass(open), open.total);
console.log('Board left open on bed 3: lost (overfill) at', open.ticks, 'ticks');

// Bed 6: a stream that falls straight misses the offset lower bulb.
const miss = create(6);
press(miss, miss.gate.x, miss.gate.y);
release(miss);
wait(miss, 2400);
assert.equal(miss.status, 'lost', 'the offset lower bulb misses a straight stream');
assert.equal(mass(miss), miss.total);

// Bed 2: too much sand on the seed is not a win. The hand never lifts between handfuls,
// so the bed cannot be won on the way past the marks.
const deep = create(2, 1);
for (let k = 0; k < 12 && !(deep.goal.depth > deep.goal.maxDepth + 10); k++) {
  press(deep, 26 + (k % 3) * 6, columnTop(deep, 26 + (k % 3) * 6) + 3);
  move(deep, deep.goal.x, 70);
  for (let i = 0; i < 80; i++) step(deep);
}
release(deep);
wait(deep, 300);
assert.equal(deep.status, 'play', 'an overburied seed is not planted');
assert.ok(deep.goal.depth > deep.goal.maxDepth);
assert.equal(mass(deep), deep.total);
console.log('Overburied seed: depth', deep.goal.depth, 'over the limit', deep.goal.maxDepth, '; still in play');
function columnTop(s, x) { for (let y = 1; y < H - 1; y++) if (s.cells[y * W + x]) return y; return H - 2; }

function replay(seed) {
  const s = create(3, seed);
  stroke(s, 21, 78, 67, 70);
  wait(s, 165);
  return s;
}
const replayed = replay(19);
assert.deepEqual(replay(19), replayed);
assert.notDeepEqual(replay(20).cells, replayed.cells);
console.log('Same-seed replay matches every state field; adjacent seed differs.');

// Review 2026-12-07: five sequences that used to strand the player. Each must end as stated.
{
  // F1: a handful let go deep in the dune comes back up; the seed is planted without another gesture.
  const s = create(2, 2495);
  stroke(s, 26, 87, 26, 158);
  wait(s, 480);
  const h = { ...s.hint };
  stroke(s, h.x, h.y, h.toX, h.toY);
  wait(s, 600);
  assert.equal(s.status, 'won', 'a release buried deep in the dune still reaches the air and the seed is planted');
  assert.equal(mass(s), s.total);
}
{
  // F10: a hand held on the bottom row keeps every grain it pours.
  const s = create(1, 1524);
  press(s, 20, 156);
  move(s, 30, 158);
  for (let i = 0; i < 5; i++) { step(s); assert.equal(mass(s), s.total, 'a hand on the bottom row loses no sand'); }
}
{
  // F5: a board dragged past its end stop and back returns to where it started, and the timed return wins.
  const s = create(3, 3466);
  press(s, 60, 96);
  move(s, 117, 96);
  while (s.progress < 0.95 && s.status === 'play') step(s);
  move(s, 60, 96);
  release(s);
  assert.equal(s.gate.x, 60, 'a board dragged past its stop comes back to its start');
  wait(s, 1500);
  assert.equal(s.status, 'won', 'the timed return after a drag past the stop fills and shuts the hourglass');
}
{
  // F12: on bed 6 the hint starts on the board wherever it is and leads to the bent stream.
  const s = create(6, 6379);
  stroke(s, 21, 96, 64, 96);
  wait(s, 495);
  assert.equal(s.hint.x, s.gate.x, 'the bed 6 hint starts on the board');
  stroke(s, s.hint.x, s.hint.y, s.hint.toX, s.hint.toY);
  wait(s, 2000);
  assert.equal(s.status, 'won', 'following the bed 6 hint from a board pushed too far still wins');
}
{
  // F11: following the hints on an overburied seed takes sand off it until it is planted.
  const s = create(2, 2495);
  for (let k = 0; k < 12 && !(s.goal.depth > s.goal.maxDepth + 10); k++) {
    press(s, 26 + (k % 3) * 6, columnTop(s, 26 + (k % 3) * 6) + 3);
    move(s, s.goal.x, 70);
    for (let i = 0; i < 80; i++) step(s);
  }
  release(s);
  wait(s, 600);
  const before = s.goal.depth;
  for (let k = 0; k < 8 && s.status === 'play'; k++) { const h = { ...s.hint }; stroke(s, h.x, h.y, h.toX, h.toY); wait(s, 150); }
  assert.ok(before > s.goal.maxDepth);
  assert.equal(s.status, 'won', 'the hints dig an overburied seed out again');
}
console.log('Recoveries: buried release, bottom-row hand, board past its stop, bed 6 hint, overburied seed hints: all hold.');

// ---- Past bed 10 (2026-12-22): far beds and the day's bed, made by beds.js ----
const { farBed, dailyBed, KINDS, FAR_FROM, FAR_MAX } = await import('./beds.js');
const kindOf = b => b.hopper ? 'hopper' : b.byHand ? 'hand' : b.stop ? 'stop' : b.kind;
for (let level = 0; level <= 10; level++) {
  const s = create(level, 5);
  assert.ok(s.bed === BEDS[level] && s.wind === 0, 'beds 0 to 10 are the fixed ones, with no wind');
}
// These three are frozen: a far bed and a day keep meaning the same bed for every player (AGENTS.md, consistency).
// If one fails, the generator changed: put the change behind a dated switch instead of moving the pin.
assert.equal(JSON.stringify(farBed(11)), '{"kind":"pile","x":59,"base":122,"markY":107,"words":7,"id":"far:11","far":11,"level":11,"seed":935462578}');
assert.equal(JSON.stringify(farBed(27)), '{"kind":"sieve","fineShare":0.58,"target":140,"words":4,"id":"far:27","far":27,"level":27,"seed":3250921095}');
assert.equal(JSON.stringify(dailyBed('2026-12-24')), '{"kind":"sieve","fineShare":0.49,"target":100,"words":4,"wind":-1,"windEvery":2,"id":"daily:2026-12-24","daily":"2026-12-24","level":100,"seed":2584183255}');
// One hash over 200 far beds and 400 days covers every kind and every number.
{
  const { fnv1a } = await import('../../kit/seed.js');
  const all = [...Array.from({ length: 200 }, (_, i) => farBed(FAR_FROM + i)), ...Array.from({ length: 400 }, (_, i) => dailyBed(new Date(Date.UTC(2026, 11, 20) + i * 864e5).toISOString().slice(0, 10)))];
  assert.equal(fnv1a(JSON.stringify(all)), 2647689698, 'the made beds changed: 200 far beds and 400 days must stay as shipped');
}
for (let round = 0; round < 30; round++) {
  const kinds = Array.from({ length: KINDS.length }, (_, i) => kindOf(farBed(FAR_FROM + round * KINDS.length + i)));
  assert.deepEqual([...kinds].sort(), [...KINDS].sort(), 'each round of far beds holds every kind once');
}
for (let n = FAR_FROM; n < FAR_FROM + 4000; n++) assert.notEqual(kindOf(farBed(n)), kindOf(farBed(n + 1)), 'two far beds in a row are different kinds: ' + n);
// A stored far number of any size costs nothing to open and is read as the last far bed.
{
  const began = performance.now(), huge = farBed(Number.MAX_SAFE_INTEGER);
  assert.equal(huge.far, FAR_MAX);
  assert.ok(performance.now() - began < 50, 'a huge far number opens at once');
  assert.throws(() => dailyBed('2026-13-45'), RangeError, 'a day that is not a day makes no bed');
}
const dayAt = n => new Date(Date.UTC(2026, 11, 20) + n * 864e5).toISOString().slice(0, 10);
for (let n = 0; n < 800; n++) assert.notEqual(kindOf(dailyBed(dayAt(n))), kindOf(dailyBed(dayAt(n + 1))), 'two days in a row are different kinds: ' + dayAt(n));
// Wind: a grain let go at rest lands where drift() says, and nowhere else. No grain is lost.
for (const [wind, windEvery] of [[-1, 2], [1, 3]]) {
  const t = emptyTray(); t.wind = wind; t.windEvery = windEvery;
  t.cells[40 * W + 60] = 1;
  wait(t, 200);
  const at = t.cells.findIndex(g => g), want = 60 + sim.drift(t, H - 2 - 40);
  assert.equal(count(t.cells), 1);
  assert.ok(Math.abs(at % W - want) <= 1 && at % W !== 60, `the wind carries a falling grain: landed at ${at % W}, expected ${want}`);
}
// A flipped jar wants blue first: ochre under blue does not win it, blue under ochre does.
{
  const bed = { kind: 'layers', flip: true, words: 'Flip', id: 'test:flip', level: 50, seed: 9 };
  const wrong = create(50, 9, { bed });
  for (let k = 0; k < 16; k++) { const x = k < 8 ? 20 : 100; stroke(wrong, x, columnTop(wrong, x) + 3, 60, 94); wait(wrong, 150); }
  assert.ok(wrong.goal.ochre >= wrong.goal.need && wrong.goal.blue >= wrong.goal.need && wrong.status === 'play', 'ochre first does not win a flipped jar');
}
function playMade(bed) {
  const s = create(bed.level, bed.seed, { bed }), initial = s.total;
  wait(s, 60);
  let n = 0;
  for (; n < 60 && s.status === 'play'; n++) {
    const h = s.hint;
    stroke(s, h.x, h.y, h.toX, h.toY);
    if (s.goal.topLine) { wait(s, 16); for (let i = 0; i < 900 && s.status === 'play' && s.progress < 0.95 && Math.abs(s.gate.x - s.goal.x) > 10; i++) step(s); }
    else wait(s, s.gate && s.kind === 'glass' ? 1000 : 120);
  }
  wait(s, 600);
  assert.equal(mass(s), initial, 'mass on ' + bed.id);
  assert.equal(s.status, 'won', `the hint-following player clears ${bed.id}: ${JSON.stringify(bed)}`);
  return n;
}
const long = process.argv.includes('--long'), strokesBy = {};
const made = [...Array.from({ length: long ? 200 : 48 }, (_, i) => farBed(FAR_FROM + i)), ...Array.from({ length: long ? 400 : 60 }, (_, i) => dailyBed(dayAt(i)))];
for (const bed of made) (strokesBy[kindOf(bed) + (bed.wind ? ' in wind' : '')] ||= []).push(playMade(bed));
console.log(`Past bed 10: ${made.length}/${made.length} made beds won by following the hint (${long ? 200 : 48} far beds, ${long ? 400 : 60} days). Strokes:`,
  Object.entries(strokesBy).map(([k, v]) => `${k} ${Math.min(...v)}-${Math.max(...v)} (${v.length})`).join(', '));

// Slow hands (2026-12-22). A hand that takes two seconds over a carry pours its sand out on the way: by default it does
// not finish the middle beds. With Touch pouring "When lifted" (the page holds the handful until the finger lifts, as
// here: speed kept up and the drip cleared each tick) the same slow hand finishes them. The default is unchanged.
function slowHand(level, ticks, lift, max = 30) {
  const s = create(level, 553 + level * 971); wait(s, 60);
  let n = 0;
  for (; n < max && s.status === 'play'; n++) {
    const h = s.hint; press(s, h.x, h.y);
    for (let j = 1; j <= ticks; j++) {
      move(s, h.x + (h.toX - h.x) * j / ticks, h.y + (h.toY - h.y) * j / ticks);
      if (lift) { s.hand.speed = Math.max(s.hand.speed || 0, 2); s.hand.drip = 0; }
      step(s);
    }
    release(s); wait(s, 150);
  }
  wait(s, 600);
  assert.equal(mass(s), s.total);
  return s.status === 'won' ? n : 0;
}
const slowRows = [4, 7, 8, 9].map(level => {
  const rest = slowHand(level, 120, false), lift = slowHand(level, 120, true);
  assert.ok(lift > 0 && lift <= 12, `a two-second carry that pours when lifted clears bed ${level}`);
  return `bed ${level}: at rest ${rest || 'not in 30'}, when lifted ${lift}`;
});
assert.equal(slowHand(4, 120, false), 0, 'by default a two-second carry does not clear bed 4 in 30 handfuls (the reason the setting exists)');
console.log('Two-second carries, handfuls to clear:', slowRows.join('; '));

// What "fewest" counts (2026-12-23, tally.js). One press that takes a handful, lets it pour out at rest and takes a
// second one without lifting has taken two handfuls, not one: counting presses let a single unbroken press clear
// bed 4 and far bed 11 "in 1 move".
{
  const { counter, realDay } = await import('./tally.js');
  // One press, three trips: dig down at the cue, carry to its end, stay until the handful has poured (or, where a
  // resting hand keeps some, for 150 ticks), come back and dig again without lifting.
  const chained = level => {
    const s = level > 10 ? (b => create(b.level, b.seed, { bed: b }))(farBed(level)) : create(level, 553 + level * 971);
    wait(s, 60);
    const c = counter(), h = { ...s.hint }, seen = [];
    const go = (x1, y1, x2, y2, ticks) => { for (let j = 1; j <= ticks; j++) { move(s, x1 + (x2 - x1) * j / ticks, y1 + (y2 - y1) * j / ticks); c.see(s.hand); step(s); c.see(s.hand); } };
    press(s, h.x, h.y); c.see(s.hand);
    for (let trip = 0; trip < 3 && s.status === 'play'; trip++) {
      go(h.x, h.y, h.x, h.y + 8, 6);
      const took = s.hand.load;
      go(h.x, h.y + 8, h.toX, h.toY, 14);
      for (let j = 0; j < 150 && s.hand.load > 0 && s.status === 'play'; j++) { step(s); c.see(s.hand); }
      seen.push([took, s.hand.load]);
      go(h.toX, h.toY, h.x, h.y - 6, 14);
    }
    release(s); c.see(s.hand);
    assert.equal(mass(s), s.total);
    return { counted: c.n, seen };
  };
  for (const level of [4, 11]) {
    const run = chained(level), trips = run.seen.filter(([took]) => took > 0).length;
    assert.ok(trips >= 2, `the unbroken press took sand on at least two trips on bed ${level}: ${JSON.stringify(run.seen)}`);
    assert.ok(run.counted >= trips, `one unbroken press on bed ${level} counts each handful (${run.counted} for ${trips} trips: ${JSON.stringify(run.seen)}), not 1`);
  }
  const c = counter();
  assert.equal(c.see({ down: true, load: 0 }), 0, 'a press on nothing is not counted');
  assert.equal(c.see({ down: true, load: 3 }), 1);
  assert.equal(c.see({ down: true, load: 90 }), 1, 'a handful that grows is one handful');
  assert.equal(c.see({ down: true, load: 87 }), 1);
  assert.equal(c.see({ down: true, load: 89 }), 1, 'a few grains dripped and taken again are the same handful');
  assert.equal(c.see({ down: true, load: 40 }), 1);
  assert.equal(c.see({ down: true, load: 75 }), 2, 'sand taken after pouring is a second handful, though the first had not run out');
  assert.equal(c.see({ down: false, load: 0 }), 2);
  assert.equal(c.see({ down: true, board: true, load: 0 }), 3, 'taking the board counts');
  assert.equal(c.see({ down: true, board: true, load: 0 }), 3);
  assert.deepEqual(['2026-12-24', '2026-13-45', '2026-02-30', '24-12-2026', '', null].map(realDay), ['2026-12-24', '', '', '', '', ''], 'only a real calendar day is a day');
  console.log('One unbroken press: every handful it takes on bed 4 and far bed 11 is counted.');
}

// Scripted players and rule probes for Seed Sling. They run sim.js, the same fixed-tick rules as the page, and only
// ever select a flower, choose a seed kind and pull: the player's own inputs.
//   node experiments/sling/bots.mjs               probes, stored routes, idle / one-throw / random / clumsy players, choices, dailies
//   node experiments/sling/bots.mjs --search      search every garden's par again (slow: the last gardens take minutes)
//   node experiments/sling/bots.mjs --search --write   and store the routes found in routes.js (--only 3,17 for some gardens)
//   node experiments/sling/bots.mjs --full        larger samples for the thumb players and 45 daily dates
//   node experiments/sling/bots.mjs --mutate      water stops taking seeds: the water probe must fail, exit 1
//   node experiments/sling/bots.mjs --off pods    pods stop bursting: the pod checks must fail, exit 1
//   node experiments/sling/bots.mjs --off pouch   the pouch never empties: the random-player and loss checks must fail, exit 1
import { readFile, writeFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
const arg = name => process.argv.includes(name);
const off = process.argv.includes('--off') ? process.argv[process.argv.indexOf('--off') + 1] : '';
let source = await readFile(new URL('./sim.js', import.meta.url), 'utf8');
const swap = (from, to) => { if (!source.includes(from)) throw new Error('mutation did not apply: ' + from); source = source.replace(from, to); };
if (arg('--mutate')) swap("p.type === 'water' || p.type === 'thorn'", "p.type === 'thorn'");
if (off === 'pods') swap('if (d <= p.pod) near.push', 'if (d < 0) near.push');
if (off === 'pouch') swap("if (!total(s)) return fail(s, 'empty');", "if (!total(s)) s.left.d = 1;");
const changed = arg('--mutate') || !!off;
let sim;
if (changed) {
  // A broken copy of the rules, loaded from memory. The file on disk is untouched.
  const dir = new URL('.', import.meta.url).href;
  source = source.replace("'../kit/curve.js'", `'${new URL('../kit/curve.js', import.meta.url).href}'`).replace("'./levels.js'", `'${dir}levels.js'`);
  sim = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
} else sim = await import('./sim.js');
const { DT, GAIN, MAX_PULL, LEVELS, KINDS, level, build, tune, daily, create, select, choose, launch, step, resolve, apply, copy, sig, options, guide, solve, preview, score, starsFor, total, remaining, busy, birdAt } = sim;
const { ROUTES } = await import('./routes.js');

let failures = 0, assertions = 0;
const check = (ok, name) => { assertions++; if (!ok) { failures++; console.error('FAIL ' + name); } };
const wait = (s, n) => { for (let i = 0; i < n; i++) step(s); };
const rng = seed => { let r = seed >>> 0; return () => { r = (Math.imul(r, 1664525) + 1013904223) >>> 0; return r / 4294967296; }; };
const garden = raw => build({ k: 'probe', ...raw }, 0, 'probe');
const throwAt = (s, dx, dy, kind = 'd') => { choose(s, kind); launch(s, dx, dy); return resolve(s); };

// At full extension, copy the first dot drawn by the tutorial into a real launch.
{
  const page = await readFile(new URL('./main.js', import.meta.url), 'utf8');
  const draw = page.slice(page.indexOf('  const demo = show ?'), page.indexOf('  const aim = finger'));
  const s = create(level(0)), flower = s.flowers[s.selected], dots = [];
  runInNewContext(draw, { s, show: true, clock: 1.5, line() {}, preview, ellipse: (x, y) => dots.push([x, y]) });
  const [[x, y]] = dots;
  launch(s, x - flower.x, y - (flower.y - 20));
  resolve(s);
  check(remaining(s) === 1, 'copying the tutorial finger lands on the first patch');

  // Compare the visible power ring for a keyboard pull with a finger at the same extension.
  const aim = page.slice(page.indexOf('  const aim = finger'), page.indexOf('  for (const b of [s.seed, s.wseed])'));
  function ring(dy, keyed) {
    const pull = { dx: 0, dy }, g = { setLineDash() {}, beginPath() {}, arc() {}, stroke() { this.ink = this.strokeStyle; } };
    runInNewContext(aim, { s: create(level(0)), screen: 'play', keyed, keyAim: pull, finger: keyed ? null : pull,
      g, TAU: 2 * Math.PI, MAX_PULL, busy, preview, set: { get: () => 'full' }, ellipse() {}, line() {}, seedArt() {} });
    return g.ink;
  }
  check(ring(MAX_PULL, true) === ring(MAX_PULL, false) && ring(MAX_PULL, true) !== ring(80, true), 'keyboard aim lights the same ring at full power');
}

// ---- 1. Rule probes: explicit small gardens with outcomes stated here, not read from the rules.
{
  // A small start ledge on the left and one surface across the garden below it (above it for the thorn, which also
  // takes a seed on the way up). The seed is thrown gently to the right, off the ledge.
  const drop = (type, upward = false) => {
    const l = garden({ start: [0, upward ? 350 : 250, 40], soil: [[320, 60, 40]], [type]: [[upward ? 0 : 60, 300, upward ? 360 : 300]] });
    const s = create(l); launch(s, upward ? -10 : -70, upward ? 70 : 5);
    for (let n = 0; n < 120 && s.seed; n++) { step(s); if (s.events.some(e => e.e === 'bounce')) break; }
    return s;
  };
  const water = drop('water');
  check(!water.seed && water.flowers.length === 1 && water.events.some(e => e.reason === 'water'), 'water loses a seed and grows no flower');
  check(water.status === 'play' && water.seeds === 1 && total(water) === create(water.level).left.d - 1, 'a lost seed is spent from the pouch');
  const thorn = drop('thorn', true);
  check(!thorn.seed && thorn.events.some(e => e.reason === 'thorn'), 'thorns take a seed crossing upward');
  const rock = drop('rock');
  check(rock.seed?.vy < 0 && rock.flowers.length === 1 && rock.events.some(e => e.e === 'bounce'), 'stone turns a falling seed upward and grows nothing');
  const lily = drop('lily');
  check(!lily.seed && lily.flowers.length === 2 && lily.status === 'play', 'a lily holds a flower and does not finish the garden');
  // A wall: a level throw to the right comes back.
  const wl = garden({ soil: [[300, 300, 40]], walls: [[200, 300, 260]] }), w = create(wl); launch(w, -60, 20);
  let back = false; for (let n = 0; n < 200 && w.seed; n++) { step(w); if (w.seed && w.seed.vx < 0) back = true; }
  check(back && w.events.concat([]).length >= 0 && w.flowers.length === 1, 'a wall sends a dandelion back');
  // A twig fence: an acorn breaks it and it stays broken; a dandelion does not.
  const tl = garden({ a: 1, soil: [[300, 300, 40]], walls: [[200, 300, 260, 1]] });
  const t1 = create(tl); throwAt(t1, -60, 20, 'd'); check(t1.broken.length === 0, 'a dandelion does not break a twig fence');
  const t2 = create(tl); throwAt(t2, -60, 20, 'a'); check(t2.broken.length === 1 && t2.left.a === 0, 'an acorn breaks a twig fence and is spent');
  // A bird over the start eats a dandelion thrown straight up and leaves an acorn.
  const bl = garden({ a: 1, soil: [[300, 300, 40]], birds: [[65, 66, 400]] });
  const b1 = create(bl); launch(b1, 0, 100); let eaten = false; for (let n = 0; n < 60 && b1.seed; n++) { step(b1); if (b1.events.some(e => e.reason === 'bird')) eaten = true; }
  check(eaten && !b1.seed, 'a bird eats a dandelion');
  const b2 = create(bl); choose(b2, 'a'); launch(b2, 0, 100); for (let n = 0; n < 30; n++) step(b2);
  check(!!b2.seed && b2.events.some(e => e.e === 'scare'), 'a bird leaves an acorn alone');
  // Kinds: at the same full pull the puff rises higher than the dandelion, the acorn lower.
  const apex = kind => { const s = create(garden({ a: 1, p: 1, soil: [[300, 300, 40]], start: [130, 540, 100] })); choose(s, kind); launch(s, 0, 100); let top = 999; for (let n = 0; n < 400 && s.seed; n++) { step(s); if (s.seed) top = Math.min(top, s.seed.y); } return top; };
  check(apex('p') < apex('d') - 60 && apex('a') > apex('d') + 30, 'a puff floats higher than a dandelion and an acorn lower');
  // A pod blooms what is inside its ring, chains through a second pod, and leaves a patch outside the ring.
  const pl = garden({ start: [20, 400, 95], pods: [[150, 400, 60, 125], [240, 400, 60, 80]], soil: [[60, 330, 60], [300, 350, 50], [300, 100, 50]] });   // patches 1 2 3, pods 4 5
  const p = create(pl); const shot = options(p).find(o => { const c = copy(p); apply(c, o); return c.flowers[1]?.platform === 4; });
  if (shot) apply(p, shot);
  check(!!shot && [4, 5, 1, 2].every(i => p.flowers.some(f => f.platform === i)) && !p.flowers.some(f => f.platform === 3) && p.seeds === 1, 'one seed on a pod blooms its ring and chains through the next pod, and no further');
  check(p.best >= 4, 'the chain is counted');
  // The pouch: when it is empty with patches bare the garden is lost.
  const e = create(garden({ soil: [[300, 100, 40]] })); let guard = 0;
  while (e.status === 'play' && guard++ < 20) throwAt(e, 60, 10);
  check(e.status === 'lost' && e.reason === 'empty' && total(e) === 0, 'an empty pouch with bare patches loses the garden');
  check(launch(e, -30, 60) === false, 'no throw after the garden is lost');
  // The thistle: it takes the patch it announced after the player's throw; a dandelion cannot retake it; an acorn can; an acorn on the root ends it.
  const hl = garden({ a: 1, thistle: [300, 420, 150], soil: [[190, 400, 90], [40, 300, 90]] });
  const h = create(hl); const aimed = h.weedAim?.to; throwAt(h, 60, 10);
  check(aimed === 1 && h.weeds.includes(1), 'the thistle takes the patch it announced when the player misses');
  const h2 = copy(h); const before = h2.flowers.length; const on = options(h2, { waits: [0] }).filter(o => o.kind === 'd'); 
  check(!on.some(o => { const c = copy(h2); apply(c, o); return c.flowers.some(f => f.platform === 1); }), 'a dandelion cannot bloom a thistle patch');
  const ac = options(h2, { waits: [0] }).find(o => o.kind === 'a' && (() => { const c = copy(h2); apply(c, o); return c.flowers.some(f => f.platform === 1); })());
  check(!!ac && before === 1, 'an acorn clears a thistle patch and blooms it');
  const hr = garden({ a: 1, thistle: [200, 470, 150], soil: [[40, 300, 90], [250, 300, 80]] });
  const root = options(create(hr), { waits: [0] }).find(o => { const c = create(hr); apply(c, o); return c.rootDead; });
  check(!!root && root.kind === 'a', 'an acorn on the root ends the thistle');
  const deny = create(hl); const first = options(deny, { waits: [0] }).find(o => { const c = copy(deny); apply(c, o); return c.flowers.some(f => f.platform === 1); });
  apply(deny, first); check(deny.weeds.length === 0 && deny.events.some(e => e.e === 'weed-miss'), 'blooming the announced patch first wastes the thistle\'s throw');
  const og = create(garden({ thistle: [300, 420, 150], soil: [[190, 400, 90], [40, 300, 90]] })); throwAt(og, 60, 10);
  check(og.status === 'lost' && og.reason === 'overgrown', 'a thistle patch with no acorn or pod left loses the garden');
  const cap = create(level(0)); launch(cap, 0, 1000);
  check(Math.abs(Math.abs(cap.seed.vy) - GAIN * MAX_PULL) < 1e-9 && cap.seeds === 1, 'the pull caps at 100 units and spends one seed');
  const aiming = create(level(6)), was = JSON.stringify(aiming), points = preview(aiming, -30, 70);
  check(points.length > 5 && JSON.stringify(aiming) === was, 'the aim arc is drawn from the rules and leaves the run untouched');
  wait(aiming, 60); const later = preview(aiming, -30, 70);
  check(Math.abs(later.at(-1).x - points.at(-1).x) > 0.5, 'in wind the aim arc moves with the gust');
}

// ---- 2. The gradient: every scalar hardens one way and keeps its floor far past the last garden.
{
  let prev = tune(0), ok = true;
  for (const p of [1, 2, 5, 10, 23, 50, 1000, 1e6, 1e9]) {
    const t = tune(p);
    ok &&= t.width <= prev.width && t.spare <= prev.spare && t.wind >= prev.wind && t.bird <= prev.bird && t.dots <= prev.dots;
    ok &&= t.width >= 0.6 && t.spare >= 2 && t.wind <= 64 && t.bird >= 300 && t.dots >= 9;
    prev = t;
  }
  check(ok, 'every difficulty scalar moves one way along the gradient and keeps its floor at any progress');
  check(tune(0).spare === 3 && tune(0).width === 1, 'the first garden is the easy end of the gradient');
  for (let i = 0; i < LEVELS; i++) check(level(i).platforms.every(p => !p.target || p.w >= 30), `garden ${i + 1}: no patch narrower than 30 units`);
  // The gust limit holds after a garden's own multiplier too (sweep 2026-12-02: garden 22 blew 69).
  for (let i = 0; i < LEVELS; i++) check(Math.abs(level(i).wind) <= 64, `garden ${i + 1}: gust ${Math.abs(level(i).wind)} within 64 units/s^2`);
}

// ---- 3. Par: search and stored routes.
function search(l, { maxDepth = 10, budget = 6000 } = {}) {
  const cache = new Map(); let nodes = 0;
  const timed = l.wind || l.birds.length;
  const opts = s => { const k = sig(s) + '@' + (timed ? s.tick : 0); if (!cache.has(k)) cache.set(k, options(s, { rich: true, robustOnly: true })); return cache.get(k); };
  for (let depth = 1; depth <= maxDepth; depth++) {
    const dead = new Set();
    const dfs = (s, left) => {
      if (s.status === 'won') return [];
      if (s.status !== 'play' || left === 0 || nodes > budget) return null;
      const key = sig(s) + '@' + left + '@' + (timed ? s.tick % 1200 : 0); if (dead.has(key)) return null;
      nodes++;
      for (const o of opts(s)) { const c = copy(s); apply(c, o); const r = dfs(c, left - 1); if (r) return [o, ...r]; }
      dead.add(key); return null;
    };
    const r = dfs(create(l, { extra: 20 }), depth);
    if (r) return { par: depth, shots: r, nodes };
  }
  return { par: null, nodes };
}
const round = o => ({ from: o.from, kind: o.kind, wait: o.wait, dx: Math.round(o.dx * 100) / 100, dy: Math.round(o.dy * 100) / 100 });
function replay(l, shots, extra = 0) { const s = create(l, { extra }); for (const o of shots) { if (s.status !== 'play') break; apply(s, o); } return s; }
const header = '// Written by `node experiments/sling/bots.mjs --search --write`. One par route per garden: each throw is a flower,\n// a seed kind, ticks to wait first, and a pull. bots.mjs replays them through the rules on every run.\n';
const routes = ROUTES.slice();
if (arg('--search')) {
  // --only 3,17 searches those gardens (numbered from 1) and keeps the stored routes of the others.
  const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1].split(',').map(Number) : null;
  for (let i = 0; i < LEVELS; i++) {
    if (only && !only.includes(i + 1)) continue;
    const l = level(i), t = Date.now(), r = search(l);
    const shots = r.shots ? r.shots.map(round) : null;
    const ok = !!shots && replay(l, shots, 20).status === 'won';
    check(ok, `garden ${i + 1} ${l.key}: a route of throws that each survive a 3-unit slip exists and replays after rounding`);
    console.log(`search ${String(i + 1).padStart(2)} ${l.key.padEnd(8)} par ${r.par} (stored ${l.par}) nodes ${r.nodes} ${Date.now() - t} ms`);
    if (ok) routes[i] = shots;
    if (arg('--write') && !changed && ok) await writeFile(new URL('./routes.js', import.meta.url), header + 'export const ROUTES = [\n' + Array.from({ length: LEVELS }, (_, k) => '  ' + JSON.stringify(routes[k] || null) + ',').join('\n') + '\n];\n');
  }
}
const rows = [];
// The thistle rings only a patch its throw reaches. A player who wastes every seed (a short throw onto the own
// ledge) must see each thistle throw end in a take, in the gardens with no wind and no bird to turn its seed.
if (!off && !arg('--mutate')) {
  let throws = 0, takes = 0;
  for (let i = 0; i < LEVELS; i++) {
    const l = level(i);
    if (!l.thistle || l.wind || l.birds.length) continue;
    const s = create(l);
    for (let n = 0; n < 12 && s.status === 'play'; n++) {
      s.events.length = 0;
      if (launch(s, 0, -40) === false) break;
      resolve(s);
      for (const e of s.events) { if (e.e === 'weed-launch') throws++; if (e.e === 'weed-take') takes++; }
    }
  }
  check(throws >= 10 && takes === throws, `a thistle throw at a patch nobody bloomed takes it (${takes} of ${throws})`);
}
if (!off && !arg('--mutate')) {
  check(routes.length === LEVELS && routes.every(Boolean), `a stored route for each of the ${LEVELS} gardens`);
  for (let i = 0; i < LEVELS; i++) {
    if (!routes[i]) continue;
    const l = level(i), s = replay(l, routes[i]);
    check(routes[i].length === l.par, `garden ${i + 1} ${l.key}: stored par ${l.par} is the length of the searched route (${routes[i].length})`);
    check(s.status === 'won' && s.seeds === l.par, `garden ${i + 1} ${l.key}: the stored route wins in par ${l.par} (got ${s.status} in ${s.seeds})`);
    check(total(create(l)) >= l.par + 1, `garden ${i + 1}: the pouch holds par and at least one spare`);
    const again = replay(l, routes[i]);
    check(JSON.stringify(again.flowers) === JSON.stringify(s.flowers) && again.tick === s.tick, `garden ${i + 1}: the route replays to the same tick`);
  }
}

// ---- 4. Players who do not play. Idle: no input for 2 minutes. One throw: the route's first throw, then nothing.
// Random: random flower, random kind, random pull until the garden ends.
function randomRun(l, seed) {
  const r = rng(seed), s = create(l);
  let guard = 0;
  while (s.status === 'play' && guard++ < 60) {
    wait(s, Math.floor(r() * 90));
    select(s, Math.floor(r() * s.flowers.length));
    choose(s, ['d', 'a', 'p'][Math.floor(r() * 3)]);
    const a = Math.PI * r(), m = 20 + r() * 80;
    launch(s, Math.cos(a) * m, Math.sin(a) * m * (r() < 0.85 ? 1 : -1)); resolve(s);
  }
  return s;
}
const RANDOM_RUNS = 200;
let idleWins = 0, oneWins = 0, randomWins = [], randomLost = 0, randomAll = 0;
for (let i = 0; i < LEVELS; i++) {
  const l = level(i), idle = create(l); wait(idle, 7200);
  if (idle.status === 'won' || idle.flowers.length > 1) idleWins++;
  if (routes[i]) { const one = create(l); apply(one, routes[i][0]); wait(one, 7200); if (one.status === 'won') oneWins++; }
  let wins = 0;
  for (let k = 0; k < RANDOM_RUNS; k++) { const s = randomRun(l, 7919 * (i + 1) + k); randomAll++; if (s.status === 'won') wins++; else if (s.status === 'lost') randomLost++; }
  randomWins.push(wins);
}
check(idleWins === 0, `an idle player wins nothing and grows nothing in any garden (${idleWins} gardens)`);
check(oneWins === 0, `a player who throws once and stops finishes no garden (${oneWins} gardens)`);
// Pass lines, written in NOTES.md before the first run: a random player finishes garden 1 less than half the time,
// gardens 2 and 3 less than 15% of the time, any later garden less than 3% of the time, and loses (the pouch
// empties) in more than 90% of all its runs.
check(randomWins[0] < RANDOM_RUNS * 0.5, `random player, garden 1: ${randomWins[0]} / ${RANDOM_RUNS} wins, under half`);
check(randomWins[1] < RANDOM_RUNS * 0.15 && randomWins[2] < RANDOM_RUNS * 0.15, `random player, gardens 2 and 3: ${randomWins[1]} and ${randomWins[2]} / ${RANDOM_RUNS}, under 15%`);
check(randomWins.slice(3).every(w => w < RANDOM_RUNS * 0.03), `random player, gardens 4 on: at most ${Math.max(...randomWins.slice(3))} / ${RANDOM_RUNS}, under 3%`);
check(randomLost > randomAll * 0.9, `random player loses ${randomLost} of ${randomAll} runs, over 90%`);

// ---- 5. A clumsy thumb. It follows the par route; every pull is off by up to `jitter` units on each axis. After a
// miss or a different result it plans again from the garden as it really is (the greedy guide, cached per position).
const plans = new Map();
function plan(s) {
  const key = s.level.id + '|' + sig(s) + '|' + s.flowers.map(f => Math.round(f.x / 6)).join('.') + '|' + (s.level.wind || s.level.birds.length ? s.tick % 60 : 0);
  if (!plans.has(key)) plans.set(key, guide(s, { robustOnly: true }) || guide(s));
  return plans.get(key);
}
function clumsy(l, route, seed, jitter) {
  const r = rng(seed), s = create(l);
  let k = 0, onRoute = true, guard = 0;
  while (s.status === 'play' && guard++ < 40) {
    let shot = onRoute && route[k] ? route[k] : plan(s);
    if (!shot) { wait(s, 30); if (guard > 30) break; continue; }
    let want = null;
    if (onRoute) { const c = copy(s); apply(c, shot); want = sig(c); }
    wait(s, shot.wait || 0); select(s, shot.from); choose(s, shot.kind || 'd');
    launch(s, shot.dx + (r() * 2 - 1) * jitter, shot.dy + (r() * 2 - 1) * jitter); resolve(s);
    if (onRoute && sig(s) === want) k++; else onRoute = false;
  }
  return s;
}
const CLUMSY_RUNS = arg('--full') ? 60 : 20;
if (!off && !arg('--mutate') && routes.length === LEVELS && routes.every(Boolean)) {
  console.log('\nGarden            par pouch  careful(±3)  clumsy(±7)  random  stars(clumsy)');
  const careful = [], rough = [];
  for (let i = 0; i < LEVELS; i++) {
    const l = level(i); let a = 0, b = 0, stars = 0;
    for (let n = 0; n < CLUMSY_RUNS; n++) {
      if (clumsy(l, routes[i], 1000 * i + n, 3).status === 'won') a++;
      const s = clumsy(l, routes[i], 5000 * i + n, 7); if (s.status === 'won') { b++; stars += starsFor(s.seeds, l.par); }
    }
    careful.push(a / CLUMSY_RUNS); rough.push(b / CLUMSY_RUNS);
    const row = { garden: i + 1, key: l.key, par: l.par, pouch: total(create(l)), careful: a / CLUMSY_RUNS, clumsy: b / CLUMSY_RUNS, random: randomWins[i] / RANDOM_RUNS, stars: b ? stars / b : 0 };
    rows.push(row);
    console.log(`${String(i + 1).padStart(2)} ${l.key.padEnd(10)} ${String(l.par).padStart(6)} ${String(row.pouch).padStart(5)} ${(row.careful * 100).toFixed(0).padStart(10)}% ${(row.clumsy * 100).toFixed(0).padStart(10)}% ${(row.random * 100).toFixed(1).padStart(6)}% ${row.stars.toFixed(1).padStart(8)}`);
  }
  // Pass lines (NOTES.md): the careful thumb finishes every garden at least 80% of the time; the clumsy thumb
  // finishes the first three at least 85% and no garden under 30%; the last eight gardens average at least 15
  // points under the first eight for the clumsy thumb (the set gets harder, and not only by one garden).
  const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
  check(careful.every(v => v >= 0.8), `careful thumb: every garden at least 80% (lowest ${(Math.min(...careful) * 100).toFixed(0)}%)`);
  check(rough.slice(0, 3).every(v => v >= 0.85), `clumsy thumb: the first three gardens at least 85% (${rough.slice(0, 3).map(v => (v * 100).toFixed(0)).join(', ')})`);
  check(rough.every(v => v >= 0.3), `clumsy thumb: no garden under 30% (lowest ${(Math.min(...rough) * 100).toFixed(0)}%)`);
  check(mean(rough.slice(0, 8)) - mean(rough.slice(-8)) >= 0.15, `clumsy thumb: last eight gardens ${(mean(rough.slice(-8)) * 100).toFixed(0)}% against first eight ${(mean(rough.slice(0, 8)) * 100).toFixed(0)}%`);
}

// ---- 6. Is each choice real? Three plans on every garden, each a rule for picking among the throws that work:
//   route    the par route;   greedy   the throw worth most now (pods first);   near   the closest patch first, pods last.
// And the garden with its pods switched to plain soil ("no pods"). A choice is real where two plans both finish
// with different seed counts, or one finishes and the other loses.
function policy(l, pickFn) {
  const s = create(l); let guard = 0;
  while (s.status === 'play' && guard++ < 30) {
    const list = options(s, { robustOnly: true });
    const o = list.length ? pickFn(s, list) : null;
    if (!o) break;
    apply(s, o);
  }
  return s;
}
const greedyPick = (s, list) => list.slice().sort((a, b) => b.value - a.value || a.wait - b.wait)[0];
const landing = (s, o) => { const c = copy(s); apply(c, o); const f = c.flowers.find(f => !s.flowers.some(g => g.platform === f.platform)); return f || null; };
const nearPick = (s, list) => {
  let best = null;
  for (const o of list) {
    const f = landing(s, o); if (!f) continue;
    const from = s.flowers[o.from], pod = s.level.platforms[f.platform].pod ? 1000 : 0;
    const cost = Math.hypot(f.x - from.x, f.y - from.y) + pod + (o.kind === 'd' ? 0 : 500);
    if (!best || cost < best.cost) best = { o, cost };
  }
  return best ? best.o : list[0];
};
if (!arg('--mutate') && off !== 'pouch') {
  console.log('\nGarden            par pouch   greedy     near     no-pods');
  let differ = 0, podGardens = 0, podCost = 0, podLose = 0, nearLose = 0;
  const show = s => s.status === 'won' ? `${s.seeds} won` : `${s.seeds} ${s.status === 'lost' ? 'lost' : 'stuck'}`;
  for (let i = 0; i < LEVELS; i++) {
    const l = level(i), g = policy(l, greedyPick), n = policy(l, nearPick);
    const hasPods = l.platforms.some(p => p.pod);
    let np = null;
    if (hasPods) { const plain = { ...l, platforms: l.platforms.map(p => ({ ...p, pod: 0 })) }; np = policy(plain, greedyPick); podGardens++; if (np.status !== 'won') podLose++; if (np.status !== 'won' || np.seeds > g.seeds) podCost++; }
    if (g.status !== n.status || g.seeds !== n.seeds) differ++;
    if (n.status !== 'won') nearLose++;
    console.log(`${String(i + 1).padStart(2)} ${l.key.padEnd(10)} ${String(l.par).padStart(6)} ${String(total(create(l))).padStart(5)} ${show(g).padStart(9)} ${show(n).padStart(9)} ${(np ? show(np) : '-').padStart(10)}`);
  }
  // Pass lines (NOTES.md): the two plans end differently in at least 8 gardens; the closest-first plan loses at
  // least 4 gardens (order matters enough to lose); in every garden with pods, switching them off costs seeds or the
  // garden, and in at least half of them it loses the garden.
  check(differ >= 8, `greedy and closest-first end differently in ${differ} gardens (at least 8)`);
  check(nearLose >= 4, `closest-first loses ${nearLose} gardens (at least 4)`);
  check(podCost === podGardens && podGardens >= 8, `pods off costs seeds or the garden in ${podCost} of ${podGardens} pod gardens`);
  check(podLose * 2 >= podGardens, `pods off loses ${podLose} of ${podGardens} pod gardens (at least half)`);
}

// ---- 7. Today's garden: every date builds, solves, and builds the same again.
if (!off && !arg('--mutate')) {
  let t0 = Date.now(), n = 0, retries = 0, parSum = 0, worst = 0;
  for (let d = new Date('2026-11-01T00:00:00Z'); n < (arg('--full') ? 45 : 10); d = new Date(d.getTime() + 86400000), n++) {
    const key = d.toISOString().slice(0, 10), t = Date.now(), l = daily(key); worst = Math.max(worst, Date.now() - t);
    const again = daily(key);
    check(JSON.stringify(l) === JSON.stringify(again), `daily ${key} builds the same garden twice`);
    const answer = solve(l);
    check(!!answer && replay(l, answer.shots).status === 'won' && answer.par === l.par && total(create(l)) === l.par + 2, `daily ${key} is finished by its own route inside its pouch`);
    retries += l.attempt; parSum += l.par;
  }
  check(JSON.stringify(daily('2026-11-22').platforms) !== JSON.stringify(daily('2026-11-23').platforms), 'two dates give two gardens');
  let threw = false; try { daily('2026-02-30'); } catch { threw = true; } check(threw, 'an impossible date is refused');
  console.log(`\n${n} dailies: mean par ${(parSum / n).toFixed(1)} for 9 patches, ${retries} discarded candidates, slowest build ${worst} ms, ${Date.now() - t0} ms in all (Node; the page builds one).`);
}
check(score(3, 19) === 1000000 - 3000 - 19, 'the board score formula is unchanged');

console.log(`\n${assertions} checks; ${failures ? failures + ' FAILED' : 'all passed'}.`);
process.exit(failures ? 1 : 0);

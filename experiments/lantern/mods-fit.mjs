// Round seventeen: each knob step's rough reward factor, from measured play.
//   node experiments/lantern/mods-fit.mjs [--seeds=80] [--write] [--rim=0] [--only=id,id]
// Owner, 2026-12-03: "Understandably some modifiers or some combinations will make things easier. And yeah let's quantify them roughly."
// A competent, light-limited bot (competent() below) rides every step of every knob alone, on nights 1, 10, 25 and 50, with a new save's
// boat and with the owner's kind of save (Hearts 2, Calm 3, Wick 3, Pull 3), on the same seeds as no modifier. Each cell records the
// seeds ridden, the dawns reached, the share of the river ridden (progress), the minutes ridden and the embers taken.
// A step's factor is the product of two ratios against no modifier, each a geometric mean over the eight cells:
//   pay  = base embers a minute / the step's embers a minute (at ×1): what it takes for the step to pay as a plain night does;
//   risk = base progress / the step's progress (progress floored at 0.05): above 1 when the step ends nights sooner.
//   factor = pay × risk, rounded to 0.05 and held between 0.1 and 4. A step that makes the night easier (more embers a minute, further
//   down the river) comes out under ×1; a harder one over.
// Clear rates saturate (every bot clears night 1; a new save rarely clears night 10), which is why progress, not dawns, sets the side.
// "Roughly" is the owner's word: one fit, no pair terms. A pick's reward is the product of its steps' factors, between FLOOR and CAP
// (mods/index.js). --write saves the cells and factors to mods-fit.json (read by scripts/lantern-round17.test.mjs) and the factors to
// mods/prices.js. Steps the bot cannot measure keep a hand price (HAND below), and the NOTES say so.
import { create, GRACE_PASS, sight, centre, half, speed, GOAL } from './sim.js?v=27';
import { startRun, stepRun, MODS, byId, pick, codes, grantOf, monotone } from './mods/index.js?v=6';
import { MIN_GAP } from './mods/duet.js?v=5';
import { slide } from './mods/ice.js?v=5';
import { NEAR } from './mods/skittish.js?v=5';

export const NIGHTS = [1, 10, 25, 50];
export const LOADOUTS = { new: {}, owner: { hearts: 2, calm: 3, wick: 3, pull: 3 } };
// Round eighteen-A: a step that is a stat level (mods/index.js grant) the owner's loadout already holds is measured on the new player's
// loadout only: on the owner's it changes nothing and would pull its factor towards ×1. Hearts steps set the hearts outright (oneheart
// start), so they are measured on both.
export const loadoutsOf = (id, code) => { const g = id && grantOf(id, code); return g && g[0] !== 'hearts' && (LOADOUTS.owner[g[0]] ?? 0) >= g[1] ? ['new'] : Object.keys(LOADOUTS); };
// The light-limited player. What the page shows (index.html draw(), view3d.js): a stone inside the lamp's circle is lit; with hazard
// outlines on (the default) a stone outside it still shows a glinting rim, dimmer; embers glow through the dark everywhere on screen.
// So this player reacts to a stone REACT seconds after it first comes into the lamp's circle, or RIM_REACT seconds after it first shows
// on screen as a rim, whichever is sooner (with --rim=0, only the lamp counts), and to an ember REACT seconds after it shows. It sees
// no further ahead than the screen (AHEAD river units). It knows the modifier it chose: on Thin ice it brakes ahead of the slide; with
// Skittish embers it aims where an ember will dart to; with Spark it strikes when the glow is nearly gone.
export const REACT = 0.2, RIM_REACT = 0.45, AHEAD = 1.2, ICE_LEAD = 0.25, ICE_GAIN = 4;
export function competent(r, mem, rim = true) {
  const s = r.s, L = sight(s), cy = s.y + 0.05, c = centre(s, s.y + 0.2), h = half(s, s.y + 0.2);
  const rocks = [], embers = [];
  for (const k of s.rocks) {
    const dy = k.y - s.y; if (dy < -0.05 || dy > AHEAD) continue;
    let m = mem.get(k); if (!m) { m = [Infinity, s.t]; mem.set(k, m); }
    if (m[0] === Infinity && Math.hypot(k.x - s.x, k.y - cy) < L + k.rad) m[0] = s.t;
    if (s.t - m[0] >= REACT || (rim && s.t - m[1] >= RIM_REACT)) rocks.push(k);
  }
  const v = Math.max(0.05, speed(s)), dart = s.magnet ? 0 : r.v.skittish ?? 0;
  for (const list of [s.embers, s.powers]) for (const e of list) {
    const dy = e.y - s.y; if (e.got || dy <= 0 || dy > AHEAD) continue;
    let m = mem.get(e); if (!m) { m = s.t; mem.set(e, m); }
    if (s.t - m < REACT) continue;
    let x = e.x;
    if (dart > 0 && e.kind === 'ember' && !e.opening && dy > 0.03) { // where it will be when the boat reaches its row
      const away = Math.sign(e.x - s.x) || 1, left = Math.min(dy, NEAR) - 0.03, ec = centre(s, e.y), eh = half(s, e.y) - 0.04;
      x = Math.max(ec - eh, Math.min(ec + eh, e.x + away * dart * left * left / (2 * NEAR * v)));
    }
    embers.push([x, dy, e.kind]);
  }
  let best = s.x, bestScore = -Infinity;
  for (let i = 0; i <= 24; i++) {
    const x = c - h + 0.04 + (2 * h - 0.08) * i / 24;
    let score = -Math.abs(x - s.x) * 0.6 - Math.abs(x - c) * 0.3;
    for (const k of rocks) { const dy = k.y - s.y, gap = Math.max(0, Math.abs(k.x - x) - k.len) - k.rad - 0.03; if (gap < 0.03) score -= (0.03 - gap) * 60 / (0.15 + Math.max(0, dy)); }
    for (const [ex, dy, kind] of embers) if (kind !== 'wisp') score += Math.max(0, 0.12 - Math.abs(ex - x)) * (4 + 6 * (1 - s.light)) / (0.3 + dy);
    if (score > bestScore) { bestScore = score; best = x; }
  }
  if (r.v.ice > 0) best = s.x + ICE_GAIN * (best - s.x - (r.vx ?? 0) * slide(s, r.v.ice) * ICE_LEAD);
  return best;
}
export function ride(seed, night, x, loadout, rim = true) {
  const s = create(seed, night, false, undefined, loadout);
  s.gentle = true; s.grace = GRACE_PASS; s.pass = true; // as the page sets every story night
  const r = startRun(s, x), mem = new Map();
  const spark = r.mods.find(m => m.id === 'spark'), duet = r.ids.includes('duet');
  for (let i = 0; i < 60 * 600 && !s.over; i++) {
    if (spark && r.tin > 0 && r.vis < 0.3) spark.strike(r);
    let target;
    if (duet) { const x = s.x; s.x = (x + r.x2) / 2; target = competent(r, mem, rim) - MIN_GAP / 2; s.x = x; r.target2 = target + MIN_GAP; } // the pair steers as one boat, the rope short
    else target = competent(r, mem, rim);
    stepRun(r, target);
    if (mem.size > 400) for (const k of mem.keys()) if (k.y < s.y - 0.5) mem.delete(k);
  }
  return { dawn: s.over === 'dawn', t: s.t, taken: s.taken, progress: Math.min(1, (s.y + s.bonus) / GOAL) };
}
// One cell: n seeds from `from`; sums, so cells pool by ratio of sums (embers / minutes), which is steadier than a mean of ratios.
export function cell(night, x, loadout, n, from = 1, rim = true) {
  let clear = 0, t = 0, taken = 0, progress = 0;
  for (let i = 0; i < n; i++) { const o = ride(from + i * 7919 + night, night, x, LOADOUTS[loadout], rim); clear += o.dawn; t += o.t; taken += o.taken; progress += o.progress; }
  return { n, clear, t: Math.round(t * 100) / 100, taken, progress: Math.round(progress * 1000) / 1000 };
}
export const perMin = c => c.taken / (c.t / 60);
export const reach = c => Math.max(0.05, c.progress / c.n);
// Hand prices: the meta knob (the bots read the sim, not the screen, so hiding help costs them nothing).
export const HAND = {
  bare: { 1: 1.1, 2: 1.2, 3: 1.35, 4: 1.5 },
  // Round eighteen-A: three stat steps the bots cannot price. Calm water slows the river and the flame together, so a night lasts longer
  // and the bots bank fewer embers a minute (c2 measured ×1.1) while they reach dawn more often (night 50: 39% against 15%); Long wick
  // (×1.00: these bots seldom run the flame dry) and Long field (×0.95-1.00) barely move them. Each is an easy step, so each level
  // takes 5% (NOTES "Round eighteen-A"). Flame life ×1.5 and ×2 last longer than Long wick 3 (×1.32), so they go on down the same way
  // (round seventeen measured both at ×1, which left a longer flame free).
  pace: { c1: 0.95, c2: 0.9, c3: 0.85 },
  // Round eighteen-B: Flame life ×3 lasts longer than ×2, and the bots, which seldom run the flame dry, measured it at ×1; it goes on down.
  flame: { w1: 0.95, w2: 0.9, w3: 0.85, 'x1.5': 0.8, x2: 0.75, x3: 0.7 },
  field: { b1: 0.95, b2: 0.9 },
};
const geo = xs => Math.exp(xs.reduce((a, v) => a + Math.log(v), 0) / xs.length);
const round = v => Math.min(4, Math.max(0.1, Math.round(v / 0.05) * 0.05));
// Every step to measure: [id, code], each away from its knob's default.
export const STEPS = MODS.flatMap(m => codes(m.id).filter(c => c !== m.def && HAND[m.id]?.[c] == null).map(c => [m.id, c]));
export const keyOf = (id, code, dark = false) => (code ? `${id}:${code}` : 'none') + (dark ? '@dark' : '');
// The light knobs darken the river. With hazard outlines on (the default) a stone still glints outside the light, so the bot prices them
// both ways, with rims and without (a player who turned outlines off, or Bare night), and a step's factor is the geometric mean of the two.
export const LIGHT = ['spark', 'moonless'];
// The fit, from measured cells { [key]: { [night]: { [loadout]: cell } } }.
export function fit(cells) {
  const out = {};
  let each;
  const one = (c, b) => [geo(each((n, l) => perMin(b[n][l]) / Math.max(0.5, perMin(c[n][l])))), geo(each((n, l) => reach(b[n][l]) / reach(c[n][l])))];
  for (const [id, code] of STEPS) {
    const c = cells[keyOf(id, code)]; if (!c) continue;
    each = fn => NIGHTS.flatMap(n => loadoutsOf(id, code).map(l => fn(n, l)));
    const [pay, risk] = one(c, cells.none), dark = LIGHT.includes(id) && cells[keyOf(id, code, true)] ? one(cells[keyOf(id, code, true)], cells['none@dark']) : null;
    (out[id] ??= {})[code] = { pay: +pay.toFixed(3), risk: +risk.toFixed(3), ...(dark ? { dark: +(dark[0] * dark[1]).toFixed(3) } : {}), factor: +round(dark ? Math.sqrt(pay * risk * dark[0] * dark[1]) : pay * risk).toFixed(2) };
  }
  return out;
}
// Round nineteen (owner: "Make each step of each knob matter"; "Keep the balancing numbers you calculated, but still make knobs and their
// levels make sense"): the fitted factors (fitted) then move only as far as needed for each side of a knob to run one way, each step at
// least 3% and 0.02 further from ×1 than the one before (mods/index.js monotone).
export const fitted = f => { const p = structuredClone(HAND); for (const [id, steps] of Object.entries(f)) for (const [code, v] of Object.entries(steps)) (p[id] ??= {})[code] = v.factor; return p; };
export const prices = f => {
  const p = fitted(f), out = {};
  for (const m of MODS) {
    if (!p[m.id]) continue;
    const list = codes(m.id), raw = Object.fromEntries(list.map(c => [c, c === m.def ? 1 : p[m.id][c] ?? 1])), mono = monotone(m.id, list, raw);
    out[m.id] = Object.fromEntries(Object.keys(p[m.id]).map(c => [c, mono[c]]));
  }
  return out;
};

async function measureAll(list, n, from, rim) {
  const { Worker } = await import('node:worker_threads');
  const jobs = list.flatMap(([id, code, dark]) => NIGHTS.flatMap(night => loadoutsOf(id, code).map(l => [id, code, night, l, dark])));
  const out = {}, threads = Math.max(1, Math.min(4, Number(process.env.FIT_THREADS ?? 3)));
  let next = 0;
  await Promise.all(Array.from({ length: threads }, () => new Promise((done, fail) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { n, from, rim } });
    const go = () => { if (next >= jobs.length) { w.terminate(); return done(); } w.postMessage(jobs[next++]); };
    w.on('message', ([id, code, night, l, dark, c]) => { ((out[keyOf(id, code, dark)] ??= {})[night] ??= {})[l] = c; go(); });
    w.on('error', fail); go();
  })));
  return out;
}
const { isMainThread, parentPort, workerData } = await import('node:worker_threads');
if (!isMainThread) parentPort.on('message', ([id, code, night, l, dark]) => parentPort.postMessage([id, code, night, l, dark, cell(night, id ? { [id]: code } : {}, l, workerData.n, workerData.from, workerData.rim && !dark)]));
else if (import.meta.url === `file://${process.argv[1]}`) {
  const flag = (k, d) => process.argv.find(a => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
  if (process.argv.includes('--reprice')) {
    // Round nineteen: write mods/prices.js from the cells in mods-fit.json without riding again, and list each factor the monotone pass moved.
    const { writeFile, readFile } = await import('node:fs/promises');
    const all = JSON.parse(await readFile(new URL('./mods-fit.json', import.meta.url), 'utf8')), f = fit(all.cells), was = fitted(f), now = prices(f);
    for (const id of Object.keys(now)) for (const c of Object.keys(now[id])) if (now[id][c] !== was[id][c]) console.log(`${id} ${c}: ${was[id][c]} -> ${now[id][c]}`);
    await writeFile(new URL('./mods/prices.js', import.meta.url), `// Each knob step's factor on a night's embers. Written by mods-fit.mjs from measured play (round seventeen); hand-set where the bots\n// cannot measure (HAND in mods-fit.mjs). Do not edit by hand: run node experiments/lantern/mods-fit.mjs --write.\nexport const PRICE = ${JSON.stringify(now)};\n`);
    process.exit(0);
  }
  const n = Number(flag('seeds', 80)), rim = flag('rim', '1') !== '0', only = flag('only', '')?.split(',').filter(Boolean);
  const pickd = STEPS.filter(([id]) => !only.length || only.includes(id)), list = [[null, null], ...pickd, ...(pickd.some(([id]) => LIGHT.includes(id)) ? [[null, null, true], ...pickd.filter(([id]) => LIGHT.includes(id)).map(([id, code]) => [id, code, true])] : [])];
  const t0 = Date.now(), cells = await measureAll(list, n, 1, rim), f = fit(cells);
  const { PRICE } = await import('./mods/prices.js?v=5');
  console.log(`${n} seeds a cell, rim ${rim ? 'on' : 'off'}, ${list.length} steps, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  console.log('| Knob | Step | clear (new/owner, nights 1, 10, 25, 50) | embers/min at ×1 (new, nights 1-50) | pay | risk | factor | was |');
  console.log('|---|---|---|---|---|---|---|---|');
  const row = c => NIGHTS.map(x => `${Math.round(100 * c[x].new.clear / c[x].new.n)}/${c[x].owner ? Math.round(100 * c[x].owner.clear / c[x].owner.n) : '-'}`).join(' ');
  console.log(`| none | | ${row(cells.none)} | ${NIGHTS.map(x => perMin(cells.none[x].new).toFixed(1)).join(' ')} | | | 1 | |`);
  for (const [id, code] of pickd) { const c = cells[keyOf(id, code)], v = f[id][code]; console.log(`| ${id} | ${code} | ${row(c)} | ${NIGHTS.map(x => perMin(c[x].new).toFixed(1)).join(' ')} | ${v.pay} | ${v.risk}${v.dark ? ` (no rims: ${v.dark})` : ''} | ${v.factor} | ${PRICE[id]?.[code] ?? ''} |`); }
  if (process.argv.includes('--write')) {
    const { writeFile, readFile } = await import('node:fs/promises');
    const file = new URL('./mods-fit.json', import.meta.url);
    let old = {}; try { old = JSON.parse(await readFile(file, 'utf8')); } catch { /* the first write */ }
    const all = { ...(old.cells ?? {}), ...cells }, fitAll = fit(all);
    await writeFile(file, JSON.stringify({ seeds: n, rim, nights: NIGHTS, loadouts: LOADOUTS, hand: HAND, fit: fitAll, cells: all }) + '\n');
    await writeFile(new URL('./mods/prices.js', import.meta.url), `// Each knob step's factor on a night's embers. Written by mods-fit.mjs from measured play (round seventeen); hand-set where the bots\n// cannot measure (HAND in mods-fit.mjs). Do not edit by hand: run node experiments/lantern/mods-fit.mjs --write.\nexport const PRICE = ${JSON.stringify(prices(fitAll))};\n`);
    console.log('wrote mods-fit.json and mods/prices.js');
  }
}

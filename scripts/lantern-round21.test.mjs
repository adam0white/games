// Lantern round twenty-one (2026-12-04): balance, and the knob-knobs visibly work (NOTES.md, "Round twenty-one"). Each test fails on
// origin/main 314aea27.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../experiments/lantern/mods/index.js?v=8';
import * as Sh from '../experiments/lantern/sheet.js?v=3';

// The Knob stretch steps the page offers (extras.js BEYOND stretch), and the top setMeta takes.
const REACH = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4];
const pushed = m => m.push && M.codes(m.id).some(c => c !== m.def && !M.grantOf(m.id, c));
// A step's listed label in English, as index.html stepName draws it.
function listed(id, code) {
  const m = M.byId[id], l = m.label?.(code);
  if (l) return typeof l === 'string' ? l : l.en;
  if (code === 'off') return 'Off';
  return /^x[0-9.]+$/.test(code) ? `×${code.slice(1)}` : code;
}
const shown = (id, code) => { const { base, ratio } = M.stretchOf(id, code); return ratio === 1 ? `${listed(id, base)} ${code}` : Sh.realLabel(listed(id, base), ratio); };

test('A1: no two steps of a knob run the same value, or show the same label, at any Knob stretch step, Finer steps on or off', () => {
  try {
    for (const reach of REACH) for (const fine of [false, true]) {
      M.setMeta({ reach, fine });
      for (const m of M.MODS.filter(pushed)) {
        const list = M.ladder(m.id).filter(c => !M.grantOf(m.id, c));
        const vals = list.map(c => JSON.stringify(M.runValue(m.id, c)));
        assert.equal(new Set(vals).size, vals.length, `${m.id} at stretch ${reach}${fine ? ', finer' : ''}: ${list.map((c, i) => `${c}=${vals[i]}`).join(' ')}`);
        if (reach !== 1) {
          const labels = list.filter(c => c !== m.def).map(c => shown(m.id, c));
          assert.equal(new Set(labels).size, labels.length, `${m.id} at stretch ${reach}: rows read ${labels.join(' | ')}`);
        }
      }
    }
  } finally { M.setMeta({}); }
});

test('A1: stretch ×1 runs every listed value; under the knee a step runs its listed value to the power of the stretch, as before', () => {
  try {
    for (const m of M.MODS) for (const c of M.allCodes(m.id)) assert.deepEqual(M.runValue(m.id, c), M.valueOf(m.id, c), `${m.id} ${c} at ×1`);
    for (const reach of REACH.filter(r => r !== 1)) {
      M.setMeta({ reach });
      for (const m of M.MODS.filter(pushed)) for (const c of M.codes(m.id)) {
        if (c === m.def || M.grantOf(m.id, c)) continue;
        const s = M.satOf(m.id, c);
        if (reach < 1 || (s > 1 && reach <= 1 + M.KNEE * (s - 1))) assert.deepEqual(M.runValue(m.id, c), m.push(M.valueOf(m.id, c), reach), `${m.id} ${c} at ${reach}`);
      }
    }
  } finally { M.setMeta({}); }
});

test('A1: each stretch step moves every step that is not already at its bound, and none reaches the bound', () => {
  const still = [];
  try {
    for (const m of M.MODS.filter(pushed)) for (const c of M.allCodes(m.id)) {
      if (c === m.def || M.grantOf(m.id, c)) continue;
      let prev = null;
      for (const reach of REACH.filter(r => r >= 1)) {
        M.setMeta({ reach, fine: true });
        const v = JSON.stringify(M.runValue(m.id, c));
        if (prev === v) { still.push(`${m.id} ${c}`); break; }
        prev = v;
      }
      M.setMeta({ reach: 4 });
      if (M.satOf(m.id, c) > 1) assert.ok(M.reachOf(m.id, c) < M.satOf(m.id, c), `${m.id} ${c} stops short of its bound`);
    }
  } finally { M.setMeta({}); }
  // Gale Calm, Restless Still and Restless 100% are the module's bound at ×1 already (no wind, no drift, every rock drifting).
  assert.deepEqual([...new Set(still)].sort(), ['gale calm', 'restless 100', 'restless still']);
});

// B. The farm, as round nineteen measures it (banked embers a minute by the competent bot of mods-fit.mjs, pooled over seeds as sums,
// against the plain river on the same seeds), banked as the page banks (Mods.banked, the least of 3 included), on the run's night.
const F = await import('../experiments/lantern/mods-fit.mjs');
const SEEDS = 6;
function rate(night, x, meta = {}) {
  try {
    M.setMeta(meta);
    const X0 = M.reward(x, null, night), picked = Object.keys(M.pick(x)).length > 0;
    let t = 0, b = 0, dawns = 0, quick = 0;
    for (let i = 0; i < SEEDS; i++) { const o = F.ride(1 + i * 7919 + night, night, x, {}); t += o.t; b += M.banked(o.taken, X0, o.dawn, o.progress, 3, picked).banked; dawns += o.dawn; quick += o.t < 3; }
    return { x: X0, perMin: b / (t / 60), dawns, quick };
  } finally { M.setMeta({}); }
}
const plain = {};
const base = night => (plain[night] ??= rate(night, {}).perMin);
const FARM = {
  'ice s1.6': { ice: 's1.6' }, 'hull h3': { hull: 'h3' }, 'pace x0.5': { pace: 'x0.5' }, 'pace x3': { pace: 'x3' }, 'flame x0.33': { flame: 'x0.33' },
  'flame x0.25': { flame: 'x0.25' }, 'drought x0.25': { drought: 'x0.25' }, 'gale g100': { gale: 'g100' }, 'skittish d1.2': { skittish: 'd1.2' },
  'boulders x2': { boulders: 'x2' }, 'moonless x0.1': { moonless: 'x0.1' }, 'hearts 1': { oneheart: '1' }, 'ice+hull': { ice: 's1.6', hull: 'h3' },
  // The sweep's pairs: a fast river with a short flame, and Wind with sure grip; and a token hard step beside six easy ones.
  'flame+pace x1.25': { flame: 'x0.33', pace: 'x1.25' }, 'flame+pace x2': { flame: 'x0.33', pace: 'x2' }, 'flame x0.25+pace x3': { flame: 'x0.25', pace: 'x3' },
  'gale g100+sure': { gale: 'g100', ice: 'sure' }, 'six easy+g15': { drought: 'x4', pace: 'x3', tide: 'x3', oneheart: '9', moonless: 'x3', boulders: 'x0.4', gale: 'g15' },
};
test('B: no stack banks 4× the plain river a minute on nights 1 and 3, at every Knob stretch step', t => {
  const over = [];
  for (const reach of REACH) for (const night of [1, 3]) for (const [name, x] of Object.entries(FARM)) {
    const r = rate(night, x, { reach }), k = r.perMin / base(night);
    if (k >= 2) t.diagnostic(`stretch ${reach} night ${night} ${name}: ×${r.x}, ${k.toFixed(2)}×, ${r.dawns}/${SEEDS} dawns`);
    if (k >= 4) over.push(`${reach} ${night} ${name}`);
  }
  assert.deepEqual(over, []);
});
test('B: both reward knobs at every step: no stack banks 4× the plain river a minute', t => {
  const over = [];
  for (const cap of [5, 10, 25, 100, 1000]) for (const floor of [0.2, 0.1, 0.05, 0.01, -0.1, -0.25, -0.5, -1]) for (const reach of [1, 4]) for (const night of [1, 3]) for (const name of ['ice s1.6', 'flame x0.33', 'pace x0.5', 'ice+hull', 'gale g100', 'six easy+g15']) {
    const r = rate(night, FARM[name], { reach, cap, floor }), k = r.perMin / base(night);
    if (k >= 4) over.push(`cap ${cap} floor ${floor} stretch ${reach} night ${night} ${name}: ${k.toFixed(2)}×`);
  }
  assert.deepEqual(over, []);
});
// Instant deaths: the hardest stacks sink in seconds. Under a tenth of the river a run with a pick banks no least, so dying on purpose
// banks no more a minute than the plain river.
test('B: quick deaths on the hardest stacks bank no more a minute than the plain river', t => {
  for (const night of [1, 3, 10]) for (const [name, x] of Object.entries({ 'drought x0.1': { drought: 'x0.1' }, 'flame+drought': { flame: 'x0.25', drought: 'x0.1' }, 'pace x0.35': { pace: 'x0.35' }, 'gale g100': { gale: 'g100' } })) {
    const r = rate(night, x, { reach: 4, cap: 1000 }), k = r.perMin / base(night);
    t.diagnostic(`night ${night} ${name}: ×${r.x}, ${k.toFixed(2)}× plain, ${r.quick}/${SEEDS} under 3 s`);
    assert.ok(k <= 1, `${name} on night ${night}: ${k.toFixed(2)}×`);
  }
  assert.equal(M.banked(5, 25, false, 0.09, 3).banked, 5, 'under a tenth of the river: what was caught, no least');
  assert.equal(M.banked(0, 25, false, 0.09, 3).banked, 0);
  assert.equal(M.banked(0, 25, false, 0.31, 3).banked, 2, 'about half the least at 31%'); assert.equal(M.banked(0, 25, false, 0.5, 3).banked, 3, 'all of it from half the river');
  assert.equal(M.banked(0, 1, false, 0, 3, false).banked, 3, 'a plain run keeps its least from the first stroke');
});
test('B: losing never pays more than winning; a dawn under ×0 burns half of what a sinking run burns', () => {
  for (const x of [-1, -0.5, -0.1, 0.05, 0.5, 1, 2, 5, 25, 1000]) for (const p of [0, 0.05, 0.2, 0.6, 0.99]) {
    const lost = M.banked(40, x, false, p, 3), won = M.banked(40, x, true, 1, 3);
    assert.ok(won.banked >= lost.banked, `×${x} at ${p}: dawn ${won.banked}, lost ${lost.banked}`);
  }
  assert.equal(M.banked(40, -0.5, true, 1, 3).banked, -10); assert.equal(M.banked(40, -0.5, false, 0.5, 3).banked, -20);
});
// B. Pairs and moot steps (NOTES.md, "Round twenty-one", measured with the bot).
test('B: Wind beside sure grip and a shorter flame on night 1 are ×1; a short flame beside a fast river is priced as flame times speed', () => {
  assert.equal(M.mootBy({ gale: 'g100', ice: 'sure' }, 'gale', 'g100'), 'ice');
  assert.equal(M.mootBy({ gale: 'calm', ice: 'sure' }, 'gale', 'calm'), null, 'an easier Wind step still counts');
  assert.equal(M.mootBy({ flame: 'x0.33' }, 'flame', 'x0.33', 1), 'night');
  assert.equal(M.mootBy({ flame: 'x0.33' }, 'flame', 'x0.33', 2), null);
  assert.equal(M.mootBy({ flame: 'x0.33' }, 'flame', 'x0.33'), null, 'no night known: priced in full');
  assert.equal(M.mootBy({ drought: 'x0.1', spark: 'on' }, 'drought', 'x0.1'), 'spark', 'round nineteen unchanged');
  assert.equal(M.reward({ gale: 'g100', ice: 'sure' }), M.price('ice', 'sure'));
  assert.equal(M.reward({ flame: 'x0.33' }, null, 1), 1);
  // ×0.33 at ×1.5 is a flame of ×0.5: Flame life ×0.5's price. At ×3 the flame is ×1: no cost.
  const f = M.priceIn({ flame: 'x0.33', pace: 'x1.5' }, 'flame', 'x0.33');
  assert.ok(Math.abs(f - M.price('flame', 'x0.5')) <= 0.01 + 1e-12, `flame ×0.33 at speed ×1.5: ×${f}`);
  assert.equal(M.priceIn({ flame: 'x0.33', pace: 'x3' }, 'flame', 'x0.33'), 1);
  assert.equal(M.priceIn({ flame: 'x0.33', pace: 'x0.5' }, 'flame', 'x0.33'), M.price('flame', 'x0.33'), 'a slower river leaves the flame as priced');
});
test('B: a hard step beside easy ones counts; picks of one side total as before; the total rises with each factor', () => {
  for (const fs of [[0.35, 0.63], [0.5, 0.8, 0.9], [4, 3], [2.95]]) {
    const hard = fs.filter(f => f > 1), easy = fs.filter(f => f < 1).sort((a, b) => a - b);
    const old = easy.reduce((a, f, i) => a * f ** (M.STACK ** -i), 1) * Math.exp(hard.reduce((a, f) => a + Math.log(f) ** M.HARD, 0) ** (1 / M.HARD));
    const debt = old < M.EASE ? old + (old - M.EASE) * -M.FLOOR / M.EASE : old;
    assert.ok(Math.abs(M.totalOf(fs) - Math.round(100 * Math.min(25, debt)) / 100) <= 1e-12, `${fs}`);
  }
  // On main, Wind ×100% with Hearts 1 and Embers ×2 totalled ×1.06; the sweep's random rolls had a median of ×0.08 to ×0.14.
  assert.ok(M.reward({ gale: 'g100', oneheart: '1', drought: 'x2' }) > 1.5);
  let prev = -Infinity;
  for (let f = 1.01; f < 6; f += 0.01) { const v = M.totalOf([0.35, 0.63, 0.71, f]); assert.ok(v >= prev, `rises at ${f}`); prev = v; }
  prev = Infinity;
  for (let e = 0.99; e > 0.05; e -= 0.01) { const v = M.totalOf([3, 2, 0.7, e]); assert.ok(v <= prev, `falls at ${e}`); prev = v; }
});

// G. Random never rolls a knob for knobs, a look or theme (page settings, never in a pick), Hull, Duet, or Bare night below Unhinged.
test('G: 2,000 rolls at each wildness never touch an excused knob or stored setting; each knob draws its default, an easier or a harder step', () => {
  let a = 7; const rand = () => { a = (a * 16807) % 2147483647; return a / 2147483647; };
  const all = id => M.ladder(id, M.codes(id));
  // A roll never writes a stored setting: any write to storage during the 6,000 rolls throws.
  const had = Object.getOwnPropertyDescriptor(globalThis, 'localStorage'), no = () => { throw new Error('a roll wrote storage'); };
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => null, setItem: no, removeItem: no, clear: no } });
  try {
  for (const wild of ['mild', 'wild', 'unhinged']) {
    const seen = new Set(), sides = { easy: 0, hard: 0 };
    for (let i = 0; i < 2000; i++) {
      const p = M.rollPick(all, rand, wild);
      for (const [id, c] of Object.entries(p)) { seen.add(id); sides[M.price(id, c) < 1 ? 'easy' : 'hard']++; }
      assert.ok(!('hull' in p) && !('duet' in p), `${wild}: ${JSON.stringify(p)}`);
      if (wild !== 'unhinged') assert.ok(!('bare' in p), `${wild}: Bare night`);
      for (const id of Object.keys(p)) assert.ok(M.byId[id], `${id} is a knob`);
    }
    assert.ok(wild !== 'unhinged' || seen.has('bare'), 'Bare night rolls at Unhinged');
    // Both sides drawn about as often (the owner's session on main: 58% of rolls under ×0).
    assert.ok(sides.easy > 0.6 * sides.hard && sides.hard > 0.6 * sides.easy, `${wild}: ${JSON.stringify(sides)}`);
  }
  } finally { if (had) Object.defineProperty(globalThis, 'localStorage', had); else delete globalThis.localStorage; }
});

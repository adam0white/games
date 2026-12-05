// Lantern round nineteen (2026-12-04): fixes from a code review of rounds eighteen-A and eighteen-B (NOTES.md, "Round nineteen"). Each
// test names its finding by number and fails on origin/main e67b664e.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import * as S from '../experiments/lantern/sim.js?v=27';
import * as M from '../experiments/lantern/mods/index.js?v=8';
import * as X from '../experiments/lantern/extras.js?v=4';
import * as F from '../experiments/lantern/mods-fit.mjs';
import { tables } from '../experiments/lantern/words.js?v=35';
import { PRICE } from '../experiments/lantern/mods/prices.js?v=6';

const near = (a, b, what, tol = 1e-12) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b)), `${what}: ${a} against ${b}`);
const page = await readFile(new URL('../experiments/lantern/index.html', import.meta.url), 'utf8');
// On origin/main there is no Mods.paid: every run paid the stack's whole factor. The farm test then measures that.
const paid = M.paid ?? (x => x);

// 1. Knob stretch priced a step by its listed price to the power of the stretch, while each module's push held the value at a bound: ice
// s1.6 at stretch 4 priced ×39.06 with its slide stopped at 2 s. The price now follows the value after the bound.
// Round nineteen's pricing work then made steps that a bound brings to one value the same night: they take the lowest of their factors,
// held a hundredth apart (mods/index.js ladderPrices).
test('1: a stretched step is priced by the value it really gets; steps a bound brings together cost about the same', () => {
  try {
    M.setMeta({ reach: 4 });
    assert.ok(M.price('ice', 's1.6') < 4, `ice s1.6 at stretch 4: ×${M.price('ice', 's1.6')}`);
    // Hull ×1.5 to ×3 all stop at ×4 size at stretch 4: they cost what h3 costs to get there, a hundredth apart.
    assert.ok(Math.abs(M.price('hull', 'h3') - Math.round(100 * PRICE.hull.h3 ** (Math.log(4) / Math.log(3))) / 100) <= 0.05 + 1e-9, `hull h3 stops at ×4 size: ×${M.price('hull', 'h3')}`);
    for (const R of [0.25, 0.5, 0.75, 1.5, 2, 3, 4]) {
      M.setMeta({ reach: R });
      for (const m of M.MODS) {
        const list = M.codes(m.id).filter(c => c !== m.def && !M.grantOf(m.id, c));
        for (const a of list) for (const b of list) if (a < b && JSON.stringify(M.runValue(m.id, a)) === JSON.stringify(M.runValue(m.id, b))) {
          // A hundredth a step apart, half steps (Finer steps) counted.
          const gap = Math.abs(list.indexOf(a) - list.indexOf(b)) * 0.02 + 1e-9;
          assert.ok(Math.abs(M.price(m.id, a) - M.price(m.id, b)) <= gap, `${m.id} ${a} and ${b} play the same at stretch ${R}: ×${M.price(m.id, a)} and ×${M.price(m.id, b)}`);
        }
        // Each takes the factor of the step that plays the same with the least stretch (want), moved only as far as the steps nearer the
        // default push it, give or take the hundredths that hold them apart: never further from ×1 than the furthest want so far.
        const want = {};
        for (const c of list) {
          const same = list.filter(q => JSON.stringify(M.runValue(m.id, q)) === JSON.stringify(M.runValue(m.id, c)));
          const q = same.reduce((a, b) => (Math.abs(Math.log(M.reachOf(m.id, b))) < Math.abs(Math.log(M.reachOf(m.id, a))) - 1e-12 ? b : a));
          want[c] = Math.round(100 * PRICE[m.id][q] ** M.reachOf(m.id, q)) / 100;
        }
        const all = M.codes(m.id);
        for (const [chain, up] of M.chains(m.id, all, Object.fromEntries(all.map(c => [c, c === m.def ? 1 : M.price(m.id, c)])), true)) {
          let edge = 1;
          for (const c of chain) {
            if (!(c in want)) continue;
            edge = up ? Math.max(edge, want[c]) : Math.min(edge, want[c]);
            const p = M.price(m.id, c), tol = 0.02 * list.length + 1e-9;
            assert.ok(up ? p <= edge + tol && p >= want[c] - tol : p >= edge - tol && p <= want[c] + tol, `${m.id}:${c} at stretch ${R}: ×${p} against ×${want[c]} (edge ×${edge})`);
          }
        }
      }
    }
  } finally { M.setMeta({}); }
});

test('1: Reward ceiling reaches only a run that got to dawn; any other run banks at most ×5, and never more than its total', () => {
  assert.equal(typeof M.paid, 'function', 'mods/index.js paid');
  // Round twenty-one: LOST_CAP is ×1 (a run that ends before dawn banks what it caught), and a dawn under ×0 burns half (NOTES.md).
  assert.equal(M.paid(75, false), 1); assert.equal(M.paid(75, true), 75); assert.equal(M.LOST_CAP, 1);
  assert.equal(M.paid(0.01, false), 0.01); assert.equal(M.paid(0.01, true), 0.01);
  assert.equal(M.paid(-0.1, false), -0.1); assert.equal(M.paid(-0.1, true), -0.05);
  assert.equal(M.paid(1.7, false), 1);
  assert.match(page, /const runX = \(\) => Mods\.paid\(s\.reward \?\? 1, s\.over === 'dawn'\);/, 'the page banks at runX');
  assert.match(page, /function bankRun\(least = 0\) \{ const b = Mods\.banked\(s\.taken \* boon\(\) \* \(mod\?\.share \?\? 1\), s\.reward \?\? 1, s\.over === 'dawn', progress\(s\), least, Object\.keys\(s\.pick \?\? \{\}\)\.length > 0\);/);
  for (const lang of ['en', 'tr']) for (const k of ['modsLostRule', 'modsDawnRule']) assert.ok(tables[lang][k], `${k} in ${lang}`);
});

// The farm: banked embers a minute (embers caught times the factor paid; the page's LEAST floor of 3 a run is left out) by the competent
// bot of mods-fit.mjs, pooled over seeds as sums, against the plain river on the same seeds.
// Round twenty-one: banked as the page banks (Mods.banked, the least of 3 included), at the pick's total on that night (Mods.reward's
// night: a shorter Flame life is moot on night 1).
const SEEDS = 6;
function rate(night, x, meta) {
  try {
    M.setMeta(meta); const X0 = M.reward(x, null, night), picked = Object.keys(M.pick(x)).length > 0; let t = 0, b = 0, dawns = 0;
    for (let i = 0; i < SEEDS; i++) { const o = F.ride(1 + i * 7919 + night, night, x, {}); t += o.t; b += M.banked(o.taken, X0, o.dawn, o.progress, 3, picked).banked; dawns += o.dawn; }
    return { x: X0, perMin: b / (t / 60), dawns };
  } finally { M.setMeta({}); }
}
// Stacks at their listed steps, stretched ×4 (Knob stretch's top in mods/index.js setMeta).
const STRETCHED = {
  'ice s1.6': { ice: 's1.6' }, 'hull h3': { hull: 'h3' }, 'pace x0.5': { pace: 'x0.5' }, 'pace x3': { pace: 'x3' }, 'flame x0.33': { flame: 'x0.33' },
  'drought x0.25': { drought: 'x0.25' }, 'gale g100': { gale: 'g100' }, 'skittish d1.2': { skittish: 'd1.2' }, 'boulders x2': { boulders: 'x2' },
  'moonless x0.1': { moonless: 'x0.1' }, 'tide x3': { tide: 'x3' }, 'ice+hull': { ice: 's1.6', hull: 'h3' }, 'pace+ice+hull': { pace: 'x0.5', ice: 's1.6', hull: 'h3' },
};
// Stacks over 4× that this round leaves as they are, each reported in NOTES "Round nineteen": ice+hull on night 1, which the bot never
// takes to dawn but which catches embers fast before it sinks, so the lost-run ceiling of ×5 pays it about 4.1×. At ×1 stretch Flame life
// ×0.33 banks 4.0× on night 1 (round seventeen's fit: the competent bot seldom runs the flame dry).
// Round twenty-one: with LOST_CAP at ×1 ice+hull banks 0.81× on night 1, so the list is empty.
const KNOWN = new Set();
test('1: no stretched stack banks 4× the plain river a minute on nights 1 and 3, but those reported', t => {
  const over = [];
  for (const night of [1, 3]) {
    const base = rate(night, {}, {}).perMin;
    for (const [name, x] of Object.entries(STRETCHED)) {
      const r = rate(night, x, { reach: 4 }), k = r.perMin / base;
      t.diagnostic(`night ${night} ${name}: ×${r.x}, ${r.perMin.toFixed(1)} a minute against ${base.toFixed(1)} (${k.toFixed(2)}×), ${r.dawns}/${SEEDS} dawns`);
      if (k >= 4) over.push(`${night} ${name}`);
    }
  }
  assert.deepEqual(over.filter(o => !KNOWN.has(o)), [], 'stacks over 4× the plain rate');
});

// The reviewer's fast-death farm: a stack the bot never takes to dawn, at Reward ceiling ×75. Such a run now pays at most ×5 (round
// twenty-one: ×1).
test('1: a stack that dies before dawn at Reward ceiling ×75 banks under 4× the plain river a minute', t => {
  for (const night of [1, 3]) {
    const base = rate(night, {}, {}).perMin;
    for (const [name, x] of Object.entries({ 'flame+drought': { flame: 'x0.25', drought: 'x0.1' }, 'pace x0.5': { pace: 'x0.5' }, 'ice+hull+drought': { ice: 's1.6', hull: 'h3', drought: 'x0.25' } })) {
      const r = rate(night, x, { reach: 4, cap: 75 }), k = r.perMin / base;
      t.diagnostic(`night ${night} ${name}: ×${r.x}, ${r.perMin.toFixed(1)} a minute (${k.toFixed(2)}×), ${r.dawns}/${SEEDS} dawns`);
      assert.equal(r.dawns, 0, `${name} on night ${night} never reaches dawn`);
      assert.ok(r.x > 5, `${name} is priced over ×5 (×${r.x})`);
      assert.ok(k < 4, `${name} on night ${night}: ${k.toFixed(2)}×`);
    }
  }
});

// 2. With More nights on, a reborn save reached night 51 and past from night 1.
test('2: nights past 50 only while this life has opened night 50; the arrows never pass lantern-night below it', () => {
  assert.equal(typeof X.topNight, 'function', 'extras.js topNight');
  assert.equal(X.topNight(1, 53, true), 1, 'a rebirth: night 1 is the top');
  assert.equal(X.topNight(30, 53, true), 30);
  assert.equal(X.topNight(49, 53, true), 49);
  assert.equal(X.topNight(50, 53, true), 53, 'night 50 opened: lantern-beyond is the top again');
  assert.equal(X.topNight(50, 0, true), 51);
  assert.equal(X.topNight(50, 53, false), 50, 'More nights off');
  assert.equal(X.bootNight(1, 1, 53, true), 1, 'a reborn menu starts where it was');
  assert.equal(X.bootNight(50, 50, 53, true), 53);
  assert.match(page, /const topNight = \(\) => Extras\.topNight\(opened, beyondTop, moreOn\(\)\);/);
  assert.match(page, /if \(!query\.get\('night'\)\) stage = Extras\.bootNight\(stage, opened, beyondTop, moreOn\(\)\);/);
  // lantern-beyond is kept across a rebirth: the rebirth handler never writes it.
  const rebirth = page.slice(page.indexOf("opened = stage = 1"), page.indexOf("opened = stage = 1") + 600);
  assert.ok(rebirth.length > 0 && !rebirth.includes('lantern-beyond'), 'the rebirth leaves lantern-beyond');
});

// 3a. Spark clashes with Flame life, so Spark on dropped a bought Long wick (a stat step of that knob).
test('3: a stat step clashes with nothing; beside Spark it is kept and costs ×1', () => {
  assert.deepEqual(M.pick({ spark: 'on', flame: 'w2' }), { spark: 'on', flame: 'w2' }, 'Long wick 2 stays with Spark');
  assert.deepEqual(M.pick({ spark: 'on', flame: 'x0.5' }), { spark: 'on' }, 'a flame step that is not a stat still clashes');
  assert.equal(M.clash('spark', 'flame', 'on', 'w2'), false); assert.equal(M.clash('spark', 'flame', 'on', 'x0.5'), true); assert.equal(M.clash('spark', 'flame'), true);
  near(M.reward({ spark: 'on', flame: 'w2' }), M.reward({ spark: 'on' }), 'Long wick under Spark changes nothing, so it is ×1');
  const s = S.create(3, 4, false, [], {}); M.startRun(s, { spark: 'on', flame: 'w2' });
  assert.equal(s.st.wick, 2, 'the run has its wick');
  assert.match(page, /Mods\.clash\(id, m\.id, code, modCode\(m\.id\)\)/, 'Spark on keeps a stat step on Flame life');
});

// 3b. A lantern-stats-free that is valid JSON but not an object lost the grant for good.
test('3: a lantern-stats-free that is not an object is rebuilt from lantern-stats', () => {
  assert.equal(typeof M.freeOf, 'function', 'mods/index.js freeOf');
  const stats = { wick: 2, hearts: 1 };
  for (const kept of [[], 0, 'x', true, null]) {
    const r = M.freeOf(kept, stats, S.cleanStats);
    assert.deepEqual(r.grant, S.cleanStats(stats), `kept ${JSON.stringify(kept)}`);
    assert.deepEqual(JSON.parse(r.write), S.cleanStats(stats), `kept ${JSON.stringify(kept)} is written again`);
  }
  assert.deepEqual(M.freeOf({ calm: 3 }, stats, S.cleanStats), { grant: S.cleanStats({ calm: 3 }), write: null }, 'a kept object stands');
  assert.deepEqual(M.freeOf([], {}, S.cleanStats).write, null, 'nothing bought, nothing written');
  assert.deepEqual(M.freeOf([], [1, 2], S.cleanStats).write, null, 'a damaged lantern-stats gives nothing');
  assert.match(page, /Mods\.freeOf\(store\.json\('lantern-stats-free', null\), store\.json\('lantern-stats', \{\}\), cleanStats\)/);
});

// Not to change, but checked: a bought Hearts +1 on the classic river was two hearts; round eighteen-A's step 3 gave three.
test('3: a granted Hearts step gives the hearts the bought stat gave, on either river', () => {
  const hearts = (code, gentle) => { const s = S.create(5, 3, false, [], {}); if (gentle) { s.gentle = true; s.hearts = Math.max(s.hearts, 2 + s.st.hearts); } M.startRun(s, { oneheart: code }); return s.hearts; };
  const bought = (lv, gentle) => { const s = S.create(5, 3, false, [], { hearts: lv }); if (gentle) s.hearts = Math.max(s.hearts, 2 + s.st.hearts); return s.hearts; };
  for (const gentle of [false, true]) {
    assert.equal(hearts('3', gentle), bought(1, gentle), `step 3 on the ${gentle ? 'gentle' : 'classic'} river`);
    assert.equal(hearts('4', gentle), bought(2, gentle), `step 4 on the ${gentle ? 'gentle' : 'classic'} river`);
    assert.equal(hearts('5', gentle), 5, 'a step that is not a stat sets its number');
    assert.equal(M.nightCard(3, { oneheart: '3' }, {}, { gentle }).hearts, bought(1, gentle), 'the night card agrees');
  }
  assert.deepEqual([hearts('3', false), hearts('3', true)], [2, 3]);
});

// 4. A dare link carried knobs of the beyond group, and the page offered a dare after a rolled stack.
test('4: dares carry no beyond knob and no half step; the page hides the dare after Hull, a half step or a rolled stack', () => {
  const href = M.linkMods('https://example.test/lantern/?dare=abc', { hull: 'h3', tide: 'x2' });
  assert.deepEqual(M.modsOf(new URL(href).search), { tide: 'x2' }, 'Hull stays at home');
  const raw = `?knobs=${M.byId.hull.bit.toString(36)}${M.wireOf('hull').indexOf('h3').toString(36)}`;
  assert.deepEqual(M.modsOf(raw), {}, 'a link that names Hull opens without it');
  assert.equal(M.dareable({ hull: 'h3' }), false); assert.equal(M.dareable({ tide: 'x2' }), true);
  const half = M.fineOf('tide')[0]; assert.ok(half, 'tide has a half step');
  assert.equal(M.dareable({ tide: half }), false, 'a half step is not dareable');
  assert.match(page, /s\.rolled = Boolean\(rolled\)/);
  assert.match(page, /\(story && \(s\.stage > NIGHTS \|\| s\.pushed \|\| s\.rolled \|\| !Mods\.dareable\(s\.pick\)\)\)/);
});

// 5. Tunnelling: at River speed ×3 stretched ×4 (pace ×6) on night 50 the boat moved past a rock it never touched.
function tunnel(stack, rad) {
  const go = rockAt => {
    const s = S.create(11, 50, false, [], {}); s.gentle = true;
    const r = M.startRun(s, stack); s.rocks = []; s.embers = []; s.powers = []; s.next = Infinity;
    let at = null;
    for (let i = 0; i < 20000 && !s.over; i++) {
      const y0 = s.y, x0 = s.x; M.stepRun(r, S.centre(s, s.y)); s.embers = []; s.powers = [];
      if (rockAt == null && s.y >= 0.8 * S.GOAL) return { at: { x0, y0, x1: s.x, y1: s.y } };
      if (s.impact) return { hit: s.impact.cause === 'rock' };
      if (rockAt && s.y > rockAt.y + 0.3) return { hit: false };
      if (rockAt && !s.rocks.length && s.y > rockAt.y - 1) s.rocks.push({ x: rockAt.x, x0: rockAt.x, y: rockAt.y, y0: rockAt.y, rad, kind: '', len: 0, on: true, a: 0, w: 0, b: 0, wy: 0, ph: 0, phy: 0, vy: 0, ice: false, grazed: false });
    }
    return { hit: false, at };
  };
  const path = go(null).at; assert.ok(path && Math.hypot(path.x1 - path.x0, path.y1 - path.y0) > 0.12, `the boat moves further a tick than a plain rock's window (0.1) (${path && Math.hypot(path.x1 - path.x0, path.y1 - path.y0)})`);
  const missed = [];
  for (let f = 0.05; f < 1; f += 0.1) {
    const at = { x: path.x0 + (path.x1 - path.x0) * f, y: path.y0 + (path.y1 - path.y0) * f };
    if (!go(at).hit) missed.push(f.toFixed(2));
  }
  return missed;
}
test('5: a rock straight ahead cannot be passed at pace 6, nor with Hull and Boulders at their smallest', () => {
  try {
    M.setMeta({ reach: 4 });
    // Round twenty-one: a stretched step bends towards the bound and never meets it (mods/index.js reachOf), so the top pace is under 6.
    const top = M.startRun(S.create(1, 50, false, [], {}), { pace: 'x3' }).v.pace;
    assert.ok(top > 5.5 && top <= 6, `River speed ×3 stretched ×4 is pace ${top}, at most the bound 6`);
    assert.deepEqual(tunnel({ pace: 'x3' }, 0.028), [], 'the smallest plain rock, met at every point of a tick');
    assert.deepEqual(tunnel({ pace: 'x3', hull: 'h0.5', boulders: 'x0.4' }, 0.028 * 0.2), [], 'Hull ×0.2 and a rock a fifth the size');
  } finally { M.setMeta({}); }
});

// 7. The moon was measured against the Lamp knob's last step (×0.1 since round eighteen-B), so Moonless ×0.25 still showed one.
test('7: Lamp ×0.25 shows no moon, ×1 a whole one, against a fixed reference', async () => {
  const L = await import('../experiments/lantern/mods/moonless.js?v=6');
  assert.equal(typeof M.moonShow, 'function', 'mods/index.js moonShow');
  assert.equal(M.moonShow(M.valueOf('moonless', 'x0.25')), 0, '×0.25: no moon');
  assert.equal(M.moonShow(M.valueOf('moonless', 'x0.1')), 0);
  assert.equal(M.moonShow(1), 1); assert.equal(M.moonShow(3), 1);
  near(M.moonShow(0.5), (0.5 - L.CAP) / (1 - L.CAP), '×0.5');
  assert.match(page, /runHas\('moonless'\) \? Mods\.moonShow\(run\.v\.moonless\) : 1/);
  assert.doesNotMatch(page, /moonless\.steps\.at\(-1\)/);
});

// 8. Each night past 50 wrote its own lantern-best-<n>, without end.
test('8: nights past 50 keep their bests in one key, the 20 highest nights; nights 1 to 50 as before', () => {
  assert.equal(typeof X.bestPut, 'function', 'extras.js bestPut');
  let list = null;
  for (let n = 51; n <= 200; n += 3) list = X.bestPut(list, n, n % 100);
  assert.equal(list.length, X.BEST_KEEP); assert.equal(X.BEST_KEEP, 20);
  assert.deepEqual(list.map(e => e[0]), Array.from({ length: 20 }, (_, i) => 198 - 3 * i), 'the 20 highest nights');
  assert.equal(X.bestGet(list, 198), 98);
  assert.equal(X.bestGet(X.bestPut(X.bestPut(null, 60, 70), 60, 40), 60), 70, 'a best never goes down');
  assert.equal(X.bestGet(null, 60, '85'), 85, 'a best kept before this round under lantern-best-60 is still read');
  assert.deepEqual(X.bestList('junk'), []); assert.deepEqual(X.bestList([[50, 100], [52.5, 1], ['a', 3], [70, 400]]), [[70, 100]], 'a damaged entry is dropped, a percent held to 100');
  assert.ok(JSON.stringify(list).length < 400, 'the key stays small');
  assert.match(page, /function bestSet\(n, v\) \{ if \(n > NIGHTS\) store\.set\('lantern-best-beyond'/);
  assert.match(page, /: whole\(store\.get\(`lantern-best-\$\{n\}`\), 0, 100\); \}/, 'nights 1 to 50 read their own key');
});

// 9. Menu tiles ×0.7 zoomed the steppers' 44 px buttons to 31 px.
test('9: below ×1 the tiles and steppers grow their buttons by the inverse of the zoom', () => {
  // Round twenty: the slider's − and + are 44 px both ways at every tile size (the zoom moved from the stepper to its buttons).
  assert.match(page, /#modList \.stepper button \{ flex: none; width: calc\(44px \/ min\(1, var\(--tiles, 1\)\)\); min-width: 0; height: calc\(44px \/ min\(1, var\(--tiles, 1\)\)\);/);
  assert.match(page, /#modList \.stepper button, #modList \.tog, #modList \.chip \{ zoom: var\(--tiles, 1\); \}/);
  // Round twenty-two: the floor is 44 px (a 40 px floor let a tap land on the neighbour at ×0.7), and the gap grows with it.
  assert.match(page, /#menu \.groups \{ --tileFloor: calc\(44px \/ min\(1, var\(--tiles, 1\)\)\); \}/);
  assert.match(page, /#menu\.expanded \.groups \{ gap: calc\(6px \/ min\(1, var\(--tiles, 1\)\)\); \}/);
  // Each tile rule keeps its own height at ×1 and takes the floor below it (WebKit, 390x664: a 52 px tile at ×0.7 was 36 px).
  assert.match(page, /#menu \.groups button \{ min-height: max\(54px, var\(--tileFloor\)\); \}/);
  for (const h of [52, 58, 46]) assert.match(page, new RegExp(`button\\.tile \\{[^}]*min-height: max\\(${h}px, var\\(--tileFloor, 0px\\)\\)`), `the ${h} px tile`);
  assert.equal((page.match(/button\.tile \{[^}]*min-height: \d+px/g) ?? []).length, 0, 'no tile rule with a bare height');
  for (const z of X.BEYOND.tiles.steps.map(X.num)) assert.ok(44 / Math.min(1, z) * z >= 44 - 1e-9, `tiles ×${z}`);
});

// Round nineteen, the owner's pricing notes (coordinator items A to D; NOTES "Round nineteen", "Pricing").
// A. "Make each step of each knob matter; I see 4 and 9 hearts have the same multiplier": along each side of a knob's default the factors
// move one way, each step at least 3% and 0.02 further from ×1, no two steps of a knob alike; the fit's factors move only as far as that needs.
test('A: every knob is strictly monotone, at every Knob stretch and with half steps; the fit moved a factor only where it had to', () => {
  const fitted = F.fitted(F.fit(JSON.parse(readFileSync(new URL('../experiments/lantern/mods-fit.json', import.meta.url), 'utf8')).cells));
  assert.deepEqual(F.prices(F.fit(JSON.parse(readFileSync(new URL('../experiments/lantern/mods-fit.json', import.meta.url), 'utf8')).cells)), PRICE, 'prices.js is the fit after the monotone pass');
  for (const m of M.MODS) {
    const list = M.codes(m.id), raw = Object.fromEntries(list.map(c => [c, c === m.def ? 1 : PRICE[m.id]?.[c] ?? 1]));
    if (!PRICE[m.id]) continue;
    for (const c of list) if (c !== m.def) assert.equal(M.price(m.id, c), PRICE[m.id][c], `${m.id}:${c} at the defaults`);
    const whole = list.filter(c => c !== m.def).map(c => raw[c]);
    assert.equal(new Set([1, ...whole]).size, whole.length + 1, `${m.id}: no two steps alike, none at ×1: ${whole}`);
    for (const [chain, up] of M.chains(m.id, list, raw)) {
      let prev = 1;
      for (const c of chain) {
        const p = raw[c];
        assert.ok(up ? p >= prev * 1.03 - 1e-9 && p >= prev + 0.02 - 1e-9 : p <= prev / 1.03 + 1e-9 && p <= prev - 0.02 + 1e-9, `${m.id}:${c} ×${p} after ×${prev}`);
        // Moved only where the fit's own factor broke the rule.
        const f = fitted[m.id][c];
        if (f !== p) assert.ok(up ? f < prev * 1.03 - 1e-9 || f < prev + 0.02 - 1e-9 : f > prev / 1.03 + 1e-9 || f > prev - 0.02 + 1e-9, `${m.id}:${c} moved from ×${f} though it kept the rule`);
        prev = p;
      }
    }
  }
  assert.ok(M.price('oneheart', '2') > 1 && M.price('oneheart', '1') > M.price('oneheart', '2'), 'two hearts, harder than the boat\'s own, pays over ×1');
  assert.ok(M.price('oneheart', '4') > M.price('oneheart', '5') && M.price('oneheart', '6') > M.price('oneheart', '9'), 'four and nine hearts differ');
  try {
    for (const reach of [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4]) for (const fine of [false, true]) {
      M.setMeta({ reach, fine });
      for (const m of M.MODS) {
        if (!PRICE[m.id]) continue;
        const list = M.ladder(m.id, M.allCodes(m.id).filter(c => !M.halfOf(m.id, c))), raw = Object.fromEntries(list.map(c => [c, M.price(m.id, c)]));
        for (const [chain, up] of M.chains(m.id, list, raw, reach !== 1)) {
          let prev = 1;
          for (const c of chain) {
            assert.ok(up ? raw[c] >= prev + 0.01 - 1e-9 : raw[c] <= prev - 0.01 + 1e-9, `${m.id}:${c} ×${raw[c]} after ×${prev} at stretch ${reach}${fine ? ', Finer steps' : ''}`);
            prev = raw[c];
          }
        }
      }
    }
  } finally { M.setMeta({}); }
});

// D (owner: "Make it go the other way, too"): Knob stretch under ×1 squeezes each step towards its default and never across it.
test('D: Knob stretch under ×1 squeezes every step towards its default; prices follow the value', () => {
  assert.deepEqual(X.BEYOND.stretch.steps, ['x0.25', 'x0.5', 'x0.75', 'x1', 'x1.5', 'x2', 'x3']);
  try {
    for (const reach of [0.25, 0.5, 0.75]) {
      M.setMeta({ reach }); assert.equal(M.meta().reach, reach);
      for (const m of M.MODS) if (m.push) for (const c of M.codes(m.id)) {
        if (c === m.def || M.grantOf(m.id, c)) continue;
        const v0 = M.valueOf(m.id, c), v = M.runValue(m.id, c), d = M.valueOf(m.id, m.def), p0 = PRICE[m.id][c], p = M.price(m.id, c);
        if (typeof v0 === 'number' && typeof d === 'number') {
          const at = typeof d === 'number' && d > 0 && v0 > 0 ? Math.log(v / d) / Math.log(v0 / d) : (v - d) / (v0 - d);
          assert.ok(at >= -1e-9 && at <= 1 + 1e-9, `${m.id}:${c} at stretch ${reach} plays ${v}, between ${d} and ${v0}`);
        }
        assert.ok(p0 > 1 ? p > 1 && p <= p0 : p < 1 && p >= p0, `${m.id}:${c} at stretch ${reach}: ×${p}, between ×1 and ×${p0}`);
      }
    }
  } finally { M.setMeta({}); }
});

// B: a bought (granted) step is ×1, with its own factor struck through beside it; Hearts' default says what it is.
test('B: a bought step shows ×1 and its own factor struck through; the Hearts default names itself in both languages', () => {
  // Round twenty-one: a step can also be moot beside Grip or on night 1, and Flame life costs less beside a faster river (Mods.mootBy, priceIn).
  assert.match(page, /const own = Mods\.price\(m\.id, code\), by = Mods\.mootBy\(p, m\.id, code, stage\), free = by \? 1 : Mods\.price\(m\.id, code, grant\)/);
  assert.match(page, /document\.createElement\('s'\)/);
  for (const l of ['en', 'tr']) assert.ok(tables[l].modsBought.includes('{x}'), `modsBought in ${l}`);
  const label = M.byId.oneheart.label('x1');
  assert.deepEqual([label.en, label.tr], ["Boat's own", 'Teknenin kendi']);
  assert.equal(M.price('oneheart', '4', { hearts: 2 }), 1); assert.equal(M.price('oneheart', '4'), PRICE.oneheart['4']);
});

// C. "X5 is reached too easily" and "Allow more than x5 and less than 0.2 or slightly negative like x-0.1": harder factors stack with less
// weight each, totals run from ×-0.1 to ×25, and under ×0.2 an easy stack runs into ease debt and burns embers.
test('C: totals stack harder factors with less weight, run from ×-0.1 to ×25, and burn embers under ×0', () => {
  assert.deepEqual([M.FLOOR, M.CAP, M.EASE, M.LOST_CAP], [-0.1, 25, 0.2, 1]);
  assert.equal(M.totalOf([]), 1); near(M.totalOf([3]), 3, 'one harder factor'); near(M.totalOf([0.5]), 0.5, 'one easier factor');
  const norm = fs => Math.exp(fs.reduce((a, f) => a + Math.log(f) ** M.HARD, 0) ** (1 / M.HARD));
  near(M.totalOf([2, 3]), Math.round(100 * norm([2, 3])) / 100, 'harder factors add as a HARD-norm of their logarithms', 1e-12);
  near(M.totalOf([0.8, 0.5]), Math.round(100 * 0.5 * 0.8 ** (1 / M.STACK)) / 100, 'the easiest counts in full, the next for more', 1e-12);
  near(M.totalOf([2, 3, 0.5]), Math.round(100 * 0.5 * norm([2, 3])) / 100, 'one easier factor counts in full beside harder ones', 1e-12);
  // Owner: "X5 is reached too easily". One ×4.12 step with three small ones stays under ×5; it takes several large steps to pass ×10.
  assert.ok(M.totalOf([4.12, 1.15, 1.1, 1.07]) < 5 && M.totalOf([4.12, 2.05]) > 5, 'one large step and small ones stay under ×5; a second large one passes it');
  assert.ok(M.totalOf([4.12, 4.12]) < 10 && M.totalOf([4.12, 4.12, 4.12]) > 10, 'it takes three large steps to pass ×10');
  near(M.totalOf([4.12, 4.12, 4.12, 2.95]), 25, 'and four reach the ceiling');
  for (const fs of [[1.5], [2, 1.2], [4, 1.03, 3], [1.1, 1.1, 1.1, 1.1, 1.1]]) for (const f of [1.01, 1.5, 4]) assert.ok(M.totalOf([...fs, f]) >= M.totalOf(fs), `a harder step never lowers ${fs} (+${f})`);
  assert.ok(M.totalOf([0.8, 0.5]) < 0.4 && M.totalOf([2, 3]) < 6, 'stacking pays less than the plain product, each way');
  near(M.totalOf([0.2]), 0.2, 'the debt starts at ×0.2');
  near(M.totalOf([0.1]), 0.05, 'half way down the debt'); near(M.totalOf([0.001]), -0.1, 'the floor'); assert.ok(M.totalOf([0.06]) < 0);
  for (let p = 0.001; p < 1.5; p += 0.001) assert.ok(M.totalOf([p + 0.001]) >= M.totalOf([p]), `the total rises with the product at ${p}`);
  near(M.totalOf([0.001], 0.2), 0.2, 'a floor of 0 or more holds the total there, as before round nineteen');
  near(M.totalOf([100]), 25, 'the ceiling'); near(M.totalOf([100], -0.1, 1000), 100, 'a raised ceiling');
  assert.deepEqual(X.BEYOND.cap, { kind: 'run', def: '25', steps: ['5', '10', '25', '100', '1000'] }, 'old ceilings keep their steps');
  assert.deepEqual(X.BEYOND.floor, { kind: 'run', def: '-0.1', steps: ['0.2', '0.1', '0.05', '0.01', '-0.1', '-0.25', '-0.5', '-1'] }, 'old floors keep their steps');
  // The page: a total under ×0 says it burns embers; the bank never goes under 0, and the least a run pays does not hold.
  assert.match(page, /const totalX = x => `\$\{fmtX\(x\)\}\$\{x < 0 \? ` \$\{t\('modsBurns'\)\}` : ''\}`;/);
  // Round twenty-one: the page banks through Mods.banked, which keeps this rule and adds that a pick needs progress for the least.
  assert.match(page, /s\.leastN = b\.leastN; s\.banked = b\.banked;/);
  assert.equal(M.banked(40, -0.05, false, 1, 3).banked, -2, 'a total under 0 burns and the least does not hold');
  assert.match(page, /bank = Math\.max\(0, bank \+ s\.banked\);/);
  for (const l of ['en', 'tr']) for (const k of ['modsBurns', 'gainedBurn']) assert.ok(tables[l][k], `${k} in ${l}`);
});

// Old links still decode: no knob gained or lost a step, so each knob's link order is origin/main's (written there, 2026-12-04).
const WIRE = {"tide":"off x0.5 x1 x1.5 x2 x3 off~x0.5 x0.5~x1 x1~x1.5 x1.5~x2 x2~x3","spark":"off on","duet":"off on","gale":"calm x1 g15 g30 g45 g60 g80 g100","moonless":"x2 x1.5 x1 x0.75 x0.5 x0.25 x3 x0.1 x3~x2 x2~x1.5 x1.5~x1 x1~x0.75 x0.75~x0.5 x0.5~x0.25 x0.25~x0.1","drought":"x3 x2 x1.5 x1 x0.75 x0.5 x0.25 x4 x0.1 x4~x3 x3~x2 x2~x1.5 x1.5~x1 x1~x0.75 x0.75~x0.5 x0.5~x0.25 x0.25~x0.1","oneheart":"6 5 4 x1 2 1 3 9","restless":"still x1 25 50 100 x1~25 25~50 50~100","ice":"sure x1 s0.2 s0.4 s0.8 s1.6 sure~x1 x1~s0.2 s0.2~s0.4 s0.4~s0.8 s0.8~s1.6","skittish":"tame x1 d0.15 d0.3 d0.6 d1.2 tame~x1 x1~d0.15 d0.15~d0.3 d0.3~d0.6 d0.6~d1.2","pace":"x0.5 x0.75 x1 x1.25 x1.5 x2 c1 c2 c3 x0.35 x2.5 x3 x0.35~x0.5 x0.5~x0.75 x1~x1.25 x1.25~x1.5 x1.5~x2 x2~x2.5 x2.5~x3","flame":"x2 x1.5 x1 x0.75 x0.5 x0.33 w1 w2 w3 x3 x0.25 x3~x2 x2~x1.5 x1~x0.75 x0.75~x0.5 x0.5~x0.33 x0.33~x0.25","bare":"0 1 2 3 4","field":"b2 b1 x1","reach":"p3 p2 p1 x1","hull":"h0.5 h0.75 x1 h1.5 h2 h3 h0.5~h0.75 h0.75~x1 x1~h1.5 h1.5~h2 h2~h3","boulders":"x0.4 x0.6 x0.8 x1 x1.25 x1.5 x2 x0.4~x0.6 x0.6~x0.8 x0.8~x1 x1~x1.25 x1.25~x1.5 x1.5~x2"};
test('C: old ?mods= and ?knobs= links read as before', () => {
  for (const m of M.MODS) assert.equal(M.wireOf(m.id).join(' '), WIRE[m.id], `${m.id} link order`);
  assert.deepEqual(M.unknobs('5866a5b7f5'), { drought: 'x0.1', oneheart: '3', pace: 'x2', flame: 'w2', hull: 'h3' }, 'a ?knobs= link made on origin/main');
  assert.deepEqual(M.decode('21'), M.pick(['tide', 'gale', 'oneheart']), 'a round sixteen ?mods= link');
});

// The owner's last pricing note: "a negative run can never be worth playing as a farm". Easy and very easy stacks, banked as the page
// banks them (a total under 0 burns what was caught; a positive one pays at least 3 times the total, at most 3, a finished run; the
// plain river at least 3), never beat the plain river a minute.
test('C: no near-zero or negative stack banks faster than the plain river', t => {
  // Each under ×0.2, where the debt starts. Drought ×4 alone (×0.35) banks 1.24× on night 1 with a new save's boat: round seventeen's fit
  // averages it over nights 1 to 50 and two boats; NOTES reports it.
  const EASY = { 'drought+pace+moonless': { drought: 'x4', pace: 'x3', moonless: 'x3' }, 'drought+pace+tide': { drought: 'x4', pace: 'x3', tide: 'x3' },
    'five easy': { drought: 'x4', pace: 'x3', tide: 'x3', oneheart: '9', moonless: 'x3' }, 'six easy': { drought: 'x4', pace: 'x3', tide: 'x3', oneheart: '9', moonless: 'x3', boulders: 'x0.4' } };
  for (const night of [1, 3, 10]) {
    let bt = 0, bb = 0;
    for (let i = 0; i < SEEDS; i++) { const o = F.ride(1 + i * 7919 + night, night, {}, {}); bt += o.t; bb += Math.max(3, o.taken); }
    const base = bb / (bt / 60);
    for (const [name, x] of Object.entries(EASY)) {
      // Round twenty-one: banked as the page banks (Mods.banked).
      const X0 = M.reward(x); let tt = 0, b = 0;
      assert.ok(X0 < M.EASE, `${name}: ×${X0}`);
      for (let i = 0; i < SEEDS; i++) { const o = F.ride(1 + i * 7919 + night, night, x, {}); tt += o.t; b += M.banked(o.taken, X0, o.dawn, o.progress, 3).banked; }
      const k = b / (tt / 60) / base;
      t.diagnostic(`night ${night} ${name}: ×${X0}, ${(b / (tt / 60)).toFixed(1)} a minute against ${base.toFixed(1)} (${k.toFixed(2)}×)`);
      assert.ok(k < 1, `${name} on night ${night}: ${k.toFixed(2)}× the plain river`);
    }
  }
  assert.ok(M.reward({ drought: 'x4', pace: 'x3', tide: 'x3', oneheart: '9', moonless: 'x3', boulders: 'x0.4' }) < 0, 'six easy steps burn embers');
});

// Calibration (NOTES.md, round nineteen): Spark's flame never runs out, so with Embers ×0.1 (×4.12) the owner loadout reached dawn on 100%
// of night 10 runs against 90% plain. A harder Embers step beside Spark is ×1, and the sheet says so; an easier one still counts.
test('C: a harder Embers step beside Spark is moot and pays ×1', () => {
  near(M.reward({ spark: 'on', drought: 'x0.1' }), M.reward({ spark: 'on' }), 'Embers ×0.1 beside Spark');
  near(M.reward({ spark: 'on', drought: 'x0.25', gale: 'g60' }), M.reward({ spark: 'on', gale: 'g60' }), 'Embers ×0.25 beside Spark and Wind');
  near(M.reward({ drought: 'x0.1' }), M.price('drought', 'x0.1'), 'without Spark it pays as ever');
  assert.ok(M.reward({ spark: 'on', drought: 'x4' }) < M.reward({ spark: 'on' }), 'more embers beside Spark still pay less');
  assert.ok(!M.moot(M.pick({ spark: 'on', drought: 'x4' }), 'drought', 'x4') && !M.moot(M.pick({ drought: 'x0.1' }), 'drought', 'x0.1'));
  // Round twenty-one: Mods.mootBy names the knob that makes a step moot.
  assert.match(page, /by = Mods\.mootBy\(p, m\.id, code, stage\)/); assert.match(page, /moot \? t\(by === 'ice' \? 'modsMootIce' : by === 'night' \? 'modsMootNight' : 'modsMoot'/);
  for (const k of ['modsMoot', 'modsMootX']) for (const l of ['en', 'tr']) assert.match(tables[l][k] ?? '', /\{name\}/, `${l} ${k}`);
});

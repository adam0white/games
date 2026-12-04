// Lantern round nineteen (2026-12-04): fixes from a code review of rounds eighteen-A and eighteen-B (NOTES.md, "Round nineteen"). Each
// test names its finding by number and fails on origin/main e67b664e.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as S from '../experiments/lantern/sim.js?v=27';
import * as M from '../experiments/lantern/mods/index.js?v=6';
import * as X from '../experiments/lantern/extras.js?v=2';
import * as F from '../experiments/lantern/mods-fit.mjs';
import { tables } from '../experiments/lantern/words.js?v=32';

const near = (a, b, what, tol = 1e-12) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b)), `${what}: ${a} against ${b}`);
const page = await readFile(new URL('../experiments/lantern/index.html', import.meta.url), 'utf8');
// On origin/main there is no Mods.paid: every run paid the stack's whole factor. The farm test then measures that.
const paid = M.paid ?? (x => x);

// 1. Knob stretch priced a step by its listed price to the power of the stretch, while each module's push held the value at a bound: ice
// s1.6 at stretch 4 priced ×39.06 with its slide stopped at 2 s. The price now follows the value after the bound.
test('1: a stretched step is priced by the value it really gets; more stretch past a bound changes nothing', () => {
  try {
    M.setMeta({ reach: 4 });
    assert.ok(M.price('ice', 's1.6') < 4, `ice s1.6 at stretch 4: ×${M.price('ice', 's1.6')}`);
    near(M.price('hull', 'h3'), Math.round(100 * 2.55 ** (Math.log(4) / Math.log(3))) / 100, 'hull h3 stops at ×4 size', 1e-9);
    for (const m of M.MODS) if (m.push) for (const code of M.codes(m.id)) {
      if (code === m.def || M.grantOf(m.id, code)) continue;
      M.setMeta({ reach: 4 }); const v4 = JSON.stringify(m.push(M.valueOf(m.id, code), 4)), p4 = M.price(m.id, code);
      M.setMeta({ reach: 3 }); const v3 = JSON.stringify(m.push(M.valueOf(m.id, code), 3)), p3 = M.price(m.id, code);
      if (v3 === v4) near(p4, p3, `${m.id}:${code} is held by its bound at stretch 3, so stretch 4 costs the same`, 1e-9);
    }
  } finally { M.setMeta({}); }
});

test('1: Reward ceiling and floor reach only a run that got to dawn; any other run is held between ×0.2 and ×5', () => {
  assert.equal(typeof M.paid, 'function', 'mods/index.js paid');
  assert.equal(M.paid(75, false), 5); assert.equal(M.paid(75, true), 75);
  assert.equal(M.paid(0.01, false), 0.2); assert.equal(M.paid(0.01, true), 0.01);
  assert.equal(M.paid(1.7, false), 1.7);
  assert.match(page, /const runX = \(\) => Mods\.paid\(s\.reward \?\? 1, s\.over === 'dawn'\);/, 'the page banks at runX');
  assert.match(page, /function bankRun\(least = 0\) \{ const got = Math\.round\(s\.taken \* boon\(\) \* \(mod\?\.share \?\? 1\) \* runX\(\)\);/);
  for (const lang of ['en', 'tr']) for (const k of ['modsLostRule', 'modsDawnRule']) assert.ok(tables[lang][k], `${k} in ${lang}`);
});

// The farm: banked embers a minute (embers caught times the factor paid; the page's LEAST floor of 3 a run is left out) by the competent
// bot of mods-fit.mjs, pooled over seeds as sums, against the plain river on the same seeds.
const SEEDS = 6;
function rate(night, x, meta) {
  try {
    M.setMeta(meta); const X0 = M.reward(x); let t = 0, b = 0, dawns = 0;
    for (let i = 0; i < SEEDS; i++) { const o = F.ride(1 + i * 7919 + night, night, x, {}); t += o.t; b += o.taken * paid(X0, o.dawn); dawns += o.dawn; }
    return { x: X0, perMin: b / (t / 60), dawns };
  } finally { M.setMeta({}); }
}
// Stacks at their listed steps, stretched ×4 (Knob stretch's top in mods/index.js setMeta).
const STRETCHED = {
  'ice s1.6': { ice: 's1.6' }, 'hull h3': { hull: 'h3' }, 'pace x0.5': { pace: 'x0.5' }, 'pace x3': { pace: 'x3' }, 'flame x0.33': { flame: 'x0.33' },
  'drought x0.25': { drought: 'x0.25' }, 'gale g100': { gale: 'g100' }, 'skittish d1.2': { skittish: 'd1.2' }, 'boulders x2': { boulders: 'x2' },
  'moonless x0.1': { moonless: 'x0.1' }, 'tide x3': { tide: 'x3' }, 'ice+hull': { ice: 's1.6', hull: 'h3' }, 'pace+ice+hull': { pace: 'x0.5', ice: 's1.6', hull: 'h3' },
};
// Stacks over 4× that this round leaves as they are, each reported in NOTES "Round nineteen". Flame life's hard steps pay for a flame the
// competent bot seldom runs dry on nights 1 and 3 (×4 on night 1 at stretch ×1, from round seventeen's fit); ice+hull is two stretched
// steps stacked to the ×5 ceiling on night 1.
const KNOWN = new Set(['1 flame x0.33', '3 flame x0.33', '1 ice+hull']);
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

// The reviewer's fast-death farm: a stack the bot never takes to dawn, at Reward ceiling ×75. Such a run now pays at most ×5.
test('1: a stack that dies before dawn at Reward ceiling ×75 banks under 4× the plain river a minute', t => {
  for (const night of [1, 3]) {
    const base = rate(night, {}, {}).perMin;
    for (const [name, x] of Object.entries({ 'flame+drought': { flame: 'x0.25', drought: 'x0.1' }, 'gale g100': { gale: 'g100' }, 'ice+hull+drought': { ice: 's1.6', hull: 'h3', drought: 'x0.25' } })) {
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
    assert.equal(M.startRun(S.create(1, 50, false, [], {}), { pace: 'x3' }).v.pace, 6, 'River speed ×3 stretched ×4 is pace 6');
    assert.deepEqual(tunnel({ pace: 'x3' }, 0.028), [], 'the smallest plain rock, met at every point of a tick');
    assert.deepEqual(tunnel({ pace: 'x3', hull: 'h0.5', boulders: 'x0.4' }, 0.028 * 0.2), [], 'Hull ×0.2 and a rock a fifth the size');
  } finally { M.setMeta({}); }
});

// 7. The moon was measured against the Lamp knob's last step (×0.1 since round eighteen-B), so Moonless ×0.25 still showed one.
test('7: Lamp ×0.25 shows no moon, ×1 a whole one, against a fixed reference', async () => {
  const L = await import('../experiments/lantern/mods/moonless.js?v=5');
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
  assert.match(page, /#modList \.stepper button \{ min-width: calc\(44px \/ min\(1, var\(--tiles, 1\)\)\); width: calc\(44px \/ min\(1, var\(--tiles, 1\)\)\); min-height: calc\(40px \/ min\(1, var\(--tiles, 1\)\)\); \}/);
  assert.match(page, /#menu \.groups button \{ min-height: calc\(40px \/ min\(1, var\(--tiles, 1\)\)\); \}/);
  for (const z of X.BEYOND.tiles.steps.map(X.num)) assert.ok(40 / Math.min(1, z) * z >= 40 - 1e-9 && 44 / Math.min(1, z) * z >= 40, `tiles ×${z}`);
});

// Lantern round seventeen (2026-12-03): the knobs. Owner: "Make most of the knobs, with default being x1.0 and it going both extremes",
// rewards "quantified roughly" from bot play, unlocks by dawn. Every test here fails on origin/main bef12156, where the modifiers are
// on/off (no codes(), no knobs(), no mods/prices.js, no mods-fit.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as S from '../experiments/lantern/sim.js?v=27';
import * as M from '../experiments/lantern/mods/index.js?v=8';
import { PRICE } from '../experiments/lantern/mods/prices.js?v=6';
import { marks } from '../experiments/lantern/mods/draw.js?v=7';
import * as F from '../experiments/lantern/mods-fit.mjs';
import * as U from '../experiments/lantern/unlocks.js?v=4';

const json = JSON.parse(await readFile(new URL('../experiments/lantern/mods-fit.json', import.meta.url), 'utf8'));
const story = (n, stats = {}) => S.create(1, n, false, [], stats);
const knobs = M.MODS.filter(m => !M.SWITCH.includes(m.id));

// Totals pass through Math.log, Math.exp and Math.pow (mods/index.js totalOf): compared within 1e-12, never strictly (CI is Linux x64).
const near = (a, b, what = 'total', tol = 1e-12) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b)), `${what}: ${a} against ${b}`);
test('every knob: ×1 (its default) in the middle of its steps, easier steps before it and harder after; Spark and Duet are switches', () => {
  for (const m of M.MODS) {
    const cs = M.codes(m.id);
    assert.ok(cs.includes(m.def) && cs.includes(m.legacy) && m.legacy !== m.def, `${m.id} default and legacy`);
    if (M.SWITCH.includes(m.id)) { assert.deepEqual(cs, ['off', 'on']); continue; }
    // Round eighteen-A: Force field and Ember reach are the shop's stats as knobs, an easy side only (two and three stat levels).
    assert.ok(cs.length >= (M.easyCodes(m.id).length === cs.length - 1 ? 3 : 4), `${m.id} has steps on the way to both ends or to one end with several steps`);
    for (const c of cs) assert.ok(c === m.def || PRICE[m.id]?.[c] > 0, `${m.id}:${c} has a price`);
  }
  assert.equal(new Set(M.MODS.map(m => m.bit)).size, M.MODS.length);
});

test('prices: mods/prices.js is the committed fit; each factor is pay × risk from the committed cells (geometric means over nights and loadouts)', () => {
  assert.deepEqual(F.fit(json.cells), json.fit, 'the fit recomputes from the cells');
  assert.deepEqual(F.prices(json.fit), PRICE, 'prices.js is the fit plus the hand prices');
  // The rule, read off the table: a step that pays more embers a minute than a plain night (pay < 1) or loses less of the river (risk < 1)
  // prices under ×1, and one that pays fewer and loses more prices over it.
  for (const [id, steps] of Object.entries(json.fit)) for (const [code, v] of Object.entries(steps)) {
    if (v.pay < 0.97 && v.risk < 0.97 && !v.dark) assert.ok(v.factor < 1, `${id}:${code} is easier and pays under ×1`);
    if (v.pay > 1.03 && v.risk > 1.03 && !v.dark) assert.ok(v.factor > 1, `${id}:${code} is harder and pays over ×1`);
  }
  // Not River speed: a slow river is easier to steer but the flame burns by the second, so the bots pay the slow end most (NOTES).
  for (const id of ['drought', 'flame', 'oneheart', 'ice', 'skittish']) {
    const ends = M.codes(id), easy = ends[0], hard = ends.at(-1);
    assert.ok(M.price(id, easy) < M.price(id, hard), `${id}: the easy end pays less than the hard end`);
  }
  assert.ok(PRICE.bare[1] < PRICE.bare[2] && PRICE.bare[2] < PRICE.bare[3] && PRICE.bare[3] < PRICE.bare[4], 'Bare night pays more a step');
});

test('a committed cell recomputes exactly (night 1, new stats, Embers ×0.5, 80 seeds)', () => {
  assert.deepEqual(F.cell(1, { drought: 'x0.5' }, 'new', json.seeds), json.cells['drought:x0.5'][1].new);
});

test('stacking: factors multiply, floored at FLOOR and capped at CAP; defaults and conflicts drop out', () => {
  // Round nineteen (owner): the totals run from ×-0.1 to ×25; under ×0.2 an easy stack runs into ease debt (mods/index.js totalOf).
  assert.equal(M.FLOOR, -0.1); assert.equal(M.CAP, 25);
  assert.equal(M.reward({}), 1);
  near(M.reward({ drought: 'x2', ice: 's0.4' }), Math.round(100 * PRICE.drought.x2 * PRICE.ice['s0.4']) / 100);
  const four = [PRICE.drought.x3, PRICE.pace.x2, PRICE.oneheart['6'], PRICE.tide.x1];
  near(M.reward({ drought: 'x3', pace: 'x2', oneheart: '6', tide: 'x1' }), M.totalOf(four));
  assert.ok(M.totalOf(four) < 0, 'four easy steps burn embers');
  try { M.setMeta({ cap: 5, floor: 0.2 }); near(M.reward({ drought: 'x3', pace: 'x2', oneheart: '6', tide: 'x1' }), 0.2); near(M.reward({ drought: 'x0.25', pace: 'x0.5', flame: 'x0.33' }), 5); } finally { M.setMeta({}); }
  assert.deepEqual(M.pick({ gale: 'x1', drought: 'x1', tide: 'off' }), {});
  assert.deepEqual(Object.keys(M.pick({ spark: 'on', flame: 'x0.5', moonless: 'x0.5' })), ['spark']);
  assert.deepEqual(M.pick({ flame: 'x2' }), { flame: 'x2' }, 'a conflict only counts away from the default');
});

test('every knob at ×1 steps the sim exactly as the plain game', () => {
  const all = Object.fromEntries(M.MODS.map(m => [m.id, m.def]));
  for (const n of [1, 10, 50]) {
    const a = story(n), b = story(n), r = M.startRun(b, all);
    assert.equal(r.ids.length, 0);
    for (let i = 0; i < 3000 && !a.over; i++) { const t = S.centre(a, a.y + 0.3); S.step(a, t); M.stepRun(r, t); }
    assert.equal(JSON.stringify(b), JSON.stringify(a), `night ${n}`);
  }
});

// The night card against the sim, for each knob at both ends.
function measured(n, p, stats = {}) {
  const s = story(n, stats), r = M.startRun(s, p), y0 = s.y, l0 = r.fuel ?? s.light; s.warm = 0;
  M.stepRun(r, s.x);
  return { speed: (s.y - y0) / S.DT, burn: (l0 - (r.fuel ?? s.light)) / S.DT, hearts: s.hearts };
}
test('the night card shows the speed, flame burn, hearts and light the sim uses, with each knob at both ends', () => {
  const stats = { calm: 2, wick: 3, hearts: 1 };
  for (const m of knobs) for (const code of [M.codes(m.id)[0], M.codes(m.id).at(-1)]) {
    if (code === m.def || m.id === 'tide') continue; // Tide's speed and burn change with the water under the boat (round sixteen's test)
    const p = { [m.id]: code };
    for (const n of [3, 25]) {
      const card = M.nightCard(n, p, stats), got = measured(n, p, stats), tag = `night ${n} ${m.id}:${code}`;
      assert.ok(Math.abs(got.speed - card.speed[0]) <= 0.005 * card.speed[0], `${tag} speed ${got.speed} vs ${card.speed[0]}`);
      if (Number.isFinite(card.flame)) assert.ok(Math.abs(got.burn - card.burn) <= 0.005 * card.burn + 1e-9, `${tag} burn ${got.burn} vs ${card.burn}`);
      assert.equal(got.hearts, card.hearts, `${tag} hearts`);
    }
  }
  const s = story(10), r = M.startRun(s, { moonless: 'x0.5' });
  assert.ok(Math.abs(M.nightCard(10, { moonless: 'x0.5' }).sight - S.reach(s.light) / S.reach(1)) < 1e-9, 'Lamp ×0.5 at a full flame');
  assert.ok(r.ids.includes('moonless'));
});

test('dare links: every single step and a full stack round-trip through ?knobs=; round sixteen\'s ?mods= still opens', () => {
  for (const m of M.MODS) for (const code of M.codes(m.id)) {
    const p = M.pick({ [m.id]: code }), href = M.linkMods('https://example.test/lantern/?dare=abc', p);
    // Round nineteen: a knob of the beyond group (Hull) stays out of dare links (mods/index.js dareSafe).
    assert.deepEqual(M.modsOf(new URL(href).search), m.group === 'beyond' ? {} : p, `${m.id}:${code}`);
  }
  const big = { tide: 'x2', gale: 'g60', moonless: 'x0.25', drought: 'x3', oneheart: '1', restless: '100', ice: 's0.8', skittish: 'd0.6', pace: 'x2', flame: 'x0.33', bare: '4' };
  assert.deepEqual(M.modsOf(new URL(M.linkMods('https://example.test/?d=1', big)).search), M.pick(big));
  assert.deepEqual(M.modsOf('?mods=9'), { tide: 'x1', gale: 'g30' }, 'an old link: Tide and Gale at their round-sixteen steps');
  assert.deepEqual(M.modsOf('?knobs=zz'), {}, 'unknown bits are ignored');
  assert.equal(M.label({ tide: 'x1', drought: 'x2' }), 'tide+drought:x2');
});

// Counted work: the paint operations (fill, stroke, drawImage, a new gradient) marks() makes for one frame of Tide + Wind + Swinging rocks
// on night 12, against round sixteen's draw.js (set LANTERN_OLD_DRAW to a copy of it: NOTES "Round seventeen" says how). Path points
// (moveTo, lineTo) are not counted: the browser batches them into the one fill or stroke.
const PAINT = new Set(['fill', 'stroke', 'drawImage', 'fillRect', 'createRadialGradient', 'createLinearGradient']);
globalThis.OffscreenCanvas ??= class { getContext() { return new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true }); } };
async function count(draw, r) {
  let calls = 0;
  const g = new Proxy({}, { get: (o, k) => (k in o ? o[k] : (...a) => { if (PAINT.has(k)) calls++; return k.startsWith('create') ? { addColorStop() {} } : undefined; }), set: (o, k, v) => { o[k] = v; return true; } });
  draw(g, r, (x, y) => [x * 400, 800 - (y - r.s.y) * 400], 400, 1000, { bot: r.s.y - 0.3, top: r.s.y + 1.8, dpr: 2 });
  return calls;
}
test('perf: one frame of the modifiers\' marks makes a counted, bounded number of canvas calls (round sixteen made several times more)', async t => {
  const s = story(12);
  for (let i = 0; i < 600; i++) S.step(s, S.centre(s, s.y + 0.3));
  const now = await count(marks, M.startRun(s, { tide: 'x1', gale: 'g30', restless: '100' }));
  assert.ok(now <= 25, `now ${now} paint calls a frame`);
  let old = null;
  try { old = (await import(process.env.LANTERN_OLD_DRAW ?? 'data:,')).marks; } catch { /* the old file is optional */ }
  if (old) { const r = M.startRun(s, { tide: 'x1', gale: 'g30', restless: '100' }); r.mods = r.ids; const before = await count(old, r); t.diagnostic(`paint calls a frame: before ${before}, now ${now}`); assert.ok(before > 3 * now, `before ${before}, now ${now}`); }
});

// Coordinator, 2026-12-03: the unlock pacing is one data table (dawn -> what opens, with a kind) that the menu, the dawn card and the
// locked lines read, so later rounds add rows without UI code, and a row can widen a knob's range.
test('unlocks: one table of valid rows; the menu reads every dawn from it; a range row widens a knob', async () => {
  const page = await readFile(new URL('../experiments/lantern/index.html', import.meta.url), 'utf8');
  const UNLOCK = JSON.parse(page.match(/const UNLOCK = (\[[^\]]*\])/)[1].replace(/'/g, '"'));
  const seen = new Set();
  for (const r of U.UNLOCKS) {
    assert.ok(U.KINDS.includes(r.kind) && Number.isInteger(r.at) && r.at >= 0, JSON.stringify(r));
    if (r.kind === 'mode') assert.ok(UNLOCK.includes(r.id), `mode ${r.id}`);
    if (r.kind === 'knob' || r.kind === 'meta' || r.kind === 'range') assert.ok(M.byId[r.id], `knob ${r.id}`);
    if (r.kind === 'range') assert.ok(r.steps.length && r.steps.every(c => M.codes(r.id).includes(c) && c !== M.byId[r.id].def), `range ${r.id}`);
    const k = `${r.kind}:${r.id}:${r.steps ?? ''}`; assert.ok(!seen.has(k), `one row for ${k}`); seen.add(k);
  }
  // Round eighteen-A: Force field and Ember reach have only stat steps, open from the first night (index.html modSheet), so no row.
  for (const m of M.MODS) assert.ok(Number.isFinite(U.knobAt(m.id)) || M.easyCodes(m.id).length === M.codes(m.id).length - 1, `${m.id} opens at some dawn`);
  for (const id of UNLOCK) assert.ok(Number.isFinite(U.modeAt(id)), `${id} opens at some dawn`);
  assert.deepEqual(Object.fromEntries(M.MODS.map(m => [m.id, U.knobAt(m.id)])), { tide: 7, spark: 9, duet: 9, gale: 5, moonless: 6, drought: 4, oneheart: 5, restless: 6, ice: 8, skittish: 7, pace: 4, flame: 4, bare: 11, field: Infinity, reach: Infinity, hull: 50, boulders: 14 }, 'the round-seventeen schedule, and round eighteen-B\'s Hull and Boulders');
  assert.equal(U.knobsFrom(), 4);
  assert.ok(!/const (MODE_AT|MOD_AT) = \{/.test(page) && /Unlocks\.modeAt/.test(page) && /Unlocks\.knobAt/.test(page) && /Unlocks\.stepsOpen/.test(page), 'index.html holds no dawn numbers of its own');
  // Round eighteen-B added range rows: by night 50 every step is open; before a row's dawn its steps are held back.
  for (const m of M.MODS) assert.deepEqual(U.stepsOpen(m.id, M.codes(m.id), 50), M.codes(m.id));
  // A range row holds Drought's ends back until its dawn; a step a link set stays. (Round eighteen-B's own row opens x4 and x0.1 at 22.)
  const old = M.codes('drought').filter(c => !['x4', 'x0.1'].includes(c));
  const rows = [...U.UNLOCKS, { at: 20, kind: 'range', id: 'drought', steps: ['x3', 'x0.25'] }];
  assert.deepEqual(U.stepsOpen('drought', old, 19, [], rows), ['x2', 'x1.5', 'x1', 'x0.75', 'x0.5']);
  assert.deepEqual(U.stepsOpen('drought', old, 19, ['x0.25'], rows), ['x2', 'x1.5', 'x1', 'x0.75', 'x0.5', 'x0.25']);
  assert.deepEqual(U.stepsOpen('drought', old, 20, [], rows), old);
  assert.deepEqual(U.openedBetween(19, 20, rows).map(r => `${r.kind}:${r.id}`), ['cosmetic:flies', 'range:drought']);
  assert.deepEqual(U.openedBetween(3, 4).map(r => `${r.kind}:${r.id}`), ['mode:tower', 'knob:pace', 'knob:flame', 'knob:drought']);
});

// Owner, 2026-12-03, after eleven night-50 runs with Tide on: "make the speed up more gradual so it's not jumpy and have less rocks on it".
test('Tide: the speed eases in and out (10-90% in about 1.1 s), rocks throw no undrawn shoulder, and the channel core loses rocks', async () => {
  const T = await import('../experiments/lantern/mods/tide.js?v=7');
  // The low-pass: a step in the water's speed reaches 90% of it in about 2.2 time constants.
  const s = story(50), r = M.startRun(s, { tide: 'x1' }), tide = M.byId.tide;
  r.tide.speed = 1; let ticks = 0; const want = 1.55;
  const water = T.water; // the boat sits in the channel's middle: rush 1
  s.x = S.centre(s, s.y) + T.jet(s, s.y) * S.half(s, s.y);
  assert.ok(water(s, s.x, s.y).rush > 0.99, 'the boat is in the channel');
  while (tide.factors(r).speed < 1 + 0.9 * (want - 1)) ticks++;
  const secs = ticks * S.DT; assert.ok(secs > 0.9 && secs < 1.4, `90% of the step in ${secs.toFixed(2)} s`);
  // Leaving: back out of the channel, it eases down the same way.
  s.x = s.x + 0.6 * S.half(s, s.y) * (T.jet(s, s.y) > 0 ? -1 : 1);
  const first = tide.factors(r).speed; assert.ok(first > 1.4, `one tick out it is still fast (${first})`);
  // No shoulder: next to a rock, outside the channel, the water has no rush.
  const q = story(10); for (let i = 0; i < 600; i++) S.step(q, q.x);
  for (const k of q.rocks.filter(k => !k.kind)) {
    const u = (k.x - S.centre(q, k.y)) / S.half(q, k.y);
    if (Math.abs(u - T.jet(q, k.y)) < 1.2) continue;
    assert.equal(water(q, k.x + k.rad + 0.04, k.y - 0.12).rush, 0, 'no rush at a rock\'s shoulder');
  }
  // The rocks out of the channel's core: the share ROCKS_OUT says, the same ones on every run of a seed, and the card counts them.
  let all = 0, out = 0;
  for (const n of [10, 50]) for (let seed = 1; seed <= 12; seed++) {
    const b = S.create(seed, n, false, [], {}), run = M.startRun(b, { tide: 'x1' }), seen = new Set();
    for (let i = 0; i < 60 * 40; i++) { b.hearts = 9; b.over = null; M.stepRun(run, b.x); for (const k of b.rocks) if (!k.kind && !k.opening) seen.add(k); }
    all += seen.size; out += [...seen].filter(k => k.tideOut).length;
    assert.ok(![...seen].some(k => k.tideOut && b.rocks.includes(k)), 'a rock taken out is off the river');
  }
  assert.ok(Math.abs(out / all - T.ROCKS_OUT) < 0.04, `measured ${(out / all).toFixed(3)} against ROCKS_OUT ${T.ROCKS_OUT}`);
  assert.ok(Math.abs(M.nightCard(50, { tide: 'x1' }).rows / M.nightCard(50).rows - (1 - T.ROCKS_OUT)) < 1e-9, 'the night card shows fewer rocks');
  assert.ok(tide.nums(story(50), 1).some(([k, v]) => k === 'ncTideRocks' && v === `−${Math.round(T.ROCKS_OUT * 100)}%`), "Tide's row says so");
});

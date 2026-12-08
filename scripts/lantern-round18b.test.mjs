// Lantern round eighteen-B (2026-12-04). Owner: "Beating the last night should unlock truly game breaking stuff; knob for more nights that
// auto push the limits, knobs for knobs and menus and graphics and even useless ones ... Fill the rest of the nights with other things to
// unlock, though keep some empty as ideas for future or to keep the surprise element". This file checks the unlock table to dawn 50, the
// nights past 50 (nights.js nightAt), the knobs for knobs (mods/index.js setMeta, half steps) and the page knobs (extras.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as S from '../experiments/lantern/sim.js?v=27';
import { nightAt, NIGHT_TABLE } from '../experiments/lantern/nights.js?v=2';
import * as M from '../experiments/lantern/mods/index.js?v=8';
import * as U from '../experiments/lantern/unlocks.js?v=4';
import * as X from '../experiments/lantern/extras.js?v=4';
import { tables } from '../experiments/lantern/words.js?v=36';

const near = (a, b, what) => assert.ok(Math.abs(a - b) <= 1e-12 * Math.max(1, Math.abs(a), Math.abs(b)), `${what}: ${a} against ${b}`);

test('unlocks: 30 to 38 of the 50 dawns open something, the rest are reserved, the first four nights stay simple, and every row is valid', () => {
  const filled = U.filled().filter(n => n >= 1 && n <= 50), reserved = U.reserved();
  assert.ok(filled.length >= 30 && filled.length <= 38, `${filled.length} dawns open something`);
  assert.deepEqual([...new Set([...filled, ...reserved])].sort((a, b) => a - b).filter(n => n >= 1), Array.from({ length: 50 }, (_, i) => i + 1), 'each dawn 1 to 50 opens something or is reserved');
  assert.ok(!reserved.some(n => filled.includes(n)), 'a reserved dawn opens nothing');
  // A reserved dawn is never named: openedBetween leaves it out, so the dawn card says nothing.
  for (const n of reserved) assert.deepEqual(U.openedBetween(n - 1, n), [], `dawn ${n} says nothing`);
  // Nights 1 to 4 open modes and the first knobs only (owner: "Keep the first four nights simple").
  assert.ok(U.UNLOCKS.filter(r => r.at <= 4).every(r => r.kind === 'mode' || r.kind === 'knob'), 'the first four dawns');
  for (const r of U.UNLOCKS) {
    if (r.kind === 'cosmetic') assert.ok(X.LOOKS[r.id] && r.steps.length && r.steps.every(c => X.LOOKS[r.id].steps.includes(c) && c !== X.LOOKS[r.id].def), `cosmetic ${r.id}`);
    if (r.kind === 'range') assert.ok(r.steps.every(c => M.codes(r.id).includes(c) && c !== M.byId[r.id].def) && r.at > U.knobAt(r.id), `range ${r.id} widens an open knob`);
    if (r.kind === 'beyond') assert.ok(r.at === 50 && (X.BEYOND[r.id] || M.byId[r.id]), `beyond ${r.id}`);
  }
  // Every look opens all its steps by dawn 49; the beyond group holds at least 12 knobs, Hull among them.
  for (const [id, k] of Object.entries(X.LOOKS)) assert.deepEqual(U.looksOpen(id, k.def, 49), k.steps, `${id} is whole by dawn 49`);
  const beyond = U.UNLOCKS.filter(r => r.kind === 'beyond').map(r => r.id);
  assert.ok(beyond.length >= 12 && beyond.includes('hull'), `${beyond.length} knobs past the last night`);
  assert.deepEqual(beyond.filter(id => !M.byId[id]).sort(), Object.keys(X.BEYOND).sort(), 'every page knob of extras.js BEYOND has its row');
});

// A save from a player who beat night 50 (the owner's kind of save), as the page reads it: night 50 opened at 100%, knob steps from round
// seventeen. It sees every look, every range, the beyond group, and its saved steps stay valid settings.
test('a night-50 save sees all of it at once, and its saved steps stay valid', async () => {
  const save = { 'lantern-night': '50', 'lantern-best-50': '100', 'lantern-best-49': '100', 'lantern:set:knob_pace': 'x2', 'lantern:set:knob_drought': 'x3', 'lantern:set:knob_gale': 'g60', 'lantern:set:knob_oneheart': '1' };
  const page = await readFile(new URL('../experiments/lantern/index.html', import.meta.url), 'utf8');
  // The page counts night 50 at 100% as the 50th dawn (dawnsReached), and the beyond group opens there (beyondOpen).
  assert.match(page, /store\.get\(`lantern-best-\$\{NIGHTS\}`\), 0, 100\) >= 100 \? NIGHTS : 0/, 'dawnsReached counts night 50 beaten');
  assert.match(page, /const beyondOpen = \(\) => dawnsReached\(\) >= NIGHTS;/, 'the beyond group opens at the 50th dawn');
  const dawns = Number(save['lantern-best-50']) >= 100 ? 50 : Number(save['lantern-night']) - 1;
  assert.equal(dawns, 50);
  const opened = U.openedBetween(0, dawns);
  assert.ok(opened.some(r => r.kind === 'beyond' && r.id === 'hull') && opened.filter(r => r.kind === 'beyond').length === 20, 'the beyond group (round twenty-one added Roll wildness)');
  for (const m of M.MODS) assert.deepEqual(U.stepsOpen(m.id, M.codes(m.id), dawns), M.codes(m.id), `every step of ${m.id}`);
  for (const [id, k] of Object.entries(X.LOOKS)) assert.deepEqual(U.looksOpen(id, k.def, dawns), k.steps, `every step of ${id}`);
  // Saves never break: every code a knob had stays a valid value of its setting (index.html opts: knob_<id> takes Mods.allCodes).
  assert.match(page, /\[`knob_\$\{m\.id\}`, \{ values: Mods\.allCodes\(m\.id\)/);
  for (const [k, v] of Object.entries(save)) if (k.startsWith('lantern:set:knob_')) assert.ok(M.allCodes(k.slice(17)).includes(v), `${k}=${v} stays valid`);
  // One night short of beating 50 is not enough.
  assert.ok(!U.openedBetween(0, 49).some(r => r.kind === 'beyond'), 'dawn 49 opens no beyond knob');
});

test('nights past 50: rows exist for any safe integer, every number finite, pushed further along their curves, never past a cap', () => {
  const keys = ['pace', 'spacing', 'narrow', 'swing', 'ice', 'ember', 'burn'];
  let prev = NIGHT_TABLE[50];
  for (const n of [51, 52, 55, 60, 75, 100, 150, 250, 500, 1000, 5000, 1e5, 1e9, Number.MAX_SAFE_INTEGER]) {
    const r = nightAt(n);
    assert.equal(r.n, n);
    for (const k of keys) {
      assert.ok(Number.isFinite(r[k]), `night ${n} ${k} is finite`);
      assert.ok(r[k] >= prev[k] - 1e-12, `night ${n} ${k} ${r[k]} is at least the night before's ${prev[k]}`);
    }
    assert.ok(r.pace <= 2.6 + 1e-12, `night ${n} pace ${r.pace} under the cap`);
    assert.ok(Number.isFinite(r.grade) && r.grade >= prev.grade - 1e-12, `night ${n} grade`);
    prev = r;
  }
  assert.equal(nightAt(0), null); assert.equal(nightAt(1.5), null); assert.equal(nightAt(2 ** 60), null);
  near(nightAt(51).pace, nightAt(51).pace, 'the same row twice');
  // The sim builds and steps a night far past 50 without a NaN.
  const s = S.create(7, 100000, false, [], {});
  for (let i = 0; i < 600 && !s.over; i++) { s.input = 0; S.step(s, 0.5); }
  assert.ok(Number.isFinite(s.x) && Number.isFinite(s.y) && Number.isFinite(s.light), 'night 100000 steps');
});

test('knobs for knobs: identity at their defaults, halves between steps, links up to base 36, the reward between its floor and ceiling', () => {
  assert.deepEqual({ ...M.meta() }, { ...M.META_DEF }, 'the defaults');
  for (const m of M.MODS) {
    const wire = M.wireOf(m.id);
    assert.ok(wire.length <= 36, `${m.id} has ${wire.length} codes on the wire`);
    assert.deepEqual([...wire].sort(), [...M.allCodes(m.id)].sort(), `${m.id}: the wire holds each code once`);
    for (const code of M.allCodes(m.id)) {
      if (M.grantOf(m.id, code)) continue;
      assert.equal(M.runValue(m.id, code), M.valueOf(m.id, code), `${m.id}:${code} plays its own value at the defaults`);
      if (code !== m.def) assert.deepEqual(M.unknobs(M.knobs({ [m.id]: code })), { [m.id]: code }, `${m.id}:${code} round trip`);
    }
    for (const h of M.fineOf(m.id)) {
      const [a, b] = M.halfOf(m.id, h), va = M.valueOf(m.id, a), vb = M.valueOf(m.id, b);
      near(M.valueOf(m.id, h), va > 0 && vb > 0 ? Math.sqrt(va * vb) : (va + vb) / 2, `${m.id}:${h} value`);
      near(M.price(m.id, h), Math.round(100 * Math.sqrt(M.price(m.id, a) * M.price(m.id, b))) / 100, `${m.id}:${h} price`);
    }
  }
  // Pushed to the ends: every value a pushed knob plays is finite, and a stack pays between the floor and the ceiling.
  try {
    M.setMeta({ reach: 3, fine: true, floor: 0.01, cap: 100 });
    for (const m of M.MODS) for (const code of M.allCodes(m.id)) { const v = M.runValue(m.id, code); assert.ok(typeof v !== 'number' || Number.isFinite(v), `${m.id}:${code} at reach 3`); }
    const big = { pace: 'x3', drought: 'x0.1', moonless: 'x0.1', flame: 'x0.25', oneheart: '1', gale: 'g100' };
    assert.ok(M.reward(big) <= 100 && M.reward(big) >= 0.01, `reward ${M.reward(big)}`);
    assert.ok(M.ladder('pace').length > M.codes('pace').length, 'Finer steps adds halves to the ladder');
    M.setMeta({ reach: 99, floor: -5, cap: 1e9 });
    assert.deepEqual({ ...M.meta() }, { reach: 4, fine: false, floor: -1, cap: 1e6 }, 'setMeta clamps what it is given');
  } finally { M.setMeta(M.META_DEF); }
  assert.deepEqual({ ...M.meta() }, { ...M.META_DEF });
});

test('page knobs: a valid default, a name and a rule in both languages, a name for each named step; looks never import the sim', async () => {
  for (const [id, k] of Object.entries(X.ALL)) {
    assert.ok(k.steps.includes(k.def) && new Set(k.steps).size === k.steps.length, `${id} steps`);
    for (const l of ['en', 'tr']) {
      assert.ok(tables[l][`lk_${id}`] && tables[l][`lkw_${id}`], `${l} names ${id}`);
      for (const c of k.steps) if (!/^(off|on|x[0-9.]+|-?\d+(\.\d+)?|hue\d+)$/.test(c)) assert.ok(tables[l][`lks_${id}_${c}`], `${l} names ${id}:${c}`);
    }
  }
  for (const id of X.WEIRD) assert.ok(X.ALL[id], `${id} is a knob the reset puts back`);
  const src = await readFile(new URL('../experiments/lantern/extras.js', import.meta.url), 'utf8');
  assert.ok(!/^import /m.test(src), 'extras.js imports nothing: it cannot reach the river');
  assert.equal(X.filterOf('x1', 'x1'), ''); assert.equal(X.transformOf('x1'), ''); assert.equal(X.flipX('upside'), false); assert.equal(X.flipX('mirror'), true);
});

// D1 (a blind player: "Skittish ember darting is not visible"): an ember that has moved since it came within reach of the bow draws a
// streak from where it was and a chevron the way it goes, two strokes; one that has not moved draws nothing more. Looks only: draw.js keeps
// where each ember came in (a WeakMap), never in the river.
test('Skittish: a darting ember draws its streak and chevron; a still one does not', async () => {
  const { marks } = await import('../experiments/lantern/mods/draw.js?v=7');
  globalThis.OffscreenCanvas ??= class { getContext() { return new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true }); } };
  const strokes = r => { let n = 0; const g = new Proxy({}, { get: (o, k) => (k in o ? o[k] : (...a) => { if (k === 'stroke') n++; return k.startsWith('create') ? { addColorStop() {} } : undefined; }), set: (o, k, v) => { o[k] = v; return true; } }); marks(g, r, (x, y) => [x * 400, 800 - (y - r.s.y) * 400], 400, 1000, { bot: r.s.y - 0.3, top: r.s.y + 1.8, dpr: 2 }); return n; };
  const s = S.create(1, 12, false, [], {}), r = M.startRun(s, { skittish: 'd0.6' });
  const e = { x: s.x + 0.05, y: s.y + 0.1, kind: 'ember' }; s.embers = [e]; s.rocks = [];
  const still = strokes(r);
  assert.equal(strokes(r), still, 'an ember that has not moved draws no streak');
  e.x += 0.03;
  assert.equal(strokes(r), still + 2, 'a darting ember draws a streak and a chevron');
  const plain = M.startRun(S.create(1, 12, false, [], {}), {}); plain.s.embers = [e]; plain.s.rocks = [];
  assert.equal(strokes(plain), 0, 'no Skittish, no streak');
});

// Lantern round sixteen (2026-12-03): the modifier registry, the stacking formula, the night card against the sim it describes, and the
// dare link's round trip. Every test here fails on origin/main 706aebdc, where experiments/lantern/mods/ does not exist. Round
// seventeen made the modifiers knobs: an id alone now means its round-sixteen step (legacy), rewards come from mods/prices.js, and dare
// links write knobs= (old mods= links still decode). Each change is listed in NOTES "Round seventeen".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../experiments/lantern/sim.js?v=27';
import * as M from '../experiments/lantern/mods/index.js?v=7';

const story = (n, stats = {}) => S.create(1, n, false, [], stats);
const within = (got, want, tol, msg) => assert.ok(Math.abs(got - want) <= tol * Math.abs(want), `${msg}: measured ${got}, card ${want}`);

// Totals pass through Math.log, Math.exp and Math.pow (mods/index.js totalOf): compared within 1e-12, never strictly (CI is Linux x64).
const near = (a, b, what = 'total', tol = 1e-12) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b)), `${what}: ${a} against ${b}`);
test('registry: ids and bits are unique, each has a group, a priced legacy step, an English and Turkish name and rule', async () => {
  const { tables } = await import('../experiments/lantern/words.js?v=34');
  assert.ok(M.MODS.length >= 8, 'three old modes and at least five new ones');
  for (const id of ['tide', 'spark', 'duet']) assert.ok(M.byId[id], `${id} is a modifier`);
  assert.equal(new Set(M.MODS.map(m => m.id)).size, M.MODS.length);
  assert.equal(new Set(M.MODS.map(m => m.bit)).size, M.MODS.length);
  for (const m of M.MODS) {
    assert.ok(M.GROUPS.includes(m.group), `${m.id} group`);
    assert.ok(M.price(m.id, m.legacy) > 0 && M.price(m.id, m.legacy) <= M.CAP, `${m.id} reward ${M.price(m.id, m.legacy)}`);
    for (const l of ['en', 'tr']) { assert.ok(m.name[l]?.length > 1, `${m.id} name ${l}`); assert.ok(m.rule[l]?.length > 10 && !m.rule[l].includes('\n'), `${m.id} rule ${l}`); }
    for (const c of m.conflicts) assert.ok(M.byId[c]?.conflicts.includes(m.id), `${m.id} and ${c} conflict both ways`);
    for (const [key] of m.nums(story(10), M.valueOf(m.id, m.legacy))) for (const l of ['en', 'tr']) assert.ok(tables[l][key], `${l} has the word ${key} for ${m.id}`);
  }
  for (const key of ['modifiers', 'modsGroupHead', 'modsWhat', 'modsTotal', 'hudMods', 'pauseMods', 'resultMods', 'partMods', 'modSparkBtn', 'modSnag', 'duetHelp'])
    for (const l of ['en', 'tr']) assert.ok(tables[l][key], `${l} has ${key}`);
});

test('stacking: rewards multiply, are capped at CAP and rounded; conflicts are dropped; order does not matter', () => {
  assert.equal(M.reward([]), 1);
  near(M.reward(['tide']), M.price('tide', 'x1'));
  near(M.reward(['tide', 'gale']), Math.round(100 * M.price('tide', 'x1') * M.price('gale', 'g30')) / 100);
  assert.deepEqual(M.clean(['gale', 'tide', 'tide', 'nope']), ['tide', 'gale']);
  assert.ok(M.reward(M.MODS.map(m => m.id)) <= M.CAP);
  // Round nineteen: harder factors stack as a HARD-norm of their logarithms (mods/index.js totalOf), so three ×4 steps come to under ×25 (CAP).
  const three = M.reward({ drought: 'x0.25', pace: 'x0.5', flame: 'x0.33' });
  assert.ok(Math.abs(three - Math.round(100 * Math.exp(Math.log(4) * 3 ** (1 / M.HARD))) / 100) <= 1e-12 && three < M.CAP, `three ×4 steps: ×${three}`);
  try { M.setMeta({ cap: 10 }); near(M.reward({ drought: 'x0.25', pace: 'x0.5', flame: 'x0.33' }), 10, 'held at the ceiling'); } finally { M.setMeta({}); }
  assert.equal(M.clean(['spark', 'moonless']).length, 1);
  assert.equal(M.clean(['duet', 'ice']).length, 1);
  assert.ok(M.clash('spark', 'moonless') && !M.clash('tide', 'gale'));
});

test('an empty stack steps the sim exactly as before', () => {
  for (const n of [1, 10, 50]) {
    const a = story(n), b = story(n), r = M.startRun(b, []);
    for (let i = 0; i < 3000 && !a.over; i++) { const t = S.centre(a, a.y + 0.3); S.step(a, t); M.stepRun(r, t); }
    assert.equal(JSON.stringify({ ...b, q: 0, r: 0 }), JSON.stringify({ ...a, q: 0, r: 0 }), `night ${n}`);
  }
});

// The night card's numbers against the sim stepping the same night with the same stack.
function measured(n, ids, stats = {}) {
  const s = story(n, stats), r = M.startRun(s, ids), y0 = s.y, l0 = r.fuel ?? s.light; s.warm = 0;
  M.stepRun(r, s.x);
  return { speed: (s.y - y0) / S.DT, burn: (l0 - (r.fuel ?? s.light)) / S.DT, hearts: s.hearts };
}
test('the night card shows the speed, flame burn and hearts the sim uses, for each night and stack', () => {
  const stats = { calm: 2, wick: 3, hearts: 1 };
  for (const n of [3, 10, 25, 50]) for (const ids of [[], ['duet'], ['gale'], ['oneheart'], ['moonless'], ['duet', 'oneheart'], ['drought', 'restless']]) {
    const card = M.nightCard(n, ids, stats), got = measured(n, ids, stats);
    within(got.speed, card.speed[0], 0.005, `night ${n} ${ids} speed`);
    within(got.burn, card.burn, 0.005, `night ${n} ${ids} flame burn`);
    assert.equal(got.hearts, card.hearts, `night ${n} ${ids} hearts`);
  }
  // A perturbed card fails the same tolerance (the check can see a 2% error).
  const card = M.nightCard(10, ['duet'], stats), got = measured(10, ['duet'], stats);
  assert.ok(Math.abs(got.speed - card.speed[0] * 1.02) > 0.005 * card.speed[0]);
  assert.ok(Math.abs(got.burn - card.burn * 1.02) > 0.005 * card.burn);
  assert.equal(M.nightCard(10, ['spark']).flame, Infinity);
});

test('the night card\'s time to dawn matches an unkillable boat on nights 1 to 4', () => {
  for (const n of [1, 3]) for (const ids of [[], ['duet']]) {
    const s = story(n), r = M.startRun(s, ids);
    let t = 0; while (s.y < S.GOAL && t < 400) { s.hearts = 9; s.safe = 9; s.light = 1; if (r.fuel != null) r.fuel = 1; M.stepRun(r, S.centre(s, s.y + 0.3)); t += S.DT; }
    within(t, M.nightCard(n, ids).dawn, 0.01, `night ${n} ${ids} dawn`);
  }
});

test('the night card\'s embers and sight match the sim: Drought leaves about half the embers; Moonless lights 42% as far', () => {
  const count = ids => {
    let n = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const s = S.create(seed, 10, false, [], {}), r = M.startRun(s, ids), seen = new WeakSet();
      // Round eighteen-A: the flame is held too, so both runs ride the same stretch (a Drought run used to go dark early and count fewer).
      for (let i = 0; i < 2400 && !s.over; i++) { s.hearts = 9; s.safe = 9; s.light = 1; M.stepRun(r, S.centre(s, s.y + 0.3)); for (const e of s.embers) if (e.kind === 'ember' && !seen.has(e)) { seen.add(e); if (s.embers.includes(e)) n++; } }
    }
    return n;
  };
  const ratio = count(['drought']) / count([]);
  within(ratio, M.nightCard(10, ['drought']).embers, 0.2, 'drought embers');
  const s = story(10), r = M.startRun(s, ['moonless']);
  within(S.reach(s.light) / S.reach(r.fuel), M.nightCard(10, ['moonless']).sight, 0.001, 'moonless sight at a full flame');
  for (let i = 0; i < 60; i++) M.stepRun(r, s.x);
  assert.ok(Math.abs(s.light - 0.25 * r.fuel) < 1e-9 && r.fuel < 1, 'the lamp lights a quarter of the flame as it burns');
});

test('dare link: every stack survives encode/decode and linkMods/modsOf; junk decodes to nothing', () => {
  const ids = M.OLD;
  for (let mask = 0; mask < 2 ** ids.length; mask++) {
    const stack = M.clean(ids.filter((_, i) => mask >> i & 1));
    assert.deepEqual(M.clean(M.decode(M.encode(stack))), stack);
    const href = M.linkMods('https://example.test/lantern/?d=abc&lang=en', stack);
    assert.deepEqual(M.clean(M.modsOf(new URL(href).search)), stack);
    if (stack.length) assert.match(href, /[?&]knobs=[0-9a-z]+/); else assert.doesNotMatch(href, /mods=|knobs=/);
  }
  for (const junk of ['', 'ZZ', '-1', '1234567', '1.5', null]) assert.deepEqual(M.clean(M.decode(junk)), []);
  assert.deepEqual(M.clean(M.decode((2 ** 30).toString(36))), [], 'unknown bits are ignored');
});

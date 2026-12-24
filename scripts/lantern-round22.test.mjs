// Lantern round twenty-two (2026-12-05): Knob stretch extends ladders, labels without a multiplier, the Flame row, chips, the roll's
// actions and its save, the honest marks, the roll check on the run's own river (NOTES.md, "Round twenty-two"). Each test fails on
// origin/main 819fc2ac. scripts/lantern-round22.pins.json holds origin/main's ladders, written there with M.wireOf, codes, allCodes,
// valueOf, price, four ?knobs= links and four rewards: Knob stretch ×1 must keep every one of them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as M from '../experiments/lantern/mods/index.js?v=8';
import * as Sh from '../experiments/lantern/sheet.js?v=3';
import * as Roll from '../experiments/lantern/roll.js?v=2';
import { tables } from '../experiments/lantern/words.js?v=36';
import { GRACE_PASS } from '../experiments/lantern/sim.js?v=27';

const pins = JSON.parse(await readFile(new URL('./lantern-round22.pins.json', import.meta.url), 'utf8'));
const page = await readFile(new URL('../experiments/lantern/index.html', import.meta.url), 'utf8');
const phone = await readFile(new URL('../experiments/kit/check/phone.mjs', import.meta.url), 'utf8');
const REACH = [0.25, 0.5, 0.75, 1, 1.5, 2, 3];
const at = (meta, f) => { try { M.setMeta(meta); return f(); } finally { M.setMeta({}); } };
// A step's number for ordering: a number, or an object's first number (Wind: { gale }).
const num = v => (typeof v === 'number' ? v : Object.values(v ?? {}).find(q => typeof q === 'number'));
const tr = lang => (k, v = {}) => tables[lang][k].replace(/\{(\w+)\}/g, (_, n) => v[n]);

test('pins: at Knob stretch ×1 every value, price, step, link and reward is origin/main\'s', () => {
  M.setMeta({});
  for (const [id, k] of Object.entries(pins.knobs)) {
    assert.deepEqual(M.steps(id), k.codes, `${id}: the steps offered at ×1`);
    assert.deepEqual(M.codes(id), k.codes, `${id}: listed`);
    assert.deepEqual(M.wireOf(id).slice(0, k.wire.length), k.wire, `${id}: old link digits`);
    assert.deepEqual(M.allCodes(id).slice(0, k.all.length), k.all, `${id}: old codes first`);
    for (const c of k.all) {
      assert.deepEqual(M.valueOf(id, c), k.value[c], `${id}:${c} value`);
      assert.equal(M.price(id, c), k.price[c], `${id}:${c} price`);
    }
  }
  for (const [link, p] of Object.entries(pins.links)) assert.deepEqual(M.unknobs(link), p, `?knobs=${link}`);
  const picks = [{ pace: 'x2', flame: 'x0.5~x0.33' }, { drought: 'x0.25', gale: 'g60', ice: 's0.8' }, { hull: 'h1.5~h2', boulders: 'x0.6~x0.8', restless: '25~50' }, { tide: 'x3', moonless: 'x0.1', skittish: 'd1.2', oneheart: '1' }];
  assert.deepEqual(picks.map(p => M.reward(p)), pins.rewards);
});

test('1: stretch above ×1 adds steps past each end, one a side at ×1.5, two at ×2, three at ×3; under ×1 it drops end steps', () => {
  const extended = M.MODS.filter(m => M.extOf(m.id).length);
  assert.deepEqual(extended.map(m => m.id).sort(), ['boulders', 'drought', 'flame', 'gale', 'hull', 'ice', 'moonless', 'pace', 'skittish', 'tide']);
  for (const m of extended) {
    const ext = M.extOf(m.id), lo = ext.filter(e => e[2] === 'lo').length, hi = ext.filter(e => e[2] === 'hi').length, n = M.codes(m.id).length;
    for (const [r, tier] of [[1, 0], [1.5, 1], [2, 2], [3, 3]]) {
      const s = at({ reach: r }, () => M.steps(m.id));
      assert.equal(s.length, n + Math.min(tier, lo) + Math.min(tier, hi), `${m.id} at ×${r}`);
      for (const c of M.codes(m.id)) assert.ok(s.includes(c), `${m.id} keeps ${c} at ×${r}`);
    }
    // The added steps: each side's go on strictly past the listed end the way the listed steps go, and stay strictly inside the module's
    // bound (no two equal, none at the bound).
    const list = M.codes(m.id).filter(c => !M.grantOf(m.id, c)), v = c => num(M.valueOf(m.id, c)), [b0, b1] = m.bound;
    for (const [side, run] of [['lo', [list[1], list[0]]], ['hi', [list.at(-2), list.at(-1)]]]) {
      const seq = [...run, ...ext.filter(e => e[2] === side).map(e => e[0])].map(v);
      for (let i = 2; i < seq.length; i++) assert.ok(seq[1] > seq[0] ? seq[i] > seq[i - 1] : seq[i] < seq[i - 1], `${m.id} ${side}: ${seq.join(' ')}`);
    }
    for (const [c, v] of ext) assert.ok(num(v) > b0 && num(v) < b1, `${m.id}:${c} = ${num(v)} inside ${b0}..${b1}`);
    // Prices: away from ×1 on each side, the added steps go on the way the listed ones go (Finer steps' halves included).
    for (const fine of [false, true]) at({ reach: 3, fine }, () => {
      const list = M.ladder(m.id, M.steps(m.id)), raw = Object.fromEntries(list.map(c => [c, c === m.def ? 1 : M.price(m.id, c)]));
      for (const [chain, upP] of M.chains(m.id, list, raw, true)) {
        let prev = 1;
        for (const c of chain) { assert.ok(upP ? raw[c] > prev : raw[c] < prev, `${m.id}:${c} ×${raw[c]} after ×${prev}${fine ? ' (finer)' : ''}`); prev = raw[c]; }
      }
    });
    const wire = M.wireOf(m.id);
    assert.ok(wire.length <= 36, `${m.id}: ${wire.length} codes on the wire`);
    assert.deepEqual([...wire].sort(), [...M.allCodes(m.id)].sort(), `${m.id}: each code once on the wire`);
  }
  // Under ×1: one end step a side at ×0.75, two at ×0.5, three at ×0.25; never ×1.
  for (const [r, k] of [[0.75, 1], [0.5, 2], [0.25, 3]]) at({ reach: r }, () => {
    for (const m of M.MODS) {
      const s = M.steps(m.id);
      assert.ok(s.includes(m.def), `${m.id} keeps ×1 at ×${r}`);
      const n = M.codes(m.id).length;
      assert.ok(s.length <= n && s.length >= n - 2 * k, `${m.id} at ×${r}: ${s.length} of ${n}`);
      for (const c of M.codes(m.id)) if (M.grantOf(m.id, c)) assert.ok(s.includes(c), `${m.id} keeps the stat step ${c}`);
    }
    assert.equal(M.steps('drought').length, M.codes('drought').length - 2 * k, `Drought loses ${k} a side at ×${r}`);
  });
  // An added step a stretch no longer offers plays the furthest step still offered on its side; the save keeps its code.
  assert.equal(at({ reach: 1 }, () => M.openCode('pace', 'x4.5')), 'x3');
  assert.equal(at({ reach: 1.5 }, () => M.openCode('pace', 'x4.5')), 'x3.6');
  assert.equal(at({ reach: 3 }, () => M.openCode('pace', 'x4.5')), 'x4.5');
  for (const r of REACH) for (const c of M.codes('pace')) assert.equal(at({ reach: r }, () => M.openCode('pace', c)), c, `a listed step stays itself at ×${r}`);
  // A link carrying an added step decodes, at any stretch, and is played as it is (the page honours it for that run).
  for (const p of [{ pace: 'x4.5' }, { ice: 'sure4', gale: 'g140' }, { flame: 'x0.12', hull: 'h3.9', boulders: 'x0.22' }]) {
    const link = M.knobs(p);
    for (const r of [0.25, 1, 3]) assert.deepEqual(at({ reach: r }, () => M.unknobs(link)), M.pick(p), `?knobs=${link} at ×${r}`);
  }
  assert.ok(M.reward({ pace: 'x4.5' }) !== M.reward({ pace: 'x3' }), 'an added step has its own price');
});

test('2: no step reads as a name and a multiplier, at any stretch, Finer steps on or off, in English and Turkish', () => {
  const bad = /\p{L}\s*[×x]\s*[0-9]/u;
  for (const r of REACH) for (const fine of [false, true]) at({ reach: r, fine }, () => {
    for (const m of M.MODS) for (const c of M.ladder(m.id, M.steps(m.id))) for (const lang of ['en', 'tr']) {
      const name = Sh.stepName(M, m.id, c, lang, tr(lang)), chip = Sh.chipName(M, m.id, c, lang, tr(lang));
      // A half step reads as its two ends ("Sure+ to Sure"): each end is checked.
      for (const e of M.halfOf(m.id, c) ?? [c]) { const n = Sh.stepName(M, m.id, e, lang, tr(lang)); assert.doesNotMatch(n, bad, `${m.id}:${e} at ×${r} reads "${n}" (${lang})`); }
      assert.doesNotMatch(chip, bad, `${m.id}:${c} chip "${chip}" (${lang})`);
      assert.ok(name.length > 0 && chip.length <= name.length, `${m.id}:${c} chip no longer than the row`);
    }
  });
  const ice = c => Sh.stepName(M, 'ice', c, 'en', tr('en'));
  assert.deepEqual(['sure', 'sure2', 'sure3', 'sure4'].map(ice), ['Sure', 'Sure+', 'Sure++', 'Sure+++']);
  assert.deepEqual(['tame', 'tame2'].map(c => Sh.stepName(M, 'skittish', c, 'tr', tr('tr'))), ['Uysal', 'Uysal+']);
  assert.deepEqual(['tr', 'en'].map(l => Sh.stepName(M, 'restless', '40', l, tr(l))), ['%40', '40%'], 'a percent step in each language');
  assert.equal(Sh.sayPct('−6%', 'tr'), '−%6');
  assert.notEqual(Sh.stepName(M, 'skittish', 'x1', 'en', tr('en')), Sh.stepName(M, 'skittish', 'd0.3', 'en', tr('en')), 'Ember nerve: the default and d0.3 read differently');
  assert.equal(Sh.chipName(M, 'drought', 'x5.7~x5.4', 'en', tr('en')), '×5.7–5.4');
  assert.doesNotMatch(Sh.stepName.toString() + page, /realLabel/, 'no struck "listed" label');
});

test('3: the Flame row says why its price moved, in one sentence, in both languages; no second struck number', () => {
  for (const lang of ['en', 'tr']) for (const k of ['modsFlamePace', 'modsBoughtWhy']) assert.ok(tables[lang][k], `${k} in ${lang}`);
  for (const lang of ['en', 'tr']) assert.ok(tables[lang].modsFlamePace.includes('{x}') && tables[lang].modsFlamePace.includes('{y}'));
  assert.doesNotMatch(page, /document\.createElement\('s'\)/);
  assert.match(page, /Sheet\.button\('link'\)/, 'a link icon on a price another knob moved');
});

test('4: chips: the most extreme first, the rest behind +N, moved knobs always shown; tones and marks', () => {
  const items = [['a', 1.1], ['b', 0.5], ['c', 3], ['d', 0.9], ['e', 1.5], ['f', 0.25], ['g', 1.02]].map(([id, f]) => ({ id, code: id, f }));
  const { shown, rest } = Sh.chipsPlan(items, 4);
  assert.deepEqual(shown.map(i => i.id), ['f', 'c', 'b', 'e']); assert.deepEqual(rest.map(i => i.id), ['d', 'a', 'g']);
  assert.equal(Sh.chipsPlan(items.slice(0, 5), 4).rest.length, 0, 'one over the limit shows all (no "+1")');
  assert.ok(Sh.chipsPlan(items, 4, ['g']).shown.some(i => i.id === 'g'), 'a moved knob is never behind +N');
  assert.deepEqual([0.5, 1, 2].map(Sh.chipTone), ['easy', 'even', 'hard']);
  assert.equal(Sh.rollMark(-0.2, 30), 'burns'); assert.equal(Sh.rollMark(2, 4), 'long'); assert.equal(Sh.rollMark(2, 9), 'pays'); assert.equal(Sh.rollMark(NaN, 1), null);
  for (const lang of ['en', 'tr']) for (const k of ['mark_burns', 'mark_pays', 'mark_long', 'mark_sink', 'chipsMore', 'rollWhat', 'rollEasier', 'rollHarder', 'rollDawn', 'rollSank']) assert.ok(tables[lang][k], `${k} in ${lang}`);
  for (const id of ['link', 'burns', 'pays', 'long', 'sink', 'dawn', 'close']) assert.match(Sh.button(id), /^<svg /, `icon ${id}`);
  assert.doesNotMatch(page, /pauseMods/, 'the pause card shows chips, not the sentence');
});

test('6: the stats notice is gone from the shop and How it works, in both languages', () => {
  for (const lang of ['en', 'tr']) for (const k of ['statsHead', 'statsMoved', 'statsMovedKept', 'statsMovedGo']) assert.equal(tables[lang][k], undefined, `${k} in ${lang}`);
  assert.doesNotMatch(page, /statsToModes|statsMoved/);
  assert.doesNotMatch(tables.en.gotTap, /stats/i);
});

test('8: Slightly easier and Slightly harder move two or three knobs one step each, the total the asked way', () => {
  let a = 7; const rand = () => ((a = (a * 16807) % 2147483647) / 2147483647);
  const stepsOf = id => M.ladder(id, M.steps(id));
  const start = { pace: 'x2', flame: 'x0.5', ice: 's0.8', drought: 'x0.5', boulders: 'x1.5', gale: 'g45' };
  for (let k = 0; k < 40; k++) for (const dir of [-1, 1]) {
    const { pick, moved } = M.nudge(start, dir, stepsOf, rand);
    assert.ok(moved.length >= 2 && moved.length <= 3, `${moved.length} moved`);
    for (const id of moved) assert.equal(Math.abs(stepsOf(id).indexOf(pick[id]) - stepsOf(id).indexOf(start[id])), 1, `${id} one step`);
    for (const id of moved) assert.ok(id in pick, `${id} stays in the roll, so its chip can light`);
    for (const id of Object.keys(start)) if (!moved.includes(id)) assert.equal(pick[id], start[id]);
    assert.ok(dir < 0 ? M.reward(pick) < M.reward(start) : M.reward(pick) > M.reward(start), `the total goes ${dir < 0 ? 'down' : 'up'}`);
  }
  // A knob one step from its default never steps onto it (the roll would lose that knob and the card its lit chip).
  for (const dir of [-1, 1]) for (let k = 0; k < 20; k++) {
    const near = { pace: 'x1.25', drought: 'x0.75', gale: 'g45', ice: 's0.8' }, { pick, moved } = M.nudge(near, dir, stepsOf, rand);
    for (const id of moved) assert.ok(id in pick, `${id} stepped onto its default (${dir})`);
  }
  // Random rolls, the total the card shows on night 50: whenever a knob moves, that total moves the asked way. A knob priced ×1 beside
  // another (Drought beside Spark) can step harder on its own price and leave the total where it was; the phone check met ×-0.08 twice.
  const worth = q => M.reward(q, null, 50);
  for (let k = 0; k < 400; k++) {
    const r = M.rollPick(stepsOf, rand);
    for (const dir of [-1, 1]) {
      const { pick, moved } = M.nudge(r, dir, stepsOf, rand, [], worth);
      if (moved.length) assert.ok(dir < 0 ? worth(pick) < worth(r) : worth(pick) > worth(r), `${M.knobs(r)} ${dir}: ×${worth(r)} to ×${worth(pick)} (${moved})`);
    }
  }
  // The kept roll: its own save key, cleared on a new roll and at dawn, asserted by the phone check.
  assert.match(page, /const ROLL_KEY = 'lantern-roll';/);
  assert.match(phone, /lantern-roll/);
  for (const k of ['rollNew', 'rollSame', 'keepRoll']) assert.ok(tables.tr[k]);
});

test('A: the roll check rides the run\'s own river; a roll that lasts on the gentle river can fail on the classic one; an idle boat must live 1.5 s', () => {
  const classic = { gentle: false, pass: true, grace: 2.6 };
  const pick = { ice: 's0.8', gale: 'g60' };
  const gentle = Roll.times(1, 10, pick, undefined), hard = Roll.times(1, 10, pick, undefined, classic);
  assert.ok(gentle.every(t => t >= Roll.CHECK_S), `gentle ${gentle}`);
  assert.ok(hard[0] < Roll.CHECK_S, `classic ${hard}`);
  assert.deepEqual(Roll.RULE_DEF, { gentle: true, pass: true, grace: GRACE_PASS, stats: {}, reborn: 0 });
  assert.equal(Roll.IDLE_S, 1.5);
  assert.ok(Roll.idles(1, 10, {}, Roll.IDLE_S) >= Roll.IDLE_S, 'the plain river lets an unsteered boat live 1.5 s');
  // A roll under the classic rule comes back checked against it.
  let a = 3; const rand = () => ((a = (a * 48271) % 2147483647) / 2147483647);
  const r = Roll.rollNight(1, 10, id => M.codes(id), rand, 'wild', undefined, null, classic);
  assert.ok(r.idle >= Roll.IDLE_S || r.tries === Roll.TRIES, `idle ${r.idle}`);
  if (r.tries < Roll.TRIES) assert.ok(r.times[0] >= Roll.CHECK_S, `checked on the classic river: ${r.times}`);
  assert.match(page, /rollRule\(\)/, 'the page passes the run\'s rule');
});

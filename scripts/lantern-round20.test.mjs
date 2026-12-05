// Round twenty (experiments/lantern/NOTES.md, "Round twenty"): the Modifiers sheet as icons, sliders and a total. These hold the parts
// that are not the page: the Theme knob's rows and prices, the saved setups' bounds, the total's heat, and that a dare link carries no
// theme. The page itself is held by the phone check "lantern round twenty".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as M from '../experiments/lantern/mods/index.js?v=8';
import * as X from '../experiments/lantern/extras.js?v=4';
import * as U from '../experiments/lantern/unlocks.js?v=4';
import * as Sh from '../experiments/lantern/sheet.js?v=3';
import { tables } from '../experiments/lantern/words.js?v=35';

const page = await readFile(new URL('../experiments/lantern/index.html', import.meta.url), 'utf8');
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-12, `${what}: ${a} vs ${b}`);

test('the Theme knob: six themes beyond Plain, each a set of open looks that pays ×1 and changes no run', () => {
  const steps = X.THEMES.theme.steps;
  assert.equal(X.THEMES.theme.def, 'plain'); assert.equal(steps[0], 'plain');
  assert.ok(steps.length - 1 >= 4, 'at least four themes beyond the default');
  assert.deepEqual(Object.keys(X.THEME), steps, 'every step has a theme');
  assert.equal(M.byId.theme, undefined, 'the theme is no modifier, so it has no price but ×1');
  assert.equal(X.BEYOND.theme, undefined, 'and no beyond kind (the sheet shows ×1 for every page knob that is not a run knob)');
  const run = Object.entries(X.BEYOND).filter(([, k]) => k.kind === 'run').map(([id]) => id);
  for (const [name, th] of Object.entries(X.THEME)) {
    for (const [id, code] of Object.entries(th.looks)) {
      assert.ok(X.ALL[id] && id !== 'theme', `${name}: ${id} is a look`);
      assert.ok(X.ALL[id].steps.includes(code) && code !== X.ALL[id].def, `${name}: ${id} ${code} is one of its steps, away from its default`);
      assert.ok(!run.includes(id), `${name}: ${id} changes no run, so the price stays as it was`);
    }
    // Readable: a theme never turns, inverts or outlines the river or the menu, and pixels stay at ×4 or finer.
    for (const id of ['flip', 'menuflip', 'colour', 'wire', 'giant', 'tiles', 'title']) assert.equal(th.looks[id], undefined, `${name} leaves ${id} alone`);
    assert.ok(!th.looks.pixel || th.looks.pixel === 'x4', `${name}: pixels at most ×4`);
    for (const l of ['en', 'tr']) assert.ok(tables[l][`lks_theme_${name}`], `the name of ${name} in ${l}`);
  }
});

test('a look set by hand wins over the theme; the theme fills only looks at their default', () => {
  assert.equal(X.themed('palette', 'x1', 'neon'), 'neon');
  assert.equal(X.themed('palette', 'moss', 'neon'), 'moss');
  assert.equal(X.themed('palette', 'x1', 'plain'), 'x1');
  assert.equal(X.themed('stars', X.ALL.stars.def, 'neon'), X.ALL.stars.def, 'a look the theme does not name stays');
  assert.match(page, /if \(id !== 'theme'\) V\[id\] = Extras\.themed\(id, V\[id\], V\.theme\);/, 'looksApply fills V from the theme, never a setting');
  assert.doesNotMatch(page, /opts\.set\(`look_\$\{id\}`, Extras\.THEME/, 'a theme writes no look');
});

test('theme unlock rows: on dawns that already open something, never a reserved dawn, after every look they use', () => {
  const rows = U.UNLOCKS.filter(r => r.kind === 'theme');
  assert.deepEqual(rows.flatMap(r => r.steps).sort(), X.THEMES.theme.steps.filter(s => s !== 'plain').sort(), 'each theme opens once');
  assert.deepEqual(U.reserved(), [15, 19, 21, 23, 27, 31, 34, 37, 40, 42, 43, 46, 48], 'the thirteen reserved dawns stay empty');
  const others = new Set(U.UNLOCKS.filter(r => r.kind !== 'theme' && r.kind !== 'reserved').map(r => r.at));
  for (const r of rows) {
    assert.ok(others.has(r.at), `dawn ${r.at} already opened something`);
    for (const name of r.steps) for (const [id, code] of Object.entries(X.THEME[name].looks)) {
      const open = X.BEYOND[id] ? r.at >= 50 : U.looksOpen(id, X.ALL[id].def, r.at).includes(code);
      assert.ok(open, `${name} at dawn ${r.at}: ${id} ${code} is open by then`);
    }
  }
  assert.deepEqual(U.looksOpen('theme', 'plain', 12), [], 'no theme before dawn 13');
  assert.deepEqual(U.looksOpen('theme', 'plain', 13), ['plain', 'hearth']);
  assert.deepEqual(U.looksOpen('theme', 'plain', 50), X.THEMES.theme.steps);
  assert.ok(U.KINDS.includes('theme'));
});

test('saved setups (lantern-presets): four slots, each a ?knobs= string and its total; anything else reads as empty', () => {
  assert.equal(Sh.PRESETS, 4);
  for (const junk of [null, '', 'x', '{}', '7', '[1,2]', '[{"k":"!!","x":2}]', '[{"k":"3483"}]'.replace('3483', '348'), JSON.stringify(Array(40).fill({ k: '3483', x: 2 }))]) {
    const v = Sh.presetsOf(junk); assert.equal(v.length, 4, `four slots from ${junk}`);
    assert.ok(v.every(e => e === null || (typeof e.k === 'string' && Number.isFinite(e.x))), `each slot is empty or whole (${junk})`);
  }
  const p = M.pick({ gale: 'g45', ice: 's0.4' }), k = M.knobs(p);
  let raw = JSON.stringify(Sh.presetPut(null, 1, k, M.reward(p)));
  assert.deepEqual(Sh.presetsOf(raw)[1], { k, x: Math.round(100 * M.reward(p)) / 100 });
  assert.deepEqual(M.unknobs(Sh.presetsOf(raw)[1].k), p, 'a slot reads back as the same pick');
  for (const bad of [-1, 4, 1.5, '1']) assert.deepEqual(Sh.presetPut(raw, bad, k, 2), Sh.presetsOf(raw), `slot ${bad} is refused`);
  raw = JSON.stringify(Sh.presetPut(raw, 1, '!!', 2)); assert.equal(Sh.presetsOf(raw)[1], null, 'a bad string empties the slot');
  // The largest setup: every knob at a step away from its default, in every slot.
  const all = Object.fromEntries(M.MODS.map(m => [m.id, M.codes(m.id).find(c => c !== m.def)]));
  let full = null; for (let i = 0; i < 4; i++) full = Sh.presetPut(full, i, M.knobs(all), 25);
  assert.ok(JSON.stringify(full).length < 400, `the key stays small (${JSON.stringify(full).length} characters)`);
  assert.match(page, /const SHUT_KEY = 'lantern-mods-shut', PRESET_KEY = 'lantern-presets';/);
});

test('a dare link carries no theme and no page convenience: only the modifiers ride in ?knobs=', () => {
  assert.equal(M.MODS.some(m => ['theme', 'modLayout'].includes(m.id)), false);
  const p = M.pick({ gale: 'g45', spark: 'on' }), k = M.knobs(p);
  assert.deepEqual(Object.keys(M.unknobs(k)).sort(), Object.keys(p).sort());
  assert.match(page, /const dareUrlFor = \(seed, pts, extra, p = s\.pick \?\? \{\}\) => Mods\.linkMods\(/, 'the link is built from the run pick alone');
  // Old links still decode.
  assert.deepEqual(M.unknobs('3483'), { gale: 'g45', ice: 's0.4' });
});

test('the total: cool under ×1 (the burn range under ×0.2), warm above, dangerous from ×5, wild from ×10; the gauge in its thirds', () => {
  const cases = [[-0.1, 'burn'], [0, 'burn'], [0.19, 'burn'], [0.2, 'cool'], [0.9, 'cool'], [1, 'even'], [1.5, 'warm'], [2, 'hot'], [4.99, 'hot'], [5, 'danger'], [9.9, 'danger'], [10, 'wild'], [25, 'wild'], [Infinity, 'wild']];
  for (const [x, h] of cases) assert.equal(Sh.heat(x, M.EASE), h, `×${x}`);
  const g = x => Sh.gaugeAt(x, { floor: M.FLOOR, ease: M.EASE, cap: M.CAP });
  near(g(M.FLOOR), 0, 'the floor'); near(g(M.EASE), 0.12, 'the burn range ends'); near(g(1), 0.4, '×1'); near(g(M.CAP), 1, 'the cap');
  let last = -1; for (let x = -0.1; x <= 25; x += 0.05) { const v = g(x); assert.ok(v >= last - 1e-12 && v >= 0 && v <= 1, `rises at ×${x}`); last = v; }
  assert.deepEqual(Sh.rollBand(1), [0.7, 2.5]); assert.deepEqual(Sh.rollBand(2), [0.7, 2.5]);
  assert.deepEqual(Sh.rollBand(6), [4.44, 8.1], 'a high total rolls near itself');
  assert.deepEqual(Sh.rollBand(0.1), [0.7, 2.5]);
});

test('every knob has its own icon, and every new word is in English and Turkish', () => {
  for (const id of [...M.MODS.map(m => m.id), ...Object.keys(X.ALL)]) assert.ok(Sh.hasIcon(id), `an icon for ${id}`);
  for (const id of ['dice', 'save', 'list', 'tiles', 'clear', 'undo', 'help', 'weird', 'chevron', 'close']) assert.match(Sh.button(id), /^<svg [^>]*aria-hidden="true"/, `the ${id} button`);
  assert.doesNotMatch(Object.values({ a: Sh.icon('tide') }).join(), /[\u{1F300}-\u{1FAFF}]/u, 'no emoji');
  const keys = ['modsLine', 'modsHelp', 'modsAbout', 'modsInfoClose', 'modsPresets', 'presetSave', 'presetLoad', 'presetEmpty', 'modsLayoutList', 'modsLayoutTiles', 'modsClearAll', 'modsUndo', 'modLockedShort', 'modGroup_theme', 'lk_theme', 'lkw_theme'];
  for (const l of ['en', 'tr']) for (const k of keys) assert.ok(tables[l][k], `${k} in ${l}`);
  // Round twenty-two: the page's stepName is sheet.js stepName now (changed on purpose).
  assert.equal(Sh.stepName(M, 'tide', 'off', 'tr', k => tables.tr[k]), tables.tr.optOff, 'a ladder that starts at off (Tide) names it in the player\'s language');
  for (const k of keys) for (const v of ['{n}', '{x}', '{name}']) assert.equal(tables.en[k].includes(v), tables.tr[k].includes(v), `${k}: the same blanks in both`);
});

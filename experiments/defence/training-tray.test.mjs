import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { textOf } from '../kit/i18n.js';
import { act, ALL_KINDS, COST, GUARD, newRun } from './sim.js';
import { createTraining } from './training.js';
import { tables } from './words.js';

const source = readFileSync(new URL('./main.js', import.meta.url), 'utf8');
const labels = source.slice(source.indexOf('function trainingLabels()'), source.indexOf("$('trainingSkip').addEventListener"));
const trayStart = source.indexOf("for (const k of ALL_KINDS) $('p_' + k).addEventListener");
const tray = source.slice(trayStart, source.indexOf("for (const [id, br] of [['p_grow'", trayStart));

function setup(lang, kind, confirming = true) {
  // Helper is offered later in the campaign. Use the Gut prompt with a field where that purchase is available.
  const lesson = createTraining().prompt(newRun(), 0), s = newRun(1, {}, kind === 'help' ? 'skin' : 'gut');
  s.prot = 10;
  const elements = new Map();
  function $(id) {
    if (!elements.has(id)) {
      const classes = new Set();
      elements.set(id, { classList: { add: c => classes.add(c), remove: c => classes.delete(c), toggle() {}, contains: c => classes.has(c) }, addEventListener(type, fn) { this[type] = fn; } });
    }
    return elements.get(id);
  }
  const t = (key, vars = {}) => textOf(tables, lang, key).replace(/\{(\w+)\}/g, (_, name) => vars[name]);
  const noop = () => {};
  const trainingLabels = runInNewContext(`${labels}\n${tray}\ntrainingLabels`, {
    $, lesson, s, sel: lesson.action.n, pending: null, trainingTarget: null, trainingText: '', previewRead: false,
    document: { body: $('body') }, t, GUARD, ALL_KINDS, COST, lastHud: '', twoTap: () => confirming,
    playing: () => true, rec: { event: noop }, voice: {}, fx: noop, meet: noop, bump: noop, pump: noop, act, callBonus: noop,
  });
  return { trainingLabels, $, t, s, n: lesson.action.n };
}

for (const lang of ['en', 'tr']) test(`training confirms the selected cell kind in ${lang}`, () => {
  for (const kind of ALL_KINDS) {
    const { s, n, $, t, trainingLabels } = setup(lang, kind);
    const label = t('open_' + kind), button = $('p_' + kind);
    trainingLabels();
    assert.match($('trainingText').textContent, /preview|önizleme/i);
    button.click(); trainingLabels();
    assert.equal(s.pools[n], null);
    assert.equal(s.prot, 10);
    assert.ok($('trainingText').textContent.includes(label));
    assert.match($('trainingText').textContent, /selected|seçildi/i);
    assert.match($('trainingText').textContent, /again|bir daha/i);
    assert.ok(button.classList.contains('trainingTarget'));
    button.click();
    assert.equal(s.pools[n]?.kind, kind);
    assert.equal(s.prot, 10 - COST[kind]);
  }
});

test('an unaffordable training preview names the missing protein', () => {
  const { $, s, n, trainingLabels } = setup('en', 'mark');
  s.prot = 3;
  $('p_mark').click(); trainingLabels();
  assert.match($('trainingText').textContent, /Markers.*2 more protein/);
  $('p_mark').click();
  assert.equal(s.pools[n], null);
  s.prot = 5; trainingLabels();
  assert.match($('trainingText').textContent, /again/);
});

test('previewing a different kind moves the confirmation and highlight', () => {
  const { $, s, n, trainingLabels } = setup('en', 'eat');
  $('p_eat').click(); trainingLabels();
  $('p_rush').click(); trainingLabels();
  assert.match($('trainingText').textContent, /selected Rushers.*again/);
  assert.ok(!$('p_eat').classList.contains('trainingTarget'));
  assert.ok($('p_rush').classList.contains('trainingTarget'));
  assert.equal(s.pools[n], null);
});

test('the direct purchase setting still opens a pool on the first tap', () => {
  const { $, s, n } = setup('en', 'rush', false);
  $('p_rush').click();
  assert.equal(s.pools[n]?.kind, 'rush');
});

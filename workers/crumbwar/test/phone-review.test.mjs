import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { addAnt, addFood, createWorld, step } from '../src/sim.mjs';
import { think } from '../src/bots.mjs';

test('home controls wrap, mode cards stack on phones and previews honor reduced motion', () => {
  const css = readFileSync(new URL('../public/crumbwar/style.css', import.meta.url), 'utf8');
  const controls = css.match(/\.home-header,\s*\.home-toolbar,\s*\.home-layout,\s*\.mode-tabs\s*\{([^}]+)\}/)?.[1];
  assert.match(controls, /flex-wrap:\s*wrap\b/);
  assert.match(css, /\.mode-grid\s*\{[^}]*grid-template-columns:\s*repeat\(3,/);
  const phone = css.match(/@media\s*\(max-width:\s*(\d+)px\)\s*\{([^@]+?\.mode-grid\s*\{[^}]+)\}/g);
  assert.ok(phone?.some(block => {
    const width = Number(block.match(/max-width:\s*(\d+)/)[1]);
    return width >= 390 && width < 1280 && /\.mode-grid\s*\{[^}]*grid-template-columns:\s*1fr/.test(block);
  }));
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[^}]*\.scene i\s*\{[^}]*animation:\s*none/);
});

function feastChoice(dx, dy, food, { hunter = 40, other = 25, tick = 20 } = {}) {
  const w = createWorld(73, 'feast');
  const a = addAnt(w, 0, true, 1, 2);
  Object.assign(a, { x: 800, y: 800, mass: hunter, protectUntil: 0 });
  if (food) addFood(w, a.x + dx, a.y + dy, 1);
  else {
    const prey = addAnt(w, 0, false, 3, 4);
    Object.assign(prey, { x: a.x + dx, y: a.y + dy, mass: other, protectUntil: 0 });
  }
  step(w); // Publish ant positions to the spatial index.
  w.tick = tick;
  w.rand = () => .5;
  think(w, a);
  return a;
}

test('Feast hunters see prey along the long phone axis and stop at the short edge', () => {
  assert.equal(feastChoice(0, 300, false).sprint, true);
  assert.equal(feastChoice(254, 0, false).sprint, true);
  assert.equal(feastChoice(255, 0, false).sprint, false);
});

test('Feast foragers cannot aim at food outside the reference phone view', () => {
  assert.equal(feastChoice(0, 300, true).angle, 64);
  assert.equal(feastChoice(255, 0, true).angle, 32, 'search toward the centre');
});

test('Feast bots classify rounded sizes as the phone does', () => {
  // Both targets display size 25. Neither one is a certain meal for a size-32 hunter.
  for (const other of [25.1, 25.9]) {
    assert.equal(feastChoice(150, 0, false, { hunter: 32, other }).sprint, false);
  }
  // At the preferred small-prey boundary, both display 20 and both qualify.
  for (const other of [20.1, 20.9]) {
    assert.equal(feastChoice(150, 0, false, { hunter: 41, other }).sprint, true);
  }
});

test('a Feast bot keeps moving through its rest interval while prey is in sight', () => {
  const a = feastChoice(150, 0, false, { tick: 120 });
  assert.deepEqual([a.sprint, a.move], [true, true]);
});

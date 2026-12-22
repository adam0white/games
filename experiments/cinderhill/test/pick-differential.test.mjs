import assert from 'node:assert/strict';
import test from 'node:test';
import { pose, project, unproject } from '../game/camera.js';
import { hitTest } from '../game/pick.js';
import { FOOD, Sim } from '../war/sim.js';
import { originalPick } from './fixtures/original-pick.mjs';

const scenarios = [
  // name, mission, low camera, extra pointer and keyboard probes from the review
  ['door', 'larder', 123.5, 56.5, 20, [195, 331], [123, 34]],
  ['west', 'larder', 36.5, 56.5, 20, [195, 331], [36, 34]],
  ['beetle', 'hunt', 80.5, 50, 44, [150, 302], [80, 38]],
  ['hidden', 'hunt', 80.5, 50, 44, [150, 302], [78, 36]],
  ['prize', 'hunt', 80.5, 38.5, 20, [155, 422], [78, 38]],
  ['stone', 'crossing', 68.5, 18.5, 20, [195, 422], [68, 18]],
  ['carcass', 'hunt', 80.5, 50, 44, [150, 302], [78, 38]],
  ['ford', 'crossing', 79.5, 28.5, 20, [195, 394], [79, 23]],
  ['disc', 'crossing', 79.5, 28.5, 20, [195, 394], [79, 23]],
  ['wide', 'crossing', 79.5, 28.5, 4, [195, 416], [79, 23]],
];

// Fixed probes and viewport grid, per seat. Each row lists screen y, screen x values,
// heap cell, and whether Forage also missed it. All rows are Raid misses.
const hunt = [
  [238, [195], 80, 20, true],
  [462, [45, 75, 105, 135, 165, 195, 225], 79, 56, true],
  [494, [15, 45, 75, 105, 135, 165, 195, 225, 255], 79, 56, true],
  [526, [15, 45, 75, 105, 135, 165, 195, 225, 255], 79, 56],
  [558, [15, 45, 75, 165, 195, 225, 255, 285], 79, 56],
  [590, [15, 45, 75, 105, 135, 165, 195, 225, 255, 285], 79, 56],
  [622, [15, 45, 75, 105, 135, 165, 195, 225, 255], 79, 56],
  [654, [15, 45, 75, 105, 135, 165, 195, 225], 79, 56],
];
const ford = [[394, [195], 79, 28, true], [398, [165, 195, 225], 79, 28, true]];
const raised = {
  door: [[302, [375], 139, 22], [334, [15], 109, 34], [366, [345], 132, 49, true]],
  west: [[302, [15], 20, 22], [334, [375], 50, 34], [366, [45], 27, 49, true]],
  beetle: hunt,
  hidden: [[302, [135], 78, 36, true]],
  prize: [[422, [140], 78, 38], [398, [165, 195, 225], 80, 38, true], [430, [165, 195, 225], 80, 38]],
  stone: [],
  carcass: [...hunt, [270, [195], 80, 20], [302, [135, 150, 165], 78, 38, true],
    [302, [195, 225, 255], 80, 38, true], [334, [165, 195, 225], 80, 38]],
  ford: [...ford, [430, [165, 195, 225], 79, 28]],
  disc: ford,
  wide: [[416, [195], 79, 28, true], [430, [315], 109, 34], [494, [315], 101, 70], [526, [195], 80, 84]],
};

// Additional grid misses per seat, by heap cell [Raid, Forage].
const denseRaised = {
  beetle: { '80,20': [108, 161] },
  hidden: { '78,36': [73, 101] },
  prize: { '78,38': [205, 20], '80,38': [1051, 496] },
  carcass: { '78,38': [594, 286], '80,38': [1480, 951], '80,20': [333, 161] },
};

function targets(sim, seat, cam, view) {
  const cell = c => ({ x: c % sim.L.sw, y: Math.floor(c / sim.L.sw) });
  const foe = cell(sim.door[1 - seat]);
  const door = { x: foe.x + 0.5, y: foe.y + 0.5 };
  const beetle = sim.beast[0] > 0 ? cell(sim.beast[1]) : null;
  if (beetle) {
    // The overlay's abdomen extends beyond the old raid radius at zoom 44.
    const x = beetle.x + 0.5, y = beetle.y + 0.5;
    const p = project(view, x, y, 0.6), q = project(view, x, y + 1, 0.6);
    const u = 1.7 * p.s, v = 1.7 * Math.hypot(q.x - p.x, q.y - p.y);
    beetle.body = [[-0.25, 1.15, 0.85], [-0.3, 0.95, 0.66], [0.95, 0.5, 0.5]]
      .map(([dx, a, b]) => ({ x: p.x + dx * u, y: p.y, a: a * u, b: b * v }));
  }
  const piles = [];
  for (const [slot, amount] of sim.pileAmount.entries()) {
    if (!amount) continue;
    const c = sim.pileCell[slot], { x, y } = cell(c);
    piles.push({ slot, amount, x, y, fallen: sim.fallen && c === sim.beast[1], d: (x - cam.x) ** 2 + (y - cam.y) ** 2 });
  }
  return { door, beetle, terrain: sim, garden: true, piles: piles.sort((a, b) => a.d - b.d) };
}

// For the dense grids, derive the visible Garden pixels independently of pick.js.
// Minimize distance to the heap centre along the ray above garden.js's cut plane.
function visibleHeap(scene, view, x, y) {
  if (scene.beetle?.body.some(p => Math.hypot((x - p.x) / p.a, (y - p.y) / p.b) <= 1)) return null;
  const ground = unproject(view, x, y, scene.terrain, true, 0);
  const vx = (view.ex - ground.x) / view.ez, vy = (view.ey - ground.y) / view.ez;
  let heap = null;
  for (const p of scene.piles.slice(0, 16)) {
    const dx = ground.x - p.x - 0.5, dy = ground.y - p.y - 0.5;
    const r = 0.95 + 1.65 * Math.sqrt(p.amount / 120);
    const h = Math.max(-0.04 * 0.85 * r, -(dx * vx + dy * vy) / (vx * vx + vy * vy + 1 / 0.85 ** 2));
    if (Math.hypot(dx + vx * h, dy + vy * h, h / 0.85) < r) heap = { type: 'food', x: p.x, y: p.y };
  }
  return heap;
}

// Cover the body and adjacent food in every view, including the terrain
// boundary two cells from the carcass. Clip the grid to the viewport.
function creatureGrid(scene, view, compare) {
  const body = scene.beetle ?? scene.piles.find(p => p.fallen);
  if (!body) return;
  const p = project(view, body.x + 0.5, body.y + 0.5, 0.6);
  const dx = Math.ceil(3.5 * p.s), dy = Math.ceil(2 * p.s);
  const cx = Math.round(p.x), cy = Math.round(p.y);
  for (let x = Math.max(0, cx - dx); x <= Math.min(view.width - 1, cx + dx); x += 2) {
    for (let y = Math.max(0, cy - dy); y <= Math.min(view.height - 1, cy + dy); y += 2) {
      compare({ x, y }, visibleHeap(scene, view, x, y));
    }
  }
}

test('targeting matches origin/main except for listed raised food taps', t => {
  let pointer = 0, keyboard = 0;
  const differences = { raid: 0, trail: 0 };
  for (const [name, mission, x, y, z, tap, key] of scenarios) {
    const sim = new Sim({ mission, seed: 1 });
    if (name === 'hidden' || name === 'prize') {
      sim.pileAmount.fill(0);
      sim.drop(key[1] * sim.L.sw + key[0], FOOD.PROTEIN, 1);
      if (name === 'prize') {
        sim.beast[0] = 0;
        sim.beastFalls();
      }
    }
    if (name === 'carcass') {
      sim.beast[0] = 0;
      sim.pileCell.set([38 * sim.L.sw + 78, sim.beast[1]]);
      sim.pileAmount.set([10, sim.mission.beast.meat]);
    }
    for (const seat of [0, 1]) {
      const cam = { x, y, z };
      const view = pose(cam, { pitch: 1.24, fk: 0.86 }, 390, 844, 0);
      const scene = targets(sim, seat, cam, view);
      scene.garden = name !== 'disc'; // Ink and Relief share the same disc.
      const allowed = new Map();
      for (const [sy, xs, x, y, forage] of raised[name]) {
        for (const sx of xs) {
          allowed.set(`raid ${sx},${sy}`, { type: 'food', x, y });
          if (forage) allowed.set(`trail ${sx},${sy}`, { type: 'food', x, y });
        }
      }
      const seen = new Set(), dense = {};
      function compare(input, visible = null) {
        const { x, y } = input.focus ?? input;
        if (!input.focus) {
          const point = y * view.width + x;
          if (seen.has(point)) return;
          seen.add(point);
        }
        for (const tool of ['raid', 'trail']) {
          if (input.focus) keyboard++;
          else pointer++;
          const id = `${tool} ${x},${y}`;
          const where = `${name} seat ${seat} ${input.focus ? 'keyboard' : 'pointer'} ${id}`;
          const before = originalPick(input, view, sim, seat, tool, scene.garden);
          const after = hitTest(input, view, { ...scene, tool });
          let heap = !input.focus && allowed.get(id);
          if (visible && (before === null || (before.type === 'ground' && (before.x !== visible.x || before.y !== visible.y)))) {
            heap = visible;
            const counts = dense[`${heap.x},${heap.y}`] ??= [0, 0];
            counts[tool === 'raid' ? 0 : 1]++;
          }
          if (!heap) {
            assert.deepEqual(after, before, where);
            continue;
          }
          if (tool === 'raid') {
            assert.equal(before.type, 'ground', where);
            assert.notDeepEqual([before.x, before.y], [heap.x, heap.y], where);
          } else assert.equal(before, null, where);
          assert.deepEqual(after, heap, where);
          allowed.delete(id);
          differences[tool]++;
        }
      }
      compare({ x: tap[0], y: tap[1] });
      if (name === 'prize') compare({ x: 140, y: 422 });
      compare({ focus: { x: key[0], y: key[1] } });
      for (let sx = 15; sx < 390; sx += 30) {
        for (let sy = 14; sy < 844; sy += 32) compare({ x: sx, y: sy });
      }
      if (name === 'stone') {
        for (let sx = 146; sx < 246; sx += 2) {
          for (let sy = 382; sy < 462; sy += 2) compare({ x: sx, y: sy });
        }
      }
      for (let dx = -8; dx <= 8; dx += 2) {
        for (let dy = -24; dy <= 20; dy += 2) {
          const focus = { x: Math.floor(x) + dx, y: Math.floor(y) + dy };
          if (focus.y >= 0 && (focus.x !== key[0] || focus.y !== key[1])) compare({ focus });
        }
      }
      assert.deepEqual([...allowed.keys()], [], `unused exceptions for ${name} seat ${seat}`);
      creatureGrid(scene, view, compare);
      assert.deepEqual(dense, denseRaised[name] ?? {}, `dense grid for ${name} seat ${seat}`);
    }
  }
  assert.equal(pointer, 96356);
  assert.equal(keyboard, 8184);
  t.diagnostic(`${pointer} pointer and ${keyboard} keyboard comparisons, ${differences.raid + differences.trail} raised heap taps (${differences.raid} Raid, ${differences.trail} Forage)`);
});

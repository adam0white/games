import assert from 'node:assert/strict';
import test from 'node:test';
import { pose, project } from '../game/camera.js';
import { hitTest } from '../game/pick.js';

const low = (z = 20, x = 79.5) => pose({ x, y: 28.5, z }, { pitch: 1.24, fk: 0.86 }, 390, 844, 0);
const terrain = { L: { sw: 160, sh: 112 }, mat: new Uint8Array(160 * 112) };
const meat = { x: 79, y: 28, amount: 160, slot: 0 };
const seeds = { x: 79, y: 26, amount: 30, slot: 1 };
const tap = { x: 195, y: 394 }, badge = { ...tap, slot: 3, label: '2/4' };
const door = { x: 79.5, y: 34.5 }, beetle = { x: 79, y: 27 };
const ring = { focus: { x: 79, y: 23 } };
const food = { type: 'food', x: 79, y: 28 };
const chip = { ...tap, f: { x: 90, y: 11 } };
const behind = { focus: { x: 45, y: 66 } };
// Either pile is in reach of (79,23), but neither silhouette covers the tap.
const left = { x: 77, y: 23, amount: 1, slot: 0 }, right = { x: 81, y: 23, amount: 1, slot: 1 };

for (const [name, point, targets, expected, view = low()] of [
  ['chip over badge and heap', tap, { chips: [chip], badges: [badge] }, { type: 'chip', fight: chip.f }],
  ['last badge above banner, beetle and heap', tap, { badges: [{ ...badge, slot: 0 }, badge], door, beetle }, { type: 'badge', slot: 3 }],
  ['keyboard on badge', ring, { badges: [badge] }, { type: 'badge', slot: 3 }],
  ['rival banner at original hit height', tap, { door, beetle }, { type: 'door', x: 79, y: 34 }],
  ['higher Garden banner does not steal a heap tap', { x: 195, y: 383 }, { door: { ...door, y: 37.5 } }, food],
  ['beetle body over food', tap, { beetle }, { type: 'beetle', ...beetle }],
  ['ant in front of heap', tap, { ants: [{ ...tap, index: 8 }] }, { type: 'ant', index: 8 }],
  ['nearest ant on heap', { x: 195, y: 422 }, { ants: [{ ...tap, index: 8 }, { x: 195, y: 420, index: 6 }] }, { type: 'ant', index: 6 }],
  ['ring behind raised food', ring, {}, { type: 'ground', ...ring.focus }],
  // origin/main compares the shared offscreen projection even while the camera catches up.
  ['clipped ring and clipped door', behind, { door: { x: 123.5, y: 56.5 } }, { type: 'door', x: 123, y: 56 }, low(44)],
  ['clipped ring and clipped badge', behind, { badges: [{ ...badge, ...project(low(44), 45.5, 66.5, 1.6) }] }, { type: 'badge', slot: 3 }, low(44)],
  ['keyboard Forage next to fallen beetle', { focus: seeds }, { tool: 'trail', piles: [{ ...meat, fallen: true }, seeds] }, food],
  ['small pile painted over tall one', tap, { piles: [meat, seeds] }, { type: 'food', x: 79, y: 26 }],
  ['tall pile painted over small one', tap, { piles: [seeds, meat] }, food],
  ['17th pile is not drawn', tap, { piles: [...Array(16).fill({ ...seeds, x: 10 }), meat] }, { type: 'ground', x: 79, y: 23 }],
  ['partly clipped heap', { x: 1, y: 394 }, {}, food, low(20, 90)],
  ['zoomed out', { x: 195, y: 416 }, {}, food, low(4)],
  ['zoomed in', { x: 195, y: 361 }, {}, food, low(44)],
  ['Relief and Ink raised disc', tap, { garden: false }, food],
  ['above the disc', { x: 195, y: 390 }, { garden: false }, { type: 'ground', x: 79, y: 22 }],
  ['below the cut base', { x: 195, y: 444 }, {}, { type: 'ground', x: 79, y: 31 }],
  ['Forage miss breaks ties by slot despite draw order', tap, { tool: 'trail', piles: [right, left] }, { type: 'food', x: 77, y: 23 }],
  ['Forage miss still prefers the fallen beetle', tap, { tool: 'trail', piles: [left, { ...right, fallen: true }] }, { type: 'food', x: 81, y: 23 }],
  ['empty Forage tap', { x: 115, y: 394 }, { tool: 'trail' }, null],
  ['camera tap on heap', tap, { tool: 'camera' }, null],
]) {
  test(name, () => {
    const scene = { tool: 'raid', garden: true, terrain, piles: [meat], ...targets };
    assert.deepEqual(hitTest(point, view, scene), expected);
  });
}

import { describe, expect, it } from 'vitest';
import {
  bellBand,
  figureBox,
  hitTest,
  houseRects,
  layoutScene,
  personSpots,
  placeRibbons,
  rectsOverlap,
  slotX,
  spreadRow,
} from './layout.ts';
import { SAMPLE_SCENES, sampleNight, sampleNightAt } from './sample.ts';
import { sackGrid, storeInner } from './shapes.ts';
import type { SceneState } from './types.ts';

/** The scene as the top 38 to 45 percent of two phones, and two wide views. */
const SIZES: [number, number][] = [
  [320, 216],
  [320, 255],
  [390, 320],
  [390, 380],
  [1280, 446],
  [1280, 720],
];

function everyScene(): SceneState[] {
  const steps = sampleNight();
  return [
    ...Object.values(SAMPLE_SCENES).map((make) => make()),
    ...steps.map((s) => sampleNightAt(s.at, steps)),
  ];
}

describe('scene layout', () => {
  it('stacks sky, field, wall, houses and the front row in order at every size', () => {
    for (const [w, h] of SIZES) {
      const l = layoutScene(w, h);
      expect(0).toBeLessThan(l.yTree);
      expect(l.yTree).toBeLessThan(l.yWallTop - l.figH * 1.2);
      expect(l.yWallTop + l.ribbonH * 2).toBeLessThan(l.yWallBase);
      expect(l.yWallBase).toBeLessThan(l.yHouse);
      expect(l.yHouse + l.ribbonH).toBeLessThan(l.store.y + 1);
      expect(l.yFront + l.ribbonH).toBeLessThanOrEqual(h);
      expect(l.store.h).toBeGreaterThan(18);
    }
  });

  it('keeps every name ribbon clear of every other ribbon, of every figure and of the edges', () => {
    for (const [w, h] of SIZES) {
      const l = layoutScene(w, h);
      for (const s of everyScene()) {
        const ribbons = placeRibbons(l, s);
        const boxes = personSpots(l, s).map(figureBox);
        for (const [i, a] of ribbons.entries()) {
          expect(a.x, `${w}x${h} ${a.text} left`).toBeGreaterThanOrEqual(0);
          expect(a.x + a.w, `${w}x${h} ${a.text} right`).toBeLessThanOrEqual(w);
          expect(a.y + a.h).toBeLessThanOrEqual(h);
          for (const b of ribbons.slice(i + 1))
            expect(rectsOverlap(a, b), `${w}x${h} ${s.phase}: ${a.text}/${b.text}`).toBe(false);
          for (const box of boxes)
            expect(rectsOverlap(a, box), `${w}x${h} ${s.phase}: ${a.text} over a figure`).toBe(false);
          // The bell frame stands in front of the house row: no name on that row may lie under it.
          const band = bellBand(l);
          // On a phone more than four names do not fit beside it; then they are drawn over it (see the painters).
          const onRow = ribbons.filter((r) => r.y > l.yWallBase && r.y < l.store.y).length;
          if (a.y > l.yWallBase && a.y < l.store.y && (w >= 900 || onRow <= 4))
            expect(
              a.x + a.w <= band.lo || a.x >= band.hi,
              `${w}x${h} ${s.phase}: ${a.text} under the bell`,
            ).toBe(true);
        }
      }
    }
  });

  it('stands nobody behind the bell frame', () => {
    for (const [w, h] of SIZES) {
      const l = layoutScene(w, h);
      const band = bellBand(l);
      for (const s of everyScene())
        for (const sp of personSpots(l, s))
          if (!sp.onWall && sp.y === l.yHouse)
            expect(sp.x <= band.lo || sp.x >= band.hi, `${w}x${h} ${s.phase}: ${sp.id}`).toBe(true);
    }
  });

  it('names a posted watcher at the post even when they are somewhere else', () => {
    const s = SAMPLE_SCENES.trouble();
    const ribbons = placeRibbons(layoutScene(390, 354), s).filter((r) => r.id === 'danyal');
    expect(ribbons.map((r) => r.kind).sort()).toEqual(['figure', 'post']);
    expect(ribbons.find((r) => r.kind === 'post')?.empty).toBe(true);
    const tamar = placeRibbons(layoutScene(390, 354), s).filter((r) => r.id === 'tamar');
    expect(tamar).toHaveLength(1);
    expect(tamar[0]?.empty).toBe(false);
  });

  it('shows a long name as the first name, never cut inside a word', () => {
    const s = SAMPLE_SCENES.trouble();
    const tamar = s.people.find((p) => p.id === 'tamar');
    if (!tamar) throw new Error('no Tamar in the sample');
    tamar.name = 'Tamar of the Wall';
    for (const [w, h] of [
      [360, 354],
      [390, 354],
      [390, 480],
    ] as const)
      for (const r of placeRibbons(layoutScene(w, h), s).filter((x) => x.id === 'tamar'))
        expect(['Tamar', 'Tamar of the Wall']).toContain(r.text);
  });

  it('never stands two people on the same spot', () => {
    const s = SAMPLE_SCENES.dusk();
    for (const p of s.people) p.at = { kind: 'post', wall: 'gate', slot: 0 };
    const xs = personSpots(layoutScene(320, 240), s).map((sp) => Math.round(sp.x));
    expect(new Set(xs).size).toBe(xs.length);
  });

  it('spreads a full row without overlap', () => {
    const row = [0, 1, 2, 3].map(() => ({ x: 50, w: 40 }));
    expect(spreadRow(row, 0, 200, 4)).toBe(true);
    const sorted = [...row].sort((a, b) => a.x - b.x);
    for (const [i, r] of sorted.entries()) {
      const next = sorted[i + 1];
      if (next) expect(r.x + r.w + 4).toBeLessThanOrEqual(next.x + 0.001);
    }
    expect(
      spreadRow(
        [
          { x: 0, w: 150 },
          { x: 0, w: 150 },
        ],
        0,
        200,
        4,
      ),
    ).toBe(false);
  });
});

describe('hit test', () => {
  it('finds each person where they stand, at every size', () => {
    for (const [w, h] of SIZES) {
      const l = layoutScene(w, h);
      const s = SAMPLE_SCENES.trouble();
      for (const sp of personSpots(l, s))
        expect(hitTest(l, s, sp.x, sp.y - sp.h * 0.5), `${w}x${h} ${sp.id}`).toEqual({
          kind: 'person',
          id: sp.id,
        });
    }
  });

  it('finds slots, walls, the store, the bell, the hall and houses', () => {
    const l = layoutScene(390, 354);
    const s = SAMPLE_SCENES.dusk();
    expect(hitTest(l, s, slotX(l, 'east', 1, 2), l.yWallTop - 4)).toEqual({
      kind: 'slot',
      wall: 'east',
      slot: 1,
    });
    expect(hitTest(l, s, l.laneW * 0.5, l.yTree + 20)).toEqual({ kind: 'wall', wall: 'west' });
    expect(hitTest(l, s, l.store.x + l.store.w - 6, l.store.y + l.store.h / 2)).toEqual({ kind: 'store' });
    expect(hitTest(l, s, l.bell.x, l.bell.ropeBottom - 6)).toEqual({ kind: 'bell' });
    expect(hitTest(l, s, l.hall.x + 4, l.hall.y + l.hall.h / 2)).toEqual({ kind: 'hall' });
    const east = houseRects(l, s).find((h) => h.wall === 'east');
    expect(east).toBeDefined();
    if (east)
      expect(hitTest(l, s, east.x + 3, east.y + east.h - 3)).toEqual({
        kind: 'house',
        wall: 'east',
        index: 0,
      });
    expect(hitTest(l, s, -5, 10)).toBeNull();
    const fallen = SAMPLE_SCENES.dusk();
    for (const wall of fallen.walls) if (wall.id === 'east') wall.slots = 0;
    expect(hitTest(l, fallen, slotX(l, 'east', 1, 2), l.yWallTop - 4)).toEqual({
      kind: 'wall',
      wall: 'east',
    });
  });
});

describe('the store', () => {
  it('has a place for every sack, inside the opening, with both lines inside it', () => {
    for (const [w, h] of SIZES) {
      const l = layoutScene(w, h);
      for (const grain of [
        { sacks: 20, atDusk: 20, food: 5, seed: 9 },
        { sacks: 3, atDusk: 9, food: 5, seed: 9 },
        { sacks: 44, atDusk: 46, food: 8, seed: 12 },
      ]) {
        const g = sackGrid(l.store, grain);
        const inner = storeInner(l.store);
        expect(g.cells.length).toBeGreaterThanOrEqual(Math.max(grain.atDusk, grain.seed));
        for (const c of g.cells) {
          expect(c.x).toBeGreaterThanOrEqual(inner.x - 0.01);
          expect(c.x + c.w).toBeLessThanOrEqual(inner.x + inner.w + 0.01);
          expect(c.y).toBeGreaterThanOrEqual(inner.y - 0.01);
          expect(c.w).toBeGreaterThan(3);
        }
        for (const [x] of [...g.food, ...g.seed]) {
          expect(x).toBeGreaterThanOrEqual(inner.x - 0.01);
          expect(x).toBeLessThanOrEqual(inner.x + inner.w + 0.01);
        }
        // The seed line stands to the right of the food line: sacks are lost from the right.
        expect(Math.max(...g.seed.map((p) => p[0]))).toBeGreaterThan(Math.min(...g.food.map((p) => p[0])));
      }
    }
  });
});

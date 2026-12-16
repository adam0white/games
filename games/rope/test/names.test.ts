// Names on the mountain keep clear of the path, the climbers and each other.
import { expect, it } from 'vitest';
import { ownWay, startClimb } from '../src/sim/climb.ts';
import { type Box, crosses, type Line, placeNames, type Wanted } from '../src/ui/names.ts';
import { spreadOut } from '../src/ui/spread.ts';

const view = { w: 390, h: 300, top: 0 };
const meets = (a: Box, b: Box) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;

it('knows when a line passes through a box', () => {
  const box = { l: 10, r: 20, t: 10, b: 20 };
  expect(crosses({ ax: 0, ay: 0, bx: 30, by: 30 }, box)).toBe(true);
  expect(crosses({ ax: 0, ay: 12, bx: 30, by: 12 }, box)).toBe(true);
  expect(crosses({ ax: 0, ay: 25, bx: 30, by: 25 }, box)).toBe(false);
  expect(crosses({ ax: 0, ay: 0, bx: 9, by: 9 }, box)).toBe(false);
});

it('finds room for five climbers in a row on a steep slope, below a named place', () => {
  // The slope and the people of the picture that started this: below the ice wall, at 390 pixels.
  const slope: Line[] = [
    { ax: 20, ay: 420, bx: 290, by: 150 },
    { ax: 290, ay: 150, bx: 380, by: 20 },
  ];
  const at = (x: number) => 420 - (x - 20);
  const people: Wanted[] = [130, 165, 205, 248].map((x, i) => ({
    id: ['bilal', 'nell', 'tamar', 'wren'][i] as string,
    x,
    y: at(x),
    w: [34, 28, 78, 36][i] as number,
    h: 20,
    up: 30,
  }));
  const wanted = [...people, { id: 'crack', x: 290, y: 150, w: 150, h: 20, up: 5 }];
  const figures = [...people, { x: 290, y: 150 }].map((p) => ({
    l: p.x - 12,
    r: p.x + 12,
    t: p.y - 34,
    b: p.y + 1,
  }));
  const placed = placeNames(wanted, slope, figures, view);
  expect(placed.map((p) => p.id).sort()).toEqual(['bilal', 'crack', 'nell', 'tamar', 'wren']);
  for (const p of placed) {
    expect(slope.some((line) => crosses(line, p))).toBe(false);
    expect(figures.some((f) => meets(f, p))).toBe(false);
    expect(placed.some((q) => q !== p && meets(p, q))).toBe(false);
    expect(p.l >= 0 && p.r <= view.w && p.t >= 0 && p.b <= view.h).toBe(true);
  }
});

it('keeps a name where it was while that spot is free, and leaves out a name with no room', () => {
  const one = { id: 'nell', x: 100, y: 100, w: 30, h: 20, up: 30, last: { dx: 6, dy: 8 } };
  expect(placeNames([one], [], [], view)[0]).toMatchObject({ l: 106, t: 108 });
  expect(placeNames([one], [], [{ l: 106, r: 130, t: 108, b: 120 }], view)[0]).not.toMatchObject({
    l: 106,
    t: 108,
  });
  expect(placeNames([one], [], [{ l: 0, r: 390, t: 0, b: 300 }], view)).toEqual([]);
});

it('draws the line from a far name to its owner clear of every other name', () => {
  // A place under a crowd: its name finds room only further off, and the line must not run through somebody's name.
  const wren = { id: 'wren', x: 110, y: 160, w: 40, h: 20, up: 30, last: { dx: -60, dy: -25 } };
  const tower = { id: 'tower', x: 105, y: 165, w: 60, h: 20, up: 5 };
  const figures: Box[] = [
    { l: 98, r: 122, t: 126, b: 161 },
    { l: 60, r: 190, t: 166, b: 290 },
  ];
  for (let shift = -40; shift <= 40; shift += 4) {
    const placed = placeNames([wren, { ...tower, x: tower.x + shift }], [], figures, view);
    for (const p of placed)
      if (p.tie) for (const q of placed) if (q !== p) expect(crosses(p.tie, q), String(shift)).toBe(false);
  }
});

it('keeps a name off the line of the far range where a spot close by is free', () => {
  const nell = { id: 'nell', x: 100, y: 100, w: 30, h: 20, up: 30 };
  const [plain] = placeNames([nell], [], [], view);
  if (!plain) throw Error('no place');
  const range: Line[] = [{ ax: 0, ay: plain.t + 10, bx: 390, by: plain.t + 10 }];
  const [moved] = placeNames([nell], [], [], view, range);
  expect(moved && range.some((x) => crosses(x, moved))).toBe(false);
  // With the distance everywhere, the name is still shown.
  const everywhere = Array.from({ length: 60 }, (_, i) => ({ ax: 0, ay: i * 5, bx: 390, by: i * 5 }));
  expect(placeNames([nell], [], [], view, everywhere)).toHaveLength(1);
});

it('moves a climber aside only along their own way up', () => {
  const c = startClimb(3, 3, undefined, 'hollin', 1);
  const way = (leg: string | null, place: string | null, path: string[]) =>
    ownWay(c, { pos: { place, leg, t: 0.5 }, path }).map((lg) => lg.id);
  const below = ['meadow', 'moraine', 'snow'];
  expect(way('ridge', null, below)).toEqual([...below, 'ridge', 'step']);
  expect(way('gully', null, below)).toEqual([...below, 'gully', 'scramble']);
  expect(way(null, 'summit', [...below, 'gully', 'scramble'])).not.toContain('ridge');
  c.leader.route = 'gully';
  expect(way('snow', null, ['meadow', 'moraine'])).not.toContain('ridge');
});

it('draws nobody on top of somebody else, on a gentle slope or a steep one', () => {
  for (const slope of [0.3, 0.8, 1, 1.6]) {
    const path: Line[] = [{ ax: 0, ay: 400, bx: 390, by: 400 - 390 * slope }];
    const on = (id: string, x: number) => ({ id, point: { x, y: 400 - x * slope } });
    for (const xs of [
      [180, 183],
      [150, 160, 200, 203],
      [100, 140, 165, 168, 200, 215],
      [5, 6, 7],
      [383, 385, 389],
    ]) {
      const people = xs.map((x, i) => on(String(i), x));
      spreadOut(people, 42, 390, () => path);
      for (const a of people)
        for (const b of people)
          if (a.id < b.id)
            expect(
              Math.hypot(a.point.x - b.point.x, a.point.y - b.point.y),
              `slope ${slope}, ${xs.join(' ')}: ${a.id} and ${b.id}`,
            ).toBeGreaterThan(24);
    }
  }
});

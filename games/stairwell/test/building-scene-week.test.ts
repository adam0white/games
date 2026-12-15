import { expect, test } from 'vitest';
import { RIDS, type Rid } from '../src/sim/building-cast.ts';
import type { Place, Where } from '../src/sim/building-types.ts';
import { actBuilding, advanceBuildingMinute, buildingFloor, openBuilding } from '../src/sim/hf-game.ts';
import { type Placed, placePeople, STREET, standing } from '../src/ui/scene/layout.ts';
import { sceneView } from '../src/ui/scene/view.ts';

const PLACES: Place[] = [
  'room',
  'step',
  'shop',
  'bakery',
  'roof',
  ...RIDS.map((id): Place => `door:${id}`),
  ...[0, 1, 2, 3, 4].map((f): Place => `landing:${f}`),
];

/** Read the place back from a point of the picture, without the code that put the person there. */
function whereDrawn(x: number, y: number): string {
  if (y === STREET) return x < 95 ? 'room' : x < 229 ? 'step' : x < 293 ? 'shop' : 'bakery';
  if (y < 60 && x < 146) return 'roof';
  const floor = 5 - (y - 20) / 44;
  const side = x < 146 ? 'left' : x > 210 ? 'right' : 'stairs';
  if (side === 'stairs') return `stairs:${floor}`;
  const flats: Record<string, Rid> = {
    'right:0': 'hacer',
    'left:1': 'sevim',
    'right:1': 'burak',
    'left:2': 'derya',
    'right:4': 'tarik',
  };
  return flats[`${side}:${floor}`] ?? `empty:${side}:${floor}`;
}
const expected = (id: Rid, where: Where): string | undefined =>
  where === 'home' || where === 'asleep'
    ? id
    : where.startsWith('visit:')
      ? where.slice(6)
      : where === 'work' || where === 'paused'
        ? undefined
        : where;

test('over a played week every figure, light and name agrees with the game state', () => {
  const s = openBuilding(453, 'stairwell@20');
  let trip = 0;
  let minutes = 0;
  let walking = 0;
  const seen = new Set<string>();
  while (s.phase === 'day' || s.phase === 'night') {
    if (s.phase === 'night') {
      actBuilding(s, { kind: 'next' });
      continue;
    }
    if (!s.k.walk && s.k.busyUntil <= s.minute && s.minute % 20 === 0)
      actBuilding(s, { kind: 'go', to: PLACES[(trip++ * 7) % PLACES.length] as Place });
    advanceBuildingMinute(s);
    if (s.phase !== 'day') continue;
    minutes++;
    const view = sceneView(s, null);
    const drawn = new Map(placePeople(view).map((p) => [p.id as string, p]));
    for (const r of s.residents) {
      const p = drawn.get(r.id);
      expect(p && whereDrawn(p.x, p.y), `${r.id} ${r.where}`).toBe(expected(r.id, r.where));
      expect(p?.pose === 'lie').toBe(r.where === 'asleep');
      expect(view.flats[r.id].who).toBe(r.where === 'home' ? 'in' : r.where === 'asleep' ? 'asleep' : 'out');
      seen.add(r.where);
    }
    const me = drawn.get('me') as Placed;
    expect(me.pose === 'walk').toBe(!!s.k.walk);
    if (s.k.walk) {
      walking++;
      const span = [s.k.walk.from, s.k.walk.to].map((place) => standing(place).y);
      expect(me.y).toBeGreaterThanOrEqual(Math.min(...span) - 0.1);
      expect(me.y).toBeLessThanOrEqual(Math.max(...span) + 0.1);
    } else
      expect(whereDrawn(me.x, me.y)).toBe(s.k.at.includes(':') ? `stairs:${buildingFloor(s.k.at)}` : s.k.at);
  }
  expect(s.phase).toBe('sunday');
  expect(minutes).toBeGreaterThan(5000);
  expect(walking).toBeGreaterThan(200);
  for (const where of ['home', 'asleep', 'step', 'shop', 'work']) expect(seen).toContain(where);
  expect([...seen].some((where) => where.startsWith('visit:'))).toBe(true);
}, 600_000);

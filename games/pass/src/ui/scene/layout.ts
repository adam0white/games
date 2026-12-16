/**
 * Where everything is, in a space 360 wide and 300 high. The chef stands at the pass and looks into the kitchen:
 * orders hang at the top, the doors are in the back wall, the stations stand in front of them, the pass is nearest.
 */
import type { Station } from '../../sim/cooks.ts';
import type { SceneCook, SceneView, Spot } from './view.ts';

export const W = 360;
export const H = 300;
/** The rail, the foot of the back wall, where cooks walk, where they stand to work, and the pass. */
export const RAIL = 7;
export const WALL = 152;
export const LANE = 176;
export const LINE = 214;
export const COUNTER = 194;
export const PASS = 250;

export interface Point {
  x: number;
  y: number;
}
export type Pose =
  | 'work'
  | 'ready'
  | 'idle'
  | 'sit'
  | 'still'
  | 'raise'
  | 'folded'
  | 'smoke'
  | 'phone'
  | 'rest';
export interface Placed extends Point {
  id: string;
  pose: Pose;
  /** 1 faces right. */
  face: 1 | -1;
  size: number;
  /** Behind a closed door. */
  hidden: boolean;
}

/** The middle of each station, left to right, and half its width. */
export function stationsAt(ids: readonly Station[]): Map<Station, { x: number; half: number }> {
  const gap = (W - 8) / Math.max(1, ids.length);
  return new Map(ids.map((id, i) => [id, { x: 4 + gap * (i + 0.5), half: Math.min(66, gap / 2 - 4) }]));
}

const DOOR: Partial<Record<Spot, { x: number; y: number; step: number; face: 1 | -1 }>> = {
  room: { x: 23, y: WALL, step: 50, face: 1 },
  table: { x: 99, y: WALL + 4, step: 36, face: 1 },
  store: { x: 166, y: WALL - 1, step: 14, face: 1 },
  toilet: { x: 226, y: WALL, step: 12, face: 1 },
  jar: { x: 262, y: WALL + 2, step: 14, face: -1 },
  yard: { x: 300, y: WALL - 1, step: 26, face: -1 },
};
/** Sideways steps for cooks who share a station. */
const BESIDE = [0, -30, 30, -52, 52];

function poseOf(cook: SceneCook): Pose {
  if (cook.protest || cook.doing === 'no-replies') return 'folded';
  if (cook.spot === 'table') return 'sit';
  if (cook.spot === 'store') return 'still';
  if (cook.doing === 'smoke') return 'smoke';
  if (cook.doing === 'phone') return 'phone';
  if (cook.doing === 'break') return 'rest';
  if (cook.asks) return 'raise';
  if (cook.spot === 'grill' || cook.spot === 'cold' || cook.spot === 'dish' || cook.spot === 'oven')
    return cook.busy ? 'work' : 'ready';
  return 'idle';
}

export function placeCooks(view: SceneView): Placed[] {
  const at = stationsAt(view.stations.map((st) => st.id));
  const taken = new Map<Spot, number>();
  const gaps = [...at.values()].map(({ x, half }) => x + half + 4).slice(0, -1);
  return view.cooks
    .filter((cook) => cook.spot !== 'gone')
    .map((cook) => {
      const n = taken.get(cook.spot) ?? 0;
      taken.set(cook.spot, n + 1);
      const pose = poseOf(cook);
      const station = at.get(cook.spot as Station);
      if (station) {
        const step = (BESIDE[n] ?? 0) * Math.min(1, station.half / 52);
        return {
          id: cook.id,
          pose,
          face: n % 2 ? 1 : -1,
          size: 2,
          hidden: false,
          x: station.x + step + 6,
          y: LINE,
        } as const;
      }
      const door = DOOR[cook.spot];
      if (door) {
        // Murat has the other chair on his evening, so a second cook stands behind the first.
        const step = cook.spot === 'table' && view.murat ? -22 : door.step;
        return {
          id: cook.id,
          pose,
          face: cook.spot === 'table' && n % 2 ? -1 : door.face,
          size: 1.5,
          hidden: cook.spot === 'toilet',
          x: door.x + step * n,
          y: door.y,
        } as const;
      }
      // Between jobs, or talking with the chef: on the floor between the stations.
      const x = (gaps[n % Math.max(1, gaps.length)] ?? W / 2) + (n >= gaps.length ? 26 : 0);
      return { id: cook.id, pose, face: -1, size: 1.75, hidden: false, x, y: LANE } as const;
    });
}

export interface Tag extends Point {
  w: number;
  h: number;
}
/** Where each name hangs: on the counter in front of a station, otherwise over the head. No name covers another. */
export function placeNames(view: SceneView, placed: readonly Placed[]): Tag[] {
  const stations = new Set<Spot>(view.stations.map((st) => st.id));
  const tags: Tag[] = [];
  for (const p of placed) {
    const cook = view.cooks.find((one) => one.id === p.id);
    const w = (cook?.name.length ?? 0) * 6.6 + 12;
    const x = Math.min(W - w / 2 - 2, Math.max(w / 2 + 2, p.x));
    const head = Math.max(82, p.y - 36 * p.size - 14);
    const rows =
      cook && stations.has(cook.spot)
        ? [COUNTER + 13, COUNTER + 29, head, head - 16]
        : [head, head + 16, head + 32, head + 48];
    const free = rows.find((y) =>
      tags.every((o) => Math.abs(o.x - x) >= (o.w + w) / 2 || Math.abs(o.y - y) >= 15),
    );
    tags.push({ x, y: free ?? (rows[0] as number), w, h: 15 });
  }
  return tags;
}

/** The way between two places: back to the lane, along it, and up to the new place. */
export function walkBetween(from: Placed, to: Placed): (Point & { size: number; at: number })[] {
  const points = [from, { x: from.x, y: LANE, size: 1.75 }, { x: to.x, y: LANE, size: 1.75 }, to];
  const far = points.map((p, i) => {
    const q = points[i - 1];
    return q ? Math.hypot(p.x - q.x, p.y - q.y) : 0;
  });
  const all = far.reduce((a, b) => a + b, 0) || 1;
  let sum = 0;
  return points.map((p, i) => {
    sum += far[i] ?? 0;
    return { x: p.x, y: p.y, size: p.size, at: i === points.length - 1 ? 1 : sum / all };
  });
}
/** A walk across the whole kitchen takes a second and a half. */
export const walkTime = (from: Point, to: Point) =>
  Math.round(350 + Math.min(1150, Math.hypot(to.x - from.x, to.y - from.y) * 4.5));

/** Each hanging slip. Many orders make narrower slips; they never cover each other. */
export function slipAt(i: number, count: number): { x: number; w: number } {
  const gap = Math.min(54, (W - 8) / Math.max(1, count));
  const w = gap - 3;
  return { x: 4 + gap * i + w / 2, w };
}

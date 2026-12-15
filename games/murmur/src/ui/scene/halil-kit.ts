/** What Halil's places share: an arm that reaches a point, his chair, and people of the town in the background. */
import { FORE, HIP, SHOULDER, UPPER } from './figures.ts';
import type { Kit } from './kit.ts';
import { FLOOR, num as n } from './kit.ts';
import type { Pose } from './pose.ts';

const DEG = 180 / Math.PI;
const HAND = FORE + 2;

/** The shoulder and elbow angles that put a figure's hand on a point of the room. A point out of reach gets a
 * straight arm towards it. `seat` is how far the hips are lowered. */
export function reach(
  at: { x: number; flip?: 1 | -1; scale?: number; seat?: number; lean?: number },
  tx: number,
  ty: number,
): { s: number; e: number } {
  const scale = at.scale ?? 1;
  const lean = at.lean ?? 2;
  const r = lean / DEG;
  // the shoulder, in the figure's own units, after the torso has leaned from the hip
  const sx = 1 * Math.cos(r) + SHOULDER * Math.sin(r);
  const sy = -(HIP - (at.seat ?? 0)) + 1 * Math.sin(r) - SHOULDER * Math.cos(r);
  const dx = ((tx - at.x) * (at.flip ?? 1)) / scale - sx;
  const dy = (ty - FLOOR) / scale - sy;
  const d = Math.min(Math.hypot(dx, dy), UPPER + HAND - 0.5);
  const forward = Math.atan2(dx, dy);
  const a = Math.acos((UPPER * UPPER + d * d - HAND * HAND) / (2 * UPPER * d));
  const b = Math.acos((HAND * HAND + d * d - UPPER * UPPER) / (2 * HAND * d));
  return { s: (forward - a) * DEG + lean, e: (a + b) * DEG };
}
export const front = (r: { s: number; e: number }): Partial<Pose> => ({ sF: r.s, eF: r.e });
export const rear = (r: { s: number; e: number }): Partial<Pose> => ({ sB: r.s, eB: r.e });

/** A kitchen chair seen from the side. `x` is its back; it faces right unless flipped. */
export function chair(k: Kit, x: number, flip: 1 | -1 = 1): string {
  const f = flip;
  return (
    k.path(
      `M${n(x)},250V170M${n(x + 34 * f)},250V214M${n(x)},238H${n(x + 34 * f)}M${n(x)},184h${4 * f}M${n(x)},196h${4 * f}`,
      'ln thick',
    ) +
    k.rect(Math.min(x, x + 37 * f), 211, 37, 5, 'o3', 2) +
    k.rect(x - 2.5, 166, 5, 46, 'o3', 2)
  );
}

/** Someone of the town, whole, seen from a distance: a coat, a head, two legs. `kind` varies the outline. */
export function passer(
  x: number,
  y: number,
  s = 1,
  flip: 1 | -1 = 1,
  kind: 'cap' | 'scarf' | 'bare' | 'child' = 'bare',
): string {
  const size = kind === 'child' ? s * 0.66 : s;
  const coat =
    kind === 'scarf'
      ? 'M-11,-96C-17,-70 -17,-44 -17,-16Q0,-10 17,-16C17,-44 16,-72 10,-96Q0,-104 -11,-96Z'
      : 'M-12,-100C-16,-78 -15,-60 -14,-40Q0,-35 14,-40C15,-60 16,-80 11,-100Q0,-107 -12,-100Z';
  const hair =
    kind === 'scarf'
      ? 'M8,-133c-14,-5 -23,5 -20,18c0,7 -2,12 1,17c8,2 15,1 19,-4c2,-4 -1,-7 -4,-10c-5,-7 -3,-16 4,-21z'
      : kind === 'cap'
        ? 'M-11,-122c1,-13 18,-14 23,-3l6,2c0,2 -5,2 -8,1q-11,-4 -21,0z'
        : 'M-9,-114c-4,-16 12,-22 20,-11c-6,-2 -11,-1 -14,4z';
  const legs = kind === 'scarf' ? 'M-7,-16V0h8M6,-16V0h7' : 'M-7,-42L-9,0h9M6,-42L8,0h8';
  return `<g transform="translate(${n(x)},${n(y)}) scale(${n(size * flip)},${n(size)})"><path class="ln thick" d="${legs}"/><g class="cr"><path d="${coat}"/><ellipse cx="1.500" cy="-115" rx="9.500" ry="11"/><path class="cr-hair" d="${hair}"/></g></g>`;
}

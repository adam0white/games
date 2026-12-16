/**
 * Where everything is, in a space 360 wide and 288 high that the page stretches to the box. The stairs are in the
 * middle, so each flat has its own door on the landing and the caretaker never walks through a home.
 */
import { RESIDENTS, RIDS, type Rid } from '../../sim/building-cast.ts';
import { floorOf, type Place, TOP_FLOOR } from '../../sim/hf-view.ts';
import type { SceneView } from './view.ts';

export const W = 360;
export const H = 288;
export const ROW = 44;
export const ROOM_H = 41;
/** The stair shaft. */
export const SHAFT = { left: 147, right: 209 };
/** The street, the caretaker's room and the shops stand on this line; names go below it. */
export const STREET = 276;
export const DECK = 57;

export interface Point {
  x: number;
  y: number;
}
export interface Box extends Point {
  w: number;
  h: number;
}

export const floorY = (f: number) => 20 + (TOP_FLOOR + 1 - f) * ROW;

/** The side of the stairs each flat is on. */
export const SIDE: Record<Rid, 'left' | 'right'> = {
  hacer: 'right',
  sevim: 'left',
  burak: 'right',
  derya: 'left',
  tarik: 'right',
};

/** A point in a flat: `u` runs from the stair wall (0) to the outer wall (138). */
export const inFlat = (id: Rid, u: number): Point => ({
  x: SIDE[id] === 'left' ? SHAFT.left - 2 - u : SHAFT.right + 2 + u,
  y: floorY(RESIDENTS[id].floor),
});

/** The name plate hangs at the outer wall, where nobody stands. */
export const PLATE_U = 83;
export const plateBox = (id: Rid, lines: number): Box => {
  const y = floorY(RESIDENTS[id].floor) - ROOM_H + 1;
  return {
    x: SIDE[id] === 'left' ? 6 : SHAFT.right + 2 + PLATE_U,
    y,
    w: 56,
    h: [0, 16, 25, 34][lines] ?? 42,
  };
};

/** Landings alternate sides, as the flights do. */
const foot = (f: number): Point => ({ x: f % 2 ? 202 : 154, y: floorY(f) });
const GATE: Point = { x: 200, y: STREET };

export function standing(place: Place): Point {
  if (place === 'room') return { x: 80, y: STREET };
  if (place === 'step') return { x: 216, y: STREET };
  if (place === 'shop') return { x: 264, y: STREET };
  if (place === 'bakery') return { x: 347, y: STREET };
  if (place === 'roof') return { x: 133, y: DECK };
  const y = floorY(floorOf(place));
  if (place.startsWith('door:')) return { x: SIDE[place.slice(5) as Rid] === 'left' ? 154 : 202, y };
  return { x: 192, y };
}

const outside = (place: Place) => place === 'shop' || place === 'bakery';
const below = (place: Place) => outside(place) || place === 'room' || place === 'step';

/** The way between two places, with the share of the trip each part takes. Climbing is slow and going down is quick,
 * as in the rules; the street is shortened, so that most of a trip is seen on the stairs. */
export function route(from: Place, to: Place): (Point & { cost: number })[] {
  const way: (Point & { cost: number })[] = [{ ...standing(from), cost: 0 }];
  const add = (p: Point, cost: number) => way.push({ ...p, cost });
  const street = (place: Place) => (place === 'bakery' ? 2.4 : place === 'shop' ? 1.6 : 0.4);
  const level = (place: Place) => (below(place) ? -1 : floorOf(place));
  let f = level(from);
  const end = level(to);
  if (f === end) {
    add(standing(to), 1);
    return way;
  }
  if (f === -1) {
    add(GATE, street(from));
    add(foot(0), 0.4);
    f = 0;
  } else if (f > TOP_FLOOR) {
    add(foot(TOP_FLOOR), 0.5);
    f = TOP_FLOOR;
  } else add(foot(f), 0.2);
  const last = Math.min(TOP_FLOOR, Math.max(0, end));
  while (f !== last) {
    const up = last > f;
    f += up ? 1 : -1;
    add(foot(f), up ? 1.6 : 0.5);
  }
  if (end === -1) {
    add(GATE, 0.4);
    add(standing(to), street(to));
  } else add(standing(to), end > TOP_FLOOR ? 1.6 : 0.2);
  return way;
}

export function along(from: Place, to: Place, done: number): Point {
  const way = route(from, to);
  let left = way.reduce((sum, p) => sum + p.cost, 0) * done;
  for (let i = 1; i < way.length; i++) {
    const a = way[i - 1] as Point;
    const b = way[i] as Point & { cost: number };
    if (left <= b.cost) {
      const k = b.cost ? left / b.cost : 1;
      return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
    }
    left -= b.cost;
  }
  return standing(to);
}

// ---------- who stands where ----------

export type Pose = 'raise' | 'stand' | 'sit' | 'lie' | 'walk' | 'work';
export interface Placed extends Point {
  id: Rid | 'me' | 'ece';
  pose: Pose;
  /** 1 faces right. */
  face: 1 | -1;
  /** The lowest row is not as high as a floor, so people there are drawn a little smaller. */
  size: number;
}

/** Each flat's own spot, and where up to four visitors stand. All stay clear of the name plate. */
const SPOTS: Record<
  Rid,
  { own: number; sits: boolean; inward: boolean; bed: number; guests: number[]; spare: number }
> = {
  hacer: { own: 67, sits: true, inward: true, bed: 60, guests: [46, 32, 18, 56], spare: 24 },
  sevim: { own: 33, sits: true, inward: false, bed: 60, guests: [67, 18, 75, 8], spare: 50 },
  burak: { own: 47, sits: true, inward: false, bed: 60, guests: [30, 75, 18, 8], spare: 61 },
  derya: { own: 42, sits: false, inward: true, bed: 92, guests: [26, 57, 14, 70], spare: 14 },
  tarik: { own: 66, sits: true, inward: true, bed: 60, guests: [46, 32, 18, 75], spare: 24 },
};

export function placePeople(v: SceneView): Placed[] {
  return everyone(v).map((p) => ({ ...p, size: p.y > floorY(0) + 20 ? 0.88 : 1 }));
}

/** The Sunday meeting stands in a row in Burak's flat, and the caretaker waits at the door. */
export const meetingSpot = (i: number): Point => inFlat('burak', 18 + i * 25);

function everyone(v: SceneView): Omit<Placed, 'size'>[] {
  const out: Omit<Placed, 'size'>[] = [];
  if (v.meeting) {
    const { here, hands } = v.meeting;
    here.forEach((id, i) => {
      out.push({ id, pose: hands[id] === 'yes' ? 'raise' : 'stand', face: -1, ...meetingSpot(i) });
    });
    out.push({ id: 'me', pose: 'stand', face: 1, ...standing('door:burak') });
    return out;
  }
  for (const id of RIDS) {
    const flat = v.flats[id];
    const spot = SPOTS[id];
    const inward = SIDE[id] === 'left' ? 1 : -1;
    const facing = (toDoor: boolean) => (toDoor ? inward : -inward) as 1 | -1;
    if (flat.who === 'asleep') out.push({ id, pose: 'lie', face: facing(false), ...inFlat(id, spot.bed) });
    if (flat.who !== 'in') {
      flat.guests.forEach((guest, i) => {
        const u = spot.guests[i] ?? spot.spare;
        out.push({ id: guest, pose: 'stand', face: facing(true), ...inFlat(id, u) });
      });
      continue;
    }
    // They come to the door when the caretaker is there.
    const met = v.me.at === `door:${id}` && !v.me.walk;
    out.push(
      met
        ? { id, pose: 'stand', face: facing(true), ...inFlat(id, 10) }
        : { id, pose: spot.sits ? 'sit' : 'stand', face: facing(spot.inward), ...inFlat(id, spot.own) },
    );
    // A resident at the door leaves their own spot to the visitors.
    const free = met ? [...spot.guests.filter((u) => u > 22), spot.own, spot.spare] : spot.guests;
    flat.guests.forEach((guest, i) => {
      const u = free[i] ?? spot.spare;
      out.push({ id: guest, pose: 'stand', face: facing(u > (met ? 10 : spot.own)), ...inFlat(id, u) });
    });
  }
  v.step.forEach((id, i) => {
    out.push({ id, pose: 'sit', face: i % 2 ? -1 : 1, x: 146 + i * 13, y: STREET });
  });
  if (v.ece) out.push({ id: 'ece', pose: 'sit', face: -1, x: 146 + v.step.length * 13, y: STREET });
  v.roof.forEach((id, i) => {
    out.push({ id, pose: 'stand', face: i % 2 ? 1 : -1, x: 112 - i * 18, y: DECK });
  });
  v.shop.forEach((id, i) => {
    out.push({
      id,
      pose: 'stand',
      face: -1,
      x: 287 - i * Math.min(9, 22 / (v.shop.length - 1 || 1)),
      y: STREET,
    });
  });
  const { at, walk, working } = v.me;
  if (walk) {
    const now = along(walk.from, walk.to, walk.done);
    const next = along(walk.from, walk.to, Math.min(1, walk.done + 0.04));
    out.push({ id: 'me', pose: 'walk', face: next.x < now.x ? -1 : 1, ...now });
  } else {
    const left =
      at === 'shop' || at === 'bakery' || at === 'step'
        ? at !== 'shop'
        : at.startsWith('door:')
          ? SIDE[at.slice(5) as Rid] === 'left'
          : true;
    out.push({ id: 'me', pose: working ? 'work' : 'stand', face: left ? -1 : 1, ...standing(at) });
  }
  return out;
}

/** The room a standing figure takes. Lying and sitting figures take less height. */
export const bodyBox = (p: Placed): Box => {
  const h = p.size * (p.pose === 'sit' ? 29 : 35);
  return p.pose === 'lie' ? { x: p.x - 19, y: p.y - 15, w: 38, h: 15 } : { x: p.x - 6, y: p.y - h, w: 12, h };
};

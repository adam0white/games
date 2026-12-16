/**
 * Pure geometry shared by both looks, the hit test and the tests: where the walls, slots, houses, hall, store and
 * bell stand in a box of any size, where each person rests, and where each name ribbon hangs so that no ribbon
 * covers another ribbon or a figure.
 *
 * The picture is seen from inside the village, looking out: sky and treeline at the top, the snowfield running
 * down to the wall, the watchers on the wall, the wall's inner face (where the post ribbons hang), then the village
 * with a row of houses, and the hall, bell and open-fronted store at the front.
 */
import {
  isNight,
  type SceneHit,
  type ScenePerson,
  type SceneState,
  WALL_IDS,
  type WallId,
  wallIndex,
} from './types.ts';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SceneLayout {
  w: number;
  h: number;
  /** A phone-width scene. */
  compact: boolean;
  /** The foot of the treeline: threats come from here. */
  yTree: number;
  /** The wall walk: watchers stand on this line. */
  yWallTop: number;
  /** The foot of the wall's inner face. */
  yWallBase: number;
  /** The ground line of the row of houses. */
  yHouse: number;
  /** The ground line of the hall, bell and store. */
  yFront: number;
  laneW: number;
  /** A standing adult's height. */
  figH: number;
  font: number;
  ribbonH: number;
  hall: Rect;
  store: Rect;
  bell: { x: number; top: number; ropeTop: number; ropeBottom: number; ropeW: number };
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function layoutScene(w: number, h: number): SceneLayout {
  const compact = w < 520;
  const font = clamp(w / 34, 9.5, 13);
  const ribbonH = Math.round(font + 5);
  const figH = clamp(h * 0.1, 19, 46);
  const yTree = h * 0.2;
  const wallFace = Math.max(ribbonH * 2 + 7, h * 0.1);
  const village = clamp(h * 0.385, ribbonH * 2 + 62, h * 0.46);
  const yWallBase = h - village;
  const yWallTop = yWallBase - wallFace;
  const yFront = h - ribbonH - 4;
  const houseH = clamp((yFront - yWallBase - ribbonH) * 0.44, 20, 78);
  const yHouse = yWallBase + houseH + 2;
  const frontH = yFront - yHouse - ribbonH - 3;
  const laneW = w / WALL_IDS.length;
  const hallW = clamp(w * 0.2, 60, 250);
  const storeW = clamp(w * 0.3, 92, 360);
  const hall: Rect = { x: w * 0.25 - hallW / 2, y: yFront - frontH, w: hallW, h: frontH };
  const store: Rect = { x: w * 0.7 - storeW / 2, y: yFront - frontH, w: storeW, h: frontH };
  const bellX = w * 0.455;
  const ropeW = clamp(w * 0.016, 6, 14);
  const bellTop = yWallBase + Math.max(3, houseH * 0.15);
  return {
    w,
    h,
    compact,
    yTree,
    yWallTop,
    yWallBase,
    yHouse,
    yFront,
    laneW,
    figH,
    font,
    ribbonH,
    hall,
    store,
    bell: {
      x: bellX,
      top: bellTop,
      ropeTop: bellTop + (yFront - bellTop) * 0.36,
      ropeBottom: yFront - Math.max(3, figH * 0.12),
      ropeW,
    },
  };
}

export function wallSpan(l: SceneLayout, wall: WallId): { x0: number; x1: number; cx: number } {
  const i = wallIndex(wall);
  return { x0: i * l.laneW, x1: (i + 1) * l.laneW, cx: (i + 0.5) * l.laneW };
}

/** Where slot `slot` of `count` stands on its wall. */
export function slotX(l: SceneLayout, wall: WallId, slot: number, count: number): number {
  const { cx } = wallSpan(l, wall);
  const off = count <= 1 ? 0 : count === 2 ? (slot === 0 ? -0.29 : 0.29) : (slot - 1) * 0.34;
  return cx + off * l.laneW;
}

/** Where the Keeper stands for a lantern at wall position `x` (0 west .. 3 east). */
export function keeperX(l: SceneLayout, x: number): number {
  return (clamp(x, 0, WALL_IDS.length - 1) + 0.5) * l.laneW;
}

/**
 * A point on the snowfield: `xNear` is where it would meet the wall, `distance` is 0 at the wall and 1 at the
 * treeline. Things further away are higher, smaller and drawn in toward the middle.
 */
export function fieldPoint(
  l: SceneLayout,
  xNear: number,
  distance: number,
): { x: number; y: number; scale: number } {
  const d = clamp(distance, 0, 1);
  return {
    x: l.w / 2 + (xNear - l.w / 2) * (1 - 0.2 * d),
    y: l.yWallTop - (l.yWallTop - l.yTree) * d ** 0.82,
    scale: 1 - 0.58 * d,
  };
}

export interface HouseRect extends Rect {
  wall: WallId;
  index: number;
  lit: boolean;
  ruin: boolean;
  /** Where its people stand: the door. */
  doorX: number;
}

/** The houses in a row behind the wall, each under the wall its family sleeps behind. */
export function houseRects(l: SceneLayout, s: SceneState): HouseRect[] {
  const out: HouseRect[] = [];
  const hh = l.yHouse - l.yWallBase - 2;
  for (const wall of WALL_IDS) {
    const mine = s.houses.filter((x) => x.wall === wall);
    const { x0 } = wallSpan(l, wall);
    const w = Math.min(l.laneW / Math.max(1, mine.length) - 4, hh * 1.5);
    let index = 0;
    for (const [k, house] of mine.entries()) {
      const cx = x0 + ((k + 0.5) / mine.length) * l.laneW;
      out.push({
        wall,
        index: house.ruin ? -1 : index,
        lit: house.lit,
        ruin: house.ruin,
        x: cx - w / 2,
        y: l.yHouse - hh,
        w,
        h: hh,
        doorX: cx,
      });
      if (!house.ruin) index++;
    }
  }
  return out;
}

export interface Spot {
  id: string;
  x: number;
  /** The ground under their feet. */
  y: number;
  /** Drawn height. */
  h: number;
  /** On the wall walk. */
  onWall: boolean;
}

const BUILD_SCALE = { adult: 1, elder: 0.9, young: 0.9, child: 0.58, keeper: 1.04 } as const;

export function buildScale(p: Pick<ScenePerson, 'build'>): number {
  return BUILD_SCALE[p.build];
}

/** Whether this person is drawn at all now (those away are not; those who do not stand the wall stay in at night). */
export function isDrawn(s: SceneState, p: ScenePerson): boolean {
  if (p.at.kind === 'away') return false;
  return p.watcher || !isNight(s.phase);
}

/**
 * Where each drawn person rests. People who share a place stand side by side, never on top of each other.
 * (While walking, the scene eases a figure from its last spot to this one.)
 */
export function personSpots(l: SceneLayout, s: SceneState): Spot[] {
  const houses = houseRects(l, s);
  const groups = new Map<string, ScenePerson[]>();
  for (const p of s.people) {
    if (!isDrawn(s, p)) continue;
    const key =
      p.at.kind === 'post'
        ? `post:${p.at.wall}:${p.at.slot}`
        : p.at.kind === 'home'
          ? `home:${p.homeWall}:${p.house}`
          : p.at.kind;
    const g = groups.get(key);
    if (g) g.push(p);
    else groups.set(key, [p]);
  }
  const spots: Spot[] = [];
  const step = l.figH * 0.5;
  for (const [key, group] of groups) {
    for (const [k, p] of group.entries()) {
      const off = (k - (group.length - 1) / 2) * step;
      const h = l.figH * buildScale(p);
      if (p.at.kind === 'post') {
        const at = p.at;
        const count = s.walls.find((x) => x.id === at.wall)?.slots ?? 2;
        spots.push({
          id: p.id,
          x: slotX(l, at.wall, at.slot, Math.max(count, at.slot + 1)) + off * 0.8,
          y: l.yWallTop,
          h,
          onWall: true,
        });
      } else if (key === 'hall') {
        spots.push({
          id: p.id,
          x: l.hall.x + l.hall.w * 0.5 + off * 1.1,
          y: l.yFront,
          h: h * 0.92,
          onWall: false,
        });
      } else if (p.at.kind === 'home') {
        const house = houses.find((x) => x.wall === p.homeWall && x.index === p.house);
        const cx = house?.doorX ?? wallSpan(l, p.homeWall).cx;
        spots.push({ id: p.id, x: cx + off, y: l.yHouse, h: h * 0.86, onWall: false });
      } else {
        // Out and about: spread along the row of houses, each with room for a name underneath.
        const n = group.length;
        spots.push({ id: p.id, x: (l.w * (k + 0.5)) / n, y: l.yHouse, h: h * 0.86, onWall: false });
      }
    }
  }
  const pad = l.figH * 0.3;
  const band = bellBand(l);
  for (const sp of spots) {
    sp.x = clamp(sp.x, pad, l.w - pad);
    // Nobody stands behind the bell frame: its posts would cut the figure and the name.
    if (!sp.onWall && sp.y === l.yHouse && sp.x > band.lo - pad && sp.x < band.hi + pad)
      sp.x = sp.x < (band.lo + band.hi) / 2 ? band.lo - pad : band.hi + pad;
  }
  // Moving out of the bell's way must not stand two people on one spot.
  const row = spots.filter((sp) => !sp.onWall && sp.y === l.yHouse).sort((a, b) => a.x - b.x);
  const mid = (band.lo + band.hi) / 2;
  const left = row.filter((sp) => sp.x < mid).reverse();
  const right = row.filter((sp) => sp.x >= mid);
  for (const [i, sp] of left.entries()) {
    const prev = left[i - 1];
    if (prev && prev.x - sp.x < pad * 1.6) sp.x = prev.x - pad * 1.6;
  }
  for (const [i, sp] of right.entries()) {
    const prev = right[i - 1];
    if (prev && sp.x - prev.x < pad * 1.6) sp.x = prev.x + pad * 1.6;
  }
  return spots;
}

export interface Ribbon {
  /** The person named. */
  id: string;
  text: string;
  /**
   * `post`: hangs on the wall face under a slot, for whoever is posted there. `figure`: under a person who is not
   * at their post (walking home, in the hall, standing someone else's slot).
   */
  kind: 'post' | 'figure';
  /** A post ribbon whose watcher is not there: drawn hollow, the slot's light still burning. */
  empty: boolean;
  /** The slot or the figure the ribbon belongs to. */
  anchorX: number;
  anchorY: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export type Measure = (text: string) => number;

/** A width estimate for a bold sans at `font` px, for tests and for a first paint before fonts load. */
export function estimateText(font: number): Measure {
  return (text) => text.length * font * 0.6;
}

/**
 * Lay ribbons along one row: each as near its wish as it can be, in order, never closer than `gap`, and inside
 * `lo..hi`. Returns false when the row is too full for that.
 */
export function spreadRow(items: { x: number; w: number }[], lo: number, hi: number, gap: number): boolean {
  const order = [...items].sort((a, b) => a.x + a.w / 2 - (b.x + b.w / 2));
  let edge = lo;
  for (const it of order) {
    it.x = Math.max(it.x, edge);
    edge = it.x + it.w + gap;
  }
  edge = hi;
  for (let i = order.length - 1; i >= 0; i--) {
    const it = order[i];
    if (!it) continue;
    it.x = Math.min(it.x, edge - it.w);
    edge = it.x - gap;
  }
  const first = order[0];
  return !first || first.x >= lo - 0.01;
}

/** The whole name when it fits, else the first name ("Tamar", not "Tamar of t."), cut only when even that is too long. */
function shorten(text: string, measure: Measure, max: number): string {
  if (measure(text) <= max) return text;
  let t = text.split(' ')[0] ?? text;
  if (measure(t) <= max) return t;
  while (t.length > 2 && measure(`${t}.`) > max) t = t.slice(0, -1);
  return `${t}.`;
}

/**
 * Every name ribbon. Post ribbons take two rows on the wall face; figure ribbons take the strip under the house
 * row or the strip under the front row. No ribbon overlaps another, and none reaches up into a figure.
 */
export function placeRibbons(
  l: SceneLayout,
  s: SceneState,
  measure: Measure = estimateText(l.font),
): Ribbon[] {
  const pad = Math.round(l.font * 0.5);
  const maxText = l.laneW * 0.62;
  const spots = new Map(personSpots(l, s).map((sp) => [sp.id, sp]));
  const make = (p: ScenePerson, kind: Ribbon['kind'], ax: number, ay: number, empty: boolean): Ribbon => {
    const text = shorten(p.name, measure, maxText);
    const w = Math.ceil(measure(text) + pad * 2);
    return { id: p.id, text, kind, empty, anchorX: ax, anchorY: ay, x: ax - w / 2, y: ay, w, h: l.ribbonH };
  };

  // A person with no name to show has no ribbon (the title page's picture).
  const post: Ribbon[] = [];
  const house: Ribbon[] = [];
  const front: Ribbon[] = [];
  for (const p of s.people) {
    if (!p.name) continue;
    const here = p.at.kind === 'post' ? p.at : null;
    const atOwn = !!here && !!p.assigned && here.wall === p.assigned.wall && here.slot === p.assigned.slot;
    if (p.assigned) {
      const count = s.walls.find((x) => x.id === p.assigned?.wall)?.slots ?? 2;
      const ax = slotX(l, p.assigned.wall, p.assigned.slot, Math.max(count, p.assigned.slot + 1));
      post.push(make(p, 'post', ax, l.yWallTop, !atOwn));
    }
    const sp = spots.get(p.id);
    if (!sp || atOwn || !p.watcher) continue;
    if (here) post.push(make(p, 'figure', sp.x, l.yWallTop, false));
    else if (p.at.kind === 'home' || p.at.kind === 'village')
      house.push(make(p, 'figure', sp.x, l.yHouse, false));
    else front.push(make(p, 'figure', sp.x, l.yFront, false));
  }

  // Two rows on the wall face: take the first row unless a neighbour is already there.
  const rows: Ribbon[][] = [[], []];
  // Ribbons have swallow tails: leave room for both neighbours' tails.
  const gap = Math.round(l.ribbonH * 0.6) + 3;
  for (const r of [...post].sort((a, b) => a.anchorX - b.anchorX)) {
    const fits = (row: Ribbon[]) => row.every((o) => r.x >= o.x + o.w + gap || r.x + r.w + gap <= o.x);
    const row = fits(rows[0] ?? [])
      ? 0
      : fits(rows[1] ?? [])
        ? 1
        : (rows[0]?.length ?? 0) <= (rows[1]?.length ?? 0)
          ? 0
          : 1;
    rows[row]?.push(r);
    r.y = l.yWallTop + 4 + row * (l.ribbonH + 2);
  }
  const edge = Math.round(l.ribbonH * 0.3) + 3;
  for (const row of rows) spreadRow(row, edge, l.w - edge, gap);
  // The house row is cut in two by the bell frame: names keep to their own side of it.
  const band = bellBand(l);
  const mid = (band.lo + band.hi) / 2;
  for (const r of house) r.y = l.yHouse + 2;
  const tail = Math.round(l.ribbonH * 0.3) + 1;
  const inOrder = [...house].sort((x, y) => x.anchorX - y.anchorX);
  const natural = inOrder.filter((r) => r.anchorX < mid).length;
  const wish = inOrder.map((r) => r.x);
  // Try the split the figures suggest first, then move one name at a time across the frame until both sides fit.
  const splits = inOrder.map((_, i) => i).concat(inOrder.length);
  splits.sort((x, y) => Math.abs(x - natural) - Math.abs(y - natural));
  let placed = inOrder.length === 0;
  for (const k of splits) {
    for (const [i, r] of inOrder.entries()) r.x = wish[i] ?? r.x;
    const okLeft = spreadRow(inOrder.slice(0, k), edge, band.lo - tail, gap);
    const okRight = spreadRow(inOrder.slice(k), band.hi + tail, l.w - edge, gap);
    if (okLeft && okRight) {
      placed = true;
      break;
    }
  }
  // Too many names for the row: use all of it, and let the ribbons lie over the frame.
  if (!placed) {
    for (const [i, r] of inOrder.entries()) r.x = wish[i] ?? r.x;
    spreadRow(house, edge, l.w - edge, gap);
  }
  for (const r of front) r.y = l.yFront + 3;
  spreadRow(front, edge, l.w - edge, gap);
  return [...post, ...house, ...front];
}

/** The strip the bell frame stands in, left to right, with its roof. Figures and names keep out of it. */
export function bellBand(l: SceneLayout): { lo: number; hi: number } {
  const half = Math.max(16, l.figH * 0.95) / 2 + Math.max(2, l.figH * 0.09) * 2.2 + 1;
  return { lo: l.bell.x - half, hi: l.bell.x + half };
}

/** The box a resting figure fills, for the overlap test and the hit test. */
export function figureBox(sp: Spot): Rect {
  return { x: sp.x - sp.h * 0.3, y: sp.y - sp.h, w: sp.h * 0.6, h: sp.h };
}

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

const inRect = (r: Rect, x: number, y: number, grow = 0) =>
  x >= r.x - grow && x <= r.x + r.w + grow && y >= r.y - grow && y <= r.y + r.h + grow;

/**
 * What is at a point of the scene box (CSS pixels from its top left): a person first, then the store, the bell,
 * the hall, a house, a slot on the wall, then the wall and its approach. Null below the wall on open ground.
 */
export function hitTest(l: SceneLayout, s: SceneState, x: number, y: number): SceneHit {
  if (x < 0 || y < 0 || x > l.w || y > l.h) return null;
  const grow = Math.max(4, 22 - l.figH * 0.5);
  let best: { id: string; d: number } | null = null;
  for (const sp of personSpots(l, s)) {
    if (!inRect(figureBox(sp), x, y, grow)) continue;
    const d = Math.abs(x - sp.x);
    if (!best || d < best.d) best = { id: sp.id, d };
  }
  if (best) return { kind: 'person', id: best.id };
  // A ribbon stands for its person too: a bigger target on a phone.
  for (const r of placeRibbons(l, s)) if (inRect(r, x, y, 1)) return { kind: 'person', id: r.id };
  if (inRect(l.store, x, y, 2)) return { kind: 'store' };
  const b = l.bell;
  if (Math.abs(x - b.x) <= Math.max(14, b.ropeW * 2) && y >= b.top && y <= l.yFront) return { kind: 'bell' };
  if (inRect(l.hall, x, y, 2)) return { kind: 'hall' };
  for (const h of houseRects(l, s))
    if (!h.ruin && inRect(h, x, y, 1)) return { kind: 'house', wall: h.wall, index: h.index };
  if (y > l.yWallBase) return null;
  const wall = WALL_IDS[clamp(Math.floor(x / l.laneW), 0, WALL_IDS.length - 1)] ?? 'west';
  const count = s.walls.find((w) => w.id === wall)?.slots ?? 0;
  if (y >= l.yWallTop - l.figH * 1.2 && count > 0) {
    let slot = 0;
    let near = Number.POSITIVE_INFINITY;
    for (let i = 0; i < count; i++) {
      const d = Math.abs(x - slotX(l, wall, i, count));
      if (d < near) {
        near = d;
        slot = i;
      }
    }
    if (near <= l.laneW * 0.2) return { kind: 'slot', wall, slot };
  }
  return { kind: 'wall', wall };
}

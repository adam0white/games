/**
 * Silhouettes and building parts shared by both looks. Each function traces and fills in the colours it is handed;
 * a look adds its own shadow, rim light or glow around the call.
 *
 * Villagers read by outline: an adult stands straight in a hooded cloak with a spear; an elder stoops over a
 * stick; a young watcher is slight and carries a sling staff; the lamplighter (you) wears a wide hat and a long
 * coat and carries the lantern on a pole. Posture says the rest: leaning, slumped asleep, crouched and shaking,
 * sitting hurt, lying down, kneeling.
 */
import type { HouseRect, Rect, SceneLayout } from './layout.ts';
import type { Build } from './types.ts';

type Ctx = CanvasRenderingContext2D;

export type Pose =
  | 'stand'
  | 'walk'
  | 'tired'
  | 'asleep'
  | 'afraid'
  | 'frozen'
  | 'hurt'
  | 'down'
  | 'pray'
  | 'sit'
  | 'unseen'
  | 'nod'
  | 'refuse';

export interface FigureSpec {
  x: number;
  y: number;
  h: number;
  build: Build;
  female: boolean;
  pose: Pose;
  facing: 1 | -1;
  t: number;
  seed: number;
}

export interface FigureColors {
  body: string;
  /** Face and hands; pass the body colour to hide them. */
  accent: string;
  /** Spear, stick, pole. */
  tool: string;
  /** A wound. */
  mark: string;
}

function head(ctx: Ctx, f: FigureSpec, c: FigureColors, hx: number, hy: number, plain: boolean): void {
  const r = f.build === 'child' ? 0.14 : 0.108;
  ctx.fillStyle = c.body;
  ctx.beginPath();
  ctx.arc(hx, hy, r, 0, Math.PI * 2);
  ctx.fill();
  if (f.build === 'keeper') {
    ctx.beginPath();
    ctx.ellipse(hx, hy - r * 0.55, 0.23, 0.045, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(hx - 0.1, hy - r * 1.75, 0.2, r * 1.3);
  } else if (f.build === 'adult' && !f.female) {
    // A hood with a peak.
    ctx.beginPath();
    ctx.moveTo(hx - r * 1.15, hy + r * 0.9);
    ctx.quadraticCurveTo(hx - r * 1.3, hy - r * 1.2, hx - r * 0.2, hy - r * 1.55);
    ctx.quadraticCurveTo(hx + r * 0.9, hy - r * 1.2, hx + r * 0.75, hy - r * 0.2);
    ctx.lineTo(hx - r * 0.1, hy + r * 1.1);
    ctx.closePath();
    ctx.fill();
  } else if (f.female && f.build !== 'child') {
    // A shawl falling to the shoulders.
    ctx.beginPath();
    ctx.moveTo(hx - r * 0.2, hy - r * 1.2);
    ctx.quadraticCurveTo(hx - r * 1.7, hy - r * 0.6, hx - r * 1.75, hy + r * 1.9);
    ctx.lineTo(hx + r * 0.2, hy + r * 1.3);
    ctx.quadraticCurveTo(hx + r * 1.1, hy - r * 1.1, hx - r * 0.2, hy - r * 1.2);
    ctx.fill();
  } else if (f.build === 'young') {
    // A cap.
    ctx.beginPath();
    ctx.ellipse(hx + r * 0.25, hy - r * 0.7, r * 1.15, r * 0.5, -0.15, 0, Math.PI * 2);
    ctx.fill();
  }
  if (plain) return;
  ctx.fillStyle = c.accent;
  ctx.beginPath();
  ctx.ellipse(hx + r * 0.5, hy + r * 0.1, r * 0.4, r * 0.58, 0, 0, Math.PI * 2);
  ctx.fill();
  if (f.build === 'elder') {
    // A beard or a white head.
    ctx.beginPath();
    ctx.moveTo(hx + r * 0.1, hy + r * 0.5);
    ctx.lineTo(hx + r * 0.9, hy + r * 0.4);
    ctx.lineTo(hx + r * 0.55, hy + r * 1.7);
    ctx.closePath();
    ctx.fill();
  }
}

function line(ctx: Ctx, color: string, width: number, x0: number, y0: number, x1: number, y1: number): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}

function spearTip(ctx: Ctx, color: string, x: number, y: number, dx: number): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x - 0.035, y);
  ctx.lineTo(x + dx, y - 0.14);
  ctx.lineTo(x + 0.035, y);
  ctx.closePath();
  ctx.fill();
}

/** A person, feet at (x, y), `h` pixels tall when standing. */
export function drawFigure(ctx: Ctx, f: FigureSpec, c: FigureColors): void {
  const t = f.t + f.seed * 10;
  const shake =
    f.pose === 'frozen' ? Math.sin(t * 41) * 0.02 : f.pose === 'afraid' ? Math.sin(t * 23) * 0.009 : 0;
  const plain = f.pose === 'unseen';
  const wide = f.female && f.build !== 'child';
  ctx.save();
  ctx.translate(f.x + shake * f.h, f.y);
  ctx.scale(f.h * f.facing, f.h);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (f.pose === 'down') {
    ctx.fillStyle = c.body;
    ctx.beginPath();
    ctx.ellipse(0.02, -0.11, 0.46, 0.11, 0, 0, Math.PI * 2);
    ctx.fill();
    head(ctx, f, c, -0.52, -0.13, plain);
    line(ctx, c.tool, 0.035, 0.2, -0.02, 0.95, -0.05);
    ctx.restore();
    return;
  }

  if (f.pose === 'frozen') {
    // Crouched small, arms over the head, the spear dropped.
    line(ctx, c.tool, 0.035, 0.32, -0.02, 1.0, -0.07);
    ctx.fillStyle = c.body;
    ctx.beginPath();
    ctx.ellipse(0, -0.25, 0.27, 0.26, 0, 0, Math.PI * 2);
    ctx.fill();
    head(ctx, f, c, 0.06, -0.5, plain);
    ctx.strokeStyle = c.body;
    ctx.lineWidth = 0.085;
    ctx.beginPath();
    ctx.moveTo(-0.16, -0.36);
    ctx.quadraticCurveTo(-0.02, -0.74, 0.22, -0.56);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (f.pose === 'asleep' || f.pose === 'sit' || f.pose === 'hurt' || f.pose === 'pray') {
    const asleep = f.pose === 'asleep';
    const breath = asleep ? 1 + Math.sin(t * 1.5) * 0.03 : 1;
    if (asleep) {
      line(ctx, c.tool, 0.035, -0.3, 0, 0.04, -1.04);
      spearTip(ctx, c.tool, 0.04, -1.04, 0.04);
    } else if (f.pose === 'hurt') line(ctx, c.tool, 0.035, -0.5, -0.02, 0.3, -0.05);
    ctx.fillStyle = c.body;
    ctx.beginPath();
    if (f.pose === 'pray') {
      ctx.moveTo(-0.2, 0);
      ctx.lineTo(0.26, 0);
      ctx.lineTo(0.2, -0.16);
      ctx.lineTo(0.12, -0.56);
      ctx.quadraticCurveTo(0, -0.64, -0.12, -0.56);
      ctx.closePath();
    } else if (f.pose === 'hurt') {
      ctx.moveTo(-0.26, 0);
      ctx.lineTo(0.5, 0);
      ctx.lineTo(0.5, -0.1);
      ctx.lineTo(0.08, -0.16);
      ctx.quadraticCurveTo(0.02, -0.5, -0.14, -0.56);
      ctx.quadraticCurveTo(-0.34, -0.5, -0.3, -0.2);
      ctx.closePath();
    } else {
      ctx.moveTo(-0.22, 0);
      ctx.lineTo(0.26, 0);
      ctx.lineTo(0.24, -0.26);
      ctx.quadraticCurveTo(0.14, -0.56 * breath, -0.04, -0.58 * breath);
      ctx.quadraticCurveTo(-0.26, -0.44, -0.22, 0);
    }
    ctx.fill();
    if (f.pose === 'hurt') {
      head(ctx, f, c, -0.18, -0.66, plain);
      ctx.fillStyle = c.mark;
      ctx.fillRect(0.2, -0.17, 0.14, 0.1);
    } else if (f.pose === 'pray') {
      head(ctx, f, c, 0.06, -0.68, plain);
      line(ctx, c.accent, 0.05, 0.1, -0.44, 0.22, -0.52);
    } else if (asleep) head(ctx, f, c, 0.1, -0.5 * breath, plain);
    else head(ctx, f, c, 0, -0.7, plain);
    ctx.restore();
    return;
  }

  // Upright: standing, walking, leaning, hunched.
  const elder = f.build === 'elder';
  const keeper = f.build === 'keeper';
  const slim = f.build === 'young' || f.build === 'child' ? 0.82 : 1;
  const walk = f.pose === 'walk' ? Math.sin(t * 9) : 0;
  const lean =
    (elder ? 0.24 : 0) +
    (f.pose === 'tired' ? 0.2 : f.pose === 'afraid' ? -0.1 : f.pose === 'refuse' ? 0.14 : 0) +
    (f.pose === 'walk' ? 0.06 : 0);
  const drop = f.pose === 'tired' ? 0.05 : f.pose === 'nod' ? 0.05 * Math.abs(Math.sin(t * 8)) : 0;
  const turn = f.pose === 'refuse' ? Math.sin(t * 13) * 0.045 : 0;
  const lift = f.pose === 'nod' ? 0.14 * Math.abs(Math.sin(t * 4)) : 0;

  // Legs.
  if (!wide && !keeper) {
    line(ctx, c.body, 0.1, -0.06, -0.36, -0.07 - walk * 0.1, 0);
    line(ctx, c.body, 0.1, 0.06, -0.36, 0.07 + walk * 0.1, 0);
  } else {
    line(ctx, c.body, 0.08, -0.05, -0.2, -0.06 - walk * 0.07, 0);
    line(ctx, c.body, 0.08, 0.05, -0.2, 0.06 + walk * 0.07, 0);
  }

  // What they carry.
  if (f.build === 'adult') {
    const sx = f.pose === 'tired' ? 0.2 : 0.29;
    const base = -lift;
    line(ctx, c.tool, 0.036, 0.29, base, sx, -1.14 - lift);
    spearTip(ctx, c.tool, sx, -1.14 - lift, (sx - 0.29) * 0.14);
  } else if (f.build === 'young') {
    line(ctx, c.tool, 0.034, 0.27, -lift, 0.3, -0.92 - lift);
    ctx.strokeStyle = c.tool;
    ctx.lineWidth = 0.028;
    ctx.beginPath();
    ctx.arc(0.36, -0.9 - lift, 0.07, Math.PI * 0.9, Math.PI * 2.3);
    ctx.stroke();
  } else if (elder) {
    line(ctx, c.tool, 0.04, 0.34, 0, 0.3, -0.6);
    ctx.strokeStyle = c.tool;
    ctx.lineWidth = 0.04;
    ctx.beginPath();
    ctx.arc(0.25, -0.6, 0.05, Math.PI, Math.PI * 2);
    ctx.stroke();
  } else if (keeper) {
    line(ctx, c.tool, 0.036, 0.2, -0.22, 0.36, -1.24);
    line(ctx, c.tool, 0.03, 0.36, -1.24, 0.37, -1.14);
  }

  ctx.save();
  ctx.translate(0, -0.34);
  ctx.rotate(lean);
  ctx.translate(0, 0.34);
  const sh = 0.17 * slim;
  const hem = keeper ? 0.21 : wide ? 0.28 : 0.22 * slim;
  const hemY = keeper ? -0.1 : wide ? -0.07 : -0.26;
  ctx.fillStyle = c.body;
  ctx.beginPath();
  ctx.moveTo(-sh, -0.74);
  ctx.quadraticCurveTo(0, -0.83, sh, -0.74);
  ctx.lineTo(hem, hemY);
  ctx.quadraticCurveTo(0, hemY + 0.07, -hem, hemY);
  ctx.closePath();
  ctx.fill();
  // The arm that holds the tool.
  if (f.build !== 'child' && !plain)
    line(ctx, c.body, 0.075, 0.1, -0.63, keeper ? 0.24 : 0.27, keeper ? -0.52 : -0.5 - lift);
  head(ctx, f, c, 0.02 + turn + (elder ? 0.03 : 0), -0.87 + drop, plain);
  ctx.restore();
  ctx.restore();
}

/** Where the lamplighter's lantern hangs, for a figure drawn with `drawFigure`. */
export function lanternOf(f: Pick<FigureSpec, 'x' | 'y' | 'h' | 'facing'>): { x: number; y: number } {
  return { x: f.x + f.facing * f.h * 0.37, y: f.y - f.h * 1.08 };
}

/** A wolf in profile, feet at (x, y), `len` pixels long, facing `facing`. */
export function drawWolf(
  ctx: Ctx,
  x: number,
  y: number,
  len: number,
  facing: 1 | -1,
  t: number,
  pose: 'run' | 'stalk' | 'rear' | 'still',
  body: string,
  eye: string | null,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(len * facing, len);
  if (pose === 'rear') {
    ctx.translate(-0.22, 0);
    ctx.rotate(-0.95);
    ctx.translate(0.22, 0);
  }
  const gait = pose === 'run' ? Math.sin(t * 11) : pose === 'stalk' ? Math.sin(t * 4) * 0.4 : 0;
  ctx.lineCap = 'round';
  ctx.strokeStyle = body;
  ctx.lineWidth = 0.055;
  for (const [hx, dir] of [
    [0.22, 1],
    [0.14, -1],
    [-0.2, -1],
    [-0.27, 1],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(hx, -0.22);
    ctx.lineTo(hx + gait * dir * 0.13, 0);
    ctx.stroke();
  }
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-0.34, -0.3);
  ctx.quadraticCurveTo(-0.2, -0.47, 0.05, -0.43);
  ctx.quadraticCurveTo(0.2, -0.45, 0.29, -0.52);
  ctx.lineTo(0.33, -0.66);
  ctx.lineTo(0.39, -0.54);
  ctx.lineTo(0.58, -0.42);
  ctx.lineTo(0.44, -0.34);
  ctx.quadraticCurveTo(0.32, -0.28, 0.24, -0.19);
  ctx.quadraticCurveTo(0, -0.13, -0.3, -0.19);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-0.31, -0.32);
  ctx.quadraticCurveTo(-0.52, -0.34, -0.64, -0.14 + gait * 0.04);
  ctx.quadraticCurveTo(-0.46, -0.2, -0.3, -0.2);
  ctx.closePath();
  ctx.fill();
  if (eye) {
    ctx.fillStyle = eye;
    ctx.beginPath();
    ctx.arc(0.41, -0.46, 0.028, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * A thief, feet at (x, y), `h` tall: a person in a short cloak with a pointed hood that trails back, so it reads as
 * someone and never as a villager (no spear, no face). `still` is climbing: both hands up on the parapet. `stalk`
 * creeps bent forward; `run` runs with one arm out.
 */
export function drawThief(
  ctx: Ctx,
  x: number,
  y: number,
  h: number,
  facing: 1 | -1,
  t: number,
  pose: 'run' | 'stalk' | 'rear' | 'still',
  body: string,
  sack: string | null,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(h * facing, h);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const climbing = pose === 'still' || pose === 'rear';
  const walk = pose === 'run' ? Math.sin(t * 10) : pose === 'stalk' ? Math.sin(t * 4) * 0.5 : 0;
  ctx.strokeStyle = body;
  // Legs: apart and bent, or braced against the wall when climbing.
  ctx.lineWidth = 0.1;
  ctx.beginPath();
  if (climbing) {
    ctx.moveTo(-0.05, -0.4);
    ctx.lineTo(0.12, -0.24);
    ctx.lineTo(0.08, -0.02);
    ctx.moveTo(0.04, -0.4);
    ctx.lineTo(-0.06, -0.2);
    ctx.lineTo(-0.02, 0);
  } else {
    ctx.moveTo(-0.04, -0.4);
    ctx.lineTo(-0.14 - walk * 0.12, -0.2);
    ctx.lineTo(-0.18 - walk * 0.18, 0);
    ctx.moveTo(0.04, -0.4);
    ctx.lineTo(0.16 + walk * 0.12, -0.2);
    ctx.lineTo(0.14 + walk * 0.18, 0);
  }
  ctx.stroke();
  // The upper body leans forward from the hips when creeping or running.
  ctx.save();
  ctx.translate(0, -0.4);
  ctx.rotate(climbing ? 0.08 : pose === 'stalk' ? 0.42 : 0.28);
  ctx.translate(0, 0.4);
  if (sack) {
    ctx.fillStyle = sack;
    traceSack(ctx, -0.24, -0.62, 0.34, 0.4);
    ctx.fill();
  }
  // Cloak: shoulders to a short ragged hem.
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-0.15, -0.76);
  ctx.quadraticCurveTo(0, -0.82, 0.14, -0.75);
  ctx.lineTo(0.18, -0.38);
  ctx.lineTo(0.08, -0.34);
  ctx.lineTo(0, -0.39);
  ctx.lineTo(-0.1, -0.33);
  ctx.lineTo(-0.2, -0.38);
  ctx.closePath();
  ctx.fill();
  // Head, and the hood's long point trailing back and up.
  ctx.beginPath();
  ctx.arc(0.03, -0.88, 0.115, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-0.08, -0.8);
  ctx.quadraticCurveTo(-0.12, -0.97, 0.0, -1.0);
  ctx.lineTo(-0.36, -1.1);
  ctx.closePath();
  ctx.fill();
  // Arms.
  ctx.lineWidth = 0.075;
  ctx.beginPath();
  if (climbing) {
    ctx.moveTo(0.08, -0.72);
    ctx.lineTo(0.22, -0.92);
    ctx.lineTo(0.24, -1.08);
    ctx.moveTo(-0.08, -0.72);
    ctx.lineTo(0.0, -0.96);
    ctx.lineTo(0.08, -1.1);
  } else {
    ctx.moveTo(0.08, -0.7);
    ctx.lineTo(0.3, -0.6 + walk * 0.06);
    ctx.lineTo(0.44, -0.62 + walk * 0.08);
    ctx.moveTo(-0.08, -0.7);
    ctx.lineTo(-0.22, -0.52 - walk * 0.06);
  }
  ctx.stroke();
  ctx.restore();
  ctx.restore();
}

/** A grain sack centred on (x, y). */
export function traceSack(ctx: Ctx, x: number, y: number, w: number, h: number): void {
  const rx = w / 2;
  const ry = h / 2;
  // A tied neck, round shoulders, a flat seat.
  ctx.beginPath();
  ctx.moveTo(x - rx * 0.3, y - ry);
  ctx.lineTo(x + rx * 0.3, y - ry);
  ctx.lineTo(x + rx * 0.2, y - ry * 0.62);
  ctx.quadraticCurveTo(x + rx * 0.98, y - ry * 0.6, x + rx * 0.98, y + ry * 0.1);
  ctx.quadraticCurveTo(x + rx * 0.98, y + ry, x + rx * 0.5, y + ry);
  ctx.lineTo(x - rx * 0.5, y + ry);
  ctx.quadraticCurveTo(x - rx * 0.98, y + ry, x - rx * 0.98, y + ry * 0.1);
  ctx.quadraticCurveTo(x - rx * 0.98, y - ry * 0.6, x - rx * 0.2, y - ry * 0.62);
  ctx.closePath();
}

export interface SackGrid {
  /** One cell per sack the store has room marked for, in counting order (bottom up, left to right). */
  cells: { x: number; y: number; w: number; h: number }[];
  /** Stepped lines standing after the `food`-th and `seed`-th sack. */
  food: [number, number][];
  seed: [number, number][];
  inner: Rect;
}

/** The store's opening: everything inside the posts and under the roof. */
export function storeInner(store: Rect): Rect {
  const roof = Math.max(6, store.h * 0.26);
  const post = Math.max(2, store.w * 0.022);
  return { x: store.x + post + 1, y: store.y + roof, w: store.w - post * 2 - 2, h: store.h - roof - 1 };
}

/**
 * Sacks stacked in columns from the left, so the pile's right edge is the count: it retreats toward the seed line
 * and then the food line as sacks are lost.
 */
export function sackGrid(
  store: Rect,
  grain: { sacks: number; atDusk: number; food: number; seed: number },
): SackGrid {
  const inner = storeInner(store);
  const capacity = Math.max(1, Math.ceil(Math.max(grain.atDusk, grain.sacks, grain.seed + 1)));
  let best = { rows: 1, w: 0, h: 0, area: -1 };
  for (let rows = 1; rows <= 6; rows++) {
    const cols = Math.ceil(capacity / rows);
    const h = Math.min(inner.h / rows, (inner.w / cols) * 0.95);
    const w = Math.min(inner.w / cols, h * 1.35);
    if (w * h > best.area) best = { rows, w, h, area: w * h };
  }
  const { rows, w, h } = best;
  const cols = Math.ceil(capacity / rows);
  const x0 = inner.x + (inner.w - cols * w) / 2;
  const floor = inner.y + inner.h;
  const cells: SackGrid['cells'] = [];
  for (let i = 0; i < capacity; i++) {
    const col = Math.floor(i / rows);
    const row = i % rows;
    cells.push({ x: x0 + col * w, y: floor - (row + 1) * h, w, h });
  }
  const stair = (count: number): [number, number][] => {
    const k = Math.max(0, Math.min(capacity, Math.round(count)));
    const col = Math.floor(k / rows);
    const rem = k % rows;
    const top = floor - rows * h - 2;
    if (rem === 0)
      return [
        [x0 + col * w, top],
        [x0 + col * w, floor],
      ];
    return [
      [x0 + col * w, top],
      [x0 + col * w, floor - rem * h],
      [x0 + (col + 1) * w, floor - rem * h],
      [x0 + (col + 1) * w, floor],
    ];
  };
  return { cells, food: stair(grain.food), seed: stair(grain.seed), inner };
}

export function tracePoly(ctx: Ctx, pts: readonly (readonly [number, number])[]): void {
  ctx.beginPath();
  for (const [i, p] of pts.entries()) {
    if (i === 0) ctx.moveTo(p[0], p[1]);
    else ctx.lineTo(p[0], p[1]);
  }
  ctx.closePath();
}

export interface HouseParts {
  wall: Rect;
  roof: [number, number][];
  window: Rect;
  door: Rect;
  chimney: Rect;
  /** Where the smoke starts. */
  smoke: [number, number];
}

export function houseParts(r: HouseRect): HouseParts {
  const roofH = r.h * 0.46;
  const wall: Rect = { x: r.x + r.w * 0.08, y: r.y + roofH, w: r.w * 0.84, h: r.h - roofH };
  const left = r.index % 2 === 0;
  const ww = Math.max(3, wall.w * 0.24);
  const wh = Math.max(3, wall.h * 0.5);
  const dw = Math.max(3, wall.w * 0.2);
  const chim: Rect = {
    x: r.x + r.w * (left ? 0.66 : 0.24),
    y: r.y + roofH * 0.1,
    w: Math.max(2.5, r.w * 0.1),
    h: roofH * 0.6,
  };
  return {
    wall,
    roof: [
      [r.x, r.y + roofH + 1],
      [r.x + r.w * 0.5, r.y],
      [r.x + r.w, r.y + roofH + 1],
    ],
    window: { x: wall.x + wall.w * (left ? 0.16 : 0.6), y: wall.y + wall.h * 0.2, w: ww, h: wh },
    door: { x: wall.x + wall.w * (left ? 0.62 : 0.18), y: wall.y + wall.h * 0.25, w: dw, h: wall.h * 0.75 },
    chimney: chim,
    smoke: [chim.x + chim.w / 2, chim.y],
  };
}

/** The bell's frame: two posts, a beam, the bell under a little roof, and the rope's strands. */
export function bellParts(l: SceneLayout): {
  posts: Rect[];
  beam: Rect;
  roof: [number, number][];
  bell: { x: number; y: number; r: number };
} {
  const b = l.bell;
  const span = Math.max(16, l.figH * 0.95);
  const pw = Math.max(2, l.figH * 0.09);
  const r = Math.max(4.5, l.figH * 0.24);
  return {
    posts: [
      { x: b.x - span / 2 - pw / 2, y: b.top + 2, w: pw, h: l.yFront - b.top - 2 },
      { x: b.x + span / 2 - pw / 2, y: b.top + 2, w: pw, h: l.yFront - b.top - 2 },
    ],
    beam: { x: b.x - span / 2 - pw, y: b.top + 2, w: span + pw * 2, h: pw },
    roof: [
      [b.x - span / 2 - pw * 2.2, b.top + 3],
      [b.x, b.top - Math.max(4, l.figH * 0.22)],
      [b.x + span / 2 + pw * 2.2, b.top + 3],
    ],
    bell: { x: b.x, y: b.top + pw + 2 + r * 0.9, r },
  };
}

/** A bell hanging from (x, y - r), swung by `angle`. */
export function traceBell(ctx: Ctx, x: number, y: number, r: number, angle: number): void {
  ctx.save();
  ctx.translate(x, y - r);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(-r * 0.3, 0);
  ctx.quadraticCurveTo(-r * 0.75, r * 0.2, -r * 0.8, r * 1.35);
  ctx.lineTo(-r * 1.05, r * 1.7);
  ctx.lineTo(r * 1.05, r * 1.7);
  ctx.lineTo(r * 0.8, r * 1.35);
  ctx.quadraticCurveTo(r * 0.75, r * 0.2, r * 0.3, 0);
  ctx.closePath();
  ctx.restore();
}

/** Deterministic 0..1 for scenery that must not flicker between frames. */
export function rnd(i: number, salt = 0): number {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/** A pine: a stack of three cut triangles on a base line. */
export function tracePine(ctx: Ctx, x: number, y: number, h: number): void {
  const w = h * 0.42;
  ctx.moveTo(x - w, y);
  ctx.lineTo(x - w * 0.25, y - h * 0.42);
  ctx.lineTo(x - w * 0.7, y - h * 0.42);
  ctx.lineTo(x - w * 0.15, y - h * 0.74);
  ctx.lineTo(x - w * 0.45, y - h * 0.74);
  ctx.lineTo(x, y - h);
  ctx.lineTo(x + w * 0.45, y - h * 0.74);
  ctx.lineTo(x + w * 0.15, y - h * 0.74);
  ctx.lineTo(x + w * 0.7, y - h * 0.42);
  ctx.lineTo(x + w * 0.25, y - h * 0.42);
  ctx.lineTo(x + w, y);
  ctx.closePath();
}

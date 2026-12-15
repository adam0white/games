/**
 * The moving picture between the scene state and the painters: where each figure is on its walk, how strong the
 * lantern's wedge is, the weather's particles, and the short moments in flight. Both looks paint the same model, so
 * a figure, a wolf or a ribbon is in the same place in either.
 */
import {
  fieldPoint,
  type HouseRect,
  houseRects,
  keeperX,
  type Measure,
  personSpots,
  placeRibbons,
  type Ribbon,
  type SceneLayout,
  slotX,
  wallSpan,
} from './layout.ts';
import type { Pose } from './shapes.ts';
import type {
  SceneEventKind,
  ScenePerson,
  ScenePhase,
  SceneState,
  SceneThreat,
  WallId,
  Weather,
} from './types.ts';

export interface Tone {
  dusk: number;
  night: number;
  dawn: number;
  day: number;
}

export function toneFor(phase: ScenePhase): Tone {
  const t: Tone = { dusk: 0, night: 0, dawn: 0, day: 0 };
  if (phase === 'dusk') t.dusk = 1;
  else if (phase === 'nightfall') {
    t.dusk = 0.3;
    t.night = 0.7;
  } else if (phase === 'before-dawn') {
    t.night = 0.72;
    t.dawn = 0.28;
  } else if (phase === 'dawn') t.dawn = 1;
  else if (phase === 'day') t.day = 1;
  else t.night = 1;
  return t;
}

export interface Actor {
  id: string;
  x: number;
  y: number;
  h: number;
  tx: number;
  ty: number;
  speed: number;
  moving: boolean;
  facing: 1 | -1;
  seed: number;
}

export interface Effect {
  kind: SceneEventKind;
  where: WallId | null;
  who: string | null;
  t0: number;
  dur: number;
}

export interface Flake {
  x: number;
  y: number;
  /** Depth 0 far .. 1 near: size and speed. */
  z: number;
  p: number;
}

export interface Model {
  l: SceneLayout;
  s: SceneState;
  /** Seconds since the scene was mounted (stands still under reduced motion). */
  t: number;
  tone: Tone;
  actors: Map<string, Actor>;
  keeper: { x: number; facing: 1 | -1; moving: boolean; wedge: number; wall: WallId };
  threats: Map<number, { d: number; last: SceneThreat }>;
  effects: Effect[];
  ribbons: Ribbon[];
  houses: HouseRect[];
  /** Per house, 0 dark .. 1 lit, eased. */
  glow: number[];
  flakes: Flake[];
  still: boolean;
}

export const EFFECT_SECONDS: Record<SceneEventKind, number> = {
  'wolf-approach': 2.6,
  'wolf-turned': 2.4,
  breach: 3.8,
  'thief-at-wall': 2.8,
  'thief-repelled': 2.2,
  freeze: 2,
  'leave-post': 2.2,
  relief: 2,
  bell: 2.8,
  'grain-taken': 2.4,
  arrival: 3,
  dawn: 4.5,
  call: 1.3,
  nod: 1.5,
  refuse: 1.7,
  'no-answer': 1.8,
};

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => t * t * (3 - 2 * t);

function seedOf(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return ((h >>> 0) % 1000) / 1000;
}

export function newModel(l: SceneLayout, s: SceneState): Model {
  const m: Model = {
    l,
    s,
    t: 0,
    tone: toneFor(s.phase),
    actors: new Map(),
    keeper: {
      x: keeperX(l, s.lantern.x),
      facing: 1,
      moving: false,
      wedge: s.lantern.lit ? 1 : 0,
      wall: s.lantern.lit ?? 'gate',
    },
    threats: new Map(),
    effects: [],
    ribbons: [],
    houses: [],
    glow: [],
    flakes: [],
    still: false,
  };
  retarget(m, undefined, true);
  return m;
}

const FLAKES: Record<Weather, number> = { clear: 0, snow: 70, wind: 46, storm: 130 };

/** Point the model at a new state or a new size. `snap` puts everything where it belongs at once. */
export function retarget(m: Model, measure?: Measure, snap = false): void {
  const { l, s } = m;
  m.houses = houseRects(l, s);
  m.ribbons = placeRibbons(l, s, measure);
  while (m.glow.length < m.houses.length) m.glow.push(m.houses[m.glow.length]?.lit ? 1 : 0);
  m.glow.length = m.houses.length;
  const seen = new Set<string>();
  for (const sp of personSpots(l, s)) {
    seen.add(sp.id);
    let a = m.actors.get(sp.id);
    if (!a) {
      a = {
        id: sp.id,
        x: sp.x,
        y: sp.y,
        h: sp.h,
        tx: sp.x,
        ty: sp.y,
        speed: 60,
        moving: false,
        facing: 1,
        seed: seedOf(sp.id),
      };
      m.actors.set(sp.id, a);
    }
    if (a.tx !== sp.x || a.ty !== sp.y) {
      a.tx = sp.x;
      a.ty = sp.y;
      const dist = Math.hypot(a.tx - a.x, a.ty - a.y);
      a.speed = Math.max(34, Math.min(520, dist / 2.4));
    }
    a.h = sp.h;
    if (snap || m.still) {
      a.x = a.tx;
      a.y = a.ty;
      a.moving = false;
    }
  }
  for (const id of [...m.actors.keys()]) if (!seen.has(id)) m.actors.delete(id);
  const ids = new Set(s.threats.map((t) => t.id));
  for (const t of s.threats) {
    const old = m.threats.get(t.id);
    m.threats.set(t.id, { d: old && !snap && !m.still ? old.d : t.distance, last: t });
  }
  for (const id of [...m.threats.keys()]) if (!ids.has(id)) m.threats.delete(id);
  if (snap || m.still) {
    m.keeper.x = keeperX(l, s.lantern.x);
    m.keeper.wedge = s.lantern.lit ? 1 : 0;
    m.tone = toneFor(s.phase);
    for (const [i, h] of m.houses.entries()) m.glow[i] = h.lit ? 1 : 0;
  } else if (s.phase === 'dawn' && m.tone.dawn < 0.6) {
    // Dawn starts with daylight on the horizon. The sky still brightens as the sun rises.
    m.tone = { dusk: 0, night: 0.4, dawn: 0.6, day: 0 };
  }
  if (s.lantern.lit) m.keeper.wall = s.lantern.lit;
  const want = Math.round(FLAKES[s.weather] * Math.min(1.6, 0.45 + (l.w * l.h) / 260000));
  while (m.flakes.length < want) {
    const i = m.flakes.length;
    m.flakes.push({
      x: (i * 0.618034) % 1,
      y: (i * 0.381966 + 0.13) % 1,
      z: (i * 0.7548) % 1,
      p: (i * 0.5698) % 1,
    });
  }
  m.flakes.length = Math.min(m.flakes.length, want);
}

/** Advance the model by `dt` seconds. */
export function step(m: Model, dt: number): void {
  m.t += dt;
  const { l, s } = m;
  const target = toneFor(s.phase);
  const k = Math.min(1, dt * 0.9);
  for (const key of ['dusk', 'night', 'dawn', 'day'] as const) m.tone[key] += (target[key] - m.tone[key]) * k;
  for (const a of m.actors.values()) {
    const dx = a.tx - a.x;
    const dy = a.ty - a.y;
    const dist = Math.hypot(dx, dy);
    const go = a.speed * dt;
    a.moving = dist > 0.5;
    if (!a.moving) {
      a.x = a.tx;
      a.y = a.ty;
      continue;
    }
    if (Math.abs(dx) > 1) a.facing = dx > 0 ? 1 : -1;
    const f = Math.min(1, go / dist);
    a.x += dx * f;
    a.y += dy * f;
  }
  const kx = keeperX(l, s.lantern.x);
  const before = m.keeper.x;
  m.keeper.x += (kx - m.keeper.x) * Math.min(1, dt * 5);
  m.keeper.moving = Math.abs(kx - m.keeper.x) > 0.6;
  if (Math.abs(m.keeper.x - before) > 0.05) m.keeper.facing = m.keeper.x > before ? 1 : -1;
  m.keeper.wedge += ((s.lantern.lit ? 1 : 0) - m.keeper.wedge) * Math.min(1, dt * 3.2);
  for (const th of m.threats.values()) th.d += (th.last.distance - th.d) * Math.min(1, dt * 1.6);
  for (const [i, h] of m.houses.entries())
    m.glow[i] = (m.glow[i] ?? 0) + ((h.lit ? 1 : 0) - (m.glow[i] ?? 0)) * Math.min(1, dt * 0.8);
  m.effects = m.effects.filter((e) => m.t - e.t0 < e.dur);
  const wind = s.weather === 'wind' ? 0.5 : s.weather === 'storm' ? 0.85 : 0.05;
  const fall = s.weather === 'storm' ? 0.34 : s.weather === 'wind' ? 0.16 : 0.11;
  for (const fl of m.flakes) {
    const sp = 0.5 + fl.z;
    fl.y += fall * sp * dt;
    fl.x += (wind * sp + Math.sin(m.t * 0.9 + fl.p * 20) * 0.015) * dt;
    if (fl.y > 1) fl.y -= 1;
    if (fl.x > 1) fl.x -= 1;
  }
}

export function progressOf(m: Model, e: Effect): number {
  return m.still ? 0.55 : clamp01((m.t - e.t0) / e.dur);
}

export function activeEffect(m: Model, kind: SceneEventKind, who?: string | null): Effect | undefined {
  return m.effects.find((e) => e.kind === kind && (who === undefined || e.who === who));
}

export function poseOf(m: Model, p: ScenePerson, a: Actor): Pose {
  if (activeEffect(m, 'nod', p.id)) return 'nod';
  if (activeEffect(m, 'refuse', p.id)) return 'refuse';
  if (activeEffect(m, 'freeze', p.id)) return 'frozen';
  if (a.moving) return 'walk';
  if (p.at.kind !== 'post') return p.condition === 'hurt' || p.condition === 'down' ? 'hurt' : 'stand';
  switch (p.condition) {
    case 'tired':
      return 'tired';
    case 'asleep':
      return 'asleep';
    case 'afraid':
      return 'afraid';
    case 'frozen':
      return 'frozen';
    case 'hurt':
      return 'hurt';
    case 'down':
      return 'down';
    case 'praying':
      return 'pray';
    case 'resting':
      return 'sit';
    case 'unseen':
      return 'unseen';
    default:
      return 'stand';
  }
}

/** Whether a breath shows: a body that is awake enough, out in the cold, and not hidden in the dark. */
export function breathes(s: SceneState, p: ScenePerson): boolean {
  return s.phase !== 'day' && p.condition !== 'unseen' && p.condition !== 'down';
}

export interface Sprite {
  kind: 'wolf' | 'thief' | 'unknown';
  x: number;
  y: number;
  /** A wolf's length or a thief's height, in pixels. */
  size: number;
  facing: 1 | -1;
  pose: 'run' | 'stalk' | 'rear' | 'still';
  alpha: number;
  /**
   * `field` sprites are drawn before the wall and are hidden by it; `parapet` ones are climbing it and are drawn
   * over the wall walk (the Keeper and the watchers), cut off at the wall top; `front` ones are inside the village.
   */
  layer: 'field' | 'front' | 'parapet';
  /** In the lantern's wedge: drawn with its shape and eyes. */
  lit: boolean;
  carrying: boolean;
  phase: number;
}

function laneX(l: SceneLayout, wall: WallId, id: number): number {
  const { cx } = wallSpan(l, wall);
  return cx + (((id * 0.618034) % 1) - 0.5) * l.laneW * 0.5;
}

/** Every wolf, thief and unknown mover to draw this frame, from the state and from the moments in flight. */
export function sprites(m: Model): Sprite[] {
  const { l } = m;
  const out: Sprite[] = [];
  const litWall = m.keeper.wedge > 0.5 ? m.keeper.wall : null;
  const busy = (wall: WallId, ...kinds: SceneEventKind[]) =>
    m.effects.some((e) => e.where === wall && kinds.includes(e.kind));
  for (const th of m.threats.values()) {
    const t = th.last;
    const xNear = laneX(l, t.wall, t.id);
    const facing: 1 | -1 = xNear < wallSpan(l, t.wall).cx ? 1 : -1;
    const wolfSize = l.figH * 1.3;
    if (t.state === 'fled') {
      if (busy(t.wall, 'wolf-turned', 'thief-repelled')) continue;
      const p = fieldPoint(l, xNear, Math.min(1, th.d + 0.25));
      out.push({
        kind: t.kind,
        x: p.x,
        y: p.y,
        size: (t.kind === 'thief' ? l.figH : wolfSize) * p.scale,
        facing: facing === 1 ? -1 : 1,
        pose: 'run',
        alpha: 0.45,
        layer: 'field',
        lit: t.wall === litWall,
        carrying: false,
        phase: t.id,
      });
      continue;
    }
    if (t.state === 'over') {
      if (busy(t.wall, 'breach', 'grain-taken')) continue;
      out.push({
        kind: t.kind === 'unknown' ? 'wolf' : t.kind,
        x: l.store.x - l.figH * 0.3,
        y: l.yFront,
        size: t.kind === 'thief' ? l.figH : wolfSize,
        facing: 1,
        pose: 'stalk',
        alpha: 1,
        layer: 'front',
        lit: true,
        carrying: t.carrying,
        phase: t.id,
      });
      continue;
    }
    if (t.state === 'at-wall') {
      if (busy(t.wall, 'thief-at-wall', 'thief-repelled', 'breach')) continue;
      // Between the Keeper's place and a slot, so the wall's own figures never hide it.
      const x = wallSpan(l, t.wall).cx + (t.id % 2 ? 0.145 : -0.145) * l.laneW;
      const up = t.kind === 'unknown' ? 0.15 : 0.5 + 0.3 * t.climb;
      const tall = t.kind === 'wolf' ? wolfSize * 0.62 : l.figH;
      out.push({
        kind: t.kind,
        x,
        y: l.yWallTop + tall * (1 - up),
        size: t.kind === 'thief' ? l.figH : wolfSize,
        facing: t.id % 2 ? -1 : 1,
        pose: t.kind === 'wolf' ? 'rear' : 'still',
        alpha: 1,
        // A climbing thief is person-sized and would hide behind the walk's figures; a rearing wolf is big enough.
        layer: t.kind === 'thief' ? 'parapet' : 'field',
        lit: t.wall === litWall && t.kind !== 'unknown',
        carrying: false,
        phase: t.id,
      });
      continue;
    }
    const p = fieldPoint(l, xNear, th.d);
    out.push({
      kind: t.kind,
      x: p.x,
      y: p.y,
      size: (t.kind === 'thief' ? l.figH : wolfSize) * p.scale,
      facing,
      pose: t.kind === 'thief' ? 'stalk' : 'run',
      alpha: 1,
      layer: 'field',
      lit: t.wall === litWall && t.kind !== 'unknown',
      carrying: false,
      phase: t.id,
    });
  }
  for (const e of m.effects) {
    if (!e.where) continue;
    const p = progressOf(m, e);
    const { cx } = wallSpan(l, e.where);
    const wolfSize = l.figH * 1.3;
    if (e.kind === 'wolf-turned') {
      // In toward the wall for a moment, then round and away to the trees.
      const d = p < 0.25 ? lerp(0.34, 0.26, p / 0.25) : lerp(0.26, 1, ease((p - 0.25) / 0.75));
      const at = fieldPoint(l, cx + l.laneW * 0.12, d);
      out.push({
        kind: 'wolf',
        x: at.x,
        y: at.y,
        size: wolfSize * at.scale,
        facing: p < 0.25 ? -1 : 1,
        pose: 'run',
        alpha: p > 0.8 ? (1 - p) / 0.2 : 1,
        layer: 'field',
        lit: e.where === litWall,
        carrying: false,
        phase: 3,
      });
    } else if (e.kind === 'thief-repelled') {
      const d = lerp(0.04, 0.9, ease(p));
      const at = fieldPoint(l, cx - l.laneW * 0.145, d);
      out.push({
        kind: 'thief',
        x: at.x,
        y: at.y + (p < 0.12 ? l.figH * 0.3 : 0),
        size: l.figH * at.scale,
        facing: -1,
        pose: 'run',
        alpha: p > 0.8 ? (1 - p) / 0.2 : 1,
        layer: 'field',
        lit: e.where === litWall,
        carrying: false,
        phase: 5,
      });
    } else if (e.kind === 'thief-at-wall') {
      const up = ease(clamp01(p / 0.45));
      out.push({
        kind: 'thief',
        x: cx - l.laneW * 0.145,
        y: l.yWallTop + l.figH * (0.95 - 0.75 * up),
        size: l.figH,
        facing: 1,
        pose: 'still',
        alpha: 1,
        layer: 'parapet',
        lit: e.where === litWall,
        carrying: false,
        phase: 5,
      });
    } else if (e.kind === 'breach') {
      const top = { x: cx, y: l.yWallTop };
      const inside = { x: lerp(cx, l.store.x, 0.25), y: l.yHouse + (l.yFront - l.yHouse) * 0.4 };
      const store = { x: l.store.x - l.figH * 0.2, y: l.yFront };
      let x: number;
      let y: number;
      let facing: 1 | -1 = store.x > cx ? 1 : -1;
      let pose: Sprite['pose'] = 'run';
      if (p < 0.2) {
        const q = p / 0.2;
        x = lerp(top.x, inside.x, q);
        y = lerp(top.y, inside.y, q) - Math.sin(q * Math.PI) * l.figH * 1.1;
      } else if (p < 0.45) {
        const q = ease((p - 0.2) / 0.25);
        x = lerp(inside.x, store.x, q);
        y = lerp(inside.y, store.y, q);
      } else if (p < 0.58) {
        x = store.x;
        y = store.y;
        pose = 'stalk';
        facing = 1;
      } else if (p < 0.82) {
        const q = ease((p - 0.58) / 0.24);
        x = lerp(store.x, inside.x, q);
        y = lerp(store.y, inside.y, q);
        facing = facing === 1 ? -1 : 1;
      } else {
        const q = (p - 0.82) / 0.18;
        x = lerp(inside.x, top.x, q);
        y = lerp(inside.y, top.y, q) - Math.sin(q * Math.PI) * l.figH * 1.1;
        facing = facing === 1 ? -1 : 1;
      }
      out.push({
        kind: 'wolf',
        x,
        y,
        size: wolfSize,
        facing,
        pose,
        alpha: 1,
        layer: 'front',
        lit: true,
        carrying: p >= 0.52,
        phase: 1,
      });
    }
  }
  return out;
}

export interface Ring {
  x: number;
  y: number;
  r: number;
  alpha: number;
  tone: 'warm' | 'cold' | 'alarm' | 'plain';
}

export interface Overlays {
  rings: Ring[];
  /** Called words on their way: small arcs between the Keeper and a person. */
  arcs: { x: number; y: number; angle: number; r: number; alpha: number }[];
  /** Sacks in the air on their way over a wall. */
  sacks: { x: number; y: number; rot: number }[];
  /** A thief's ladder against the outside of a wall: its top, and how far it has tipped back (0 up .. 1 gone). */
  ladders: { x: number; tip: number }[];
  /** Eyes at the treeline. */
  eyes: { x: number; y: number; alpha: number; size: number }[];
  /** The bell's swing in radians, and its sound going out along the wall. */
  bell: number;
  gateOpen: number;
  /** 0..1 while the first light sweeps in from the east. */
  dawn: number;
  /** Ribbons that flutter: someone just left or took that post. */
  flutter: Set<string>;
}

export function lanternPoint(m: Model): { x: number; y: number } {
  return { x: m.keeper.x + m.keeper.facing * m.l.figH * 0.37, y: m.l.yWallTop - m.l.figH * 1.1 };
}

/**
 * The ground the lantern lights: its wall's whole approach, out to where the game lets shapes be seen, with a
 * rounded far edge. Points run from the wall's left end, out, across and back.
 */
export function wedgePoints(m: Model, reachMax = 0.82): [number, number][] {
  const { l } = m;
  const { x0, x1 } = wallSpan(l, m.keeper.wall);
  const reach = reachMax * m.keeper.wedge;
  const pts: [number, number][] = [[x0 + 2, l.yWallTop + 1]];
  const steps = 10;
  for (let i = 0; i <= steps; i++) {
    const q = i / steps;
    const bulge = Math.sin(q * Math.PI);
    const at = fieldPoint(
      l,
      x0 - l.laneW * 0.06 + (x1 - x0 + l.laneW * 0.12) * q,
      reach * (0.86 + 0.14 * bulge),
    );
    pts.push([at.x, at.y]);
  }
  pts.push([x1 - 2, l.yWallTop + 1]);
  return pts;
}

export function overlays(m: Model): Overlays {
  const { l } = m;
  const o: Overlays = {
    rings: [],
    arcs: [],
    sacks: [],
    ladders: [],
    eyes: [],
    bell: 0,
    gateOpen: 0,
    dawn: 0,
    flutter: new Set(),
  };
  if (m.s.bell.swinging && !m.still) o.bell = Math.sin(m.t * 7) * 0.3;
  const pulse = (x: number, y: number, p: number, tone: Ring['tone'], size = 1, waves = 2) => {
    for (let i = 0; i < waves; i++) {
      const q = clamp01(p * 1.25 - i * 0.25);
      if (q <= 0 || q >= 1) continue;
      o.rings.push({ x, y, r: l.figH * (0.35 + 1.25 * q) * size, alpha: (1 - q) * 0.9, tone });
    }
  };
  // Anything at a wall keeps calling for attention until it is dealt with: seen, an alarm; unseen, only a stir.
  for (const sp of sprites(m)) {
    const th = [...m.threats.values()].find((x) => x.last.id === sp.phase && x.last.state === 'at-wall');
    if (!th) continue;
    const q = m.still ? 0.4 : (m.t * 0.8 + sp.phase * 0.37) % 1;
    o.rings.push({
      x: sp.x,
      y: l.yWallTop - l.figH * 0.25,
      r: l.figH * (0.3 + 0.7 * q),
      alpha: (1 - q) * (sp.lit ? 0.95 : 0.6),
      tone: sp.lit ? 'alarm' : 'plain',
    });
  }
  for (const e of m.effects) {
    const p = progressOf(m, e);
    const a = e.who ? m.actors.get(e.who) : undefined;
    const span = e.where ? wallSpan(l, e.where) : null;
    switch (e.kind) {
      case 'wolf-approach': {
        if (!span) break;
        const at = fieldPoint(l, span.cx, 0.93);
        const blink = Math.sin(p * Math.PI) * (Math.sin(p * 26) > -0.6 ? 1 : 0.15);
        for (const dx of [-0.2, 0.08, 0.3])
          o.eyes.push({
            x: at.x + dx * l.laneW * 0.5,
            y: at.y - l.figH * 0.14 + Math.abs(dx) * 4,
            alpha: blink * (dx === 0.08 ? 1 : 0.6),
            size: Math.max(1.1, l.figH * 0.05),
          });
        pulse(at.x, at.y, p, 'cold', 0.8, 1);
        break;
      }
      case 'wolf-turned':
      case 'thief-repelled':
        if (span) pulse(span.cx, l.yWallTop - l.figH * 0.5, p, 'warm', 1.5, 3);
        if (span && e.kind === 'thief-repelled')
          o.ladders.push({ x: span.cx - l.laneW * 0.145, tip: ease(clamp01(p * 2.2)) });
        break;
      case 'thief-at-wall':
        if (!span) break;
        o.ladders.push({ x: span.cx - l.laneW * 0.145, tip: 0 });
        pulse(span.cx - l.laneW * 0.145, l.yWallTop, p, 'alarm', 1.1, 2);
        break;
      case 'breach':
        // Three waves that grow to most of the lane, the size of the wall section that fell.
        if (span) pulse(span.cx, l.yWallTop, clamp01(p * 1.5), 'alarm', (l.laneW * 0.46) / (1.6 * l.figH), 3);
        break;
      case 'freeze':
        if (a) pulse(a.x, a.y - a.h * 0.4, p, 'cold', 1, 3);
        break;
      case 'leave-post':
        if (e.who) o.flutter.add(e.who);
        if (a) pulse(a.x, a.y - a.h * 0.4, clamp01(p * 1.6), 'plain', 0.8, 1);
        break;
      case 'relief':
        if (e.who) o.flutter.add(e.who);
        if (a) pulse(a.tx, a.ty - a.h * 0.4, p, 'warm', 1.1, 2);
        break;
      case 'bell': {
        o.bell = Math.sin(p * Math.PI * 7) * 0.55 * (1 - p);
        for (let i = 0; i < 4; i++) {
          const q = clamp01(p * 1.5 - i * 0.16);
          if (q <= 0 || q >= 1) continue;
          o.rings.push({
            x: l.bell.x,
            y: l.bell.top + l.figH * 0.4,
            r: l.w * 0.6 * q,
            alpha: (1 - q) * 0.7,
            tone: 'plain',
          });
        }
        break;
      }
      case 'grain-taken': {
        const to = span ? { x: span.cx, y: l.yWallTop } : { x: l.w * 0.5, y: l.yWallTop };
        const from = { x: l.store.x + l.store.w * 0.7, y: l.store.y + l.store.h * 0.6 };
        for (let i = 0; i < 2; i++) {
          const q = clamp01(p * 1.3 - i * 0.22);
          if (q <= 0 || q >= 1) continue;
          o.sacks.push({
            x: lerp(from.x, to.x, q),
            y: lerp(from.y, to.y - l.figH * 0.4, q) - Math.sin(q * Math.PI) * l.figH * 1.6,
            rot: q * 5 + i,
          });
        }
        if (span) pulse(to.x, to.y, clamp01(p * 1.2 - 0.3), 'alarm', 1.2, 1);
        break;
      }
      case 'arrival':
        o.gateOpen = Math.sin(clamp01(p * 1.3) * Math.PI);
        if (a) pulse(a.x, a.y - a.h * 0.4, clamp01(p * 1.5 - 0.4), 'warm', 0.9, 1);
        break;
      case 'dawn':
        o.dawn = p;
        break;
      case 'call': {
        if (!a) break;
        const from = lanternPoint(m);
        const to = { x: a.x, y: a.y - a.h * 0.8 };
        const angle = Math.atan2(to.y - from.y, to.x - from.x);
        for (let i = 0; i < 3; i++) {
          const q = clamp01(p * 1.35 - i * 0.14);
          if (q <= 0 || q >= 1) continue;
          o.arcs.push({
            x: lerp(from.x, to.x, q),
            y: lerp(from.y, to.y, q) - Math.sin(q * Math.PI) * l.figH * 0.5,
            angle,
            r: l.figH * (0.16 + 0.12 * i),
            alpha: Math.sin(q * Math.PI),
          });
        }
        break;
      }
      case 'nod':
        if (a) pulse(a.x, a.y - a.h * 0.5, p, 'warm', 0.9, 2);
        break;
      case 'refuse':
        if (a) pulse(a.x, a.y - a.h * 0.5, p, 'cold', 0.7, 1);
        break;
      case 'no-answer':
        if (a)
          o.rings.push({
            x: a.x,
            y: a.y - a.h * 0.6,
            r: l.figH * (0.5 + p * 0.5),
            alpha: (1 - p) * 0.35,
            tone: 'plain',
          });
        break;
    }
  }
  return o;
}

/** A newcomer starts their walk at the gate. */
export function startAtGate(m: Model, who: string): void {
  const a = m.actors.get(who);
  if (!a || m.still) return;
  a.x = slotX(m.l, 'gate', 0, 1);
  a.y = m.l.yWallBase + 2;
  const dist = Math.hypot(a.tx - a.x, a.ty - a.y);
  a.speed = Math.max(34, dist / 2.6);
}

/** Whether a point lies on a name ribbon or the store's sacks, where weather is not drawn. */
export function covered(m: Model, x: number, y: number): boolean {
  const st = m.l.store;
  if (x >= st.x && x <= st.x + st.w && y >= st.y && y <= st.y + st.h) return true;
  for (const r of m.ribbons)
    if (x >= r.x - 4 && x <= r.x + r.w + 4 && y >= r.y - 2 && y <= r.y + r.h + 2) return true;
  return false;
}

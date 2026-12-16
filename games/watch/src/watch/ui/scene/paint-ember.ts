/**
 * The `ember` look: the night first, then the light. Everything is painted near-black with soft gradients; the
 * lantern, the windows, the hall door and the store lamp are added on top as pools of warm light, and only what
 * stands in a pool is drawn clearly. The far layers drift a little against the near ones.
 */
import { blend, css, type Keyed, mix, type RGB, unsnow } from './color.ts';
import { fieldPoint, type Ribbon, slotX, wallSpan } from './layout.ts';
import {
  breathes,
  covered,
  lanternPoint,
  type Model,
  overlays,
  poseOf,
  type Sprite,
  sprites,
  wedgePoints,
} from './model.ts';
import {
  bellParts,
  drawFigure,
  drawThief,
  drawWolf,
  houseParts,
  rnd,
  sackGrid,
  storeInner,
  traceBell,
  tracePine,
  tracePoly,
  traceSack,
} from './shapes.ts';
import { isNight, WALL_IDS, type WallId } from './types.ts';

type Ctx = CanvasRenderingContext2D;

type Key =
  | 'skyTop'
  | 'skyLow'
  | 'ridge'
  | 'trees'
  | 'field0'
  | 'field1'
  | 'wall'
  | 'wallEdge'
  | 'ground0'
  | 'ground1'
  | 'house'
  | 'roof'
  | 'figure'
  | 'unseen'
  | 'moon'
  | 'label';

const PAL: Keyed<Key> = {
  night: {
    skyTop: '#04060d',
    skyLow: '#111a31',
    ridge: '#0b1122',
    trees: '#030409',
    field0: '#0d1424',
    field1: '#1a2439',
    wall: '#08090e',
    wallEdge: '#39466a',
    ground0: '#0c111f',
    ground1: '#171f33',
    house: '#090a10',
    roof: '#283350',
    figure: '#040509',
    unseen: '#2e3a58',
    moon: '#d5def5',
    label: '#6f7da3',
  },
  dusk: {
    skyTop: '#1a1630',
    skyLow: '#b0583a',
    ridge: '#3a2438',
    trees: '#120c16',
    field0: '#3b2c44',
    field1: '#584660',
    wall: '#140e16',
    wallEdge: '#a8705a',
    ground0: '#3a2d42',
    ground1: '#5a4a5e',
    house: '#150f18',
    roof: '#8a6d74',
    figure: '#0c080e',
    unseen: '#0c080e',
    moon: '#ffd9a8',
    label: '#d9a383',
  },
  dawn: {
    skyTop: '#4d6290',
    skyLow: '#f0b088',
    ridge: '#4a5478',
    trees: '#0e1322',
    field0: '#46557a',
    field1: '#8391b6',
    wall: '#10131d',
    wallEdge: '#d8a88c',
    ground0: '#56658a',
    ground1: '#94a0be',
    house: '#141722',
    roof: '#b4bdd4',
    figure: '#0a0c14',
    unseen: '#0a0c14',
    moon: '#ffe6c4',
    label: '#f0cdb4',
  },
  day: {
    skyTop: '#6f8fb4',
    skyLow: '#c5d4e2',
    ridge: '#7388a4',
    trees: '#1c2a38',
    field0: '#a9b7c8',
    field1: '#d3dbe4',
    wall: '#2a221e',
    wallEdge: '#a39384',
    ground0: '#b9c3cf',
    ground1: '#dde2e6',
    house: '#2d2420',
    roof: '#eef0f0',
    figure: '#1a1516',
    unseen: '#1a1516',
    moon: '#ffffff',
    label: '#3a4a60',
  },
};

const FIRE: RGB = [255, 176, 92];
const FIRE_HOT: RGB = [255, 232, 180];
const SACK: RGB = [196, 150, 92];
const SEED_GREEN: RGB = [112, 160, 96];
const FOOD_RED: RGB = [196, 86, 58];
const ALARM: RGB = [255, 84, 60];
/** A wolf or thief in the light is a dark red body, never a villager's black. */
const THREAT: RGB = [74, 12, 10];
const COLD: RGB = [150, 200, 255];

export function paintEmber(ctx: Ctx, m: Model, dpr: number): void {
  void dpr;
  const { l, s } = m;
  const P = unsnow(blend(PAL, m.tone), m.s.bare);
  const O = overlays(m);
  const all = sprites(m);
  const dark = m.tone.night + m.tone.dusk * 0.5 + m.tone.dawn * 0.12;
  const fireOn = s.phase === 'day' ? 0 : 0.35 + 0.65 * dark;
  const u = l.compact ? 1 : 1.5;
  const drift = m.still ? 0 : Math.sin(m.t * 0.13) * l.w * 0.006;
  const flick = m.still ? 1 : 0.93 + 0.07 * Math.sin(m.t * 9.1) * Math.sin(m.t * 3.7);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  /** A soft round pool of light, added to what is there. */
  const pool = (x: number, y: number, r: number, c: RGB, a: number, squash = 1) => {
    if (a <= 0.003 || r <= 0) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.translate(x, y);
    ctx.scale(1, squash);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, css(c, a));
    g.addColorStop(0.4, css(c, a * 0.42));
    g.addColorStop(1, css(c, 0));
    ctx.fillStyle = g;
    ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.restore();
  };
  const vgrad = (y0: number, y1: number, a: RGB, b: RGB) => {
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, css(a));
    g.addColorStop(1, css(b));
    return g;
  };

  // --- Sky.
  ctx.fillStyle = vgrad(0, l.yTree, P.skyTop, P.skyLow);
  ctx.fillRect(0, 0, l.w, l.yTree + 4);
  if (m.tone.night > 0.05) {
    for (let i = 0; i < 46; i++) {
      const tw = m.still ? 0.7 : 0.55 + 0.45 * Math.sin(m.t * (0.6 + rnd(i, 8) * 1.4) + i);
      ctx.fillStyle = css(P.moon, m.tone.night * tw * (0.35 + rnd(i, 3) * 0.6));
      const r = (0.4 + rnd(i, 1) * 0.6) * u;
      ctx.fillRect(rnd(i, 2) * l.w + drift, rnd(i, 4) * l.yTree * 0.8, r, r);
    }
  }
  const moonR = Math.max(6, Math.min(20, l.h * 0.036));
  const mx = l.w * 0.82 + drift;
  const my = l.yTree * 0.36;
  if (m.tone.night > 0.2) {
    const full = 1 - Math.abs(s.moon - 0.5) * 2;
    pool(mx, my, moonR * (5 + 5 * full), P.moon, 0.16 * m.tone.night * (0.4 + 0.6 * full));
    ctx.save();
    ctx.beginPath();
    ctx.arc(mx, my, moonR, 0, Math.PI * 2);
    ctx.fillStyle = css(P.moon, m.tone.night);
    ctx.fill();
    ctx.clip();
    const off = (s.moon < 0.5 ? s.moon : s.moon - 1) * 4 * moonR;
    if (Math.abs(off) < moonR * 1.98) {
      ctx.beginPath();
      ctx.arc(mx + (off >= 0 ? moonR * 2 - off : -moonR * 2 - off), my, moonR * 1.05, 0, Math.PI * 2);
      ctx.fillStyle = css(mix(P.skyTop, P.skyLow, 0.3), 0.96);
      ctx.fill();
    }
    ctx.restore();
  }
  const lowSun = m.tone.dawn + m.tone.dusk;
  if (lowSun > 0.05) {
    const east = m.tone.dawn >= m.tone.dusk;
    const grow = east && O.dawn > 0 ? 0.4 + 0.6 * O.dawn : 1;
    pool(
      l.w * (east ? 0.92 : 0.08),
      l.yTree * 1.02,
      l.w * 0.55 * grow,
      [255, 170, 110],
      0.5 * lowSun * grow,
      0.5,
    );
    pool(
      l.w * (east ? 0.92 : 0.08),
      l.yTree * 1.0,
      l.w * 0.16 * grow,
      [255, 226, 180],
      0.6 * lowSun * grow,
      0.6,
    );
    if (east && m.tone.dawn > 0.3) {
      // The sun itself, its top just over the ridge.
      ctx.fillStyle = css([255, 226, 170], m.tone.dawn);
      ctx.beginPath();
      ctx.arc(l.w * 0.9, l.yTree * (0.86 - 0.18 * (O.dawn > 0 ? O.dawn : 1)), moonR * 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // --- Far ridge, treeline, ground mist.
  ctx.fillStyle = css(P.ridge);
  ctx.beginPath();
  ctx.moveTo(-10, l.yTree + 2);
  ctx.lineTo(-10, l.yTree * 0.84);
  ctx.bezierCurveTo(
    l.w * 0.2 + drift,
    l.yTree * 0.62,
    l.w * 0.36 + drift,
    l.yTree * 0.98,
    l.w * 0.52 + drift,
    l.yTree * 0.82,
  );
  ctx.bezierCurveTo(
    l.w * 0.7 + drift,
    l.yTree * 0.66,
    l.w * 0.86 + drift,
    l.yTree * 0.92,
    l.w + 10,
    l.yTree * 0.76,
  );
  ctx.lineTo(l.w + 10, l.yTree + 2);
  ctx.fill();
  const pines = Math.round(Math.max(22, l.w / 13));
  const pineH = Math.max(10, l.yTree * 0.4);
  for (const layer of [0, 1]) {
    ctx.beginPath();
    for (let i = -1; i <= pines + 1; i++) {
      const x =
        ((i + (layer ? 0.5 : 0) + (rnd(i + 3, 5 + layer) - 0.5) * 0.6) / pines) * l.w +
        drift * (layer ? 0.5 : 0.8);
      tracePine(
        ctx,
        x,
        l.yTree + (layer ? 4 : 0),
        pineH * (0.6 + rnd(i + 3, 7 + layer) * 0.7) * (layer ? 1.15 : 0.9),
      );
    }
    ctx.fillStyle = css(layer ? P.trees : mix(P.trees, P.ridge, 0.6));
    ctx.fill();
  }

  // --- The snowfield: dark far off, a little moonlight on the near snow.
  ctx.fillStyle = vgrad(l.yTree, l.yWallTop, P.field0, P.field1);
  ctx.fillRect(0, l.yTree + 3, l.w, l.yWallTop - l.yTree);
  {
    const g = ctx.createLinearGradient(0, l.yTree, 0, l.yTree + (l.yWallTop - l.yTree) * 0.35);
    g.addColorStop(0, css(P.trees, 0.9));
    g.addColorStop(1, css(P.trees, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, l.yTree, l.w, (l.yWallTop - l.yTree) * 0.35);
  }
  if (m.tone.night > 0.2)
    pool(mx, l.yWallTop - (l.yWallTop - l.yTree) * 0.25, l.w * 0.32, P.moon, 0.07 * m.tone.night, 0.3);
  const strip = (wall: WallId, off: number, width: number, color: RGB, alpha: number) => {
    const { cx } = wallSpan(l, wall);
    const a0 = fieldPoint(l, cx + (off - width) * l.laneW, 0);
    const a1 = fieldPoint(l, cx + (off + width) * l.laneW, 0);
    const b0 = fieldPoint(l, cx + (off - width * 0.4) * l.laneW, 1);
    const b1 = fieldPoint(l, cx + (off + width * 0.4) * l.laneW, 1);
    ctx.beginPath();
    ctx.moveTo(a0.x, a0.y);
    ctx.quadraticCurveTo(a0.x + l.laneW * 0.06, (a0.y + b0.y) / 2, b0.x, b0.y);
    ctx.lineTo(b1.x, b1.y);
    ctx.quadraticCurveTo(a1.x + l.laneW * 0.06, (a1.y + b1.y) / 2, a1.x, a1.y);
    ctx.closePath();
    ctx.fillStyle = css(color, alpha);
    ctx.fill();
  };
  strip('gate', 0, 0.1, P.trees, 0.32);
  strip('mill', 0.3, 0.04, P.moon, 0.045);
  for (const wall of s.tracks) {
    const { cx } = wallSpan(l, wall);
    for (let i = 0; i < 9; i++) {
      const d = 0.95 - i * 0.075;
      const at = fieldPoint(l, cx - l.laneW * 0.22 + Math.sin(i * 1.3) * l.laneW * 0.05, d);
      const r = Math.max(0.9, 1.5 * u * at.scale);
      ctx.fillStyle = css(P.trees, 0.85);
      ctx.beginPath();
      ctx.ellipse(at.x + (i % 2 ? r * 1.6 : -r * 1.6), at.y, r * 1.2, r * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = css(P.moon, 0.16);
      ctx.fillRect(at.x + (i % 2 ? r * 1.6 : -r * 1.6) - r, at.y + r * 0.7, r * 2, 0.8);
    }
  }

  // --- The lantern on the snow: a fan of firelight held inside its wall's approach.
  const lamp = lanternPoint(m);
  const wedge = m.keeper.wedge * fireOn;
  if (wedge > 0.02) {
    const pts = wedgePoints(m);
    ctx.save();
    tracePoly(ctx, pts);
    ctx.clip();
    const reach = (l.yWallTop - l.yTree) * 1.05;
    ctx.fillStyle = css(FIRE, 0.07 * wedge);
    ctx.fill();
    pool(lamp.x, l.yWallTop, reach * 1.35, FIRE, 0.6 * wedge * flick, 0.86);
    pool(lamp.x, l.yWallTop, reach * 0.7, FIRE_HOT, 0.3 * wedge * flick, 0.7);
    ctx.restore();
    // The edge of the dark: a thin warm line where sight ends.
    ctx.strokeStyle = css(FIRE, 0.16 * wedge);
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const [i, p] of pts.entries()) {
      if (i === 0 || i === pts.length - 1) continue;
      if (i === 1) ctx.moveTo(p[0], p[1]);
      else ctx.lineTo(p[0], p[1]);
    }
    ctx.stroke();
  }

  const rimmed = (
    lit: boolean,
    from: number,
    x: number,
    draw: (color: string, dx: number) => void,
    body: RGB,
  ) => {
    // A threat's edge burns red where a villager's burns gold.
    if (lit && fireOn > 0.1) draw(css(ALARM, 0.95 * fireOn), (from > x ? 1 : -1) * Math.max(1, 1.3 * u));
    draw(css(body), 0);
  };
  /** An edge all round: the shape drawn in `color`, `r` pixels out, before the shape itself. */
  const edged = (draw: (dx: number, dy: number, color: string) => void, color: string, r: number) => {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      draw(Math.cos(a) * r, Math.sin(a) * r, color);
    }
  };
  const drawSprite = (sp: Sprite) => {
    ctx.globalAlpha = sp.alpha;
    const t = m.still ? 0.3 : m.t + sp.phase;
    // On the parapet a threat stands against the walk's own figures: a burning edge keeps its outline whole.
    const edge = sp.lit ? css(ALARM, 0.95) : css(COLD, 0.55);
    const er = Math.max(1, 1.1 * u);
    if (sp.kind === 'unknown') {
      // Movement in the dark: a darker patch that shifts, and snow kicked up into the moonlight.
      const wob = m.still ? 0 : Math.sin(m.t * 3 + sp.phase) * sp.size * 0.07;
      ctx.fillStyle = css(P.trees, 0.75);
      ctx.beginPath();
      ctx.ellipse(sp.x + wob, sp.y - sp.size * 0.16, sp.size * 0.45, sp.size * 0.18, 0, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < 3; i++) {
        const q = m.still ? 0.4 : (m.t * 1.3 + i * 0.33 + sp.phase) % 1;
        ctx.fillStyle = css(P.moon, (1 - q) * 0.5);
        ctx.beginPath();
        ctx.arc(
          sp.x + (i - 1) * sp.size * 0.3,
          sp.y - q * sp.size * 0.34,
          Math.max(0.8, sp.size * 0.04),
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    } else if (sp.kind === 'wolf') {
      rimmed(
        sp.lit,
        lamp.x,
        sp.x,
        (color, dx) =>
          drawWolf(ctx, sp.x + dx, sp.y + (dx ? 0.6 : 0), sp.size, sp.facing, t, sp.pose, color, null),
        sp.lit ? THREAT : P.figure,
      );
      if (sp.lit) {
        // Eyes give the light back.
        const ex = sp.x + sp.facing * sp.size * 0.41;
        const ey = sp.y - sp.size * 0.46;
        if (sp.pose !== 'rear') pool(ex, ey, sp.size * 0.16, [255, 230, 140], 0.9);
      }
      if (sp.carrying) {
        traceSack(
          ctx,
          sp.x + sp.facing * sp.size * 0.5,
          sp.y - sp.size * 0.42,
          sp.size * 0.3,
          sp.size * 0.26,
        );
        ctx.fillStyle = css(SACK);
        ctx.fill();
      }
    } else {
      if (sp.layer === 'parapet')
        edged(
          (dx, dy, c) => drawThief(ctx, sp.x + dx, sp.y + dy, sp.size, sp.facing, t, sp.pose, c, null),
          edge,
          er,
        );
      rimmed(
        sp.lit,
        lamp.x,
        sp.x,
        (color, dx) =>
          drawThief(
            ctx,
            sp.x + dx,
            sp.y,
            sp.size,
            sp.facing,
            t,
            sp.pose,
            color,
            dx === 0 && sp.carrying ? css(SACK) : null,
          ),
        sp.lit ? THREAT : P.figure,
      );
    }
    ctx.globalAlpha = 1;
  };
  for (const e of O.eyes) {
    for (const dx of [-1, 1]) pool(e.x + dx * e.size * 1.7, e.y, e.size * 3.2, [255, 222, 130], e.alpha);
  }
  for (const sp of all.filter((x) => x.layer === 'field').sort((a, b) => a.y - b.y)) drawSprite(sp);
  for (const ld of O.ladders) {
    ctx.save();
    ctx.translate(ld.x, l.yWallTop + l.figH * 0.4);
    ctx.rotate(-ld.tip * 1.2);
    ctx.strokeStyle = css(mix(P.figure, FIRE, 0.35), 1 - ld.tip * 0.6);
    ctx.lineWidth = 1.4 * u;
    const lh = l.figH;
    const lw = l.figH * 0.22;
    for (const dx of [-lw, lw]) {
      ctx.beginPath();
      ctx.moveTo(dx, 0);
      ctx.lineTo(dx, -lh);
      ctx.stroke();
    }
    for (let i = 1; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(-lw, -lh * (i / 5));
      ctx.lineTo(lw, -lh * (i / 5));
      ctx.stroke();
    }
    ctx.restore();
  }

  // --- The mill outside its wall.
  {
    const { x1 } = wallSpan(l, 'mill');
    const mw = Math.min(l.laneW * 0.3, l.figH * 1.5);
    const mh = l.figH * 1.75;
    const x = x1 - mw * 1.12;
    tracePoly(ctx, [
      [x, l.yWallTop + 2],
      [x, l.yWallTop - mh * 0.62],
      [x + mw / 2, l.yWallTop - mh],
      [x + mw, l.yWallTop - mh * 0.62],
      [x + mw, l.yWallTop + 2],
    ]);
    ctx.fillStyle = css(P.house);
    ctx.fill();
    tracePoly(ctx, [
      [x - mw * 0.1, l.yWallTop - mh * 0.58],
      [x + mw / 2, l.yWallTop - mh * 1.04],
      [x + mw * 1.1, l.yWallTop - mh * 0.58],
      [x + mw / 2, l.yWallTop - mh * 0.86],
    ]);
    ctx.fillStyle = css(P.roof);
    ctx.fill();
    const wr = mw * 0.44;
    const wx = x - wr * 0.2;
    const wy = l.yWallTop - wr * 1.05;
    ctx.strokeStyle = css(mix(P.house, P.wallEdge, 0.5));
    ctx.lineWidth = 1.4 * u;
    ctx.beginPath();
    ctx.arc(wx, wy, wr, 0, Math.PI * 2);
    ctx.stroke();
    const spin = m.still || isNight(s.phase) ? 0.3 : m.t * 0.4;
    for (let i = 0; i < 4; i++) {
      const a = spin + (i * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(wx - Math.cos(a) * wr, wy - Math.sin(a) * wr);
      ctx.lineTo(wx + Math.cos(a) * wr, wy + Math.sin(a) * wr);
      ctx.stroke();
    }
  }

  // --- The wall.
  const stake = Math.max(4, l.laneW / 13);
  const tip = Math.max(2.5, l.figH * 0.14);
  const wallTop: [number, number][] = [];
  for (let x = 0; x < l.w; x += stake) {
    const wall = s.walls[Math.min(3, Math.floor((x + stake / 2) / l.laneW))];
    const lift = wall?.raised ? tip * 1.3 : 0;
    const fallen = wall?.fallen ? tip * (1.6 + rnd(Math.round(x), 2) * 2.2) : 0;
    wallTop.push(
      [x, l.yWallTop - lift + fallen],
      [x + stake / 2, l.yWallTop - tip - lift + fallen],
      [x + stake, l.yWallTop - lift + fallen],
    );
  }
  ctx.beginPath();
  ctx.moveTo(0, l.yWallBase + 3);
  for (const p of wallTop) ctx.lineTo(p[0], p[1]);
  ctx.lineTo(l.w, l.yWallBase + 3);
  ctx.closePath();
  ctx.fillStyle = vgrad(l.yWallTop - tip, l.yWallBase, mix(P.wall, P.wallEdge, 0.22), P.wall);
  ctx.fill();
  // Moonlight catches the points of the stakes.
  ctx.strokeStyle = css(P.wallEdge, 0.8);
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (const [i, p] of wallTop.entries()) {
    if (i === 0) ctx.moveTo(p[0], p[1]);
    else ctx.lineTo(p[0], p[1]);
  }
  ctx.stroke();
  ctx.strokeStyle = css(P.wallEdge, 0.14);
  for (let x = stake; x < l.w; x += stake * 2) {
    ctx.beginPath();
    ctx.moveTo(x, l.yWallTop + 2);
    ctx.lineTo(x, l.yWallBase);
    ctx.stroke();
  }
  if (wedge > 0.02) {
    // Firelight on the lit wall's timbers.
    const { x0, x1 } = wallSpan(l, m.keeper.wall);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0, l.yWallTop - tip, x1 - x0, l.yWallBase - l.yWallTop + tip);
    ctx.clip();
    pool(lamp.x, l.yWallTop, l.laneW * 0.75, FIRE, 0.5 * wedge * flick, 0.9);
    ctx.restore();
  }
  for (let i = 0; i <= WALL_IDS.length; i++) {
    const x = Math.max(stake * 0.6, Math.min(l.w - stake * 0.6, i * l.laneW));
    const tw = stake * 1.25;
    const th = l.figH * 0.5;
    ctx.fillStyle = vgrad(l.yWallTop - th, l.yWallBase, mix(P.wall, P.wallEdge, 0.3), P.wall);
    ctx.fillRect(x - tw / 2, l.yWallTop - th, tw, l.yWallBase - l.yWallTop + th + 2);
    tracePoly(ctx, [
      [x - tw * 0.75, l.yWallTop - th],
      [x, l.yWallTop - th - tw * 0.8],
      [x + tw * 0.75, l.yWallTop - th],
    ]);
    ctx.fillStyle = css(P.roof);
    ctx.fill();
  }
  {
    const { cx } = wallSpan(l, 'gate');
    const gw = Math.min(l.laneW * 0.26, l.figH * 1.1);
    const gh = l.yWallBase - l.yWallTop - 3;
    ctx.beginPath();
    ctx.moveTo(cx - gw / 2, l.yWallBase);
    ctx.lineTo(cx - gw / 2, l.yWallBase - gh * 0.6);
    ctx.quadraticCurveTo(cx, l.yWallBase - gh * 1.15, cx + gw / 2, l.yWallBase - gh * 0.6);
    ctx.lineTo(cx + gw / 2, l.yWallBase);
    ctx.closePath();
    ctx.fillStyle = css(mix(P.wall, P.wallEdge, 0.26));
    ctx.fill();
    ctx.strokeStyle = css(P.wallEdge, 0.5);
    ctx.lineWidth = 1;
    ctx.stroke();
    if (O.gateOpen > 0.02) {
      ctx.save();
      ctx.clip();
      ctx.fillStyle = css(P.field1);
      ctx.fillRect(cx - (gw / 2) * O.gateOpen, l.yWallBase - gh, gw * O.gateOpen, gh);
      ctx.restore();
      pool(cx, l.yWallBase, gw * 1.6, P.moon, 0.3 * O.gateOpen, 0.5);
    }
  }
  for (const wall of s.walls) {
    if (!wall.breached) continue;
    const { cx } = wallSpan(l, wall.id);
    pool(cx, l.yWallTop + 4, l.figH * 1.1, ALARM, 0.4);
    ctx.strokeStyle = css(ALARM, 0.95);
    ctx.lineWidth = 1.5 * u;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(cx + i * 4 * u - 2 * u, l.yWallTop + 3);
      ctx.lineTo(cx + i * 4 * u + 2 * u, l.yWallTop + 3 + (l.yWallBase - l.yWallTop) * 0.45);
      ctx.stroke();
    }
  }
  // A posted slot whose watcher is gone: a cold outline where they should stand.
  for (const wall of s.walls) {
    for (let i = 0; i < wall.slots; i++) {
      const x = slotX(l, wall.id, i, wall.slots);
      const assigned = s.people.some((p) => p.assigned?.wall === wall.id && p.assigned.slot === i);
      const present = s.people.some((p) => p.at.kind === 'post' && p.at.wall === wall.id && p.at.slot === i);
      ctx.fillStyle = css(P.wallEdge, 0.7);
      ctx.fillRect(x - l.figH * 0.24, l.yWallTop - 1, l.figH * 0.48, Math.max(1.5, 2 * u));
      if (assigned && !present && s.phase !== 'day') {
        ctx.strokeStyle = css(COLD, 0.75);
        ctx.lineWidth = 1.1 * u;
        ctx.setLineDash([2.5 * u, 2.5 * u]);
        ctx.beginPath();
        ctx.ellipse(x, l.yWallTop - l.figH * 0.5, l.figH * 0.22, l.figH * 0.46, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  }

  const hallDoor = { x: l.hall.x + l.hall.w / 2, y: l.yFront };
  const drawPerson = (onWall: boolean) => {
    for (const p of s.people) {
      const a = m.actors.get(p.id);
      if (!a) continue;
      if (a.y <= l.yWallTop + 1 !== onWall) continue;
      const pose = poseOf(m, p, a);
      if (s.selected === p.id) {
        ctx.strokeStyle = css(FIRE_HOT, 0.95);
        ctx.lineWidth = 1.5 * u;
        ctx.beginPath();
        ctx.ellipse(a.x, a.y, a.h * 0.42, a.h * 0.12, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      const nearHall = !onWall && Math.hypot(a.x - hallDoor.x, a.y - hallDoor.y) < l.hall.w;
      const inLight = onWall ? p.lit && wedge > 0.3 : nearHall;
      const from = onWall ? lamp.x : hallDoor.x;
      const facing: 1 | -1 = a.moving ? a.facing : a.seed > 0.5 ? 1 : -1;
      const spec = {
        x: a.x,
        y: a.y,
        h: a.h,
        build: p.build,
        female: p.female,
        pose,
        facing,
        t: m.still ? 0 : m.t,
        seed: a.seed,
      };
      const body = pose === 'unseen' ? P.unseen : P.figure;
      const accent =
        pose === 'unseen'
          ? body
          : inLight
            ? mix(FIRE, FIRE_HOT, 0.5)
            : mix(body, P.wallEdge, isNight(s.phase) ? 0.5 : 0.9);
      if (inLight && fireOn > 0.1) {
        const dx = (from > a.x ? 1 : -1) * Math.max(1, 1.2 * u);
        const rim = css(FIRE, 0.95 * fireOn);
        drawFigure(
          ctx,
          { ...spec, x: a.x + dx, y: a.y - 0.6 },
          { body: rim, accent: rim, tool: rim, mark: rim },
        );
      } else if (pose !== 'unseen') {
        // Out of the firelight a body still has a thin cold edge from the sky.
        const edge = css(P.wallEdge, 0.8);
        drawFigure(ctx, { ...spec, y: a.y - 0.8 }, { body: edge, accent: edge, tool: edge, mark: edge });
      }
      drawFigure(ctx, spec, {
        body: css(body),
        accent: css(accent),
        tool: css(inLight ? mix(P.figure, FIRE, 0.4) : body),
        mark: css(ALARM),
      });
      if (breathes(s, p) && !m.still && pose !== 'unseen') {
        const rate = pose === 'asleep' ? 0.28 : pose === 'frozen' || pose === 'afraid' ? 1.5 : 0.5;
        const q = (m.t * rate + a.seed * 3) % 1;
        const low =
          pose === 'asleep' || pose === 'frozen' || pose === 'hurt' || pose === 'sit' || pose === 'pray';
        const c = inLight ? FIRE_HOT : P.moon;
        ctx.fillStyle = css(c, (1 - q) * (inLight ? 0.4 : 0.22));
        ctx.beginPath();
        ctx.arc(
          a.x + facing * a.h * (0.16 + q * 0.2),
          a.y - a.h * (low ? 0.5 : 0.84) - q * a.h * 0.14,
          a.h * (0.05 + q * 0.1),
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
      if (pose === 'asleep' && !m.still) {
        for (let i = 0; i < 2; i++) {
          const q = (m.t * 0.22 + i * 0.5 + a.seed) % 1;
          ctx.strokeStyle = css(P.moon, (1 - q) * 0.5);
          ctx.lineWidth = 1 * u;
          ctx.beginPath();
          ctx.arc(
            a.x + a.h * 0.25 + q * a.h * 0.2,
            a.y - a.h * (0.7 + q * 0.5),
            a.h * (0.05 + q * 0.06),
            0,
            Math.PI * 2,
          );
          ctx.stroke();
        }
      }
    }
  };
  drawPerson(true);

  // --- The lamplighter and the lantern itself.
  if (s.phase !== 'day') {
    const spec = {
      x: m.keeper.x,
      y: l.yWallTop,
      h: l.figH * 1.04,
      build: 'keeper' as const,
      female: false,
      pose: m.keeper.moving ? ('walk' as const) : ('stand' as const),
      facing: m.keeper.facing,
      t: m.still ? 0 : m.t,
      seed: 0.2,
    };
    const rim = css(FIRE, 0.95);
    drawFigure(
      ctx,
      { ...spec, x: spec.x + m.keeper.facing * Math.max(1, 1.2 * u), y: spec.y - 0.6 },
      { body: rim, accent: rim, tool: rim, mark: rim },
    );
    drawFigure(ctx, spec, {
      body: css(P.figure),
      accent: css(mix(FIRE, FIRE_HOT, 0.5)),
      tool: css(mix(P.figure, FIRE, 0.45)),
      mark: css(ALARM),
    });
    const r = Math.max(2.2, l.figH * 0.1);
    pool(lamp.x, lamp.y, l.figH * 2.6, FIRE, 0.55 * flick * fireOn);
    pool(lamp.x, lamp.y, l.figH * 0.9, FIRE_HOT, 0.8 * flick);
    ctx.fillStyle = css(FIRE_HOT);
    ctx.beginPath();
    ctx.arc(lamp.x, lamp.y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Whatever is climbing the wall shows over the walk, cut off where the wall hides it.
  const climbing = all.filter((x) => x.layer === 'parapet');
  if (climbing.length) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, l.w, l.yWallTop + 1);
    ctx.clip();
    for (const sp of climbing) drawSprite(sp);
    ctx.restore();
  }

  const drawRibbon = (r: Ribbon) => {
    const flutter = O.flutter.has(r.id) && !m.still ? Math.sin(m.t * 16) * 1.5 : 0;
    ctx.save();
    ctx.translate(0, flutter);
    const rad = Math.min(4, r.h / 3);
    ctx.beginPath();
    ctx.roundRect(r.x, r.y, r.w, r.h, rad);
    if (r.empty) {
      ctx.fillStyle = 'rgba(8,10,18,0.72)';
      ctx.fill();
      ctx.setLineDash([3, 2]);
      ctx.strokeStyle = css(COLD, 0.8);
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      ctx.fillStyle = 'rgba(20,14,9,0.9)';
      ctx.fill();
      ctx.strokeStyle = css(FIRE, 0.75);
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.fillStyle = r.empty ? css(mix(COLD, [255, 255, 255], 0.4), 0.95) : css(FIRE_HOT);
    ctx.font = `600 ${l.font}px "Instrument Sans", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(r.text, r.x + r.w / 2, r.y + r.h / 2 + 0.5);
    ctx.restore();
  };
  for (const r of m.ribbons) if (r.y < l.yWallBase) drawRibbon(r);

  // --- The village.
  ctx.fillStyle = vgrad(l.yWallBase, l.h, P.ground0, P.ground1);
  ctx.fillRect(0, l.yWallBase + 2, l.w, l.h - l.yWallBase);
  {
    // The wall's shadow lies on the snow at its foot.
    const g = ctx.createLinearGradient(0, l.yWallBase, 0, l.yWallBase + l.figH * 0.9);
    g.addColorStop(0, css(P.wall, 0.85));
    g.addColorStop(1, css(P.wall, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, l.yWallBase, l.w, l.figH * 0.9);
  }
  for (const wall of s.walls) {
    if (!wall.breached) continue;
    const { cx } = wallSpan(l, wall.id);
    const from = { x: l.store.x + l.store.w * 0.5, y: l.yFront };
    for (let i = 0; i < 11; i++) {
      const q = i / 10;
      ctx.fillStyle = css(mix(SACK, ALARM, 0.3), 0.95);
      ctx.beginPath();
      ctx.arc(
        from.x + (cx - from.x) * q + (rnd(i, 21) - 0.5) * 5 * u,
        from.y + (l.yWallBase + 3 - from.y) * q + (rnd(i, 22) - 0.5) * 3 * u,
        Math.max(1, 1.3 * u),
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
  }
  for (const [i, h] of m.houses.entries()) {
    const part = houseParts(h);
    const glow = (m.glow[i] ?? 0) * fireOn;
    if (h.ruin) {
      tracePoly(ctx, [
        [part.wall.x, h.y + h.h],
        [part.wall.x, part.wall.y + part.wall.h * 0.2],
        [part.wall.x + part.wall.w * 0.3, part.wall.y + part.wall.h * 0.5],
        [part.wall.x + part.wall.w * 0.55, part.wall.y - h.h * 0.1],
        [part.wall.x + part.wall.w * 0.7, part.wall.y + part.wall.h * 0.6],
        [part.wall.x + part.wall.w, part.wall.y + part.wall.h * 0.4],
        [part.wall.x + part.wall.w, h.y + h.h],
      ]);
      ctx.fillStyle = css(P.house);
      ctx.fill();
      continue;
    }
    ctx.fillStyle = css(P.house);
    ctx.fillRect(part.chimney.x, part.chimney.y, part.chimney.w, part.chimney.h);
    ctx.fillRect(part.wall.x, part.wall.y, part.wall.w, part.wall.h);
    tracePoly(ctx, part.roof);
    const rg = ctx.createLinearGradient(0, h.y, 0, part.wall.y);
    rg.addColorStop(0, css(mix(P.roof, P.moon, 0.25)));
    rg.addColorStop(1, css(mix(P.roof, P.house, 0.35)));
    ctx.fillStyle = rg;
    ctx.fill();
    const wx = part.window.x + part.window.w / 2;
    const wy = part.window.y + part.window.h / 2;
    ctx.fillStyle = css(mix(mix(P.house, P.wallEdge, 0.25), FIRE, glow));
    ctx.fillRect(part.window.x, part.window.y, part.window.w, part.window.h);
    if (glow > 0.02) {
      pool(wx, wy, h.w * 0.7, FIRE, 0.36 * glow);
      // The window's light on the snow in front of the house.
      pool(wx, h.y + h.h + h.h * 0.18, h.w * 0.6, FIRE, 0.3 * glow, 0.35);
      softSmoke(ctx, m, part.smoke[0], part.smoke[1], P.moon, u, glow, i);
    }
  }

  // The hall: its door is the brightest thing in the village.
  {
    const r = l.hall;
    const roofH = r.h * 0.5;
    ctx.fillStyle = css(P.house);
    ctx.fillRect(r.x + r.w * 0.05, r.y + roofH, r.w * 0.9, r.h - roofH);
    tracePoly(ctx, [
      [r.x - 2, r.y + roofH + 1],
      [r.x + r.w * 0.16, r.y],
      [r.x + r.w * 0.84, r.y],
      [r.x + r.w + 2, r.y + roofH + 1],
    ]);
    const rg = ctx.createLinearGradient(0, r.y, 0, r.y + roofH);
    rg.addColorStop(0, css(mix(P.roof, P.moon, 0.3)));
    rg.addColorStop(1, css(mix(P.roof, P.house, 0.3)));
    ctx.fillStyle = rg;
    ctx.fill();
    const dw = Math.max(5, r.w * 0.16);
    const dh = (r.h - roofH) * 0.82;
    ctx.fillStyle = css(mix(mix(P.house, P.wallEdge, 0.3), mix(FIRE, FIRE_HOT, 0.35), fireOn));
    ctx.beginPath();
    ctx.moveTo(r.x + r.w / 2 - dw / 2, r.y + r.h);
    ctx.lineTo(r.x + r.w / 2 - dw / 2, r.y + r.h - dh * 0.6);
    ctx.quadraticCurveTo(r.x + r.w / 2, r.y + r.h - dh * 1.2, r.x + r.w / 2 + dw / 2, r.y + r.h - dh * 0.6);
    ctx.lineTo(r.x + r.w / 2 + dw / 2, r.y + r.h);
    ctx.fill();
    ctx.fillStyle = css(mix(mix(P.house, P.wallEdge, 0.3), FIRE, fireOn));
    for (const fx of [0.2, 0.8])
      ctx.fillRect(
        r.x + r.w * fx - dw * 0.3,
        r.y + roofH + (r.h - roofH) * 0.25,
        dw * 0.6,
        (r.h - roofH) * 0.36,
      );
    if (fireOn > 0) {
      pool(hallDoor.x, r.y + r.h - dh * 0.4, r.w * 0.55, FIRE, 0.55 * fireOn * flick);
      pool(hallDoor.x, l.yFront + 2, r.w * 0.75, FIRE, 0.4 * fireOn * flick, 0.3);
      softSmoke(ctx, m, r.x + r.w * 0.7, r.y, P.moon, u * 1.3, 1, 40);
    }
  }
  // The bell and its rope.
  {
    const part = bellParts(l);
    ctx.fillStyle = css(mix(P.house, P.wallEdge, 0.18));
    for (const p of part.posts) ctx.fillRect(p.x, p.y, p.w, p.h);
    ctx.fillRect(part.beam.x, part.beam.y, part.beam.w, part.beam.h);
    tracePoly(ctx, part.roof);
    ctx.fillStyle = css(mix(P.roof, P.moon, 0.15));
    ctx.fill();
    const br = part.bell.r * (s.bell.big ? 1.3 : 1);
    traceBell(ctx, part.bell.x, part.bell.y, br, O.bell);
    const bg = ctx.createLinearGradient(part.bell.x - br, 0, part.bell.x + br, 0);
    bg.addColorStop(0, css(mix([120, 84, 40], P.house, 0.3)));
    bg.addColorStop(0.45, css([232, 184, 104]));
    bg.addColorStop(1, css(mix([120, 84, 40], P.house, 0.5)));
    ctx.fillStyle = bg;
    ctx.fill();
    if (O.bell !== 0)
      pool(part.bell.x, part.bell.y + br * 0.4, br * 3.5, FIRE_HOT, 0.3 * Math.min(1, Math.abs(O.bell) * 3));
    const b = l.bell;
    const top = part.bell.y + br * 0.9;
    const sw = b.ropeW / s.bell.of;
    for (let i = 0; i < s.bell.of; i++) {
      const x = b.x - b.ropeW / 2 + sw * (i + 0.5) + Math.sin(O.bell * 3 + i) * (O.bell ? 1.2 : 0);
      const whole = i < s.bell.strands;
      ctx.strokeStyle = css(
        whole ? mix([214, 190, 150], P.ground0, 0.15 + (i % 2) * 0.2) : ALARM,
        whole ? 1 : 0.9,
      );
      ctx.lineWidth = Math.max(1, sw * 0.82);
      ctx.beginPath();
      ctx.moveTo(x, top);
      if (whole) ctx.lineTo(x, b.ropeBottom);
      else {
        const cut = top + (b.ropeBottom - top) * (0.3 + rnd(i, 31) * 0.3);
        ctx.lineTo(x, cut);
        ctx.quadraticCurveTo(x, cut + 4 * u, x + (i % 2 ? 4 : -4) * u, cut + 3 * u);
      }
      ctx.stroke();
    }
    if (!s.bell.snapped) {
      ctx.fillStyle = css([214, 190, 150]);
      ctx.fillRect(b.x - b.ropeW / 2 - 1, b.ropeBottom - 3 * u, b.ropeW + 2, 3 * u);
    }
  }
  // The store, lit from inside by its own lamp so every sack can be counted.
  {
    const r = l.store;
    const inner = storeInner(r);
    const g = sackGrid(r, s.grain);
    ctx.fillStyle = css(P.house);
    ctx.fillRect(r.x, inner.y - 1, r.w, r.h - (inner.y - r.y) + 1);
    tracePoly(ctx, [
      [r.x - 3, inner.y],
      [r.x + r.w * 0.1, r.y],
      [r.x + r.w * 0.9, r.y],
      [r.x + r.w + 3, inner.y],
    ]);
    const rg = ctx.createLinearGradient(0, r.y, 0, inner.y);
    rg.addColorStop(0, css(mix(P.roof, P.moon, 0.3)));
    rg.addColorStop(1, css(mix(P.roof, P.house, 0.3)));
    ctx.fillStyle = rg;
    ctx.fill();
    const lit = 0.3 + 0.7 * fireOn;
    const ig = ctx.createRadialGradient(
      inner.x + inner.w / 2,
      inner.y,
      0,
      inner.x + inner.w / 2,
      inner.y,
      inner.w * 0.7,
    );
    ig.addColorStop(0, css(mix([70, 44, 22], [214, 208, 200], 1 - lit)));
    ig.addColorStop(1, css(mix([26, 17, 12], [150, 150, 150], 1 - lit)));
    ctx.fillStyle = ig;
    ctx.fillRect(inner.x, inner.y, inner.w, inner.h);
    for (const [i, c] of g.cells.entries()) {
      const here = i < s.grain.sacks;
      const lost = !here && i < s.grain.atDusk;
      if (!here && !lost) continue;
      traceSack(ctx, c.x + c.w / 2, c.y + c.h / 2, c.w * 0.9, c.h * 0.92);
      if (here) {
        const base =
          i < s.grain.food ? mix(SACK, FOOD_RED, 0.5) : i < s.grain.seed ? mix(SACK, SEED_GREEN, 0.55) : SACK;
        const sg = ctx.createLinearGradient(0, c.y, 0, c.y + c.h);
        sg.addColorStop(0, css(mix(base, FIRE_HOT, 0.3)));
        sg.addColorStop(1, css(mix(base, [20, 12, 8], 0.5)));
        ctx.fillStyle = sg;
        ctx.fill();
      } else {
        ctx.setLineDash([2, 2]);
        ctx.strokeStyle = css(ALARM, 0.95);
        ctx.lineWidth = 1.1;
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    const lineOf = (pts: [number, number][], color: RGB, seedMark: boolean) => {
      ctx.strokeStyle = css(color);
      ctx.lineWidth = Math.max(1.6, 2 * u);
      ctx.beginPath();
      for (const [i, p] of pts.entries()) {
        if (i === 0) ctx.moveTo(p[0], p[1] - 1);
        else ctx.lineTo(p[0], p[1]);
      }
      ctx.stroke();
      const top = pts[0];
      if (!top) return;
      const k = Math.max(3, l.font * 0.36);
      ctx.fillStyle = css(color);
      ctx.beginPath();
      if (seedMark) {
        ctx.ellipse(top[0] - k * 0.7, top[1] - k * 0.9, k * 0.8, k * 0.4, -0.6, 0, Math.PI * 2);
        ctx.ellipse(top[0] + k * 0.7, top[1] - k * 0.9, k * 0.8, k * 0.4, 0.6, 0, Math.PI * 2);
      } else ctx.arc(top[0], top[1] - k * 1.1, k, 0, Math.PI);
      ctx.fill();
    };
    lineOf(g.food, FOOD_RED, false);
    lineOf(g.seed, SEED_GREEN, true);
    ctx.fillStyle = css(P.house);
    const post = Math.max(2, r.w * 0.022);
    ctx.fillRect(r.x, inner.y, post, inner.h + 1);
    ctx.fillRect(r.x + r.w - post, inner.y, post, inner.h + 1);
    if (fireOn > 0) {
      pool(inner.x + inner.w / 2, inner.y + 1, r.w * 0.4, FIRE, 0.4 * fireOn * flick, 0.6);
      pool(inner.x + inner.w / 2, l.yFront + 2, r.w * 0.6, FIRE, 0.22 * fireOn, 0.25);
    }
  }

  drawPerson(false);
  // Names in the village are drawn last: a name may lie over the bell frame, never under it.
  for (const r of m.ribbons) if (r.y >= l.yWallBase) drawRibbon(r);
  for (const sp of all.filter((x) => x.layer === 'front')) drawSprite(sp);

  // --- Moments in flight.
  for (const sk of O.sacks) {
    ctx.save();
    ctx.translate(sk.x, sk.y);
    ctx.rotate(sk.rot);
    traceSack(ctx, 0, 0, l.figH * 0.42, l.figH * 0.36);
    ctx.fillStyle = css(SACK);
    ctx.fill();
    ctx.restore();
  }
  for (const ring of O.rings) {
    const c =
      ring.tone === 'warm' ? FIRE : ring.tone === 'alarm' ? ALARM : ring.tone === 'cold' ? COLD : P.moon;
    for (const [width, alpha] of [
      [7 * u, 0.16],
      [2 * u, 0.9],
    ] as const) {
      ctx.strokeStyle = css(c, ring.alpha * alpha);
      ctx.lineWidth = ring.tone === 'plain' ? width * 0.6 : width;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  for (const a of O.arcs) {
    ctx.strokeStyle = css(FIRE_HOT, a.alpha);
    ctx.lineWidth = 1.6 * u;
    ctx.beginPath();
    ctx.arc(a.x, a.y, a.r, a.angle - 0.8, a.angle + 0.8);
    ctx.stroke();
  }

  // --- Weather: fine snow drawn as short streaks; mist along the wall's foot.
  if (m.flakes.length > 0) {
    const windy = s.weather === 'wind' || s.weather === 'storm';
    const slant = s.weather === 'storm' ? 9 : windy ? 6 : 0.6;
    ctx.lineWidth = 1;
    for (const fl of m.flakes) {
      const x = fl.x * l.w;
      const y = fl.y * l.h;
      // Snow never falls across a name or the sacks: those must stay readable.
      if (covered(m, x, y)) continue;
      const len = (1.2 + fl.z * 2.2) * u;
      ctx.strokeStyle = css(P.moon, 0.16 + fl.z * 0.42);
      ctx.lineWidth = (0.6 + fl.z * 0.9) * u;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - len * slant * 0.4, y - len);
      ctx.stroke();
    }
  }
  if (s.phase !== 'day') {
    for (const [i, y] of [l.yTree + (l.yWallTop - l.yTree) * 0.12, l.yWallBase + l.figH * 0.3].entries()) {
      const g = ctx.createLinearGradient(0, y - l.figH * 0.6, 0, y + l.figH * 0.6);
      const a = (i === 0 ? 0.1 : 0.07) * (s.weather === 'clear' ? 0.6 : 1);
      g.addColorStop(0, css(P.moon, 0));
      g.addColorStop(0.5, css(P.moon, a));
      g.addColorStop(1, css(P.moon, 0));
      ctx.fillStyle = g;
      ctx.fillRect(0, y - l.figH * 0.6, l.w, l.figH * 1.2);
    }
  }
  if (O.dawn > 0)
    pool(l.w * 0.95, l.yTree, l.w * 1.3 * O.dawn, [255, 200, 150], 0.3 * Math.sin(O.dawn * Math.PI), 0.7);

  // Wall names, small, along the top.
  ctx.font = `600 ${Math.max(8, l.font * 0.78)}px "Instrument Sans", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (const wall of s.walls) {
    const lit = s.lantern.lit === wall.id && s.phase !== 'day';
    ctx.fillStyle = lit ? css(FIRE, 0.95) : css(P.label, 0.9);
    ctx.fillText(wall.name.replace(' wall', '').toUpperCase(), wallSpan(l, wall.id).cx, 3 * u);
  }

  // The dark closes in at the edges.
  const v = ctx.createRadialGradient(
    l.w / 2,
    l.h * 0.55,
    Math.min(l.w, l.h) * 0.45,
    l.w / 2,
    l.h * 0.55,
    Math.max(l.w, l.h) * 0.75,
  );
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, `rgba(0,0,0,${(0.5 * (0.3 + 0.7 * dark)).toFixed(3)})`);
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, l.w, l.h);
}

/** Chimney smoke as soft grey puffs that thin as they rise. */
function softSmoke(
  ctx: Ctx,
  m: Model,
  x: number,
  y: number,
  color: RGB,
  u: number,
  strength: number,
  salt: number,
): void {
  const lean = m.s.weather === 'wind' || m.s.weather === 'storm' ? 2.6 : 0.7;
  for (let i = 0; i < 4; i++) {
    const q = m.still ? (i + 0.5) / 4 : (m.t * 0.14 + i / 4 + rnd(salt, 2)) % 1;
    ctx.fillStyle = css(color, (1 - q) * 0.13 * strength);
    ctx.beginPath();
    ctx.arc(
      x + q * 8 * u * lean + Math.sin(q * 5 + salt) * 1.5 * u,
      y - 2 - q * 16 * u,
      (1.6 + q * 4) * u,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
}

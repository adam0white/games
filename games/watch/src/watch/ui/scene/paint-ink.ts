/**
 * The `ink` look: a cut-paper theatre. Flat sheets of moonlit blue and parchment, each casting a hard little
 * shadow on the sheet behind; ink-black figures; the lantern's reach is a pale wedge of paper laid on the snow.
 * Nothing glows. What is lit is simply lighter paper.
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
  type FigureSpec,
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
  | 'sky'
  | 'sky2'
  | 'moon'
  | 'hill'
  | 'trees'
  | 'trees2'
  | 'field0'
  | 'field1'
  | 'field2'
  | 'road'
  | 'wall'
  | 'wallHi'
  | 'ground'
  | 'ground2'
  | 'house'
  | 'roof'
  | 'window'
  | 'windowDark'
  | 'figure'
  | 'accent'
  | 'paper'
  | 'ink'
  | 'light'
  | 'sack'
  | 'label';

const PAL: Keyed<Key> = {
  night: {
    sky: '#17213d',
    sky2: '#1f2c52',
    moon: '#f1e6c8',
    hill: '#2a3b68',
    trees: '#0c1120',
    trees2: '#1a2645',
    field0: '#3b4f80',
    field1: '#4a6093',
    field2: '#5a71a3',
    road: '#6c81ae',
    wall: '#111523',
    wallHi: '#27304e',
    ground: '#7186b1',
    ground2: '#8598bd',
    house: '#131726',
    roof: '#d9d6c8',
    window: '#f2b64a',
    windowDark: '#28324f',
    figure: '#0b0d17',
    accent: '#e9dcc0',
    paper: '#efe4c7',
    ink: '#191b2a',
    light: '#f4e5ae',
    sack: '#c9a36a',
    label: '#a9b7d6',
  },
  dusk: {
    sky: '#dc9468',
    sky2: '#c7755d',
    moon: '#f8ecd4',
    hill: '#7c5b78',
    trees: '#281d31',
    trees2: '#4b3652',
    field0: '#a48aa6',
    field1: '#b79cb0',
    field2: '#c9b0bb',
    road: '#d8c2c3',
    wall: '#281e2e',
    wallHi: '#4b3949',
    ground: '#d6c2c3',
    ground2: '#e6d6cf',
    house: '#2d2333',
    roof: '#f1e5d1',
    window: '#f7c25c',
    windowDark: '#5a4a60',
    figure: '#1d1525',
    accent: '#f1ddc1',
    paper: '#f4e9cd',
    ink: '#2a1f2c',
    light: '#fbe9b0',
    sack: '#c89f64',
    label: '#5d3b49',
  },
  dawn: {
    sky: '#aebbdd',
    sky2: '#f4c9a2',
    moon: '#fdf3df',
    hill: '#9aa1c2',
    trees: '#2a3250',
    trees2: '#57618b',
    field0: '#b8c1dc',
    field1: '#ccd3e6',
    field2: '#dfe3ee',
    road: '#ebe6e4',
    wall: '#292d43',
    wallHi: '#4a5072',
    ground: '#e9e3dc',
    ground2: '#f6f0e6',
    house: '#2f334b',
    roof: '#cfd6e8',
    window: '#f7c860',
    windowDark: '#6b7192',
    figure: '#1b1f35',
    accent: '#f4e2c8',
    paper: '#f6ecd2',
    ink: '#23263a',
    light: '#fff0c0',
    sack: '#c9a36a',
    label: '#4a5072',
  },
  day: {
    sky: '#a8c6e5',
    sky2: '#c3d9ee',
    moon: '#ffffff',
    hill: '#8fa7c9',
    trees: '#22364a',
    trees2: '#4e6d82',
    field0: '#dde6f1',
    field1: '#e9eff6',
    field2: '#f3f6fa',
    road: '#e3dbc9',
    wall: '#3a2f2b',
    wallHi: '#5d4c41',
    ground: '#f0eee8',
    ground2: '#e6decd',
    house: '#44362f',
    roof: '#cdd6e4',
    window: '#70819a',
    windowDark: '#70819a',
    figure: '#241d23',
    accent: '#f0d9bc',
    paper: '#f6ecd2',
    ink: '#2a2320',
    light: '#fff3c4',
    sack: '#c9a36a',
    label: '#59698a',
  },
};

const SEED_GREEN: RGB = [86, 130, 84];
const FOOD_RED: RGB = [178, 74, 52];
const ALARM: RGB = [196, 62, 44];
/** Wolves and thieves in the light are cut from dark red paper, never the villagers' black. */
const THREAT: RGB = [112, 26, 22];
const COLD: RGB = [150, 190, 232];

let grain: HTMLCanvasElement | null = null;
function paperGrain(): HTMLCanvasElement {
  if (grain) return grain;
  grain = document.createElement('canvas');
  grain.width = 96;
  grain.height = 96;
  const g = grain.getContext('2d');
  if (g) {
    const img = g.createImageData(96, 96);
    for (let i = 0; i < 96 * 96; i++) {
      const v = rnd(i, 3) > 0.5 ? 255 : 0;
      img.data[i * 4] = v;
      img.data[i * 4 + 1] = v;
      img.data[i * 4 + 2] = v;
      img.data[i * 4 + 3] = Math.floor(rnd(i, 9) * 16);
    }
    g.putImageData(img, 0, 0);
  }
  return grain;
}

export function paintInk(ctx: Ctx, m: Model, dpr: number): void {
  const { l, s } = m;
  const P = unsnow(blend(PAL, m.tone), m.s.bare);
  const O = overlays(m);
  const all = sprites(m);
  const dark = m.tone.night;
  const u = l.compact ? 1 : 1.5;
  const shadow = (on: boolean, k = 1) => {
    ctx.shadowColor = on ? 'rgba(5,7,18,0.4)' : 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = on ? 1.1 * u * k * dpr : 0;
    ctx.shadowOffsetY = on ? 1.7 * u * k * dpr : 0;
  };
  const fill = (c: RGB, a = 1) => {
    ctx.fillStyle = css(c, a);
    ctx.fill();
  };
  /** A cut-paper edge: the shape drawn in `color` all round, `r` pixels out, before the shape itself. */
  const edged = (draw: (dx: number, dy: number, color: string) => void, color: string, r: number) => {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      draw(Math.cos(a) * r, Math.sin(a) * r, color);
    }
  };
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // --- Sky: two sheets, a punched moon, punched stars.
  ctx.fillStyle = css(P.sky);
  ctx.fillRect(0, 0, l.w, l.yTree + 2);
  shadow(true, 0.6);
  ctx.beginPath();
  ctx.moveTo(0, l.yTree + 2);
  ctx.lineTo(0, l.yTree * 0.62);
  ctx.bezierCurveTo(l.w * 0.25, l.yTree * 0.42, l.w * 0.4, l.yTree * 0.8, l.w * 0.62, l.yTree * 0.6);
  ctx.bezierCurveTo(l.w * 0.8, l.yTree * 0.44, l.w * 0.9, l.yTree * 0.66, l.w, l.yTree * 0.56);
  ctx.lineTo(l.w, l.yTree + 2);
  ctx.closePath();
  fill(P.sky2);
  shadow(false);
  if (dark > 0.05) {
    ctx.fillStyle = css(P.moon, 0.85 * dark);
    for (let i = 0; i < 26; i++) {
      const r = (0.5 + rnd(i, 1) * 0.8) * u;
      ctx.beginPath();
      ctx.arc(rnd(i, 2) * l.w, rnd(i, 4) * l.yTree * 0.7, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const moonR = Math.max(7, Math.min(24, l.h * 0.042));
  const lowSun = m.tone.dawn + m.tone.dusk;
  if (dark > 0.3 || m.tone.day > 0.5) {
    const mx = l.w * 0.82;
    const my = l.yTree * 0.36;
    shadow(true, 0.6);
    ctx.beginPath();
    ctx.arc(mx, my, moonR, 0, Math.PI * 2);
    fill(P.moon, Math.max(dark, m.tone.day * 0.5));
    shadow(false);
    // The dark part of the moon is a disc of sky laid over it.
    const off = (s.moon < 0.5 ? s.moon : s.moon - 1) * 4 * moonR;
    if (Math.abs(off) < moonR * 1.98 && dark > 0.3) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(mx, my, moonR + 0.5, 0, Math.PI * 2);
      ctx.clip();
      ctx.beginPath();
      ctx.arc(mx + (off >= 0 ? moonR * 2 - off : -moonR * 2 - off), my, moonR * 1.04, 0, Math.PI * 2);
      fill(P.sky, dark);
      ctx.restore();
    }
  }
  if (lowSun > 0.3) {
    // The sun on the ridge: setting in the west at dusk, rising in the east at dawn.
    const east = m.tone.dawn >= m.tone.dusk;
    const rise = east ? 0.35 + O.dawn * 0.5 + (O.dawn === 0 ? 0.5 : 0) : 0.5;
    ctx.beginPath();
    ctx.arc(l.w * (east ? 0.9 : 0.1), l.yTree * (1.0 - rise * 0.45), moonR * 1.5, 0, Math.PI * 2);
    fill(mix(P.moon, [255, 190, 104], east ? 0.75 : 0.5), lowSun);
  }

  // --- Far ridge and the treeline, two sheets of pines.
  shadow(true, 0.6);
  ctx.beginPath();
  ctx.moveTo(0, l.yTree + 2);
  ctx.lineTo(0, l.yTree * 0.86);
  ctx.bezierCurveTo(l.w * 0.2, l.yTree * 0.66, l.w * 0.34, l.yTree * 0.98, l.w * 0.5, l.yTree * 0.84);
  ctx.bezierCurveTo(l.w * 0.7, l.yTree * 0.7, l.w * 0.84, l.yTree * 0.92, l.w, l.yTree * 0.78);
  ctx.lineTo(l.w, l.yTree + 2);
  ctx.closePath();
  fill(P.hill);
  const pines = Math.round(Math.max(18, l.w / 16));
  const pineH = Math.max(9, l.yTree * 0.36);
  for (const layer of [0, 1]) {
    ctx.beginPath();
    for (let i = 0; i <= pines; i++) {
      const x = ((i + (layer ? 0.5 : 0) + (rnd(i, 5 + layer) - 0.5) * 0.5) / pines) * l.w;
      const hh = pineH * (0.65 + rnd(i, 7 + layer) * 0.6) * (layer ? 1.12 : 0.9);
      tracePine(ctx, x, l.yTree + (layer ? 3 : 0), hh);
    }
    fill(layer ? P.trees : P.trees2);
  }
  shadow(false);

  // --- The snowfield: three sheets, lighter as they come nearer.
  const bands: [number, RGB][] = [
    [1, P.field0],
    [0.6, P.field1],
    [0.26, P.field2],
  ];
  for (const [d, color] of bands) {
    const y = fieldPoint(l, 0, d).y + (d === 1 ? 1 : 0);
    if (d < 1) shadow(true, 0.5);
    ctx.beginPath();
    ctx.moveTo(0, l.yWallTop + 2);
    ctx.lineTo(0, y);
    const amp = l.h * 0.012;
    ctx.bezierCurveTo(l.w * 0.22, y - amp * (d < 0.5 ? 1 : -1.4), l.w * 0.4, y + amp * 1.5, l.w * 0.56, y);
    ctx.bezierCurveTo(l.w * 0.74, y - amp * 1.6, l.w * 0.88, y + amp, l.w, y - amp * 0.4);
    ctx.lineTo(l.w, l.yWallTop + 2);
    ctx.closePath();
    fill(color);
    shadow(false);
  }
  // The gate road and the frozen mill channel run out to the trees.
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
    fill(color, alpha);
  };
  strip('gate', 0, 0.09, mix(P.field1, P.trees2, 0.3), 0.7);
  strip('mill', 0.3, 0.05, mix(P.field2, P.moon, 0.45), 0.85);
  // Tracks: a line of prints coming down from the trees.
  for (const wall of s.tracks) {
    const { cx } = wallSpan(l, wall);
    ctx.fillStyle = css(P.trees2, 0.75);
    for (let i = 0; i < 9; i++) {
      const d = 0.95 - i * 0.075;
      const at = fieldPoint(l, cx - l.laneW * 0.22 + Math.sin(i * 1.3) * l.laneW * 0.05, d);
      const r = Math.max(0.9, 1.5 * u * at.scale);
      ctx.beginPath();
      ctx.ellipse(at.x + (i % 2 ? r * 1.6 : -r * 1.6), at.y, r * 1.2, r * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // --- The lantern's wedge: a sheet of pale paper laid from the wall out toward the trees.
  const lamp = lanternPoint(m);
  if (m.keeper.wedge > 0.02 && s.phase !== 'day') {
    const pts = wedgePoints(m);
    const strength = (0.34 + 0.5 * dark) * m.keeper.wedge;
    shadow(true, 0.4);
    tracePoly(ctx, pts);
    fill(P.light, strength);
    shadow(false);
    ctx.save();
    tracePoly(ctx, pts);
    ctx.clip();
    // Ink rays, hand-ruled from the lantern.
    ctx.strokeStyle = css(P.ink, 0.13);
    ctx.lineWidth = 0.8 * u;
    for (let i = -7; i <= 7; i++) {
      ctx.beginPath();
      ctx.moveTo(lamp.x, lamp.y);
      ctx.lineTo(lamp.x + i * l.laneW * 0.16, l.yTree);
      ctx.stroke();
    }
    ctx.restore();
  }

  const drawSprite = (sp: Sprite) => {
    ctx.globalAlpha = sp.alpha;
    if (sp.kind === 'unknown') {
      // Movement in the dark: a smudge with no outline and a little thrown snow. No shape, no eyes.
      ctx.fillStyle = css(P.trees2, 0.7);
      const wob = m.still ? 0 : Math.sin(m.t * 3 + sp.phase) * sp.size * 0.06;
      ctx.beginPath();
      ctx.ellipse(sp.x + wob, sp.y - sp.size * 0.16, sp.size * 0.42, sp.size * 0.17, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = css(P.field2, 0.9);
      for (let i = 0; i < 3; i++) {
        const q = m.still ? 0.4 : (m.t * 1.3 + i * 0.33 + sp.phase) % 1;
        ctx.beginPath();
        ctx.arc(
          sp.x + (i - 1) * sp.size * 0.28,
          sp.y - q * sp.size * 0.3,
          Math.max(0.8, sp.size * 0.035 * (1 - q) * 2),
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    } else if (sp.kind === 'wolf') {
      shadow(sp.layer === 'front' || sp.lit, 0.6);
      drawWolf(
        ctx,
        sp.x,
        sp.y,
        sp.size,
        sp.facing,
        m.still ? 0.3 : m.t + sp.phase,
        sp.pose,
        css(sp.lit ? THREAT : P.trees),
        sp.lit ? css(P.paper) : null,
      );
      shadow(false);
      if (sp.carrying) {
        traceSack(
          ctx,
          sp.x + sp.facing * sp.size * 0.5,
          sp.y - sp.size * 0.42,
          sp.size * 0.3,
          sp.size * 0.26,
        );
        fill(P.sack);
      }
    } else {
      const tt = m.still ? 0.3 : m.t + sp.phase;
      // On the parapet it stands against the walk's own figures: a paper edge keeps its outline whole.
      if (sp.layer === 'parapet')
        edged(
          (dx, dy, color) =>
            drawThief(ctx, sp.x + dx, sp.y + dy, sp.size, sp.facing, tt, sp.pose, color, null),
          css(P.paper, 0.9),
          Math.max(1, 1.1 * u),
        );
      shadow(sp.layer === 'front' || sp.lit, 0.6);
      drawThief(
        ctx,
        sp.x,
        sp.y,
        sp.size,
        sp.facing,
        tt,
        sp.pose,
        css(sp.lit ? THREAT : P.trees),
        sp.carrying ? css(P.sack) : null,
      );
      shadow(false);
    }
    ctx.globalAlpha = 1;
  };
  for (const e of O.eyes) {
    ctx.fillStyle = css(P.paper, e.alpha);
    for (const dx of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(e.x + dx * e.size * 1.7, e.y, e.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  for (const sp of all.filter((x) => x.layer === 'field').sort((a, b) => a.y - b.y)) drawSprite(sp);
  for (const ld of O.ladders) {
    ctx.save();
    ctx.translate(ld.x, l.yWallTop + l.figH * 0.4);
    ctx.rotate(-ld.tip * 1.2);
    ctx.strokeStyle = css(P.figure, 1 - ld.tip * 0.6);
    ctx.lineWidth = 1.4 * u;
    const lh = l.figH * 1.0;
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

  // --- The mill stands just outside its wall; its wheel turns.
  {
    const { x1 } = wallSpan(l, 'mill');
    const mw = Math.min(l.laneW * 0.3, l.figH * 1.5);
    const mh = l.figH * 1.75;
    const mx = x1 - mw * 1.12;
    shadow(true);
    tracePoly(ctx, [
      [mx, l.yWallTop + 2],
      [mx, l.yWallTop - mh * 0.62],
      [mx + mw / 2, l.yWallTop - mh],
      [mx + mw, l.yWallTop - mh * 0.62],
      [mx + mw, l.yWallTop + 2],
    ]);
    fill(P.house);
    tracePoly(ctx, [
      [mx - mw * 0.1, l.yWallTop - mh * 0.58],
      [mx + mw / 2, l.yWallTop - mh * 1.04],
      [mx + mw * 1.1, l.yWallTop - mh * 0.58],
      [mx + mw / 2, l.yWallTop - mh * 0.84],
    ]);
    fill(P.roof);
    shadow(false);
    const wr = mw * 0.44;
    const wx = mx - wr * 0.2;
    const wy = l.yWallTop - wr * 1.05;
    ctx.strokeStyle = css(P.figure);
    ctx.lineWidth = 1.5 * u;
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

  // --- The wall: a palisade of pointed stakes, the inner face below the walk.
  const stake = Math.max(4, l.laneW / 13);
  const tip = Math.max(2.5, l.figH * 0.14);
  shadow(true);
  ctx.beginPath();
  ctx.moveTo(0, l.yWallBase + 3);
  ctx.lineTo(0, l.yWallTop);
  for (let x = 0; x < l.w; x += stake) {
    const wall = s.walls[Math.min(3, Math.floor((x + stake / 2) / l.laneW))];
    const lift = wall?.raised ? tip * 1.3 : 0;
    const fallen = wall?.fallen ? tip * (1.6 + rnd(Math.round(x), 2) * 2.2) : 0;
    ctx.lineTo(x, l.yWallTop - lift + fallen);
    ctx.lineTo(x + stake / 2, l.yWallTop - tip - lift + fallen);
    ctx.lineTo(x + stake, l.yWallTop - lift + fallen);
  }
  ctx.lineTo(l.w, l.yWallBase + 3);
  ctx.closePath();
  fill(P.wall);
  shadow(false);
  // The walk and the plank lines of the face.
  ctx.fillStyle = css(P.wallHi);
  ctx.fillRect(0, l.yWallTop, l.w, Math.max(1.5, 2 * u));
  ctx.strokeStyle = css(P.wallHi, 0.55);
  ctx.lineWidth = 1;
  for (let x = stake; x < l.w; x += stake * 2) {
    ctx.beginPath();
    ctx.moveTo(x, l.yWallTop + 3);
    ctx.lineTo(x, l.yWallBase);
    ctx.stroke();
  }
  // The lit wall's face is lighter paper: this is where the lantern is.
  if (m.keeper.wedge > 0.02 && s.phase !== 'day') {
    const { x0, x1 } = wallSpan(l, m.keeper.wall);
    ctx.fillStyle = css(mix(P.wall, [196, 150, 84], 0.42), m.keeper.wedge * (0.5 + 0.5 * dark));
    ctx.fillRect(x0 + 2, l.yWallTop, x1 - x0 - 4, l.yWallBase - l.yWallTop);
  }
  // Towers between the walls, each with a cap of snow; the gate under its arch.
  for (let i = 0; i <= WALL_IDS.length; i++) {
    const x = Math.max(stake * 0.6, Math.min(l.w - stake * 0.6, i * l.laneW));
    const tw = stake * 1.25;
    const th = l.figH * 0.5;
    shadow(true, 0.7);
    ctx.beginPath();
    ctx.rect(x - tw / 2, l.yWallTop - th, tw, l.yWallBase - l.yWallTop + th + 2);
    fill(P.wall);
    tracePoly(ctx, [
      [x - tw * 0.75, l.yWallTop - th],
      [x, l.yWallTop - th - tw * 0.8],
      [x + tw * 0.75, l.yWallTop - th],
    ]);
    fill(P.roof);
    shadow(false);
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
    fill(mix(P.wall, P.wallHi, 0.8));
    if (O.gateOpen > 0.02) {
      ctx.save();
      ctx.clip();
      ctx.fillStyle = css(P.road);
      ctx.fillRect(cx - (gw / 2) * O.gateOpen, l.yWallBase - gh, gw * O.gateOpen, gh);
      ctx.restore();
    }
    ctx.strokeStyle = css(P.wall);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx, l.yWallBase);
    ctx.lineTo(cx, l.yWallBase - gh * 0.86);
    ctx.stroke();
  }
  // A crossed wall keeps its mark for the night: claw-torn paper and spilt grain down to the store.
  for (const wall of s.walls) {
    if (!wall.breached) continue;
    const { cx } = wallSpan(l, wall.id);
    ctx.strokeStyle = css(ALARM, 0.95);
    ctx.lineWidth = 1.6 * u;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(cx + i * 4 * u - 2 * u, l.yWallTop + 3);
      ctx.lineTo(cx + i * 4 * u + 2 * u, l.yWallTop + 3 + (l.yWallBase - l.yWallTop) * 0.45);
      ctx.stroke();
    }
  }
  // Each post is a notch in the walk with a small lamp bracket. A posted slot whose watcher is gone keeps its lamp.
  for (const wall of s.walls) {
    for (let i = 0; i < wall.slots; i++) {
      const x = slotX(l, wall.id, i, wall.slots);
      const assigned = s.people.find((p) => p.assigned?.wall === wall.id && p.assigned.slot === i);
      const present = s.people.some((p) => p.at.kind === 'post' && p.at.wall === wall.id && p.at.slot === i);
      ctx.fillStyle = css(P.wallHi);
      ctx.fillRect(x - l.figH * 0.28, l.yWallTop - 1, l.figH * 0.56, Math.max(2, 2.5 * u));
      if (assigned && !present && s.phase !== 'day') {
        const gy = l.yWallTop - l.figH * 0.5;
        ctx.strokeStyle = css(P.paper, 0.9);
        ctx.lineWidth = 1.2 * u;
        ctx.setLineDash([2.5 * u, 2.5 * u]);
        ctx.beginPath();
        ctx.ellipse(x, gy, l.figH * 0.22, l.figH * 0.46, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  }

  const figureColors = (lit: boolean) => ({
    body: css(P.figure),
    accent: css(lit || !isNight(s.phase) ? P.accent : mix(P.figure, P.accent, 0.28)),
    tool: css(P.figure),
    mark: css(ALARM),
  });
  const drawPerson = (onWall: boolean) => {
    for (const p of s.people) {
      const a = m.actors.get(p.id);
      if (!a) continue;
      const wallNow = a.y <= l.yWallTop + 1;
      if (wallNow !== onWall) continue;
      const pose = poseOf(m, p, a);
      if (s.selected === p.id) {
        ctx.strokeStyle = css(P.paper);
        ctx.lineWidth = 1.6 * u;
        ctx.beginPath();
        ctx.ellipse(a.x, a.y, a.h * 0.42, a.h * 0.12, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = pose === 'unseen' ? 0.78 : 1;
      const c = figureColors(p.lit || !onWall);
      if (pose === 'unseen') {
        c.body = css(mix(P.figure, P.field1, 0.22));
        c.tool = c.body;
      }
      const spec: FigureSpec = {
        x: a.x,
        y: a.y,
        h: a.h,
        build: p.build,
        female: p.female,
        pose,
        facing: a.moving ? a.facing : a.seed > 0.5 ? 1 : -1,
        t: m.still ? 0 : m.t,
        seed: a.seed,
      };
      if (!onWall && pose !== 'unseen') {
        // In the village a figure stands in front of dark houses and the hall: a paper edge all round keeps it whole.
        const edge = css(P.paper, 0.92);
        edged(
          (dx, dy, color) =>
            drawFigure(
              ctx,
              { ...spec, x: a.x + dx, y: a.y + dy },
              { body: color, accent: color, tool: color, mark: color },
            ),
          edge,
          Math.max(1, 1.1 * u),
        );
      }
      shadow(pose !== 'unseen', 0.7);
      drawFigure(ctx, spec, c);
      ctx.globalAlpha = 1;
      shadow(false);
      if (breathes(s, p) && !m.still && pose !== 'unseen') {
        // Breath in the cold: slow when asleep, quick and short when afraid.
        const rate = pose === 'asleep' ? 0.28 : pose === 'frozen' || pose === 'afraid' ? 1.5 : 0.5;
        const q = (m.t * rate + a.seed * 3) % 1;
        const low =
          pose === 'asleep' || pose === 'frozen' || pose === 'hurt' || pose === 'sit' || pose === 'pray';
        ctx.strokeStyle = css(P.paper, (1 - q) * 0.75);
        ctx.lineWidth = 1 * u;
        ctx.beginPath();
        ctx.arc(
          a.x + (a.seed > 0.5 ? 1 : -1) * a.h * (0.16 + q * 0.16),
          a.y - a.h * (low ? 0.5 : 0.84) - q * a.h * 0.12,
          a.h * (0.04 + q * 0.07),
          0,
          Math.PI * 2,
        );
        ctx.stroke();
      }
      if (pose === 'asleep' && !m.still) {
        // Sleep rises in slow rings.
        for (let i = 0; i < 2; i++) {
          const q = (m.t * 0.22 + i * 0.5 + a.seed) % 1;
          ctx.strokeStyle = css(P.paper, (1 - q) * 0.6);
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

  // --- The lamplighter on the wall, and the lantern: a disc of yellow paper with cut rays.
  if (s.phase !== 'day') {
    shadow(true, 0.7);
    drawFigure(
      ctx,
      {
        x: m.keeper.x,
        y: l.yWallTop,
        h: l.figH * 1.04,
        build: 'keeper',
        female: false,
        pose: m.keeper.moving ? 'walk' : 'stand',
        facing: m.keeper.facing,
        t: m.still ? 0 : m.t,
        seed: 0.2,
      },
      figureColors(true),
    );
    shadow(false);
    const swing = m.still ? 0 : Math.sin(m.t * 1.7) * l.figH * 0.02;
    const r = Math.max(2.6, l.figH * 0.13);
    ctx.fillStyle = css(P.window);
    ctx.strokeStyle = css(P.window, 0.9);
    ctx.lineWidth = 1.1 * u;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + (m.still ? 0 : m.t * 0.3);
      ctx.beginPath();
      ctx.moveTo(lamp.x + swing + Math.cos(a) * r * 1.5, lamp.y + Math.sin(a) * r * 1.5);
      ctx.lineTo(lamp.x + swing + Math.cos(a) * r * 2.3, lamp.y + Math.sin(a) * r * 2.3);
      ctx.stroke();
    }
    shadow(true, 0.5);
    ctx.beginPath();
    ctx.arc(lamp.x + swing, lamp.y, r, 0, Math.PI * 2);
    ctx.fill();
    shadow(false);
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
    const tail = Math.min(4 * u, r.h * 0.3);
    ctx.save();
    ctx.translate(0, flutter);
    if (r.kind === 'post') {
      // A cord from the walk down to the ribbon.
      ctx.strokeStyle = css(P.paper, 0.7);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(r.anchorX, l.yWallTop + 1);
      ctx.lineTo(Math.max(r.x + 3, Math.min(r.x + r.w - 3, r.anchorX)), r.y + 1);
      ctx.stroke();
    }
    tracePoly(ctx, [
      [r.x - tail, r.y],
      [r.x + r.w + tail, r.y],
      [r.x + r.w, r.y + r.h / 2],
      [r.x + r.w + tail, r.y + r.h],
      [r.x - tail, r.y + r.h],
      [r.x, r.y + r.h / 2],
    ]);
    if (r.empty) {
      ctx.fillStyle = css(P.wall, 0.85);
      ctx.fill();
      ctx.setLineDash([3, 2]);
      ctx.strokeStyle = css(P.paper, 0.95);
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      shadow(true, 0.6);
      fill(P.paper);
      shadow(false);
      ctx.strokeStyle = css(P.ink, 0.5);
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }
    ctx.fillStyle = css(r.empty ? P.paper : P.ink);
    ctx.font = `600 ${l.font}px "Instrument Sans", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(r.text, r.x + r.w / 2, r.y + r.h / 2 + 0.5);
    ctx.restore();
  };
  for (const r of m.ribbons) if (r.y < l.yWallBase) drawRibbon(r);

  // --- The village: a sheet of snow, a row of houses, then the hall, the bell and the store.
  shadow(true);
  ctx.beginPath();
  ctx.moveTo(0, l.h + 4);
  ctx.lineTo(0, l.yWallBase + 2);
  ctx.bezierCurveTo(l.w * 0.3, l.yWallBase - 1, l.w * 0.6, l.yWallBase + 4, l.w, l.yWallBase + 1);
  ctx.lineTo(l.w, l.h + 4);
  ctx.closePath();
  fill(P.ground);
  shadow(false);
  ctx.beginPath();
  ctx.moveTo(0, l.h);
  ctx.lineTo(0, l.yHouse + 3);
  ctx.bezierCurveTo(l.w * 0.3, l.yHouse + 8, l.w * 0.7, l.yHouse - 2, l.w, l.yHouse + 5);
  ctx.lineTo(l.w, l.h);
  ctx.closePath();
  fill(P.ground2);
  for (const wall of s.walls) {
    if (!wall.breached) continue;
    // Spilt grain from the store to the wall it went over.
    const { cx } = wallSpan(l, wall.id);
    const from = { x: l.store.x + l.store.w * 0.5, y: l.yFront };
    ctx.fillStyle = css(mix(P.sack, FOOD_RED, 0.25));
    for (let i = 0; i < 11; i++) {
      const q = i / 10;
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
    const glow = m.glow[i] ?? 0;
    if (h.ruin) {
      shadow(true, 0.7);
      tracePoly(ctx, [
        [part.wall.x, h.y + h.h],
        [part.wall.x, part.wall.y + part.wall.h * 0.2],
        [part.wall.x + part.wall.w * 0.3, part.wall.y + part.wall.h * 0.5],
        [part.wall.x + part.wall.w * 0.55, part.wall.y - h.h * 0.1],
        [part.wall.x + part.wall.w * 0.7, part.wall.y + part.wall.h * 0.6],
        [part.wall.x + part.wall.w, part.wall.y + part.wall.h * 0.4],
        [part.wall.x + part.wall.w, h.y + h.h],
      ]);
      fill(P.house);
      shadow(false);
      continue;
    }
    shadow(true, 0.7);
    ctx.beginPath();
    ctx.rect(part.chimney.x, part.chimney.y, part.chimney.w, part.chimney.h);
    fill(P.house);
    ctx.beginPath();
    ctx.rect(part.wall.x, part.wall.y, part.wall.w, part.wall.h);
    fill(P.house);
    tracePoly(ctx, part.roof);
    fill(P.roof);
    shadow(false);
    ctx.fillStyle = css(mix(P.windowDark, P.window, glow));
    ctx.fillRect(part.window.x, part.window.y, part.window.w, part.window.h);
    ctx.fillStyle = css(mix(P.house, P.wallHi, 0.7));
    ctx.fillRect(part.door.x, part.door.y, part.door.w, part.door.h);
    if (glow > 0.2 && s.phase !== 'day') smoke(ctx, m, part.smoke[0], part.smoke[1], P.roof, u, glow, i);
  }

  // The hall: a long roof, a warm door.
  {
    const r = l.hall;
    const roofH = r.h * 0.5;
    shadow(true);
    ctx.beginPath();
    ctx.rect(r.x + r.w * 0.05, r.y + roofH, r.w * 0.9, r.h - roofH);
    fill(P.house);
    tracePoly(ctx, [
      [r.x - 2, r.y + roofH + 1],
      [r.x + r.w * 0.16, r.y],
      [r.x + r.w * 0.84, r.y],
      [r.x + r.w + 2, r.y + roofH + 1],
    ]);
    fill(P.roof);
    shadow(false);
    const dw = Math.max(5, r.w * 0.16);
    const dh = (r.h - roofH) * 0.82;
    ctx.fillStyle = css(s.phase === 'day' ? P.windowDark : P.window);
    ctx.beginPath();
    ctx.moveTo(r.x + r.w / 2 - dw / 2, r.y + r.h);
    ctx.lineTo(r.x + r.w / 2 - dw / 2, r.y + r.h - dh * 0.6);
    ctx.quadraticCurveTo(r.x + r.w / 2, r.y + r.h - dh * 1.2, r.x + r.w / 2 + dw / 2, r.y + r.h - dh * 0.6);
    ctx.lineTo(r.x + r.w / 2 + dw / 2, r.y + r.h);
    ctx.fill();
    for (const fx of [0.2, 0.8])
      ctx.fillRect(
        r.x + r.w * fx - dw * 0.3,
        r.y + roofH + (r.h - roofH) * 0.25,
        dw * 0.6,
        (r.h - roofH) * 0.36,
      );
    if (s.phase !== 'day') smoke(ctx, m, r.x + r.w * 0.7, r.y, P.roof, u * 1.2, 1, 40);
  }
  // The bell frame and its rope: six strands, the parted ones hanging short and curled.
  {
    const part = bellParts(l);
    shadow(true, 0.8);
    for (const p of part.posts) {
      ctx.beginPath();
      ctx.rect(p.x, p.y, p.w, p.h);
      fill(P.house);
    }
    ctx.beginPath();
    ctx.rect(part.beam.x, part.beam.y, part.beam.w, part.beam.h);
    fill(P.house);
    tracePoly(ctx, part.roof);
    fill(P.roof);
    const br = part.bell.r * (s.bell.big ? 1.3 : 1);
    traceBell(ctx, part.bell.x, part.bell.y, br, O.bell);
    fill(mix(P.window, P.house, 0.25));
    shadow(false);
    const b = l.bell;
    const top = part.bell.y + br * 0.9;
    const sw = b.ropeW / s.bell.of;
    for (let i = 0; i < s.bell.of; i++) {
      const x = b.x - b.ropeW / 2 + sw * (i + 0.5) + Math.sin(O.bell * 3 + i) * (O.bell ? 1.2 : 0);
      const whole = i < s.bell.strands;
      ctx.strokeStyle = css(whole ? P.paper : mix(P.paper, ALARM, 0.55));
      ctx.lineWidth = Math.max(1, sw * 0.82);
      ctx.beginPath();
      ctx.moveTo(x, top);
      if (whole) ctx.lineTo(x, b.ropeBottom);
      else {
        // Parted: a short end above, curling away, and a stub below.
        const cut = top + (b.ropeBottom - top) * (0.3 + rnd(i, 31) * 0.3);
        ctx.lineTo(x, cut);
        ctx.quadraticCurveTo(x, cut + 4 * u, x + (i % 2 ? 4 : -4) * u, cut + 3 * u);
      }
      ctx.stroke();
    }
    // The knot at the hand end holds whatever strands are left.
    if (!s.bell.snapped) {
      ctx.fillStyle = css(P.paper);
      ctx.fillRect(b.x - b.ropeW / 2 - 1, b.ropeBottom - 3 * u, b.ropeW + 2, 3 * u);
    }
  }
  // The store: open-fronted, every sack in view, two lines standing in the pile.
  {
    const r = l.store;
    const inner = storeInner(r);
    const g = sackGrid(r, s.grain);
    shadow(true);
    ctx.beginPath();
    ctx.rect(r.x, inner.y - 1, r.w, r.h - (inner.y - r.y) + 1);
    fill(P.house);
    tracePoly(ctx, [
      [r.x - 3, inner.y],
      [r.x + r.w * 0.1, r.y],
      [r.x + r.w * 0.9, r.y],
      [r.x + r.w + 3, inner.y],
    ]);
    fill(P.roof);
    shadow(false);
    ctx.fillStyle = css(mix(P.house, P.paper, isNight(s.phase) ? 0.2 : 0.34));
    ctx.fillRect(inner.x, inner.y, inner.w, inner.h);
    for (const [i, c] of g.cells.entries()) {
      const here = i < s.grain.sacks;
      const lost = !here && i < s.grain.atDusk;
      if (!here && !lost) continue;
      traceSack(ctx, c.x + c.w / 2, c.y + c.h / 2, c.w * 0.9, c.h * 0.92);
      if (here) {
        // The first sacks are the food the village must keep, the next are the seed, the rest are to spare.
        fill(
          i < s.grain.food
            ? mix(P.sack, FOOD_RED, 0.42)
            : i < s.grain.seed
              ? mix(P.sack, SEED_GREEN, 0.5)
              : P.sack,
        );
        ctx.strokeStyle = css(P.ink, 0.55);
        ctx.lineWidth = 0.8;
        ctx.stroke();
      } else {
        // Taken tonight: the place it stood, outlined in the alarm colour.
        ctx.setLineDash([2, 2]);
        ctx.strokeStyle = css(ALARM);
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
        // Seed: a sprout.
        ctx.ellipse(top[0] - k * 0.7, top[1] - k * 0.9, k * 0.8, k * 0.4, -0.6, 0, Math.PI * 2);
        ctx.ellipse(top[0] + k * 0.7, top[1] - k * 0.9, k * 0.8, k * 0.4, 0.6, 0, Math.PI * 2);
      } else {
        // Food: a bowl.
        ctx.arc(top[0], top[1] - k * 1.1, k, 0, Math.PI);
      }
      ctx.fill();
    };
    lineOf(g.food, FOOD_RED, false);
    lineOf(g.seed, SEED_GREEN, true);
    ctx.fillStyle = css(P.house);
    const post = Math.max(2, r.w * 0.022);
    ctx.fillRect(r.x, inner.y, post, inner.h + 1);
    ctx.fillRect(r.x + r.w - post, inner.y, post, inner.h + 1);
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
    shadow(true, 0.6);
    traceSack(ctx, 0, 0, l.figH * 0.42, l.figH * 0.36);
    fill(P.sack);
    shadow(false);
    ctx.restore();
  }
  for (const ring of O.rings) {
    const c =
      ring.tone === 'warm' ? P.window : ring.tone === 'alarm' ? ALARM : ring.tone === 'cold' ? COLD : P.paper;
    ctx.strokeStyle = css(c, ring.alpha);
    ctx.lineWidth = (ring.tone === 'plain' ? 1.3 : 2.2) * u;
    if (ring.tone === 'cold') ctx.setLineDash([3 * u, 3 * u]);
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  for (const a of O.arcs) {
    ctx.strokeStyle = css(P.paper, a.alpha);
    ctx.lineWidth = 1.6 * u;
    ctx.beginPath();
    ctx.arc(a.x, a.y, a.r, a.angle - 0.8, a.angle + 0.8);
    ctx.stroke();
  }

  // --- Weather: flakes of paper; wind is ruled dashes.
  if (m.flakes.length > 0) {
    const windy = s.weather === 'wind' || s.weather === 'storm';
    ctx.fillStyle = css(P.paper, 0.9);
    ctx.strokeStyle = css(P.paper, 0.55);
    ctx.lineWidth = 1;
    for (const fl of m.flakes) {
      const x = fl.x * l.w;
      const y = fl.y * l.h;
      // Snow never falls across a name or the sacks: those must stay readable.
      if (covered(m, x, y)) continue;
      const r = (0.7 + fl.z * 1.3) * u;
      if (windy && fl.p > 0.45) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - (6 + fl.z * 12) * u, y - 1.5 * u);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  // First light: long wedges of pale paper across the sky and the snow, from the east.
  if (O.dawn > 0) {
    const p = O.dawn;
    const ox = l.w * 0.9;
    const oy = l.yTree * 0.7;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, l.w, l.yWallTop - l.figH * 0.2);
    ctx.clip();
    for (let i = 0; i < 6; i++) {
      const a0 = Math.PI * (0.56 + i * 0.085);
      const len = l.w * 1.3 * Math.min(1, p * 1.6);
      tracePoly(ctx, [
        [ox, oy],
        [ox + Math.cos(a0) * len, oy + Math.sin(a0) * len],
        [ox + Math.cos(a0 + 0.04) * len, oy + Math.sin(a0 + 0.04) * len],
      ]);
      fill(P.moon, 0.3 * Math.sin(p * Math.PI));
    }
    ctx.restore();
  }

  // Wall names along the top edge, small.
  ctx.font = `600 ${Math.max(8, l.font * 0.78)}px "Instrument Sans", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (const wall of s.walls) {
    const lit = s.lantern.lit === wall.id && s.phase !== 'day';
    ctx.fillStyle = css(lit ? P.light : P.label, lit ? 1 : 0.85);
    ctx.fillText(wall.name.replace(' wall', '').toUpperCase(), wallSpan(l, wall.id).cx, 3 * u);
  }

  // Paper tooth over everything.
  const pattern = ctx.createPattern(paperGrain(), 'repeat');
  if (pattern) {
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, l.w, l.h);
  }
}

/** Chimney smoke as a stack of cut-paper rings drifting up. */
function smoke(
  ctx: Ctx,
  m: Model,
  x: number,
  y: number,
  color: RGB,
  u: number,
  strength: number,
  salt: number,
): void {
  const lean = m.s.weather === 'wind' || m.s.weather === 'storm' ? 2.4 : 0.6;
  for (let i = 0; i < 3; i++) {
    const q = m.still ? (i + 0.5) / 3 : (m.t * 0.16 + i / 3 + rnd(salt, 2)) % 1;
    ctx.strokeStyle = css(color, (1 - q) * 0.7 * strength);
    ctx.lineWidth = 1 * u;
    ctx.beginPath();
    ctx.arc(
      x + q * 7 * u * lean + Math.sin(q * 5 + salt) * 1.5 * u,
      y - 2 - q * 13 * u,
      (1.4 + q * 2.6) * u,
      0,
      Math.PI * 2,
    );
    ctx.stroke();
  }
}

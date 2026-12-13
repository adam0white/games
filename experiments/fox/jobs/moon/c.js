import { lightView, surface } from '../../cast/light3d.js';
import { line, oval, random, star, cut } from '../../cast/paper.js';
import { windowScene } from '../../cast/room.js';
import { stagePose, annotate, dust, destination } from './theatre.js';
import { clamp, windowAt, IMPACT, REVEAL } from './lesson.js';
import { fist, introduce, knuckles, review } from './marks.js';

const mix = (a, b, k) => a + (b - a) * k;
const ease = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));

// A pale centre for the ink marks. Indigo selvages, running stitches and
// small knots at the corners. The light and folds are added by the scene.
function weave(w, h, scale) {
  return surface(w * scale, h * scale, (c) => {
    const rng = random(661);
    c.scale(Math.ceil(w * scale) / w, Math.ceil(h * scale) / h);
    c.save();
    c.scale(w, h);
    const dye = c.createRadialGradient(0.52, 0.39, 0.02, 0.5, 0.43, 0.69);
    for (const [at, ink] of [
      [0, '#ffe9ae'],
      [0.34, '#ffdb97'],
      [0.54, '#f4bb76'],
      [0.65, '#e19765'],
      [0.78, '#994450'],
      [0.91, '#43243a'],
      [1, '#251732'],
    ])
      dye.addColorStop(at, ink);
    c.fillStyle = dye;
    c.fillRect(0, 0, 1, 1);
    for (const s of [0, 1]) {
      c.save();
      c.translate(s, 0);
      if (s) c.scale(-1, 1);
      cut(c, 'M0 0H.091Q.055 .29 .073 .49T.046 .93H0Z', '#24192b9e', '#ffbc7288', 0.003);
      cut(c, 'M0 0H.073Q.036 .29 .051 .49T.026 .93H0Z', '#1d1b32');
      c.restore();
    }
    c.restore();
    for (let y = 0; y < h; y += 2.45) line(c, 0, y, w, y + 2, '#62233518', 0.82);
    for (let x = 0; x < w; x += 2.1) line(c, x, 0, x + 6 * rng(), h, '#ffffe331', 0.86);
    for (let i = 0; i < (w * h) / 32; i++) {
      c.fillStyle = rng() < 0.46 ? '#40142721' : '#fffbc749';
      c.fillRect(w * rng(), h * rng(), 0.7, 1 + 4 * rng());
    }
    for (const dir of [-1, 1]) {
      c.save();
      if (dir === -1) {
        c.translate(w, 0);
        c.scale(-1, 1);
      }
      for (let j = 0; j < 62; j++) {
        const v = 0.08 + j * 0.0124,
          u = w * (0.071 - v * 0.04 + 0.007 * Math.cos(v * 11));
        line(c, u, v * h, u + 1.2, v * h + h * 0.006, '#ffdf89c2', 1.2);
      }
      for (let i = 0; i < 28; i++) {
        const x = 0.098 + 0.24 * rng(),
          y = 0.09 + rng() * 0.65;
        const size = Math.min(w, h) * (0.002 + 0.011 * rng() ** 3);
        star(c, w * x, h * y, size, '#ffefb790', rng());
      }
      c.restore();
    }
  });
}

function table(set, w, h, r) {
  const sill = 0.865 * h;
  set.card('table', -w * 0.02, sill - 3, w * 1.04, h - sill + 10, 0.48, () =>
    surface(1200, 160, (c) => {
      const rng = random(758);
      const grain = c.createLinearGradient(0, 0, 0, 150);
      for (const [v, color] of [
        [0, '#ffc473'],
        [0.033, '#ab492c'],
        [0.18, '#52212a'],
        [0.23, '#28131f'],
        [0.27, '#6d2b24'],
        [0.33, '#3c1722'],
        [1, '#170f20'],
      ])
        grain.addColorStop(v, color);
      c.fillStyle = grain;
      c.fillRect(0, 0, 1200, 160);
      for (let i = 0; i < 180; i++) {
        const x = rng() * 1200,
          y = rng() * 125;
        line(c, x, y, x + 122 * rng(), y + 0.8, '#ffbf721e', 1.1);
      }
    })
  );
  set.bar('beam', -r, 0.017 * h, w + r, 0.017 * h, h * 0.085, 0.44, 0x42212c, false, false);
  set.bar('inlay', -r, 0.056 * h, w + r, 0.056 * h, 3, 0.45, 0xeeb36c, false, false);
  for (const i of [-1, 1]) {
    const x = w * (0.5 + i * 0.379),
      y = h * (i < 0 ? 0.28 : 0.206);
    set.bar('thread' + i, x, 0.04 * h, x, y, 1.65, 0.128, 0x63272b, true, false);
    set.card(
      'weight' + i,
      x - 0.39 * r,
      y - 0.1 * r,
      0.78 * r,
      r,
      0.13,
      () =>
        surface(100, 130, (c) => {
          oval(c, 50, 11, 10, 11, '#5e2723');
          star(c, 50, 67, 57, '#672031');
          star(c, 50, 67, 43, '#ffbd53');
          star(c, 50, 67, 22, '#fffabc');
        }),
      { casts: true }
    );
  }
}

function scenery(set, w, h, r, offset) {
  const unit = r * 4.6,
    n = Math.ceil(w / unit) + 3;
  set.card(
    'roofs',
    -(1 + offset) * unit,
    0.405 * h,
    unit * n,
    0.47 * h,
    0.025,
    () =>
      surface(160 * n, 260, (c) => {
        for (let i = 0; i < n; i++) {
          const x = i * 160,
            y = 102 + 28 * Math.sin(i * 3.9);
          c.fillStyle = '#622635';
          c.fillRect(x, y, 159, 260 - y);
          c.beginPath();
          c.moveTo(x - 9, y);
          c.lineTo(x + 64, y - 52);
          c.lineTo(x + 167, y);
          c.fill();
          c.fillStyle = '#ffdf87';
          for (let j = 0; j < 3; j++) c.fillRect(x + 14 + j * 48, y + 16, 24, 38);
        }
      }),
    { transparent: true }
  ).material.opacity = 0.34;
}

function castFox(set, p, r, h, rock) {
  const x = p.marker + p.reach * r,
    y = p.mouth;
  const head = rock - 0.21 + p.jaw * 0.54 + 0.048 * p.drift * (1 - clamp(p.elapsed / IMPACT)) - p.tap * 0.1;
  const hinge = { ax: 86, ay: 56, lock: false };
  set.bar('fox rod', x + r * 1.8, y + r * 1.7, x + r * 2.55, h, 0.13 * r, 0.041, 0x401a20, true, false);
  set.paper('tail', 'tail', x, y, r, 0.049, rock * 2, { ax: 243, ay: 254, lock: false });
  set.paper('body', 'body', x, y, r, 0.066, 0, { lock: false });
  set.paper('jaw', 'jaw', x, y, r, 0.079, head - p.jaw * 1.44, hinge);
  set.paper('head', 'head', x, y, r, 0.089, head, hinge);
}

function hands(set, c, p, g, w, h, r, rock, reduced, gap) {
  const { mx, my, transfer, performing } = p;
  const gripX = w * 0.54 + p.hand * r,
    gripY = h * 0.81;
  const side = p.leftHand ? -1 : 1;
  const edge = p.leftHand ? 0.47 * r : w - 0.47 * r,
    faceY = h * 0.527 + rock * r;
  const scale = Math.min(1.84, (w / r) * 0.077);
  const leave = clamp(p.elapsed / IMPACT);
  const slope = (gripX - mx) / Math.max(1, gripY - my);
  if (p.swing && !g.copy)
    fist(c, p, w, h, r, reduced, (x, y, d, angle) => {
      set.bar('raised sleeve', w + d * 0.5, h * 0.69, x + d * 1.1, y + 1.84 * d, 1.21 * d, 0.14, 0x52212a);
      set.paper('fist', 'fist', x, y, d, 0.19, angle, {
        draw: () => ({
          x: -88,
          y: -83,
          w: 200,
          h: 336,
          sheet: surface(200, 336, (b) => {
            b.translate(88, 83);
            knuckles(b);
          }),
        }),
      });
    });
  if (!(g.motion < 3) || g.set.tale) {
  set.bar(
    'coat',
    edge + side * 0.48 * r,
    faceY + scale * 2 * r,
    edge,
    h,
    scale * r * 1.65,
    0.156,
    0x180f16,
    false,
    false
  );
  if(!g.debut)set.paper('nell', 'nell', edge, faceY, r * scale, 0.25, rock * 0.48 + (reduced ? 0 : .27 * p.nod), { lock: false, flip: side });
  }
  if (!p.review && leave < 1) {
    const bottom = mix(h * 0.867, h, leave),
      end = gripX + (bottom - gripY) * slope;
    const v = mix(my + r * p.scale * 0.82, bottom, leave);
    set.bar('moon rod', mx + (v - my) * slope, v, end, bottom, Math.max(3, r * 0.12), gap - 0.014);
  }
  if (performing && !g.copy) {
    set.bar('sleeve', -r, h, gripX - r, gripY + 0.12 * r, 0.78 * r, 0.268, 0x321a25, true, false);
    set.paper('player', 'hand', gripX, gripY, r * 1.45, 0.328, 0.12, { flip: -1 });
  }
  if (g.motion < 4 || g.set?.calm) return;
  const x = mix(p.marker + (p.reach + 1.95) * r, gripX, transfer);
  const y = mix(p.review ? h * 0.97 : gripY - r * 0.84, gripY, transfer);
  for (let j = 0; j <= Number(!p.swing || !!g.copy); j++) {
    const handX = x - j * r * 0.59 * transfer * (leave ? 0 : slope),
      handY = y - j * r * 0.59;
    set.bar('arm' + j, edge + side * r, y + r * (0.55 - j), handX + r * 0.75, handY, r * 0.46, 0.286, 0x281322);
    set.paper('grip' + j, 'hand', handX, handY, 0.94 * r, 0.303 + 0.01 * j, j ? -0.12 : 0.09);
  }
  if (!g.simple && !g.copy && performing) introduce(c, edge, faceY, w, h, r, g);
  if (g.pupils && performing) {
    for (let i = 0; i < 5; i++) {
      const px = w * (0.22 + i * 0.14),
        py = h * 0.818;
      const dx = g.path[Math.max(0, g.t - (reduced ? 0 : i * 2))]?.[3] || 0;
      const x = px + r * 0.21 * dx;
      set.bar('stick' + i, px, py, x, py - r, 2, 0.34);
      set.paper('pupil moon' + i, 'moon', x, py - r, r * 0.28, 0.36);
      set.paper('pupil' + i, 'hand', px, py, r * 0.52, 0.38, -0.14);
    }
  }
}

export function paintMoon({ set, c, w, h: fullHeight, hud, now }, state, t) {
  const { g, title, reduced } = state;
  const { left, h, r, p } = stagePose(state, t, w, fullHeight, state.pose);
  if (!title && ['window', 'end'].includes(g.phase)) {
    windowScene(c, w, fullHeight, g.phase === 'window' ? g.t : REVEAL, reduced, p.time, g, left, h);
    return false;
  }
  // The host freezes the clock on the title. Only the set breathes there.
  const time = title && !reduced ? now / 1000 : p.time;
  const rock = 0.038 * Math.sin(time * 1.8);
  const swell = reduced || p.review ? 0 : clamp(Math.abs(p.air) / 2.9 + Math.abs(p.drift) / 3.6);
  const gap = g.gifts>=6 && !title ? .075 : title ? 0.16 + 0.022 * Math.sin(1.2 * time) : 0.11 + 0.043 * swell;
  if (!set.layers.size) {
    // Stock the optional pieces at scene load. begin hides unused pieces.
    set.begin(w, fullHeight, time);
    scenery(set, w, h, r, 0);
    castFox(set, p, r, h, rock);
    const pose = { ...p, performing: false, review: false, elapsed: 0, swing: null };
    const hand = { pupils: true, path: [], t: 0 };
    hands(set, c, pose, hand, w, h, r, rock, reduced, gap);
    pose.swing = { travel: 0, impact: 0 };
    hand.pupils = false;
    hands(set, c, pose, hand, w, h, r, rock, reduced, gap);
    set.paper('player', 'hand', 0, 0, r, .328);
    set.bar('sleeve', 0, 0, r, r, r, .268, 0x321a25);
    set.paper('ghost', 'moon', 0, 0, r, .095, 0, { pale: true, casts: false });
  }
  set.begin(w, fullHeight, time);
  set.cloth(0, 0, w, fullHeight, () => weave(w, fullHeight, hud), reduced ? 0 : 0.15 + 0.39 * p.air, time);
  table(set, w, fullHeight, r);
  const base = p.candleY + 1.97 * r;
  if (!set.layers.has('plinth') || base < 0.864 * fullHeight) {
    set.card(
      'plinth',
      p.candleX - r * 1.5,
      base,
      3 * r,
      0.87 * fullHeight - base,
      0.94,
      () =>
        surface(270, 140, (b) => {
          b.fillStyle = '#401d27';
          b.fillRect(0, 0, 270, 140);
          b.fillStyle = '#7c3a2b';
          b.fillRect(12, 14, 246, 116);
          line(b, 0, 2, 270, 2, '#e8974c', 4);
          star(b, 135, 74, 30, '#df8943');
        }),
      { lit: false }
    ).visible = base < 0.864 * fullHeight;
  }
  if (title || g.set?.calm || g.motion === 0) set.light(p.candleX, p.candleY, r, 0, 0);
  else set.candle(p.candleX, p.candleY, r, p.lean, time);
  if (!title && g.set.route) {
    const slide = time * 0.16 + windowAt(g.set, g.t) * 0.14;
    scenery(set, w, h, r, slide - Math.floor(slide));
    destination(c, g, p, w, r);
  }
  if (!g.simple && !reduced) dust(c, p, w, h, r, time);
  if (!g.simple && p.review) review(c, p, w - left, h, r, g.current, g.set);
  if (!title && g.step && (g.set.tale ? !(g.motion < 3) || p.falling || p.review : g.motion !== 3)) castFox(set, p, r, h, rock);
  if (!title) hands(set, c, p, g, w, h, r, rock, reduced, gap);
  const { mx, my, echo } = p;
  const kick = echo >= 0 ? 1 - clamp(echo / 30) : 0;
  const swallowed = p.caught && p.falling ? ease((p.elapsed - IMPACT - 4) / 20) : 0;
  if (swallowed < 1) {
    set.paper(
      'moon',
      'moon',
      mx,
      my,
      r * (p.scale + (reduced ? 0 : kick * 0.16)),
      gap,
      0.14 * p.drift + rock,
      { opacity: 1 - swallowed }
    );
  }
  if (swallowed) {
    oval(c, mx, my, r * 0.28, r * 0.28, '#ffce77');
    star(c, mx, my, r * (0.22 + 0.33 * kick), '#fffaab');
  }
  if (echo >= 0 || (p.falling && p.elapsed >= IMPACT && p.elapsed < IMPACT + 18)) {
    for (let j = 0; j < 9; j++) {
      const a = (j * Math.PI * 2) / 9,
        d = (p.scale + 0.27 + 0.52 * (reduced ? 0 : 1 - kick)) * r;
      star(c, mx + Math.cos(a) * d, my + Math.sin(a) * d, r * (0.09 + kick * 0.13), '#fff7ab', a);
    }
  }
  const ring = set.mark(p.marker, p.height, gap);
  p.marker = ring.x;
  p.height = ring.y;
  annotate(c, state, p, w, h, r, null, (x, y, radius, drift) =>
    set.paper('ghost', 'moon', x, y, radius, 0.095, drift * 0.14, { pale: true, casts: false, opacity: 0.62 })
  );
}

export function mountC(canvas, { motion, handed } = {}, createRenderer) {
  const state = { reduced: motion === 'reduced', leftHand: handed === 'leftHand', pose: { p: { knock: {} } } };
  return lightView(
    canvas,
    (frame, g, t = 0, slip) => {
      state.g = g;
      state.slip = slip;
      state.title = !!g.title;
      return paintMoon(frame, state, t);
    },
    createRenderer
  );
}

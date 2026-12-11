// Cut-paper figures in CSS pixels. All target coordinates are shared with the thumb controller.
import * as g from './sim.js';
import { W } from './text.js';
const TAU = 2 * Math.PI,
  ink = '#302524',
  soot = '#211d20',
  brass = '#deb47a';
const mix = (a, b, t) => a + (b - a) * t;
export function board(w, h) {
  const left = 0.058 * w,
    top = 0.142 * h,
    width = 0.884 * w,
    height = 0.65 * h;
  return {
    x: (p) => left + p * width,
    y: (p) => top + p * height,
    world: (x, y) => g.point((x - left) / width, (y - top) / height),
    u: Math.min(w / 360, h / 345, 1.75)
  };
}
export function nearestGrip(b, p, grips) {
  let nearest, best = Infinity;
  for (const grip of grips) {
    const handle = grip[1];
    const distance = Math.hypot(b.x(handle.x) - b.x(p.x), b.y(handle.y) - b.y(p.y));
    if (distance <= 48 + 1e-9 && distance < best) {
      nearest = grip;
      best = distance;
    }
  }
  return nearest;
}
const paths = new Map();
function path(c, d, color, stroke, width = 1) {
  if (!paths.has(d)) paths.set(d, new Path2D(d));
  const p = paths.get(d);
  if (color) {
    c.fillStyle = color;
    c.fill(p);
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = width;
    c.stroke(p);
  }
}
function line(c, x, y, xx, yy, color, width = 1) {
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(xx, yy);
  c.lineWidth = width;
  c.strokeStyle = color;
  c.stroke();
}
function ellipse(c, x, y, a, b, col, rot = 0) {
  c.beginPath();
  c.ellipse(x, y, Math.max(0.1, a), Math.max(0.1, b), rot, 0, TAU);
  c.fillStyle = col;
  c.fill();
}
function poly(c, pts, col) {
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
  c.fillStyle = col;
  c.fill();
}
function local(c, x, y, z, fn) {
  c.save();
  c.translate(x, y);
  c.scale(z, z);
  fn();
  c.restore();
}
function bolt(c, x, y, r = 2.2) {
  ellipse(c, x, y, r + 1, r + 1, ink);
  ellipse(c, x, y, r, r, brass);
  line(c, x - r * 0.45, y + r * 0.4, x + r * 0.45, y - r * 0.4, '#78563b', 0.8);
}
function star(c, x, y, r, color) {
  poly(
    c,
    [
      [x, y - r],
      [x + r * 0.23, y - r * 0.24],
      [x + r, y],
      [x + r * 0.23, y + r * 0.24],
      [x, y + r],
      [x - r * 0.23, y + r * 0.24],
      [x - r, y],
      [x - r * 0.23, y - r * 0.24]
    ],
    color
  );
}
function moon(c, x, y, r, face = true) {
  ellipse(c, x, y, r + 1, r + 1, '#71563b');
  ellipse(c, x, y, r, r, '#ffe4a0');
  c.beginPath();
  c.arc(x - r * 0.05, y - r * 0.04, r * 0.82, 0.4, 3.58);
  c.strokeStyle = '#bd995f';
  c.lineWidth = 1;
  c.stroke();
  if (face)
    local(c, x, y, r / 20, () => {
      path(c, 'M-7 -2 Q-3 0 0 -3 M4 -5 L6 2 L3 3 M0 8 Q4 11 8 6', null, '#80623c', 1.3);
      star(c, -7, -9, 2.2, '#b48a4f');
    });
}
let paper = null;
function texture(c) {
  if (!paper) {
    const tile = document.createElement('canvas');
    tile.width = tile.height = 96;
    const t = tile.getContext('2d'),
      r = g.random(9811);
    for (let i = 0; i < 2200; i++) {
      t.fillStyle = i % 3 ? 'rgba(54,32,25,.065)' : 'rgba(255,245,196,.17)';
      t.fillRect(r() * 96, r() * 96, 0.7 + r() * 1.2, 0.7);
    }
    paper = c.createPattern(tile, 'repeat');
  }
  return paper;
}
function hills(c, w, h, base, amp, color, seed) {
  const r = g.random(seed),
    pts = [
      [0, h],
      [0, h * base]
    ];
  for (let i = 0; i <= 22; i++) pts.push([(w * i) / 22, h * (base - amp * (0.4 + r()))]);
  pts.push([w, h]);
  poly(c, pts, color);
}
function town(c, w, h) {
  const r = g.random(47);
  for (let i = 0; i < 22; i++) {
    const x = (i * w) / 21,
      y = h * (0.68 - r() * 0.1),
      a = w * (0.015 + r() * 0.023);
    c.fillStyle = '#ad764f';
    c.fillRect(x - a, y, a * 2, h * 0.14);
    poly(
      c,
      [
        [x - a - 2, y],
        [x - a * 0.16, y - h * (0.018 + r() * 0.029)],
        [x + a + 2, y]
      ],
      '#9c694b'
    );
    c.fillStyle = '#dca975';
    c.fillRect(x - a * 0.42, y + 3, 2, h * 0.012);
  }
}
function branches(c, x, y, size) {
  local(c, x, y, size, () => {
    path(
      c,
      'M-7 0 Q-1 -25 0 -56 L2 -72 L4 -56 L10 -65 L5 -48 L16 -50 L6 -44 L4 -26 L14 -35 L18 -43 L18 -36 L27 -42 L16 -30 L4 -18 L7 0 Z',
      '#79533d'
    );
  });
}
function backdrop(c, w, h, ivory) {
  const grad = c.createRadialGradient(
    w * 0.49,
    h * 0.42,
    w * 0.01,
    w * 0.45,
    h * 0.41,
    Math.max(w * 0.7, h * 0.72)
  );
  grad.addColorStop(0, ivory ? '#f9ecd2' : '#ffe5a4');
  grad.addColorStop(0.52, ivory ? '#e8d2ad' : '#eac186');
  grad.addColorStop(1, ivory ? '#b59876' : '#ac7351');
  c.fillStyle = grad;
  c.fillRect(0, 0, w, h);
  c.fillStyle = texture(c);
  c.fillRect(0, 0, w, h);
  const r = g.random(83);
  for (let i = 0; i < 29; i++) {
    const x = r() * w,
      y = (0.13 + r() * 0.41) * h;
    if (i % 4) ellipse(c, x, y, 1, 0.85, '#b58d5c');
    else star(c, x, y, 2.8, '#bd996a');
  }
  hills(c, w, h, 0.74, 0.065, '#cda070', 578);
  town(c, w, h);
  hills(c, w, h, 0.795, 0.054, '#a37354', 41);
  hills(c, w, h, 0.84, 0.055, '#835b46', 1);
  branches(c, w * 0.08, h * 0.8, Math.min(w / 555, h / 540));
  branches(c, w * 0.92, h * 0.8, Math.min(w / 630, h / 640));
}
function curtains(c, w, h, u) {
  // A shallow scalloped pelmet leaves the working cloth clear, even in portrait.
  for (const side of [-1, 1]) {
    c.save();
    if (side === 1) {
      c.translate(w, 0);
      c.scale(-1, 1);
    }
    c.scale(w, h);
    path(c, 'M0 0 H.19 Q.135 .13 .048 .265 Q.032 .42 .026 .59 L0 .70Z', '#693736');
    path(c, 'M.016 0 H.139 Q.085 .20 .035 .264 Q.024 .43 .013 .50Z', '#874b41');
    path(c, 'M.061 0 H.093 Q.073 .14 .034 .236Z', '#442b2d');
    path(c, 'M.01 .255 Q.031 .257 .055 .24 L.058 .252 Q.035 .275 .013 .274Z', '#cf9f63');
    c.restore();
  }
  c.fillStyle = '#372727';
  c.fillRect(0, 0, w, h * 0.034);
  const sw = w / 9;
  for (let i = -1; i <= 9; i++) {
    c.beginPath();
    c.moveTo(i * sw, 0);
    c.lineTo((i + 1) * sw, 0);
    c.lineTo((i + 1) * sw, h * 0.036);
    c.quadraticCurveTo((i + 0.5) * sw, h * 0.102, i * sw, h * 0.036);
    c.closePath();
    c.fillStyle = i % 2 ? '#633738' : '#713f3b';
    c.fill();
    c.beginPath();
    c.moveTo(i * sw, h * 0.036);
    c.quadraticCurveTo((i + 0.5) * sw, h * 0.102, (i + 1) * sw, h * 0.036);
    c.strokeStyle = '#a37a54';
    c.lineWidth = 1.3 * u;
    c.stroke();
  }
  line(c, 0, h * 0.019, w, h * 0.019, '#a47450', 1.4 * u);
}
function theatreFloor(c, w, h) {
  c.fillStyle = '#47332d';
  c.fillRect(0, 0.795 * h, w, h * 0.205);
  c.fillStyle = '#b28b5f';
  c.fillRect(0, 0.8 * h, w, 2);
  c.fillStyle = '#2b2221';
  c.fillRect(0, 0.816 * h, w, h * 0.184);
}
function crowd(c, w, h, seated, t = 0, bow = false, arrival = null) {
  const count = Math.min(25, Math.ceil((25 * seated) / g.HOUSE)),
    r = g.random(39),
    u = Math.min(w / 405, h / 390, 1.55);
  for (let i = 0; i < 25; i++) {
    let x = ((i + 0.3 + r() * 0.25) * w) / 25,
      y = h * (0.98 + r() * 0.024),
      z = u * (0.78 + r() * 0.38),
      up = bow ? 2 + 4 * Math.sin(t * 4 + i) : 0;
    ellipse(c, x, y + 4 * z, 8 * z, 7 * z, '#704e3a');
    if (i >= count) continue;
    if (arrival) {
      const oldCount = Math.min(25, Math.ceil((25 * arrival.before) / g.HOUSE));
      if (i >= Math.min(oldCount, 25 - Math.min(4, arrival.count))) x += (w - x) * arrival.remaining;
    }
    ellipse(c, x, y - 6 * z - up, 4.2 * z, 5.1 * z, soot);
    ellipse(c, x, y + 3 * z - up, 8.2 * z, 7.2 * z, soot);
    if (i % 7 === 0) ellipse(c, x, y - 9 * z - up, 7 * z, 1.4 * z, ink);
    if (bow && i % 3 === 0) {
      line(c, x - 5 * z, y, x - 10 * z, y - 12 * z - up, soot, 2 * z);
      line(c, x + 5 * z, y, x + 10 * z, y - 13 * z - up, soot, 2 * z);
    }
  }
}
function perch(c, b, p) {
  const x = b.x(p.x),
    y = b.y(p.y),
    u = b.u;
  line(c, x - 6 * u, y + 3 * u, x - 9 * u, b.y(1), ink, 4 * u);
  line(c, x - 6 * u, y + 24 * u, x + 9 * u, y + 4 * u, ink, 2 * u);
  line(c, x - 14 * u, y + 4 * u, x + 13 * u, y + 4 * u, ink, 4 * u);
}
function chimney(c, b, roof) {
  const x = b.x(roof.x),
    y = b.y(roof.y),
    a = b.x(0.055) - b.x(0),
    base = b.y(1);
  poly(
    c,
    [
      [x - a * 0.86, y],
      [x + a * 0.93, y],
      [x + a * 0.88, base],
      [x - a * 0.94, base]
    ],
    '#4e3731'
  );
  c.fillStyle = '#382a28';
  c.fillRect(x - a, y, a * 2, 5 * b.u);
  for (let i = 1; y + i * 10 * b.u < base; i++) {
    const yy = y + i * 10 * b.u;
    line(c, x - a * 0.85, yy, x + a * 0.85, yy, '#805844', 0.8 * b.u);
    const k = x + (i % 2 ? 0.34 : -0.39) * a;
    line(c, k, yy - 7 * b.u, k, yy, '#805844', 0.8 * b.u);
  }
}
const itemPaths = {
  glove:
    'M-8 11 L-11 2 Q-13 -5 -10 -4 L-6 0 L-7 -11 Q-6 -15 -4 -12 L-1 -4 L-2 -14 Q0 -18 2 -14 L3 -4 L4 -13 Q7 -16 7 -12 L7 -3 L10 -9 Q13 -11 12 -7 L10 2 L5 9 L5 13 Z',
  key: 'M-7 2 A6 6 0 1 1 -5 -5 L9 -10 L12 -8 L10 -5 L8 -6 L6 -3 L4 -4 Z',
  feather: 'M-7 11 Q-9 -4 10 -13 Q15 0 -3 6 L-7 14 Z',
  letter: 'M-11 -7 L11 -7 L12 8 L-11 8 Z',
  ring: 'M-3 -7 L0 -11 L4 -7 L2 -4 Z',
  rose: 'M-4 11 L2 -3 L0 -3 Q-10 -2 -7 -9 Q-9 -15 -2 -13 Q0 -17 4 -12 Q12 -14 10 -7 Q12 0 4 0 L-2 12 Z',
  bell: 'M-8 5 Q-5 0 -5 -6 Q-5 -12 1 -12 Q7 -11 6 -5 Q6 0 10 4 L10 6 Z'
};
function item(c, x, y, type, z = 1) {
  local(c, x, y, z, () => {
    if (type === 'moon') return moon(c, 0, 0, 11);
    if (type === 'ring') {
      c.beginPath();
      c.arc(0, 0, 6, 0, TAU);
      c.lineWidth = 3;
      c.strokeStyle = '#b57933';
      c.stroke();
    }
    path(
      c,
      itemPaths[type] || itemPaths.key,
      type === 'glove' ? '#955747' : type === 'rose' ? '#934239' : '#d6a55f',
      '#493126',
      1.25
    );
    if (type === 'key') ellipse(c, -8, -3, 2.3, 2.3, '#493126');
    if (type === 'letter') path(c, 'M-10 -6 L0 1 L10 -6', null, '#6c4c37', 1);
  });
}
function hinge(c, x, y, ex, ey, bend, col, width) {
  const dx = ex - x,
    dy = ey - y,
    d = Math.hypot(dx, dy) || 1;
  const joint = { x: (x + ex) / 2 - (dy / d) * bend, y: (y + ey) / 2 + (dx / d) * bend };
  line(c, x, y, joint.x, joint.y, col, width);
  line(c, joint.x, joint.y, ex, ey, col, width * 0.72);
  bolt(c, joint.x, joint.y, width * 0.27);
  return joint;
}
function bird(c, x, y, z, stroke = 0, held = '') {
  local(c, x, y, z, () => {
    const rise = g.clamp(stroke, -1, 1),
      bodyY = -20 + rise * 2;
    line(c, -8, bodyY, -16, 58, '#5b4939', 1.35);
    hinge(c, -7, bodyY + 5, 0, 0, -3, soot, 2.9);
    path(c, 'M-2 -2 L-2 3 L1 5 M1 0 L5 3 L8 2', null, ink, 1.55);
    c.save();
    c.translate(-6, bodyY);
    path(
      c,
      'M-25 -6 L-13 -2 Q-6 -9 4 -6 Q11 -17 18 -12 L20 -9 L28 -6 L19 -4 Q19 4 9 6 Q0 12 -11 4 L-26 1 L-17 -1Z',
      soot
    );
    c.save();
    c.rotate(-0.18 + rise * 0.65);
    path(c, 'M2 -1 Q-2 -13 -17 -27 L-12 -14 L-25 -24 L-17 -10 L-29 -16 L-22 -5 Q-9 7 2 -1Z', '#40302c');
    path(c, 'M-14 -18 L-4 -4 M-22 -15 L-9 -4', null, '#88664d', 0.85);
    c.restore();
    bolt(c, 0, -1, 2.15);
    ellipse(c, 15, -9, 1.45, 1.45, '#f3d89e');
    c.restore();
    if (held) item(c, 3, 6, held, 0.68);
  });
}
function fox(c, x, y, z, { jaw = 0.2, paw = null, rod = true, depth = 0 } = {}) {
  // Nose is the origin. The foreleg has its own elbow; the wrist stays under the brass control.
  c.save();
  c.translate(x, y);
  c.scale(z, z);
  if (depth > 0.12) {
    c.filter = 'blur(' + Math.min(2, depth * 1.65) + 'px)';
    c.shadowColor = 'rgba(48,33,26,.5)';
    c.shadowBlur = depth * 2;
  }
  if (rod) line(c, -29, 11, -40, 91, '#664a37', 2);
  path(
    c,
    'M-24 6 Q-38 19 -62 14 Q-91 8 -95 -16 Q-102 7 -88 21 Q-76 34 -54 26 L-43 24 L-51 42 L-46 43 L-36 29 L-22 21 L-15 37 L-8 39 L-15 17Z',
    soot
  );
  path(c, 'M-95 -16 Q-100 0 -95 11 L-89 7 L-88 13 L-84 13 Q-91 5 -95 -16Z', '#be9a70');
  path(
    c,
    'M-40 17 L-33 -3 L-33 -27 L-22 -17 L-14 -31 L-10 -16 L-5 -8 L10 -3 L2 1 L-9 3 L-13 13 L-27 18Z',
    soot
  );
  c.save();
  c.translate(-17, 2);
  c.rotate(0.16 + jaw * 0.49);
  path(c, 'M0 -3 L22 -1 L18 3 L11 3 L5 7 L-2 6Z', '#382b28');
  c.restore();
  path(c, 'M-29 -22 L-24 -15 L-28 -12Z M-16 -24 L-15 -16 L-20 -14Z', '#997252');
  ellipse(c, -10, -9, 2.4, 1.3, '#f2ce88', -0.22);
  ellipse(c, 6, -3, 1.8, 1.4, '#936747');
  bolt(c, -19, 4, 2.3);
  bolt(c, -48, 20, 2.1);
  const end = paw ? { x: (paw.x - x) / z, y: (paw.y - y) / z } : { x: -6, y: 27 };
  hinge(c, -25, 16, end.x, end.y, 6, soot, 4.7);
  ellipse(c, end.x, end.y, 5.8, 2.6, soot, -0.15);
  c.restore();
}
function ferry(c, x, y, z, sailed) {
  local(c, x, y, z, () => {
    path(c, 'M-25 0 Q-5 2 24 -3 L15 7 L-14 8Z', '#47342c');
    line(c, 0, 0, 0, -29, '#4e382d', 1.7);
    if (sailed) path(c, 'M-2 -27 L-2 -3 L-19 -3 Q-10 -12 -2 -27Z', '#825844');
  });
}
function maskProp(c, b, s, p) {
  local(c, b.x(p.x), b.y(p.y), b.u, () => {
    if (s.mask === 'wing')
      path(c, 'M-31 18 L-23 -18 L-11 -9 L-3 -28 L6 -5 L19 -17 L30 20Z', '#493a33', '#72563e', 1);
    else path(c, 'M-21 23 L-12 -31 Q-2 -4 28 12Z', '#79543c', '#44312c', 1.6);
  });
}
function ring(c, x, y, u, { active = false, done = false, r = 12 } = {}) {
  const radius = Math.max(9, r * u);
  c.beginPath();
  c.arc(x, y, radius, 0, TAU);
  c.lineWidth = (active ? 3 : 1.6) * u;
  c.strokeStyle = done ? '#69573a' : active ? '#fff0ad' : '#fff0cb';
  c.stroke();
  c.beginPath();
  c.arc(x, y, radius + 2 * u, 0, TAU);
  c.lineWidth = 1.2 * u;
  c.strokeStyle = '#6f4d35';
  c.stroke();
  if (active)
    for (let i = 0; i < 4; i++) {
      const a = (Math.PI * i) / 2;
      line(
        c,
        x + Math.cos(a) * (radius + 4 * u),
        y + Math.sin(a) * (radius + 4 * u),
        x + Math.cos(a) * (radius + 7 * u),
        y + Math.sin(a) * (radius + 7 * u),
        '#795536',
        1.35 * u
      );
    }
}
function gripRing(c, b, p, ui, selected) {
  const pulse = selected && !ui.drag && !ui.reduced ? 3 * Math.sin(ui.time * 6) : 0;
  ring(c, b.x(p.x), b.y(p.y), b.u, { r: 13 + pulse, active: selected });
}
function timingRing(c, b, p, lit, untilOpen) {
  const x = b.x(p.x), y = b.y(p.y);
  const rx = b.x(g.DROP_RADIUS) - b.x(0), ry = b.y(g.DROP_RADIUS) - b.y(0);
  const outline = (extra, color, width) => {
    c.beginPath();
    c.ellipse(x, y, rx + extra, ry + extra, 0, 0, TAU);
    c.lineWidth = width * b.u;
    c.strokeStyle = color;
    c.stroke();
  };
  if (lit) ellipse(c, x, y, rx, ry, '#ffdf7396');
  outline(0, '#61442c', 4);
  outline(0, lit ? '#fffbcf' : '#efd6a0', lit ? 2.8 : 1.6);
  if (!lit && untilOpen <= g.WARNING_MS) {
    const extra = 32 * b.u * untilOpen / g.WARNING_MS;
    outline(extra, '#61442c', 4);
    outline(extra, '#fff8cb', 2);
  }
}
function trail(c, b, list, col, dash = []) {
  if (!list?.length) return;
  c.save();
  c.beginPath();
  list.forEach((p, i) => (i ? c.lineTo(b.x(p.x), b.y(p.y)) : c.moveTo(b.x(p.x), b.y(p.y))));
  c.strokeStyle = col;
  c.lineWidth = 1.8 * b.u;
  c.setLineDash(dash.map((n) => n * b.u));
  c.stroke();
  c.restore();
}
function flightBird(c, b, p, t, held = '', size = 1) {
  const pos = g.sample(p, t),
    before = g.sample(p, Math.max(0, t - 0.025)),
    next = g.sample(p, Math.min(1, t + 0.025));
  bird(
    c,
    b.x(pos.x),
    b.y(pos.y),
    b.u * size,
    g.clamp((next.y - before.y) * 17 + (next.x - before.x) * 2, -1, 1),
    held
  );
}
function blendPoint(a, b, t) {
  return g.point(mix(a.x, b.x, t), mix(a.y, b.y, t));
}
// Re-stage the positions the caller actually caught, including Mina's phase at handoff.
function signedPose(show, t) {
  const [take, offer, catchMark] = show.marks;
  const handAt = offer?.at ?? 0.5,
    catchAt = catchMark?.at ?? 0.72;
  const at =
    t < 0.6
      ? mix(0, handAt, t / 0.6)
      : t < 0.86
        ? mix(handAt, catchAt, (t - 0.6) / 0.26)
        : mix(catchAt, 1, (t - 0.86) / 0.14);
  const prop = take ?? g.defaultPaw;
  const claw = offer ?? g.sample(g.billFlight(show), handAt);
  const paw =
    t < 0.22
      ? blendPoint(g.defaultPaw, prop, t / 0.22)
      : t < 0.6
        ? blendPoint(prop, claw, (t - 0.22) / 0.38)
        : blendPoint(claw, g.defaultPaw, (t - 0.6) / 0.4);
  return { at, paw, rack: prop, held: t < 0.22 ? 'rack' : t < 0.6 ? 'paw' : t < 0.86 ? 'bird' : 'glove' };
}
function rail(c, b, p) {
  star(c, b.x(p.x), b.y(p.y), 8 * b.u, '#ffedb6');
  ring(c, b.x(p.x), b.y(p.y), b.u, { r: 14 });
}
function teller(c, x, y, z, t) {
  local(c, x, y, z, () => {
    ellipse(c, -4, -9, 5, 5, soot);
    ellipse(c, 0, -7, 5.5, 7, soot);
    path(c, 'M3 -10 L9 -6 L4 -5 L3 0 L7 3 L11 16 L-10 16 L-7 2 L-2 -1Z', soot);
    hinge(c, 1, 3, 18, -4 + Math.sin(t) * 2, 3, soot, 3);
  });
}
function strip(c, w, h, b, s, t, reduced) {
  // Backlight the working booth: its crew stays legible beneath the larger stage.
  const cloth = c.createLinearGradient(0, h * 0.826, 0, h * 0.965);
  cloth.addColorStop(0, '#ac8058');
  cloth.addColorStop(0.42, '#edc58a');
  cloth.addColorStop(1, '#b38a61');
  c.fillStyle = cloth;
  c.fillRect(w * 0.045, h * 0.829, w * 0.91, h * 0.127);
  line(c, w * 0.045, h * 0.828, w * 0.955, h * 0.828, '#f0ca88', b.u);
  line(c, w * 0.045, h * 0.956, w * 0.955, h * 0.956, '#6e4f37', b.u);
  if (s.book) line(c, w * 0.49, h * 0.829, w * 0.49, h * 0.956, '#79573c', 2 * b.u);

  const p = g.flight(s),
    ms = reduced ? Math.floor(s.companyMs / 300) * 300 : s.companyMs,
    travel = g.entranceMs(s);
  const localMs = ms % g.soloPeriod(s);
  const returning = localMs < 500 && ms >= g.soloPeriod(s);
  const at = returning ? 1 - localMs / 500 : g.clamp((localMs - 500) / travel);
  const cycle = ((ms - (s.book?.startMs ?? 0)) % g.SHOT) / g.SHOT;
  const y = h * 0.9,
    span = w * (s.book ? 0.28 : 0.46),
    x = w * 0.16,
    ys = h * 0.12;
  teller(c, w * 0.1, y, b.u * 0.64, t * TAU);
  const pos = g.sample(p, at),
    bx = x + pos.x * span,
    by = y - (0.7 - pos.y) * ys;
  line(c, w * 0.1 + b.u * 10, y - 2, bx - 3 * b.u, by - 6 * b.u, '#634738', 1);
  local(c, bx, by, b.u * 0.52, () =>
    bird(
      c,
      0,
      0,
      1,
      reduced ? 0 : (g.sample(p, Math.min(1, at + 0.035)).y - pos.y) * 20,
      returning ? 'glove' : ''
    )
  );
  if (s.book) {
    const show = { ...s, ...s.book };
    const route = g.billFlight(show);
    const performance = signedPose(show, cycle);
    const pBird = g.sample(route, performance.at),
      paw = performance.paw,
      x0 = w * 0.52,
      len = w * 0.4;
    const kx = x0 + paw.x * len,
      ky = y - (0.7 - paw.y) * ys;
    const tx = x0 + pBird.x * len,
      ty = y - (0.7 - pBird.y) * ys;
    const inClaw = performance.held === 'bird';
    fox(c, kx - 2 * b.u, ky - 4 * b.u, b.u * 0.38, { jaw: 0.5, rod: false, paw: { x: kx, y: ky } });
    bird(c, tx, ty, b.u * 0.39, (g.sample(route, Math.min(1, cycle + 0.035)).y - pBird.y) * 20);
    const gate = g.sample(route, 0.72);
    const gx = x0 + gate.x * len,
      gy = y - (0.7 - gate.y) * ys;
    item(c, gx, gy, 'glove', b.u * 0.39);
    const place =
      performance.held === 'glove'
        ? [gx, gy]
        : performance.held === 'rack'
          ? [x0 + performance.rack.x * len, y - (0.7 - performance.rack.y) * ys]
          : inClaw
            ? [tx, ty]
            : [kx, ky];
    item(c, place[0], place[1] + 2 * b.u, g.billName(show), b.u * 0.36);
  } else {
    for (let i = 0; i < 5; i++) {
      const xx = w * 0.76 + i * w * 0.04;
      ellipse(
        c,
        xx,
        y,
        2.1 * b.u,
        2.1 * b.u,
        i === Math.min(4, Math.floor(cycle * 5)) ? '#ffdf95' : '#896a50'
      );
    }
  }
}
function entrance(c, b, s, ui, t) {
  const audition = s.phase === 'audition',
    pin = s.phase === 'pins',
    set = audition ? { ...g.auditionSet(s) } : g.scenery(s.level, s.seed);
  if (audition && ui.drag?.kind === 'rig') set[s.tool] = ui.drag.p;
  perch(c, b, set.perch);
  chimney(c, b, set.roof);
  const route = audition ? g.flight(s) : s.take,
    film = s.film;
  const flying = !!film && ['solo', 'study', 'take'].includes(film.kind);
  const at = flying
    ? Math.min(1, film.ms / g.entranceMs(s))
    : s.result === 'soloGood'
      ? 1
      : s.phase === 'flight' && s.take
        ? g.STOPS[s.beat]
        : 0;
  const impact = audition ? g.roofHit(route, set) : null;
  const bad = impact !== null,
    bonk = (s.result === 'soloMiss' || s.result === 'roofMiss') && !flying;
  if (s.phase === 'flight' && s.previous) trail(c, b, s.previous.take, '#997b637d', [1, 6]);
  if (route) trail(c, b, route, '#8a5d41', [3, 4]);
  if (ui.drag?.kind === 'take') trail(c, b, ui.drag.points, '#755037');
  const carried = (flying && at === 1 && !bad) || s.result === 'soloGood';
  const fall = (bad && flying && at >= impact) || bonk;
  let glove = fall ? g.point(set.roof.x + 0.12, 0.86) : set.glove;
  if (fall) teller(c, b.x(glove.x), b.y(glove.y) + b.u * 13, b.u * 0.81, t);
  if (!carried) item(c, b.x(glove.x), b.y(glove.y), 'glove', b.u * 0.95);
  const current = ui.drag?.kind === 'take' ? ui.drag.p : null;
  if (current) bird(c, b.x(current.x), b.y(current.y), b.u, ui.drag.slope || 0);
  else if (flying || s.result === 'soloGood' || (s.phase === 'flight' && s.take))
    flightBird(c, b, route, bad ? Math.min(at, impact) : at, carried ? 'glove' : '');
  else bird(c, b.x(set.perch.x), b.y(set.perch.y), b.u, 0);
  if (!pin && !audition && !current) {
    gripRing(c, b, set.perch, ui, true);
    ring(c, b.x(set.glove.x), b.y(set.glove.y), b.u, { r: 17 });
  }
  if (pin)
    for (let i = 0; i < 3; i++) {
      const p = route[s.pins[i] ?? g.sourcePin(s, i)];
      if (s.pins.length === i) gripRing(c, b, p, ui, true);
      else ring(c, b.x(p.x), b.y(p.y), b.u, { done: s.pins.length > i });
      if (s.pins.length > i) bolt(c, b.x(p.x), b.y(p.y), 3 * b.u);
    }
  if (audition && !flying) {
    const rig = s.tool !== 'flight';
    const p = rig ? set[s.tool] : ui.drag?.kind === 'lift' ? ui.drag.p : route[s.pins[1]];
    if (rig) {
      const socket = g.scenery(2, s.seed)[s.tool];
      if (ui.guideRig !== false) trail(c, b, [p, socket], '#5c391e', [2, 3]);
      local(c, b.x(socket.x), b.y(socket.y), b.u, () => {
        path(c, 'M0 -16 L4.4 -5 L15 -5 L6.5 2 L10 14 L0 7 L-10 14 L-6.5 2 L-15 -5 L-4.4 -5 Z',
          '#fff57a', '#4c311b', 2.4);
      });
    }
    gripRing(c, b, p, ui, true);
  }
}
function doubleAct(c, b, s, ui) {
  const v = g.venue(s),
    set = g.billSet(s),
    prop = g.billName(s);
  const play = s.film?.kind === 'duet';
  const shot = play ? signedPose(s, s.film.ms / g.SHOT) : null;
  const tip = ui.drag?.kind === 'paw' ? ui.drag.p : (shot?.paw ?? v.grip);
  const at = shot?.at ?? v.at,
    rack = shot?.rack ?? v.rack;
  const held = shot?.held ?? (s.beat === 0 ? 'rack' : s.beat === 1 ? 'paw' : s.marks[2] ? 'glove' : 'bird');
  perch(c, b, set.perch);
  chimney(c, b, set.roof);
  trail(c, b, v.route, '#78543e82', [3, 5]);
  if (!play && s.beat > 0) {
    const last = v.route.length - 1;
    const band = [
      g.sample(v.route, v.windowStart),
      ...v.route.slice(Math.ceil(last * v.windowStart), Math.ceil(last * v.windowEnd)),
      g.sample(v.route, v.windowEnd)
    ];
    trail(c, b, band, '#fff1b6');
    for (const p of [band[0], band.at(-1)]) bolt(c, b.x(p.x), b.y(p.y), 3 * b.u);
  }
  line(c, b.x(0.72), b.y(-0.04), b.x(rack.x), b.y(rack.y), '#765439', 2 * b.u);
  if (held === 'rack') item(c, b.x(rack.x), b.y(rack.y), prop, b.u);
  if (!play && s.beat === 0) ring(c, b.x(rack.x), b.y(rack.y), b.u, { r: 18 });
  if (!play && s.beat > 0 && !s.marks[s.beat]) {
    const pass = s.beat === 1;
    timingRing(c, b, pass ? v.ghost : v.gate, pass ? v.passLit : v.lit, v.untilOpen);
  }
  if (s.beat === 2 || play) {
    const gate = v.gate;
    local(c, b.x(gate.x), b.y(gate.y) + 6 * b.u, b.u, () => {
      c.rotate(held === 'glove' ? -0.6 : -0.18);
      item(c, 0, 0, 'glove', 1.2);
    });
    if (held === 'glove') item(c, b.x(gate.x), b.y(gate.y), prop, b.u * 0.85);
    if (!play && !s.marks[2]) gripRing(c, b, gate, ui, true);
  }
  const x = b.x(tip.x),
    y = b.y(tip.y);
  fox(c, x - 4 * b.u, y - 12 * b.u, b.u * 0.82, { jaw: 0.5, paw: { x, y } });
  if (held === 'paw') item(c, x, y - 3 * b.u, prop, b.u * 0.9);
  flightBird(c, b, v.route, at, held === 'bird' ? prop : '');
  if (!play && s.beat !== 2 && !s.marks[s.beat]) gripRing(c, b, tip, ui, true);
}
function promotion(c, b, s) {
  const second = s.sold > 0;
  const t = g.clamp(s.film.ms / g.PROMOTION);
  const ease = g.clamp((t - 0.12) / 0.62);
  const hand = blendPoint(g.point(0.31, 0.7), g.point(0.67, 0.59), ease * ease * (3 - 2 * ease));
  const z = b.u;
  // Two wrists and a single rod. The first hand opens only after the second takes the weight.
  teller(c, b.x(0.23), b.y(0.76), z * 1.6, 0);
  teller(c, b.x(0.73), b.y(0.71), z * 1.6, 0);
  const old = blendPoint(hand, g.point(0.36, 0.77), g.clamp((t - 0.69) / 0.25));
  hinge(c, b.x(0.23), b.y(0.75), b.x(old.x), b.y(old.y), 6 * z, soot, 7 * z);
  const reach = blendPoint(g.point(0.7, 0.73), hand, g.clamp(t / 0.52));
  hinge(c, b.x(0.74), b.y(0.7), b.x(reach.x), b.y(reach.y), -7 * z, ink, 7 * z);
  const top = g.point(hand.x - 0.06, hand.y - 0.35);
  line(c, b.x(hand.x), b.y(hand.y + 0.1), b.x(top.x), b.y(top.y), ink, 3 * z);
  if (second) fox(c, b.x(top.x), b.y(top.y), z * 0.8, { rod: false });
  else bird(c, b.x(top.x), b.y(top.y), z * 0.84, -0.3);
  for (const p of [old, reach]) item(c, b.x(p.x), b.y(p.y), 'glove', z * 0.8);
  bolt(c, b.x(hand.x), b.y(hand.y), 4 * z);
}
function cloud(c, b, p) {
  const center = g.cloudCenter(p),
    x = b.x(center.x),
    y = b.y(center.y),
    u = b.u;
  line(c, x, y, b.x(p.x), b.y(p.y), '#6e513f', 2 * u);
  for (const [dx, dy, r] of [
    [-13, 0, 12],
    [0, -6, 15],
    [15, 1, 11]
  ])
    ellipse(c, x + dx * u, y + dy * u, r * u, 0.68 * r * u, '#715648');
}
function timingRail(c, b, s, beat, height) {
  const m = g.meeting(s);
  const low = beat === 2 ? m.time - m.tolerance : Math.max((s.pickup + 1) / 10, m.time);
  const high = beat === 2 ? Math.min(s.mask === 'sail' ? 0.7 : 1, m.time + m.tolerance) : 0.8;
  const a = g.cuePoint(0),
    z = g.cuePoint(10);
  const y = b.y(height ?? a.y);
  line(c, b.x(a.x), y, b.x(z.x), y, ink, 4 * b.u);
  if (low <= high)
    line(c, b.x(mix(a.x, z.x, g.clamp(low))), y, b.x(mix(a.x, z.x, g.clamp(high))), y, '#fff3b5', 8 * b.u);
  for (let n = 0; n <= 10; n++) {
    const x = b.x(g.cuePoint(n).x);
    line(c, x, y - 3 * b.u, x, y + 3 * b.u, '#78593f', b.u);
  }
}
function joint(c, b, s) {
  const p = g.rodPoint(s);
  line(c, b.x(0.47), b.y(0.21), b.x(p.x), b.y(p.y), ink, 3 * b.u);
  line(c, b.x(p.x), b.y(p.y), b.x(s.foot.x), b.y(s.foot.y), ink, 3 * b.u);
  bolt(c, b.x(p.x), b.y(p.y), 4 * b.u);
}
function editScene(c, b, s, ui) {
  const f = g.cut(s),
    m = g.meeting(s),
    u = b.u;
  const grips = g.finaleGrips(s),
    star = g.returnPose(s, 1);
  const target = (p, r = 15) => {
    rail(c, b, p);
    ring(c, b.x(p.x), b.y(p.y), u, { r });
  };
  const held = ui.drag?.kind;
  const wanted = s.beat === 3 && !s.mask && f.moored ? 'sail' : {
    moonBig: 'depth', noseMiss: 'nose', rodShows: s.mask || 'wing', footMiss: 'foot',
    cradleMiss: 'cradle', shutterMiss: 'shutter', birdEarly: 'pickup', birdLate: 'pickup',
    dockMiss: 'dock', releaseLate: 'pickup', sailEarly: 'ferry', sailLate: 'ferry',
    skyMiss: 'hook', skyNear: 'hook', cloudMiss: 'cloud'
  }[g.fault(s, s.beat)];
  switch (s.beat) {
    case 0: {
      const dest = g.biteMark(s),
        lamp = g.depthPoint(1);
      line(c, b.x(lamp.x), b.y(0.28), b.x(lamp.x), b.y(lamp.y), '#806440', 3 * u);
      ellipse(c, b.x(lamp.x), b.y(lamp.y), 10 * u, 6 * u, brass);
      moon(c, b.x(dest.x), b.y(dest.y), 14 * u);
      fox(c, b.x(s.nose.x), b.y(s.nose.y), u * (0.68 + 1.08 * s.depth), {
        jaw: f.jaw ? 0.18 : 1.15,
        depth: s.depth
      });
      if (!f.jaw) target(dest);
      break;
    }
    case 1:
      joint(c, b, s);
      fox(c, b.x(0.51), b.y(0.27), u, { rod: false });
      if (!f.rod) {
        target(g.rodPoint(s));
        target(g.footSocket);
      }
      break;
    case 2: {
      const flight = g.finalFlight(s);
      trail(c, b, flight, '#875e44', [3, 5]);
      const at = g.clamp((s.pickup / 10 - 0.06) / g.scoreSpan(s));
      flightBird(c, b, flight, Math.abs(f.offset) <= m.tolerance ? m.t : at);
      moon(c, b.x(s.cradle.x), b.y(s.cradle.y), 10 * u);
      target(m.p);
      if (s.mask === 'wing') {
        line(c, b.x(0.18), b.y(0.04), b.x(0.18), b.y(0.65), '#695342', 2 * u);
        line(c, b.x(0.14), b.y(m.p.y), b.x(0.24), b.y(m.p.y), '#ffedaf', 5 * u);
        line(c, b.x(0.18), b.y(s.shutter), b.x(0.62), b.y(s.shutter), '#53423588', 2 * u);
      }
      timingRail(c, b, s, 2);
      break;
    }
    case 3:
      joint(c, b, s);
      line(c, b.x(0.7), b.y(g.quay.y), b.x(0.94), b.y(g.quay.y), '#5b4131', 5 * u);
      target(g.quay);
      target(g.rodPoint(s));
      ferry(c, b.x(s.dock.x), b.y(s.dock.y), u * 1.25, s.mask !== 'sail' || f.ferry);
      if (s.mask === 'sail') {
        timingRail(c, b, s, 3, 0.16);
        if (s.pickup >= 8) timingRail(c, b, s, 2, 0.38);
      }
      break;
    case 4:
      bird(c, b.x(star.x), b.y(star.y), 0.8 * u, 0);
      cloud(c, b, s.cloud);
      line(c, b.x(s.hook.x), b.y(-0.08), b.x(s.hook.x), b.y(s.hook.y), '#604b3c', 1.8 * u);
      pathHook(c, b.x(s.hook.x), b.y(s.hook.y), u);

      // Keep the release mark visible over the claw and cloud at every zoom.
      ellipse(c, b.x(star.x), b.y(star.y), 18 * u, 18 * u, '#664730');
      target(star, 21);
      if (f.sky) moon(c, b.x(s.hook.x), b.y(s.hook.y) + 6 * u, 11 * u);
      if (!f.clearSky) {
        const rest = g.cloudRest;
        moon(c, b.x(rest.x), b.y(rest.y), 10 * u, false);
        ellipse(c, b.x(rest.x) + 4 * u, b.y(rest.y) - 2 * u, 8 * u, 9 * u, '#976f4b');
        ring(c, b.x(rest.x), b.y(rest.y), u, { r: 17 });
      }
      break;
  }
  for (const [id, p] of grips) {
    if (id === 'wing' || id === 'sail') maskProp(c, b, { mask: id }, p);
    gripRing(c, b, p, ui, id === (held || wanted));
    const label = W.grips[id];
    c.font = '600 ' + Math.max(12, 12 * u) + 'px system-ui';
    c.textAlign = 'center';
    const width = c.measureText(label).width + 8,
      x = g.clamp(b.x(p.x), width / 2, b.x(1) + 4 - width / 2),
      y = p.y > 0.76 ? b.y(p.y) - 18 * u - Math.max(15, 15 * u) : b.y(p.y) + 18 * u;
    c.fillStyle = '#392c24';
    c.fillRect(x - width / 2, y, width, Math.max(15, 15 * u));
    c.fillStyle = '#ffebc7';
    c.fillText(label, x, y + Math.max(12, 12 * u));
  }
}
function finale(c, b, s, ui, t) {
  const watching = s.phase === 'audience',
    end = s.phase === 'end',
    ft = watching ? s.film.ms / g.SHOT : 0;
  const beat = end ? 4 : watching ? Math.min(4, Math.floor(ft * 5)) : s.beat,
    sub = watching ? Math.min(1, ft * 5 - beat) : 1;
  const z = s.depth;
  const cs = s;
  const m = g.meeting(cs),
    f = g.cut(cs),
    rod = g.rodPoint(cs),
    ret = g.returnPose(cs, 1);
  const actual = g.finalFlight(cs),
    nominated = g.clamp((cs.pickup / 10 - 0.06) / g.scoreSpan(cs));
  // At a passing release the claw meets the moon while the jaw is open. A wide jaw gives
  // more time, not a teleport. The following shot picks up at exactly the same position.
  const hit = m.t,
    meetAt = 0.58;
  const flightT =
    beat === 0
      ? hit * 0.12 * sub
      : beat === 1
        ? hit * (0.12 + 0.43 * sub)
        : watching
          ? mix(hit * 0.55, hit, Math.min(1, sub / meetAt))
          : f.bird
            ? hit
            : nominated;
  const returnT =
    beat <= 1
      ? 0
      : beat === 2
        ? watching
          ? 0.12 * g.clamp((sub - meetAt) / (1 - meetAt))
          : 0
        : beat === 3
          ? 0.12 + 0.46 * sub
          : watching
            ? 0.58 + 0.42 * Math.min(1, sub / 0.74)
            : 1;
  const retracing = beat >= 3 || (beat === 2 && watching && sub >= meetAt);
  const pose = retracing ? g.returnPose(cs, returnT) : g.sample(actual, flightT);
  const next = retracing
    ? g.returnPose(cs, Math.min(1, returnT + 0.035))
    : g.sample(actual, Math.min(1, flightT + 0.035));
  const wing = g.clamp((next.y - pose.y) * 22 + (next.x - pose.x) * 3, -1, 1);
  const ferryX = b.x(cs.dock.x + (beat >= 3 && f.ferry ? 0.1 * sub : 0)),
    ferryY = b.y(cs.dock.y);
  ferry(c, ferryX, ferryY, b.u, cs.mask !== 'sail' || (beat >= 3 && f.ferry));
  const jaws = b.u * (0.68 + z * 1.08),
    jawX = beat === 0 ? b.x(cs.nose.x) : b.x(m.p.x) - 2 * jaws,
    jawY = beat === 0 ? b.y(cs.nose.y) : b.y(m.p.y) + 4 * jaws;
  const rodX = b.x(rod.x),
    rodY = b.y(rod.y);
  if (beat === 1 && !f.rod) {
    line(c, jawX - 19 * jaws, jawY + 7 * jaws, rodX, rodY, ink, 2 * b.u);
    line(c, rodX, rodY, b.x(cs.foot.x), b.y(cs.foot.y), '#755639', 2 * b.u);
    bolt(c, rodX, rodY, 4.2 * b.u);
  }
  const carried = f.jaw && f.bird && (beat > 2 || (beat === 2 && (!watching || sub >= meetAt)));
  const bite = watching ? g.clamp(sub / 0.83) : f.jaw ? 1 : 0.48;
  if (beat === 0) {
    const mouthTravel = f.jaw ? 1 - bite : 1 - 0.42 * bite;
    const x = jawX + (6 + 27 * mouthTravel) * jaws,
      y = jawY - 4 * jaws - 8 * mouthTravel * jaws;
    const mark = g.biteMark(cs);
    if (!f.jaw || bite < 0.94)
      moon(c, f.jaw ? x : b.x(mark.x), f.jaw ? y : b.y(mark.y), b.u * (f.jaw ? 13 * (1 - 0.74 * bite) : 13));
  }
  fox(c, jawX, jawY, jaws, {
    jaw: beat === 0 ? 1.54 * (1 - bite) + 0.12 : beat === 2 ? 0.78 : 0.14,
    rod: false,
    depth: z
  });
  if (beat > 0 && !f.jaw) moon(c, b.x(m.p.x + 0.07), b.y(0.87), 11 * b.u);
  if (carried) {
    let held = pose;
    if (beat === 4 && (!watching || sub > 0.75))
      held =
        f.distance <= 0.13
          ? cs.hook
          : g.point(ret.x, ret.y + 0.21 * (watching ? g.clamp((sub - 0.75) * 4) : 1));
    moon(c, b.x(held.x), b.y(held.y) + 3 * b.u, 9 * b.u);
  } else if (f.jaw && beat >= 2) {
    if (beat === 2 && watching && sub < meetAt)
      moon(c, jawX + 3 * jaws, jawY, Math.max(1, (sub / meetAt) * 9 * b.u));
    else moon(c, b.x(m.p.x + 0.028), b.y(m.p.y + 0.15 + (watching ? 0.1 * sub : 0)), 9 * b.u);
  }
  bird(c, b.x(pose.x), b.y(pose.y), b.u * 0.78, wing);
  if (cs.mask && !(cs.mask === 'sail' && beat >= 3 && f.ferry)) maskProp(c, b, cs, cs.cover);

  if (beat === 4) {
    star(c, b.x(ret.x), b.y(ret.y), 8 * b.u, '#fff2c2');
    cloud(c, b, cs.cloud);
    const h = cs.hook;
    line(c, b.x(h.x), b.y(-0.07), b.x(h.x), b.y(h.y), '#786448', 1 * b.u);
    pathHook(c, b.x(h.x), b.y(h.y), b.u);
  }
}
function pathHook(c, x, y, u) {
  local(c, x, y, u, () => path(c, 'M-3 -7 L-3 1 Q-2 9 4 4 L6 0', null, '#624a31', 2.7));
}
let sceneryCache = null;
function paperScreen(c, w, h, ivory) {
  const ratio = c.getTransform().a || 1;
  const key = [w, h, ratio, ivory].join('/');
  if (sceneryCache?.key !== key) {
    const layer = document.createElement('canvas');
    layer.width = Math.ceil(w * ratio);
    layer.height = Math.ceil(h * ratio);
    const brush = layer.getContext('2d');
    brush.scale(ratio, ratio);
    backdrop(brush, w, h, ivory);
    sceneryCache = { key, layer };
  }
  c.drawImage(sceneryCache.layer, 0, 0, w, h);
}
function salBows(c, b, clock, reduced) {
  local(c, b.x(0.81), b.y(0.98), b.u * 1.15, () => {
    c.rotate(reduced ? -0.07 : -0.07 + 0.035 * Math.sin(clock * 1.7));
    path(
      c,
      'M-14 10 L-11 -17 Q-14 -25 -17 -32 L-24 -42 Q-28 -47 -24 -49 Q-21 -50 -16 -45 L-10 -40 L-16 -65 Q-18 -72 -14 -73 Q-11 -74 -9 -67 L-4 -49 L-7 -75 Q-7 -82 -3 -82 Q0 -82 0 -75 L3 -50 L5 -74 Q6 -80 9 -79 Q12 -79 11 -71 L10 -48 L15 -64 Q17 -70 20 -68 Q22 -66 20 -60 L17 -39 Q17 -26 10 -16 L13 10Z',
      soot
    );
    line(c, 3, -59, 10, -58, brass, 1.7);
  });
}
export function draw(c, w, h, s, ui) {
  const b = board(w, h),
    reduced = ui.reduced,
    t = ui.time;
  paperScreen(c, w, h, ui.ivory);
  if (s.phase === 'foyer') {
    moon(c, b.x(0.69), b.y(0.49), 29 * b.u);
    bird(c, b.x(0.21), b.y(0.57), 0.88 * b.u, -0.48);
    fox(c, b.x(0.57), b.y(0.74), 1.53 * b.u, { jaw: 0.87, rod: true });
    ferry(c, b.x(0.82), b.y(0.93), b.u * 0.8, true);
  } else if (['flight', 'pins', 'audition'].includes(s.phase)) entrance(c, b, s, ui, t);
  else if (s.film?.kind === 'promotion') promotion(c, b, s);
  else if (s.phase === 'duet') doubleAct(c, b, s, ui);
  else if (s.phase === 'finale') editScene(c, b, s, ui);
  else finale(c, b, s, ui, t);
  if (s.phase === 'end' || (s.phase === 'audience' && s.film.ms > g.SHOT * 0.84 && g.firstFault(s) < 0))
    salBows(c, b, t, reduced);
  theatreFloor(c, w, h);
  if (s.hired) strip(c, w, h, b, s, (reduced ? Math.floor(t * 3) / 3 : t) / 6.4, reduced);
  crowd(
    c,
    w,
    h,
    s.hired ? g.seats(s) : 4,
    reduced ? 0 : t,
    s.phase === 'end' || (s.phase === 'audience' && s.film.ms > g.SHOT * 0.82 && g.firstFault(s) < 0),
    ui.arrival && t - ui.arrival.at < 1.0
      ? { ...ui.arrival, remaining: reduced ? 0 : 1 - g.clamp(t - ui.arrival.at) }
      : null
  );
  curtains(c, w, h, b.u);
}

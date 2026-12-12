import * as cast from '../../cast/index.js';
import { surface } from '../../cast/light3d.js';
import { mulberry32 } from '../../../kit/seed.js';
import { backstage } from './c.js';
import { clamp, guide, half, seat } from './score.js';
import { captions } from './text.js';

export { captions };
const { line, oval, star } = cast;
const ink = '#140f22',
  plum = '#281933',
  gold = '#ffca6a',
  cream = '#fff3ce',
  mint = '#96ffe0',
  coral = '#ff9576';
const sections = Array.from({ length: 8 }, (_, i) => seat(i));
function box(c, x, y, w, h, color) {
  c.fillStyle = color;
  c.fillRect(x, y, w, h);
}
function path(c, points, color, width = 0) {
  c.beginPath();
  c.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  if (width) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  } else {
    c.fillStyle = color;
    c.fill();
  }
}
function glow(c, x, y, r, color) {
  const paint = c.createRadialGradient(x, y, 0, x, y, r);
  paint.addColorStop(0, color);
  paint.addColorStop(1, color.slice(0, 7) + '00');
  box(c, x - r, y - r, 2 * r, 2 * r, paint);
}
function ring(c, x, y, r, color, width) {
  c.beginPath();
  c.arc(x, y, r, 0, 2 * Math.PI);
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}
function lantern(c, x, y, r, lit) {
  if (lit) glow(c, x, y, 3.1 * r, '#ffb755a0');
  path(
    c,
    [
      x,
      y - r,
      x + r * 0.65,
      y - r * 0.57,
      x + r * 0.48,
      y + r * 0.68,
      x,
      y + r,
      x - r * 0.48,
      y + r * 0.68,
      x - r * 0.65,
      y - r * 0.57,
    ],
    '#e36636'
  );
  box(c, x - 0.34 * r, y - r * 0.61, 0.68 * r, r * 1.25, lit ? cream : gold);
  line(c, x, y + r, x, y + 1.47 * r, gold, 1);
}

// Cache the unlit audience and stamps for each row of answering hands.
function row(c, x, y, w, h, i, j, lit) {
  const n = Math.max(2, Math.ceil(w / (0.92 * h)));
  const r = w / (6.2 * n);
  for (let k = 0; k < n; k++) {
    const u = x + ((k + 0.78) * w) / (n + 0.14) - 3.8 * r;
    const dy = r * 0.25 * Math.sin(9 * k + i + j);
    const v = y + dy;
    if (lit) oval(c, u + 2 * r, v, r * 3.42, r * 1.55, '#e78749');
    cast.crowd(c, u, v, r, 4, i + j + k);
    for (let a = 0; a < 4; a++) {
      if (!lit && (a + 7 * k + i + 2 * j) % 5) continue;
      const ax = u + 1.48 * r * a;
      const ay = v - r * (lit ? 1.9 : 1.1);
      line(c, ax + 0.6 * r, v + 0.78 * r, ax + r, ay, '#c37842', 1);
      lantern(c, ax + r, ay, r * 0.5, lit);
    }
  }
}
function gallery(c, w, h, s) {
  const x = s.x * w,
    y = s.y * h;
  const dx = w * 0.115,
    dy = h * 0.193;
  path(
    c,
    [
      x - dx,
      y,
      x - dx,
      y - dy * 0.79,
      x - dx * 0.83,
      y - dy * 0.93,
      x,
      y - dy,
      x + dx * 0.83,
      y - dy * 0.93,
      x + dx,
      y - dy * 0.79,
      x + dx,
      y,
    ],
    '#753643'
  );
  c.save();
  c.beginPath();
  c.rect(x - dx + 2, y - dy + 3, dx * 2 - 4, dy);
  c.clip();
  for (let j = 0; j < 5; j++) {
    const base = y - h * (0.143 - 0.032 * j);
    row(c, x - dx + 1, base, 2 * dx - 2, h * (0.045 + j * 0.008), s.id, j, false);
  }
  c.restore();
  for (const sign of [-1, 1]) {
    const end = x + sign * dx;
    line(c, end, y, end, y - 0.79 * dy, '#914638', 3);
    lantern(c, end, y - 0.8 * dy, Math.min(w * 0.011, h * 0.013), false);
  }
  box(c, x - dx, y - 1, 2 * dx, h * 0.027, '#4d2739');
  line(c, x - dx, y, x + dx, y, '#c77545', 1.6);
  for (let j = 0; j < 5; j++) star(c, x + (j - 2) * dx * 0.38, y + 0.012 * h, 0.0055 * h, '#d98650');
}
function backdrop(c, w, h, lit) {
  const rand = mulberry32(772);
  const sky = c.createLinearGradient(0, 0, 0, h * 0.41);
  for (const [i, color] of ['#19152f', '#592d4c', '#d96146', '#ffb55a'].entries())
    sky.addColorStop(i / 3, color);
  box(c, 0, 0, w, h, sky);
  glow(c, 0.5 * w, h * 0.27, Math.min(0.6 * w, 0.5 * h), lit ? '#ffe8a3' : '#ffda82cd');
  for (let i = 0; i < 65; i++) star(c, rand() * w, rand() * h * 0.34, 0.6 + 2.8 * rand(), '#ffe6b2ac');
  for (let j = 0; j < 2; j++) {
    for (let x = 0; x < w;) {
      const a = (0.037 + rand() * 0.05) * w;
      const y = (0.35 - rand() * 0.056 + 0.04 * j) * h;
      const color = j ? '#331f36' : '#883c40';
      path(c, [x, 0.44 * h, x, y, x + a * 0.62, y - a * 0.41, x + a, y, x + a, 0.44 * h], color);
      for (let k = 0; k < 3; k++)
        box(
          c,
          x + a * (0.12 + 0.29 * k),
          y + 0.009 * h,
          a * 0.13,
          h * 0.014,
          rand() < 0.54 ? gold : '#d86746'
        );
      x += Math.max(1, a - 0.3);
    }
  }
  for (const dir of [-1, 1])
    for (let i = 0; i < 4; i++) {
      const x = (0.5 + dir * (0.458 - i * 0.067)) * w,
        y = (0.148 + 0.024 * i) * h;
      line(c, x, 0, x, y, plum, 1.4);
      lantern(c, x, y, Math.min(0.018 * h, 0.018 * w), lit);
    }
  box(c, 0, 0.389 * h, w, h * 0.62, ink);
  for (const s of sections) gallery(c, w, h, s);
  for (let i = 0; i < 30; i++) cast.crowd(c, (i * w) / 30, h * 0.876 + 3 * Math.sin(i * 8), w / 154, 4, i);
  for (let i = 0; i < w; i += 3) box(c, i, 0, 0.68, h, '#ffdfa90c');
  for (let i = 0; i < h; i += 4) box(c, 0, i, w, 0.8, '#38172d0c');
}

function pose(w, h, g, time) {
  const r = Math.min(0.081 * h, 0.082 * w);
  const pulse = g.waves.reduce(
    (v, wave) =>
      Math.max(
        v,
        ...g.echoes.map((k) =>
          clamp(1 - Math.abs((g.mode === 'learn' ? g.tickCount : g.t) - wave.at - k) / 11)
        )
      ),
    0
  );
  return {
    w,
    h,
    r,
    time,
    mx: w * 0.5,
    my: h * 0.211,
    fx: w * 0.5 + 0.74 * r,
    fy: h * 0.241,
    bx: w * 0.5 - 1.76 * r,
    by: h * 0.209,
    open: time ? 0.15 + pulse * 0.72 : 0.23,
    wing: Math.sin(time * 3.7) * 0.46,
    pulse,
  };
}
function puppets(c, p, lit) {
  const { w, h, mx, my, r, fx, fy, bx, by, open, wing } = p;
  c.save();
  c.beginPath();
  c.rect(0, 0, w, 0.384 * h);
  c.clip();
  cast.rod(c, mx, my, mx - 0.6 * r, h * 0.41, r * 0.53);
  cast.rod(c, fx + r, fy + 0.4 * r, fx + 1.2 * r, h * 0.41, r * 0.53);
  line(c, bx, by, bx + 0.4 * r, 0, ink, 1);
  if (lit) {
    glow(c, mx, my, r * 2.5, '#ffeaa9b8');
    c.save();
    c.translate(r * 0.14, -r * 0.08);
    c.globalAlpha = 0.36;
    cast.fox(c, fx, fy, 0.63 * r, open);
    cast.bird(c, bx, by, 0.44 * r, wing);
    c.restore();
  }
  cast.moon(c, mx, my, r, 0, lit);
  cast.bird(c, bx, by, 0.44 * r, wing, lit);
  cast.fox(c, fx, fy, 0.63 * r, open, lit);
  c.restore();
}

// Cache narrow strips of shared silhouettes. The light reaches the nearest
// row first. A mistimed stroke scatters the three replies across the rows.
function chorus() {
  const strips = new Map();
  return (c, g, p, reduced) => {
    const { w, h } = p;
    for (const wave of g.waves)
      for (const section of wave.sections) {
        const s = sections[section.id],
          x = s.x * w,
          y = s.y * h;
        const now = g.mode === 'learn' ? g.tickCount : g.t;
        const age = now - section.at;
        if (age < 0 || now > section.end) continue;
        const decay = clamp((section.end - now) / 14);
        box(c, x - w * 0.112, y - h * 0.17, w * 0.224, h * 0.17, '#ffbc5a22');
        for (let j = 0; j < 5; j++) {
          const scatter = (1 - wave.accuracy) * ((section.id * 13 + j * 7) % 19);
          const elapsed = age - scatter - (4 - j) * 2;
          const crest = Math.min(...g.echoes.map((k) => Math.abs(elapsed - k)));
          const lift = Math.max(0.16, 1 - crest / 11) * decay;
          const k = w + '-' + h + '-' + j;
          if (!strips.has(k) && strips.size >= 5) strips.clear();
          if (!strips.has(k)) {
            const width = w * 0.224;
            strips.set(
              k,
              surface(width * 1.6, 0.136 * h * 1.6, (b) => {
                b.scale(1.6, 1.6);
                row(b, 0, 0.077 * h, width, h * (0.045 + j * 0.008), 5, j, true);
              })
            );
          }
          c.globalAlpha = reduced ? 0.75 * decay : Math.sqrt(lift);
          const rise = reduced ? 0 : lift * 0.009;
          c.drawImage(strips.get(k), x - w * 0.112, y - h * (0.22 - 0.032 * j + rise), w * 0.224, h * 0.136);
        }
        c.globalAlpha = 1;
        line(c, x - w * 0.098, y, x + w * 0.098, y, gold, 3);
      }
  };
}

function label(c, text, x, y, size, color, width, align = 'center') {
  if (!text) return;
  c.font = '600 ' + Math.max(13, size) + 'px system-ui, sans-serif';
  c.textAlign = align;
  c.textBaseline = 'middle';
  c.fillStyle = color;
  c.fillText(text, x, y, width);
}
function tag(c, text, x, y, size, color, width) {
  box(c, x - width / 2, y - size, width, size * 2, '#100e20f5');
  label(c, text, x, y, size, color, width - 8);
}
function conduct(c, g, p, v, cap, reduced) {
  const { w, h } = p,
    x = v.x * w,
    y = v.y * h,
    end = v.end * h;
  const u = clamp(h / 550, 0.9, 1.35),
    radius = 11 * u;
  const size = w < 600 ? 13 : 16;
  const hue = v.sweep ? mint : gold,
    side = x > w / 2 ? -1 : 1;
  const dx = half * w,
    diamond = v.diamond * h,
    tx = v.lightX * w,
    ty = v.light * h;
  c.lineCap = c.lineJoin = 'round';
  if (v.next) {
    const xx = v.next.x * w,
      yy = v.next.y * h;
    const shift = Math.abs(x - xx) < 1 ? (xx > w / 2 ? -1 : 1) * 52 : 0;
    line(c, xx - dx, yy, xx + dx, yy, ink, 9);
    line(c, xx - dx, yy, xx + dx, yy, '#f6dfc4cb', 2.2);
    tag(c, cap.next, xx + shift, yy + (v.next.id > 3 ? 1 : -1) * (size + 4), size, cream, size * 3.7);
  }
  const route = [];
  for (let i = 0; i <= 30; i++) {
    const a = i / 30;
    route.push(x + side * 0.087 * w * Math.sin(Math.PI * v.bend * a), h * (v.top + a * (v.diamond - v.top)));
  }
  route.push(x, end);
  path(c, route, '#140e21b8', 8 * u);
  path(c, route, '#ffc262a8', 2 * u);
  line(c, x, y, x, end, '#100e20eb', 34 * u);
  for (let i = 0; i < 3; i++) {
    const yy = y + ((end - y) * (i + 0.6)) / 3.8;
    path(c, [x - 8 * u, yy - 4, x, yy + 3, x + 8 * u, yy - 4], hue, 3);
  }
  line(c, x - dx, end, x + dx, end, ink, 16);
  line(c, x - dx, end, x + dx, end, hue, 6);
  for (const dir of [-1, 1]) oval(c, x + dir * dx, end, 5, 5, cream);
  const d = [
    x,
    diamond - radius,
    x + radius,
    diamond,
    x,
    diamond + radius,
    x - radius,
    diamond,
    x,
    diamond - radius,
  ];
  path(c, d, ink, 7);
  path(c, d, gold, 3);
  glow(c, tx, ty, radius * 4, v.sweep ? '#6fffd9ac' : '#ffb14aaa');
  oval(c, tx, ty, radius, radius, ink);
  oval(c, tx, ty, radius * 0.8, radius * 0.8, hue);
  star(c, tx, ty, radius * 1.4, cream);
  const labelX = x + side * (size * 2.5 + 22);
  tag(c, cap.hand, labelX, y + size, size, hue, size * 4.6);
  const grip = g.hand;
  if (grip) {
    const ax = grip.x * w,
      ay = grip.y * h;
    line(c, grip.x0 * w, grip.y0 * h, ax, ay, '#fff6d6b0', 4);
    ring(c, ax, ay, radius * 1.32, ink, 5);
    ring(c, ax, ay, radius * 1.32, cream, 2);
  } else if (g.phase === 'learn' || g.phase === 'reminder') {
    const cy = reduced ? y : y + clamp((ty - y) / (end - y)) * (end - y + 14);
    ring(c, x, cy, 15, ink, 6);
    ring(c, x, cy, 15, cream, 2.5);
  }
}

// Keep the timing strip clear of the fingertip and of the next active
// stripe. A silent miss has no invented time or hand marker.
export function placement(g, w, h) {
  const a = g.feedback,
    v = guide(g);
  const px = w * a.x,
    py = h * a.y;
  const span = w < 620 ? 96 : 130,
    edge = span / 2 + 14;
  const reach = edge + 28;
  const spots = [
    [0, -71],
    [0, 71],
    [reach, 0],
    [-reach, 0],
    [reach, -71],
    [-reach, -71],
    [0, -141],
  ];
  const choices = spots.map(([dx, dy]) => ({
    x: clamp(px + dx, edge + 3, w - edge - 3),
    y: clamp(py + dy, h * 0.09 + 32, h * 0.89 - 32),
    span,
  }));
  const clear = (x, y, sx, sy, width, height) =>
    Math.abs(x - sx) > edge + width || Math.abs(y - sy) > 30 + height;
  return (
    choices.find(({ x, y }) => {
      if (!clear(x, y, px, py, 18, 25)) return false;
      if (!v) return true;
      const lx = v.x * w + (v.x > 0.5 ? -1 : 1) * (w < 600 ? 54.5 : 62);
      return (
        clear(x, y, v.x * w, v.end * h, half * w, 12) &&
        clear(x, y, v.lightX * w, v.light * h, 18, 18) &&
        clear(x, y, lx, v.y * h + 14, 38, 18)
      );
    }) ?? choices[0]
  );
}
function feedback(c, g, p, cap) {
  if (!cap.feedback) return;
  const f = g.feedback,
    { x, y, span } = placement(g, p.w, p.h);
  const size = p.w < 620 ? 12 : 14;
  const hue = f.hit ? mint : coral;
  box(c, x - span / 2 - 14, y - 29, span + 28, 58, '#100e20f5');
  label(c, cap.feedback, x, y - 17, size, hue, span + 18);
  line(c, x - span / 2, y, x + span / 2, y, '#a97869', 2);
  line(c, x, y - 6, x, y + 6, gold, 2);
  if (f.error !== null) oval(c, x + span * clamp(f.error / 60, -0.5, 0.5), y, 4.7, 4.7, hue);
  label(c, cap.timing, x, y + 17, size, cream, span + 18);
}

function marks(c, g, p, reduced) {
  const cap = captions(g),
    { w, h, mx, my, r } = p;
  const size = clamp(w / 30, 13, 18),
    big = clamp(w / 27, 14, 21);
  c.save();
  if (g.crack) {
    path(
      c,
      [
        mx + r * 0.22,
        my - 0.92 * r,
        mx + r * 0.09,
        my - r * 0.48,
        mx + r * 0.28,
        my - r * 0.36,
        mx + r * 0.09,
        my + r * 0.1,
        mx + r * 0.34,
        my + r * 0.25,
        mx + r * 0.16,
        my + r * 0.78,
      ],
      ink,
      Math.max(1.5, 0.045 * r)
    );
    star(c, mx + r * 0.15, my - 0.48 * r, r * 0.25, cream);
  }
  if (g.clash !== undefined) {
    const s = sections[g.clash];
    ring(c, s.x * w, (s.y - 0.09) * h, Math.min(w * 0.093, h * 0.082), coral, 4);
  }
  if (!g.focus) {
  box(c, 0, 0, w, 0.078 * h, '#130f23f5');
  label(c, cap.left, 0.035 * w, h * 0.038, size, cream, w * 0.435, 'left');
  label(c, cap.right, w * 0.965, h * 0.038, size, gold, w * 0.46, 'right');
  line(c, 0, h * 0.078, w, h * 0.078, '#934634', 2);
  line(c, 0, h * 0.078, (w * g.i) / g.count, h * 0.078, gold, 3);
  }
  const v = guide(g);
  if (v) conduct(c, g, p, v, cap, reduced);
  feedback(c, g, p, cap);
  const end = g.phase === 'end';
  const base = end ? 0.41 : 0.891;
  const hue = g.warning || g.lost ? coral : gold;
  box(c, 0, h * base, w, h * 0.112, '#120e21f7');
  line(c, 0, h * base, w, h * base, '#bd7347', 1.5);
  label(c, cap.line, w / 2, h * (base + (cap.sub ? 0.035 : 0.052)), big, cream, w * 0.951);
  if (!g.focus) label(c, cap.sub, w / 2, h * (base + 0.078), size, hue, w * 0.95);
  c.restore();
}
function art(sound, reduced) {
  const sing = chorus(),
    heard = new WeakSet();
  function overlay(c, g, p) {
    sing(c, g, p, reduced);
    marks(c, g, p, reduced);
    for (const e of g.signals) {
      if (heard.has(e) || g.tickCount - e.tick > 8) continue;
      heard.add(e);
      if (e.kind === 'fall') sound.note?.(3);
      if (e.kind === 'ready') sound.note?.(1);
      if (e.kind === 'sweep') sound.knock?.(false);
      if (e.kind === 'answer') sound.echo?.();
      if (e.kind === 'miss') sound.paper?.();
      if (e.kind === 'reply' || e.kind === 'scatter') {
        sound.knock?.(true);
        if (e.kind === 'reply') sound.note?.(e.note % 4);
        else sound.paper?.();
      }
    }
  }
  return { backdrop, pose, overlay };
}

export function mountC(canvas, { sound = {}, motion } = {}, renderer) {
  const reduced = motion === 'reduced';
  return backstage(canvas, reduced, art(sound, reduced), renderer);
}
export function mount(canvas, { look = 'a', sound = {}, motion = 'full' } = {}) {
  if (look === 'c') return mountC(canvas, { motion, sound });
  const c = canvas.getContext('2d', { alpha: false });
  if (!c) throw Error('Canvas unavailable');
  const reduced = motion === 'reduced',
    lit = look === 'b';
  const { overlay } = art(sound, reduced);
  let w, h, sky;
  function resize() {
    w = Math.max(1, canvas.clientWidth);
    h = Math.max(1, canvas.clientHeight);
    const d = Math.min(2, window.devicePixelRatio || 1, Math.sqrt(1650000 / (w * h)));
    canvas.width = Math.round(w * d);
    canvas.height = Math.round(h * d);
    sky = surface(canvas.width, canvas.height, (b) => {
      b.scale(canvas.width / w, canvas.height / h);
      backdrop(b, w, h, lit);
    });
  }
  resize();
  return {
    resize,
    dispose() {
      sky = null;
    },
    draw(g, t = 0) {
      if (!sky || c.isContextLost?.()) return false;
      c.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
      c.drawImage(sky, 0, 0, w, h);
      const p = pose(w, h, g, reduced ? 0 : t);
      puppets(c, p, lit);
      overlay(c, g, p);
      return true;
    },
  };
}

export function thumb(c, { x, y, w, h, lit = false }, g, puppets = cast) {
  c.save();
  c.translate(x, y);
  c.beginPath();
  c.rect(0, 0, w, h);
  c.clip();
  box(c, 0, 0, w, h, plum);
  box(c, 0, 0, w, h * 0.52, '#db7748');
  const r = Math.min(w * 0.088, h * 0.1);
  puppets.moon(c, w * 0.448, h * 0.221, r * 1.55, 0, lit);
  puppets.fox(c, w * 0.544, h * 0.211, r, 0.17, lit);
  for (const s of sections) {
    const active = g.waves.some((a) => a.sections.some((v) => v.id === s.id && v.at <= g.t && g.t < v.end));
    const u = w * s.x,
      v = h * (s.y + 0.07);
    if (active) oval(c, u, v, w * 0.107, h * 0.11, gold);
    puppets.crowd(c, u - w * 0.071, v - 0.036 * h, 0.032 * w, 4);
  }
  const v = guide(g);
  if (v) {
    line(c, (v.x - half) * w, v.end * h, (v.x + half) * w, v.end * h, gold, 2);
    star(c, v.lightX * w, v.light * h, r * 0.67, cream);
  }
  if (g.hand) puppets.hand(c, g.hand.x * w, g.hand.y * h, r * 0.87, 1.17, lit);
  c.restore();
}

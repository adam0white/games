import * as cast from '../../cast/index.js';
import { clamp, ease, mix, drift, flight, catchPose } from './helpers.js';
import { distance, near, range } from './optics.js';
import { thumb as moonThumb } from '../moon/view.js';
import { thumb as birdThumb } from '../bird/view.js';
import { thumb as biteThumb } from '../bite/view.js';
import { words as W } from './text.js';

const { star, line, oval } = cast;
export const ink = '#24111f',
  cream = '#fff2be',
  gold = '#ffcb74',
  mint = '#80f4d3';
export const tau = Math.PI * 2;

export function label(c, message, x, y, size, color, limit, align = 'center') {
  if (!message) return;
  c.textAlign = align;
  c.textBaseline = 'middle';
  c.font = 'bold ' + cast.typeSize(size) + 'px Georgia, serif';
  c.fillStyle = color;
  c.fillText(message, x, y, limit);
}

export function glow(c, x, y, radius, color) {
  const light = c.createRadialGradient(x, y, 0, x, y, radius);
  light.addColorStop(0, color);
  light.addColorStop(1, '#ffae3e00');
  oval(c, x, y, radius, radius, light);
}

export function ring(c, x, y, r, color, width, part = 1) {
  c.beginPath();
  c.arc(x, y, r, -tau * 0.25, tau * (clamp(part) - 0.25));
  c.lineWidth = width;
  c.strokeStyle = color;
  c.stroke();
}

function curtain(c, w, h, side, lit) {
  c.save();
  c.translate(side ? w : 0, 0);
  c.scale(side ? -1 : 1, 1);
  const mid = 0.34 * h;
  const fold = c.createLinearGradient(0, 0, 0.127 * w, 0);
  const colors = lit
    ? ['#10162d', '#254050', '#0c1932', '#406975']
    : ['#2e1020', '#913139', '#431329', '#b0443c'];
  for (let i = 0; i <= 11; i++) fold.addColorStop(i / 11, colors[i % 4]);
  c.fillStyle = fold;
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(0.152 * w, 0);
  c.quadraticCurveTo(0.129 * w, 0.24 * h, 0.055 * w, mid);
  c.quadraticCurveTo(0.104 * w, 0.42 * h, 0.111 * w, 0.54 * h);
  c.lineTo(0, 0.54 * h);
  c.fill();
  c.strokeStyle = '#e39852';
  c.lineWidth = 1.8;
  c.stroke();
  for (let i = 0; i < 3; i++) line(c, 0, mid - 6 + i * 3, w * 0.059, mid + i * 2, gold, 1.8);
  line(c, 0.054 * w, mid, 0.069 * w, mid + 19, gold, 2);
  star(c, 0.069 * w, mid + 23, 6, cream);
  c.restore();
}

export function backdrop(c, w, h, lit) {
  const unit = Math.min(w, h);
  c.save();
  c.scale(1, 0.6);
  cast.cloth(c, w, h, unit * 0.05, -w, h, lit);
  c.restore();
  const shade = c.createLinearGradient(0, h * 0.04, 0, h * 0.52);
  for (const [t, color] of [
    [0, '#37112b9c'],
    [0.26, '#56162312'],
    [0.67, '#41143311'],
    [1, '#270b22bb'],
  ])
    shade.addColorStop(t, color);
  c.fillStyle = shade;
  c.fillRect(0, 0.04 * h, w, 0.5 * h);
  for (let i = 0; i < 23; i++) {
    const x = (w * (i + 0.5)) / 23;
    const y = h * (0.472 + Math.cos(i * 0.93) * 0.018);
    c.fillStyle = lit ? '#25365047' : '#72323255';
    c.fillRect(x - w * 0.026, y, w * 0.052, h * 0.53 - y);
    c.beginPath();
    c.moveTo(x - w * 0.027, y);
    c.lineTo(x, y - 0.024 * h);
    c.lineTo(x + w * 0.027, y);
    c.fill();
    c.fillStyle = '#ffe595ba';
    c.fillRect(x - 0.004 * w, y + 4, 0.008 * w, 0.012 * h);
  }
  for (const side of [0, 1]) curtain(c, w, h, side, lit);
  const floor = c.createLinearGradient(0, h * 0.51, 0, h);
  floor.addColorStop(0, lit ? '#0e182b' : '#25111d');
  floor.addColorStop(0.45, lit ? '#263447' : '#522331');
  floor.addColorStop(1, ink);
  c.fillStyle = floor;
  c.fillRect(0, 0.505 * h, w, h * 0.495);
  for (let i = -8; i <= 8; i++) {
    line(c, (0.5 + i * 0.069) * w, 0.513 * h, (0.5 + i * 0.157) * w, 0.94 * h, '#0e0a1c5c', 2);
  }
  for (let i = 0; i < 6; i++) {
    const y = (near + (i / 5) * range) * h;
    const pad = w * (0.08 - i * 0.01);
    line(c, pad, y, w - pad, y, '#ffce7e30', 1);
    for (const x of [pad, w - pad]) oval(c, x, y, 2, 2, '#ffe0a589');
  }
  for (const y of [0.505, 0.518, 0.93]) line(c, 0, h * y, w, h * y, '#ce8055', 1.5);
  c.fillStyle = ink;
  c.fillRect(0, 0, w, 0.067 * h);
  c.fillRect(0, 0.932 * h, w, 0.068 * h);
  line(c, 0, h * 0.067, w, h * 0.067, gold, 1.6);
  for (let i = 0; i < 18; i++) {
    const x = ((i + 0.5) * w) / 18;
    oval(c, x, 0.067 * h, w / 35, h * 0.014, ink);
    star(c, x, 0.069 * h, unit * 0.008, gold);
  }
}

export function geometry(w, h, g, reduced) {
  const unit = Math.min(0.88 * w, 0.96 * h);
  const radius = clamp(unit * 0.037, 11, 23);
  return {
    unit,
    radius,
    px: (x) => 0.5 * w + unit * x,
    py: (y) => h * 0.292 + unit * y,
    wing: (a) => 0.22 + 0.51 * a.peck + (reduced ? 0 : 0.45 * Math.sin(g.t * 0.19)),
  };
}

function figure(c, a, geom, actors, lit, x, y) {
  const r = a.r * geom.unit;
  c.save();
  c.translate(x, y);
  if (a.id === 'moon') actors.moon(c, 0, 0, r, a.angle, lit);
  if (a.id === 'bird') {
    c.rotate(a.angle);
    c.scale(-a.dir, 1);
    actors.bird(c, 0, 0, r, geom.wing(a), lit);
  }
  if (a.id === 'bite') {
    c.scale(a.dir, 1);
    actors.fox(c, 0.11 * r, 0.28 * r, r, a.open, lit);
  }
  c.restore();
}

export function paper(c, w, h, g, geom, actors, lit, small = false) {
  const { unit, px, py } = geom;
  const solo = g.light.solo;
  c.save();
  c.beginPath();
  c.rect(0, h * 0.081, w, h * 0.425);
  c.clip();
  const first = g.light.shadows[0];
  glow(c, px(first.x), py(first.y), (solo ? 0.17 : 0.4) * unit, '#fffeb9df');
  for (const a of g.light.shadows) {
    const x = px(a.x),
      y = py(a.y),
      size = a.r * unit;
    c.save();
    if (solo && a.id === 'bird') c.globalAlpha = 0.13;
    if (a.id === 'bird') line(c, x, y, x + a.thread * unit, 0, ink, 1.3);
    else if (g.p.kind !== 'bite' || a.id === 'bite') {
      const dx = a.id === 'bite' ? a.dir * size * 0.96 : 0;
      actors.rod(c, x + dx, y + 0.6 * size, x + size * 0.35, h * 0.51, size * 0.52);
    }
    if (!small && !(solo && a.id === 'bird')) {
      // Multiple displaced silhouettes give the same penumbra in Safari
      // and in systems without canvas filter support.
      const blur = a.spread * unit;
      const count = lit ? 8 : 4;
      for (let j = 0; j < count; j++) {
        const ang = (tau * j) / count;
        c.globalAlpha = 0.84 / count;
        figure(c, a, geom, actors, lit, x + Math.cos(ang) * blur, y + Math.sin(ang) * blur);
      }
      c.globalAlpha = clamp(1 - 36 * a.spread, 0.48, 0.96);
    }
    figure(c, a, geom, actors, lit, x, y);
    c.restore();
  }
  c.restore();
}

export function beam(c, w, h, g, time, reduced, geom, actors, small = false) {
  const x = g.hand.x * w,
    y = g.hand.y * h,
    r = geom.radius;
  const light = c.createLinearGradient(x, y, x, 0.49 * h);
  light.addColorStop(0, '#ffea95a1');
  light.addColorStop(1, '#ffeaa410');
  c.fillStyle = light;
  c.beginPath();
  const target = geom.px(g.light.shadows[0].x);
  const spread = geom.unit * (g.light.solo ? 0.085 : 0.22 - distance(g.hand.y) * 0.046);
  c.moveTo(x, y - r);
  c.lineTo(target - spread, 0.492 * h);
  c.lineTo(target + spread, 0.492 * h);
  c.fill();
  if (!reduced && !small) {
    for (let i = 0; i < 21; i++) {
      const u = (i * 0.329 + time * (0.077 + i * 0.003)) % 1;
      const v = Math.sin(8.1 * i + time * 0.54);
      oval(c, mix(x, target + v * spread, u), mix(y - r, 0.492 * h, u), 1, 1.2, '#fffac894');
    }
  }
  actors.hand(c, x, y + r, (g.copy ? 1.24 : 1.65) * r, 1.25, false);
  actors.lamp(c, x, y - 0.48 * r, r, 0, time, reduced);
}

// Condense a real moment from each helper onto its original little
// stage. Feed the previous jobs' thumb renderers their pose channels.
export function origins(c, w, h, g, reduced, age, labels) {
  if (age >= 180 || g.copy || g.phase === 'end') return;
  const crew = g.crew;
  const r = Math.min(w / 3.53, h * 0.213);
  const centre = 0.443 * h;
  const tick = reduced ? 0 : age - 90;
  const flightPose = flight(crew, 1, tick);
  const jaw = catchPose(crew, 2, tick);
  const sway = drift(crew, (crew.moon?.drift ?? 90) + tick);
  const views = [
    { set: {}, t: 0, phase: 'copy', path: [[0, 0, sway, sway]] },
    {
      f: { to: 0.5 + 0.23 * flightPose.dir, endY: 0.59, sign: flightPose.dir, land: 180 },
      t: tick + 90,
      tickCount: tick + 90,
      peckAt: 90,
      speed: 0.003,
      rod: 0.5 + flightPose.x + flightPose.thread,
      bird: 0.5 + flightPose.x,
      height: flightPose.y,
      rise: 0,
      moon: 0.5,
    },
    {
      d: { x: jaw.dir === 1 ? 0.45 : 0.55, hit: 140, release: 0 },
      t: 140 + tick,
      lift: jaw.shut ? 140 + tick - 15 : null,
      hit: tick >= 0 ? {} : null,
      head: { x: 0.5 + jaw.x, y: jaw.y },
      moon: { x: 0.5 + jaw.mx, y: jaw.my },
      copy: true,
    },
  ];
  for (const [i, draw] of [moonThumb, birdThumb, biteThumb].entries()) {
    const x = 0.5 * w + (i - 1) * (r + 5);
    const y = centre - r * 0.27;
    const t = reduced ? 1 : ease((age - i * 22 - 22) / 80);
    c.save();
    c.globalAlpha = reduced ? 1 : 1 - ease((age - 147) / 33);
    c.fillStyle = ink;
    c.fillRect(x - r / 2, y - 2, r, r * 0.42 + 21);
    c.fillStyle = '#ffdb8e';
    c.fillRect(x - r / 2 + 2, y, r - 4, r * 0.42);
    draw(c, { x: x - r / 2 + 2, y, w: r - 4, h: r * 0.42 }, views[i], cast);
    label(c, labels[i], x, y + r * 0.42 + 9, 13, cream, r - 5);
    const toX = w * g.lead.x,
      toY = h * g.lead.y;
    const offset = [sway, flightPose.x * 3, jaw.x + crew.side][i] * r * 0.27;
    const lower = y + r * 0.42 + 20;
    for (let j = 0; j <= 10; j++) {
      const u = j * 0.1 * t;
      const dx = Math.sin(Math.PI * u) * offset;
      const dy = i === 2 ? Math.sin(Math.PI * u) * crew.give * r : 0;
      oval(c, mix(x, toX, u) + dx, mix(lower, toY, u) + dy, 1.4, 1.4, gold);
    }
    c.restore();
  }
}

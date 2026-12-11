import {
  hands,
  bank,
  echoes,
  time,
  now,
  Hz,
  clamp,
  frame,
  match,
  clues,
  position,
  choices,
  filmHeight,
  moon,
  beats,
  wobble,
  sweepLength,
  promotion,
  reach
} from './sim.js';
import { T } from './text.js';

const ink = '#10172b',
  black = '#090f23',
  wine = '#602737',
  ember = '#da5b35',
  gold = '#ffc469',
  mint = '#80f4d1',
  ivory = '#fff2bc',
  teal = '#295571',
  tau = 2 * Math.PI;
const mix = (a, b, f) => a + (b - a) * f;
const ease = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));
const hash = (i) => {
  const n = Math.sin(i * 35.47 + 1.63) * 43216.28;
  return n - Math.floor(n);
};
let c, W, H, small, reduced, clock, count, grain;
function at(x, y, scale = 1, angle = 0) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(scale, scale);
}
function pop() {
  c.restore();
}
function box(x, y, w, h, color) {
  c.fillStyle = color;
  c.fillRect(x, y, w, h);
}
function disk(x, y, r, color) {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  c.fill();
}
function ring(x, y, r, color, width = 1, end = tau) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  c.arc(x, y, r, -tau / 4, -tau / 4 + end);
  c.stroke();
}
function path(pts, color, weight = 0) {
  c.beginPath();
  c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  if (weight) {
    c.strokeStyle = color;
    c.lineWidth = weight;
    c.stroke();
  } else {
    c.closePath();
    c.fillStyle = color;
    c.fill();
  }
}
function wash(x, y, r, color, edge) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, edge);
  disk(x, y, r, g);
}
function sky(w, h, ...colors) {
  const g = c.createLinearGradient(0, 0, 0, h);
  colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v));
  box(0, 0, w, h, g);
}
function clip(x, y, w, h) {
  c.save();
  c.beginPath();
  c.rect(x, y, w, h);
  c.clip();
}
function glint(x, y, r, color = ivory) {
  path(
    [
      x,
      y - r * 1.5,
      x + r * 0.22,
      y - r * 0.2,
      x + r,
      y,
      x + r * 0.22,
      y + r * 0.2,
      x,
      y + r * 1.5,
      x - r * 0.22,
      y + r * 0.2,
      x - r,
      y,
      x - r * 0.22,
      y - r * 0.2
    ],
    color
  );
}
function label(text, x, y, color = ivory, size = 14, align = 'center') {
  c.font = '600 ' + size + 'px system-ui';
  c.textAlign = align;
  c.textBaseline = 'middle';
  c.fillStyle = color;
  c.fillText(text, x, y);
}
function tag(text, x, y, color = ivory, size = 14) {
  c.font = '600 ' + size + 'px system-ui';
  const w = c.measureText(text).width + 22;
  x = clamp(x, w / 2 + 4, W - w / 2 - 4);
  path(
    [
      x - w / 2,
      y,
      x - w / 2 + 6,
      y - 14,
      x + w / 2 - 6,
      y - 14,
      x + w / 2,
      y,
      x + w / 2 - 6,
      y + 14,
      x - w / 2 + 6,
      y + 14
    ],
    black
  );
  label(text, x, y, color, size);
}

// A repeating linen tile, generated once. The flecks sit above every cut edge.
function cloth() {
  if (!grain) {
    const a = document.createElement('canvas');
    a.width = a.height = 192;
    const ctx = a.getContext('2d'),
      d = ctx.createImageData(192, 192);
    let seed = 912;
    for (let i = 0; i < 192 * 192; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const f = seed / 4294967296 - 0.5;
      d.data.fill(f > 0 ? 255 : 2, i * 4, i * 4 + 3);
      d.data[i * 4 + 3] = Math.abs(f) * 32 + (i % 3 === 1 ? 5 : 0) + (Math.floor(i / 192) % 4 === 1 ? 5 : 0);
    }
    ctx.putImageData(d, 0, 0);
    grain = c.createPattern(a, 'repeat');
  }
  box(0, 0, W, H, grain);
}
function stars(w, h, n, light = gold) {
  for (let i = 0; i < n; i++) {
    const x = hash(i) * w,
      y = hash(i + 12) * h;
    const r = 0.5 + hash(i + 19) * 1.2;
    c.globalAlpha = 0.52 + 0.31 * Math.cos(i * 76 + clock * 0.8);
    if (i % 9 === 0) glint(x, y, r * 2, light);
    else disk(x, y, r, light);
  }
  c.globalAlpha = 1;
}
function roofs(w, base, height, color, seed, windows = true, offset = 0) {
  const unit = Math.max(12, height * 0.31);
  for (let i = -2; i * unit < w + unit; i++) {
    const k = i + seed,
      x = i * unit + offset;
    const y = base - height * (0.26 + 0.61 * hash(k) + 0.12 * Math.sin(k));
    const r = unit * (0.17 + hash(k + 3) * 0.5);
    box(x, y, unit + 1, base - y + 2, color);
    path([x - 2, y + 1, x + unit * 0.49, y - r, x + unit + 2, y + 1], color);
    if (i % 3 === 0) box(x + unit * 0.63, y - r, unit * 0.12, r * 1.2, color);
    if (windows)
      for (let j = 0; j < 3; j++) {
        for (let l = 0; l < 3 && y + (l + 1) * unit * 0.36 < base; l++) {
          if (hash(k * 37 + j + 12 * l) > 0.47)
            box(
              x + unit * (0.14 + j * 0.27),
              y + unit * (0.13 + 0.36 * l),
              unit * 0.115,
              unit * 0.19,
              hash(k + j * 5) > 0.6 ? '#e9a859' : '#af5a36'
            );
        }
      }
  }
}
function lamp(x, y, r) {
  path([x, 0, x, y], ink, 1.5);
  wash(x, y, r * 4, '#ffbf56ab', '#ed7d2400');
  path(
    [
      x - r,
      y - r * 0.7,
      x - r * 0.55,
      y - r,
      x + r * 0.64,
      y - r,
      x + r,
      y - r * 0.7,
      x + r * 0.8,
      y + r * 0.69,
      x,
      y + r,
      x - r * 0.78,
      y + r * 0.68
    ],
    ember
  );
  box(x - r * 0.47, y - r * 0.84, r * 0.95, r * 1.64, gold);
  box(x - r * 0.66, y - r, r * 1.32, r * 0.17, ink);
  box(x - r * 0.6, y + r * 0.78, r * 1.2, r * 0.2, ink);
  path([x, y + r, x - r * 0.15, y + r * 1.73, x + r * 0.15, y + r * 1.7], wine);
}
function orb(x, y, r, crack = 0, rod = false) {
  at(x, y, r);
  if (rod) path([-0.02, 0.72, -0.18, 5, 0.03, 5, 0.03, 0.75], ink);
  wash(0, 0, 2.2, '#ffe097bb', '#ffc04500');
  ring(0, 0, 1.13, '#ffe79988', 0.009);
  disk(0, 0.045, 1.01, '#d78842');
  disk(0, 0, 1, ivory);
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4,
      rad = 0.2 + hash(i) * 0.68;
    disk(rad * Math.cos(a), rad * Math.sin(a), 0.022 + 0.09 * hash(i + 9), '#db95522a');
  }
  if (crack > 0) {
    const p = [
      -0.47, 0.884, -0.35, 0.65, -0.41, 0.53, -0.12, 0.31, -0.17, 0.09, 0.12, -0.12, 0.045, -0.34, 0.27, -0.51, 0.19,
      -0.76, 0.34, -0.94
    ];
    path(p.slice(0, 4 + 2 * Math.floor(8 * clamp(crack))), wine, 0.027);
    if (crack > 0.55) path([-0.12, 0.31, 0.22, 0.26, 0.35, 0.12], wine, 0.014);
  }
  pop();
}
function bird(x, y, r, flap = 0, rod = true) {
  at(x, y, r, -0.12);
  if (rod) path([0, -0.1, 0.12, -10], ink, 0.025);
  path(
    [
      -1, 0.18, -1.37, -0.51, -0.39, -0.19, 0.03, -0.22, 0.36, -0.6, 0.68, -0.45, 0.77, -0.25, 1.16, -0.15, 0.72, -0.04,
      0.39, 0.31, -0.26, 0.42
    ],
    ink
  );
  disk(0.54, -0.32, 0.065, gold);
  at(-0.12, 0, 1, flap);
  path(
    [
      -0.44, 0.04, -1.52, -0.66, -1.1, -0.57, -1.28, -0.92, -0.67, -0.66, -0.84, -1.09, -0.12, -0.76, 0.16, -0.29, 0.19,
      0.03
    ],
    black
  );
  pop();
  pop();
}

// Local coordinates pin the upper jaw at the incoming picture's moving mark.
// The same outline is the mask for the four hundred lanterns.
const silhouette = [
  0.04, -0.07, -0.03, 0.01, -0.29, 0.14, -0.09, 0.21, 0.01, 0.19, -0.12, 0.31, -0.53, 0.45, -0.71, 0.84, -0.6, 1.09,
  -0.87, 1.07, -1, 0.62, -1.41, 0.68, -1.78, 1.07, -2.04, 1.04, -1.86, 0.84, -1.76, 0.66, -2.18, 0.76, -2.54, 0.61,
  -2.86, 0.22, -2.98, -0.31, -2.75, -0.16, -2.66, -0.33, -2.43, -0.09, -2.04, 0.06, -1.76, 0.04, -1.51, -0.1, -1.09,
  -0.24, -1.2, -0.43, -0.99, -0.39, -1.15, -0.7, -0.94, -0.61, -1, -1.23, -0.64, -0.86, -0.49, -1.16, -0.38, -0.61,
  -0.26, -0.46
];
function fox(x, y, size, angle, fill = ink, accent = ember, rod = false) {
  at(x, y, size, angle);
  if (rod) {
    path([-0.74, -0.17, -0.69, 3.4], black, 0.028);
    path([-1.86, 0.22, -2.1, 3.7], black, 0.024);
  }
  path(silhouette, fill);
  path([-0.95, -1.1, -0.72, -0.8, -0.89, -0.69], accent);
  path([-0.43, -0.55, -0.84, -0.51, -0.43, -0.4, -0.13, -0.12], accent);
  path(
    [-0.76, -0.25, -0.45, -0.09, -0.22, 0.01, -0.51, 0.07, -0.37, 0.14, -0.65, 0.1, -0.58, 0.3, -0.87, 0.17],
    accent
  );
  path(
    [
      -2.94, -0.25, -2.74, -0.13, -2.66, -0.29, -2.43, -0.05, -2.52, 0.13, -2.31, 0.12, -2.58, 0.32, -2.66, 0.46, -2.82,
      0.25
    ],
    accent
  );
  path([-0.43, -0.35, -0.63, -0.44, -0.56, -0.29], ivory);
  disk(-0.529, -0.35, 0.032, black);
  disk(0.013, -0.046, 0.071, black);
  disk(-0.99, 0.32, 0.043, gold);
  ring(-0.99, 0.32, 0.081, accent, 0.013);
  pop();
}
function inside(x, y) {
  let yes = false;
  for (let i = 0, j = silhouette.length - 2; i < silhouette.length; j = i, i += 2) {
    const a = silhouette[i],
      b = silhouette[i + 1],
      d = silhouette[j],
      e = silhouette[j + 1];
    if (b > y !== e > y && x < ((d - a) * (y - b)) / (e - b) + a) yes = !yes;
  }
  return yes;
}
const sparks = [];
for (let i = 0; sparks.length < 400; i++) {
  const x = hash(3 * i) * 3 - 2.98,
    y = hash(3 * i + 1) * 2.33 - 1.23;
  if (inside(x, y)) sparks.push([x, y, Math.floor(19.99 * hash(3 * i + 2))]);
}

function poster() {
  const portrait = W < 720 || W / H < 1.12;
  const x = portrait ? W * 0.53 : W * 0.739,
    y = portrait ? H * 0.22 : H * 0.441;
  const radius = portrait ? Math.min(H * 0.097, W * 0.166) : Math.min(W * 0.097, H * 0.177);
  sky(W, H, '#132037', '#984037', '#ed8745', '#10172b');
  wash(x, y, radius * 3.85, '#ffd879', '#db653000');
  stars(W, H * 0.54, 115, ivory);
  const base = portrait ? H * 0.495 : H * 0.872;
  for (let i = 0; i < 52; i++) {
    const a = (i * tau) / 52,
      r = radius * (1.41 + hash(i) * 0.3);
    path(
      [x + radius * 1.23 * Math.cos(a), y + radius * 1.23 * Math.sin(a), x + r * Math.cos(a), y + r * Math.sin(a)],
      '#ffe49b88',
      i % 3 ? 1 : 2
    );
  }
  roofs(W, base, H * 0.23, '#803c37', 83, false, Math.sin(clock * 0.2) * 4);
  roofs(W, base, H * 0.18, '#3d2939', 12);
  orb(x, y + Math.sin(clock) * 2, radius);
  bird(x + radius * 1.25, y - radius * 0.73, radius * 0.22, Math.sin(clock * 2) * 0.6);
  const noseX = x + 0.08 * radius,
    noseY = y + radius * 0.92;
  fox(noseX, noseY, radius * 1.16, -0.62, black, '#b6482e', true);
  path(
    [0, base - 2, W * 0.26, base - 12, W * 0.54, base - 3, W * 0.74, base - radius * 0.25, W, base - 4, W, H, 0, H],
    black
  );
  for (const side of [0, 1]) {
    at(side * W, 0);
    c.scale(side ? -1 : 1, 1);
    path([0, 0, W * 0.21, 0, W * 0.129, H * 0.058, W * 0.06, H * 0.29, W * 0.036, base, 0, base], black);
    path([0, 0, W * 0.14, 0, W * 0.073, H * 0.081, 0, H * 0.29], '#2e1c30');
    lamp(W * 0.112, H * (portrait ? 0.16 : 0.26), radius * 0.119);
    pop();
  }
  if (!portrait) {
    const g = c.createLinearGradient(W * 0.23, 0, W * 0.632, 0);
    g.addColorStop(0, black);
    g.addColorStop(1, '#090f2300');
    box(0, 0, W, H, g);
  }
}
function streetBackdrop(w, h, hand, t, crack) {
  sky(w, h, '#151e3d', '#623449', '#f79750', '#18172d');
  const r = Math.min(w * 0.087, h * 0.125),
    x = w * 0.52,
    y = h * 0.2;
  wash(x, y, w * 0.5, '#ffe295', '#ff934000');
  stars(w, h * 0.4, 67);
  const dx = Math.sin(clock * 0.28) * 3;
  roofs(w, h * 0.55, h * 0.32, '#803f40', 18, false, dx);
  roofs(w, h * 0.576, h * 0.248, '#35233a', 5, true, -dx);
  const [a, b] = wobble(hand, t / 4);
  orb(x + r * a * 0.12, y + r * b * 0.09, r, crack);
  const size = Math.min(w * 0.087, h * 0.116);
  fox(x - r * 0.46, y + r * 0.92, size, -0.37, black, ember, true);
  bird(x + r * 1.6, y - r * 0.23, r * 0.25, Math.sin(clock * 3) * 0.5);
  for (let i = 0; i < 6; i++) {
    const left = i < 3;
    lamp(
      w * (left ? 0.046 + i * 0.097 : 0.954 - (i - 3) * 0.097),
      h * (0.09 + 0.032 * (i % 3)),
      Math.min(h * 0.021, w * 0.021)
    );
  }
  box(0, h * 0.54, w, h * 0.46, ink);
}
function street(s, w, h, mini = false) {
  const t = now(s),
    q = s.cue,
    hand = s.hand;
  const complete = s.scores[0]?.passed;
  streetBackdrop(w, h, hand, t, complete ? 0.49 : 0);
  const offsets = echoes(s);
  const ripples = [];
  for (const a of s.calls.slice(-3)) {
    const elapsed = t - a.reply;
    if (a.joined > 0 && elapsed < 2.6 && elapsed >= 0) ripples.push({ ...a, ...bank(a.id), elapsed });
  }
  if (mini && !ripples.length) {
    const a = s.calls[Math.floor(t) % s.calls.length];
    if (a) ripples.push({ ...a, ...bank(a.id), elapsed: t % 1 });
  }
  const cols = mini ? 45 : Math.min(108, Math.floor(w / 6.1));
  for (let row = 0; row < (mini ? 9 : 21); row++) {
    const f = row / (mini ? 9 : 21),
      y = h * (0.46 + 0.565 * f);
    const r = (w / cols) * (0.39 + 0.23 * f);
    const color = ['#202340', '#151a32', '#0d152c', '#090e21'][Math.floor(f * 4)];
    c.beginPath();
    const lit = [];
    for (let i = -1; i <= cols; i++) {
      const seed = i + row * 377;
      const x = (w * (i + 0.43 * (row % 2) + hash(seed) * 0.24)) / cols;
      let lift = 0,
        side = 0;
      for (const a of ripples) {
        const d = Math.hypot(x / w - a.x, y / h - a.y);
        const z = a.elapsed - d * 2.16;
        for (const off of offsets) lift = Math.max(lift, clamp(1 - Math.abs(z - off) * 8) * a.joined);
        side = Math.sign(a.x * w - x);
      }
      const top = y + hash(seed + 12) * r * 1.28 - lift * r * (reduced ? 0.55 : 2.55);
      const face = lift > 0.05 ? side : Math.sin(clock * 0.67 + i * 0.1 + row * 0.36) > 0.08 ? 1 : -1;
      c.moveTo(x - r * 1.4, top + r * 3.25);
      c.lineTo(x - r * 0.45, top + r * 0.36);
      c.arc(x, top, r, -Math.PI, Math.PI);
      c.lineTo(x + r * 0.6, top + r * 0.36);
      c.lineTo(x + 1.45 * r, top + r * 3.25);
      c.moveTo(x, top - r * 0.55);
      c.lineTo(x + face * r * 1.4, top + r * 0.08);
      c.lineTo(x, top + r * 0.5);
      if (lift > 0.12 || seed % 29 === 0) lit.push([x, top, lift, face]);
    }
    c.fillStyle = color;
    c.fill();
    for (const [x, y, l, facing] of lit) {
      disk(x + facing * r * 0.48, y - r * 0.31, Math.max(0.95, r * 0.26), l > 0.4 ? ivory : '#c47d53');
      if (l > 0.21) path([x - r, y + r, x - r * 1.42, y - r * 1.27], gold, Math.max(1, r * 0.3));
    }
  }
  // The stroke has left the hand but has yet to reach these heads.
  for (const a of s.calls.slice(-3)) {
    const wait = a.reply - t;
    if (wait <= 0 || a.joined <= 0) continue;
    const p = bank(a.id),
      x = p.x * w,
      y = p.y * h;
    const delay = 0.13 + hands[s.hand].street.fromHandoff[a.id];
    ring(x, y, 10 + wait * 16, '#ffd9828c', 2);
    ring(x, y, 10, gold, 3, tau * clamp(1 - wait / delay));
    disk(x, y, 5, ivory);
  }
  for (const a of ripples)
    for (const off of offsets) {
      const d = a.elapsed - off;
      if (d > 0 && d < 1) {
        c.globalAlpha = (1 - d) * a.joined;
        ring(a.x * w, a.y * h, 12 + d * Math.min(w, h) * 0.28, gold, 2);
        c.globalAlpha = 1;
      }
    }
  if (mini || s.mode !== 'play' || q.swept) return;
  const x = w * q.x,
    y = h * q.y,
    r = Math.min(w * 0.06, h * 0.058) + 5;
  const remaining = q.at - time(s);
  const travel = sweepLength / q.stroke;
  const waiting = !s.calls.length && !s.drag && remaining <= 1 / Hz;
  const progress = waiting && !reduced ? clamp(((clock % (travel + 1)) - 0.5) / travel) : clamp(1 - remaining / travel);
  const p = y - (1 - progress) * h * sweepLength;
  const inTime = Math.abs(remaining) < q.width * 0.53;
  const color = inTime ? mint : gold;
  for (let j = 0; j < 8; j++) {
    const pos = bank(j);
    if (j !== q.id) {
      ring(w * pos.x, h * pos.y, 6, '#ffc57277', 1.4);
      disk(w * pos.x, h * pos.y, 2, gold);
    }
  }
  wash(x, y, r * 2.7, '#febe5659', '#ffbc4500');
  disk(x, y, r, black);
  ring(x, y, r, color, 3);
  ring(x, y, r + 6, '#fae4b544', 2);
  ring(x, y, r + 6, color, 3, tau * clamp((time(s) - q.start) / (q.at - q.start)));
  for (let i = 0; i < 3; i++) {
    const dy = y - h * sweepLength * (0.93 - i * 0.19);
    path([x - 7, dy - 4, x, dy + 2, x + 7, dy - 4], black, 5);
    path([x - 7, dy - 4, x, dy + 2, x + 7, dy - 4], ivory, 2.4);
  }
  const arrow =
    !waiting && inTime && remaining <= travel ? T.down : q.stroke > 0.71 ? T.fast : q.stroke < 0.48 ? T.slow : T.sweep;
  label(arrow, x, y, color, Math.min(14, r * 0.55));
  if (remaining > 0 || (waiting && progress < 1)) {
    disk(x, p, 8, black);
    disk(x, p, 5.3, gold);
    if (remaining > travel) ring(x, p, 9 + clamp((remaining - travel) / 2) * 23, ivory, 1.7);
  }
  if (s.drag) {
    path([s.drag.x0 * w, s.drag.y0 * h, s.drag.x * w, s.drag.y * h], '#fff4cfc4', 3);
    ring(s.drag.x * w, s.drag.y * h, 13, ivory, 2);
  }
}

function clothStage(w, h, id, t, hand, mini) {
  const shift = Math.sin(t * 0.26) * 3;
  const back = ['#733035', '#774042', '#313356', '#4a3650'][id % 4];
  sky(w, h, back, '#e79055', '#d46537');
  const r = Math.max(w * 0.45, h * 0.8);
  const flicker = hands[hand].lamp.driftAtPass * Math.sin(t * 4 + id);
  wash(w * (0.48 + flicker * 0.3), h * 0.46, r, '#ffedab', '#ffbd5000');
  if (!mini) {
    for (let i = 1; i < 23; i++) {
      const x = (w * i) / 23;
      path([x, 0, x + 4 * hash(i), h], '#ffd89222', 1);
    }
    for (let j = 0; j < 2; j++) {
      at(j ? w : 0, 0);
      c.scale(j ? -1 : 1, 1);
      path([0, 0, w * 0.153, 0, w * 0.13, h * 0.033, w * 0.05, h * 0.34, w * 0.076, h, 0, h], wine);
      path([0, 0, w * 0.127, 0, w * 0.024, h * 0.31, w * 0.035, h, 0, h], ink);
      lamp(w * 0.086, h * (0.14 + 0.11 * j), Math.min(w * 0.027, h * 0.043));
      pop();
    }
  }
  roofs(w, h, h * 0.29, back, 40 + id, false, shift);
  roofs(w, h, h * 0.2, ink, id + 2, true, -shift);
}
// The nine story pictures appear in the same phase window as the scored cut.
// Let each town reach the picture independently, even while it is a ghost.
function cluePicture(index, x, y, r, beat, alpha) {
  at(x, y, r);
  c.globalAlpha *= alpha;
  const pulse = 0.51 + 0.49 * Math.cos(beat * 54);
  if (index === 0) {
    at(-0.94, -0.02, 0.9, 0.52);
    path(
      [0, 0.6, -0.21, 0.25, -0.14, 0.23, -0.34, 0.01, -0.24, -0.41, 0.04, -0.68, 0.23, -0.17, 0.18, 0.16, 0.1, 0.1],
      wine
    );
    path([0, 0.82, 0, -0.25], ink, 0.038);
    pop();
  } else if (index === 1) {
    for (let i = 0; i < 5; i++) {
      at(0.8, -0.26, 1, -1.1 + i * 0.57);
      path([0.13, 0, 0.34 + 0.18 * pulse, 0], ink, 0.035);
      pop();
    }
  } else if (index === 2) {
    ring(0, 0, 1.3 + 0.21 * pulse, wine, 0.04);
    ring(0, 0, 1.6 + 0.24 * pulse, ivory, 0.045);
  } else if (index === 3) {
    at(-1.06, 0.29, 0.8, pulse * 0.52 - 0.31);
    path([-0.56, 0.14, -0.19, -1.19, 0.32, 0.22], ink);
    path([-0.31, -0.01, -0.17, -0.82, 0.09, 0.02], ember);
    pop();
  } else if (index === 4) {
    path([-1.67, 0.18, -0.68, 0.83, 0.98, 0.58, 0.36, 1.02, -0.56, 1.09, -1.18, 0.79], ink);
    path([-0.68, 0.83, 0.98, 0.58, 0.14, 0.92], ember);
  } else if (index === 5) {
    for (let i = 0; i < 7; i++) {
      path([-1.24, 0.44 + i * 0.086, -0.18, 0.98, 0.96, 0.74 - i * 0.07], i % 2 ? wine : ink, 0.048);
    }
  } else if (index === 6) {
    path([-0.34, 0.31, 0.12, 0.24, -0.06, -0.16, 0.6, -0.45], black, 0.063);
  } else if (index === 7) {
    path([-0.15, 0.03, 0.09, -0.28, 0.54, -0.06, 0.22, 0.26], ink);
    path([0.14, -0.21, 0.9, -0.05, 0.14, 0.13], ember);
  } else {
    disk(0, 0, 0.2 + 0.11 * pulse, ember);
    ring(0, 0, 0.4 + 0.29 * pulse, wine, 0.038);
  }
  pop();
}
function moonPose(s, f, w, h) {
  const a = f.beat * tau;
  const [dx, dy] = wobble(s.hand, f.beat * 4);
  return { x: w * (0.5 + 0.115 * Math.sin(a + 0.6) + 0.025 * dx), y: h * (0.27 + 0.12 * Math.sin(a * 2) + 0.044 * dy) };
}
function cast(s, film, w, h, t, ghost = false, mini = false) {
  const f = frame(s, film, t),
    hnd = hands[s.hand],
    a = f.beat * tau;
  const size = Math.min(0.085 * w, h * 0.147);
  const rx = f.x * w,
    ry = f.y * h;
  const flip = f.vx < 0 ? -1 : 1;
  const peck = hnd.bird.peckGaps;
  let phase = (((f.beat * 8) % 4) + 4) % 4;
  const flap = Math.sin((tau * phase) / peck[Math.floor(phase)]);
  const { x: mx, y: my } = moonPose(s, f, w, h);
  const i = Math.min(s.cuts.length, 8);
  const gap = f.beat - clues[i],
    delta = Math.abs(gap - Math.round(gap));
  const on = clamp(1 - (delta - (s.pace === 'gentler' ? 0.108 : 0.081)) / 0.021);
  if (ghost) c.globalAlpha = 0.42;
  orb(mx, my, size * 0.73, 0.54 + Math.min(9, s.cuts.length) * 0.047, true);
  const pecking = i === 1 ? on : 0;
  const bx = mix(1.12 + Math.cos(a * 3) * hnd.bird.swing * 0.57, 0.92, pecking);
  const by = mix(0.5 + flap * 0.36, 0.24, pecking);
  at(mx + size * bx, my - size * by);
  c.scale(-1, 1);
  bird(0, 0, size * 0.33, 0.62 * flap);
  pop();
  if (on > 0) cluePicture(i, mx, my, size * 0.73, f.beat, on);
  at(rx, ry);
  c.scale(flip, 1);
  fox(0, 0, size, -0.22 + 0.075 * Math.sin(a * 7), ghost ? teal : ink, ghost ? mint : ember, true);
  pop();
  c.globalAlpha = 1;
  const color = ghost ? mint : ivory;
  const vx = f.vx * w * 0.43,
    vy = f.vy * h * 0.43;
  path([rx, ry, rx + vx, ry + vy], black, mini ? 3 : 5);
  path([rx, ry, rx + vx, ry + vy], color, mini ? 1.5 : 2.5);
  at(rx + vx, ry + vy, mini ? 0.58 : 1, Math.atan2(vy, vx));
  path([7, 0, -5, -5, -3, 0, -5, 5], color);
  pop();
  disk(rx, ry, mini ? 4 : 7, black);
  disk(rx, ry, mini ? 2.5 : 4, color);
  if (ghost) ring(rx, ry, 12, mint, 2);
}
function mark(s, w, h, mini = false) {
  const beat = clues[Math.min(s.cuts.length, 8)];
  const r = mini ? 8 : Math.min(29, w * 0.057),
    pos = position(s.hand, beat);
  for (let i = 0; i < 96; i++) {
    const f = (i - 48) / 96,
      p = position(s.hand, beat + f);
    const lit = Math.abs(f) <= (s.pace === 'gentler' ? 0.108 : 0.081);
    disk(w * p.x, h * p.y, mini ? 1.1 : lit ? 3.3 : 1.65, lit ? black : '#4825306e');
    if (lit) disk(w * p.x, h * p.y, mini ? 0.78 : 2.1, ivory);
  }
  const x = w * pos.x,
    y = h * pos.y;
  ring(x, y, r, black, mini ? 2 : 6);
  ring(x, y, r, ivory, mini ? 1 : 2.5);
  glint(x, y, r * 0.42, black);
}
function square(s, film, w, h, t, mini, active = false) {
  clip(0, 0, w, h);
  clothStage(w, h, film.town, t, s.hand, mini);
  mark(s, w, h, mini);
  cast(s, film, w, h, t, false, mini);
  if (!mini && s.drag) cast(s, s.drag, w, h, t, true);
  if (!mini && s.feedback?.kind === 'glass') {
    const age = t - s.feedback.at;
    if (age < 1.34) {
      const old = moonPose(s, s.cuts.at(-1).exit, w, h);
      c.globalAlpha = clamp(1 - age * 0.75);
      for (let j = 0; j < 10; j++) {
        at(old.x, old.y, h * 0.37, j * 0.628);
        path([0, 0, 0.21, 0.06, 0.25, 0.04, 0.3, 0.09, 0.67 + hash(j) * 0.44, 0.02], ivory, 0.011);
        path([0.3, 0.09, 0.42, 0.21, 0.43, 0.38], ivory, 0.005);
        pop();
      }
      c.globalAlpha = 1;
    }
  }
  const town = T.town(film.town),
    fs = mini ? 12 : 14;
  const text = mini ? town : T.live(town);
  c.font = '600 ' + fs + 'px system-ui';
  const length = c.measureText(text).width + 17;
  box(0, 0, length, fs + 12, ink);
  label(text, 8, fs * 0.5 + 6, active ? mint : ivory, fs, 'left');
  if (mini && s.cuts.some((cut) => cut.town === film.town)) {
    box(0, h - 23, w, 23, black);
    label(T.used, w / 2, h - 12, gold, 12);
  }
  pop();
}
function broadcast(s, w, h, mini = false) {
  const t = now(s);
  if (mini || s.cuts.length === clues.length) {
    square(s, s.live, w, h, t, mini);
    return;
  }
  const top = h * filmHeight;
  box(0, 0, w, h, black);
  square(s, s.live, w, top, t, false);
  if (s.drag) {
    const m = match(s, s.drag);
    tag(
      m.clue && m.flow >= 0.55 ? T.release : m.clue ? T.align : T.seek,
      w / 2,
      top - 21,
      m.clue && m.flow >= 0.55 ? mint : ivory,
      small ? 13 : 15
    );
  }
  const width = w / count;
  for (const [j, town] of choices(s, count).entries()) {
    const active = s.drag?.town === town;
    at(j * width + 4, top + 6);
    const film = active ? s.drag : { town, shift: 0 };
    const border = active ? mint : '#996342';
    box(-2, -2, width - 4, h - top - 5, border);
    square(s, film, width - 8, h - top - 9, t, true, active);
    pop();
  }
}
function coast(w, h, t, dawn = 0) {
  sky(w, h, '#081027', '#213558', '#40617b', '#de8355');
  stars(w, h * 0.66, 128);
  if (dawn > 0) {
    c.globalAlpha = dawn;
    wash(0.55 * w, 0.71 * h, w * 0.8, '#ffd894', '#d74b3100');
    c.globalAlpha = 1;
  }
  const cliff = [
    0, 0.53, 0.07, 0.51, 0.17, 0.32, 0.29, 0.32, 0.39, 0.2, 0.54, 0.13, 0.65, 0.135, 0.81, 0.2, 0.91, 0.34, 1, 0.38, 1,
    0.77, 0, 0.77
  ];
  path(
    cliff.map((v, i) => v * (i % 2 ? h : w)),
    '#273750'
  );
  for (let i = 0; i < 21; i++) {
    const x = w * hash(i),
      y = h * (0.57 - 0.36 * Math.sin((x / w) * Math.PI) + hash(i + 2) * 0.1);
    path([x, y, x + 12, y + h * 0.12, x - 8, h * 0.78, x - w * 0.04, h * 0.78], '#151e382e');
  }
  const line = h * 0.77;
  box(0, line, w, h - line, '#10213c');
  for (let i = 0; i < 94; i++) {
    const f = hash(500 + i);
    const x = w * hash(256 + i) + Math.sin(clock * 0.72 + i) * 6;
    box(x, line + f * h * 0.18, Math.max(4, w * 0.03 * f), 0.9, i % 4 ? '#47709088' : '#ffad6580');
  }
  for (let i = 0; i < 4; i++) {
    const x = (i + 0.25) * w * 0.27 + Math.sin(clock * 0.19 + i) * 7;
    at(x, h * (0.79 + 0.023 * i), Math.min(w * 0.044, h * 0.063));
    path([-0.64, 0, -0.45, 0.18, 0.54, 0.18, 0.72, 0], black);
    path([0, 0.03, 0, -1.1], black, 0.042);
    path([0.06, -1.04, 0.06, -0.09, 0.54, -0.09], i % 2 ? wine : gold);
    pop();
  }
  roofs(w, h, h * 0.11, black, 43, false);
  const rows = w < 640 ? 2 : 1,
    n = 40 / rows;
  for (let i = 0; i < 40; i++) {
    const x = (((i % n) + 0.5) * w) / n,
      y = h - (Math.floor(i / n) + 0.66) * Math.min(h * 0.045, (w / n) * 0.78);
    const r = Math.min((w / n) * 0.34, h * 0.017);
    wash(x, y, r * 2.4, '#ffb8569c', '#ffab4000');
    box(x - r, y - r * 0.66, 2 * r, 1.32 * r, i % 3 ? gold : ivory);
    path([x - r * 1.25, y - r * 0.66, x, y - r * 1.51, x + r * 1.25, y - r * 0.66], ember);
    box(x - r * 0.25, y, r * 0.48, r * 0.66, wine);
  }
}
function formation(s, w, h, t) {
  const size = Math.min(w * 0.116, h * 0.157);
  const x = s.head.x * w,
    y = s.head.y * h;
  const loose = clamp((s.strain - 0.045) / 0.074);
  const end = s.mark === s.route.length;
  const scale = s.centre.x > 0.5 ? 1 : -1;
  const angle = end ? -0.76 : -0.2;
  at(x, y);
  c.scale(scale, 1);
  c.globalAlpha = 0.92 * (1 - loose);
  fox(0, 0, size, angle, black, '#a64835');
  pop();
  const cos = Math.cos(angle),
    sin = Math.sin(angle);
  for (let i = 0; i < sparks.length; i++) {
    const [u, v, k] = sparks[i],
      a = s.layers[k];
    const jitter = reduced ? 0 : loose * size * 0.62;
    const dx = (a.x - s.head.x) * w,
      dy = (a.y - s.head.y) * h;
    const px = x + dx + size * scale * (u * cos - v * sin) + jitter * Math.sin(i * 8.2 + t * 0.62);
    const py = y + dy + size * (v * cos + u * sin) + jitter * Math.cos(i * 8.2 + t * 0.9);
    const radius = clamp(size * 0.016, 1, 2.4) * (1 + 0.21 * Math.cos(clock * 2 + i));
    if (i % 5 === 0) disk(px, py, radius * 3, '#ffa43448');
    disk(px, py, radius, [ivory, gold, '#fe794b', gold][k % 4]);
  }
  if (!end) {
    disk(x, y, 7, black);
    disk(x, y, 4, ivory);
    if (s.lead) {
      c.setLineDash([3, 7]);
      path([x, y, s.target.x * w, s.target.y * h], '#ffd789b3', 1.5);
      c.setLineDash([]);
      ring(s.target.x * w, s.target.y * h, 10, ivory, 2);
    }
  }
}
function hatch(s, x, y, r) {
  const t = s.age / Hz,
    fall = ease(t / 0.82),
    open = ease((t - 1.17) / 0.96);
  const a = s.release.moon;
  const dest = { x: s.head.x * W, y: s.head.y * H };
  const px = mix(mix(a.x * W, dest.x, fall), x, open);
  const py = mix(mix(a.y * H, dest.y, fall * fall), y, open);
  const radius = r * (1 + open * 1.05);
  wash(px, py, radius * 2.45, '#ffe9a4b3', '#ffaa4400');
  if (t < 1.17) {
    orb(px, py, radius, t);
    return;
  }
  at(px, py, radius);
  for (const dir of [-1, 1]) {
    at(dir * open * 0.85, open * 0.39, 1, dir * open * 0.64);
    c.scale(dir, 1);
    path(
      [
        0, -1, 0.43, -0.9, 0.83, -0.57, 1, -0.06, 0.92, 0.4, 0.5, 0.89, 0, 1, -0.16, 0.54, 0.09, 0.23, -0.19, -0.04,
        0.09, -0.46, -0.11, -0.61
      ],
      ivory
    );
    pop();
  }
  if (open > 0.01) {
    at(0, -0.03 * open, open);
    disk(-0.12, 0.19, 0.56, gold);
    disk(0.02, -0.39, 0.45, '#ffda70');
    path([-0.42, -0.28, -0.8, -0.41, -0.45, 0.1, 0.08, 0.24, -0.3, 0.31, -0.58, 0.14], ember);
    path([-0.29, -0.68, -0.46, -1, -0.21, -0.88, -0.15, -1.1, 0.12, -0.78], gold);
    disk(0.17, -0.46, 0.078, ink);
    disk(0.2, -0.49, 0.024, ivory);
    const gap = echoes(s).some((v) => Math.abs(t - 2.1 - v) < 0.09) ? 0.14 : 0;
    path([0.39, -0.45, 0.77, -0.32 - gap, 0.41, -0.28], ember);
    path([0.4, -0.27, 0.67, -0.25 + gap, 0.34, -0.13], wine);
    if (gap) ring(0.54, -0.29, 0.36, '#fff2bcaa', 0.026);
    pop();
  }
  pop();
}
function harbour(s, w, h) {
  const t = now(s),
    ending = !!s.release;
  coast(w, h, t, ending ? ease(s.age / Hz / 3) : 0);
  const m = moon(s),
    r = Math.min(0.065 * w, 0.074 * h);
  if (!ending) {
    wash(m.x * w, m.y * h, r * 3.3, s.held ? '#76ffd18c' : '#ffbe6a6b', '#ffcb4800');
    ring(s.centre.x * w, s.centre.y * h, r * 1.25, s.held ? mint : '#ffd27491', 2);
    orb(m.x * w, m.y * h, r, 0.9);
    const pathPoints = s.route.slice(Math.max(s.mark - 1, 0));
    if (pathPoints.length > 1) {
      const coords = pathPoints.flatMap((p) => [p.x * w, p.y * h]);
      path(coords, black, 4);
      path(coords, '#e99b56', 1.6);
      for (let i = 1; i < pathPoints.length; i++) {
        const p = pathPoints[i];
        disk(p.x * w, p.y * h, i === 1 ? 6 : 3.5, black);
        disk(p.x * w, p.y * h, i === 1 ? 4 : 2, gold);
      }
    }
  }
  formation(s, w, h, t);
  if (ending) {
    hatch(s, w * 0.5, h * 0.41, r);
    return;
  }
  if (s.mark < s.route.length) {
    const dest = s.route[s.mark],
      x = dest.x * w,
      y = dest.y * h;
    for (const [color, lw, amount] of [
      [black, 5, 1],
      [gold, 2.6, 1],
      [mint, 3.5, s.progress]
    ]) {
      c.strokeStyle = color;
      c.lineWidth = lw;
      c.beginPath();
      c.ellipse(x, y, w * reach, h * reach, 0, -tau / 4, tau * amount - tau / 4);
      c.stroke();
    }
    glint(x, y, 9);
    if (s.strain > 0.081) tag(T.loose, w / 2, 24, gold);
    else if (s.held) tag(T.still, w / 2, 24, mint);
  } else {
    const bs = beats(s),
      elapsed = s.knockAt === null ? 0 : t - s.knockAt;
    for (let i = 0; i < 3; i++) {
      const x = w * 0.5 + 48 * (i - 1),
        f = clamp(1 - (bs[i] - elapsed) / 0.68);
      disk(x, 32, 17, black);
      ring(x, 32, 17, '#ffcb6877', 2);
      ring(x, 32, 17, i === 2 ? mint : gold, 3, tau * f);
      if (Math.abs(bs[i] - elapsed) < 0.22) ring(x, 32, 23, ivory, 2);
      label(T.number(i + 1), x, 32, i < s.knocks ? gold : ivory);
    }
  }
}

function pullback(s, w, h) {
  const f = ease(s.age / Hz / promotion),
    zoom = reduced ? 1 : f;
  if (s.stage === 7) {
    clothStage(w, h, 19, now(s), s.hand, false);
    for (let i = 0; i < 8; i++) {
      const x = (((i % 4) + 0.5) * w) / 4,
        y = i < 4 ? h * 0.07 : h * 0.7;
      lamp(x, y, Math.min(w * 0.015, h * 0.03));
    }
  } else coast(w, h, now(s));
  const ratio = 1 - zoom * 0.82;
  const x = (w - w * ratio) * 0.5,
    y = (h - h * ratio) * (s.stage === 7 ? 0.48 : 0.76);
  box(x - 4, y - 4, w * ratio + 8, h * ratio + 8, gold);
  at(x, y, ratio);
  clip(0, 0, w, h);
  if (s.stage === 7) street(s, w, h, true);
  else broadcast(s, w, h, true);
  pop();
  pop();
  if (s.stage === 8) {
    for (let i = 0; i < 400; i++) {
      const [u, v] = sparks[i],
        k = ease((zoom - hash(i) * 0.46) * 2);
      disk(w * mix(((i % 40) + 0.5) / 40, 0.74 + u * 0.15, k), h * mix(0.94, 0.38 + v * 0.13, k), 1.7, gold);
    }
  }
}
export function draw(ctx, w, h, s, options) {
  c = ctx;
  W = w;
  H = h;
  small = w < 660;
  reduced = options.reduced;
  count = options.count;
  clock = reduced ? 0 : options.clock;
  c.save();
  c.lineJoin = 'round';
  c.lineCap = 'round';
  if (!s) poster();
  else if (s.mode === 'promote') pullback(s, w, h);
  else if (s.stage === 7) street(s, w, h);
  else if (s.stage === 8) broadcast(s, w, h);
  else harbour(s, w, h);
  cloth();
  pop();
}

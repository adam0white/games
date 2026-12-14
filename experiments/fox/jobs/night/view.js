import * as cast from '../../cast/index.js';
import { mulberry32 } from '../../../kit/seed.js';
import { choice, clamp, mix, splitButton, tau } from './course.js';
import { words as W, captions } from './text.js';
import { backstage } from './c.js';
export { captions };

const { line, oval, star } = cast;
const gold = '#ffca69',
  pearl = '#fff3c7',
  mint = '#94ffda',
  red = '#ff9277',
  ink = '#100f25';
const colours = [pearl, gold, '#ff985b', '#ffdd8a'];
const box = (c, x, y, w, h, colour) => {
  c.fillStyle = colour;
  c.fillRect(x, y, w, h);
};
function poly(c, colour, ...points) {
  c.beginPath();
  for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.closePath();
  c.fillStyle = colour;
  c.fill();
}
function disk(c, x, y, r, colour) {
  oval(c, x, y, r, r, colour);
}
function ring(c, x, y, r, colour, width, fill = 1) {
  c.beginPath();
  c.arc(x, y, r, -0.25 * tau, (clamp(fill) - 0.25) * tau);
  c.strokeStyle = colour;
  c.lineWidth = width;
  c.stroke();
}
function glow(c, x, y, r, colour) {
  const halo = c.createRadialGradient(x, y, 0, x, y, r);
  halo.addColorStop(0, colour);
  halo.addColorStop(1, '#ffbe5d00');
  box(c, x - r, y - r, 2 * r, 2 * r, halo);
}
function label(c, x, y, text, size, colour = pearl, max = 500, serif = false) {
  if (!text) return;
  c.font = '600 ' + cast.typeSize(size) + 'px ' + (serif ? 'Georgia, serif' : 'system-ui, sans-serif');
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = colour;
  c.fillText(text, x, y, max);
}
function panel(c, x, y, w, h, edge = '#946256', fill = '#121329ee') {
  c.beginPath();
  c.roundRect(x - w / 2, y - h / 2, w, h, Math.min(12, h / 4));
  c.fillStyle = fill;
  c.fill();
  c.lineWidth = 1.4;
  c.strokeStyle = edge;
  c.stroke();
}

// One print per resize, also the cloth under the shadow pass.
function harbour(c, w, h, lit) {
  const roll = mulberry32(79);
  const sky = c.createLinearGradient(0, 0, 0, h);
  for (const [t, colour] of [
    [0, '#100e29'],
    [0.37, '#253760'],
    [0.67, '#a75a65'],
    [0.76, '#ffc078'],
    [0.77, '#295078'],
    [1, '#10132c'],
  ])
    sky.addColorStop(t, colour);
  box(c, 0, 0, w, h, sky);
  for (let i = 0; i < 132; i++) {
    const x = w * roll(),
      y = 0.6 * h * roll();
    if (i % 9 === 0) star(c, x, y, 1.5 + roll() * 3, '#ffe5a98f');
    else disk(c, x, y, 0.42 + roll(), '#fff2ce8c');
  }
  // Two torn ridges, a high causeway and a strip of reflected sky.
  for (let j = 0; j < 2; j++) {
    const points = [0, 0.77 * h];
    for (let i = 0; i <= 48; i++) {
      const u = i / 48,
        dip = Math.sin(u * Math.PI);
      points.push(w * u, h * (0.38 + dip * 0.26 + roll() * 0.055 + j * 0.075));
    }
    poly(c, j ? '#151b36' : '#333152', ...points, w, 0.77 * h);
  }
  const base = 0.766 * h;
  for (let i = 0; i < 64; i++) {
    const x = (w * i) / 64,
      u = w / 64,
      top = base - h * (0.012 + roll() * 0.047);
    box(c, x, top, u + 0.5, base - top, '#13152d');
    poly(c, ink, x - 1, top, x + u * 0.65, top - u * 0.6, x + u, top);
    if (roll() > 0.35) box(c, x + u * 0.3, top + 3, 1.5, 2.6, gold);
  }
  for (const k of [0.08, 0.905]) {
    const x = k * w,
      r = Math.min(w * 0.021, h * 0.024),
      y = base - r * 7.5;
    poly(c, ink, x - r, base, x - 0.52 * r, y, x + 0.59 * r, y, x + r, base);
    box(c, x - r * 0.63, y, r * 1.26, r, '#ffb856');
    poly(c, ink, x - r, y, x, y - 1.4 * r, x + r, y);
    if (lit) glow(c, x, y + r * 0.4, r * 4, '#ffa34ea6');
  }
  for (let i = 0; i < 160; i++) {
    const x = w * roll(),
      y = h * (0.777 + 0.148 * roll());
    box(c, x, y, roll() * w * 0.046, 0.7 + roll(), i % 6 ? '#90a7ba54' : '#ffb75f91');
  }
  for (const u of [0.21, 0.71, 0.78]) {
    const x = u * w,
      y = h * (0.813 + roll() * 0.033),
      r = Math.min(37, 0.04 * w);
    poly(c, ink, x - r, y, x + r, y, x + r * 0.53, y + 5, x - 0.7 * r, y + 5);
    line(c, x, y, x, y - r * 1.28, ink, 1.7);
    poly(c, '#e08a65', x + 2, y - r * 1.2, x + r * 0.65, y - 2, x + 2, y - 2);
  }
  for (let i = 0; i < 2800; i++) {
    const x = roll() * w,
      y = roll() * h;
    box(c, x, y, 0.3 + roll() * 5, 0.65, i % 2 ? '#ffffe616' : '#150b201c');
  }
  for (let i = 0; i < 40; i++) {
    const cols = w < 620 ? 20 : 40;
    const x = (((i % cols) + 0.5) * w) / cols,
      y = h * (0.978 - Math.floor(i / cols) * 0.038);
    const r = Math.min((w / cols) * 0.31, h * 0.013);
    if (lit) glow(c, x, y, 2.7 * r, '#ffad518e');
    box(c, x - r, y - 0.62 * r, 2 * r, 1.24 * r, i % 4 ? gold : pearl);
    poly(c, '#cf5848', x - 1.32 * r, y - 0.62 * r, x, y - 1.64 * r, x + 1.26 * r, y - 0.62 * r);
    box(c, x - 0.28 * r, y, 0.55 * r, 0.68 * r, ink);
  }
}

// Sample the actual cast alpha once. Place the leading ranks at the
// muzzle and the last ranks on the tail. No second outline to maintain.
let lights;
function lanterns() {
  if (lights) return lights;
  const sheet = document.createElement('canvas');
  sheet.width = sheet.height = 256;
  const c = sheet.getContext('2d');
  cast.fox(c, 12, 99, 50);
  const data = c.getImageData(0, 0, 256, 256)?.data;
  const roll = mulberry32(904);
  const points = [];
  for (let y = 3; y < 253; y += 5)
    for (let x = 3; x < 253; x += 5) {
      if (data && data[(y * 256 + x) * 4 + 3] < 160) continue;
      points.push({ x: (x - 12) / 50, y: (y - 99) / 50, order: roll() });
    }
  if (points.length < 400) throw Error('Incomplete cast print');
  lights = points
    .sort((a, b) => a.order - b.order)
    .slice(0, 400)
    .sort((a, b) => a.x - b.x);
  return lights;
}

function geometry(g, w, h, reduced, t, age) {
  const x = g.head.x * w,
    y = g.head.y * h;
  const turn = reduced || g.phase !== 'lead' ? 1 : clamp(g.t / 24);
  const flip = g.face === g.faceFrom ? g.face : g.faceFrom * Math.cos(turn * Math.PI);
  const room = flip > 0 ? w - x : x;
  const r = Math.min(0.066 * w, 0.066 * h, Math.max(0.032 * w, room / 4.65));
  const bob = reduced ? 0 : Math.sin(((tau * g.tickCount) / 60) * (1 + g.air.tempo)) * 0.046;
  const m = Math.min(0.067 * w, 0.071 * h);
  const fade = g.hatch ? (reduced ? 1 : clamp(age / 1.1)) : 0;
  const moon = mix(g.moon, { x: 0.5, y: 0.29 }, fade);
  return {
    w,
    h,
    r,
    x,
    y,
    flip,
    bob,
    m,
    mx: w * moon.x,
    my: h * moon.y,
    fade,
    age,
    time: reduced ? 0 : t,
    reduced,
    lit: true,
    open: g.hatch ? 0.34 : 0.07 + bob,
  };
}
function scenery(c, g, p) {
  const { w, h, m, mx, my, lit } = p;
  if (p.fade)
    glow(
      c,
      w * 0.5,
      h * 0.65,
      w * 0.84,
      '#ffb963' +
        Math.floor(150 * p.fade)
          .toString(16)
          .padStart(2, '0')
    );
  if (lit) glow(c, mx, my, m * 3.9, g.held ? '#7affcb88' : '#ffb95196');
  if (!g.hatch) ring(c, g.centre.x * w, g.centre.y * h, 1.23 * m, g.held ? mint : '#ffc56f8a', 2);
  if (g.phase === 'count' || g.phase === 'end' || g.bank) return;
  const stop = g.mode === 'production' ? Math.floor(g.i / 4) * 4 + 5 : g.points.length;
  const path = g.points.slice(g.i, stop);
  c.beginPath();
  for (const a of path) c.lineTo(w * a.x, h * a.y);
  c.strokeStyle = '#110f24be';
  c.lineWidth = 5;
  c.stroke();
  c.strokeStyle = '#f7a95a';
  c.lineWidth = 1.4;
  c.stroke();
  for (const [i, a] of path.entries()) {
    if (!i) continue;
    disk(c, w * a.x, h * a.y, i === 2 ? 6 : 3.6, ink);
    disk(c, w * a.x, h * a.y, i === 2 ? 4 : 2, gold);
  }
}

function actors(c, g, p) {
  const { w, h, mx, my, m, r, x, y, lit, flip, open } = p;
  if (!g.hatch) cast.moon(c, mx, my, m, g.drift * 0.12, lit);
  if (lit) {
    glow(c, x + flip * r * 2, y + r, 4.4 * r, '#ffbd606c');
    c.save();
    c.globalAlpha = 0.35;
    c.translate(x + flip * 7, y + 9);
    c.scale(flip, 1);
    cast.fox(c, 0, 0.91 * r, r * 1.07, open, true);
    c.restore();
  } else cast.rod(c, x + flip * r * 1.63, y + r * 1.93, w * 0.52, h, r);
  c.save();
  c.translate(x, y);
  c.scale(flip, 1);
  c.globalAlpha = 1 - 0.74 * clamp((g.strain - 0.065) / 0.12);
  cast.fox(c, 0, 0.91 * r, r, open, lit);
  c.restore();
}
function formation(c, g, p) {
  const { w, h, r, flip, time, x, y } = p;
  const points = lanterns();
  const size = clamp(r * 0.027, 0.76, 1.65);
  for (let i = 0; i < 400; i++) {
    const row = g.layers[Math.floor(i / 20)],
      j = Math.floor(i / 100);
    const loose = g.groups[j];
    const wave = p.reduced ? 0 : Math.sin(time * 2 + i * 3.24);
    const a = points[i];
    let dx = a.x * flip,
      dy = a.y + 0.91;
    if (g.split) {
      const theta = (tau * i) / 200 + 1.6 * loose;
      const radius = 1.05 + 0.23 * Math.sin(i * 2.1);
      dx = flip * (1.87 + (j < 2 ? -0.9 : 0.9) + radius * Math.cos(theta));
      dy = 1.47 + radius * Math.sin(theta);
    }
    const px = row.x * w + r * (dx + flip * loose * 0.82);
    const py = row.y * h + r * (dy + loose * (j % 2 ? 1 : -1) + wave * 0.026);
    if (i % 7 === 0) box(c, px - size * 3, py - size * 3, size * 6, size * 6, '#ffad495e');
    const s = size * (1 + 0.18 * wave);
    box(c, px - s, py - s, s * 2, s * 2, loose > 0.8 ? red : colours[i % 4]);
  }
  if (!g.hatch) {
    disk(c, x, y, 6, ink);
    disk(c, x, y, 3.7, pearl);
  }
}

// Part the two halves of the same moon print around the shared bird.
function hatch(c, p) {
  const { mx, my, m, fade, time } = p;
  const r = m * (1 + 0.39 * fade);
  glow(c, mx, my, 3 * r, '#ffd184da');
  for (const sign of [-1, 1]) {
    c.save();
    c.translate(mx + sign * fade * r * 0.83, my + fade * r * 0.44);
    c.rotate(sign * fade * 0.55);
    c.scale(sign, 1);
    c.beginPath();
    c.moveTo(0, -r * 1.2);
    for (let i = 0; i < 9; i++) c.lineTo(i % 2 ? 0.1 * r : -0.1 * r, (i / 4 - 1) * r);
    c.lineTo(1.2 * r, 1.2 * r);
    c.lineTo(1.2 * r, -1.2 * r);
    c.clip();
    c.scale(sign, 1);
    cast.moon(c, 0, 0, r, 0, p.lit);
    c.restore();
  }
  cast.bird(c, mx, my, 0.69 * fade * r, -0.22 + 0.3 * Math.sin(time * 8), p.lit);
}

// Keep the signed mark by the hand, clear of both the star and its preview.
export function timing(g, w, h) {
  const f = g.feedback;
  if (!f || g.reason || g.bank || g.tickCount - f.tick >= 81) return null;
  const x = f.x * w,
    y = f.y * h,
    span = w < 640 ? 104 : 132;
  const spots = [
    [0, -83],
    [0, 83],
    [span + 8, 0],
    [-span - 8, 0],
    [0, -154],
    [0, 154],
    [span, -105],
    [-span, -105],
    [span, 105],
    [-span, 105],
    [0, 209],
    [0, -209],
  ];
  const candidates = spots.map(([dx, dy]) => ({
    x: clamp(x + dx, span / 2 + 7, w - span / 2 - 7),
    y: clamp(y + dy, 81, h * (g.phase === 'end' ? 0.53 : 0.76)),
    span,
  }));
  const protectedPoints = [g.hand, g.target, g.next, g.light, g.head, g.moon];
  if (g.phase === 'count')
    protectedPoints.push({ x: 0.5, y: 0.23 }, { x: 0.32, y: 0.23 }, { x: 0.68, y: 0.23 });
  const clear = (p) =>
    protectedPoints.every(
      (a) => !a || Math.abs(a.x * w - p.x) > span / 2 + 24 || Math.abs(a.y * h - p.y) > 56
    );
  const essential = (p) =>
    [g.hand, g.target].every((a) => Math.abs(a.x * w - p.x) > span / 2 + 24 || Math.abs(a.y * h - p.y) > 56);
  return candidates.find(clear) ?? candidates.find(essential) ?? candidates[0];
}
function feedback(c, g, p, text) {
  const pos = timing(g, p.w, p.h);
  if (!pos) return;
  const { x, y, span } = pos,
    dt = g.feedback.dt;
  const hue = dt === null || Math.abs(dt) > 18 ? red : mint;
  panel(c, x, y, span, 53, hue);
  label(c, x, y - 15, text.feedback, 12, hue, span - 6);
  line(c, x - span * 0.39, y, x + span * 0.39, y, '#ad8790', 1.6);
  line(c, x, y - 5, x, y + 5, gold, 2);
  if (dt !== null) disk(c, x + span * 0.39 * clamp(dt / 36, -1, 1), y, 3.7, hue);
  label(c, x, y + 15, text.time, 12, pearl, span - 6);
}

function turn(c, g, p, text) {
  const { w, h } = p;
  const size = Math.min(w * 0.95, 780);
  panel(c, w / 2, 0.5 * h, 0.94 * w, 0.651 * h, gold, '#141229f7');
  label(c, w / 2, 0.253 * h, text.hint, clamp(w * 0.043, 16, 27), pearl, size - 18, true);
  label(c, w / 2, 0.334 * h, text.state, clamp(w * 0.034, 14, 20), gold, size - 16);
  label(c, w / 2, 0.411 * h, text.drift, 13, mint);
  for (let i = 0; i < 4; i++) {
    const pos = choice(i),
      x = pos.x * w,
      y = pos.y * h,
      a = g.groups[i];
    const width = Math.min(0.177 * w, 145);
    const hue = i === g.worst ? red : gold;
    panel(c, x, y, width, clamp(h * 0.145, 50, 82), hue, i === g.worst ? '#713444' : '#2e2846');
    label(c, x, y - 7, text['group' + i], clamp(w * 0.032, 12, 19), pearl, width - 6);
    line(c, x - width * 0.37, y + 12, x + width * 0.37, y + 12, ink, 6);
    line(c, x - width * 0.37, y + 12, x + width * (0.74 * a - 0.37), y + 12, hue, 5);
  }
  const x = splitButton.x * w,
    y = splitButton.y * h;
  panel(c, x, y, Math.min(w * 0.64, 380), clamp(h * 0.145, 54, 76), mint, '#174044');
  label(c, x, y - 10, text.split, 16, mint, w * 0.61);
  label(c, x, y + 11, text.risk, 12, pearl, w * 0.61);
}

function marks(c, g, p) {
  const { w, h, x, y, time, reduced } = p;
  const text = captions(g);
  c.save();
  c.lineCap = 'round';
  formation(c, g, p);
  if (g.hatch) hatch(c, p);
  const phone = w < 660;
  const count = g.reason === 'count' || g.phase === 'count';
  const ready = g.phase === 'ready' || g.resume;
  if (g.bank) turn(c, g, p, text);
  else if (g.phase !== 'end') {
    if (count) {
      const r = Math.min(35, w * 0.078, h * 0.059);
      const ticks = g.reason ? g.demo : g.t;
      const times = g.reason ? [21, 60, 99] : g.flashes;
      for (const [i, at] of times.entries()) {
        if (g.focus && i !== Math.min(2,times.filter(t => t<ticks).length)) continue;
        const px = w * 0.5 + (i - 1) * 2.77 * r,
          py = h * 0.222;
        const hue = i === 2 ? mint : gold;
        disk(c, px, py, r + 5, ink);
        ring(c, px, py, r, '#675164', 3);
        ring(c, px, py, r, hue, 4, 1 - (at - ticks) / 36);
        if (ticks >= at) disk(c, px, py, r - 4, hue);
        label(c, px, py, W.number(i + 1), 20, ticks >= at ? ink : pearl);
      }
    } else {
      const target = g.target;
      const tx = w * target.x,
        ty = h * target.y;
      const a = g.reason ? mix(g.leg.from, target, clamp(g.demo / 80)) : g.light;
      const px = w * a.x,
        py = h * a.y;
      const hue = g.held && g.onStar ? mint : gold;
      const r = clamp(w * 0.048, 22, 30);
      line(c, x, y, tx, ty, ink, 6);
      line(c, x, y, tx, ty, gold, 2.5);
      disk(c, tx, ty, r + 2, '#151429ba');
      ring(c, tx, ty, r, hue, 2);
      ring(c, tx, ty, r + 3, mint, 3, g.mode === 'learn' ? g.holdFill : g.t / g.leg.span);
      star(c, tx, ty, r * 0.72, hue);
      if (!reduced) glow(c, px, py, 26, '#fff375d9');
      disk(c, px, py, 8.7, ink);
      disk(c, px, py, 6.5, mint);
      if (g.reason) cast.hand(c, px, py + 2, r * 0.85, 0.84, true);
    }
    const grip = g.resume || g.down ? g.hand : g.head;
    const hx = w * grip.x,
      hy = h * grip.y;
    if (ready || g.waiting) {
      if(g.findGrip)ring(c,hx,hy,30,gold,4);
      disk(c, hx, hy, 21, ink);
      ring(c, hx, hy, 21, gold, 2.6);
      disk(c, hx, hy, 12 + Math.sin(time * 5), gold);
    } else if (g.down && !g.reason) {
      ring(c, hx, hy, 16, ink, 3);
      ring(c, hx, hy, 16, g.held ? mint : pearl, 1.8);
    }
    if (g.copy) cast.hand(c, hx, hy, 21, 0.8, true);
    if (g.mode === 'production' && !count) {
      const gap = Math.min(w * 0.188, 108);
      label(c, w * 0.5 - gap * 2, 0.828 * h, text.drift, 12, gold, gap * 0.7);
      for (let i = 0; i < 4; i++) {
        const a = g.groups[i],
          dx = w * 0.5 + (i - 1) * gap;
        panel(c, dx, h * 0.828, gap - 2, 24, a > 0.8 ? red : '#86644c');
        label(c, dx, h * 0.828, W.group(i, a), 12, a > 0.8 ? red : pearl, gap - 6);
      }
    }
  }
  if(!g.focus)panel(c, w / 2, 29, Math.min(w - 18, 520), 48, '#725267');
  if(!g.focus)label(c, w / 2, 20, text.title, phone ? 14 : 17, gold, w - 30, true);
  if (g.bank || g.phase==='count') label(c, w / 2, 39, !g.bank ? text.state : text.crowd, 12, mint, w - 30);
  if (!g.bank) {
    panel(c, w / 2, h * 0.886, Math.min(w - 10, 555), phone ? 34 : 39);
    if(!g.host)label(c, w / 2, h * 0.886, text.hint, phone ? 15 : 18, text.hint === W.lift ? mint : pearl, w - 24);
    if (p.age < 1.35) feedback(c, g, p, text);
  }
  c.restore();
}

function painter(sound, reduced) {
  let last,
    start,
    strikes = 0,
    prev;
  return (g, w, h, t) => {
    if (prev !== g.signal || g.phase !== 'end') {
      start = t;
      strikes = 0;
      prev = g.signal;
    }
    const age = t - start;
    const event = g.signal;
    if (event && event !== last) {
      last = event;
      if (['miss', 'break', 'example'].includes(event.kind)) sound.paper?.();
      if (['run', 'return', 'correct'].includes(event.kind)) sound.note?.(0);
      if (event.kind === 'knock') sound.knock?.(false);
      if (event.kind === 'light' || event.kind === 'count') sound.note?.((event.i + 1) % 4);
      if (event.kind === 'steady') sound.note?.(event.i % 4);
      if (event.kind === 'turn' || event.kind === 'hatch') sound.echo?.();
    }
    if (g.hatch && strikes < 3) {
      const offsets = g.air.offsets;
      const at =
        0.97 +
        g.echo / 60 +
        ([0, 36, 73][strikes] + offsets[strikes] + (strikes === 2 ? offsets[3] : 0)) / 60;
      if (age >= at) {
        sound.knock?.(true);
        strikes++;
      }
    }
    return geometry(g, w, h, reduced, t, age);
  };
}
export function mountC(canvas, { motion, sound = {} } = {}, createRenderer) {
  return backstage(canvas, painter(sound, motion === 'reduced'), harbour, scenery, marks, createRenderer);
}
export function mount(canvas, { look = 'a', motion = 'full', sound = {} } = {}) {
  if (look === 'c') return mountC(canvas, { motion, sound });
  const c = canvas.getContext('2d', { alpha: false });
  const lit = look === 'b',
    paint = painter(sound, motion === 'reduced');
  let w, h, print;
  function resize() {
    w = Math.max(1, canvas.clientWidth);
    h = Math.max(1, canvas.clientHeight);
    const ratio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(1500000 / (w * h)));
    print = document.createElement('canvas');
    canvas.width = print.width = Math.round(w * ratio);
    canvas.height = print.height = Math.round(h * ratio);
    const b = print.getContext('2d');
    b.scale(canvas.width / w, canvas.height / h);
    harbour(b, w, h, lit);
  }
  resize();
  return {
    resize,
    dispose() {
      print = null;
    },
    draw(g, t = 0) {
      if (!print || c.isContextLost?.()) return false;
      const p = paint(g, w, h, t);
      p.lit = lit;
      c.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
      c.drawImage(print, 0, 0, w, h);
      scenery(c, g, p);
      actors(c, g, p);
      marks(c, g, p);
      return true;
    },
  };
}

export function thumb(c, { x, y, w, h, lit }, g, puppets = cast) {
  const r = Math.min(0.077 * w, 0.084 * h);
  c.save();
  c.beginPath();
  c.rect(x, y, w, h);
  c.clip();
  c.translate(x, y);
  box(c, 0, 0, w, h, '#202a50');
  box(c, 0, 0.8 * h, w, 0.2 * h, ink);
  for (let i = 0; i < 20; i++) box(c, ((i + 0.28) * w) / 20, 0.88 * h, w / 50, 0.06 * h, gold);
  puppets.moon(c, g.moon.x * w, g.moon.y * h, r, g.drift * 0.15, lit);
  c.save();
  c.translate(g.head.x * w, g.head.y * h);
  c.scale(g.face, 1);
  puppets.fox(c, 0, 0.91 * r, r, g.hatch ? 0.34 : 0.07, lit);
  c.restore();
  for (const [i, a] of g.layers.entries()) {
    disk(c, a.x * w + r * i * 0.15 * g.face, a.y * h + r * (i % 4) * 0.45, 0.94, gold);
  }
  star(c, g.target.x * w, g.target.y * h, 5, mint);
  puppets.hand(c, g.hand.x * w, g.hand.y * h, r * 0.73, 0.8, lit);
  c.restore();
}

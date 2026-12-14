import * as cast from '../../cast/index.js';
import { backstage } from './c.js';
import { clamp, camera, lampY, scale, screenX, smooth, travel } from './street.js';
import { primary } from './street.js';
import { words as W, captions } from './text.js';
export { captions };

const { cut, line, oval, star } = cast;
const ink = '#201323',
  blue = '#141631',
  gold = '#ffc873',
  cream = '#fff4c9',
  coral = '#ff8959',
  mint = '#8bf6d4';
const tau = Math.PI * 2;
const mix = (a, b, x) => a + (b - a) * x;
function rect(c, x, y, w, h, color) {
  c.fillStyle = color;
  c.fillRect(x, y, w, h);
}
function gradient(c, h, colors) {
  const grad = c.createLinearGradient(0, 0, 0, h);
  colors.forEach(([v, color]) => grad.addColorStop(v, color));
  return grad;
}
function polygon(c, color, ...pts) {
  c.beginPath();
  c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.closePath();
  c.fillStyle = color;
  c.fill();
}
function glow(c, x, y, r, color) {
  const halo = c.createRadialGradient(x, y, 0, x, y, r);
  halo.addColorStop(0, color);
  halo.addColorStop(1, '#ffc35a00');
  oval(c, x, y, r, r, halo);
}
function ring(c, x, y, r, color, width, amt = 1) {
  c.beginPath();
  c.arc(x, y, r, -tau / 4, tau * (amt - 0.25));
  c.lineWidth = width;
  c.strokeStyle = color;
  c.stroke();
}
function text(c, s, x, y, size, color, width) {
  if (!s) return;
  c.font = 'bold ' + cast.typeSize(size) + 'px Georgia,serif';
  c.fillStyle = color;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(s, x, y, width);
}

// One seamless repeat of the roofs, lit windows, spectators, cut brick
// and balcony rail. Printed at resize, twice side by side for the pan.
function town(c, w, h, lit) {
  const night = lit ? '#121835' : '#27162c';
  const roof = lit ? '#2c2948' : '#532033';
  const brick = lit ? '#81505b' : '#bd6745';
  const wash = gradient(c, h, [
    [0, night],
    [0.25, lit ? '#715077' : '#bd6551'],
    [0.57, brick],
    [1, night],
  ]);
  const wall = gradient(c, h, [
    [0, night],
    [0.26, lit ? '#472d45' : '#75303a'],
    [0.43, brick],
    [0.56, lit ? '#56314a' : '#873d32'],
    [0.76, night],
  ]);
  const cols = Math.max(3, Math.round(w / 170)),
    a = w / cols;
  for (let j = 0; j < 2; j++) {
    c.save();
    c.translate(j * w, 0);
    rect(c, 0, 0, w, h, wash);
    for (let i = 1; i < 76; i++) {
      const x = w * ((i * 0.618) % 1),
        y = h * (0.06 + 0.173 * ((i * 0.217) % 1));
      star(c, x, y, i % 5 ? 1.5 : 3.4, i % 5 ? '#ffe09b91' : cream, 0.13);
    }
    for (let i = 0; i < cols * 3; i++) {
      const x = (i * a) / 3,
        y = h * (0.161 + 0.059 * Math.sin(5 * i) ** 2);
      rect(c, x, y, a / 3 + 1, h * 0.15, roof);
      polygon(c, roof, x, y, x + 0.18 * a, y - 0.033 * h, x + a / 3, y);
      rect(c, x + 0.26 * a, y - 0.05 * h, 0.04 * a, 0.05 * h, roof);
      for (let n = 0; n < 3; n++)
        rect(c, x + a * (0.06 + 0.088 * n), y + h * 0.01, a * 0.024, h * 0.009, gold);
    }
    rect(c, 0, h * 0.28, w, 0.62 * h, wall);
    for (let i = 0; i < cols; i++) {
      const x = a * i,
        y = h * (0.224 + 0.019 * Math.sin(4 * i));
      rect(c, x, y, a + 1, h * 0.12, roof);
      polygon(c, night, x, y, x + 0.56 * a, y - h * 0.055, x + a, y);
      line(c, x, y, x + 0.56 * a, y - h * 0.055, '#de9156', 2);
      rect(c, x + a * 0.07, y - h * 0.055, 0.092 * a, h * 0.065, night);
      rect(c, x + 0.045 * a, y - h * 0.056, 0.14 * a, h * 0.009, night);
      rect(c, x + a * 0.76, y + 0.003 * h, 0.137 * a, 0.096 * h, night);
      rect(c, x, y, a, 2, '#ffc67178');
      for (let k = 0; k < 2; k++) {
        const u = x + a * (0.29 + 0.39 * k),
          v = h * 0.286,
          ww = a * 0.247,
          hh = Math.min(h * 0.081, a * 0.48);
        const light = (i + k) % 3 !== 1;
        oval(c, u, v, ww * 0.55, hh * 0.52, night);
        rect(c, u - ww * 0.55, v, ww * 1.1, hh * 0.59, night);
        oval(c, u, v, ww * 0.42, hh * 0.413, light ? gold : '#634552');
        rect(c, u - ww * 0.42, v, 0.84 * ww, hh * 0.45, light ? '#e79551' : '#634552');
        if (light) cast.crowd(c, u - 0.2 * ww, v + 0.176 * hh, Math.min(0.12 * ww, 0.165 * hh), 3);
        line(c, u, v - 0.41 * hh, u, v + 0.48 * hh, night, 1.5);
        rect(c, u - 0.62 * ww, v + 0.49 * hh, ww * 1.24, hh * 0.08, '#cc7546');
        for (const d of [-1, 1]) {
          rect(c, u + d * ww * 0.63 - ww * 0.07, v - hh * 0.32, ww * 0.14, hh * 0.81, '#733235');
          for (let s = 0; s < 4; s++)
            rect(c, u + d * ww * 0.63 - ww * 0.07, v - hh * (0.19 - s * 0.16), ww * 0.14, 1, '#dd8758');
        }
      }
      rect(c, x, h * 0.337, a, 2, '#fbb76580');
      for (let row = 0; row < 10; row++)
        for (let k = 0; k < 4; k++) {
          const u = x + a * ((k + 0.5 * (row % 2)) * 0.236),
            v = h * (0.34 + row * 0.027);
          rect(c, u, v, a * 0.205, 0.023 * h, (row * 7 + k * 9 + i) % 3 ? '#ffce8711' : '#200e251a');
        }
      for (let n = 0; n < 24; n++) {
        const u = x + 0.25 * a * (n % 4) + a * 0.04,
          v = h * (0.12 + ((n * 17) % 23) * 0.03);
        line(c, u, v, u + a * 0.04, v - 1, '#ffb26320', 1);
      }
    }
    for (let y = h * 0.11; y < h * 0.84; y += 3) line(c, 0, y, w, y, '#37102d12', 0.8);
    rect(c, 0, 0.607 * h, w, 0.021 * h, night);
    line(c, 0, 0.609 * h, w, 0.609 * h, '#ecad6e', 1.8);
    rect(c, 0, 0.629 * h, w, 0.38 * h, night);
    c.restore();
  }
}

function geometry(g, w, h, reduced, t) {
  const { f, air } = g,
    place = g.phase === 'place';
  const time = reduced ? 0 : t,
    cam = camera(f, g.t);
  const X = (u) => screenX(f.at + u * f.d, cam) * w;
  const routeY = (u) =>
    h * (0.511 + f.turn * 0.047 * Math.sin(Math.PI * u) - (f.open ? 0.045 : 0) * Math.sin(Math.PI * u) ** 2);
  const size = clamp(Math.min(w * 0.062, h * 0.049), 22, 36);
  const r = Math.min(w * 0.044, h * 0.032) * (1 + (air.distance - 0.5) * 0.18);
  const scroll = (cam * scale + 0.14) % 1;
  const flame = reduced
    ? 0
    : air.wobble * Math.sin((tau * air.hz * (g.tickCount + (!g.tickCount ? g.intro : 0))) / 60) * 0.62 +
      0.15 * air.shake * Math.sin(9 * time);
  const sway = air.side * 0.094 + (reduced ? 0 : air.shake * 0.013 * Math.sin(time * 6));
  const prev = g.prev ? lampY(g.prev) : 0.735;
  // A keeper raises the next lantern through the recorded overlap.
  // Its grip stays inside the same target for the full movement.
  const rise = reduced ? 0 : size * 0.63;
  const lamps = place
    ? g.lamps.map((v, i) => ({ x: (w * v) / 1000, y: 0.63 * h, light: i === 0 ? 1 : 0 }))
    : [
        { x: X(0), y: h * prev + rise * (1 - g.old), light: g.old },
        { x: w * g.target.x, y: h * lampY(f) - rise * smooth(g.light), light: g.light },
      ];
  if (!place && g.next) lamps.push({ x: X(1 + g.next.d / f.d), y: h * lampY(g.next), light: 0 });
  const x = place ? 0.1 * w : X(g.progress);
  const step = reduced ? 0 : tau * (g.step + (g.tickCount ? 0 : Math.min(1, g.intro / 138) * air.swing));
  const floor = place ? 0.48 * h : routeY(g.progress);
  const y = floor - r * (3.43 + 0.39 * Math.sin(step) ** 2);
  const tilt = reduced ? 0 : 0.08 * Math.sin(2 * step) + f.turn * 0.11 * Math.cos(g.progress * Math.PI);
  const open = 0.09 + 0.15 * Math.sin(step) ** 2;
  const foxes = [];
  if (g.shadows & 1) foxes.push({ x: x + r * 1.82, y, alpha: g.old, tilt });
  if (g.shadows & 2)
    foxes.push({
      x: x + r * 1.82 + (g.shadows === 3 ? 2.62 * r : 0),
      y: y - (g.shadows === 3 ? 0.55 * r : 0),
      alpha: 1,
      tilt,
    });
  // Two short paper legs pivot under the cast's body. Each foot
  // returns off the wall for half of its cycle.
  for (const fox of foxes) {
    fox.legs = [1, -1].map((side) => {
      const hip = fox.x + (-1.81 + 0.43 * side) * r;
      const toe = hip + side * Math.cos(step) * r * 0.74;
      const ground = floor - (reduced ? 0 : Math.max(0, side * Math.sin(step)) * 0.54 * r);
      return [
        [hip, fox.y + 2.27 * r],
        [mix(hip, toe, 0.43) - side * 0.18 * r, fox.y + 2.85 * r],
        [toe, ground - 0.09 * r],
        [toe + 0.26 * r, ground - 0.09 * r],
      ];
    });
  }
  return {
    w,
    h,
    lit: false,
    reduced,
    place,
    time,
    r,
    cam,
    X,
    routeY,
    x,
    y,
    flame,
    sway,
    scroll,
    size,
    lamps,
    foxes,
    open,
  };
}

function streetFeature(c, p, f, x) {
  const { h, w } = p;
  const width = clamp(f.d * 0.066 * w, 22, h * 0.155);
  if (f.open) {
    // A canal between two gables, with the lower arch reflected beneath.
    rect(c, x - width, 0.213 * h, 2 * width, h * 0.393, '#29203a');
    for (const d of [-1, 1]) {
      rect(c, x + d * width - 3, 0.21 * h, 6, 0.39 * h, '#b9664c');
      line(c, x + d * width, 0.209 * h, x, 0.31 * h, '#ffa764', 1.4);
      star(c, x + d * 0.3 * width, 0.278 * h, 3, cream);
    }
    rect(c, x - width, 0.48 * h, 2 * width, 0.133 * h, '#285065');
    for (let i = 0; i < 11; i++) {
      const u = x + width * 0.6 * Math.sin(1.8 * i + p.time * 0.63);
      line(
        c,
        u - width * 0.31,
        h * (0.51 + i * 0.009),
        u + width * 0.31,
        h * (0.51 + i * 0.009),
        i % 3 ? '#c97d64' : '#eac883',
        1.5
      );
    }
    c.beginPath();
    c.moveTo(x - width, 0.58 * h);
    c.quadraticCurveTo(x, 0.392 * h, x + width, 0.58 * h);
    c.lineWidth = 9;
    c.strokeStyle = ink;
    c.stroke();
  } else if (f.turn) {
    const d = f.turn;
    polygon(c, '#381735aa', x, 0.185 * h, x + d * width, 0.226 * h, x + d * width, 0.599 * h, x, 0.62 * h);
    line(c, x, 0.19 * h, x, 0.612 * h, gold, 2);
    for (let i = 0; i < 8; i++) rect(c, x, h * (0.34 + i * 0.032), -d * width * 0.25, h * 0.017, '#e1914e');
  } else {
    const gap = width * (f.kind === 'long' ? 0.83 : 0.26);
    rect(c, x - gap / 2, 0.245 * h, gap, 0.36 * h, '#391a3097');
    for (const d of [-1, 1])
      line(c, x + (d * gap) / 2, 0.237 * h, x + (d * gap) / 2, 0.605 * h, '#e78d5147', 2);
  }
}

function scenery(c, g, p) {
  const { w, h, r, lamps, x, y, X, sway, place } = p;
  if (!place)
    for (const f of [g.prev, g.f, g.next]) {
      if (!f) continue;
      const seam = screenX(f.at + f.d * travel(f, f.seam), p.cam) * w;
      streetFeature(c, p, f, seam);
    }
  for (const [i, l] of lamps.entries()) {
    if (l.light <= 0) continue;
    const on = i ? !!(g.shadows & 2) : !!(g.shadows & 1);
    const aim = on ? x : mix(l.x, x, l.light);
    const radius = (3.5 + g.air.distance) * r;
    const center = aim + sway * w;
    c.save();
    c.globalAlpha = clamp(l.light);
    const cone = gradient(c, h, [
      [0, '#ffc46100'],
      [0.41, '#ffb748af'],
      [0.7, '#fff6af50'],
      [0.82, '#ffc46100'],
    ]);
    polygon(c, cone, l.x, l.y, center - radius, y - 0.6 * r, center + radius, y - 0.6 * r);
    for (const d of [-1, 1]) line(c, l.x, l.y, center + radius * d, y - r, '#ffdda345', 1);
    if (p.lit) glow(c, center, y, radius * 2.25, '#ffc45bac');
    if (on) {
      const light = c.createRadialGradient(x, y, 0, x, y, radius * 1.32);
      light.addColorStop(0, cream);
      light.addColorStop(0.53, '#ffcd76eb');
      light.addColorStop(1, '#ff944800');
      oval(c, x, y, radius * 1.32, radius * 1.32, light);
    }
    c.restore();
  }
  if (!place && g.shadows === 0) {
    // A faint pin follows the rod in the dark. No fox silhouette.
    star(c, x, y, r * 0.37, coral);
  }
  if (!place && g.copy) line(c, X(1), 0.609 * h, X(1) + g.offset * w, 0.73 * h, gold, 1);
}

function lantern(c, l, r, p, highlight) {
  const { time, flame, reduced } = p;
  c.save();
  c.translate(l.x, l.y);
  if (l.light > 0) glow(c, 0, 0, r * 2.73, '#ffaf4787');
  c.scale(r / 100, r / 100);
  ring(c, 0, -79, 26, ink, 9);
  cut(
    c,
    'M-57 -69L-25 -85H26L57 -69L74 -51L54 59L69 77L43 88H-43L-69 77L-54 59L-74 -51Z',
    ink,
    highlight ? cream : '#c7774d',
    5
  );
  cut(c, 'M-56 -48H56L42 51H-42Z', l.light > 0 ? '#ac512a' : '#554055');
  for (const d of [-1, 1]) {
    line(c, d * 61, -59, d * 25, -74, gold, 5);
    line(c, d * 44, -40, d * 34, 36, '#ffd795aa', 4);
  }
  if (l.light > 0) cast.lamp(c, 0, 1, 32 + l.light * 7, flame, time, reduced);
  else {
    line(c, 0, 36, 0, 4, gold, 4);
    star(c, 0, -10, 30, highlight ? cream : '#eda970');
  }
  line(c, -50, 65, 50, 65, gold, 6);
  star(c, 0, 78, 12, cream);
  c.restore();
}
function actors(c, g, p) {
  const { w, h, r, time, foxes, lit } = p;
  if (foxes.length) {
    cast.rod(c, p.x, p.y + r, p.x + r * 1.2, 0.71 * h, 0.44 * r);
    cast.hand(c, p.x + r * 1.2, 0.707 * h, 0.95 * r, 1.3, lit);
  }
  for (const fox of foxes) {
    c.save();
    c.globalAlpha = fox.alpha;
    c.lineCap = 'round';
    for (const leg of fox.legs) {
      for (let j = 1; j < 4; j++) line(c, ...leg[j - 1], ...leg[j], ink, r * (j === 1 ? 0.28 : 0.18));
    }
    c.translate(fox.x, fox.y);
    c.rotate(fox.tilt);
    c.scale(-1, 1);
    if (lit) {
      const spread = r * (0.08 + g.air.distance * 0.14);
      c.globalAlpha = fox.alpha * 0.13;
      for (let i = 0; i < 4; i++)
        cast.fox(
          c,
          spread * (1 + Math.cos((tau * i) / 4)),
          spread * (-1 + Math.sin((tau * i) / 4)),
          r,
          p.open,
          true
        );
    }
    c.globalAlpha = fox.alpha;
    cast.fox(c, 0, 0, r, p.open, lit);
    c.restore();
  }
  const unit = Math.min(w / 30, h * 0.041);
  const groups = Math.ceil(w / (unit * 5.4));
  for (let i = 0; i < groups; i++) {
    const x = (w * (i + 0.13)) / groups;
    c.save();
    c.translate(x, 0.838 * h);
    if (x < p.x) c.scale(-1, 1);
    cast.crowd(c, x < p.x ? -3 * unit : 0, 0, unit, 4, time + i);
    c.restore();
  }
  if (g.answer) cast.nell(c, 0.9 * w, 0.59 * h, 1.36 * r, -0.12, true);
  for (const [i, l] of p.lamps.entries()) {
    if (l.x < -p.size || l.x > w + p.size) continue;
    const d = l.x > w / 2 ? 1 : -1;
    cast.rod(c, l.x, l.y, l.x + d * p.size, 0.88 * h, p.size * 0.52);
    c.save();
    c.translate(l.x, l.y + p.size * 0.78);
    c.scale(d, 1);
    cast.hand(c, 0, 0, p.size * (g.copy ? 0.88 : 1.08), 1.17, lit);
    c.restore();
    if (g.copy && i === 1)
      cast.hand(
        c,
        g.grip ? g.touchX * w : l.x + g.offset * w,
        l.y + (g.grip ? -1.12 : 1.67) * p.size,
        p.size,
        0.14,
        true
      );
  }
}

function routeMarks(c, g, p, cap) {
  const { f, t } = g,
    { w, h, X, routeY, x, size } = p;
  const at = (tick) => X(travel(f, tick));
  const barY = h * 0.584;
  const sx = at(f.seam),
    px = at(f.press);
  const u = clamp(size * 0.32, 7, 11);
  // The green stretch is the intersection of the two beams. The
  // moving pin and both marks stay on the wall if the lamps go out.
  line(c, 0, barY, w, barY, '#2a0e24c9', 8);
  line(c, 0, barY, w, barY, '#ffdf9380', 1.4);
  const a = at(f.seam - f.margin),
    b = at(f.seam + f.margin);
  line(c, a, barY, b, barY, mint, 6);
  for (const edge of [a, b]) line(c, edge, barY - 5, edge, barY + 5, mint, 1.5);
  if (g.up === null) {
    if (g.down === null) {
      // Timing mark only. The lamp above is the sole circular touch target.
      polygon(c, ink, px-u,barY-u*1.5,px+u,barY-u*1.5,px,barY+3);
      polygon(c, cream, px-u*.7,barY-u*1.3,px+u*.7,barY-u*1.3,px,barY);
    }
    star(c, sx, barY - 1.25 * u, 1.72 * u, ink);
    star(c, sx, barY - 1.25 * u, 1.31 * u, g.grip ? mint : gold);
    line(c, sx, barY - 1.2 * u, sx, barY + 6, cream, 1.2);
  }
  const ground = routeY(g.progress);
  line(c, x, ground + 2, x, barY, ink, 3.6);
  line(c, x, ground + 2, x, barY, cream, 1.6);
  polygon(c, ink, x - u, barY, x, barY - u, x + u, barY, x, barY + u);
  polygon(
    c,
    g.shadows === 0 ? coral : cream,
    x - u * 0.62,
    barY,
    x,
    barY - u * 0.62,
    x + u * 0.62,
    barY,
    x,
    barY + u * 0.62
  );
  if (cap.pay && !cap.intro) {
    const spot = clamp(sx, 35, w - 35);
    text(c, cap.pay, spot, h * 0.19, clamp(size * 0.6, 14, 20), cream, 60);
  }
}

function targetRing(c, g, p, l, label) {
  const { f, t } = g,
    { size } = p;
  const waiting = g.phase === 'ready' || g.bank;
  const left = waiting ? 0 : (g.grip ? f.seam : f.press) - t;
  const u = clamp(left / 86);
  const r = size * 1.18;
  const color = g.grip ? mint : gold;
  ring(c, l.x, l.y, r, blue, 7);
  ring(c, l.x, l.y, r, cream, 2);
  ring(c, l.x, l.y, r + size * 0.65 * u, ink, 6);
  ring(c, l.x, l.y, r + size * 0.65 * u, left < -5 ? coral : color, 3.8);
  if (!waiting) ring(c, l.x, l.y, r + 5, cream, 2, 1 - u);
  if (g.grip && left <= 2) star(c, l.x, l.y, 10, mint);
  if (label) {
    const sz = clamp(size * 0.62, 14, 20);
    const y = l.y - r - sz * 1.12;
    rect(c, l.x - sz * 1.85, y - sz * 0.74, sz * 3.7, sz * 1.48, blue);
    text(c, label, l.x, y, sz, cream, sz * 3.55);
  }
}

function placement(c, g, p, cap) {
  const { w, h, lamps, size } = p;
  const y = 0.63 * h;
  const label = clamp(w / 28, 13, 19);
  for (let i = 0; i < 3; i++) {
    const center = (lamps[i].x + lamps[i + 1].x) / 2;
    const risk = g.pays[i] > 1;
    const width = Math.max(1, lamps[i + 1].x - lamps[i].x - 2 * size);
    line(c, center - width / 2, y, center + width / 2, y, risk ? coral : mint, 3);
    const v = y - size * 1.82;
    rect(c, center - 1.5 * label, v - 0.74 * label, 3 * label, 1.49 * label, ink);
    text(c, [cap.left, cap.mid, cap.right][i], center, v, label, risk ? gold : mint, label * 2.88);
  }
  for (const i of [1, 2]) {
    const x = lamps[i].x;
    ring(c, x, y, Math.min(0.077 * w, size * 1.18), g.selected === i ? mint : cream, 2.7);
    const v = y + size * 1.54;
    for (const d of [-1, 1]) {
      line(c, x, v, x + d * size * 0.76, v, cream, 2);
      for (const sign of [-1, 1])
        line(c, x + d * size * 0.76, v, x + d * size * 0.46, v + sign * size * 0.22, cream, 2);
    }
  }
  const button = Math.max(66, w * 0.16);
  rect(c, w * 0.5 - button / 2, h * 0.867 - 22, button, 44, gold);
  text(c, cap.here, w * 0.5, h * 0.867, clamp(size * 0.77, 16, 22), ink, button - 10);
}

// A short, playable opening. Each prior prop traces the receiving
// movement from its measured value, including while waiting to start.
function inheritance(c, g, p, cap) {
  if (!cap.intro || g.bank) return;
  const { w, h, r, reduced } = p;
  const lines = cap.intro.split(' · ');
  const i = Math.min(lines.length - 1, Math.floor((g.intro * lines.length) / 180));
  const name = Object.keys(W.source)[i];
  const u = reduced ? 0.55 : ((g.intro * lines.length) / 180) % 1;
  const cy = h * 0.146,
    left = 0.5 * w - clamp(0.24 * w, 72, 134);
  const height = clamp(0.073 * h, 29, 45);
  const unit = height * 0.37;
  const sz = clamp(height * 0.43, 13, 18);
  rect(c, left - unit * 2.3, cy - height / 2, w - 2 * left + unit * 4.6, height, '#170e25ed');
  const x = left + 0.52 * unit;
  if (name === 'swing') {
    const a = 0.55 * g.air.swing * Math.sin(tau * u);
    line(c, x, cy - unit, x + unit * a, cy, cream, 1.2);
    cast.bird(c, x + unit * a, cy, 0.72 * unit, a, true);
  } else if (name === 'reach') {
    c.save();
    c.translate(x + unit, cy - unit * 0.21);
    c.scale(-1, 1);
    cast.fox(c, 0, 0, unit * 0.44, 0.4 + 0.4 * Math.sin(tau * u), true);
    c.restore();
  } else if (name === 'wobble')
    cast.moon(c, x + unit * g.air.wobble * Math.sin(tau * u), cy, 0.93 * unit, u * 0.13, true);
  else cast.hand(c, x, cy, 0.85 * unit, -0.64, true);
  text(c, lines[i], w / 2 + unit, cy, sz, cream, w - 2 * left - 0.26 * unit);
  const lamp = p.lamps[0];
  const end = name === 'reach' || name === 'swing' ? { x: p.x, y: p.y } : lamp;
  const v = smooth((u - 0.16) / 0.78);
  if (!reduced) {
    const trace = (k) => mix(x, end.x, k) + (name === 'swing' ? g.air.swing : 0.25) * r * Math.sin(tau * k);
    for (let j = 0; j < 8; j++) {
      const k = clamp(v - j * 0.028);
      star(c, trace(k), mix(cy + unit, end.y, k), Math.max(1, 6 - j * 0.7), gold);
    }
  }
}

function marks(c, g, p, rig = false) {
  const cap = captions(g);
  const { w, h, size, place, lamps } = p;
  const mid = clamp(Math.min(w / 20, h * 0.041), 15, 24);
  const small = clamp(mid * 0.77, 12, 17);
  const ended = g.phase === 'end';
  c.save();
  c.lineCap = 'round';
  if (!g.focus && !place && !ended && !g.bank && !g.retry) routeMarks(c, g, p, cap);
  const initial = g.bank || (g.phase === 'ready' && !g.grip);
  const active = initial ? 0 : 1;
  const a = primary(g);
  // A paused old lamp can have moved off screen. Give its keeper
  // a grip at the edge so the player can resume with one thumb.
  if (!place && initial && !g.copy) lamps[0] = { ...lamps[0], x: a.x * w, y: a.y * h };
  if (place) placement(c, g, p, cap);
  for (const [i, l] of lamps.entries()) {
    if (l.x < -size || l.x > w + size) continue;
    lantern(c, l, place ? Math.min(size, w * 0.063) : size, p, place ? i === 1 || i === 2 : i === active);
    if (!place && !ended && !g.copy && i === active && (g.up === null || initial || g.retry))
      targetRing(c, g, p, { ...l, y: a.y * h }, '');
  }
  if (!place && g.copy && rig)
    cast.hand(
      c,
      g.grip ? g.touchX * w : lamps[1].x + g.offset * w,
      lamps[1].y + (g.grip ? -1.12 : 1.67) * size,
      size,
      0.14,
      true
    );
  if (cap.feedback && !ended) {
    const pos = g.feedback;
    const x = clamp(pos.x * w, small * 3.45, w - small * 3.45);
    const y = clamp(pos.y * h - size * 3.03, 0.371 * h, 0.555 * h);
    rect(
      c,
      x - 3.32 * small,
      y - 0.85 * small,
      6.64 * small,
      1.7 * small,
      ['together', 'clean'].includes(pos.word) ? '#12574e' : '#902e28'
    );
    text(c, cap.feedback, x, y, small, cream, small * 6.18);
  }
  if (!g.focus) {
  rect(c, 0, 0, w, h * 0.088, '#181027e6');
  text(c, place ? cap.status : cap.here, w * 0.166, h * 0.041, small, gold, w * 0.29);
  text(c, place ? '' : cap.count, w * 0.48, h * 0.041, small, cream, w * 0.226);
  text(c, cap.ahead, w * 0.79, h * 0.041, small, cream, w * 0.38);
  if (!place) {
    const done = (g.i + g.t / g.f.span) / g.count;
    line(c, 0, h * 0.083, w, h * 0.083, '#91624d', 2);
    line(c, 0, h * 0.083, w * done, h * 0.083, gold, 3);
    star(c, w * done, h * 0.083, 6, cream);
    rect(c, 0, 0.881 * h, w, 0.119 * h, '#140f23f5');
    line(c, 0, 0.882 * h, w, 0.882 * h, '#b87147', 1.8);
    if (!g.bank && !ended) text(c, g.host?cap.status:cap.correction || cap.status, w / 2, 0.912 * h, small, gold, w * 0.95);
  }
  }
  if (!g.host && (g.bank || ended)) {
    rect(c, 0.062 * w, 0.099 * h, 0.876 * w, 0.117 * h, ink);
    text(c, g.bank ? cap.offer : cap.line, w / 2, 0.133 * h, mid, cream, 0.825 * w);
    text(c, g.bank ? cap.line : cap.tip, w / 2, 0.184 * h, small, gold, 0.82 * w);
  }
  if (!g.host && !ended && !g.bank) text(c, cap.line, w / 2, 0.962 * h, mid, cream, w * 0.94);
  if (!g.focus) inheritance(c, g, p, cap);
  c.restore();
}

function audio(sound) {
  let last;
  return (g) => {
    const e = g.signal;
    if (!e || last === e || g.tickCount - e.tick > 8) return;
    last = e;
    if (e.kind === 'lead') sound.note?.(0);
    if (e.kind === 'raise') sound.knock?.(false);
    if (e.kind === 'release') sound.knock?.(true);
    if (e.kind === 'star') sound.note?.(1);
    if (e.kind === 'clean') sound.note?.(2 + (g.i % 2));
    if (e.kind === 'miss' || e.kind === 'double') sound.paper?.();
    if (e.kind === 'square' || e.kind === 'answer') sound.echo?.();
    if (e.kind === 'run') sound.note?.(1);
  };
}

export function mountC(canvas, { motion = 'full', sound = {} } = {}, createRenderer) {
  return backstage(
    canvas,
    motion === 'reduced',
    town,
    geometry,
    scenery,
    marks,
    audio(sound),
    createRenderer
  );
}
export function mount(canvas, { look = 'a', motion = 'full', sound = {} } = {}) {
  if (look === 'c') return mountC(canvas, { motion, sound });
  const c = canvas.getContext('2d', { alpha: false });
  if (!c) throw Error('Canvas unavailable');
  const reduced = motion === 'reduced',
    lit = look === 'b',
    cues = audio(sound);
  let w, h, dpr, bg;
  function resize() {
    w = Math.max(1, canvas.clientWidth);
    h = Math.max(1, canvas.clientHeight);
    dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(1450000 / (w * h)));
    bg = document.createElement('canvas');
    canvas.width = Math.round(w * dpr);
    canvas.height = bg.height = Math.round(h * dpr);
    bg.width = 2 * canvas.width;
    const b = bg.getContext('2d');
    b.scale(canvas.width / w, canvas.height / h);
    town(b, w, h, lit);
  }
  resize();
  return {
    resize,
    draw(g, t = 0) {
      if (!bg || c.isContextLost?.()) return false;
      const p = geometry(g, w, h, reduced, t);
      p.lit = lit;
      c.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
      c.drawImage(bg, -w * p.scroll, 0, 2 * w, h);
      scenery(c, g, p);
      actors(c, g, p);
      marks(c, g, p);
      cues(g);
      return true;
    },
    dispose() {
      bg = null;
    },
  };
}

export function thumb(c, { x, y, w, h, lit = false }, g, puppets = cast) {
  const p = geometry(g, w, h, false, g.tickCount / 60);
  const r = Math.min(w * 0.086, h * 0.084);
  c.save();
  c.translate(x, y);
  c.beginPath();
  c.rect(0, 0, w, h);
  c.clip();
  rect(c, 0, 0, w, h, blue);
  rect(c, 0, 0.17 * h, w, 0.51 * h, '#9a4a40');
  for (let i = 0; i < 9; i++) rect(c, ((i / 8 - p.scroll + 1) % 1) * w, 0.22 * h, w * 0.042, h * 0.07, gold);
  for (const [i, l] of p.lamps.entries()) {
    if (l.light) polygon(c, '#ffce7894', l.x, l.y, p.x - 2.4 * r, h * 0.26, p.x + 2.4 * r, 0.26 * h);
    if (l.light) puppets.lamp(c, l.x, l.y, 0.57 * r, p.flame, p.time, false);
    else star(c, l.x, l.y, 0.65 * r, cream);
    if (i === 1)
      puppets.hand(
        c,
        g.grip ? g.touchX * w : l.x + g.offset * w,
        l.y + (g.grip ? -0.45 : 1.18) * r,
        r,
        1.26,
        lit
      );
  }
  for (const [i, fox] of p.foxes.entries()) {
    c.save();
    c.translate(p.x + r * (1.6 + 2 * i), h * 0.386 - 0.24 * r * Math.sin(g.step * tau));
    c.scale(-1, 1);
    c.rotate(-fox.tilt);
    c.globalAlpha = fox.alpha;
    puppets.fox(c, 0, 0, r, p.open, lit);
    c.restore();
  }
  c.restore();
}

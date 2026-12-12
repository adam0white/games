import * as cast from '../../cast/index.js';
import { axes, clamp } from './score.js';

const { cut, line, oval, star } = cast;
export const ink = '#211322',
  gold = '#ffc373',
  cream = '#fff1c1';
const ease = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));
export function glow(c, x, y, r, light) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, light);
  g.addColorStop(1, '#ffc67000');
  oval(c, x, y, r, r, g);
}

// The cut ends of the curtains, braid, lit boxes and back rows are fixed.
export function cloth(c, w, h, lit) {
  const r = Math.min(w * 0.08, h * 0.124);
  cast.cloth(c, w, h, r, -w, h, lit);
  for (let i = 0; i < 13; i++) {
    const x = w * (i / 13 + 0.038);
    const y = h * (0.71 + 0.058 * Math.sin(i * 8));
    c.fillStyle = lit ? '#301d4940' : '#a1453940';
    c.fillRect(x - w / 25, y, w / 12, h * 0.17);
    c.beginPath();
    c.moveTo(x - w / 22, y);
    c.lineTo(x, y - h * 0.074);
    c.lineTo(x + w / 22, y);
    c.fill();
    for (let j = -1; j <= 1; j++) {
      c.fillStyle = '#fff5ae81';
      c.fillRect(x + j * w * 0.02 - 2, y + 4, 4, h * 0.027);
    }
  }
  for (const side of [1, -1]) {
    c.save();
    if (side < 0) {
      c.translate(w, 0);
      c.scale(-1, 1);
    }
    c.save();
    c.scale(w / 1000, h / 500);
    cut(c, 'M0 0H560Q447 75 295 52Q253 130 93 212L122 500H0Z', lit ? '#2a1836' : '#4e1c2a');
    cut(c, 'M23 0H470Q420 42 275 33Q167 150 68 183L92 459H12Z', lit ? '#602442' : '#882738');
    cut(c, 'M0 0H311Q193 106 60 137L35 378H0Z', ink);
    cut(c, 'M51 141Q171 105 275 33Q420 42 490 0 M102 219Q253 130 295 52Q447 75 560 0', null, gold, 2);
    cut(c, 'M31 129Q141 86 222 20 M94 0L58 96 135 0 M20 158L76 403 32 485Z', '#bd524250', '#e66d5230', 4);
    c.restore();
    for (let i = 0; i < 6; i++) {
      const x = (0.095 + i * 0.034) * w,
        y = (0.412 - i * 0.056) * h;
      line(c, x, y, x, y + r * 0.45, ink, 1);
      star(c, x, y + r * 0.45, r * (i % 2 ? 0.094 : 0.17), gold);
    }
    for (let i = 0; i < 2; i++) {
      const y = h * (0.29 + i * 0.32);
      cast.crowd(c, -r * 0.2, y, r * 0.27, 4, i + side);
      c.fillStyle = '#381629';
      c.fillRect(0, y + r * 0.17, 0.105 * w, r * 0.6);
      for (const dy of [0.17, 0.68]) line(c, 0, y + r * dy, w * 0.105, y + r * dy, gold, 1.4);
      star(c, w * 0.05, y + r * 0.415, r * 0.15, gold);
    }
    c.restore();
  }
  c.fillStyle = ink;
  c.fillRect(0, 0, w, h * 0.048);
  for (let j = 0; j < 2; j++) {
    const u = w / (46 - j * 8);
    for (let i = 0; i < 8; i++) cast.crowd(c, (i * 5.92 + 0.23) * u, h * 0.94 + u * (j - 0.5), u, 4, i * 2);
  }
}

// The drum is local stage furniture. Its moving stick lands on the skin.
export function drum(c) {
  cut(c, 'M-100 -8L-90 91Q0 120 90 91L100 -8Z', '#7a2532', ink, 6);
  for (let i = -2; i < 2; i++) {
    line(c, i * 46, 0, i * 46 + 23, 89, gold, 6);
    line(c, i * 46 + 23, 89, (i + 1) * 46, 0, gold, 6);
  }
  oval(c, 0, -8, 103, 29, ink);
  oval(c, 0, -11, 95, 22, gold);
  oval(c, -7, -14, 71, 14, cream);
  star(c, 0, 62, 17, cream);
}

// All looks sample these same joints. Each landing moves its own puppet.
// A pending call gives the crew time to raise the rod before the accent.
export function pose(g, w, h, reduced) {
  const t = g.tickCount,
    r = Math.min(w * 0.078, h * 0.131);
  const age = g.landed.map((at) => t - at);
  const accents = age.map((n) => 1 - ease(n / (reduced ? 10 : 49)));
  const windup = [0, 1, 2, 3].map((k) => {
    const c = g.calls.find((c) => c.lane === k && c.answer?.land > t);
    if (!c) return 0;
    return ease((t - c.answer.tick) / (c.answer.land - c.answer.tick));
  });
  const [moon, bird, fox, drum] = accents;
  const act = g.scene,
    story = g.mode === 'take';
  const bite = story && act === 3;
  const listening = story && act === 4;
  const flight = story && act === 1;
  const live = g.phase === 'play' || g.copy;
  const breathe = live && !reduced ? Math.sin(t * 0.043) : 0;
  const close = bite ? ease(age[0] / 35) : 0;
  const x = w * 0.56 - r * (act === 2 ? 0.74 * fox : 0);
  const y = h * 0.51 - r * 0.46 * fox;
  const mx = w * 0.446 + (bite ? (x + 0.18 * r - w * 0.446) * close : 0);
  const my = h * 0.36 - r * 0.61 * moon + r * 0.22 * windup[0] + breathe * r * 0.09;
  const peck = flight ? Math.max(bird, windup[1]) : 0;
  const bx = w * 0.24 + peck * (mx - r * 1.53 - w * 0.24) + r * (flight ? 0 : 0.67 * bird);
  const by = h * 0.44 + peck * (my - h * 0.44) - r * (0.36 * windup[1] + 0.21 * bird);
  const last = g.last,
    recent = last ? 1 - ease((t - last.tick) / 38) : 0;
  const [dx, dy] = axes[last?.lane ?? 0];
  const flick = recent * (last?.firm ? 1.42 : 0.83);
  const stick = (1 - drum) * 0.74 + 0.36 * windup[3];
  return {
    r,
    x,
    y,
    open: listening ? 0.04 : clamp(0.08 + 0.86 * windup[2] + (bite ? (1 - close) * 0.81 : fox * 0.62)),
    mx: listening ? x + 1.46 * r : mx,
    my: listening ? y + 0.36 * r : my + (y - my) * close,
    mr: r * (listening ? 0.24 : 0.88 - close * 0.65),
    tilt: 0.15 * breathe - moon * 0.33,
    bx,
    by,
    wing: 0.25 + bird * 0.96 - windup[1] * 0.65 + 0.23 * breathe,
    drumX: w * 0.2,
    drumY: h * 0.75,
    stick,
    hx: 0.84 * w + dx * r * flick,
    hy: h * 0.78 + dy * r * flick * 0.66,
    angle: 0.36 + dy * flick * -0.57,
    grip: (g.copy ? 0.69 : 0.88) * r,
    listening,
    accents,
    glow: listening ? drum : moon,
  };
}
export function flat(c, w, h, p, lit, reduced, time, actors = cast, thumb = false) {
  const { r, x, y, open, bx, by, mx, my, mr, hx, hy, drumX: u, drumY: v } = p;
  if (!thumb) {
    actors.lamp(c, w * 0.076, h * 0.758, r * 0.34, 0.14, time, reduced);
    actors.rod(c, x + 1.2 * r, y, x + 1.64 * r, h, r * 0.84);
    if (!p.listening) actors.rod(c, mx, my, mx - r * 0.66, h, r * 0.72);
    line(c, bx, 0, bx, by, ink, 1.4);
    if (lit) {
      c.save();
      c.globalAlpha = 0.25;
      actors.fox(c, x + r * 0.2, y - r * 0.15, r * 1.07, open, lit);
      actors.moon(c, mx + r * 0.16, my - r * 0.22, mr * 1.1, p.tilt, lit);
      c.restore();
    }
  }
  actors.fox(c, x, y, r, open, lit);
  glow(c, mx, my, mr * (2.1 + p.glow), '#ffed89ef');
  actors.moon(c, mx, my, mr, p.tilt, lit);
  c.save();
  c.translate(bx, by);
  c.scale(-1, 1);
  actors.bird(c, 0, 0, r * 0.64, p.wing, lit);
  c.restore();
  c.save();
  c.translate(u, v);
  c.scale(r * 0.0068, r * 0.0068);
  drum(c);
  c.restore();
  actors.rod(c, u - r * 0.92, v - 0.66 * r, u, v - (0.18 + p.stick) * r, r * 0.57);
  oval(c, u, v - (0.18 + p.stick) * r, r * 0.12, r * 0.12, ink);
  actors.hand(c, hx, hy, p.grip, p.angle, lit);
}

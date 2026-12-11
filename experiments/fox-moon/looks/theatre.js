import { clamp, wind, flame, picture, echoedAt, IMPACT, HANDOFF, REVEAL } from '../sim.js';
import { sprite, oval, line, star, random } from './paper.js';
import { candle, cloth, windowScene } from './room.js';

const tau = 2 * Math.PI;
const ease = x => clamp(x) ** 2 * (3 - 2 * clamp(x));
const mix = (a, b, f) => a + (b - a) * f;
const ink = '#2b141a';
export const radius = (w, h) => Math.min(w * 0.068, h * 0.063);
const rng = random(88);
const motes = Array.from({ length: 54 }, () => [rng(), rng(), rng(), rng()]);

function chalk(c, x, y, r, good, progress, pulse, g) {
  c.save();
  c.translate(x, y);
  const seed = random(55);
  for (let i = 0; i < 6; i++) {
    c.beginPath();
    c.arc((seed() - 0.5) * 3, (seed() - 0.5) * 3, r * (1.3 + 0.055 * seed()), i * 1.1, i * 1.1 + 4.9);
    c.lineWidth = i ? 1 : 4;
    c.strokeStyle = i ? '#fffcd3be' : '#80332477';
    c.stroke();
  }
  c.beginPath();
  c.arc(0, 0, 1.47 * r, -tau / 4, -tau / 4 + tau * progress);
  c.strokeStyle = good ? '#386056' : '#aa371c';
  c.lineWidth = Math.max(2, r * 0.07);
  c.stroke();
  // A stitch at each crest fills in as its picture is earned.
  for (const gust of g.set.gusts) {
    const a = tau * ((gust.peak + 12) / (g.set.third ?? g.set.first) - 0.25);
    const u = 1.47 * r * Math.cos(a), v = 1.47 * r * Math.sin(a);
    const filled = g.t >= gust.peak + 12;
    const won = filled && picture(gust, g.copy?.path ?? g.path);
    const d = Math.max(3, 0.105 * r);
    oval(c, u, v, d, d, '#592224');
    if (won) star(c, u, v, 1.32 * d, '#fffdb0');
    else oval(c, u, v, d * 0.62, d * 0.62, filled ? '#d55431' : '#ffe4a3');
  }
  for (let i = 0; i < 4; i++) {
    c.rotate(tau / 4);
    star(c, 0, -r * 1.52, r * (0.19 + pulse * 0.07), good ? '#38524b' : '#a23922');
  }
  c.restore();
}

function pose({ g, title, reduced }, t, w, h, r) {
  const { phase, set, copy, current } = g;
  const time = reduced ? 0 : t;
  const falling = !title && ['drop', 'practice', 'score', 'echo'].includes(phase);
  const performing = !title && ['ready', 'hold', 'copy'].includes(phase);
  const transfer = title ? 0 : phase === 'handoff' ? ease(g.t / HANDOFF) : copy ? 1 : 0;
  const take = copy || current;
  const frame = performing ? g.t : falling ? take.path.length - 1 : 0;
  const elapsed = falling ? (phase === 'drop' ? g.t : 72) : 0;
  const path = copy ? copy.path : g.path;
  const x = path[frame]?.[3] ?? 0, drift = clamp(x, -4.55, 4.55);
  const marker = w * 0.54, height = (title ? 0.419 : 0.357) * h;
  const mouth = h * (title ? 0.642 : 0.656);
  const air = wind(set, frame), forecast = flame(set, frame);
  const lean = title ? 0.17 * Math.sin(time * 1.8) : forecast / 2.25;
  const since = frame + elapsed - set.first;
  const beat = set.knocks[1] - set.first;
  const tapping = !title && set.step && since > -42 && since < 2 * beat + 42;
  const tap = tapping ? 1 - clamp(Math.abs(since - beat * Math.round(since / beat)) / 15) : 0;
  const echo = !title && phase === 'echo' ? g.t - echoedAt(g) : -1;
  const opening = !title && set.step && (performing || falling) ?
    ease((frame - set.first + 10) / (set.third - set.first)) : 0;
  let jaw = opening * 0.86 + tap * 0.12;
  let mx = marker + drift * r, my = height, scale = 1, reach = 0;
  const missX = d => -1.82 + clamp(d * 0.32, -0.86, 0.86);
  if (title) {
    mx = marker + 0.36 * r * Math.sin(time * 0.9);
    my += 0.12 * r * Math.cos(time * 1.4);
  } else if (phase === 'handoff') {
    const landed = current.caught;
    mx = marker + r * (1 - transfer) * (landed ? 1.6 : missX(current.path.at(-1)[3]));
    my = mix(mouth + r * (landed ? 1.55 : 0.81), height, transfer);
    scale = mix(landed ? 0.43 : 0.77, 1, transfer);
  } else if (falling) {
    const down = clamp(elapsed / IMPACT), bounce = clamp((elapsed - IMPACT) / 38);
    const hit = take.caught;
    const offset = clamp(drift * 0.32, -0.86, 0.86);
    const destX = marker + (hit ? 0.28 : -0.1 + offset) * r;
    mx = mix(mx, destX, down ** 2);
    my = mix(height, mouth - r * (hit ? 0 : 1.58), down ** 2);
    if (hit) {
      scale = 1 - 0.57 * down ** 3;
      mx += ease(bounce) * 1.32 * r;
      my += ease(bounce) * 1.55 * r;
      jaw = mix(jaw, 1, down) * (1 - ease(bounce * 2));
    } else {
      jaw *= 1 - down;
      reach = offset * ease(down) * (1 - ease(bounce));
      mx -= bounce * 1.72 * r;
      my += (bounce * 2.39 - 1.57 * Math.sin(bounce * Math.PI)) * r;
      scale = 1 - 0.23 * bounce;
    }
  }
  return { marker, height, mouth, time, transfer, tap, echo, jaw, mx, my, scale, drift, air,
    lean, performing, falling, elapsed, reach, tapping, since, beat, caught: take?.caught, progress: clamp(frame / (set.third ?? set.first)) };
}

// Distance from cloth z is a fraction of the candle-to-cloth distance.
// Stage positions are authored on the cloth. Each rod is set back along
// its projection ray so its centre stays playable as its depth changes.
export function project(z, flameX, flameY, sourceRadius) {
  const m = 1 / (1 - z);
  return { m, x: (1 - m) * flameX, y: (1 - m) * flameY, blur: (m - 1) * sourceRadius };
}
const depths = { head: 0.11, body: 0.11, tail: 0.18, jaw: 0.11, nell: 0.225, hand: 0.145, moon: 0.045 };

export function theatre(lit) {
  let canvas, c, backdrop, w, h, r, dpr, cx, cy;
  const sprites = new Map();
  function sheet(name, z) {
    const key = name + z;
    if (!sprites.has(key)) {
      const projection = project(z, 0, 0, 40);
      const scale = projection.m * (1 - (lit ? depths[name] : 0));
      const image = sprite(name, Math.max(0.62, r * dpr * scale / 100), projection.blur / scale);
      sprites.set(key, { ...image, scale });
    }
    return sprites.get(key);
  }
  function resize(width = canvas.clientWidth, height = canvas.clientHeight) {
    w = Math.max(1, width);
    h = Math.max(1, height);
    r = radius(w, h);
    dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt((lit ? 1050000 : 1650000) / (w * h)));
    cx = w * 0.54 - Math.min(w * 0.328, 6.5 * r);
    cy = Math.min(0.851 * h - 1.97 * r, 0.68 * h);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    backdrop = document.createElement('canvas');
    backdrop.width = canvas.width;
    backdrop.height = canvas.height;
    const bg = backdrop.getContext('2d');
    bg.scale(dpr, dpr);
    cloth(bg, w, h, r, cx, cy);
    sprites.clear();
    for (const [name, z] of Object.entries(depths)) sheet(name, lit ? z : 0);
    if (lit) for (let i = 1; i <= 6; i++) sheet('moon', depths.moon + i * 0.03);
  }
  function draw(state, t) {
    const { g, reduced, title } = state;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!title && (g.phase === 'window' || g.phase === 'end')) {
      windowScene(c, w, h, g.phase === 'window' ? g.t : REVEAL, reduced, reduced ? 0 : t);
      return 0;
    }
    const p = pose(state, t, w, h, r);
    const { time, marker, mouth, mx, my, jaw, transfer, echo, tap } = p;
    const pulse = reduced ? 0 : 0.5 + 0.5 * Math.sin(3.8 * time);
    const flicker = reduced ? 0 : Math.sin(12 * time) + 0.66 * Math.sin(21 * time);
    const flameX = (p.lean * 0.62 + flicker * 0.056) * r, flameY = r * flicker * 0.06;
    const swell = reduced ? 0 : clamp(Math.abs(p.air) / 4 + Math.abs(p.drift) / 3 + (title ? 0.25 : 0));
    const moonZ = depths.moon + 0.03 * Math.round(6 * swell);
    function shadow(name, x, y, angle = 0, scale = 1, ax = 0, ay = 0) {
      const z = lit ? name === 'moon' ? moonZ : depths[name] : 0;
      const proj = project(z, flameX, flameY, 40);
      const img = sheet(name, z);
      c.save();
      c.translate(x + proj.x, y + proj.y);
      c.scale(scale * r / 100, scale * r / 100);
      c.translate(ax, ay);
      c.rotate(angle);
      const m = lit && name === 'moon' ? (1 - depths.moon) / (1 - depths.moon - 0.18 * swell) : img.scale;
      c.scale(m, m);
      c.drawImage(img.sheet, img.x - ax, img.y - ay, img.w, img.h);
      c.restore();
    }
    c.drawImage(backdrop, 0, 0, w, h);
    c.fillStyle = 'rgba(94,22,12,' + (0.045 + 0.016 * flicker + 0.012 * Math.abs(p.lean)) + ')';
    c.fillRect(0, 0, w, h);
    if (!reduced) for (const [u, v, speed, size] of motes) {
      const x = u * w + r * (0.4 * Math.sin(time * speed * 0.55 + v * 5) + 0.35 * p.air * size);
      const y = h * (1 - (v + time * (speed + 0.25) * 0.021) % 1);
      oval(c, x, y, 0.6 + size, 0.7 + size, '#ffffce96');
    }
    if (p.performing) chalk(c, marker, p.height, r, Math.abs(p.drift) <= 0.85, p.progress, pulse, g);
    candle(c, cx, cy, r, p.lean, time, reduced);
    // The moon rod slides out of the hinge on release. Nell's sleeve
    // crosses from the fox rod to that hinge during the handoff.
    const gripX = marker + r * 0.16 + transfer * 0.26 * r;
    const gripY = 0.81 * h;
    if (!p.falling || p.elapsed < IMPACT) {
      const leave = clamp(p.elapsed / IMPACT);
      const end = mx + (gripX - mx) * (h - my) / (gripY - my);
      line(c, mix(mx, end, leave), mix(my, h, leave), end, h, '#422325', Math.max(3, r * 0.104));
      line(c, mix(mx, end, leave) + 1, mix(my, h, leave), end + 1, h, '#95502d', 0.85);
    }
    const fx = marker + p.reach * r;
    const foxX = fx + 1.8 * r;
    const foxY = mouth + 1.7 * r;
    line(c, foxX, foxY, foxX + r * 0.75, h, ink, r * 0.13);
    const rock = reduced ? 0 : 0.038 * Math.sin(time * 1.8);
    const head = rock - 0.21 + jaw * 0.54 + 0.048 * p.drift * (1 - clamp(p.elapsed / IMPACT)) - tap * 0.1;
    shadow('tail', fx, mouth, rock * 2, 1, 243, 254);
    shadow('body', fx, mouth);
    shadow('jaw', fx, mouth, head - jaw * 1.44, 1, 86, 56);
    shadow('head', fx, mouth, head, 1, 86, 56);
    const edge = w - Math.min(0.35 * r, w * 0.026);
    const faceY = h * 0.527 + rock * r;
    const childScale = Math.min(1.84, w / r * 0.077);
    if (p.tapping) {
      // Free fist meets the underside of the table on the sound frame.
      const rise = reduced ? 1 : ease(Math.min(p.since + 42, 2 * p.beat + 42 - p.since) / 24);
      const kx = Math.min(edge - r * 1.35, w - 84);
      const ky = mix(faceY + r, h * 0.06 + r * (0.33 + (1 - tap) * 0.83), rise);
      line(c, edge + r * 0.3, faceY + 2.2 * r, kx + r * 0.54, ky + r * 1.2, '#381721', r * 0.53);
      shadow('hand', kx, ky, 1.18, 0.88);
      if (tap > 0.5) star(c, kx - 0.48 * r, ky, r * 0.27, '#ffe6a3');
    }
    line(c, edge + r * 0.48, faceY + childScale * 2 * r, edge, h, '#180f16', childScale * r * 1.65);
    shadow('nell', edge, faceY, rock * 0.48, childScale);
    const handX = mix(foxX + r * 0.15, gripX, transfer);
    line(c, edge + r, gripY + r * 0.55, handX + r * 0.75, gripY, '#211219', r * 0.45);
    shadow('hand', handX, gripY - Math.sin(Math.PI * transfer) * r * 0.15, 0.09);
    if (p.performing && g.step && g.t >= g.set.first - 90) {
      // Count the knocks in light, even with sound off.
      const offset = g.t - g.set.first;
      const interval = g.set.knocks[1] - g.set.first;
      for (let i = 0; i < 3; i++) {
        const delta = offset - i * interval, x = marker + (i - 1) * 0.91 * r;
        const y = p.height + 2.13 * r;
        oval(c, x, y, 0.29 * r, 0.29 * r, '#69221c');
        oval(c, x, y, 0.22 * r, 0.22 * r, delta >= 0 ? '#fff7bf' : '#c17a44');
        if (delta >= 0) star(c, x, y, r * 0.18, '#673328');
        if (!reduced && delta >= 0 && delta < 18) {
          c.beginPath();
          c.arc(x, y, r * (0.32 + delta * 0.024), 0, tau);
          c.strokeStyle = '#ffffd5';
          c.lineWidth = 2;
          c.stroke();
        }
      }
    }
    const glow = !p.falling || p.caught || echo >= 0;
    if (glow) {
      const halo = c.createRadialGradient(mx, my, 0, mx, my, 2.05 * r);
      halo.addColorStop(0, echo >= 0 ? '#fffecb' : '#fffbc283');
      halo.addColorStop(1, '#ffd57400');
      oval(c, mx, my, 2.1 * r, 2.1 * r, halo);
    }
    const kick = echo >= 0 ? 1 - clamp(echo / 30) : 0;
    // As the jaw shuts, only the light inside the fox shows through.
    const swallowed = p.caught && p.falling ? ease((p.elapsed - IMPACT - 4) / 20) : 0;
    if (swallowed) {
      oval(c, mx, my, r * 0.28, r * 0.28, '#ffce77');
      star(c, mx, my, r * (0.22 + 0.33 * kick), '#fffaab');
    }
    if (swallowed < 1) {
      c.globalAlpha = 1 - swallowed;
      shadow('moon', mx, my, 0.14 * p.drift + rock, p.scale + (reduced ? 0 : kick * 0.16));
      c.globalAlpha = 1;
    }
    if (echo >= 0 || (p.falling && p.elapsed >= IMPACT && p.elapsed < IMPACT + 18)) {
      for (let j = 0; j < 9; j++) {
        const a = j * tau / 9, d = (p.scale + 0.27 + 0.52 * (reduced ? 0 : 1 - kick)) * r;
        star(c, mx + Math.cos(a) * d, my + Math.sin(a) * d, r * (0.09 + kick * 0.13), '#fff7ab', a);
      }
    }
    return reduced ? 0 : 0.24 + Math.abs(p.air) * 0.38;
  }
  return {
    init(target) { canvas = target; c = canvas.getContext('2d', { alpha: false }); },
    draw, resize,
    dispose() { sprites.clear(); backdrop = c = canvas = null; }
  };
}

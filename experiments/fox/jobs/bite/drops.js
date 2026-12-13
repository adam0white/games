// Normalized cloth coordinates, 60 Hz. A drop is one continuous pull on
// the bird's thread. Its length sets the depth where the paper comes free.
import { mulberry32 } from '../../../kit/seed.js';
import { grade, toward } from '../../../kit/curve.js';

export const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
export const smooth = v => clamp(v) ** 2 * (3 - 2 * clamp(v));
export const round = v => Math.round(v * 10000) / 10000 || 0;
export const HOME = { x: 0.5, y: 0.64 };
export const LEAD = 45;
export const STROKE = 27;
export const linedUp = (d, hand) =>
  Math.abs(hand.x - d.x) <= .07 && Math.abs(hand.y - d.y) <= .08;
export const length = { learn: 3, trick: 3, take: 30, production: 19 };

export function sets(seed = 12, n = 1, venue = 'kitchen') {
  const level = n >= 25 ? 2 : n >= 6 ? 1 : 0;
  return {
    seed, n, venue,
    motion: ['fixed', 'slide', 'reverse'][level],
    crossing: ['direct', 'bow', 'switchback'][level],
    cue: ['single', 'double', 'fragments'][level],
    rail: [0.8, 0.714, 0.646][level],
    narrow: venue === 'loft' ? 0.84 : 1,
    drift: venue === 'square' ? 1.15 : 1,
    tolerance: Math.round(toward(46, 26, grade(n - 1, 14))),
  };
}

// Phrases of five. The fox reaches across, back and finally meets the bird
// at the centre of the tent. Only the last paper moon stays in her cheek.
const beats = [
  -2, 1, -1, 2, -2,  1, 2, -2, 1, -1,  2, -1, -2, 2, -1,
  -2, 2, 1, -2, 1,  -1, 2, -2, -1, 2,  -2, 1, -1, 2, 0,
];
const weights = [
  1, 1, 2, 1, 2,  1, 2, 3, 2, 1,  2, 3, 1, 2, 3,
  1, 2, 3, 3, 1,  2, 3, 1, 3, 2,  3, 1, 3, 2, 3,
];

export function script({ mode, seed, set, pace, inherit, arranged }) {
  const prod = mode === 'production', learn = mode === 'learn';
  const phrase=mode==='take' && arranged;
  const count = phrase?15:length[mode], easy = pace === 'gentler' || learn;
  const rng = mulberry32(seed ^ Math.imul(127, set.n));
  const anchors = [], drops = [];
  let start = 0;
  for (let i = 0; i < count; i++) {
    const final = i === count - 1;
    const side = prod ? (i % 2 ? 1 : -1) * (rng() < 0.16 ? -1 : 1) : Math.sign(beats[i]) || 1;
    const weight = prod ? 1 + Math.floor(rng() * 3) : mode === 'take' ? weights[i] : i + 1;
    const wind = set.crossing === 'bow' ? 0.081 : set.crossing === 'switchback' ? 0.112 : 0;
    const width = (0.7 + 0.3 * inherit.swing) * set.narrow;
    const x = phrase && final ? .5 : round(0.5 + width * (prod ? side * (0.105 + rng() * 0.145) : beats[i] * 0.11));
    const drift = (learn && !i ? 0 : (0.1 + rng() * 0.11) * inherit.swing * set.drift);
    const direction = x > 0.58 ? 1 : x < 0.42 ? -1 : rng() < 0.5 ? -1 : 1;
    const from = round(clamp(x - direction * drift, 0.17, 0.83));
    const high = Math.floor(rng() * 3);
    const top = [0.286, 0.235, 0.185][high];
    const y = round(0.456 + 0.022 * rng());
    const speed = round([0, 0.0026, 0.00345, 0.0043][weight] * (easy ? 0.83 : 1));
    const contactY = round(y + speed * STROKE);
    const flight = Math.round((120 + 13 * high - 9 * (weight - 1)) * (easy ? 1.18 : 1));
    const release = Math.round((prod ? 189 : 75) + 16 * rng() + inherit.release);
    const hit = release + flight;
    const close = hit + (easy ? 52 : 42) - 5 * (weight - 1);
    const end = close + 64;
    const d = {
      i, start, final, high, weight, from, top, x, y, contactY, speed, release, hit, close, end,
      lead: easy ? 54 : LEAD, direction, wind: wind * direction, rail: set.rail, motion: set.motion, cue: set.cue,
      tolerance: set.tolerance + (easy ? 10 : 0),
      width: (easy ? 0.113 : 0.09) * set.narrow,
      span: prod ? 0.0058 : 0.015,
    };
    if(phrase) {
      // First track the falling light. Later the second reflection peels
      // away. In the last phrase the bird doubles back before release.
      d.figure=['plain','plain','glide','glide','plain','twin','glide','twin',
        'feint','plain','feint','glide','twin','feint','twin'][i];
      if(d.figure!=='plain'){
        d.wind=(d.figure==='feint'?-.19:.09)*direction;
        d.motion=d.figure==='feint'?'reverse':'slide';
      }
    }
    drops.push(d);
    for (const [name, tick] of [['start', 0], ['drop', release], ['catch', hit], ['close', close]]) {
      anchors.push({ name: name + i, tick: start + tick });
    }
    start += end;
  }
  return { drops, anchors, ticks: start };
}

// The moving board acts on the fox, independently of the bird's crossing.
// It meets both stops at rest, so a catch never teleports to the next board.
export function slide(d, t) {
  if (d.motion === 'fixed') return 0;
  const u = clamp(t / (d.figure ? d.hit-52 : d.hit + 24));
  const wave = d.motion === 'reverse' ? Math.sin(2 * Math.PI * u) : 1;
  return round(0.118 * d.direction * Math.sin(Math.PI * u) ** 2 * wave);
}

export function falling(d, t, out={}) {
  const duration = d.hit - d.release;
  const u = clamp((t - d.release) / duration);
  // Hermite arc. At the mouth the horizontal speed is zero and the
  // vertical speed is the weight-specific speed measured by the judge.
  const bend = d.motion === 'reverse' ? Math.sin(2 * Math.PI * u) : 1;
  const x = d.from + (d.x - d.from) * smooth(u) + d.wind * Math.sin(Math.PI * u) ** 2 * bend;
  const y = d.top + (d.contactY - d.top) * smooth(u) + duration * d.speed * u * u * (u - 1);
  out.x=x;out.y=y;return out;
}

export function target(d, t, out={}) {
  const k = t - d.hit;
  const rise = k <= 0 ? Math.max(0, STROKE + k) : STROKE + 18 * (1 - (1 - clamp(k / 36)) ** 2);
  // The jaw must visit this mark before dropping to the final one.
  const arc=d.figure==='twin'?-.21:d.figure==='feint'?-.18:d.figure==='glide'?.145:0;
  const shift=arc*d.direction*(1-smooth((t-79)/58))*(d.figure==='feint'?smooth((t-25)/47):1);
  out.x=d.x+shift;out.y=Math.min(d.rail,d.y+d.speed*rise);return out;
}

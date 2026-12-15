// Distances along the street are measured in the spacing of an even row.
// Time is in 60 Hz ticks throughout, including the keepers' response.
import { mulberry32 } from '../../../kit/seed.js';
import { grade, toward } from '../../../kit/curve.js';
import { airFrom, summary, swingFrom } from '../../take.js';

export const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
export const round = (x) => Math.round(x * 10000) / 10000 || 0;
export const smooth = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));
const number = (x, alt) => (Number.isFinite(x) ? x : alt);

function read(x, id) {
  if (!x || (x.job && x.job !== id)) return {};
  if (x.v === undefined) return x;
  try {
    return summary(x);
  } catch {
    return {};
  }
}

export function conditions(inherit, previous = {}) {
  const moon = airFrom(read(inherit?.moon, 'moon'));
  const bird = read(inherit?.bird, 'bird');
  const bite = read(inherit?.bite, 'bite');
  const lamp = read(inherit?.lamp, 'lamp');
  const call = read(inherit?.call, 'call');
  return {
    swing: !inherit?.bird && previous.swing ? previous.swing : swingFrom(bird),
    reach: Math.round(clamp(number(bite.reach, previous.reach ?? -24), -65, 65)) || 0,
    wobble: !inherit?.moon ? (previous.wobble ?? 0) : round(moon.amplitude),
    hz: !inherit?.moon ? (previous.hz ?? 0.33) : round(moon.hz),
    side: round(clamp(number(lamp.side, previous.side ?? 0), -0.5, 0.5)),
    distance: round(clamp(number(lamp.distance, previous.distance ?? 0.5))),
    shake: round(clamp(number(lamp.shake, previous.shake ?? 0))),
    hasCall: Number.isFinite(call.offset) || Number.isFinite(call.delay) || previous.hasCall === true,
    delay: Math.round(clamp(number(call.delay, number(call.offset, previous.delay ?? 0)), -12, 18)) || 0,
  };
}
export function sets(seed = 12, n = 1, venue = 'kitchen') {
  const j = n >= 25 ? 2 : n >= 6 ? 1 : 0;
  const d = grade(n - 1, 14);
  return {
    seed,
    n,
    venue,
    motion: ['steady', 'brake-turn', 'sprint-coast'][j],
    crossing: ['row', 'dogleg', 'open-square'][j],
    cue: ['paired', 'inside-outside', 'relay'][j],
    squares: Math.round(toward(9, 17, d)),
    stride: Math.round(toward(326, 218, grade(n - 1, 11))),
  };
}

// Two movable lamps between fixed ends. Minimum separation is 51 px
// at 320 wide. Repeating the layout lets a player learn its long gap.
export const even = [100, 367, 633, 900];
export function move(lamps, i, x) {
  const copy = lamps.slice();
  copy[i] = clamp(
    Math.round(x * 1000),
    Math.max(lamps[i - 1] + 160, lamps[i + 1] - 374),
    Math.min(lamps[i + 1] - 160, lamps[i - 1] + 374)
  );
  return copy;
}
export const distances = (lamps) => lamps.slice(1).map((x, i) => round(((x - lamps[i]) * 3) / 800));
export const bonus = (d) => round(1 + 3 * Math.max(0, d - 1.01) ** 2);

function terrain(mode, i, set, rng) {
  if (mode === 'learn') return ['near', 'long', 'corner', 'crossing', 'near'][i];
  if (mode === 'trick') return 'crossing';
  if (mode === 'take') {
    if(set.varied) return i===(set.short?14:33)?'crossing':
      ['near','long','near','corner','crossing','long','corner','near','crossing','long','corner'][i%11];
    if (i < 4) return 'near';
    if (i < 10) return i % 3 ? 'long' : 'near';
    if (i < 18) return i % 3 === 1 ? 'corner' : 'near';
    if (i === 33 || i % 5 === 3) return 'crossing';
    return ['long', 'near', 'corner'][Math.floor(3 * rng())];
  }
  // Four crossings over three lamp intervals. Each interval gets all four.
  if (set.varied) return ['near','long','corner','crossing'][i%4];
  if (set.crossing === 'row') return 'near';
  if (set.crossing === 'dogleg') return i % 3 === 1 ? 'corner' : 'near';
  return ['corner', 'crossing', 'corner', 'near', 'corner', 'crossing'][i % 6];
}
export function route({ mode, set, pace, air, lamps }, count) {
  const learn = mode === 'learn',
    prod = mode === 'production';
  const rng = mulberry32(set.seed ^ Math.imul(set.n, 2339));
  const gaps = distances(lamps);
  const length = count ?? { learn: 5, trick: 1, take: set.short?15:34, production: set.squares * 3 }[mode];
  const gentle = pace === 'gentler' || learn;
  const anchors = [{ name: 'start', tick: 0 }];
  const legs = [];
  let start = 0,
    at = 0;
  for (let i = 0; i < length; i++) {
    const kind = terrain(mode, i, set, rng);
    const turn = kind === 'corner' ? (i % 2 ? 1 : -1) : 0;
    const open = kind === 'crossing';
    const d = prod
      ? gaps[i % 3]
      : round({ near: 0.78, long: 1.08, corner: 0.91, crossing: 1.2 }[kind] + rng() * 0.16);
    // Speed varies within the span. A turn brakes on entry. An open
    // crossing at the last tier is a sprint with a long coast.
    const bend =
      set.motion === 'brake-turn'
        ? 0.9 * turn
        : set.motion === 'sprint-coast'
          ? open
            ? -1.6
            : 1.1
          : 0.48 * turn;
    const gait = 1 + air.reach / 720 + (air.swing - 1) * 0.12;
    const road = set.venue === 'square' ? 1.04 : set.venue === 'loft' ? 0.95 : 1;
    const speed = set.stride * gait * road;
    const span = Math.round(
      clamp((speed * (0.41 + 0.59 * d) + 44 * (rng() - 0.5)) * (gentle ? 1.14 : 1), 213, 445)
    );
    const seam = Math.round(span * (0.5 + turn * 0.081 + (rng() - 0.5) * 0.086));
    const gust = Math.round(
      air.shake * Math.cos(i * 3.8) * 7 + air.wobble * Math.sin(((start + seam) * air.hz * Math.PI) / 30) * 10
    );
    const answer =
      set.cue === 'relay'
        ? [12, -7, 4, 16][i % 4]
        : set.cue === 'inside-outside'
          ? 10 * turn
          : prod
            ? i % 2
              ? 11
              : -11
            : 0;
    // The beam takes longer to swing out to a far wall. Only the
    // common reach of the two lamps can carry a mistimed exchange.
    const rise = Math.round(
      clamp(41 + (d - 0.8) * 40 + (turn ? 9 : open ? 14 : 0) + air.delay + gust + answer, 24, seam - 49)
    );
    const margin = Math.round(
      clamp(
        38 +
          (air.distance - 0.5) * 12 -
          (d - 0.8) * 51 -
          (turn ? 9 : open ? 4 : 0) +
          (gentle ? 11 : 0) -
          Math.abs(gust) * 0.4,
        7,
        51
      )
    );
    const press = seam - rise;
    const name = 'gap' + (i + 1);
    anchors.push({ name, tick: start + seam });
    legs.push({
      i,
      name,
      start,
      at,
      d,
      kind,
      turn,
      open,
      span,
      bend,
      seam,
      press,
      rise,
      margin,
      square: prod && i % 3 === 2,
      // Keep the route length. A turn or an open crossing adds work.
      pay: prod && set.varied ? round(bonus(d)*{near:1,long:1.04,corner:1.09,crossing:1.14}[kind]) : bonus(d),
    });
    at = round(at + d);
    start += span;
  }
  anchors.push({ name: 'finish', tick: start });
  return { legs, anchors, ticks: start };
}

// A normalized cubic with a nonzero speed at both ends.
export function travel(f, t) {
  const u = clamp(t / f.span);
  return u + f.bend * u * (1 - u) * (0.5 - u);
}
export const lampY = (f) => 0.735 - 0.073 * (f.turn || 0) - (f.open ? 0.05 : 0);
export const scale = 0.425;
export function camera(f, t) {
  const u = travel(f, t);
  // Pan fastest between transfers. A hand has a nearly still target
  // while the fox crosses the seam.
  return f.at + f.d * (u + 0.124 * Math.sin(2 * Math.PI * u));
}
export const screenX = (at, cam) => 0.43 + scale * (at - cam);
export function target(f, t, out={}) {
  out.x=Math.min(0.864, screenX(f.at+f.d,camera(f,t)));
  out.y=lampY(f);return out;
}

export const runButton = { x: 0.5, y: 0.867 };
export function currentLamp(g) {
  const x = screenX(g.f.at, camera(g.f, g.t));
  return { x: clamp(x, 0.1, 0.9), y: g.prev ? lampY(g.prev) : 0.735 };
}
export function primary(g) {
  if (g.phase === 'place') return runButton;
  if ((g.phase === 'ready' || g.bank) && !g.grip) return currentLamp(g);
  return g.target;
}

// CSS-independent stage coordinates. Times and all inherited offsets are 60 Hz ticks.
import { grade, toward } from '../../../kit/curve.js';
import { mulberry32 } from '../../../kit/seed.js';
import { airFrom, summary } from '../../take.js';

export const clamp = (n, a = 0, b = 1) => Math.min(b, Math.max(a, n));
export const round = (n) => Math.round(n * 10000) / 10000 || 0;
export const dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
export function mix(p,q,t,out={}){
  out.x=p.x+(q.x-p.x)*t;
  out.y=p.y+(q.y-p.y)*t;
  return out;
}
export const tau = Math.PI * 2;
const safe = (n, alt) => (Number.isFinite(n) ? n : alt);

function read(src, id) {
  if (!src || (src.job && src.job !== id && !(id === 'towns' && src.job === 'everywhere'))) return {};
  if (src.v === undefined) return src;
  try {
    return summary(src);
  } catch {
    return {};
  }
}
export function conditions(inherit = {}, old = {}) {
  const m = inherit.moon ? airFrom(read(inherit.moon, 'moon')) : old;
  const b = read(inherit.bird, 'bird');
  const s = read(inherit.street, 'street');
  const a = read(inherit.answer, 'answer');
  // Answer records a pause per section. Its range is the delay between
  // the first and last section to respond, in ticks.
  const pauses = Array.from({ length: 8 }, (_, i) => a['pause' + i]).filter(Number.isFinite);
  const spread = pauses.length ? Math.max(...pauses) - Math.min(...pauses) : (old.spread ?? 0);
  const t = read(inherit.towns ?? inherit.everywhere, 'towns');
  return {
    amplitude: clamp(safe(m.amplitude, 0)),
    bias: clamp(safe(m.bias, 0), -1, 1),
    hz: clamp(safe(m.hz, 0.33), 0.08, 1.4),
    offsets: Array.from({ length: 4 }, (_, i) => Math.round(clamp(safe(m.offsets?.[i], 0), -18, 18)) || 0),
    tempo: clamp(safe(b.tempo, old.tempo ?? 0.36)),
    overlap: clamp(safe(s.overlap, Number.isFinite(s.hold) ? s.hold / 120 : (old.overlap ?? 0.32))),
    spread: clamp(safe(a.spread, spread), 0, 60),
    x: clamp(safe(t.exitX ?? t.x, old.x ?? 0.22), 0.13, 0.87),
    y: clamp(safe(t.exitY ?? t.y, old.y ?? 0.38), 0.22, 0.65),
    speed: clamp(safe(t.exitSpeed ?? t.speed, old.speed ?? 0.12), 0.02, 0.65),
  };
}

export function sets(seed = 12, n = 1, venue = 'kitchen') {
  const kind = n >= 25 ? 2 : n >= 6 ? 1 : 0;
  const d = grade(n - 1, 13);
  return {
    seed,
    n,
    venue,
    motion: ['even', 'surge', 'ebb-flow'][kind],
    crossing: ['quays', 'zigzag', 'inward-loops'][kind],
    cue: ['even', 'long-short', 'syncopated'][kind],
    span: Math.round(toward(158, 129, d)),
    turns: Math.round(toward(12, 17, d)),
    drift: round(toward(0.123, 0.165, d)),
  };
}

// Each point is a required picture. A crossing then a tightening curl.
// The mirrored shore keeps the entrance on the last town's side.
function harbour(air, set, rand, short) {
  const side = air.x > 0.5 ? -1 : 1;
  const centre = { x: 0.5 + 0.055 * side, y: 0.433 };
  const across = { x: centre.x + 0.287 * side, y: 0.49 };
  const start = { x: air.x, y: air.y };
  const points = [start];
  const bend = 0.13 + 0.045 * rand();
  const way = set.crossing === 'quays' ? 1 : -1;
  const steps = short ? 2 : 6;
  for (let i = 1; i <= steps; i++) {
    const u = i / 6;
    // A town can leave the nose almost halfway across the water.
    // Round the near pier first so the next grip is still a real move.
    if (Math.abs(across.x - start.x) < 0.48 && i < 6) {
      const mid = start.x - 0.105 * side;
      const x = mid + (across.x - mid) * [0, 0, 0.085, 0.34, 0.625, 0.86][i];
      const y = i === 1 ? 0.55 * start.y + 0.184 : [0.0, 0.0, 0.64, 0.69, 0.655, 0.59][i];
      points.push({ x, y: way === 1 ? y : 0.89 - y });
      continue;
    }
    const p = mix(start, across, u);
    p.y = clamp(p.y + way * bend * Math.sin(Math.PI * u) + 0.038 * Math.sin(4 * Math.PI * u), 0.205, 0.69);
    points.push(p);
  }
  if (!short) {
    for (let i = 1; i <= 13; i++) {
      const u = i / 13;
      const angle = 0.23 - (1.5 * Math.PI + 0.23) * u;
      const radius = 0.286 - 0.146 * u ** 2;
      points.push({
        x: centre.x + side * radius * Math.cos(angle),
        y: centre.y + 0.82 * radius * Math.sin(angle),
      });
    }
  }
  return { points, centre };
}
function square(air, set, rand) {
  const side = air.x > 0.5 ? -1 : 1;
  const centre = { x: 0.5, y: 0.438 };
  const corners = [
    [-0.29, -0.219],
    [0.29, -0.219],
    [0.29, 0.219],
    [-0.29, 0.219],
  ];
  const corner = (i) => {
    const [x, y] = corners[i % 4];
    return { x: 0.5 + side * x, y: centre.y + y };
  };
  const points = [corner(0)];
  for (let j = 0; j < set.turns; j++) {
    const from = corner(j),
      to = corner(j + 1);
    const depth = 0.16 + 0.1 * rand();
    for (let k = 1; k <= 4; k++) {
      let p = mix(from, to, k / 4);
      if (k !== 4) {
        if (set.crossing === 'zigzag') p = mix(p, centre, k === 2 ? -0.1 : depth);
        if (set.crossing === 'inward-loops') {
          p = mix(from, to, [0, 0.46, 0.35, 0.72][k]);
          p = mix(p, centre, [0, -0.04, 0.48, depth][k]);
        }
        if (set.crossing === 'quays') p = mix(p, centre, depth * 0.42 * Math.sin((k * Math.PI) / 4));
      }
      points.push(p);
    }
  }
  return { points, centre };
}

export function route({ mode, seed, air, pace, set }) {
  const rand = mulberry32(seed ^ Math.imul(set.n, 137));
  const prod = mode === 'production',
    learn = mode === 'learn';
  const { points, centre } = prod ? square(air, set, rand) : harbour(air, set, rand, mode !== 'take');
  if (learn) {
    points.length = 1;
    points.push({ x: air.x + (air.x > 0.5 ? -0.22 : 0.22), y: air.y > 0.45 ? air.y - 0.12 : air.y + 0.12 });
  }
  const anchors = [{ name: 'start', tick: 0 }];
  let tick = 0;
  const legs = points.slice(1).map((to, i) => {
    const from = points[i];
    const variation =
      set.motion === 'even'
        ? 0
        : set.motion === 'surge'
          ? [15, -16, 9, -8][i % 4]
          : [14, -10, -16, 12][i % 4];
    const span = Math.round(
      (set.span + variation + (rand() - 0.5) * 12) *
        (pace === 'gentler' ? 1.12 : 1) *
        (set.venue === 'square' ? 1.04 : set.venue === 'loft' ? 0.96 : 1)
    );
    const meet = Math.round(span * 0.49);
    const name = 'light' + (1 + i);
    if (i) anchors.push({ name: 'move' + (i + 1), tick });
    anchors.push({ name, tick: tick + meet });
    tick += span;
    return { name, from, to, span, meet, length: dist(from, to) };
  });
  const rhythm =
    set.cue === 'even' ? [42, 111, 180] : set.cue === 'long-short' ? [37, 123, 171] : [42, 82, 159];
  const flashes = learn ? [21, 60, 99] : rhythm.map((k, i) => k + Math.round(0.6 * air.offsets[i]));
  anchors.push({ name: 'count', tick });
  flashes.forEach((k, i) => anchors.push({ name: 'flash' + (i + 1), tick: tick + k }));
  return { centre, legs, points, anchors, flashes };
}
export function lightAt(leg, tick, motion, out) {
  const u = clamp(tick / leg.meet);
  const wave = Math.sin(u * tau) / tau;
  const t = motion === 'even' ? u : motion === 'surge' ? u - 0.72 * wave : u + 0.67 * wave;
  return mix(leg.from, leg.to, t, out);
}
export const choice = (i) => ({ x: 0.2 + i * 0.2, y: 0.54 });
export const splitButton = { x: 0.5, y: 0.725 };
export const primary = (g) =>
  g.resume ? g.hand : g.phase === 'turn' ? choice(g.worst) : g.phase === 'ready' ? g.head : g.target;

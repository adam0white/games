// Keep short, event-centred sections of the original performances. The
// helper at the loom can thus still play after a source slot is recycled.
import { summary, airFrom, releaseFrom, swingFrom } from '../../take.js';
import { replay as moonReplay } from '../moon/rules.js';
import { replay as birdReplay } from '../bird/rules.js';
import { replay as biteReplay } from '../bite/rules.js';

export const clamp = (n, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n));
export const round = (n) => Math.round(n * 10000) / 10000 || 0;
export const mix = (x, y, u) => x + (y - x) * u;
export const ease = (u) => clamp(u) ** 2 * (3 - 2 * clamp(u));
const safe = (n, fallback) => (Number.isFinite(n) ? n : fallback);

// A saved position is a 60 Hz sample. Interpolate only between neighbours
// when a new beat changes the timing. The first coordinate is relative
// to the previous game's mark, not a new performance of the motion.
function moonFilm(take, m) {
  const { copy } = moonReplay(take, undefined, { original: true }).view();
  return { drift: m.marks.drift.tick, path: copy.path.map((p) => round(p[3])) };
}
function birdFrame(g) {
  return [round(g.bird - g.moon), round(g.height - g.rise), round(g.rod - g.bird)];
}
function biteFrame(g) {
  return [round(g.head.x - g.d.x), round(g.head.y), round(g.moon.x - g.d.x), round(g.moon.y)];
}
function clips(sim, bird) {
  // The first meeting, the fourth (answer) beat and the final meeting.
  const scenes = [];
  let clip;
  for (let i = 0; i <= 36000; i++) {
    const g = sim.view();
    const j = bird ? g.i : g.index;
    if (j === 0 || j === 3 || j === g.count - 1) {
      if (!g.t) {
        clip = {
          mark: bird ? g.f.beat : g.d.hit,
          dir: bird ? g.f.sign : g.d.x <= 0.5 ? 1 : -1,
          action: -1,
          path: [],
        };
        scenes.push(clip);
      }
      if (bird ? g.struck : g.lift !== null) {
        if (clip.action === -1) clip.action = bird ? g.t : g.lift;
      }
      clip.path.push(bird ? birdFrame(g) : biteFrame(g));
    }
    if (sim.done()) break;
    sim.step();
  }
  if (scenes.length !== 3) throw Error('Missing performance');
  return scenes;
}

export function helpers(inherit = {}) {
  function read(id, film) {
    const t = inherit?.[id];
    if (t?.v === undefined) return [t ?? {}, null];
    try {
      const m = summary(t);
      if (m.job === id) return [m, film(t, m)];
    } catch {
      // Old or damaged source. Only this one actor needs a rehearsal.
    }
    return [{}, null];
  }
  const [m, moon] = read('moon', moonFilm);
  const [b, bird] = read('bird', (t) => clips(birdReplay(t), true));
  const [f, bite] = read('bite', (t) => clips(biteReplay(t), false));
  const air = airFrom(m);
  return {
    moon,
    bird,
    bite,
    amplitude: air.amplitude,
    bias: air.bias,
    hz: air.hz,
    release: releaseFrom(m),
    swing: swingFrom(b),
    give: clamp(safe(f.give, 0.13), -0.5, 0.5),
    side: clamp(safe(f.side, 0), -0.8, 0.8),
  };
}

export function validHelpers(h) {
  const range = (n, lo, hi) => Number.isFinite(n) && n >= lo && n <= hi;
  const samples = (p, cols) =>
    Array.isArray(p) &&
    p.length &&
    p.length <= 36001 &&
    p.every((row) =>
      cols
        ? Array.isArray(row) && row.length === cols && row.every((x) => range(x, -3, 3))
        : range(row, -20, 20)
    );
  const intact = (a, cols) =>
    a === null ||
    (Array.isArray(a) &&
      a.length === 3 &&
      a.every(
        (c) =>
          samples(c?.path, cols) &&
          [-1, 1].includes(c.dir) &&
          Number.isInteger(c.mark) &&
          range(c.mark, 1, c.path.length - 1) &&
          Number.isInteger(c.action) &&
          range(c.action, -1, c.path.length - 1)
      ));
  return (
    h &&
    range(h.amplitude, 0, 1) &&
    range(h.bias, -1, 1) &&
    range(h.hz, 0.08, 1.4) &&
    range(h.swing, 0.6, 1.55) &&
    range(h.give, -0.5, 0.5) &&
    range(h.side, -0.8, 0.8) &&
    Number.isInteger(h.release) &&
    Math.abs(h.release) <= 24 &&
    (h.moon === null ||
      (samples(h.moon?.path, 0) &&
        Number.isInteger(h.moon.drift) &&
        range(h.moon.drift, 0, h.moon.path.length - 1))) &&
    intact(h.bird, 3) &&
    intact(h.bite, 4)
  );
}

export function drift(h, t) {
  if (!h.moon) return h.bias + h.amplitude * Math.sin((t * h.hz * Math.PI) / 30);
  const path = h.moon.path;
  const i = clamp(t, 0, path.length - 1);
  return mix(path[Math.floor(i)], path[Math.ceil(i)], i % 1);
}

function sample(c, dt) {
  const i = clamp(c.mark + dt, 0, c.path.length - 1);
  return c.path[Math.floor(i)].map((x, j) => mix(x, c.path[Math.ceil(i)][j], i % 1));
}

export function flight(h, i, t) {
  const c = h.bird?.[i];
  const dir = c?.dir ?? (i === 1 ? -1 : 1);
  const u = ease(0.5 + t / 220);
  const [x, y, thread] = c
    ? sample(c, t)
    : [
        dir * (u - 0.5) * 0.42 * h.swing,
        0.57 - 0.034 * Math.sin(Math.PI * u),
        dir * 0.11 * Math.cos(u * Math.PI),
      ];
  const offset = c ? (c.action < 0 ? 999 : c.action - c.mark) : 0;
  const peck = t < offset ? 0 : 1 - ease((t - offset) / 19);
  return { dir, x, y, thread, peck };
}

export function catchPose(h, i, t) {
  const c = h.bite?.[i];
  const dir = c?.dir ?? (i === 1 ? -1 : 1);
  const [x, y, mx, my] = c
    ? sample(c, t)
    : [
        h.side,
        0.48 + h.give * ease((t + 30) / 60),
        dir * 0.17 * (1 - ease((t + 140) / 140)),
        0.22 + 0.33 * ease((t + 140) / 140),
      ];
  const close = c ? (c.action < 0 ? 999 : c.action - c.mark) : 37;
  return { x, y, mx, my, dir, shut: ease((t - close) / 15) };
}

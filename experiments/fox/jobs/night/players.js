import { choice, primary, splitButton } from './course.js';
import { mulberry32 } from '../../../kit/seed.js';

// The novice follows the moving light through a queue of old observations.
// A held target has one fixed aim error, not fresh jitter on every frame.
export function player(delay = 0, noise = 0, lift = delay, plan = 'correct', opts = {}) {
  const hands = new WeakMap();
  return (sim) => {
    const g = sim.view();
    if (!hands.has(sim)) hands.set(sim, { queue: [], n: 0, rand: mulberry32(opts.seed ?? 5821) });
    const h = hands.get(sim);
    if (g.blocked || g.reason) return { down: false };
    if (g.phase === 'turn') {
      if (plan === 'bank' || g.turn === opts.bank) return { key: 'bank' };
      return { down: true, ...(plan === 'split' ? splitButton : choice(plan === 'neglect' ? 0 : g.worst)) };
    }
    if (g.phase === 'ready' || g.resume) {
      if (h.down) {
        h.down = false;
        return { down: false };
      }
      h.queue.length = 0;
      h.index = -1;
      h.down = true;
      return { down: true, ...(g.resume ? g.hand : g.head) };
    }
    if (g.phase === 'count') {
      if (g.knocks < 3) h.n = 0;
      else h.n++;
      h.down = lift > 0 ? g.knocks < 3 || h.n < lift : g.t + 1 < g.flashes[2] + lift;
      return { down: h.down, ...g.hand, x: g.target.x + (opts.side ?? 0) };
    }
    if (h.index !== g.i) {
      h.index = g.i;
      const phase = h.rand() * Math.PI * 2;
      h.dx = (noise * Math.cos(phase)) / (opts.w ?? 414);
      h.dy = (noise * Math.sin(phase)) / (opts.h ?? 670);
    }
    const p = g.light;
    const u = Math.min(1, g.t / 20);
    const v = { x: p.x + h.dx * u, y: p.y + h.dy * u };
    if (opts.rush && g.i === g.count - 1 && g.t > 8 && g.t < 30) v.x += 0.28;
    if (opts.shake && g.i === g.count - 1 && g.t > g.leg.meet + 28 && g.t < g.leg.meet + 46)
      v.y += 0.018 * Math.sin(g.t);
    h.queue.push(v);
    const q = h.queue.length > delay ? h.queue.shift() : g.leg.from;
    return { down: true, ...q };
  };
}
const exact = player();
const pulse = new WeakMap();
const clock = (s) => {
  const n = pulse.get(s) ?? 0;
  pulse.set(s, n + 1);
  return n;
};
export const bots = {
  careful: player(1, 1),
  expert: player(1, 1),
  retry: player(8, 5),
  human250: player(15, 6),
  slow600: player(36, 10),
  sloppy: player(42, 21, 46),
  still: (s) => ({ down: true, ...s.view().points[0] }),
  repeat: (s) => {
    const k = clock(s) % 120;
    return {
      down: k < 105,
      x: s.view().points[0].x + 0.34 * Math.sin((k * Math.PI) / 120),
      y: s.view().points[0].y,
    };
  },
  primary: (s) => ({ ...primary(s.view()), down: clock(s) % 60 < 7 }),
  styles: [player(0, 0, -5, 'correct', { side: -0.035 }), player(0, 0, 5, 'correct', { side: 0.035 })],
  isolate: {
    shape: [player(0, 0, 0, 'correct', { rush: true }), exact],
    moon: [player(0, 0, 0, 'correct', { shake: true }), exact],
    timing: [player(0, 0, 17), exact],
  },
};

// Summary fixtures shared by the offline demonstration and regression tests.
export const examples = {
  quiet: {
    moon: { amplitude: 0.08, bias: 0.05, hz: 0.24, knocks: [0, 0, 0, 30] },
    bird: { tempo: 0.14 },
    street: { overlap: 0.31 },
    answer: { pause0: 26, pause1: 30 },
    towns: { exitX: 0.26, exitY: 0.32, exitSpeed: 0.15 },
  },
  wide: {
    moon: { amplitude: 0.76, bias: -0.47, hz: 0.86, knocks: [0, 0, 0, 13] },
    bird: { tempo: 0.32 },
    street: { overlap: 0.69 },
    answer: { pause0: 10, pause1: 48 },
    towns: { exitX: 0.74, exitY: 0.51, exitSpeed: 0.32 },
  },
};

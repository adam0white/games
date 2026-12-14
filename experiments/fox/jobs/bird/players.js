// A hand follows the same moving ring shown on the rod in both looks.
// Use a 390 CSS pixel cloth as the common pointing reference.
import { guide, clamp } from './flight.js';

export function player(
  lag,
  noise,
  { lead = 0, release = lag, wobble = 0, bias = 0, arc = 0, stop = false, safe = false } = {}
) {
  return (sim) => {
    const g = sim.view(),
      f = g.f,
      t = g.t + 1;
    const at = t - lag + lead;
    const shake =
      (noise / 390) * (0.66 * Math.sin(g.tickCount * 0.096) + 0.34 * Math.sin(g.tickCount * 0.197));
    const x =
      guide(f, at, safe ? 0 : g.keep, g.stored) +
      shake +
      arc * f.sign * Math.sin(Math.PI * 2 * clamp(t / f.land)) +
      wobble * (stop ? clamp(2-4*t/f.land) : 1) * Math.sin((2 * Math.PI * t) / 28) +
      bias * clamp((t - f.beat) / 60);
    const peck =
      f.peck && !g.struck && (t === f.beat + release - lead || ((g.wait === 'lift' || sim.waiting && t>=f.beat) && g.phase !== 'ready'));
    return { x: clamp(x), y: 0.5, down: !peck };
  };
}
// Delay actual observations, including during a frozen teaching cue.
// A second reaction is needed to grip the rod again after every lift.
export function follower(lag, noise, anticipate = 0) {
  const hands = new WeakMap();
  return (sim) => {
    const g = sim.view();
    if (!hands.has(sim)) hands.set(sim, { queue: [], up: 0, wait: 0, t: 0 });
    const hand = hands.get(sim);
    hand.queue.push(g.lead);
    const rod = hand.queue.length > lag ? hand.queue.shift() : hand.queue[0];
    const t = hand.t++;
    const x = rod + (noise / 390) * (0.66 * Math.sin(t * 0.096) + 0.34 * Math.sin(t * 0.197));
    hand.wait = g.wait === 'lift' ? hand.wait + 1 : 0;
    if (g.f.peck && !g.struck && (g.t + 1 === g.f.beat + lag - anticipate || hand.wait === lag))
      hand.up = lag;
    if (hand.up > 0) {
      hand.up--;
      return { x: g.rod, down: false };
    }
    return { x: clamp(x), down: true };
  };
}

const clean = player(0, 0);
export const bots = {
  careful: player(2, 1),
  retry: player(2, 9),
  sloppy: player(45, 22, { wobble: 0.022 }),
  human250: follower(15, 6),
  slow600: follower(36, 10),
  slowRetry: follower(36, 10, 20),
  still: () => ({ x: 0.5, down: true }),
  repeat: (sim) => {
    const t = sim.view().tickCount;
    return { x: 0.5 + 0.23 * Math.sin((t * Math.PI) / 125), down: t % 250 !== 125 };
  },
  primary: (sim) => ({ x: 0.5, down: sim.view().tickCount % 60 < 6 }),
  styles: [player(0, 0, { release: -8, arc: -0.005 }), player(0, 0, { release: 12, arc: 0.005 })],
  isolate: {
    landing: [player(0, 0, { bias: 0.008 }), clean],
    rhythm: [player(0, 0, { release: 20 }), clean],
    economy: [player(0, 0, { wobble: 0.020, stop: true }), clean],
  },
};

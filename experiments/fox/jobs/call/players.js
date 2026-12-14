import { axes, clamp, pull } from './score.js';

// Each observed crossing queues a five-frame stroke. The reaction clock
// continues to run when a teaching cue stops the drummer.
export function caller(
  lag,
  noise = 0,
  { approach = 0, firm = (c) => c.attention, offset = () => 0, extra = false } = {}
) {
  const hands = new WeakMap();
  return (sim) => {
    const g = sim.view();
    if (!hands.has(sim)) hands.set(sim, { seen: new Set(), queue: [], frame: 0 });
    const hand = hands.get(sim);
    const frame = hand.frame++;
    if (g.phase === 'ready' || g.bank) return { key: 'start' };
    function enqueue(id, lane, long, at) {
      if (hand.seen.has(id) || g.tickCount + 6 < at) return;
      hand.seen.add(id);
      hand.queue.push({ lane, long, end: frame + lag + 5 });
    }
    for (const c of g.preview) {
      // At a guided stop the clock cannot reach a later firm-stroke cue.
      const guided = c.guided || (sim.waiting && g.next === c);
      const long = c.force || (!guided && firm(c, g));
      const shift = guided
        ? 0
        : offset(c, g) - approach + Math.round(noise * Math.sin(1.37 * c.index + 3 * c.lane));
      enqueue(4 * c.index + c.lane, c.lane, long, c.at + (long ? pull : 0) + shift);
    }
    if (extra && !g.i) enqueue(-1, 1, false, 20);
    const queued = hand.queue[0];
    if (!queued || frame < queued.end - 5) return {};
    const { end, lane, long } = queued;
    const reach = clamp((frame - end + 5) / 5) * (long ? 0.18 : 0.09);
    const [u, v] = axes[lane];
    const error = (noise * Math.sin(frame * 0.8)) / 390;
    if (frame >= end) hand.queue.shift();
    return { x: 0.5 + u * reach + v * error, y: 0.72 + v * reach - u * error, down: frame < end };
  };
}

const perfect = caller(0);
const even = caller(0, 0, { offset: () => 6 });
const held = (sim) => ({ x: 0.5, y: 0.72, down: true });
export const bots = {
  careful: caller(1, 1),
  retry: caller(7, 4),
  human250: caller(15, 4),
  slow600: caller(36, 6),
  slowRetry: caller(36, 6, { approach: 23 }),
  sloppy: caller(30, 14),
  still: held,
  repeat(sim) {
    const u = sim.view().tickCount % 60;
    return { x: 0.5, y: 0.72 - Math.min(u, 6) * 0.025, down: u < 6 };
  },
  primary(sim) {
    const g = sim.view();
    return g.tickCount % 60 === 0 ? { key: g.bank ? 'bank' : 'start', down: true } : {};
  },
  styles: [caller(0, 0, { offset: () => -4 }), caller(0, 0, { offset: () => 6, firm: () => true })],
  isolate: {
    entrances: [even, perfect],
    together: [caller(0, 0, { offset: (c) => (c.lane % 2 ? -4 : 6) }), even],
    calm: [caller(0, 0, { extra: true }), perfect],
  },
};

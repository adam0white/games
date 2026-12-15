import { primary, even } from './street.js';

export function player(delay = 0, scatter = 0, lift = delay, uneven = false, aim = 0) {
  const hands = new WeakMap();
  return (s) => {
    const g = s.view();
    if (!hands.has(s)) hands.set(s, { queue: [], index: -1, place: 0 });
    const hand = hands.get(s);
    if (g.phase === 'place' && uneven && hand.place < 12) {
      const t = hand.place++;
      return { down: t < 11, x: even[1] / 1000 + 0.009 * t, y: 0.63 };
    }
    if (g.blocked) return { down: false };
    // The next square starts on its own. Wait for its ring.
    if (g.phase === 'place' || g.phase === 'ready') {
      hand.index = -1;
      return { ...primary(g), down: true };
    }
    if (hand.index !== g.i) {
      hand.index = g.i;
      hand.queue = [];
    }
    // Separate observation queues for closing the first ring and
    // reaching the star. A frozen lesson still costs reaction time.
    const t = g.t + 1;
    hand.queue.push({ t, ...g.target });
    const see = (lag) => hand.queue.at(-1 - Math.max(0, lag));
    const jitter = Math.round(scatter * Math.sin(7.1 * g.i + 1));
    const release = Math.round(scatter * Math.sin(4.21 * g.i - 1));
    const p = see(delay + jitter),
      u = see(lift + release);
    const raise = p && p.t >= g.f.press - Math.max(0, -delay - jitter);
    const lower = u && u.t >= g.f.seam - Math.max(0, -lift - release);
    const x = (p?.x ?? g.target.x) + (aim / 390) * Math.sin(2.3 * g.i);
    return { x, y: g.target.y, down: !!((g.grip || raise) && !lower) };
  };
}
const clean = player();
export const bots = {
  careful: player(1, 1, 1, true, 2),
  retry: player(7, 4, 7, true, 6),
  human250: player(15, 5, 15, true, 6),
  slow600: player(36, 6, 36, false, 10),
  slowRetry: player(13, 6, 13, false, 10),
  sloppy: player(40, 19, 27, true, 21),
  still: () => ({ x: 0.48, y: 0.8, down: true }),
  repeat: (s) => {
    const t = s.view().tickCount % 280;
    return { x: 0.5 + 0.22 * Math.sin((t * Math.PI) / 140), y: 0.75, down: t < 62 };
  },
  primary: (s) => ({ ...primary(s.view()), down: s.view().tickCount % 60 < 7 }),
  styles: [player(-4, 0, -4), player(6, 0, 6)],
  isolate: {
    unbroken: [player(12, 0, 0), clean],
    single: [player(-7, 0, 0), clean],
    pace: [player(-4, 0, -4), clean],
  },
};

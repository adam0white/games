import { clamp, smooth, slide, target, HOME } from './drops.js';

// Noise is the peak error at a 390 x 600 CSS px playing surface. Each
// stroke starts from the last grip. The visible chevrons lead the moving
// ring. Wait for the chevrons, move at their pace, lift on the filled ring.
export function player(lag, noise, { side = 0, early = 0, slope = 1, finish = 0, pace = 1, w = 390, h = 600 } = {}) {
  return sim => {
    const g = sim.view();
    const { d, t, initial, wait } = g;
    if (g.requireUp) return { down: false };
    const k = t + 1;
    const dt = k - d.hit;
    const wave = k * 0.061 + d.i * 2.731;
    const pull = clamp(dt + d.lead - lag + (t < d.hit ? wait : 0), 0, 44);
    const aim = smooth((k - lag) / (60 * pace));
    const u = target(d,k-lag).x - slide(d, k - lag) + side + noise * Math.sin(wave) / w;
    const v = d.y + d.speed * (pull * slope + (1 - slope) * 27) + noise * Math.cos(wave) / h;
    const down = !(sim.waiting && k>=d.close) && k + (t >= d.close ? wait : 0) < d.close + lag - early + finish;
    return {
      x: clamp(initial.x + aim * (u - initial.x)),
      y: clamp(initial.y + aim * (v - initial.y)),
      down,
    };
  };
}

const ideal = player(18, 0, { early: 18 });
export const bots = {
  careful: player(18, 1, { early: 17 }),
  sloppy: player(40, 20, { pace: 1.45 }),
  retry: player(18, 14, { early: 17 }),
  human250: player(15, 6),
  slow600: player(36, 10),
  tipped: player(36, 10, { early: 18 }),
  still: sim => ({ ...HOME, down: sim.view().t < 225 }),
  repeat: sim => {
    const k = sim.view().t;
    return { x: 0.5 + 0.23 * Math.sin(k / 45), y: 0.46 + 0.18 * clamp((k - 172) / 50), down: k < 235 };
  },
  primary: sim => ({ ...HOME, down: sim.view().tickCount % 60 < 6 }),
  styles: [player(18, 0, { side: -0.033 }), player(18, 0, { side: 0.033 })],
  isolate: {
    softness: [player(18, 0, { early: 18, slope: 0.62 }), ideal],
    placement: [player(18, 0, { early: 18, side: 0.032 }), ideal],
    close: [player(18, 0), ideal],
  },
};

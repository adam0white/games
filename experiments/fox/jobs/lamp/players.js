// Follow only the marks visible to a player. Keep the delayed samples
// moving even when the lesson stops the clock. Noise in CSS pixels.
import { clamp } from './helpers.js';
import { stageAt } from './optics.js';
export function follower(delay, noise = 0, { safe = false, hunt = 0, ahead = false } = {}) {
  const hands = new WeakMap();
  return (sim) => {
    const g = sim.view();
    if (!hands.has(sim)) hands.set(sim, {
      frames: Array.from({length:delay+1},()=>({})), time: 0
    });
    const { frames } = hands.get(sim);
    const t = hands.get(sim).time++;
    const solo = safe && g.p.production;
    const aim = solo ? g.scene.safe : g.lead;
    const next = solo ? g.scene.nextSafe : g.scene.ahead;
    // Store coordinates as observed, independent of the moving guide.
    const mark=ahead && !g.wait ? next : aim, write=frames[t%frames.length];
    write.x=mark.x;write.y=mark.y;
    const target=frames[Math.max(0,t-delay)%frames.length];
    const swing = g.t > 12 && g.t < 85 ? hunt * Math.sin(g.t / 3) : 0;
    const x = target.x + swing + (noise / 390) * (0.7 * Math.sin(t * 0.121) + 0.3 * Math.sin(t * 0.215));
    const y = target.y + (noise / 650) * (0.6 * Math.cos(t * 0.093) + 0.4 * Math.sin(t * 0.267));
    return { x: clamp(x), y: clamp(y), down: true };
  };
}

// Controlled contrasts use the exact path. A lateral offset is
// symmetric in projection. Small opposite vertical
// offsets give equal framing to a point, with a softer near edge.
function probe(dx = 0, blur = 0, hunt = false) {
  return (s) => {
    const g = s.view(),
      t = g.t + 1;
    const { x, y } = stageAt(g.p, t, g.crew).aim;
    const error = hunt && t >= 20 && t < 90 ? 0.04 * Math.sin(t / 3) : 0;
    return { x: x + dx + error, y: y + (g.p.kind === 'moon' ? blur : 0), down: true };
  };
}
// Input time still advances while an instruction is waiting.
function periodic(gesture) {
  const clocks = new WeakMap();
  return (s) => {
    const t = clocks.get(s) ?? 0;
    clocks.set(s, t + 1);
    return gesture(t);
  };
}
const clean = probe();
export const bots = {
  careful: follower(0, 0.5),
  retry: follower(0, 9),
  human250: follower(15, 6),
  slow600: follower(36, 10),
  slowRetry: follower(36, 10, { ahead: true }),
  sloppy: follower(47, 19, { hunt: 0.036 }),
  safe: follower(2, 1, { safe: true }),
  still: () => ({ x: 0.5, y: 0.77, down: true }),
  repeat: periodic((age) => {
    const t = (age * Math.PI) / 123;
    return { x: 0.5 + 0.22 * Math.sin(t), y: 0.735 + 0.111 * Math.cos(t), down: true };
  }),
  primary: periodic((t) => ({ x: 0.5, y: 0.77, key: t % 60 === 0 ? 'bank' : '', down: t % 60 < 6 })),
  styles: [probe(-0.018), probe(0.018)],
  isolate: {
    framing: [probe(0.027), clean],
    sharpness: [probe(0, -0.002), probe(0, 0.0022)],
    flow: [probe(0, 0, true), clean],
  },
};

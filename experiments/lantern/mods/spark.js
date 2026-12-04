// Spark, as a modifier (round sixteen; the mode was modes/spark.js). Its idea: the lantern is out, you see the river only for a moment
// after you strike a spark, and you steer by what you saw. On the main river the flame is the spark: it never runs out and never ends a
// night, it is held near empty between sparks (the lamp lights only a small circle round the boat), a strike fills it, and it fades
// back over GLOW seconds. The 2D, 3D and first-person views all draw their light from the flame, so all three go dark the same way. Sparks
// are kept in a tin: TIN at the start, one more for each ember, one less for a wisp.
import { DT } from '../sim.js?v=24';

export const TIN = 8, TIN_MAX = 20, GLOW = 2.2, FLOOR = 0.02;
export default {
  id: 'spark', bit: 1, group: 'light', conflicts: ['moonless', 'flame'],
  name: { en: 'Spark', tr: 'Kıvılcım' },
  rule: { en: 'The lantern is down to a glow round the boat and never runs out. Strike a spark to see far for a moment; embers give sparks.', tr: 'Fener teknenin çevresinde küçük bir ışığa iner ve hiç sönmez. Uzağı bir an görmek için kıvılcım çak; korlar kıvılcım verir.' }, // round seventeen: honest about the glow that stays (a blind phone player)
  steps: [['off', 0], ['on', 1]], def: 'off', legacy: 'on', // a switch (round seventeen: the others are knobs)
  k: () => ({ drain: 0 }),
  start(r) { r.tin = TIN; r.vis = 1; r.s.light = 1; },
  // The page calls this from its spark button and key. Returns true when a spark was struck.
  strike(r) { if (r.s.over || r.tin <= 0) { r.s.events.push('sparkEmpty'); return false; } r.tin--; r.vis = 1; r.s.light = 1; r.struck = (r.struck ?? 0) + 1; r.s.events.push('spark'); return true; },
  before(r, target) { r.s.light = Math.max(FLOOR, r.vis); return target; },
  after(r) {
    const s = r.s;
    for (const e of s.events) { if (e === 'ember') r.tin = Math.min(TIN_MAX, r.tin + 1); if (e === 'wisp') r.tin = Math.max(0, r.tin - 1); }
    r.vis = s.flare ? 1 : Math.max(FLOOR, r.vis - DT / GLOW);
    if (!s.over) s.light = r.vis;
  },
  nums: () => [['ncSparks', `${TIN}`], ['ncSparkGlow', `${GLOW} s`], ['ncFlame', '∞']],
};

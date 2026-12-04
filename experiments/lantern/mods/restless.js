// Restless rocks (round sixteen). Lantern's swinging rocks arrive slowly (more each night); here every lone rock swings from bank side to
// bank side from the start, so no gap stays where you saw it. A rock that has a second rock beside it stays put, so a row always keeps
// a way through, and an ember or power a swinging rock would sweep over is taken out, as sim.js does for its own.
import { centre, half } from '../sim.js?v=24';
import { frac } from './util.js';

const SEEN = new WeakSet();
export default {
  id: 'restless', bit: 7, group: 'river', reward: 1.2, conflicts: [],
  name: { en: 'Restless rocks', tr: 'Huzursuz kayalar' },
  rule: { en: 'Every lone rock swings from side to side.', tr: 'Her yalnız kaya bir yandan öbür yana sallanır.' },
  k: { swing: 1 },
  after(r) {
    const s = r.s;
    for (const k of s.rocks) {
      if (SEEN.has(k)) continue; SEEN.add(k);
      if (k.a || k.b || k.vy || k.kind || k.ice || k.opening || s.rocks.some(q => q !== k && Math.abs(q.y0 - k.y0) < 0.35)) continue;
      const c = centre(s, k.y0), room = half(s, k.y0) - Math.abs(k.x0 - c) - k.rad - 0.01;
      if (room < 0.02) continue;
      k.a = Math.min(0.09, room); k.w = 1.4 + frac(k.x0 * 811 + k.y0 * 37) * 1.2; k.ph = frac(k.x0 * 97 + k.y0 * 131) * 6.28;
      const clear = e => e.got || Math.abs(e.y - k.y0) > k.rad + 0.06 || Math.abs(e.x - k.x0) > k.a + k.rad + 0.048;
      s.embers = s.embers.filter(clear); s.powers = s.powers.filter(clear);
    }
  },
  nums: () => [['ncSwing', '100%']],
};

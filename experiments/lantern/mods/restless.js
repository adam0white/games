// Swinging rocks (round sixteen's Restless rocks; a knob since round seventeen). Lantern's swinging rocks arrive slowly (more each
// night). Still: none swing, the night's own swinging rocks stand where they were laid. ×1: as the night has them. 25%, 50%, 100%: that
// share of the lone rocks swing from bank side to bank side from the start (100% is round sixteen's Restless rocks), so no gap stays where
// you saw it. A rock with a second rock beside it stays put, so a row always keeps a way through, and an ember or power a swinging rock
// would sweep over is taken out, as sim.js does for its own.
import { centre, half } from '../sim.js?v=27';
import { frac } from './util.js?v=2';
const SEEN = new WeakSet();
// Round eighteen-B: push(v, m) is the value at Knob reach m (mods/index.js setMeta); fine marks a knob whose neighbouring steps have a
// half step between them (Finer steps). The steps after round eighteen-A's go last in the link order (wire).
export default {
  id: 'restless', bit: 7, group: 'river', conflicts: [],
  name: { en: 'Swinging rocks', tr: 'Sallanan kayalar' },
  rule: { en: 'Still every rock, or set a share of the lone rocks swinging from side to side.', tr: 'Her kayayı durdur ya da yalnız kayaların bir kısmını iki yana salla.' },
  steps: [['still', -1], ['x1', 0], ['25', 0.25], ['50', 0.5], ['100', 1]], def: 'x1', legacy: '100',
  fine: (a, b) => a >= 0 && b >= 0, push: (v, m) => (v > 0 ? Math.min(1, v * m) : v),
  label: code => code === 'still' ? { en: 'Still', tr: 'Durgun' } : code === 'x1' ? null : `${code}%`,
  k: v => ({ swing: v }),
  after(r) {
    const s = r.s, p = r.v.restless;
    for (const k of s.rocks) {
      if (SEEN.has(k)) continue; SEEN.add(k);
      if (p < 0) { if (k.a && !k.kind) { k.a = 0; k.x = k.x0; } continue; } // Still: the sim's own swing is stopped where the rock was laid
      if (k.a || k.b || k.vy || k.kind || k.ice || k.opening || frac(k.x0 * 389 + k.y0 * 53) >= p || s.rocks.some(q => q !== k && Math.abs(q.y0 - k.y0) < 0.35)) continue;
      const c = centre(s, k.y0), room = half(s, k.y0) - Math.abs(k.x0 - c) - k.rad - 0.01;
      if (room < 0.02) continue;
      k.a = Math.min(0.09, room); k.w = 1.4 + frac(k.x0 * 811 + k.y0 * 37) * 1.2; k.ph = frac(k.x0 * 97 + k.y0 * 131) * 6.28;
      const clear = e => e.got || Math.abs(e.y - k.y0) > k.rad + 0.06 || Math.abs(e.x - k.x0) > k.a + k.rad + 0.048;
      s.embers = s.embers.filter(clear); s.powers = s.powers.filter(clear);
    }
  },
  nums: (s, v) => [['ncSwing', v < 0 ? '0%' : v ? `${Math.round(v * 100)}%` : '—']],
};

// Boulders (round eighteen-B, dawn 14): every rock the river lays is this many times its own size, from ×0.6 to ×1.5 (×0.4 and ×2 open
// at dawn 44). The rows are laid as ever (the same seed lays the same rocks in the same places); each rock grows or shrinks where it lies,
// and an ember or power the grown rock now covers is taken out, as Swinging rocks does. Rocks with a shape of their own (logs, gates,
// pools and the other special rows) keep their size.
const SEEN = new WeakSet();
export default {
  id: 'boulders', bit: 16, group: 'river', conflicts: [],
  name: { en: 'Boulders', tr: 'Kaya boyu' },
  rule: { en: 'Every rock is smaller or bigger. The rows are laid where they were.', tr: 'Her kaya küçülür ya da büyür. Sıralar yerinde kalır.' },
  steps: [['x0.4', 0.4], ['x0.6', 0.6], ['x0.8', 0.8], ['x1', 1], ['x1.25', 1.25], ['x1.5', 1.5], ['x2', 2]], def: 'x1', legacy: 'x1.5',
  fine: true, grow: 'ratio', bound: [0.2, 3],
  ext: { lo: [['x0.28', 0.28], ['x0.24', 0.24], ['x0.22', 0.22]], hi: [['x2.4', 2.4], ['x2.7', 2.7], ['x2.9', 2.9]] },
  k: () => ({}),
  // Round nineteen: the sim narrows its sweep for smaller rocks (sim.js step, s.rockSize).
  start(r) { r.s.rockSize = r.v.boulders; },
  after(r) {
    const s = r.s, v = r.v.boulders;
    let grown = false;
    for (const k of s.rocks) {
      if (SEEN.has(k)) continue; SEEN.add(k);
      if (k.kind || k.opening || !(k.rad > 0)) continue;
      k.rad *= v; grown ||= v > 1;
    }
    if (!grown) return;
    const clear = e => e.got || s.rocks.every(k => k.kind || Math.hypot(Math.max(0, Math.abs(e.x - k.x) - (k.len ?? 0)), e.y - k.y) > k.rad + 0.03);
    s.embers = s.embers.filter(clear); s.powers = s.powers.filter(clear);
  },
  nums: (s, v) => [['ncBoulders', `×${Math.round(v * 100) / 100}`]],
};

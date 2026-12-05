// Ember nerve (round sixteen's Skittish embers; a knob since round seventeen). Embers have come alive: one the boat comes near darts
// away across the water (0.3 is round sixteen's), never past the reeds, so you catch them by cutting them off. Tame, the easy end: they
// drift toward the boat instead. A Magnet still pulls them in, and while it is on they keep still.
import { centre, half, DT } from '../sim.js?v=27';

export const NEAR = 0.26, DART = 0.3;
// Round twenty-two: ext lists the steps Knob stretch adds past each end (mods/index.js steps); fine marks a knob whose neighbouring steps have a
// half step between them (Finer steps). The steps after round eighteen-A's go last in the link order (wire).
export default {
  id: 'skittish', bit: 9, group: 'light', conflicts: [],
  name: { en: 'Ember nerve', tr: 'Kor ürkekliği' },
  rule: { en: 'Tame embers drift to you; skittish ones dart away. Cut them off.', tr: 'Uysal korlar sana gelir; ürkekler kaçar. Önlerini kes.' },
  steps: [['tame', -DART], ['x1', 0], ['d0.15', 0.15], ['d0.3', DART], ['d0.6', 0.6], ['d1.2', 1.2]], def: 'x1', legacy: 'd0.3',
  wire: ['tame', 'x1', 'd0.15', 'd0.3', 'd0.6', 'd1.2'], fine: true, grow: 'add', bound: [-0.9, 2],
  ext: { lo: [['tame2', -0.6], ['tame3', -0.75], ['tame4', -0.82]], hi: [['d1.6', 1.6], ['d1.8', 1.8], ['d1.9', 1.9]] },
  // Round twenty-two: the default (no darting) reads Off; as ×1 it read the same as d0.3, which is ×1 of DART.
  label: code => /^tame[2-4]?$/.test(code) ? { en: `Tame${'+'.repeat(Number(code[4] ?? 1) - 1)}`, tr: `Uysal${'+'.repeat(Number(code[4] ?? 1) - 1)}` } : code === 'x1' ? { en: 'Off', tr: 'Kapalı' } : `×${Math.round(Number(code.slice(1)) / DART * 100) / 100}`,
  k: () => ({}),
  before(r, target) {
    const s = r.s, d = r.v.skittish; if (s.magnet) return target;
    for (const e of s.embers) {
      if (e.got || e.kind !== 'ember' || e.opening) continue;
      const dy = e.y - s.y; if (dy < 0.03 || dy > NEAR) continue;
      const dx = e.x - s.x, c = centre(s, e.y), h = half(s, e.y) - 0.04, move = Math.abs(d) * (1 - dy / NEAR) * DT;
      if (d < 0) { e.x -= Math.sign(dx) * Math.min(Math.abs(dx), move); continue; } // tame: toward the boat, never past it
      const away = Math.abs(dx) < 1e-6 ? (e.x < c ? 1 : -1) : Math.sign(dx);
      e.x = Math.max(c - h, Math.min(c + h, e.x + away * move));
    }
    return target;
  },
  nums: (s, v) => [['ncDart', `${v}`]],
};

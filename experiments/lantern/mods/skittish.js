// Skittish embers (round sixteen, a wildcard). Embers have come alive: one that the boat comes near darts away across the water, never
// past the reeds. You catch them by cutting them off, not by steering at them. A Magnet still pulls them in.
import { centre, half, DT } from '../sim.js?v=24';

export const NEAR = 0.26, DART = 0.3;
export default {
  id: 'skittish', bit: 9, group: 'light', reward: 1.25, conflicts: [],
  name: { en: 'Skittish embers', tr: 'Ürkek korlar' },
  rule: { en: 'Embers dart away from the boat. Cut them off.', tr: 'Korlar tekneden kaçar. Önlerini kes.' },
  k: {},
  before(r, target) {
    const s = r.s; if (s.magnet) return target;
    for (const e of s.embers) {
      if (e.got || e.kind !== 'ember' || e.opening) continue;
      const dy = e.y - s.y; if (dy < 0.03 || dy > NEAR) continue;
      const dx = e.x - s.x, away = Math.abs(dx) < 1e-6 ? (e.x < centre(s, e.y) ? 1 : -1) : Math.sign(dx);
      const c = centre(s, e.y), h = half(s, e.y) - 0.04;
      e.x = Math.max(c - h, Math.min(c + h, e.x + away * DART * (1 - dy / NEAR) * DT));
    }
    return target;
  },
  nums: () => [['ncDart', `${DART}`]],
};

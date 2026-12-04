// Moonless (round sixteen). Lantern's fog stretches (night 7) shorten the light for a moment; a moonless night shortens it all night.
// The flame burns, fills and fades exactly as ever (the sim steps it on its own scale, r.fuel), but the lamp gives only CAP of it as
// light, so in every view it lights less than half as far ahead. The page's flame meter shows r.fuel, so the time left reads true.
import { reach } from '../sim.js?v=24';

export const CAP = 0.25;
export default {
  id: 'moonless', bit: 4, group: 'light', reward: 1.3, conflicts: ['spark'],
  name: { en: 'Moonless', tr: 'Aysız' },
  rule: { en: 'No moon: your light reaches less than half as far. The flame lasts as long.', tr: 'Ay yok: ışığın yarıdan az uzağa varır. Alev aynı süre yanar.' },
  k: { sight: CAP },
  start(r) { r.fuel = r.s.light; r.s.light = CAP * r.fuel; },
  before(r, target) { r.s.light = r.fuel; return target; },
  after(r) { const s = r.s; r.fuel = s.light; s.light = CAP * r.fuel; },
  nums: () => [['ncSight', `${Math.round(100 * reach(CAP) / reach(1))}%`]],
};

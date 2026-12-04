// Lamp (round sixteen's Moonless; a knob since round seventeen). Lantern's fog stretches (night 7) shorten the light for a moment; this
// knob sets how much of the flame the lamp gives as light, all night: ×0.25 is round sixteen's Moonless (light reaches 42% as far at a
// full flame), ×2 makes a half flame light the river like a full one. The flame burns, fills and fades exactly as ever (the sim steps it
// on its own scale, r.fuel), and the page's flame meter shows r.fuel, so the time left reads true.
import { reach } from '../sim.js?v=25';
export const CAP = 0.25;
const lamp = (r, fuel) => Math.min(1, r.v.moonless * fuel);
export default {
  id: 'moonless', bit: 4, group: 'light', conflicts: ['spark'],
  name: { en: 'Lamp', tr: 'Fener' },
  rule: { en: 'How far your light reaches for the flame you have. The flame lasts as long.', tr: 'Alevin ne kadar uzağı aydınlattığı. Alev aynı süre yanar.' },
  steps: [['x2', 2], ['x1.5', 1.5], ['x1', 1], ['x0.75', 0.75], ['x0.5', 0.5], ['x0.25', CAP]], def: 'x1', legacy: 'x0.25',
  k: v => ({ sight: Math.min(1, v) }),
  start(r) { r.fuel = r.s.light; r.s.light = lamp(r, r.fuel); },
  before(r, target) { r.s.light = r.fuel; return target; },
  after(r) { const s = r.s; r.fuel = s.light; s.light = lamp(r, r.fuel); },
  nums: (s, v) => [['ncSight', `${Math.round(100 * reach(Math.min(1, v)) / reach(1))}%`], ['ncSightHalf', `${Math.round(100 * reach(Math.min(1, v * 0.5)) / reach(1))}%`]],
};

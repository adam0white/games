// Lamp (round sixteen's Moonless; a knob since round seventeen). Lantern's fog stretches (night 7) shorten the light for a moment; this
// knob sets how much of the flame the lamp gives as light, all night: ×0.25 is round sixteen's Moonless (light reaches 42% as far at a
// full flame), ×2 makes a half flame light the river like a full one. The flame burns, fills and fades exactly as ever (the sim steps it
// on its own scale, r.fuel), and the page's flame meter shows r.fuel, so the time left reads true.
import { reach } from '../sim.js?v=27';
export const CAP = 0.25;
// Round nineteen (a code review: the moon was measured against the last step, ×0.1 since round eighteen-B, so ×0.25 showed one): how
// much of the moon a lamp value shows, 0 at round sixteen's Moonless (CAP) or darker, 1 at ×1 or brighter.
export const moonShow = v => Math.max(0, (Math.min(1, v) - CAP) / (1 - CAP));
const lamp = (r, fuel) => Math.min(1, r.v.moonless * fuel);
// Round twenty-two: ext lists the steps Knob stretch adds past each end (mods/index.js steps); fine marks a knob whose neighbouring steps have a
// half step between them (Finer steps). The steps after round eighteen-A's go last in the link order (wire).
export default {
  id: 'moonless', bit: 4, group: 'light', conflicts: ['spark'],
  name: { en: 'Lamp', tr: 'Fener' },
  rule: { en: 'How far your light reaches for the flame you have. The flame lasts as long.', tr: 'Alevin ne kadar uzağı aydınlattığı. Alev aynı süre yanar.' },
  steps: [['x3', 3], ['x2', 2], ['x1.5', 1.5], ['x1', 1], ['x0.75', 0.75], ['x0.5', 0.5], ['x0.25', CAP], ['x0.1', 0.1]], def: 'x1', legacy: 'x0.25',
  wire: ['x2', 'x1.5', 'x1', 'x0.75', 'x0.5', 'x0.25', 'x3', 'x0.1'], fine: true, grow: 'ratio', bound: [0.04, 8],
  ext: { lo: [['x4.5', 4.5], ['x5.7', 5.7], ['x6.6', 6.6]], hi: [['x0.063', 0.063], ['x0.05', 0.05], ['x0.045', 0.045]] },
  k: v => ({ sight: Math.min(1, v) }),
  start(r) { r.fuel = r.s.light; r.s.light = lamp(r, r.fuel); },
  before(r, target) { r.s.light = r.fuel; return target; },
  after(r) { const s = r.s; r.fuel = s.light; s.light = lamp(r, r.fuel); },
  nums: (s, v) => [['ncSight', `${Math.round(100 * reach(Math.min(1, v)) / reach(1))}%`], ['ncSightHalf', `${Math.round(100 * reach(Math.min(1, v * 0.5)) / reach(1))}%`]],
};

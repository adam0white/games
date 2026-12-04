// Embers (round sixteen's Drought; a knob since round seventeen). ×0.5 is round sixteen's Drought: half of the river's embers are gone,
// the same half on every run of a river. ×0.25 to ×3: fewer or more of Lantern's own embers (copies lie a little further down the river).
// The flame burns as ever, so on a lean river every ember left is one you must reach.
import { thin, enrich } from './util.js?v=2';
import { centre, half } from '../sim.js?v=24';
export const KEEP = 0.5;
export default {
  id: 'drought', bit: 5, group: 'light', conflicts: [],
  name: { en: 'Embers', tr: 'Korlar' },
  rule: { en: 'Fewer embers on the river, or more. Fewer: reach every one that is left.', tr: 'Nehirde daha az kor ya da daha çok. Az ise: kalan her birine yetiş.' },
  steps: [['x3', 3], ['x2', 2], ['x1.5', 1.5], ['x1', 1], ['x0.75', 0.75], ['x0.5', KEEP], ['x0.25', 0.25]], def: 'x1', legacy: 'x0.5',
  k: v => ({ embers: v }),
  after(r) { const v = r.v.drought; if (v < 1) thin(r.s, v); else enrich(r.s, v, centre, half); },
  nums: (s, v) => [['ncEmbers', `×${v}`]],
};

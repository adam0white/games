// Embers (round sixteen's Drought; a knob since round seventeen). ×0.5 is round sixteen's Drought: half of the river's embers are gone,
// the same half on every run of a river. ×0.25 to ×3: fewer or more of Lantern's own embers (copies lie a little further down the river).
// The flame burns as ever, so on a lean river every ember left is one you must reach.
import { thin, enrich } from './util.js?v=2';
import { centre, half } from '../sim.js?v=27';
export const KEEP = 0.5;
// Round twenty-two: ext lists the steps Knob stretch adds past each end (mods/index.js steps); fine marks a knob whose neighbouring steps have a
// half step between them (Finer steps). The steps after round eighteen-A's go last in the link order (wire).
export default {
  id: 'drought', bit: 5, group: 'light', conflicts: [],
  name: { en: 'Embers', tr: 'Korlar' },
  rule: { en: 'Fewer embers on the river, or more. Fewer: reach every one that is left.', tr: 'Nehirde daha az kor ya da daha çok. Az ise: kalan her birine yetiş.' },
  steps: [['x4', 4], ['x3', 3], ['x2', 2], ['x1.5', 1.5], ['x1', 1], ['x0.75', 0.75], ['x0.5', KEEP], ['x0.25', 0.25], ['x0.1', 0.1]], def: 'x1', legacy: 'x0.5',
  wire: ['x3', 'x2', 'x1.5', 'x1', 'x0.75', 'x0.5', 'x0.25', 'x4', 'x0.1'], fine: true, grow: 'ratio', bound: [0.02, 6],
  ext: { lo: [['x4.9', 4.9], ['x5.4', 5.4], ['x5.7', 5.7]], hi: [['x0.045', 0.045], ['x0.03', 0.03], ['x0.024', 0.024]] },
  k: v => ({ embers: v }),
  after(r) { const v = r.v.drought; if (v < 1) thin(r.s, v); else enrich(r.s, v, centre, half); },
  nums: (s, v) => [['ncEmbers', `×${v}`]],
};

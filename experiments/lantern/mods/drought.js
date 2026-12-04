// Drought (round sixteen). Half of the river's embers are gone (the same half on every run of a river). The flame burns as ever, so
// every ember left is one you must reach. Its reward is the highest of one modifier, as half the embers
// means half the bank: a night on Drought pays a little more per minute than a plain one, not less (the bots' table in NOTES).
import { thin } from './util.js';

export const KEEP = 0.5;
export default {
  id: 'drought', bit: 5, group: 'light', reward: 2.2, conflicts: [],
  name: { en: 'Drought', tr: 'Kıtlık' },
  rule: { en: 'Half the embers are gone. Reach every one that is left.', tr: 'Korların yarısı yok. Kalan her birine yetiş.' },
  k: { embers: KEEP },
  after(r) { thin(r.s, KEEP); },
  nums: () => [['ncEmbers', `×${KEEP}`]],
};

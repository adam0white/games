// Thin ice (round sixteen, a wildcard). The river has frozen over in a thin skin and the boat slides on it: it gathers speed slowly
// and keeps sliding after you stop steering. The river and its rocks are as ever; only the hull's grip changes. slide(s) is how long
// the boat takes to reach the way you steer (to 63%): SLIDE seconds on night 1, shorter as the river quickens, so the slide costs the
// same share of a row on every night.
import { pace, DT } from '../sim.js?v=24';

export const SLIDE = 0.4;
export const slide = s => SLIDE / pace(s);
export default {
  id: 'ice', bit: 8, group: 'boat', reward: 1.5, conflicts: ['duet'],
  name: { en: 'Thin ice', tr: 'İnce buz' },
  rule: { en: 'The boat slides: it turns slowly and keeps drifting after you stop.', tr: 'Tekne kayar: yavaş döner, sen durunca da kaymayı sürdürür.' },
  k: {},
  start(r) { r.vx = 0; },
  before(r, target) {
    const s = r.s, top = 0.95 * pace(s), want = Math.max(-top, Math.min(top, (target - s.x) * 8));
    r.vx += (want - r.vx) * Math.min(1, DT / slide(s));
    return s.x + r.vx * DT;
  },
  nums: s => [['ncSlide', `${slide(s).toFixed(2)} s`]],
};

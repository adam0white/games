// Gale (round sixteen). Lantern's night 9 wind blows in short stretches; here it never stops. A crosswind pushes the boat sideways and
// swings round every few seconds, so you lean into it the whole night. The push is a share of the boat's own steering speed, so it is
// the same fight on every night.
import { pace, DT } from '../sim.js?v=24';
import { clamp } from './util.js';

export const SHARE = 0.3, PERIOD = 7;
export const gust = (s, t = s.t) => clamp(1.7 * Math.sin(t * 2 * Math.PI / PERIOD + s.p2), -1, 1);
export default {
  id: 'gale', bit: 3, group: 'river', reward: 1.25, conflicts: [],
  name: { en: 'Gale', tr: 'Fırtına' },
  rule: { en: 'A crosswind never stops: it pushes the boat sideways and turns every few seconds.', tr: 'Yan rüzgâr hiç durmaz: tekneyi yana iter, birkaç saniyede bir yön değiştirir.' },
  k: {},
  before(r, target) { const s = r.s, w = r.gale = gust(s); s.x += SHARE * 0.95 * pace(s) * w * DT; return target; },
  nums: () => [['ncWind', `${Math.round(SHARE * 100)}%`], ['ncWindTurn', `${PERIOD} s`]],
};

// Wind (round sixteen's Gale; a knob since round seventeen). Lantern's night 9 wind blows in short stretches. This knob can still them
// (Calm: the night's own wind stretches push nothing), leave them as the night has them (×1, the default), or add a crosswind that never
// stops: it pushes the boat sideways by a share of the boat's own steering speed and swings round every PERIOD seconds, so you lean into
// it the whole night (Gale 30% is round sixteen's Gale). The push is a share of the boat's steering speed, so it is the same fight on
// every night.
import { pace, wind, centre, half, boat, DT } from '../sim.js?v=27';
import { clamp } from './util.js?v=2';
export const SHARE = 0.3, PERIOD = 7;
export const gust = (s, t = s.t) => clamp(1.7 * Math.sin(t * 2 * Math.PI / PERIOD + s.p2), -1, 1);
// Round twenty-two: ext lists the steps Knob stretch adds past each end (mods/index.js steps); fine marks a knob whose neighbouring steps have a
// half step between them (Finer steps). The steps after round eighteen-A's go last in the link order (wire).
export default {
  id: 'gale', bit: 3, group: 'river', conflicts: [],
  name: { en: 'Wind', tr: 'Rüzgâr' },
  rule: { en: 'Still the night\'s wind, or add a crosswind that never stops and turns every few seconds.', tr: 'Gecenin rüzgârını dindir ya da hiç durmayan, birkaç saniyede bir dönen bir yan rüzgâr ekle.' },
  // [code, value]: value.still cancels the night's own wind; value.gale is the crosswind's share of the steering speed.
  steps: [['calm', { still: true, gale: 0 }], ['x1', { gale: 0 }], ['g15', { gale: 0.15 }], ['g30', { gale: SHARE }], ['g45', { gale: 0.45 }], ['g60', { gale: 0.6 }], ['g80', { gale: 0.8 }], ['g100', { gale: 1 }]], def: 'x1', legacy: 'g30',
  wire: ['calm', 'x1', 'g15', 'g30', 'g45', 'g60', 'g80', 'g100'], grow: 'add', bound: [0, 1.5],
  ext: { hi: [['g120', { gale: 1.2 }], ['g130', { gale: 1.3 }], ['g140', { gale: 1.4 }]] },
  label: code => ({ calm: { en: 'Calm', tr: 'Durgun' } })[code] ?? (code.startsWith('g') ? `${code.slice(1)}%` : null),
  k: () => ({}),
  before(r, target) { const s = r.s, g = r.v.gale.gale; r.push = 0; if (g) { const w = r.gale = gust(s); r.push = g * 0.95 * pace(s) * w * DT; s.x += r.push; } return target; }, // r.push: the page moves its steering target by it too (round seventeen)
  // Calm: step() added the night's wind after steering; take it back, inside the reeds.
  after(r) {
    const s = r.s; if (!r.v.gale.still || s.over) return;
    const w = wind(s, s.y); if (!w) return;
    const c = centre(s, s.y), edge = half(s, s.y) - boat(s);
    s.x = clamp(s.x - w * 0.22 * DT, c - edge, c + edge);
  },
  nums: (s, v) => v.still ? [['ncWind', '0%']] : v.gale ? [['ncWind', `${Math.round(v.gale * 100)}%`], ['ncWindTurn', `${PERIOD} s`]] : [['ncWind', '—']],
};

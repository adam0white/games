// Grip (round sixteen's Thin ice; a knob since round seventeen). The river has frozen over in a thin skin and the boat slides on it: it
// gathers speed slowly and keeps sliding after you stop steering. The river and its rocks are as ever; only the hull's grip changes.
// slide(s, v) is how long the boat takes to reach the way you steer (to 63%): v seconds on night 1, shorter as the river quickens, so the
// slide costs the same share of a row on every night. Slide 0.4 s is round sixteen's Thin ice. Sure grip, the easy end: the boat steers
// half as fast again as Lantern's own.
import { pace, DT } from '../sim.js?v=27';
export const SLIDE = 0.4, QUICK = 0.5;
export const slide = (s, v = SLIDE) => v / pace(s);
// Round twenty-two: ext lists the steps Knob stretch adds past each end (mods/index.js steps); fine marks a knob whose neighbouring steps have a
// half step between them (Finer steps). The steps after round eighteen-A's go last in the link order (wire).
export default {
  id: 'ice', bit: 8, group: 'boat', conflicts: ['duet'],
  name: { en: 'Grip', tr: 'Tutuş' },
  rule: { en: 'Sure grip steers quicker; on ice the boat slides and keeps drifting after you stop.', tr: 'Sıkı tutuş daha çabuk döner; buzda tekne kayar, sen durunca da kaymayı sürdürür.' },
  steps: [['sure', -QUICK], ['x1', 0], ['s0.2', 0.2], ['s0.4', SLIDE], ['s0.8', 0.8], ['s1.6', 1.6]], def: 'x1', legacy: 's0.4',
  wire: ['sure', 'x1', 's0.2', 's0.4', 's0.8', 's1.6'], fine: true, grow: 'add', bound: [-0.9, 2],
  ext: { lo: [['sure2', -0.7], ['sure3', -0.8], ['sure4', -0.85]], hi: [['s1.8', 1.8], ['s1.9', 1.9], ['s1.95', 1.95]] },
  label: code => /^sure[2-4]?$/.test(code) ? { en: `Sure${'+'.repeat(Number(code[4] ?? 1) - 1)}`, tr: `Sıkı${'+'.repeat(Number(code[4] ?? 1) - 1)}` } : code === 'x1' ? null : { en: `Slide ${code.slice(1)} s`, tr: `Kayma ${code.slice(1).replace('.', ',')} sn` },
  k: () => ({}),
  start(r) { r.vx = 0; },
  before(r, target) {
    const s = r.s, v = r.v.ice, top = 0.95 * pace(s);
    if (v < 0) { const go = Math.max(0, Math.min(1, target)) - s.x, max = -v * top * DT; s.x += Math.max(-max, Math.min(max, go)); return target; } // the extra half, then step() steers its own
    const want = Math.max(-top, Math.min(top, (target - s.x) * 8));
    r.vx += (want - r.vx) * Math.min(1, DT / slide(s, v));
    return s.x + r.vx * DT;
  },
  nums: (s, v) => v < 0 ? [['ncSteer', `×${1 - v}`]] : [['ncSlide', `${slide(s, v).toFixed(2)} s`]],
};

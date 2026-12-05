// River speed (round seventeen, a knob). The river runs at this share of the night's own speed, from ×0.5 to ×2. Only the speed changes:
// the flame burns by the second as ever, so a slow river costs flame for each stretch of water and a fast one saves it.
// Round eighteen-A: the shop's Calm water stat is three steps here, between ×0.75 and ×1 (c1 to c3). Unlike the other steps they slow the
// river and the flame's burn together, as the stat did (sim.js s.calm = 1 - 0.04 × level): the sim reads them through s.st.calm, so a
// save that bought Calm water steps exactly as before. They go last in the link order (wire).
// Round twenty-two: ext lists the steps Knob stretch adds past each end (mods/index.js steps); fine marks a knob whose neighbouring steps have a
// half step between them (Finer steps). The steps after round eighteen-A's go last in the link order (wire).
export default {
  id: 'pace', bit: 10, group: 'river', conflicts: [],
  name: { en: 'River speed', tr: 'Nehir hızı' },
  rule: { en: 'The river runs slower or faster. The flame burns by the second as ever.', tr: 'Nehir daha yavaş ya da daha hızlı akar. Alev her saniye yine aynı yanar.' },
  steps: [['x0.35', 0.35], ['x0.5', 0.5], ['x0.75', 0.75], ['c3', 'c3'], ['c2', 'c2'], ['c1', 'c1'], ['x1', 1], ['x1.25', 1.25], ['x1.5', 1.5], ['x2', 2], ['x2.5', 2.5], ['x3', 3]], def: 'x1', legacy: 'x1.25',
  wire: ['x0.5', 'x0.75', 'x1', 'x1.25', 'x1.5', 'x2', 'c1', 'c2', 'c3', 'x0.35', 'x2.5', 'x3'], fine: true, grow: 'ratio', bound: [0.1, 6],
  ext: { lo: [['x0.24', 0.24], ['x0.19', 0.19], ['x0.16', 0.16]], hi: [['x3.6', 3.6], ['x4.1', 4.1], ['x4.5', 4.5]] },
  grant: code => (/^c[1-3]$/.test(code) ? ['calm', Number(code[1])] : null),
  label: code => (/^c[1-3]$/.test(code) ? { en: `Calm ${code[1]}`, tr: `Durgun ${code[1]}` } : null),
  k: v => (typeof v === 'number' ? { speed: v } : {}),
  nums: (s, v) => [['ncSpeed', typeof v === 'number' ? `×${v}` : `×${Math.round(100 * (1 - 0.04 * Number(v[1]))) / 100}`]],
};

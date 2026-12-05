// Flame life (round seventeen, a knob). A full flame lasts this share of its usual time without embers, from ×2 to ×0.33. An ember
// fills it as ever.
// Round eighteen-A: the shop's Long wick stat is three steps here, between ×1.5 and ×1 (w1 to w3: the burn × (1 - 0.08 × level), so a
// full flame lasts ×1.09, ×1.19, ×1.32). The sim reads them through s.st.wick, exactly as the stat. They go last in the link order (wire).
// Round twenty-two: ext lists the steps Knob stretch adds past each end (mods/index.js steps); fine marks a knob whose neighbouring steps have a
// half step between them (Finer steps). The steps after round eighteen-A's go last in the link order (wire).
export default {
  id: 'flame', bit: 11, group: 'light', conflicts: ['spark'],
  name: { en: 'Flame life', tr: 'Alev ömrü' },
  rule: { en: 'How long a full flame lasts without an ember.', tr: 'Dolu bir alevin korsuz ne kadar dayandığı.' },
  steps: [['x3', 3], ['x2', 2], ['x1.5', 1.5], ['w3', 'w3'], ['w2', 'w2'], ['w1', 'w1'], ['x1', 1], ['x0.75', 0.75], ['x0.5', 0.5], ['x0.33', 1 / 3], ['x0.25', 0.25]], def: 'x1', legacy: 'x0.75',
  wire: ['x2', 'x1.5', 'x1', 'x0.75', 'x0.5', 'x0.33', 'w1', 'w2', 'w3', 'x3', 'x0.25'], fine: true, grow: 'ratio', bound: [0.05, 20],
  ext: { lo: [['x4.5', 4.5], ['x6.2', 6.2], ['x8', 8]], hi: [['x0.19', 0.19], ['x0.15', 0.15], ['x0.12', 0.12]] },
  grant: code => (/^w[1-3]$/.test(code) ? ['wick', Number(code[1])] : null),
  label: code => (/^w[1-3]$/.test(code) ? `×${Math.round(100 / (1 - 0.08 * Number(code[1]))) / 100}` : null),
  k: v => (typeof v === 'number' ? { drain: 1 / v } : {}),
  nums: (s, v) => [['ncFlameLife', `×${Math.round((typeof v === 'number' ? v : 1 / (1 - 0.08 * Number(v[1]))) * 100) / 100}`]],
};

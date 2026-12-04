// Ember reach (round eighteen-A). The shop's Wide catch stat as a knob: the boat takes an ember or a pickup from further away (sim.js
// s.take = 0.05 + 0.012 × level: +24%, +48%, +72% at p1 to p3). It is only an easy side: the default is the plain reach. startRun
// (index.js) sets s.st.pull and s.take, so a save that bought Wide catch steps exactly as before (grant).
export default {
  id: 'reach', bit: 14, group: 'light', conflicts: [],
  name: { en: 'Ember reach', tr: 'Kor menzili' },
  rule: { en: 'How far away the boat takes an ember or a pickup.', tr: 'Teknenin bir koru ya da bir eşyayı ne kadar uzaktan aldığı.' },
  steps: [['p3', 3], ['p2', 2], ['p1', 1], ['x1', 0]], def: 'x1', legacy: 'p1',
  grant: code => (/^p[1-3]$/.test(code) ? ['pull', Number(code[1])] : null),
  label: code => (code === 'x1' ? '×1' : `×${Math.round(100 * (0.05 + 0.012 * Number(code[1])) / 0.05) / 100}`),
  k: () => ({}),
  nums: (s, v) => [['ncReach', `×${Math.round(100 * (0.05 + 0.012 * v) / 0.05) / 100}`]],
};

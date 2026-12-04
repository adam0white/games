// Flame life (round seventeen, a knob). A full flame lasts this share of its usual time without embers, from ×2 to ×0.33. An ember
// fills it as ever.
export default {
  id: 'flame', bit: 11, group: 'light', conflicts: ['spark'],
  name: { en: 'Flame life', tr: 'Alev ömrü' },
  rule: { en: 'How long a full flame lasts without an ember.', tr: 'Dolu bir alevin korsuz ne kadar dayandığı.' },
  steps: [['x2', 2], ['x1.5', 1.5], ['x1', 1], ['x0.75', 0.75], ['x0.5', 0.5], ['x0.33', 1 / 3]], def: 'x1', legacy: 'x0.75',
  k: v => ({ drain: 1 / v }),
  nums: (s, v) => [['ncFlameLife', `×${Math.round(v * 100) / 100}`]],
};

// River speed (round seventeen, a knob). The river runs at this share of the night's own speed, from ×0.5 to ×2. Only the speed changes:
// the flame burns by the second as ever, so a slow river costs flame for each stretch of water and a fast one saves it.
export default {
  id: 'pace', bit: 10, group: 'river', conflicts: [],
  name: { en: 'River speed', tr: 'Nehir hızı' },
  rule: { en: 'The river runs slower or faster. The flame burns by the second as ever.', tr: 'Nehir daha yavaş ya da daha hızlı akar. Alev her saniye yine aynı yanar.' },
  steps: [['x0.5', 0.5], ['x0.75', 0.75], ['x1', 1], ['x1.25', 1.25], ['x1.5', 1.5], ['x2', 2]], def: 'x1', legacy: 'x1.25',
  k: v => ({ speed: v }),
  nums: (s, v) => [['ncSpeed', `×${v}`]],
};

// Hearts (round sixteen's One heart; a knob since round seventeen). 1 is round sixteen's One heart: no spare hull, the first rock, bank
// or floe ends the night, and heart pickups are set aside. 2 to 6: the night starts with that many hearts (pickups as ever); the default
// is the hearts your save gives. Bought Hearts are set aside for a night with a number set (a force field still works).
export default {
  id: 'oneheart', bit: 6, group: 'boat', conflicts: [],
  name: { en: 'Hearts', tr: 'Canlar' },
  rule: { en: 'Start the night with this many hearts. One: the first blow ends it.', tr: 'Geceye bu kadar canla başla. Bir: ilk darbe geceyi bitirir.' },
  steps: [['6', 6], ['5', 5], ['4', 4], ['x1', 0], ['2', 2], ['1', 1]], def: 'x1', legacy: '1',
  label: code => code === 'x1' ? { en: 'Yours', tr: 'Seninki' } : code,
  k: v => (v ? { hearts: v } : {}),
  start(r) { r.s.hearts = r.v.oneheart; },
  after(r) {
    const s = r.s; if (r.v.oneheart !== 1) return;
    if (s.hearts > 1) s.hearts = 1;
    for (const e of s.embers) if (!e.got && e.kind === 'heart') { s.embers = s.embers.filter(q => q.got || q.kind !== 'heart'); break; } // round seventeen: rebuilt only when a heart is there
  },
  nums: (s, v) => [['ncHearts', String(v)]],
};

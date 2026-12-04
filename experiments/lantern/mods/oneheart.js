// One heart (round sixteen). No spare hull: the first rock, bank or floe ends the night. Bought Hearts and heart pickups are set aside
// for the night (a force field still works).
export default {
  id: 'oneheart', bit: 6, group: 'boat', reward: 1.35, conflicts: [],
  name: { en: 'One heart', tr: 'Tek can' },
  rule: { en: 'No spare hearts: the first blow ends the night.', tr: 'Yedek can yok: ilk darbe geceyi bitirir.' },
  k: { hearts: 1 },
  start(r) { r.s.hearts = 1; },
  after(r) { const s = r.s; if (s.hearts > 1) s.hearts = 1; s.embers = s.embers.filter(e => e.got || e.kind !== 'heart'); },
  nums: () => [['ncHearts', '1']],
};

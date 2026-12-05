// Hearts (round sixteen's One heart; a knob since round seventeen). 1 is round sixteen's One heart: no spare hull, the first rock, bank
// or floe ends the night, and heart pickups are set aside. 2 to 6: the night starts with that many hearts (pickups as ever); the default
// is the hearts your save gives. Bought Hearts are set aside for a night with a number set (a force field still works).
// Round eighteen-A: the shop's Hearts stat is a step here. On the gentle river (the page's default: two hearts) Hearts +1 was three
// hearts and Hearts +2 four, so steps 3 and 4 are those stat levels (grant): a save that bought them uses them at ×1. Step 3 is new and
// goes last in the link order (wire), so a round-seventeen ?knobs= link reads the same step.
// Round twenty-two: ext lists the steps Knob stretch adds past each end (mods/index.js steps); fine marks a knob whose neighbouring steps have a
// half step between them (Finer steps). The steps after round eighteen-A's go last in the link order (wire).
export default {
  id: 'oneheart', bit: 6, group: 'boat', conflicts: [],
  name: { en: 'Hearts', tr: 'Canlar' },
  rule: { en: 'Start the night with this many hearts. One: the first blow ends it.', tr: 'Geceye bu kadar canla başla. Bir: ilk darbe geceyi bitirir.' },
  steps: [['9', 9], ['6', 6], ['5', 5], ['4', 4], ['3', 3], ['x1', 0], ['2', 2], ['1', 1]], def: 'x1', legacy: '1',
  wire: ['6', '5', '4', 'x1', '2', '1', '3', '9'],
  grant: code => (code === '3' ? ['hearts', 1] : code === '4' ? ['hearts', 2] : null),
  // Round nineteen (owner: "Yours (whatever that is)"): the default is the hearts the boat has (the river's own and any bought).
  label: code => code === 'x1' ? { en: "Boat's own", tr: 'Teknenin kendi' } : code,
  k: v => (v ? { hearts: v } : {}),
  // Round nineteen (a code review): a stat step gives what the bought stat gave, one heart a level over the river's own (two on the gentle
  // river, one on the classic one, where step 3 had given three hearts against Hearts +1's two).
  start(r) { r.s.hearts = this.grant(r.pick.oneheart) ? Math.max(r.s.hearts, (r.s.gentle ? 2 : 1) + r.s.st.hearts) : r.v.oneheart; },
  after(r) {
    const s = r.s; if (r.v.oneheart !== 1) return;
    if (s.hearts > 1) s.hearts = 1;
    for (const e of s.embers) if (!e.got && e.kind === 'heart') { s.embers = s.embers.filter(q => q.got || q.kind !== 'heart'); break; } // round seventeen: rebuilt only when a heart is there
  },
  nums: (s, v) => [['ncHearts', String(v)]],
};

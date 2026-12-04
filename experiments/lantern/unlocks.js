// Round seventeen: what opens at which dawn, as one table. The menu (locked tiles and rows), the dawn card ("now open") and the Modifiers
// sheet read it; nothing else holds a dawn number. `at` is the count of story nights reached at dawn (index.html dawnsReached()).
// Kinds:
//   mode      a menu mode (index.html UNLOCK ids)
//   knob      a modifier (mods/index.js ids); all its steps open with it unless a range entry holds some back
//   range     widens a knob: `steps` (codes of that knob) open at `at`; until then the stepper stops short of them
//   meta      a knob about the game itself (Bare night); opens like a knob
//   cosmetic  a look or menu option (none yet)
// Adding an entry needs no UI code: append a row; scripts/lantern-round17.test.mjs checks each row's kind, id and steps.
export const KINDS = ['mode', 'knob', 'range', 'meta', 'cosmetic'];
export const UNLOCKS = [
  { at: 0, kind: 'mode', id: 'daily' },
  { at: 1, kind: 'mode', id: 'flame' }, // owner, 2026-12-03: "Multiplayer should be an early unlock"
  { at: 2, kind: 'mode', id: 'race' },
  { at: 3, kind: 'mode', id: 'endless' },
  { at: 4, kind: 'mode', id: 'tower' },
  { at: 4, kind: 'knob', id: 'pace' }, // "difficulty modifiers and experiments can come later": the simplest knobs first
  { at: 4, kind: 'knob', id: 'flame' },
  { at: 4, kind: 'knob', id: 'drought' },
  { at: 5, kind: 'knob', id: 'oneheart' },
  { at: 5, kind: 'knob', id: 'gale' },
  { at: 6, kind: 'knob', id: 'moonless' },
  { at: 6, kind: 'knob', id: 'restless' },
  { at: 7, kind: 'mode', id: 'tide' },
  { at: 7, kind: 'knob', id: 'tide' },
  { at: 7, kind: 'knob', id: 'skittish' },
  { at: 8, kind: 'knob', id: 'ice' },
  { at: 9, kind: 'mode', id: 'spark' },
  { at: 9, kind: 'knob', id: 'spark' },
  { at: 9, kind: 'mode', id: 'duet' },
  { at: 9, kind: 'knob', id: 'duet' },
  { at: 11, kind: 'meta', id: 'bare' }, // "unlocked later so it won't be confusing"
];
const KNOBLIKE = ['knob', 'meta'];
// The dawn that opens a mode or a knob (Infinity when no row opens it: then only a save or a link does).
export const atOf = (kind, id, rows = UNLOCKS) => Math.min(...rows.filter(r => (kind === 'knob' ? KNOBLIKE.includes(r.kind) : r.kind === kind) && r.id === id).map(r => r.at));
export const modeAt = (id, rows = UNLOCKS) => atOf('mode', id, rows);
export const knobAt = (id, rows = UNLOCKS) => atOf('knob', id, rows);
export const knobsFrom = (rows = UNLOCKS) => Math.min(...rows.filter(r => KNOBLIKE.includes(r.kind)).map(r => r.at));
// A knob's steps open at `dawns`: every code but those a range row holds back past `dawns`. The default and `keep` (the step a save or a
// link already set) always stay, so a deep link is never cut down.
export function stepsOpen(id, codes, dawns, keep = [], rows = UNLOCKS) {
  const held = new Set(rows.filter(r => r.kind === 'range' && r.id === id && r.at > dawns).flatMap(r => r.steps));
  return codes.filter(c => !held.has(c) || keep.includes(c));
}
// What `dawns` opened that `before` had not, in table order: [{kind, id, steps?}].
export const openedBetween = (before, dawns, rows = UNLOCKS) => rows.filter(r => r.at > before && r.at <= dawns);

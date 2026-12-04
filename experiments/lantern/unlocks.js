// Round seventeen: what opens at which dawn, as one table. The menu (locked tiles and rows), the dawn card ("now open") and the Modifiers
// sheet read it; nothing else holds a dawn number. `at` is the count of story nights reached at dawn (index.html dawnsReached()).
// Kinds:
//   mode      a menu mode (index.html UNLOCK ids)
//   knob      a modifier (mods/index.js ids); all its steps open with it unless a range entry holds some back
//   range     widens a knob: `steps` (codes of that knob) open at `at`; until then the stepper stops short of them
//   meta      a knob about the game itself (Bare night); opens like a knob
//   cosmetic  a look, a sound or a toy (extras.js LOOKS ids; round eighteen-B): `steps` (its codes) open at `at`, a later row widens it
//   theme     a step of the Theme knob (extras.js THEMES; round twenty): `steps` open at `at`, each after every look the theme uses
//   beyond    opens when night 50 is beaten (at 50): a knob of mods/index.js (Hull) or a page knob (extras.js BEYOND ids)
//   reserved  a dawn kept empty on purpose (owner, round eighteen-B: "keep some empty as ideas for future or to keep the surprise
//             element"). The player is never told a dawn is empty: openedBetween leaves these rows out. Its id names the dawn.
// Adding an entry needs no UI code: append a row; scripts/lantern-round17.test.mjs and lantern-round18b.test.mjs check each row.
export const KINDS = ['mode', 'knob', 'range', 'meta', 'cosmetic', 'beyond', 'reserved', 'theme'];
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
  // Round eighteen-B (owner: "Fill the rest of the nights with other things to unlock, though keep some empty ... skip boring ideas"): from
  // dawn 10 to 49 a look, a sound, a toy, a new knob or a wider range on most dawns; NOTES "Round eighteen-B" has the list and why.
  { at: 10, kind: 'cosmetic', id: 'trail', steps: ['sparks', 'ribbon'] },
  { at: 12, kind: 'cosmetic', id: 'palette', steps: ['dusk', 'moss'] },
  { at: 13, kind: 'cosmetic', id: 'chime', steps: ['bell', 'pluck'] },
  { at: 13, kind: 'theme', id: 'theme', steps: ['hearth'] }, // round twenty: themes share dawns that already open something
  { at: 14, kind: 'knob', id: 'boulders' },
  { at: 15, kind: 'reserved', id: 'dawn15' },
  { at: 16, kind: 'cosmetic', id: 'shape', steps: ['star', 'moon'] },
  { at: 17, kind: 'cosmetic', id: 'duck', steps: ['on'] },
  { at: 17, kind: 'theme', id: 'theme', steps: ['grove'] },
  { at: 18, kind: 'range', id: 'pace', steps: ['x0.35', 'x2.5'] },
  { at: 19, kind: 'reserved', id: 'dawn19' },
  { at: 20, kind: 'cosmetic', id: 'flies', steps: ['on'] },
  { at: 21, kind: 'reserved', id: 'dawn21' },
  { at: 22, kind: 'range', id: 'drought', steps: ['x4', 'x0.1'] },
  { at: 23, kind: 'reserved', id: 'dawn23' },
  { at: 24, kind: 'cosmetic', id: 'echo', steps: ['on'] },
  { at: 25, kind: 'cosmetic', id: 'ember', steps: ['star', 'heart'] },
  { at: 26, kind: 'range', id: 'gale', steps: ['g80', 'g100'] },
  { at: 27, kind: 'reserved', id: 'dawn27' },
  { at: 28, kind: 'cosmetic', id: 'palette', steps: ['neon', 'ink'] },
  { at: 28, kind: 'theme', id: 'theme', steps: ['neon'] },
  { at: 29, kind: 'range', id: 'flame', steps: ['x3', 'x0.25'] },
  { at: 29, kind: 'range', id: 'oneheart', steps: ['9'] },
  { at: 30, kind: 'cosmetic', id: 'trail', steps: ['paint'] },
  { at: 30, kind: 'theme', id: 'theme', steps: ['ink'] },
  { at: 31, kind: 'reserved', id: 'dawn31' },
  { at: 32, kind: 'range', id: 'tide', steps: ['x3'] },
  { at: 32, kind: 'range', id: 'ice', steps: ['s1.6'] },
  { at: 33, kind: 'cosmetic', id: 'tint', steps: ['dawn', 'sea'] },
  { at: 34, kind: 'reserved', id: 'dawn34' },
  { at: 35, kind: 'range', id: 'moonless', steps: ['x3', 'x0.1'] },
  { at: 36, kind: 'range', id: 'skittish', steps: ['d1.2'] },
  { at: 37, kind: 'reserved', id: 'dawn37' },
  { at: 38, kind: 'cosmetic', id: 'voice', steps: ['on'] },
  { at: 39, kind: 'cosmetic', id: 'confetti', steps: ['on'] },
  { at: 40, kind: 'reserved', id: 'dawn40' },
  { at: 41, kind: 'cosmetic', id: 'shape', steps: ['pumpkin', 'cube'] },
  { at: 42, kind: 'reserved', id: 'dawn42' },
  { at: 43, kind: 'reserved', id: 'dawn43' },
  { at: 44, kind: 'range', id: 'boulders', steps: ['x0.4', 'x2'] },
  { at: 45, kind: 'cosmetic', id: 'whale', steps: ['on'] },
  { at: 45, kind: 'theme', id: 'theme', steps: ['deep'] },
  { at: 46, kind: 'reserved', id: 'dawn46' },
  { at: 47, kind: 'range', id: 'pace', steps: ['x3'] },
  { at: 48, kind: 'reserved', id: 'dawn48' },
  { at: 49, kind: 'cosmetic', id: 'ember', steps: ['moth'] },
  // Night 50 beaten: the game-breaking group (owner: "Beating the last night should unlock truly game breaking stuff"). The page opens
  // these at a save's 50th dawn (index.html beyondOpen: night 50 at 100%, or a rebirth).
  { at: 50, kind: 'beyond', id: 'hull' },
  { at: 50, kind: 'theme', id: 'theme', steps: ['arcade'] }, // Big pixels and Font are beyond knobs
  ...['more', 'stretch', 'fine', 'cap', 'floor', 'random', 'wild', 'colour', 'wire', 'pixel', 'flip', 'giant', 'tiles', 'menuflip', 'font', 'boatname', 'stars', 'polite', 'title'].map(id => ({ at: 50, kind: 'beyond', id })),
];
const KNOBLIKE = ['knob', 'meta', 'beyond'];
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
export const openedBetween = (before, dawns, rows = UNLOCKS) => rows.filter(r => r.kind !== 'reserved' && r.at > before && r.at <= dawns);
// Round eighteen-B: a look's open steps at `dawns` (its default first), from its cosmetic rows (round twenty: or theme rows); [] when none
// has opened it.
export function looksOpen(id, def, dawns, rows = UNLOCKS) {
  const got = rows.filter(r => (r.kind === 'cosmetic' || r.kind === 'theme') && r.id === id && r.at <= dawns).flatMap(r => r.steps ?? []);
  return got.length ? [def, ...got] : [];
}
// The dawns that open something (reserved rows aside), and those kept empty.
export const filled = (rows = UNLOCKS) => [...new Set(rows.filter(r => r.kind !== 'reserved').map(r => r.at))].sort((a, b) => a - b);
export const reserved = (rows = UNLOCKS) => rows.filter(r => r.kind === 'reserved').map(r => r.at);

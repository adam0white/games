// node experiments/borrowed/notes-proof.mjs
// The notebook gives no scoring advantage: on the Daily of 2026-12-01 (seed 4255996399) the player leaves the free
// memory for later, opens Push and buys Show. Two faces remain, and the photographs left behind would settle them.
// The notebook's record must be the same whatever those photographs hold, and must hold nothing the screen does not.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { newRun, later, showMe, consistent, years } from './sim.js';
import { visitMemory } from './visit.js';
import { noteModel } from './notes.js';

export const PROOF_SEED = 4255996399;
function play() {
  const s = newRun(PROOF_SEED, { lies: true });
  const free = s.spots.find(p => p.lock === 'free'), push = s.spots.find(p => p.lock === 'push');
  visitMemory(s, free, { onPuzzle: () => later(s) });
  visitMemory(s, push, { onPuzzle: () => { if (s.open === push) showMe(s); else later(s); } });
  return { s, free, push };
}
export function proveNotebook() {
  const { s, free, push } = play();
  assert.ok(free.puzzle.seen && !free.taken, 'the free memory was opened and left for later');
  assert.ok(push.taken, 'the Push memory is solved');
  assert.equal(consistent(s.faces, s.known).length, 2, 'two faces still fit');
  const seen = new Set(s.spots);
  const model = noteModel(s, seen);
  const row = model.memories.find(m => m.lock === 'free');
  assert.equal(row.state, 'later');
  assert.equal(row.photos, undefined, 'a memory left for later has no photographs in the notebook');
  // Whatever the photographs left behind hold, the notebook says the same.
  const before = JSON.stringify(model);
  const z = free.puzzle, kept = { frags: z.frags, liar: z.liar, tried: z.tried };
  z.frags = z.frags.map(fr => ({ ...fr, vals: fr.vals.map(v => (v + 1) % 4) })).reverse(); z.liar = z.frags.length - 1 - z.liar; z.tried = z.tried.map(() => true);
  assert.equal(JSON.stringify(noteModel(s, seen)), before, 'the record does not depend on the photographs of an unsolved memory');
  Object.assign(z, kept);
  // Everything else in it is on the screen already: the clues held, which faces they rule out, and solved photographs
  // (whose true ones repeat clues held).
  assert.deepEqual(model.clues, s.known);
  for (const m of model.memories) {
    if (m.state !== 'solved') { assert.deepEqual(Object.keys(m).sort(), ['at', 'kinds', 'lock', 'state']); continue; }
    for (const ph of m.photos) if (ph.mark === 'true' && !ph.never) ph.dims.forEach((d, k) => assert.equal(s.known[d], ph.vals[k], 'a true photograph repeats clues held'));
  }
  // A memory whose orb was never on screen is not in it at all; one merely met shows no clue kinds.
  const blind = noteModel(s, new Set());
  assert.deepEqual(blind.memories.map(m => m.lock).sort(), ['free', 'push'], 'only memories the player has met');
  for (const m of model.memories) if (m.state === 'unseen') assert.deepEqual(m.kinds, [], 'a memory not opened shows no clue kinds');
  assert.ok(model.memories.some(m => m.state === 'unseen'), 'the run has memories met and not opened');
  assert.deepEqual(row.kinds, [...free.dims].sort(), 'an opened memory shows the kinds its photographs are about');
  return { years: years(s), faces: 2 };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const r = proveNotebook();
  console.log(`ok   borrowed notebook proof: seed ${PROOF_SEED}, ${r.years} years, ${r.faces} faces fit, the record holds no photograph of the memory left for later`);
}

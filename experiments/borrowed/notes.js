// What the notebook may say: a plain record built only from what the player has already been shown.
// It holds no photograph of a memory that is not solved, so opening it can never stand in for a walk back.
// seen: a map (get/has) from a memory to the set of clue kinds its orb showed while it was on screen.
import { consistent } from './sim.js';

const KINDS = [0, 1, 2, 3];
export function noteModel(s, seen) {
  const fit = consistent(s.faces, s.known);
  const met = p => p.taken || !!p.puzzle?.seen || seen.has(p);
  const spots = s.spots.map((p, at) => ({ p, at })).filter(e => met(e.p));
  return {
    clues: [...s.known],
    fit: fit.length,
    faces: s.faces.map((face, i) => ({
      face: [...face], out: !fit.includes(i),
      // the kinds in which a crossed-out face differs from a clue held
      why: fit.includes(i) ? [] : KINDS.filter(d => s.known[d] !== null && s.known[d] !== face[d]),
    })),
    // solved memories first, in the island's own order
    memories: [...spots.filter(e => e.p.taken), ...spots.filter(e => !e.p.taken)].map(({ p, at }) => {
      const z = p.puzzle;
      if (!p.taken) {
        return { at, lock: p.lock, state: s.open === p ? 'now' : z?.seen ? 'later' : 'unseen', kinds: [...(seen.get(p) ?? [])].sort() };
      }
      const frags = z ? z.frags : [{ dims: p.dims, vals: p.dims.map(d => s.known[d]) }];
      return {
        at, lock: p.lock, state: 'solved', how: !z ? 'plain' : z.how === 'shown' ? 'shown' : 'found',
        photos: frags.map((fr, i) => ({ i, dims: [...fr.dims], vals: [...fr.vals], never: !!fr.never, mark: z && i === z.liar ? 'lie' : 'true' })),
      };
    }),
  };
}

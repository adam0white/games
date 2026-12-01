// Paper Pitch at a friends' table: which moves count. The table server (workers/lab-ai) runs this on every move, so a
// seat cannot fill the table's move list with moves the pages would throw away (lab-ny6, 2026-12-01). It mirrors the
// page (main.js newRoomSheet, recordRoomPoint, validRoomMove): a match is first to 2 points on 8 x 10 sheets, the first
// sheet's first mover is seed % 2 and each next sheet's is (seed + points so far) % 2, and a move is one direction the
// mover may draw. Moves already in a list that do not count are skipped, as the page skips them.
import { create, legal, apply } from './sim.js';

// The table rules version this file knows: main.js opens its table with this version. A table on another version
// (a newer page before the server is deployed, or the other way round) is not refereed.
export const REFEREE_VERSION = 1;
const POINTS = 2;

// The sheet after the moves in `log` ([seat, ...ints] each), or null when the match is over.
export function sheetAfter(seed, log) {
  const score = [0, 0];
  let s = create(8, 10, seed % 2);
  for (const [seat, ...ints] of log) {
    if (!s) break;
    if (!counts(s, seat, ints)) continue;
    apply(s, ints[0]);
    if (s.winner >= 0) { score[s.winner]++; s = score[s.winner] < POINTS ? create(8, 10, (seed + score[0] + score[1]) % 2) : null; }
  }
  return s;
}
const counts = (s, seat, ints) => s.turn === seat && ints.length === 1 && legal(s).includes(ints[0]);
// True when seat `seat` may add the move `ints` after `log`.
export function allows(seed, log, seat, ints) {
  const s = sheetAfter(seed, log);
  return !!s && counts(s, seat, ints);
}

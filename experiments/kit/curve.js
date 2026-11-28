// A difficulty gradient for any game: easy at the start, comfortably hard soon, and harder for as long as the
// player keeps going (the owner, 2026-11-28). Two small functions, used together.
//
//   const D = grade(progress, half)        how far along the gradient: 0 at the start, then logarithmic, no ceiling
//   const v = toward(start, limit, D)      one scalar at that point: starts at `start`, nears `limit`, never reaches it
//
// `progress` is the game's one measure of how far the player has come (a rank, a day, a level; never negative).
// `half` is the progress at which D is ln 2, about 0.69; with rate 1 a scalar is then halfway from start to limit.
// Half of all the hardening happens by then; a small `half` front-loads the curve.
// Because a scalar only nears its limit, the limit is a promise in human units ("never under 200 ms") that holds at
// any progress. `rate` above 1 makes one scalar harden sooner than the others, under 1 later.
// A mode that should be faster throughout (a rush, a hard setting) multiplies the rates a scalar feeds, not D.
export const grade = (progress, half = 1) => Math.log1p(Math.max(0, +progress || 0) / half);
export const toward = (start, limit, D, rate = 1) => limit + (start - limit) * Math.exp(-rate * Math.max(0, D));

// Time feathers: a par time for every stage, in game seconds from the first touch. Three stars within the par earns
// the stage's feather. Written by `node bots.mjs pars`: each par is the time of the stage's authored route (1 to 24)
// or of the bots' planner (25 to 40), times 1.25, rounded up to a whole second. bots.mjs fails when this file and
// that rule disagree, so do not edit a number here by hand.
export const PARS = [null, 5, 7, 8, 14, 8, 12, 10, 14, 8, 9, 12, 8, 14, 11, 13, 8, 13, 8, 12, 8, 12, 16, 15, 17, 11, 12, 22, 12, 21, 29, 30, 35, 11, 18, 20, 19, 27, 31, 40, 41];
// A time on the par counts (a tick is 1/60 s, so times are never closer than that to a whole second by accident).
export const swift = (stage, seconds) => Number.isFinite(seconds) && seconds > 0 && seconds <= PARS[stage] + 1e-6;

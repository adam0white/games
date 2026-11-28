import { grade, toward } from '../../kit/curve.js';

export const HZ = 20;
export const FRAME_EVERY = 5;
export const encodeCoordinate = n => Math.round(n * 1000);
const frameTicks = ticks => FRAME_EVERY * Math.max(1, Math.round(ticks / FRAME_EVERY));
export const ROUND_TICKS = 45 * HZ;
export const CRACKER_VALUE = 12;
export const WALK_PER_TICK = 0.22 / HZ;
export const PULL_PER_TICK = 0.105 / HZ;

// Both seats play the table's round. Each doubling of the round adds the
// same difficulty increment. The anchor and sugar window keep their share of the clock.
export function haulDifficulty(round, layout) {
  const pressure = 0.35 * grade(round - 1) / Math.LN2;
  const value = 1 + pressure;
  // exp(-log1p(pressure)) = 1 / value. Preserve the measured curve.
  const gradeForClock = grade(pressure);
  const reserve = layout === 'short-sugar' ? 1 : 3;
  const roundTicks = Math.round(toward(ROUND_TICKS, 0.65 * ROUND_TICKS, gradeForClock));
  return {
    value, roundTicks,
    unlockTick: Math.round(roundTicks * (layout === 'short-sugar' ? 11 : 7) / 45),
    sugarStart: Math.ceil(roundTicks * 0.4),
    sugarEnd: Math.ceil(roundTicks * 2 / 3),
    botStart: frameTicks(toward(10, 0, gradeForClock)),
    botEvery: frameTicks(toward(2 * HZ, 0, gradeForClock)),
    reserve: Math.round(toward(reserve, 0, gradeForClock, 0.5)),
    pullPerTick: toward(PULL_PER_TICK, 0, grade(0.6 * pressure)),
  };
}

// Pay at the nest. A carried grain has no score at the horn.
export function sugarValue(state, tick = state.tick) {
  return tick >= state.difficulty.sugarStart && tick < state.difficulty.sugarEnd ? 3 : 1;
}

// A series gives the previous loser a tenth of a nest-to-centre distance.
export function loserStart(previousLoser) {
  if (previousLoser === 0) return -0.1;
  if (previousLoser === 1) return 0.1;
  return 0;
}

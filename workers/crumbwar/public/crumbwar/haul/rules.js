import { grade, toward } from '../../kit/curve.js';

export const HZ = 20;
export const FRAME_EVERY = 5;
// Once the cracker is home both teams forage until the horn: keep every scoring tick, run them faster.
export const FINAL_HARVEST_SPEED = 8;
export const encodeCoordinate = n => Math.round(n * 1000);
const frameTicks = n => FRAME_EVERY * Math.round(n / FRAME_EVERY);
export const ROUND_TICKS = 45 * HZ;
export const ANTS = 20;
export const SUGAR_BATCH = 10;
export const CRACKER_VALUE = 240;
export const WALK_PER_TICK = 0.22 / HZ;
export const PULL_PER_TICK = 0.016 / HZ;
export const SPENDS = {
  rush: { cost: 10, ticks: 4 * HZ, multiplier: 2 },
  grip: { cost: 20, ticks: 5 * HZ, multiplier: 1.35 },
};

export function canSpend(s, seat, effect) {
  if (!s || (seat !== 0 && seat !== 1) || !Object.hasOwn(SPENDS, effect)) return false;
  if (s.result || s.cracker.owner !== null || s.effects[seat][effect] > s.tick ||
      s.banks[seat] < SPENDS[effect].cost) return false;
  return effect === 'rush' ? s.pull[seat] > s.grips[seat] : s.grips[seat] > 0;
}

// Both seats get the same clock. The bot always observes a published frame,
// waits at least half a second to act, and thinks at most once per second.
export function haulDifficulty(round, layout) {
  const pressure = 0.35 * grade(round - 1) / Math.LN2;
  const gradeForClock = grade(pressure);
  const roundTicks = Math.round(toward(ROUND_TICKS, 0.65 * ROUND_TICKS, gradeForClock));
  return {
    value: 1 + pressure, roundTicks,
    unlockTick: Math.round(roundTicks * (layout === 'short-sugar' ? 11 : 9) / 45),
    sugarStart: Math.ceil(roundTicks * 0.4),
    sugarEnd: Math.ceil(roundTicks * 2 / 3),
    botStart: frameTicks(toward(3 * HZ, 2 * HZ, gradeForClock)),
    botEvery: frameTicks(toward(2.5 * HZ, HZ, gradeForClock)),
    botLag: HZ / 2,
    pullPerTick: toward(PULL_PER_TICK, 0, grade(0.35 * pressure)),
  };
}

export function sugarValue(state, tick = state.tick) {
  return tick >= state.difficulty.sugarStart && tick < state.difficulty.sugarEnd ? 3 : 1;
}

export function loserStart(previousLoser) {
  if (previousLoser === 0) return -0.1;
  if (previousLoser === 1) return 0.1;
  return 0;
}

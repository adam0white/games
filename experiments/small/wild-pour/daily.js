// One UTC calendar day, one repeatable pour. No identity or network storage.
import { fnv1a } from '../../kit/seed.js';
import { onDay } from '../../kit/daily.js';
export const DAILY_KEY = 'wild-pour:daily';
// From TARGETS_FROM the day also picks the line from TARGETS, so no single pour is perfect every day (sweep 2026-12-02:
// a 4.5 s full tilt hit 34 on every date). The targets are 7 apart and three stars need the line +-3, so one pour can
// be perfect on one target's days at most. Each was measured on level 1 (careful bot 60/60 three stars, clumsy thumb
// 57-58/60 wins). Days before TARGETS_FROM keep level 1's own line, so pours already played stay the same.
// A new line goes at the end of TARGETS with a step in TARGET_STEPS (kit/daily.js), so days before it keep their line.
export const TARGETS = [27, 34, 41], TARGETS_FROM = '2026-12-03', TARGET_STEPS = [['', 3]];
// From RULES_FROM the daily plays sim.js's `settle` rules (review 2026-12-07 F4, F14): at the deadline the drops already
// falling land before the verdict, and an empty jug held tipped stops counting as pouring. Earlier days keep the old end.
export const RULES_FROM = '2026-12-10';
export function dailyPour(now = new Date()) {
  const day = now.toISOString().slice(0, 10), seed = fnv1a(day);
  const pour = { day, seed, level: 1 };
  if (day >= TARGETS_FROM) { const lines = onDay(TARGETS, TARGET_STEPS, day); pour.target = lines[fnv1a(day + ':line') % lines.length]; }
  if (day >= RULES_FROM) pour.settle = true;
  return pour;
}
export function validBest(value, day) {
  return value?.v === 1 && value.day === day && Number.isInteger(value.off) && value.off >= 0 &&
    Number.isInteger(value.spilled) && value.spilled >= 0 ? value : null;
}
export function dailyBest(previous, day, state) {
  // A tab finishing yesterday's challenge must not erase today's result.
  if (typeof previous?.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(previous.day) &&
      previous.day > day && validBest(previous, previous.day)) return previous;
  const old = validBest(previous, day);
  if (!state.won) return old;
  const off = Math.abs(state.inGlass - state.L.target), spilled = state.spilled;
  return !old || off < old.off || (off === old.off && spilled < old.spilled)
    ? { v: 1, day, off, spilled } : old;
}

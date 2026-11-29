import { SPENDS } from './rules.js';

export function pullForce(state, tick) {
  const [left, right] = state.grips;
  return right * (state.effects[1].grip >= tick ? SPENDS.grip.multiplier : 1) -
    left * (state.effects[0].grip >= tick ? SPENDS.grip.multiplier : 1);
}

// Only already attached ants count. Advance the same additions as the sim,
// including expiry of each paid grip and the inclusive horn tick.
export function fixedGripBankTicks(s) {
  if (s.result || s.cracker.owner !== null || !s.grips.some(Boolean)) return null;
  let x = s.cracker.x;
  const { unlockTick, roundTicks, pullPerTick } = s.difficulty;
  const boundaries = [s.effects[0].grip, s.effects[1].grip, roundTicks].sort((a,b) => a-b);
  let from = Math.max(s.tick, unlockTick) + 1;
  for (const expiry of boundaries) {
    const end = Math.min(roundTicks, expiry);
    if (end < from) continue;
    const delta = pullForce(s, from) * pullPerTick;
    if (delta) for (let tick = from; tick <= end; tick++) {
      x += delta;
      if (Math.abs(x) >= 1) return tick - s.tick;
    }
    from = end + 1;
  }
  return null;
}

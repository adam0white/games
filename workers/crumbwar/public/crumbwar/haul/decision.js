import { HZ, WALK_PER_TICK } from "./rules.js";

// Project from the displayed positions while the current grip balance holds.
export function decision(state, seat, crewIndex) {
  const crew = state.crews[seat][crewIndex];
  const own = state.grips[seat],
    rival = state.grips[1 - seat];
  const force = own - rival;
  const ticksLeft = Math.max(0, state.difficulty.roundTicks - state.tick);
  const spent = state.cracker.owner !== null || Boolean(state.result);
  const step = (state.grips[1] - state.grips[0]) * state.difficulty.pullPerTick;
  let target = state.cracker.x, x = crew.x, y = crew.y;
  let arrival = crew.phase === "grip" ? 0 : null, bank = null;
  // Walk toward the current rim before moving the load, exactly as one sim tick does.
  // Using a straight intercept would let a sugar crew cut ahead of the moving cracker.
  for (let n = 1; !spent && n <= ticksLeft; n++) {
    if (arrival === null) {
      const dx = target - x, dy = -y, distance = Math.hypot(dx, dy);
      if (distance <= WALK_PER_TICK) arrival = Math.ceil(n / HZ);
      else { x += dx * WALK_PER_TICK / distance; y += dy * WALK_PER_TICK / distance; }
    }
    if (state.tick + n > state.difficulty.unlockTick) target += step;
    if (Math.abs(target) >= 1) { bank = Math.ceil(n / HZ); break; }
    if (arrival !== null && step === 0) break;
  }
  const bankOutcome = spent ? "spent" : bank === null ? "horn" : "bank";
  const arrivalOutcome = !spent && arrival !== null ? "arrival" : bankOutcome;
  return {
    arrival: spent ? null : arrival,
    arrivalOutcome,
    bank,
    bankOutcome,
    force,
    own,
    rival,
    losesGrain: crew.phase === "back",
    spent,
    remaining: Math.ceil(ticksLeft / HZ),
  };
}

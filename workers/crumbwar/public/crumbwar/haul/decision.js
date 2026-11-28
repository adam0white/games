import { HZ, WALK_PER_TICK } from "./rules.js";

// Score on the horn tick, matching stepHaul's sequence and floating-point additions.
export function fixedGripBankTicks(state) {
  const { roundTicks, unlockTick, pullPerTick } = state.difficulty;
  const step = (state.grips[1] - state.grips[0]) * pullPerTick;
  if (!step || state.cracker.owner !== null || state.result) return null;
  let target = state.cracker.x;
  for (let tick = Math.max(state.tick, unlockTick) + 1; tick <= roundTicks; tick++) {
    target += step;
    if (Math.abs(target) >= 1) return tick - state.tick;
  }
  return null;
}

// Project the crew's intercept from its displayed position while the grips hold.
export function decision(state, seat, crewIndex) {
  const crew = state.crews[seat][crewIndex];
  const own = state.grips[seat],
    rival = state.grips[1 - seat];
  const remainingTicks = Math.max(0, state.difficulty.roundTicks - state.tick);
  const spent = state.cracker.owner !== null || Boolean(state.result);
  const step = (state.grips[1] - state.grips[0]) * state.difficulty.pullPerTick;
  // Frames publish the exact sim forecast before coordinates are rounded. A
  // published null means the horn wins even if the displayed rim rounds up.
  const bankTicks = 'bankTicks' in state.cracker ? state.cracker.bankTicks : fixedGripBankTicks(state);
  let target = state.cracker.x, x = crew.x, y = crew.y;
  let arrivalTicks = !spent && crew.phase === "grip" ? 0 : null;
  const lastTick = bankTicks ?? remainingTicks;
  for (let n = 1; !spent && arrivalTicks === null && n <= lastTick; n++) {
    const dx = target - x, dy = -y, distance = Math.hypot(dx, dy);
    if (distance <= WALK_PER_TICK) arrivalTicks = n;
    else { x += dx * WALK_PER_TICK / distance; y += dy * WALK_PER_TICK / distance; }
    if (state.tick + n > state.difficulty.unlockTick) target += step;
  }
  const bankOutcome = spent ? "spent" : bankTicks === null ? "horn" : "bank";
  return {
    arrival: arrivalTicks === null ? null : Math.ceil(arrivalTicks / HZ),
    arrivalTicks,
    arrivalOutcome: arrivalTicks === null ? bankOutcome : "arrival",
    bank: bankTicks === null ? null : Math.ceil(bankTicks / HZ),
    bankOutcome,
    force: own - rival,
    own,
    rival,
    losesGrain: crew.phase === "back",
    spent,
    remaining: Math.ceil(remainingTicks / HZ),
  };
}

import { ANTS, setPull, stepHaul, sugarValue, walkToNest } from './sim.js';

// The simulation writes these fields. The layout, clock rules and effect
// expiries can be shared because forecasts issue no further purchases.
function project(state, seat, target) {
  const s = {
    ...state, cracker: { ...state.cracker }, banks: [...state.banks], grips: [...state.grips],
    crews: state.crews.map(team => team.map(ant => ({ ...ant }))),
    deliveries: state.deliveries.map(d => ({ ...d })), pull: [...state.pull],
    assigned: [...state.assigned],
    dust: [0, 0], ledger: [...state.banks], // The rival's ledger does not affect travel.
  };
  setPull(s, seat, target);
  return s;
}

function traceArrival(s, arrived) {
  const start = s.tick;
  let reached = false;
  const observe = () => { reached = arrived(); };
  while (!reached && s.tick < s.difficulty.roundTicks && !s.result && s.cracker.owner === null)
    stepHaul(s, undefined, observe);
  if (reached) return { ropeTicks: s.tick - start, blockedBy: null };
  return { ropeTicks: null, blockedBy: s.cracker.owner === null ? 'horn' : 'bank' };
}

export function forecastSentAnt(state, seat) {
  const target = state.pull[seat];
  if (state.grips[seat] === target && state.assigned[seat] === target)
    return { ropeTicks: 0, blockedBy: null };
  const s = project(state, seat, target);
  const inbound = s.crews[seat].slice(0, target).filter(ant => ant.phase !== 'grip');
  if (inbound.length === 0) return { ropeTicks: 0, blockedBy: null };
  return traceArrival(s, () => inbound.some(ant => ant.phase === 'grip'));
}

function grainPayoff(state, seat, ant, firstTick) {
  const runner = { ...ant };
  for (let tick = firstTick; tick <= state.difficulty.roundTicks; tick++) {
    if (walkToNest(runner, seat)) return { deliveryTicks: tick - state.tick, points: sugarValue(state, tick) };
  }
  return { deliveryTicks: null, points: 0 };
}

export function forecastNextAnt(state, seat) {
  const target = state.pull[seat];
  if (target >= ANTS || state.result || state.cracker.owner !== null) return null;
  // reassign fills the roster in index order. target is the one extra ant,
  // including when earlier recruits or recalls are still working through the queue.
  const index = target;
  const s = project(state, seat, target + 1);
  const ant = s.crews[seat][index];
  const currentGrain = ant.phase === 'back';
  let load = ant.job === 'haul' ? 'hauling' : 'none';
  let deliveryTicks = null, points = 0, keptGrain = null;
  // Keep the sugar runner's last position until it actually receives its order.
  // Earlier recruits can give this runner time to pick up or deliver a grain.
  const runner = { ...ant };
  const observe = () => {
    if (ant.job === 'sugar') {
      if (currentGrain && !keptGrain && runner.phase === 'back' && ant.phase === 'out')
        keptGrain = { deliveryTicks: s.tick - state.tick, points: sugarValue(s) };
      Object.assign(runner, ant);
      return false;
    }
    if (load === 'none') {
      load = runner.phase === 'back' ? 'grain' : 'empty';
      if (load === 'grain') ({ deliveryTicks, points } = grainPayoff(state, seat, runner, s.tick));
    }
    return ant.phase === 'grip';
  };
  const arrival = ant.phase === 'grip' ? { ropeTicks: 0, blockedBy: null } : traceArrival(s, observe);
  // A bank cancels queued orders but sugar keeps scoring until the horn.
  if (currentGrain && load === 'none' && !keptGrain)
    keptGrain = grainPayoff(state, seat, state.crews[seat][index], state.tick + 1);
  return { index, ...arrival, load, deliveryTicks, points, keptGrain };
}

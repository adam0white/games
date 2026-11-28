// The authoritative room and paired measurements run this fixed-step simulation.
// Signed world distance increases from the left nest (-1) to the right (+1).
import { HZ, encodeCoordinate, WALK_PER_TICK, CRACKER_VALUE, haulDifficulty, sugarValue } from './rules.js';
import { decision, fixedGripBankTicks } from './decision.js';
export { HZ, ROUND_TICKS, CRACKER_VALUE, WALK_PER_TICK, PULL_PER_TICK, haulDifficulty, sugarValue } from './rules.js';

const nest = seat => seat * 2 - 1;

function crewAt(x) {
  return { x, y: 0, job: 'idle', phase: 'ready' };
}

export function createHaul(seed = 1, { round = 1, layout, disableCrewForce = null } = {}) {
  // Both nests are equidistant from the rim and their own sugar.
  const hash = Math.imul((seed ^ 0x9e3779b9) >>> 0, 2654435761) >>> 0;
  const jitter = (hash / 0xffffffff - 0.5) * 0.07;
  layout ??= seed % 2 ? 'short-haul' : 'short-sugar';
  const short = layout === 'short-haul';
  const distance = (short ? 0.79 : 0.20) + jitter;
  const sugar = [0, 1].map(seat => ({
    x: nest(seat) * (1 - distance * 0.6),
    y: distance * 0.8,
  }));
  return {
    tick: 0, seed, layout, difficulty: haulDifficulty(round, layout), sugar, banks: [0, 0], grips: [0, 0],
    cracker: { x: 0, owner: null, dir: 0 },
    crews: [0, 1].map(seat => [crewAt(nest(seat)), crewAt(nest(seat))]),
    deliveries: [{ sugar: 0, cracker: 0 }, { sugar: 0, cracker: 0 }],
    result: null, lastBank: null, decisive: null,
    // Used only by the measurement intervention, to uncouple attachment from force.
    disableCrewForce, botView: null,
  };
}

function send(emit, state, type, fields) {
  if (emit) emit({ type, tick: state.tick, ...fields });
}

function majority(s, emit) {
  let difference = s.grips[1] - s.grips[0];
  const disabled = s.disableCrewForce;
  if (disabled && s.crews[disabled[0]][disabled[1]].phase === 'grip') difference -= nest(disabled[0]);
  const direction = Math.sign(difference);
  if (s.cracker.dir !== direction) {
    s.cracker.dir = direction;
    send(emit, s, 'majority', { dir: direction, grips: [...s.grips] });
  }
  return difference;
}

// A repeated tap on the current task is idempotent. A sugar order repeats until redirected.
// Redirecting a loaded crew abandons its grain and starts travel from its position.
export function orderCrew(s, seat, crew, job, emit) {
  if (s.result || (seat !== 0 && seat !== 1) || (crew !== 0 && crew !== 1)) return false;
  if (job !== 'haul' && job !== 'sugar') return false;
  if (job === 'haul' && s.cracker.owner !== null) return false;
  const c = s.crews[seat][crew];
  if (c.job === job) return false;
  const previous = c.job;
  const attached = c.phase === 'grip';
  c.job = job;
  c.phase = job === 'sugar' ? 'out' : 'approach';
  send(emit, s, 'order', { seat, crew, job, previous });
  if (attached) {
    s.grips[seat]--;
    send(emit, s, 'grip', { seat, crew, attached: false });
    majority(s, emit);
  }
  return true;
}

function walk(c, x, y) {
  const dx = x - c.x, dy = y - c.y;
  const distance = Math.hypot(dx, dy);
  if (distance <= WALK_PER_TICK) {
    c.x = x;
    c.y = y;
    return true;
  }
  c.x += WALK_PER_TICK * dx / distance;
  c.y += WALK_PER_TICK * dy / distance;
  return false;
}

function bank(s, seat, crew, kind, value, emit) {
  const oldLead = Math.sign(s.banks[1] - s.banks[0]);
  s.banks[seat] += value;
  s.deliveries[seat][kind]++;
  s.lastBank = { tick: s.tick, seat, crew, kind, value };
  const lead = Math.sign(s.banks[1] - s.banks[0]);
  if (oldLead !== lead) s.decisive = lead === 0 ? null : s.lastBank;
  send(emit, s, 'bank', { seat, crew, kind, value, banks: [...s.banks] });
}

function releaseHaulers(s, emit) {
  for (const seat of [0, 1]) for (const [crew, c] of s.crews[seat].entries()) {
    if (c.job !== 'haul') continue;
    if (c.phase === 'grip') {
      s.grips[seat]--;
      send(emit, s, 'grip', { seat, crew, attached: false });
    }
    const harvest = s.cracker.owner !== null;
    c.job = harvest ? 'sugar' : 'idle';
    c.phase = harvest ? 'out' : 'home';
  }
  majority(s, emit);
}

export function stepHaul(s, emit) {
  if (s.result) return;
  s.tick++;
  for (const seat of [0, 1]) for (const [crew, c] of s.crews[seat].entries()) {
    switch (c.phase) {
      case 'approach':
        if (walk(c, s.cracker.x, 0)) {
          c.phase = 'grip';
          s.grips[seat]++;
          send(emit, s, 'grip', { seat, crew, attached: true });
        }
        break;
      case 'out':
        if (walk(c, s.sugar[seat].x, s.sugar[seat].y)) {
          c.phase = 'back';
          send(emit, s, 'pickup', { seat, crew });
        }
        break;
      case 'home':
      case 'back':
        if (walk(c, nest(seat), 0)) {
          if (c.phase === 'back') {
            bank(s, seat, crew, 'sugar', sugarValue(s), emit);
            c.phase = 'out';
          } else {
            c.phase = 'ready';
            c.job = 'idle';
          }
        }
        break;
    }
  }
  if (s.cracker.owner === null) {
    const force = majority(s, emit);
    if (s.tick > s.difficulty.unlockTick) s.cracker.x = Math.max(-1, Math.min(1, s.cracker.x + s.difficulty.pullPerTick * force));
    for (const team of s.crews) for (const c of team) if (c.phase === 'grip') c.x = s.cracker.x;
    if (Math.abs(s.cracker.x) === 1) {
      const owner = s.cracker.x > 0 ? 1 : 0;
      s.cracker.owner = owner;
      bank(s, owner, null, 'cracker', CRACKER_VALUE, emit);
      releaseHaulers(s, emit);
    }
  }
  const lead = Math.sign(s.banks[1] - s.banks[0]);
  if (s.tick === s.difficulty.roundTicks) {
    const winner = lead === 0 ? null : lead > 0 ? 1 : 0;
    if (s.cracker.owner === null) releaseHaulers(s, emit);
    s.result = { winner };
    send(emit, s, 'horn', { winner, banks: [...s.banks] });
  }
  if (!s.result && s.tick >= s.difficulty.botStart &&
      (s.tick - s.difficulty.botStart) % s.difficulty.botEvery === 0) {
    // These decisions fall on the 4 Hz frame boundary. Capture first so an
    // order arriving between this broadcast and the next tick stays private.
    const visible = n => encodeCoordinate(n) / 1000;
    s.botView = {
      tick: s.tick, difficulty: s.difficulty, grips: [...s.grips],
      cracker: { ...s.cracker, x: visible(s.cracker.x), bankTicks: fixedGripBankTicks(s) },
      crews: s.crews.map(team => team.map(c => ({
        phase: c.phase, x: visible(c.x), y: visible(c.y),
      }))),
      sugarTrips: s.deliveries.map(d => d.sugar),
    };
  }
}

// Orders use only the clock, our banked trips, crew positions, visible grips
// and the same intercept forecast shown to a player. The bot cannot see future orders.
export function botOrders(s, seat, emit) {
  const { botStart, botEvery, reserve, pullPerTick, unlockTick, roundTicks } = s.difficulty;
  if (s.result || s.tick < botStart || (s.tick - botStart) % botEvery) return;
  const view = s.botView;
  if (!view || view.tick !== s.tick) return;
  if (view.cracker.owner !== null) {
    for (const crew of [0, 1]) orderCrew(s, seat, crew, 'sugar', emit);
    return;
  }
  orderCrew(s, seat, 0, 'haul', emit);
  let reinforce = false;
  if (view.sugarTrips[seat] >= reserve) {
    const forecast = decision(view, seat, 1);
    const leadCrewAttached = Number(view.crews[seat][0].phase === 'grip');
    const rivalGrips = view.grips[1 - seat];
    if (forecast.arrivalTicks !== null) {
      // decision only reports intercepts up to and including a bank or horn.
      const canDefend = rivalGrips > leadCrewAttached;
      const pulling = view.crews[seat][1].phase === 'grip';
      const firstPull = Math.max(unlockTick + 1, view.tick + Math.max(1, forecast.arrivalTicks));
      const pullTicks = Math.ceil((1 - nest(seat) * view.cracker.x) / pullPerTick);
      // On arrival the new grip pulls immediately. A bank on the horn scores.
      const canFinish = pulling ? view.cracker.bankTicks !== null : firstPull + pullTicks - 1 <= roundTicks;
      const canBreakStall = leadCrewAttached && rivalGrips === leadCrewAttached && canFinish;
      reinforce = canDefend || canBreakStall;
    }
  }
  orderCrew(s, seat, 1, reinforce ? 'haul' : 'sugar', emit);
}

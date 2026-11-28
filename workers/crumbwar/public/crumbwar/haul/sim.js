// The authoritative room and paired measurements run this fixed-step simulation.
// Signed world distance increases from the left nest (-1) to the right (+1).
export const HZ = 20;
export const ROUND_TICKS = 45 * HZ;
export const CRACKER_VALUE = 12;
export const WALK_PER_TICK = 0.22 / HZ;
export const PULL_PER_TICK = 0.105 / HZ;
const nest = seat => seat * 2 - 1;

// Both seats play the table's round. Each doubling of the round adds the
// same Haul difficulty increment; the first round retains the measured rules.
export function haulDifficulty(round, layout) {
  const value = 1 + 0.35 * Math.log2(round);
  const reserve = layout === 'short-sugar' ? 1 : 3;
  return {
    value,
    botStart: Math.max(1, Math.round(10 / value)),
    botEvery: Math.max(1, Math.round(2 * HZ / value)),
    reserve: Math.round(reserve / Math.sqrt(value)),
    pullPerTick: PULL_PER_TICK / (1 + 0.6 * (value - 1)),
    roundTicks: Math.round(ROUND_TICKS * (0.65 + 0.35 / value)),
  };
}

function crewAt(x) {
  return { x, y: 0, job: 'idle', phase: 'ready' };
}

export function createHaul(seed = 1, { round = 1, layout, nearSeat = 0, disableCrewForce = null } = {}) {
  // Vary route distances within each layout. A seat swap reflects all geometry.
  const hash = Math.imul((seed ^ 0x9e3779b9) >>> 0, 2654435761) >>> 0;
  const jitter = (hash / 0xffffffff - 0.5) * 0.07;
  layout ??= seed % 2 ? 'short-haul' : 'short-sugar';
  const short = layout === 'short-haul';
  const distance = (short ? 0.79 : 0.265) + jitter;
  // Limit the opening head start so a delayed reinforcement can still arrive.
  const offset = short ? 0.15 + Math.min(0, jitter) : 0.1 + jitter;
  const sugar = [0, 1].map(seat => ({
    x: nest(seat) * (1 - distance * 0.6),
    y: distance * 0.8,
  }));
  return {
    tick: 0, seed, layout, difficulty: haulDifficulty(round, layout), sugar, banks: [0, 0], grips: [0, 0],
    cracker: { x: nest(nearSeat) * offset, owner: null, dir: 0 },
    crews: [0, 1].map(seat => [crewAt(nest(seat)), crewAt(nest(seat))]),
    deliveries: [{ sugar: 0, cracker: 0 }, { sugar: 0, cracker: 0 }],
    result: null, lastBank: null, decisive: null,
    // Used only by the measurement intervention, to uncouple attachment from force.
    disableCrewForce,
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

// A repeated tap on the current task is idempotent. Each sugar order pays once.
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
  s.banks[seat] += value;
  s.deliveries[seat][kind]++;
  s.lastBank = { tick: s.tick, seat, crew, kind, value };
  send(emit, s, 'bank', { seat, crew, kind, value, banks: [...s.banks] });
  return s.lastBank;
}

export function stepHaul(s, emit) {
  if (s.result) return;
  s.tick++;
  const oldLead = Math.sign(s.banks[1] - s.banks[0]);
  const deposits = [null, null];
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
          if (c.phase === 'back') deposits[seat] = bank(s, seat, crew, 'sugar', 1, emit);
          c.phase = 'ready';
          c.job = 'idle';
        }
        break;
    }
  }
  if (s.cracker.owner === null) {
    const force = majority(s, emit);
    s.cracker.x = Math.max(-1, Math.min(1, s.cracker.x + s.difficulty.pullPerTick * force));
    for (const team of s.crews) for (const c of team) if (c.phase === 'grip') c.x = s.cracker.x;
    if (Math.abs(s.cracker.x) === 1) {
      const owner = s.cracker.x > 0 ? 1 : 0;
      s.cracker.owner = owner;
      deposits[owner] = bank(s, owner, null, 'cracker', CRACKER_VALUE, emit);
      for (const seat of [0, 1]) for (const [crew, c] of s.crews[seat].entries()) {
        if (c.job !== 'haul') continue;
        if (c.phase === 'grip') {
          s.grips[seat]--;
          send(emit, s, 'grip', { seat, crew, attached: false });
        }
        c.job = 'idle';
        c.phase = 'home';
      }
      majority(s, emit);
    }
  }
  const lead = Math.sign(s.banks[1] - s.banks[0]);
  if (oldLead !== lead) s.decisive = lead === 0 ? null : deposits[lead > 0 ? 1 : 0];
  if (s.tick === s.difficulty.roundTicks) {
    const winner = lead === 0 ? null : lead > 0 ? 1 : 0;
    s.result = { winner };
    send(emit, s, 'horn', { winner, banks: [...s.banks] });
  }
}

// The lead file contests the prize. Its partner banks a reserve before joining.
// Later rounds let the bot react sooner and contest with fewer grains banked.
export function botOrders(s, seat, emit) {
  const { botStart, botEvery, reserve } = s.difficulty;
  if (s.result || s.tick < botStart || (s.tick - botStart) % botEvery) return;
  const enemy = s.crews[1 - seat];
  const reinforce = s.deliveries[seat].sugar >= reserve && enemy.every(c => c.job === 'haul');
  for (const [crew, c] of s.crews[seat].entries()) {
    if (c.job === 'sugar') continue;
    const haul = s.cracker.owner === null && (crew === 0 || reinforce);
    orderCrew(s, seat, crew, haul ? 'haul' : 'sugar', emit);
  }
}

// Each policy gets exactly one public frame per quarter-second. Memory belongs to one seat and round.
import { ANTS, CRACKER_VALUE, HZ, SPENDS, SUGAR_BATCH, WALK_PER_TICK, canSpend, sugarValue } from './rules.js';
import { practiceInput } from './practice.js';
import { rivalPlan } from './rival.js';

const pull = (s, seat, n) => n === s.pull[seat] ? null : [s.round, 'pull', n];
const spend = (s, seat, effect) => canSpend(s, seat, effect) ? [s.round, 'spend', effect] : null;

// Vary the commitment once per opening. Both seats draw the same style on a mirrored seed.
function draw(seed, salt) {
  let n = Math.imul(seed ^ salt, 0x45d9f3b);
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  return ((n ^ (n >>> 16)) >>> 0) / 0x100000000;
}

function practice({ state: s }, memory) {
  const order = practiceInput(s.tick);
  return { order: order && [s.round, ...order.slice(1)], memory };
}

// An opening is drawn once from a bot's calibrated repertoire. It never depends on who occupies the other seat.
function choose(seed, salt, openings) {
  const value = draw(seed, salt);
  return openings.find(([threshold]) => threshold > value);
}

// Cumulative frequency, starting guard, response to rope pressure.
const pollenOpenings = [[0.432, 2, 'late'], [0.729, 5, 'deny'], [1, 8, 'deny']];
function pollen({ state: s }, previous, seat, seed) {
  const [, guard, response] = choose(seed, 71, pollenOpenings);
  const enemy = s.pull[1 - seat];
  const pressure = (1 - 2 * seat) * s.cracker.x;
  const reinforce = previous || pressure > 0.3 || (response !== 'late' && enemy >= 12 && s.tick >= 3 * HZ);
  let target = sugarValue(s) === 3 ? Math.max(0, guard - 2) : guard;
  if (reinforce) target = response === 'deny' ? Math.max(guard, enemy - 1) : Math.min(ANTS, enemy + 4);
  let order = null;
  if (s.tick % HZ === 0) {
    order = pull(s, seat, target);
    if (!order && reinforce && response !== 'deny') order = spend(s, seat, 'grip');
  }
  return { order, memory: Boolean(reinforce) };
}

// Cumulative frequency, opening time in seconds, pullers, purchases.
const tugOpenings = [[0.34, 16, 16, null], [0.628, 6, 16, 'rush'], [0.908, 6, 18, 'rush'], [1, 8, 16, 'both']];
function tug({ state: s }, memory, seat, seed) {
  const [, wait, strength, purchase] = choose(seed, 97, tugOpenings);
  let order = null;
  if (s.tick >= wait * HZ) order = pull(s, seat, strength);
  if (!order && s.tick > wait * HZ && s.tick % (HZ / 2) === 0) {
    if (purchase === 'rush' || purchase === 'both') order = spend(s, seat, 'rush');
    if (!order && purchase === 'both' && s.pull[1 - seat] >= strength) {
      order = spend(s, seat, 'grip');
    }
  }
  return { order, memory };
}

// Cumulative frequency, push size, earliest funded push in seconds.
const tempoOpenings = [[0.061, 16, 0], [0.268, 16, 21], [0.295, 18, 0], [1, 20, 5]];
function tempo({ state: s }, stage = 0, seat, seed) {
  const [, strength, wait] = choose(seed, 53, tempoOpenings);
  if (stage === 0 && s.tick >= wait * HZ && s.banks[seat] >= SPENDS.rush.cost) {
    return { order: pull(s, seat, strength), memory: 1 };
  }
  if (stage === 1) {
    const order = spend(s, seat, 'rush');
    return { order, memory: (order || s.grips[seat] >= strength) ? 2 : stage };
  }
  if (stage === 2 && s.grips[seat] >= strength - 2) {
    const order = spend(s, seat, 'grip');
    return { order, memory: order ? 3 : stage };
  }
  return { order: null, memory: stage };
}

function countFood(s, events, memory) {
  const banks = [...(memory?.banks ?? [0, 0])], grains = [...(memory?.grains ?? [0, 0])];
  for (const e of events) {
    if (e.type === 'spend') banks[e.seat] -= e.cost;
    if (e.type !== 'bank') continue;
    if (e.kind === 'cracker') { banks[e.seat] += e.value; continue; }
    const value = sugarValue(s, e.tick);
    grains[e.seat] += e.value / value;
    const settled = grains[e.seat] - grains[e.seat] % SUGAR_BATCH;
    banks[e.seat] += settled * value;
    grains[e.seat] -= settled;
  }
  return { banks, grains };
}

function rival({ state: s, events, humans }, previous, seat) {
  const { banks, grains } = countFood(s, events, previous);
  let plan = previous?.plan, followup = previous?.followup;
  const { botStart, botLag, botEvery } = s.difficulty;
  if (s.tick >= botStart - botLag && (s.tick - botStart + botLag) % botEvery === 0) {
    const tick = s.tick + botLag;
    const v = { ...s, x: s.cracker.x, banks };
    plan = { tick, ...rivalPlan(v, seat, s.layout, s.difficulty, tick) };
  }
  let order = null;
  if (followup?.tick === s.tick) {
    order = [s.round, 'spend', followup.effect];
    followup = null;
  }
  if (plan?.tick === s.tick) {
    order = pull(s, seat, plan.target);
    if (plan.effect && !order) order = [s.round, 'spend', plan.effect];
    else if (plan.effect && !humans?.[seat]) followup = { tick: s.tick + botLag, effect: plan.effect };
    plan = null;
  }
  return { order, memory: { banks, grains, plan, followup } };
}

// Compare the horn margin of harvesting, holding enough rope to deny a bank,
// and attacking. Travel consumes the first part of the available pulling time.
const marshalOpenings = [[0.63, 16], [1, 20]];
function marshal({ state: s }, memory = {}, seat, seed) {
  const [, strength] = choose(seed, 131, marshalOpenings);
  const foe = 1 - seat, side = 2 * seat - 1;
  const advantage = side * s.cracker.x;
  const long = s.layout === 'short-haul';
  if (memory.started === undefined) {
    if (s.tick < 4 * HZ || (long && s.banks[seat] < SPENDS.rush.cost)) return { order: null, memory };
    return { order: pull(s, seat, long ? strength : Math.min(16, strength)), memory: { started: s.tick } };
  }
  if (long && !memory.sprinted) {
    const order = spend(s, seat, 'rush');
    if (order) return { order, memory: { ...memory, sprinted: true } };
  }
  if (s.tick % (2 * HZ) || s.tick < memory.started + 4 * HZ) return { order: null, memory };
  const premium = sugarValue(s) === 3;
  const enemy = s.pull[foe];
  const threatened = enemy >= s.pull[seat] && s.grips[foe] >= 6 && advantage < 0.15;
  const contestedGrip = advantage < 0.08 && s.grips[foe] >= s.grips[seat] - 1 && (!premium || advantage < -0.35);
  if ((threatened || contestedGrip) && s.grips[seat] >= 6) {
    const order = spend(s, seat, 'grip');
    if (order) return { order, memory };
  }
  const { roundTicks, unlockTick, pullPerTick, sugarStart, sugarEnd } = s.difficulty;
  const remaining = roundTicks - s.tick;
  const travel = Math.ceil((1 - advantage) / WALK_PER_TICK);
  const pulling = Math.max(1, roundTicks - Math.max(s.tick + travel, unlockTick));
  const deny = Math.max(0, enemy - Math.floor((1 + advantage) / (pulling * pullPerTick)));
  const candidates = [0, deny, Math.min(ANTS, enemy + Math.ceil((1 - advantage) / (pulling * pullPerTick)) + 2), ANTS];
  const pile = s.sugar[seat];
  const trip = 2 * Math.hypot(side - pile.x, pile.y) / WALK_PER_TICK;
  const premiumTicks = Math.max(0, Math.min(roundTicks, sugarEnd) - Math.max(s.tick, sugarStart));
  let best = -Infinity, target = 0;
  for (const count of candidates) {
    const force = count - enemy;
    const distance = force > 0 ? 1 - advantage : 1 + advantage;
    const toBank = force ? distance / (Math.abs(force) * pullPerTick) : Infinity;
    const winner = toBank <= pulling ? Math.sign(force) : 0;
    const contested = winner ? Math.min(remaining, remaining - pulling + toBank) : remaining;
    const food = (enemy - count) * (contested / trip) * (1 + 2 * premiumTicks / remaining);
    const score = winner * CRACKER_VALUE + food;
    if (score > best) { best = score; target = count; }
  }
  if (target === s.pull[seat] && target > s.grips[seat] + 4) {
    const order = spend(s, seat, 'rush');
    if (order) return { order, memory };
  }
  // Keep the opening's rope reserve while the other crew can still reinforce.
  const minimum = long ? 18 : premium ? 14 : 16;
  return { order: pull(s, seat, Math.max(minimum, target)), memory };
}

export const BOTS = Object.fromEntries(Object.entries({ practice, pollen, tug, tempo, rival, marshal })
  .map(([id, policy]) => [id, { decide(view, memory, seat, seed) {
    if (view.state.cracker.owner !== null || view.state.result) return { order: null, memory };
    return policy(view, memory, seat, seed);
  } }]));

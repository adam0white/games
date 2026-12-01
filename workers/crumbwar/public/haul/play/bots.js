// Each policy gets exactly one public frame per quarter-second. Memory belongs to one seat and round.
import { ANTS, CRACKER_VALUE, FRAME_EVERY, HZ, SPENDS, SUGAR_BATCH, WALK_PER_TICK, canSpend, sugarValue } from './rules.js';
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
const pollenOpenings = [[0.45, 2, 'late'], [0.71, 5, 'deny'], [1, 8, 'deny']];
function pollen({ state: s }, previous, seat, seed) {
  const [, guard, response] = choose(seed, 71, pollenOpenings);
  const enemy = s.pull[1 - seat];
  const pressure = (1 - 2 * seat) * s.cracker.x;
  const reinforce = previous || pressure > .26 || (response !== 'late' && enemy >= 12 && s.tick >= 3 * HZ);
  let target = sugarValue(s) === 3 ? Math.max(0, guard - 2) : guard;
  if (reinforce) target = response === 'deny' ? Math.max(guard, enemy - 1) : Math.min(ANTS, enemy + 4);
  let order = null;
  if (s.tick % HZ === 0) {
    order = pull(s, seat, target);
    if (!order && reinforce && response !== 'deny') order = spend(s, seat, 'grip');
  }
  return { order, memory: Boolean(reinforce) };
}

// On either layout a farther sugar pile means a larger rope crew. Base the
// decision on the same published coordinates the player sees.
function sugarOffset(s, seat) {
  return s.sugar[seat].y - (s.layout === 'short-haul' ? .564 : .244);
}

function tug({ state: s }, memory, seat) {
  if (s.tick === HZ) return { order: pull(s, seat, 12), memory };
  const distance = sugarOffset(s, seat);
  const fullCrewAt = s.layout === 'short-haul' ? .032 : .056;
  const crew = distance < .015 ? 2 : distance < .030 ? 12 : distance < fullCrewAt ? 16 : ANTS;
  let order = null;
  if (s.tick >= 7 * HZ && s.tick % (HZ / 2) === 0) order = pull(s, seat, crew);
  if (!order && s.tick > 7 * HZ && s.tick % (HZ / 2) === 0 && s.grips[seat] >= crew - 2) {
    order = spend(s, seat, 'grip');
  }
  return { order, memory };
}

function tempo({ state: s }, memory, seat) {
  if (s.tick === HZ) return { order: pull(s, seat, 2), memory };
  const distance = sugarOffset(s, seat);
  const crew = distance < .014 ? 4 : distance < .048 ? 18 : ANTS;
  let order = null;
  if (s.tick >= 6 * HZ && s.tick % (HZ / 2) === 0) order = pull(s, seat, crew);
  if (!order && s.tick > 6 * HZ && s.tick % (HZ / 2) === 0) {
    order = spend(s, seat, 'rush');
    if (!order && s.grips[seat] >= crew - 2) order = spend(s, seat, 'grip');
  }
  return { order, memory };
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
// The first group releases a forager during premium sugar on short-haul.
const marshalOpenings = [[.32, 16, true], [.88, 16, false], [1, 20, false]];
function marshal({ state: s }, memory = {}, seat, seed) {
  const [, strength] = choose(seed, 131, marshalOpenings);
  const foe = 1 - seat, side = 2 * seat - 1;
  const advantage = side * s.cracker.x;
  const long = s.layout === 'short-haul';
  if (memory.started === undefined) {
    if (s.tick === 2 * HZ) return { order: pull(s, seat, 1), memory };
    if (s.tick < (long ? 4.5 : 4) * HZ) return { order: null, memory };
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

// Once the cracker is moving, leave enough pullers to keep it from reaching
// the other nest before the horn. A Sprint can move the first grips forward.
function defensiveCrew(s, seat) {
  const advantage = (2 * seat - 1) * s.cracker.x;
  const remaining = s.difficulty.roundTicks - Math.max(s.tick, s.difficulty.unlockTick);
  const spare = Math.floor((1 + advantage - .12) / (s.difficulty.pullPerTick * remaining));
  return Math.max(0, Math.min(ANTS, s.pull[1 - seat] - spare));
}

// Keep enough foragers on the long sugar trip to finance the first Sprint.
function savingForSprint(s, seat) {
  return s.layout === 'short-haul' && s.banks[seat] < SPENDS.rush.cost && s.pull[seat] <= ANTS / 2 &&
    s.tick >= 4.5 * HZ && s.tick <= 7.5 * HZ;
}

function coverOrder(s, seat) {
  const long = s.layout === 'short-haul';
  const saving = s.tick < 7.5 * HZ && savingForSprint(s, seat);
  const order = pull(s, seat, saving ? 9 : defensiveCrew(s, seat));
  if (!order && long && s.tick >= 6 * HZ && s.tick <= 9 * HZ && s.pull[seat] - s.grips[seat] > 6) {
    return spend(s, seat, 'rush');
  }
  return order;
}

function contestOpening(policy, coverChance, salt) {
  return (view, memory = {}, seat, seed) => {
    const s = view.state, enemy = s.pull[1 - seat];
    // Include both ends of a two-second window so staged reinforcements add up.
    const trail = [...(memory.trail ?? []), enemy].slice(-(2 * HZ / FRAME_EVERY + 1));
    const previous = trail.at(-2) ?? 0;
    // A slow build-up can reach parity without a large jump in any one window.
    const increases = enemy < previous ? 0 : (memory.increases ?? 0) + Number(enemy > previous);
    const caughtUp = enemy === s.pull[seat] && increases >= 3;
    const pressure = enemy >= 15 && (enemy - Math.min(...trail) >= 9 || enemy > s.pull[seat] || caughtUp);
    const surge = enemy >= 12 && (memory.surge || (pressure && s.tick < s.difficulty.unlockTick));
    const next = { trail, increases, surge: Boolean(surge), base: memory.base };
    const advantage = (2 * seat - 1) * s.cracker.x;
    if (policy === tempo && enemy >= ANTS / 2 && savingForSprint(s, seat)) {
      return { order: pull(s, seat, 9), memory: next };
    }
    if (surge && enemy >= 15 && s.tick >= 3 * HZ && (draw(seed, salt) < coverChance || advantage < -.45)) {
      if (policy === marshal && !next.base?.started) next.base = { started: s.tick };
      return { order: coverOrder(s, seat), memory: next };
    }

    if (policy === marshal && !surge && enemy >= 8) {
      const long = s.layout === 'short-haul';
      const [, , harvest] = choose(seed, 131, marshalOpenings);
      if (long ? harvest && s.tick >= s.difficulty.sugarStart : s.tick >= 7 * HZ) {
        let order = null;
        if (s.tick % HZ === 0) {
          order = pull(s, seat, long ? enemy - 1 : 16);
          if (!order && !long && s.grips[seat] >= 8) order = spend(s, seat, 'grip');
        }
        return { order, memory: next };
      }
    }
    if (s.tick === 3 * HZ) {
      if (enemy >= 8 && enemy < 16 && s.pull[seat] < 8) return { order: pull(s, seat, 8), memory: next };
      if (enemy >= 3 && enemy < 8 && s.pull[seat] < 6) return { order: pull(s, seat, 6), memory: next };
    }
    const base = policy(view, memory.base, seat, seed);
    return { order: base.order, memory: { ...next, base: base.memory } };
  };
}

// Plan for a future clock tick using the public frame that is visible now.
// Deliver that exact order when due, even if the opponent has since moved.
function delayed(policy, opening) {
  return (view, memory = {}, seat, seed) => {
    const { tick, difficulty } = view.state;
    const due = tick + difficulty.botLag;
    const pending = memory.pending ?? [];
    const order = tick === 0 && opening ? opening(view.state, seat, seed) :
      pending.find(plan => plan.tick === tick)?.order ?? null;
    const queue = pending.filter(plan => plan.tick > tick);
    if (due >= difficulty.roundTicks) return { order, memory: { base: memory.base, pending: queue } };
    const next = policy({ state: { ...view.state, tick: due } }, memory.base, seat, seed);
    if (next.order) queue.push({ tick: due, order: next.order });
    return { order, memory: { base: next.memory, pending: queue } };
  };
}

const policies = {
  practice,
  pollen: delayed(pollen, (s, seat, seed) => pull(s, seat, choose(seed, 71, pollenOpenings)[1])),
  tug: delayed(contestOpening(tug, .50, 3181)),
  tempo: delayed(contestOpening(tempo, .60, 113)),
  rival,
  marshal: delayed(contestOpening(marshal, .87, 9363)),
};
export const BOTS = Object.fromEntries(Object.entries(policies)
  .map(([id, policy]) => [id, { decide(view, memory, seat, seed) {
    if (view.state.cracker.owner !== null || view.state.result) return { order: null, memory };
    return policy(view, memory, seat, seed);
  } }]));

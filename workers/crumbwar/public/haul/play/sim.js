// Signed world distance increases from the left nest (-1) to the right (+1).
import { ANTS, CRACKER_VALUE, SUGAR_BATCH, SPENDS, WALK_PER_TICK, canSpend, haulDifficulty, sugarValue } from './rules.js';
import { pullForce } from './decision.js';
export * from './rules.js';

const nest = seat => seat * 2 - 1;

export function createHaul(seed = 1, { round = 1, layout, disableSpends = false } = {}) {
  const hash = Math.imul((seed ^ 0x9e3779b9) >>> 0, 2654435761) >>> 0;
  const jitter = (hash / 0xffffffff - 0.5) * 0.07;
  layout ??= seed % 2 ? 'short-haul' : 'short-sugar';
  const distance = (layout === 'short-haul' ? 0.74 : 0.34) + jitter;
  return {
    tick: 0, seed, layout, difficulty: haulDifficulty(round, layout),
    sugar: [0, 1].map(seat => ({ x: nest(seat) * (1 - distance * 0.6), y: distance * 0.8 })),
    banks: [0, 0], grips: [0, 0], pull: [0, 0], assigned: [0, 0], dust: [0, 0], ledger: [0, 0],
    effects: [{ rush: 0, grip: 0 }, { rush: 0, grip: 0 }],
    cracker: { x: 0, owner: null, dir: 0 },
    crews: [0, 1].map(seat => Array.from({ length: ANTS }, () => ({ x: nest(seat), y: 0, job: 'sugar', phase: 'out' }))),
    deliveries: [{ sugar: 0, cracker: 0 }, { sugar: 0, cracker: 0 }],
    result: null, lastBank: null, decisive: null, disableSpends, botView: null, botFollowup: [null, null],
  };
}

export function setPull(s, seat, count, emit) {
  if (s.result || s.cracker.owner !== null || (seat !== 0 && seat !== 1) ||
      !Number.isInteger(count) || count < 0 || count > ANTS || count === s.pull[seat]) return false;
  s.pull[seat] = count;
  emit?.({ type: 'slider', tick: s.tick, seat, pull: count });
  return true;
}

export function spend(s, seat, effect, emit) {
  if (s.disableSpends || !canSpend(s, seat, effect)) return false;
  const { cost, ticks } = SPENDS[effect];
  const lead = Math.sign(s.banks[1] - s.banks[0]);
  s.banks[seat] -= cost;
  if (s.ledger) s.ledger[seat] -= cost;
  if (Math.sign(s.banks[1] - s.banks[0]) !== lead) s.decisive = null;
  s.effects[seat][effect] = s.tick + ticks;
  emit?.({ type: 'spend', tick: s.tick, seat, effect, cost });
  return true;
}

// One ant answers the order each tenth of a second. Reversing a loaded ant
// drops its grain; recalling an attached ant releases that grip immediately.
function reassign(s, seat) {
  const assigned = s.assigned[seat];
  const direction = Math.sign(s.pull[seat] - assigned);
  if (!direction) return;
  const ant = s.crews[seat][direction > 0 ? assigned : assigned - 1];
  if (ant.phase === 'grip') s.grips[seat]--;
  ant.job = direction > 0 ? 'haul' : 'sugar';
  ant.phase = direction > 0 ? 'approach' : 'out';
  s.assigned[seat] += direction;
}

function walk(ant, x, y, step) {
  const dx = x - ant.x, dy = y - ant.y;
  const distance = Math.sqrt(dx * dx + dy * dy);
  if (distance <= step) {
    ant.x = x;
    ant.y = y;
    return true;
  }
  ant.x += step * dx / distance;
  ant.y += step * dy / distance;
  return false;
}

export function walkToNest(ant, seat) {
  return walk(ant, nest(seat), 0, WALK_PER_TICK);
}

function bank(s, seat, kind, value, emit) {
  const lead = Math.sign(s.banks[1] - s.banks[0]);
  s.banks[seat] += value;
  s.lastBank = { tick: s.tick, seat, kind, value, crew: null };
  const newLead = Math.sign(s.banks[1] - s.banks[0]);
  if (lead !== newLead) s.decisive = newLead ? s.lastBank : null;
  if (emit) emit({ type: 'bank', ...s.lastBank, banks: [...s.banks] });
}

function forageAndAttach(s, seat, emit) {
  let grains = 0;
  const rush = s.effects[seat].rush >= s.tick ? SPENDS.rush.multiplier : 1;
  const pile = s.sugar[seat];
  for (const ant of s.crews[seat]) {
    switch (ant.phase) {
      case 'approach':
        if (walk(ant, s.cracker.x, 0, WALK_PER_TICK * rush)) {
          ant.phase = 'grip';
          s.grips[seat]++;
        }
        break;
      case 'out':
        if (walk(ant, pile.x, pile.y, WALK_PER_TICK)) ant.phase = 'back';
        break;
      case 'back':
        if (walkToNest(ant, seat)) {
          grains++;
          ant.phase = 'out';
        }
        break;
    }
  }
  // Every grain scores the moment it reaches the nest.
  if (grains) {
    s.deliveries[seat].sugar += grains;
    bank(s, seat, 'sugar', grains * sugarValue(s), emit);
  }
  // The rival still counts food in loads of ten, as it did before grains
  // scored singly. That coarse ledger keeps its judgement, including the
  // horn estimate players learn to bait, exactly as it was.
  s.dust[seat] += grains;
  const settled = s.dust[seat] - s.dust[seat] % SUGAR_BATCH;
  if (settled) {
    s.dust[seat] -= settled;
    s.ledger[seat] += settled * sugarValue(s);
  }
}

function majority(s, force, emit) {
  const dir = Math.sign(force);
  if (dir === s.cracker.dir) return;
  s.cracker.dir = dir;
  if (emit) emit({ type: 'majority', tick: s.tick, dir, grips: [...s.grips] });
}

function release(s, emit) {
  for (let seat = 0; seat < 2; seat++) {
    for (const ant of s.crews[seat]) {
      if (ant.job !== 'haul') continue;
      ant.job = 'sugar';
      ant.phase = 'out';
    }
    s.pull[seat] = s.assigned[seat] = 0;
    if (s.grips[seat]) emit?.({ type: 'grip', seat, tick: s.tick, count: 0 });
    s.grips[seat] = 0;
  }
  majority(s, 0, emit);
}

export function stepHaul(s, emit, afterWalk) {
  if (s.result) return;
  // Unpacked frames and rooms saved before the ledger existed start it from the scores.
  s.ledger ??= [...s.banks];
  s.tick++;
  for (let seat = 0; seat < 2; seat++) {
    const before = s.grips[seat];
    if (s.tick % 2 === 0) reassign(s, seat);
    forageAndAttach(s, seat, emit);
    if (s.grips[seat] !== before) emit?.({ type: 'grip', tick: s.tick, seat, count: s.grips[seat] });
  }
  // A forecast can observe an attachment even when a bank or horn releases it on this tick.
  afterWalk?.();
  if (s.cracker.owner === null) {
    const force = pullForce(s, s.tick);
    majority(s, force, emit);
    if (s.tick > s.difficulty.unlockTick) s.cracker.x = Math.max(-1, Math.min(1, s.cracker.x + s.difficulty.pullPerTick * force));
    for (const team of s.crews) for (const ant of team) if (ant.phase === 'grip') ant.x = s.cracker.x;
    if (Math.abs(s.cracker.x) === 1) {
      const owner = Number(s.cracker.x > 0);
      s.cracker.owner = owner;
      s.deliveries[owner].cracker++;
      s.ledger[owner] += CRACKER_VALUE;
      bank(s, owner, 'cracker', CRACKER_VALUE, emit);
      release(s, emit);
    }
  }
  if (s.tick === s.difficulty.roundTicks) {
    if (s.cracker.owner === null) release(s, emit);
    const winner = s.banks[0] === s.banks[1] ? null : Number(s.banks[1] > s.banks[0]);
    s.result = { winner };
    if (emit) emit({ type: 'horn', tick: s.tick, winner, banks: [...s.banks] });
  }
  const { botStart, botLag, botEvery } = s.difficulty;
  if (s.tick >= botStart - botLag && (s.tick - botStart + botLag) % botEvery === 0) {
    // These are fields from a public 4 Hz frame. An unpublished slider move
    // cannot change the bot's answer to the frame it already saw.
    s.botView = { tick: s.tick, x: Math.round(s.cracker.x * 1000) / 1000,
      pull: [...s.pull], grips: [...s.grips], banks: [...s.ledger], effects: s.effects.map(e => ({ ...e })), owner: s.cracker.owner };
  }
}

export function botOrders(s, seat, emit) {
  const { botLag, sugarStart, sugarEnd } = s.difficulty;
  const followup = s.botFollowup[seat];
  if (followup && s.tick >= followup.tick) {
    s.botFollowup[seat] = null;
    if (s.tick === followup.tick) spend(s, seat, followup.effect, emit);
  }
  const v = s.botView;
  if (!v || s.result || v.owner !== null || s.tick !== v.tick + botLag) return;
  const foe = 1 - seat;
  const advantage = nest(seat) * v.x;
  const premium = v.tick >= sugarStart && v.tick < sugarEnd;
  // A short trip can fund a full rush before the band lifts. If the
  // opponent is still banking, stage enough guards to absorb its arrival.
  const staging = s.layout === 'short-sugar' && v.pull[foe] === 0 && v.banks[foe] >= 20;
  const base = staging ? 13 : s.layout === 'short-haul' ? 9 : 7;
  const remaining = s.difficulty.roundTicks - Math.max(v.tick, s.difficulty.unlockTick);
  // Leave enough margin for a few seconds of travel. An uncontested cracker
  // is worth rushing home, since the whole team forages again after a bank.
  const need = Math.ceil((1 - advantage) / (s.difficulty.pullPerTick * Math.max(1, remaining - 60)));
  const attack = v.pull[foe] + Math.max(5, need + 1);
  const defend = Math.max(0, v.pull[foe] - Math.floor((0.75 + advantage) / (s.difficulty.pullPerTick * Math.max(1, remaining))));
  // When the rival has paid to contest the rope, take a closer race if a
  // full team still has enough time to bank it. Otherwise protect the horn.
  const rivalPaid = v.effects[foe].grip > 0 || v.effects[foe].rush > 0;
  const canAttack = attack <= ANTS || (rivalPaid && v.pull[foe] + need + 1 <= ANTS);
  const target = canAttack || advantage > 0.65 ? Math.min(ANTS, Math.max(base, attack)) : Math.min(ANTS, defend);
  const moved = setPull(s, seat, target, emit);
  // A defender ahead on food can buy time for the horn. Calculate the
  // threat from already attached ants, before reinforcements could arrive.
  // Include the part of an observed brace that will last before the horn.
  const extra = SPENDS.grip.multiplier - 1;
  const boostedPull = side => v.grips[side] * extra * Math.max(0,
    Math.min(remaining, v.effects[side].grip - Math.max(v.tick, s.difficulty.unlockTick)));
  const net = (v.grips[foe] - v.grips[seat]) * remaining + boostedPull(foe) - boostedPull(seat);
  const threatened = net * s.difficulty.pullPerTick >= 1 + advantage;
  const defendLead = threatened && v.banks[seat] - SPENDS.grip.cost >= v.banks[foe];
  const counterBrace = v.effects[foe].grip > s.tick && advantage < 0 &&
    v.grips[foe] * SPENDS.grip.multiplier > v.grips[seat];
  const breakTie = canAttack && v.grips[foe] >= v.grips[seat] - 2 && (!premium || advantage < -0.35);
  let effect;
  if (v.banks[seat] >= SPENDS.grip.cost && v.effects[seat].grip <= v.tick &&
      v.grips[seat] >= 5 && (defendLead || breakTie || counterBrace)) {
    effect = 'grip';
  } else if (v.banks[seat] >= SPENDS.rush.cost && v.effects[seat].rush <= v.tick &&
      advantage < -0.25 && target > v.grips[seat] + 3) {
    effect = 'rush';
  }
  if (effect) {
    // Moving the thumb and pressing a button are separate actions. Allow a
    // frame for the server's acknowledgement and another to press the button.
    if (moved) s.botFollowup[seat] = { tick: s.tick + botLag, effect };
    else spend(s, seat, effect, emit);
  }
}

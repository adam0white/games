// Rival judges a delayed frame. Its balances are the historic ten-grain estimate.
import { ANTS, SPENDS } from './rules.js';

export function rivalPlan(v, seat, layout, difficulty, actionTick) {
  const { sugarStart, sugarEnd } = difficulty;
  const foe = 1 - seat;
  const advantage = (2 * seat - 1) * v.x;
  const premium = v.tick >= sugarStart && v.tick < sugarEnd;
  // A short trip can fund a full rush before the band lifts. If the
  // opponent is still banking, stage enough guards to absorb its arrival.
  const staging = layout === 'short-sugar' && v.pull[foe] === 0 && v.banks[foe] >= 20;
  const base = staging ? 13 : layout === 'short-haul' ? 9 : 7;
  const remaining = difficulty.roundTicks - Math.max(v.tick, difficulty.unlockTick);
  // Leave enough margin for a few seconds of travel. An uncontested cracker
  // is worth rushing home, since the whole team forages again after a bank.
  const need = Math.ceil((1 - advantage) / (difficulty.pullPerTick * Math.max(1, remaining - 60)));
  const attack = v.pull[foe] + Math.max(5, need + 1);
  const defend = Math.max(0, v.pull[foe] - Math.floor((0.75 + advantage) / (difficulty.pullPerTick * Math.max(1, remaining))));
  // When the rival has paid to contest the rope, take a closer race if a
  // full team still has enough time to bank it. Otherwise protect the horn.
  const rivalPaid = v.effects[foe].grip > 0 || v.effects[foe].rush > 0;
  const canAttack = attack <= ANTS || (rivalPaid && v.pull[foe] + need + 1 <= ANTS);
  const target = canAttack || advantage > 0.65 ? Math.min(ANTS, Math.max(base, attack)) : Math.min(ANTS, defend);
  // A defender ahead on food can buy time for the horn. Calculate the
  // threat from already attached ants, before reinforcements could arrive.
  // Include the part of an observed brace that will last before the horn.
  const extra = SPENDS.grip.multiplier - 1;
  const boostedPull = side => v.grips[side] * extra * Math.max(0,
    Math.min(remaining, v.effects[side].grip - Math.max(v.tick, difficulty.unlockTick)));
  const net = (v.grips[foe] - v.grips[seat]) * remaining + boostedPull(foe) - boostedPull(seat);
  const threatened = net * difficulty.pullPerTick >= 1 + advantage;
  const defendLead = threatened && v.banks[seat] - SPENDS.grip.cost >= v.banks[foe];
  const counterBrace = v.effects[foe].grip > actionTick && advantage < 0 &&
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
  return { target, effect };
}

import { HZ, setPull, spend } from './sim.js';

// Leave a few seconds between decisions so a learner can watch each effect.
// Each purchase uses the same bank and eligibility checks as the player's.
export function practiceOrders(s, seat, emit) {
  switch (s.tick) {
    case 5 * HZ: setPull(s, seat, 4, emit); break;
    case 8 * HZ: spend(s, seat, 'rush', emit); break;
    case 14 * HZ: setPull(s, seat, 6, emit); break;
    case 22 * HZ: spend(s, seat, 'grip', emit); break;
  }
}

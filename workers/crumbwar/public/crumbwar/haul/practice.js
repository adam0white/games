import { HZ, setPull, spend } from './sim.js';

// Leave a few seconds between decisions so a learner can watch each effect.
export function practiceInput(tick) {
  switch (tick) {
    case 5 * HZ: return [1, 'pull', 4];
    case 8 * HZ: return [1, 'spend', 'rush'];
    case 14 * HZ: return [1, 'pull', 6];
    case 22 * HZ: return [1, 'spend', 'grip'];
    default: return null;
  }
}

export function practiceOrders(s, seat, emit) {
  const input = practiceInput(s.tick);
  if (!input) return;
  if (input[1] === 'pull') setPull(s, seat, input[2], emit);
  else spend(s, seat, input[2], emit);
}

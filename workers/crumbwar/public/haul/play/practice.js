import { HZ, setPull, spend } from './sim.js';

// Leave a few seconds between decisions so a learner can watch each effect.
// The second lesson, for a player who has beaten the first, changes one order: twelve ants instead of six.
export function practiceInput(tick, lesson = 1) {
  switch (tick) {
    case 3 * HZ: return [1, 'pull', 4];
    case 8 * HZ: return [1, 'pull', lesson === 2 ? 12 : 6];
    case 9 * HZ: return [1, 'spend', 'rush'];
    case 22 * HZ: return [1, 'spend', 'grip'];
    default: return null;
  }
}

export function practiceOrders(s, seat, emit, lesson) {
  const input = practiceInput(s.tick, lesson);
  if (!input) return;
  if (input[1] === 'pull') setPull(s, seat, input[2], emit);
  else spend(s, seat, input[2], emit);
}

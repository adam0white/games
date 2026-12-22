import { PULL, YOU } from '../../src/sim/dilan-content.ts';
import { trustOf } from '../../src/sim/game.ts';
import type { Answer, GameState } from '../../src/sim/types.ts';

export type Attribution = 'you' | 'pull' | 'both' | 'own' | 'borrowed';

/** Agreement is separate. A borrowed suggestion is entered into HF as the player's voice, or withheld if they speak. */
export function attribution(a: Answer): Attribution {
  if (a.said === a.chosen) return a.pullWon && !a.borrowed ? 'both' : 'you';
  if (a.pullWon && !a.borrowed) return 'pull';
  return a.pullWon && a.borrowed && !a.said ? 'borrowed' : 'own';
}

export const emptyCounts = () => ({
  cards: 0,
  you: 0,
  pull: 0,
  both: 0,
  own: 0,
  borrowed: 0,
  spoke: 0,
  refused: 0,
  accepted: 0,
  willing: 0,
  willingLost: 0,
  opposed: 0,
  opposedLost: 0,
  held: 0,
  whispered: 0,
});
export type Counts = ReturnType<typeof emptyCounts>;

export function count(n: Counts, a: Answer, way: Attribution, accepted: boolean, pullTo: string): void {
  n.cards++;
  n[way]++;
  if (a.said) n.spoke++;
  if (a.verdict === 'refused') n.refused++;
  if (accepted) n.accepted++;
  if (a.insisted) n.held++;
  if (a.whispered) n.whispered++;
  if (a.said && a.said !== pullTo && !a.borrowed) {
    n.opposed++;
    if (way === 'pull') n.opposedLost++;
  }
}

export const trust = (s: GameState) => ({ you: trustOf(s, YOU), pull: trustOf(s, PULL) });

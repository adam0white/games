/** One fresh play per process. Like buildSecondWeek, record answers as they happen instead
 * of simulating the same game a second time to reconstruct the journal from its inputs. */
import { queueInput as submit } from '../src/sim/game.ts';
import type { GameState, NewInput } from '../src/sim/types.ts';
import { journalWatch } from '../src/ui/journal.ts';

export * from '../src/sim/game.ts';
export * from '../src/ui/journal.ts';

const journal = journalWatch();
export function queueInput(s: GameState, input: NewInput) {
  journal.watch(s, () => submit(s, input), { ...input, at: s.minute });
}
export const liveRecords = journal.read;
export const journalCopy = () => journal.raw;

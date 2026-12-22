/** Final-page count of player inputs, never Dilan's inner life or actions. */
import { dayStart } from '../sim/dilan-content.ts';
import { is016Text } from '../sim/edition.ts';
import { weekOf } from '../sim/game.ts';
import type { GameState } from '../sim/types.ts';
import { liveRecords } from './journal.ts';

export function notebookTally(s: GameState): string {
  if (s.phase !== 'end' || !s.final) return '';
  const start = dayStart((weekOf(s.day) - 1) * 7 + 1);
  const gestures = liveRecords(s)
    .filter((r) => r.sceneAt >= start)
    .flatMap((r) =>
      r.insisted ? ['hold'] : r.said ? ['suggestion'] : r.quiet === 'explicit' ? ['silence'] : [],
    );
  const suggestions = gestures.filter((gesture) => gesture === 'suggestion').length;
  const holds = gestures.filter((gesture) => gesture === 'hold').length;
  const silences = gestures.filter((gesture) => gesture === 'silence').length;
  return `<section class="block" aria-label="Your recorded choices"><p class="label">This week</p><p>${suggestions + holds + silences} recorded ${suggestions + holds + silences === 1 ? 'choice' : 'choices'}</p><ul><li>${suggestions} ${suggestions === 1 ? 'suggestion' : 'suggestions'}${is016Text(s) ? ' by tap or whisper' : ''}</li><li>${holds} ${holds === 1 ? 'time' : 'times'} you insisted</li><li>${silences} ${silences === 1 ? 'time' : 'times'} you chose to say nothing</li></ul></section>`;
}

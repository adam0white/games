/** Optional final-page count of player inputs, never Dilan's inner life or actions. */
import { dayStart } from '../sim/dilan-content.ts';
import { weekOf } from '../sim/game.ts';
import type { GameState } from '../sim/types.ts';

export function notebookTally(s: GameState, enabled: boolean): string {
  if (!enabled || s.phase !== 'end' || !s.final) return '';
  const inputs = s.inputs.filter((i) => i.at >= dayStart((weekOf(s.day) - 1) * 7 + 1));
  const suggestions = inputs.filter((i) => i.kind === 'say' && !i.insist).length;
  const holds = inputs.filter((i) => i.kind === 'say' && i.insist).length;
  const silences = inputs.filter((i) => i.kind === 'quiet').length;
  return `<section class="block" aria-label="Your recorded choices"><p class="label">This week</p><p>${suggestions + holds + silences} recorded ${suggestions + holds + silences === 1 ? 'choice' : 'choices'}</p><ul><li>${suggestions} ${suggestions === 1 ? 'suggestion' : 'suggestions'}</li><li>${holds} ${holds === 1 ? 'time' : 'times'} you insisted</li><li>${silences} ${silences === 1 ? 'time' : 'times'} you chose to say nothing</li></ul></section>`;
}

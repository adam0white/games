/** Play a week again from its inputs, in short steps that leave the page free. */
import type { CastChapter } from '../sim/cast-chapter.ts';
import { newGame, playOn, type ReplayWatch } from '../sim/game.ts';
import type { GameState, Input } from '../sim/types.ts';

export interface WeekInputs {
  version: string;
  seed: number;
  inputs: readonly Input[];
  minute: number;
  phase: GameState['phase'];
  castChapter?: CastChapter;
  plainEnglish?: boolean;
}

export async function playAgain(
  week: WeekInputs,
  { watch, show = () => {} }: { watch?: ReplayWatch; show?: (day: number) => void } = {},
): Promise<GameState> {
  // The week may go on while this one is being played.
  const { minute, phase } = week;
  const inputs = [...week.inputs];
  const s = newGame(week.seed, week.version, week.castChapter, week.plainEnglish ?? true);
  let since = performance.now();
  for (const input of inputs) {
    playOn(s, [input], undefined, watch);
    if (performance.now() - since < 50) continue;
    show(s.day);
    await new Promise((done) => setTimeout(done, 0));
    since = performance.now();
  }
  playOn(s, [], minute, watch);
  // Time running out can end a day without moving its clock.
  if (phase !== 'day' && s.phase === 'day') playOn(s, [], minute + 1, watch);
  return s;
}

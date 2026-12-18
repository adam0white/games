import { cardView, GAME_VERSION, newGame, queueInput, type ReplayWatch, runToCard, step } from './game.ts';
import type { GameState, Input, NewInput } from './types.ts';

/** A played first week, built through the same inputs as a player and ready for another week. */
export function playedFirstWeek(seed: number, version = GAME_VERSION, watch?: ReplayWatch): GameState {
  const state = newGame(seed, version);
  const submit = (choice: NewInput) => {
    const input = { ...choice, at: state.minute } as Input;
    if (watch) watch(state, () => queueInput(state, input), input);
    else queueInput(state, input);
  };
  while (state.phase !== 'end') {
    if (state.phase === 'evening') {
      submit({ kind: 'next' });
      continue;
    }
    runToCard(state);
    const card = cardView(state);
    if (!card) continue;
    const option = card.options.find(
      (option) =>
        !option.isPull &&
        (option.likelihood !== undefined
          ? option.likelihood >= 0.5
          : option.lean === 'yes' || option.lean === 'if pushed'),
    );
    submit(option ? { kind: 'say', option: option.id } : { kind: 'quiet' });
    step(state);
  }
  return state;
}

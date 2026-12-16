import { expect, it } from 'vitest';
import { STRENGTHS, tapStrength } from '../src/sim/edition.ts';
import {
  cardView,
  cloneState,
  fingerprint,
  newGame,
  openMoment,
  optionsOf,
  queueInput,
  replay,
  runToCard,
} from '../src/sim/game.ts';
import type { GameState } from '../src/sim/types.ts';
import { liveRecords } from '../src/ui/journal.ts';
import { assertNotebookState } from '../src/ui/notebook.ts';

/** Open the next card that carries a learned phrase, as if she had learned every phrase on it. */
function withLearnedPhrase(): { s: GameState; option: string; text: string } {
  const s = newGame(1000);
  for (let turn = 0; turn < 20; turn++) {
    runToCard(s);
    const moment = openMoment(s);
    const match = moment && optionsOf(s, moment).find((option) => option.phrase);
    if (match?.phrase) {
      s.phrases = [{ id: match.phrase.id, text: match.phrase.text }];
      return { s, option: match.id, text: match.phrase.text };
    }
    queueInput(s, { kind: 'quiet' });
  }
  throw Error('No card carries a phrase.');
}

it('offers a learned phrase as a whisper once a day, never as a hold', () => {
  const { s, option, text } = withLearnedPhrase();
  expect(cardView(s)?.whisper).toMatchObject({ option, phrase: text });
  queueInput(s, { kind: 'say', option, whisper: true, insist: true });
  expect(s.answer).toMatchObject({ said: option, insisted: false, whispered: text });
  expect(s.stats.whispered).toHaveLength(1);
  expect(s.stats.insisted).toBe(0);
  expect(STRENGTHS.whisperBonus).toBe(0.1);
}, 60_000);

it('replays a week with a real whisper to the same state, journal and saved notebook', () => {
  const s = newGame(1000);
  let whispered = '';
  for (let turn = 0; turn < 90 && !whispered; turn++) {
    if (s.phase === 'evening') queueInput(s, { kind: 'next' });
    runToCard(s);
    const view = s.card && cardView(s);
    if (!view) continue;
    if (view.whisper) {
      queueInput(s, { kind: 'say', option: view.whisper.option, whisper: true });
      whispered = view.whisper.phrase;
    } else {
      const first = view.options.find((option) => !option.isPull);
      if (first) queueInput(s, { kind: 'say', option: first.id });
    }
  }
  expect(whispered).not.toBe('');
  expect(fingerprint(replay(s.seed, s.inputs, s.minute, s.version))).toBe(fingerprint(s));
  expect(liveRecords(s).at(-1)?.answer.whispered).toBe(whispered);
  expect(() => assertNotebookState(cloneState(s))).not.toThrow();
}, 120_000);

it('follows trust in the first week and uses one lower tap strength in each later one, below a hold', () => {
  expect([0.4, 0.5, 0.6].map((trust) => tapStrength(1, trust))).toEqual([0.8, 0.9, 1]);
  expect([0.4, 0.5, 0.6].map((trust) => tapStrength(2, trust))).toEqual([0.7, 0.7, 0.7]);
  expect([0.4, 0.5, 0.6].map((trust) => tapStrength(3, trust))).toEqual([0.6, 0.6, 0.6]);
  expect(tapStrength(2, 0.6)).toBeLessThan(STRENGTHS.hold);
});

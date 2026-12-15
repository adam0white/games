import { expect, it } from 'vitest';
import { PLAYTEST_EDITION, rulesFor, tapStrength } from '../src/sim/edition.ts';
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
function withLearnedPhrase(version?: string): { s: GameState; option: string; text: string } {
  const s = newGame(1000, version);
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
  expect(rulesFor(s.version).whisperBonus).toBe(0.1);
}, 60_000);

it('ignores the whisper in an older notebook and leaves no trace in its state', () => {
  const { s, option } = withLearnedPhrase(PLAYTEST_EDITION);
  expect(cardView(s)?.whisper).toBeUndefined();
  queueInput(s, { kind: 'say', option, whisper: true });
  expect(s.answer).not.toHaveProperty('whispered');
  expect(s.stats).not.toHaveProperty('whispered');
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

it('follows trust in the first week and uses one lower tap strength later, without changing older editions', () => {
  expect([0.4, 0.5, 0.6].map((trust) => tapStrength('0.11.1', 1, trust))).toEqual([0.8, 0.9, 1]);
  expect([2, 3].map((week) => tapStrength('0.11.1', week, 0.6))).toEqual([0.7, 0.6]);
  for (const week of [1, 2, 3]) expect(tapStrength(PLAYTEST_EDITION, week, 0.6)).toBe(0.6);
});

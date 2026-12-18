import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { LABEL } from '../src/sim/dilan-content.ts';
import { GAME_VERSION } from '../src/sim/edition.ts';
import { fingerprint, newGame, queueInput, runToCard } from '../src/sim/game.ts';
import {
  answerVoice,
  conversationWords,
  noteWords,
  playScreenName,
  sceneWords,
  sharedWillingnessWords,
  trustShiftWords,
  willingness,
  willingnessWords,
  yourVoiceWords,
} from '../src/ui/presentation.ts';
import { dayRecap, recapEvents } from '../src/ui/recap.ts';

it('describes the trust band and the gestures that can work', () => {
  expect([0.46, 0.47, 0.53].map(yourVoiceWords)).toEqual([
    'She’s wary.',
    'She’s listening.',
    'She trusts you.',
  ]);
  expect(trustShiftWords(0.469, 0.47)).toBe('She trusts your advice more now.');
  expect(trustShiftWords(0.53, 0.52)).toBe('She trusts your advice less now.');
  expect(trustShiftWords(0.48, 0.52)).toBeUndefined();
  expect(willingnessWords('yes', 'later')).toBe('A tap may be enough.');
  expect(willingnessWords('if pushed', 'no', true)).toBe('A tap may be enough.');
  expect(willingnessWords('no', 'if pushed')).toBe('Hold to insist.');
  expect(willingnessWords('no', 'if pushed', true)).toBe('She is unlikely to agree.');
  expect(sharedWillingnessWords[willingness('yes', 'yes')]).toBe('She’s listening.');
  expect(sharedWillingnessWords[willingness('no', 'yes')]).toBe('She’ll need a push.');
  expect(sharedWillingnessWords[willingness('no', 'yes', true)]).toBe('She’ll likely say no.');
  expect(answerVoice('pull')).toBe('Other voice');
  expect(answerVoice('dilan')).toBe('Dilan');
});

it('clarifies the depot work and the missed visit in the display', () => {
  const state = newGame(17);
  const at = state.minute;
  const before = fingerprint(state);
  expect(sceneWords(state, '“Friday, you close the depot. Alone.”', at)).toContain(
    'She’ll handle the last vans and lock up.',
  );
  expect(
    sceneWords(
      state,
      '“It’s Friday, everybody has gone home, and a van comes back full. What do I do first?”',
      at,
    ),
  ).toContain('The driver wants to go home.');
  expect(
    sceneWords(state, 'Read off the board alone, the instruction would send a van to the wrong bay.', at),
  ).toBe('If they go by the board, the driver will take the van to the wrong loading bay.');
  const note = 'I took the extra route and missed six.';
  expect(noteWords(note)).toBe('I took the extra route and missed six at Aylin’s.');
  expect(conversationWords(state, note)).toBe(noteWords(note));
  expect(fingerprint(state)).toBe(before);
});

it('keeps the palest player ink legible on paper in both themes', () => {
  const css = readFileSync(new URL('../src/ui/style.css', import.meta.url), 'utf8');
  const swatches = (property: string) => [
    ...css.matchAll(new RegExp(`--${property}: #([a-f0-9]{6});`, 'gu')),
  ];
  const luminance = (hex: string) => {
    const linear = (offset: number) => {
      const value = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * linear(0) + 0.7152 * linear(2) + 0.0722 * linear(4);
  };
  const paper = swatches('paper');
  const ink = swatches('ink-wary');
  expect(paper).toHaveLength(3);
  expect(ink).toHaveLength(paper.length);
  for (const [index, surface] of paper.entries()) {
    const levels = [luminance(surface[1] ?? ''), luminance(ink[index]?.[1] ?? '')];
    expect((Math.max(...levels) + 0.05) / (Math.min(...levels) + 0.05)).toBeGreaterThanOrEqual(4.5);
  }
});

it('keeps week one labels and identifies the day within each later week', () => {
  expect([1, 8, 10, 17, 20].map((day) => playScreenName(day))).toEqual([
    'day 1',
    'week 2 day 1',
    'week 2 day 3',
    'week 3 day 3',
    'week 3 day 6',
  ]);
  expect(playScreenName(3, true)).toBe('day 3: evening');
  expect(playScreenName(10, true)).toBe('week 2 day 3: evening');
  expect(playScreenName(17, true)).toBe('week 3 day 3: evening');
});

it('introduces the depot roles and board in the display without changing the saved scene', () => {
  const state = newGame(17, GAME_VERSION);
  const at = state.minute;
  const text = 'Murat asks Ece to look at the delivery board. Aylin sends a voice note.';
  state.log.push({ who: 'scene', text, at });
  const before = fingerprint(state);
  const displayed = sceneWords(state, text, at);
  expect(displayed).toContain('Murat, her supervisor at the delivery depot,');
  expect(displayed).toContain('Ece, a new driver at the depot,');
  expect(displayed).toContain('the screen where she assigns parcels to drivers');
  expect(displayed).toContain('Aylin, her sister,');
  expect(sceneWords(state, 'Murat shows Ece the delivery board.', at + 1)).toBe(
    'Murat shows Ece the delivery board.',
  );
  expect(fingerprint(state)).toBe(before);
});

it('uses the Wednesday kitchen call in the evening and Saturday recap projections', () => {
  const s = newGame(17, GAME_VERSION);
  for (let turns = 0; turns < 50; turns++) {
    if (s.phase === 'evening') {
      if (s.day === 3) break;
      queueInput(s, { kind: 'next' });
      continue;
    }
    runToCard(s);
    if (!s.card) continue;
    queueInput(s, s.card.moment === 'note-3' ? { kind: 'say', option: 'call' } : { kind: 'quiet' });
  }
  expect(s.day).toBe(3);
  expect(s.phase).toBe('evening');
  const page = s.pages.at(-1);
  const events = recapEvents(s);
  const recap = dayRecap(3, events, page);
  const call = {
    id: 'note-3:call',
    moment: 'note-3',
    call: true,
    text: expect.stringContaining('called from the kitchen'),
  };
  expect(recap.highlights).toContainEqual(expect.objectContaining(call));
  expect(recap.checks).toContainEqual({ label: LABEL.mum, event: expect.objectContaining(call) });
  expect(recap.missed).not.toContain(LABEL.mum);
}, 180_000);

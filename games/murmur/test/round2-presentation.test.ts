import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { LABEL } from '../src/sim/dilan-content.ts';
import { WILLINGNESS_EDITION } from '../src/sim/edition.ts';
import { newGame, queueInput, runToCard } from '../src/sim/game.ts';
import {
  answerVoice,
  scenePreview,
  trustShiftWords,
  willingnessWords,
  yourVoiceWords,
} from '../src/ui/presentation.ts';
import { anotherWeekSuggestions, dayRecap, recapEvents } from '../src/ui/recap.ts';

it('describes the trust band and the gestures that can work', () => {
  expect([0.46, 0.47, 0.53].map(yourVoiceWords)).toEqual([
    'She is half listening.',
    'She is listening.',
    'She trusts this voice.',
  ]);
  expect(trustShiftWords(0.469, 0.47)).toBe('She leaned towards you.');
  expect(trustShiftWords(0.53, 0.52)).toBe('She stepped back from you.');
  expect(trustShiftWords(0.48, 0.52)).toBeUndefined();
  expect(willingnessWords('yes', 'later')).toBe('She is willing.');
  expect(willingnessWords('if pushed', 'no', true)).toBe('She is willing.');
  expect(willingnessWords('no', 'if pushed')).toBe('She could be talked round: hold to insist.');
  expect(willingnessWords('no', 'if pushed', true)).toBe('She is against it today.');
  expect(answerVoice('pull')).toBe('Other voice');
  expect(answerVoice('dilan')).toBe('Dilan');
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
  const paper = swatches('paper-2');
  const ink = swatches('ink-wary');
  expect(paper).toHaveLength(3);
  expect(ink).toHaveLength(paper.length);
  for (const [index, surface] of paper.entries()) {
    const levels = [luminance(surface[1] ?? ''), luminance(ink[index]?.[1] ?? '')];
    expect((Math.max(...levels) + 0.05) / (Math.min(...levels) + 0.05)).toBeGreaterThanOrEqual(4.5);
  }
});

it('shows up to 220 scene characters first and retains the rest', () => {
  const scene = 'Dilan opens the kitchen cupboard and finds an envelope beside the blue cup. '
    .repeat(4)
    .trim();
  const { lead, rest } = scenePreview(scene);
  expect(lead.length).toBeLessThanOrEqual(220);
  expect(lead).toMatch(/\.$/u);
  expect(lead + rest).toBe(scene);
  expect(scenePreview('She sits.')).toEqual({ lead: 'She sits.', rest: '' });
});

it('uses the Wednesday kitchen call in the evening and Saturday recap projections', () => {
  const s = newGame(17, WILLINGNESS_EDITION);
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
  expect(anotherWeekSuggestions(s, [], [], false)).toEqual(['Halil, 61, is cooking for one.']);
  expect(anotherWeekSuggestions(s, [], [], true)).toEqual([]);
}, 180_000);

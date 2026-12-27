import { expect, it } from 'vitest';
import {
  compareCohorts,
  PERSONAS,
  pairedChanges,
  pairedLines,
  runCohort,
  type SessionMeasures,
} from '../src/index.ts';
import { Garden } from './toys.ts';

const sample = (
  persona: string,
  seed: number,
  overrides: Partial<SessionMeasures> = {},
): SessionMeasures => ({
  persona,
  seed,
  gameSeed: seed,
  evening: 0,
  minutes: 10,
  engagement: 0.6,
  bored: 0,
  frustrated: 0,
  rewards: 5,
  quit: 0,
  win: 0,
  loss: 0,
  lullSeconds: 24,
  ...overrides,
});

it('pairs by persona and seed despite reordering, unmatched outliers and offsetting changes', () => {
  const before = [
    sample('sailor', 1),
    sample('sailor', 2, { quit: 1 }),
    sample('other', 1, { minutes: 50 }),
    sample('only-before', 1, { minutes: 60 }),
  ];
  const after = [
    sample('sailor', 3, { minutes: 350 }),
    sample('sailor', 2, { minutes: 12, engagement: 0.8, quit: 0, lullSeconds: 9 }),
    sample('sailor', 1, { minutes: 8, engagement: 0.5, quit: 1, lullSeconds: 30 }),
  ];
  const original = structuredClone([before, after]);
  const paired = pairedChanges(before, after);
  expect(paired).toMatchObject({
    matched: 2,
    unmatched: [2, 1],
    ambiguous: [0, 0],
    change: {
      minutes: { mean: 0, increased: 1, decreased: 1 },
      engagement: { mean: 0.05 },
      quit: { mean: 0, increased: 1, decreased: 1 },
      lullSeconds: { mean: -4.5 },
    },
  });
  expect(paired.personas.map((p) => [p.persona, p.matched])).toEqual([
    ['only-before', 0],
    ['other', 0],
    ['sailor', 2],
  ]);
  expect(pairedLines(paired)[0]).toContain('2 matched, 2/1 unmatched');
  expect(paired).toEqual(pairedChanges(before.toReversed(), after.toReversed()));
  expect([before, after]).toEqual(original);
});

it('never invents pairs for duplicate keys, colliding returner seeds or absent evidence', () => {
  const same = sample('__proto__', 1);
  const evening = sample('__proto__', 7920, { gameSeed: 1, evening: 1 });
  const second = sample('__proto__', 7920);
  const result = pairedChanges([same, same, evening], [same, second]);
  expect(result).toMatchObject({ matched: 0, unmatched: [3, 2], ambiguous: [2, 1], change: null });
  expect(pairedLines(result)[0]).toContain('duplicate keys');
  expect(pairedChanges([evening, second], [second, evening])).toMatchObject({ matched: 2 });
  expect(() => pairedChanges([{ ...second, minutes: NaN }], [same])).toThrow(/Invalid/);
});

it('retains measurements without retaining text or state and can still compare an old summary', () => {
  const { summary, played, days } = runCohort({
    game: 'garden',
    build: 'spring',
    seeds: [2, 1],
    personas: [PERSONAS.returner, PERSONAS.completionist],
    maxMinutes: 3,
    make: () => new Garden(),
  });
  const sessions = summary.sessions ?? [];
  expect(sessions).toHaveLength(played.length);
  expect(JSON.stringify(sessions)).not.toMatch(/player|chapter|moments|events|text|beats|trace/);
  expect(days.length).toBe(2);
  for (const day of days)
    for (const [evening, trace] of day.sessions.entries())
      expect(sessions).toContainEqual(
        expect.objectContaining({ persona: trace.persona, seed: trace.seed, gameSeed: day.seed, evening }),
      );
  const next = { ...JSON.parse(JSON.stringify(summary)), build: 'summer' };
  const comparison = compareCohorts(summary, next);
  expect(comparison.paired).toMatchObject({
    matched: played.length,
    unmatched: [0, 0],
    change: { engagement: { mean: 0 } },
  });
  delete next.sessions;
  expect(compareCohorts(summary, next).paired).toBe(null);
  expect(compareCohorts(summary, next).lines.join('\n')).toContain('unavailable');
});

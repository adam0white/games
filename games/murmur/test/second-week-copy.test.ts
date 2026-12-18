import { expect, it } from 'vitest';
import { weekMark } from '../src/ui/cast-chapter.ts';
import { journalCopy, journalWatch } from '../src/ui/journal.ts';
import { playAgain } from '../src/ui/play-again.ts';
import { openSecondWeek } from '../src/ui/second-week.ts';

it('opens a current second-week copy that its actual inputs reproduce', async () => {
  const { next } = await openSecondWeek();
  expect(next).toMatchObject({
    day: 8,
    phase: 'day',
    card: { moment: 'back-8' },
    past: [{ strip: expect.any(Array) }],
  });
  expect(next.pages).toHaveLength(5);
  const journal = journalWatch();
  const replayed = await playAgain(next, { watch: journal.watch });
  journal.keep(replayed);
  expect(weekMark(next)).toBe(weekMark(replayed));
  expect(journalCopy(next)).toEqual(journalCopy(replayed));
}, 120_000);

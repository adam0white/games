import { expect, it } from 'vitest';
import { anotherWeek } from '../src/sim/game.ts';
import { openSecondWeek } from '../src/ui/second-week.ts';
import { playWeek } from './played-week.ts';

it('remembers Monday’s directions when Ece and Dilan sit together on Tuesday', () => {
  const { shown } = playWeek(
    17,
    ({ id }) => {
      if (id === 'ece-1') return { option: 'talk', insist: true };
      if (id === 'lunch-2') return { option: 'sit', insist: true };
      return null;
    },
    { through: 'lunch-2' },
  );
  const results = shown.filter((line) => line.kind === 'result').map((line) => line.text);
  expect(results.join(' ')).toContain('Dilan guided Ece street by street');
  const lunch = results.find((text) => text.includes('Lale Apartmanı'));
  expect(lunch).not.toContain('by herself');
  expect(lunch).toContain('Dilan’s directions');
}, 120_000);

it('describes writing first on Saturday when Ece has sent nothing', () => {
  const { state } = playWeek(17, ({ pullTo }) => ({ option: pullTo }));
  anotherWeek(state);
  const { shown } = playWeek(
    17,
    ({ id, pullTo }) => (id === 'ece-13' ? { option: 'answer', insist: true } : { option: pullTo }),
    { from: state },
  );
  expect(state.flags.w2).toMatchObject({
    board: 'restore',
    close: 'slip',
    call: 'leave',
    saturday: 'answer',
  });
  expect(shown.find((line) => line.moment === 'ece-13' && line.kind === 'scene')?.text).toContain(
    'Ece has not sent anything.',
  );
  expect(state.final?.line).not.toContain('replying');
  expect(state.final?.line).toContain('writing to Ece');
}, 120_000);

it('shows Dilan at home on Thursday and the standing frame in the photo scene', async () => {
  const { next } = await openSecondWeek();
  const { shown } = playWeek(
    17,
    ({ id, pullTo }) => (id === 'word-9' ? { option: 'thursday', insist: true } : { option: pullTo }),
    { from: next },
  );
  expect(next.flags.w2).toMatchObject({ practice: 'thursday', evening: 'own' });
  const evening = shown.filter((line) => line.moment === 'evening-11');
  expect.soft(evening.find((line) => line.kind === 'scene')?.text).toContain('Dilan is home.');
  expect
    .soft(
      evening
        .filter((line) => line.kind === 'option' || line.kind === 'pull')
        .map((line) => line.text)
        .join(' '),
    )
    .not.toMatch(/go home/i);
  anotherWeek(next);
  const third = playWeek(
    17,
    ({ id, pullTo }) => {
      if (id === 'photos-16') expect(next.flags.shelf).toBe(2);
      return { option: pullTo };
    },
    { from: next, through: 'photos-16' },
  );
  const photo = third.shown.filter((line) => line.moment === 'photos-16');
  expect(photo.find((line) => line.kind === 'scene')?.text).toContain('frame');
  expect(photo.map((line) => line.text).join(' ')).not.toMatch(
    /shelf is full|clear(?:ed)? a shelf|make room on the shelf/i,
  );
}, 120_000);

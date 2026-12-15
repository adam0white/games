import { expect, it } from 'vitest';
import { MURAT_EVENING, NIGHT_PLANS } from '../src/sim/campaign.ts';
import { FOUNDERS } from '../src/sim/cooks.ts';
import { guestLines, newGame, personOf } from '../src/sim/kitchen.ts';

const { night, at, lines } = MURAT_EVENING;

it('Murat eats here on one evening, for three lines', () => {
  const crew = [...FOUNDERS];
  const heard = NIGHT_PLANS.flatMap((plan) =>
    Array.from({ length: 1440 }, (_, minute) => guestLines({ night: plan.n, crew }, minute)).flat(),
  );
  expect(heard).toEqual([...lines]);
  expect(lines).toHaveLength(3);
});

it('is no guest when he has worked in this kitchen, even if he has left', () => {
  const murat = { id: 'murat', name: 'Murat', home: 'grill', founder: false, since: 3, wage: 60 } as const;
  expect(guestLines({ night, crew: [...FOUNDERS, murat] }, at)).toEqual([]);
  const left = { ...murat, left: { night: 12, words: 'I found other work.' } };
  expect(guestLines({ night, crew: [...FOUNDERS, left] }, at)).toEqual([]);
});

it('comes after the last hiring Sunday, so he cannot apply for work afterwards', () => {
  expect(NIGHT_PLANS.find((plan) => plan.n === night)?.week).toBe(4);
});

it('is no guest when he came with his own life from another game', () => {
  const castChapter = newGame(42).castChapter;
  if (!castChapter) throw new Error('Expected a cast chapter');
  const rafi = castChapter.actors.rafi ?? personOf(newGame(42), 'rafi');
  const carried = { ...castChapter, actors: { ...castChapter.actors, murat: rafi } } as typeof castChapter;
  expect(guestLines({ night, crew: [...FOUNDERS], castChapter }, at)).toEqual([...lines]);
  expect(guestLines({ night, crew: [...FOUNDERS], castChapter: carried }, at)).toEqual([]);
});

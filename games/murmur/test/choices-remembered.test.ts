/** A choice comes back on a later day, and Saturday names the choices that led there. */
import { describe, expect, it } from 'vitest';
import { dayStart } from '../src/sim/dilan-content.ts';
import { newGame, optionsOf } from '../src/sim/game.ts';
import { momentById } from '../src/sim/moments.ts';
import { weekStanding } from '../src/sim/standing.ts';
import type { ActionFact, GameState } from '../src/sim/types.ts';
import { aboutYouWords, choicesThatLedHere, weekReflection } from '../src/ui/choices.ts';
import { type MomentRecord, momentRecords } from '../src/ui/journal.ts';
import { followedWords, trustStory } from '../src/ui/presentation.ts';
import { morningAfter, pullWords } from '../src/ui/remembered.ts';
import { type Player, playWeek } from './played-week.ts';

const MINUTE = { morning: 6 * 60 + 40, late: 8 * 60 + 25 };
const fact = (id: string, how = ''): ActionFact => {
  const day = Number(/-(\d+):/u.exec(id)![1]);
  return { id, day, how, minute: dayStart(day) + 600 } as ActionFact;
};
const after = (id: string, day: number) =>
  morningAfter({ facts: [fact(id)], log: [] } as unknown as GameState, dayStart(day) + MINUTE.morning);

describe('the morning after', () => {
  it.each([
    ['ece-1', 2],
    ['mistake-2', 3],
    ['dinner-3', 4],
    ['shadow-4', 5],
  ])('says something different for every choice at %s', (id, day) => {
    const s = newGame(17);
    s.flags.route = true;
    const options = optionsOf(s, momentById(id)).map((option) => option.id);
    expect(options.length).toBeGreaterThan(1);
    const lines = options.map((option) => after(`${id}:${option}`, day));
    expect(lines).not.toContain(undefined);
    expect(new Set(lines).size).toBe(options.length);
  });

  it('lets the other voice keep its story on Tuesday, and only when there is one', () => {
    const road = 'Say the ring road delayed you. Everyone uses that excuse.';
    const said = (facts: ActionFact[], day: number) =>
      pullWords({ facts } as GameState, road, dayStart(day) + MINUTE.late);
    expect(said([fact('late-1:lie')], 1)).toBe(road);
    expect(said([fact('late-1:lie')], 2)).toBe('Say it was the ring road again. Keep the story the same.');
    expect(said([], 2)).toBe(road);
  });
});

/** A morning line for a later week must name choices that exist. Each list is every way the choice could end. */
it.each([
  ['returns-8', 9],
  ['word-9', 10],
  ['error-10', 11],
  ['board-11', 12],
  ['ece-13', 15],
  ['floor-15', 16],
  ['photos-16', 17],
  ['route-17', 18],
  ['complaint-18', 19],
])('begins a later week’s day with what %s left behind', (id, day) => {
  const s = newGame(17);
  const options = optionsOf(s, momentById(id)).map((option) => option.id);
  const lines = options.map((option) => after(`${id}:${option}`, day));
  expect(lines).not.toContain(undefined);
  expect(new Set(lines).size).toBe(options.length);
});

const against: Player = (card) => ({ option: card.options.find((id) => id !== card.pullTo)! });
const along: Player = (card) => ({ option: card.pullTo });

it('gives Saturday credit for a completed suggestion over the other voice', () => {
  const state = newGame(17);
  state.day = 6;
  const own = { id: 'own', ink: '“That was me.”' };
  const record: MomentRecord = {
    moment: 'mistake-2',
    sceneAt: 0,
    scene: 'Murat asks who made the mistake.',
    answer: {
      moment: 'mistake-2',
      at: 0,
      said: 'own',
      chosen: 'own',
      verdict: 'assented',
      pullWon: false,
      borrowed: false,
    },
    said: own,
    chosen: own,
    chosenAction: 'own-up',
    insisted: false,
    quiet: null,
    done: {
      who: 'narrator',
      at: 10,
      text: '“That was me.” Murat sighed, and they fixed it together in ten minutes.',
    },
    completed: true,
  };
  expect(weekReflection(state, [record])).toContain('I told Murat it was me.');
  const quiet = { ...record, said: undefined, quiet: 'explicit' as const };
  expect(followedWords(state, [record, quiet])).toContain('She made her own choice once.');
  expect(followedWords(state, [{ ...quiet, answer: { ...quiet.answer, pullWon: true } }])).toBe(
    'You gave her no advice this week. She did what the other voice wanted once.',
  );
  expect(weekReflection(state, [{ ...record, completed: false, done: undefined }])).not.toContain(
    'I told Murat it was me.',
  );
  expect(weekReflection(state, [{ ...record, said: undefined, quiet: 'explicit' }])).toContain(
    'You were quiet this week.',
  );
});

it.each([
  ['argues with the other voice', against, 'kept'],
  ['repeats the other voice', along, 'slipped'],
  ['says nothing', () => null, 'slipped'],
] as [string, Player, string][])(
  'tells someone who %s which choices mattered',
  (_, player, kind) => {
    const { state, shown, taps } = playWeek(17, player);
    const records = momentRecords(state);
    expect(weekStanding(state)?.kind).toBe(kind);

    // Every day from Tuesday to Friday begins with something a choice left behind, at whatever hour it begins.
    const firsts = [2, 3, 4, 5].map(
      (day) => shown.find((line) => line.kind === 'scene' && line.day === day)!,
    );
    for (const { day, at, text } of firsts) {
      const line = morningAfter(state, at);
      expect(line, `day ${day}`).toBeDefined();
      expect(text).toContain(line);
    }

    const led = choicesThatLedHere(state, records);
    expect(led.map((choice) => choice.person).sort()).toEqual(['Aylin', 'Ece', 'Mum', 'Murat']);
    // Her words are not printed twice when they are the ones she was given.
    if (kind === 'kept')
      expect(led.find((choice) => choice.person === 'Ece')).toMatchObject({
        heading: 'Murat and the wrong depot',
        day: 'Tuesday',
        yours: 'You suggested “That was me.”',
        after: 'Murat sighed. They fixed the delivery list together in five minutes.',
      });
    for (const { day, yours, outcome } of led) {
      const record = records.find(
        (r) => r.done && shown.some((l) => l.text === outcome && l.at === r.done?.at),
      );
      expect(record, outcome).toBeDefined();
      const dayOf = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
      expect(dayOf[Number(record!.moment.split('-').at(-1)) - 1]).toBe(day);
      const tap = taps.find((t) => t.moment === record!.moment);
      expect(yours.startsWith(tap ? 'You suggested' : 'You said nothing')).toBe(true);
    }

    // Saturday’s words about trust start from whom she followed, so a week of following you is never “the same”.
    const { followed, saturday, change } = trustStory(state.final!.hands, followedWords(state, records));
    if (kind === 'kept') {
      expect(followed).toMatch(/^She took your advice over the other voice’s \d+ times\./u);
      expect(saturday).toBe('By Saturday, she trusted you more than the other voice.');
      expect(change).toContain('trust your advice more');
    } else if (taps.length)
      expect(followed).toMatch(/^She never took your advice over the other voice’s\. You and/u);
    else expect(followed).toMatch(/^You gave her no advice this week\. She did what the other voice wanted/u);
    expect(`${followed} ${saturday}`).not.toContain('about the same');

    const nights = state.pages.map((page) => aboutYouWords(page, state.pages, records, state.version));
    if (kind === 'kept' || !taps.length)
      expect(new Set(nights).size, nights.join(' / ')).toBeGreaterThanOrEqual(4);
    // She thanks nobody for the advice to laugh at Ece: the other voice gave it too.
    if (player === along) expect(nights.join(' ')).not.toMatch(/You told me to|I remember/u);
  },
  300_000,
);

it('says that a lead has shrunk when she followed you and still trusts the other voice more', () => {
  const told = (you: number, pull: number) =>
    trustStory({ start: { you: 0.5, pull: 0.7 }, end: { you, pull } }, '').saturday;
  expect(told(0.6, 0.71)).toBe('By Saturday, she still did, but by less.');
  expect(told(0.45, 0.75)).toBe('By Saturday, she still did, and by more.');
  expect(told(0.5, 0.7)).toBe('By Saturday, she still did.');
});

/** A choice comes back on a later day, and Saturday names the choices that led there. */
import { describe, expect, it } from 'vitest';
import { dayStart } from '../src/sim/dilan-content.ts';
import { OUTCOMES_VERSION } from '../src/sim/edition.ts';
import { DAY_NAMES, NEXT_VERSION, newGame, optionsOf, queueInput } from '../src/sim/game.ts';
import { momentById } from '../src/sim/moments.ts';
import { weekStanding } from '../src/sim/standing.ts';
import type { ActionFact, GameState } from '../src/sim/types.ts';
import { aboutYouWords, choicesThatLedHere } from '../src/ui/choices.ts';
import { momentRecords } from '../src/ui/journal.ts';
import { followedWords, trustStory } from '../src/ui/presentation.ts';
import { morningAfter, pullWords } from '../src/ui/remembered.ts';
import { type Player, playWeek, type Shown } from './played-week.ts';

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
    const options = optionsOf(s, momentById(id, s.version)).map((option) => option.id);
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
  const s = newGame(17, NEXT_VERSION);
  const options = optionsOf(s, momentById(id, s.version)).map((option) => option.id);
  const lines = options.map((option) => after(`${id}:${option}`, day));
  expect(lines).not.toContain(undefined);
  expect(new Set(lines).size).toBe(options.length);
});

it('says on an outcomes morning only what the two of them really did', () => {
  const s = (outcomes: Record<string, unknown>, ...ids: string[]) =>
    ({ facts: ids.map((id) => fact(id)), log: [], flags: { outcomes } }) as unknown as GameState;
  const at = (day: number) => dayStart(day) + MINUTE.morning;
  expect(morningAfter(s({ dance: 'attended' }, 'dance-outing-16:attend'), at(17))).toContain('“Ow.”');
  expect(morningAfter(s({ map: 'checked' }, 'map-check-17:check'), at(18))).toContain('garden gate');
  // Asking is not doing: Ece said no, so there is no photo of the garden.
  expect(morningAfter(s({}, 'map-check-17:check'), at(18))).not.toContain('garden');
  expect(morningAfter(s({}, 'dance-outing-16:attend'), at(17))).not.toContain('Ow');
});

// A few scenes of the outcomes week offer one way on, and then both voices ask for it.
const against: Player = (card) => ({ option: card.options.find((id) => id !== card.pullTo) ?? card.pullTo });
const along: Player = (card) => ({ option: card.pullTo });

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
        yours: 'You suggested “That was me.”',
        after: 'Murat sighed, and they fixed it together in ten minutes.',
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
      expect(saturday).toBe('By Saturday, you had caught up.');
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

it.each([
  ['second and third week', NEXT_VERSION],
  ['outcomes week', OUTCOMES_VERSION],
])(
  'carries the morning lines and the list of choices into the %s',
  (_, edition) => {
    const state = newGame(17, edition);
    const shown: Shown[] = [];
    for (let week = 1; week <= 3; week++) {
      if (week > 1) queueInput(state, { kind: 'next' });
      shown.push(...playWeek(17, against, { from: state }).shown);
      if (week === 1) continue;
      const from = (week - 1) * 7 + 1;
      const days = week === 2 ? [9, 10, 11, 12] : [16, 17, 18, 19];
      const lines = days.map((day) => {
        const first = shown.find((line) => line.kind === 'scene' && line.day === day)!;
        const line = morningAfter(state, first.at);
        expect(first.text, `day ${day}`).toContain(line ?? 'a morning line');
        return line;
      });
      expect(new Set(lines).size).toBe(4);

      const led = choicesThatLedHere(state, momentRecords(state));
      expect(led.length).toBeGreaterThanOrEqual(3);
      expect(led.map((choice) => choice.person)).toContain('Mum');
      for (const choice of led) {
        // Each one happened this week, on the day it is given, and its result was on a page.
        expect(
          shown.some(
            (line) =>
              line.text === choice.outcome &&
              line.day >= from &&
              DAY_NAMES[((line.day - 1) % 7) + 1] === choice.day,
          ),
          choice.outcome,
        ).toBe(true);
        expect(choice.yours).toMatch(/^You (?:suggested|said nothing)/u);
      }
    }
  },
  400_000,
);

it('says that a lead has shrunk when she followed you and still trusts the other voice more', () => {
  const told = (you: number, pull: number) =>
    trustStory({ start: { you: 0.5, pull: 0.7 }, end: { you, pull } }, '').saturday;
  expect(told(0.6, 0.71)).toBe('By Saturday, she still did, but by less.');
  expect(told(0.45, 0.75)).toBe('By Saturday, she still did, and by more.');
  expect(told(0.5, 0.7)).toBe('By Saturday, she still did.');
});

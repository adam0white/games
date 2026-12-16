/** The second week has its own question, its own days, and a Monday that depends on what the first week did. */
import { beforeAll, describe, expect, it } from 'vitest';
import { clock, ctxOf, DAY_NAMES, newGame, queueInput } from '../src/sim/game.ts';
import { momentById } from '../src/sim/moments.ts';
import type { ActionFact, Ctx, Flags } from '../src/sim/types.ts';
import { eceIsReady, eceKeepsQuiet } from '../src/sim/week2.ts';
import { choicesThatLedHere } from '../src/ui/choices.ts';
import { momentRecords } from '../src/ui/journal.ts';
import { scenePreview } from '../src/ui/presentation.ts';
import { morningAfter } from '../src/ui/remembered.ts';
import { type PlayedWeek, type Player, playWeek } from './played-week.ts';
import { contradictions } from './story-truth.ts';

function twoWeeks(player: Player) {
  const first = playWeek(17, player);
  queueInput(first.state, { kind: 'next' });
  const second = playWeek(17, player, { from: first.state });
  return { first, second };
}
const against: Player = (card) => ({ option: card.options.find((id) => id !== card.pullTo)! });
const along: Player = (card) => ({ option: card.pullTo });

describe('two whole weeks', () => {
  const played: Record<string, { first: PlayedWeek; second: PlayedWeek }> = {};
  beforeAll(() => {
    played.against = twoWeeks(against);
    played.along = twoWeeks(along);
  }, 300_000);
  const scenes = (name: string, day: number) =>
    played[name]!.second.shown.filter((line) => line.kind === 'scene' && line.day === day);

  it.each(['against', 'along'])(
    'gives five different days to someone who goes %s the other voice',
    (name) => {
      const days = [8, 9, 10, 11, 12].map((day) => scenes(name, day));
      const ids = days.flat().map((line) => line.moment);
      expect(ids.filter((id) => id.startsWith('alarm-'))).toEqual(['alarm-11']);
      // No day opens at the hour, or on the card, that another one does.
      expect(new Set(days.map((day) => clock(day[0]!.at))).size).toBe(5);
      expect(new Set(days.map((day) => day[0]!.moment.split('-')[0])).size).toBe(5);
      for (const day of days) expect(day.length).toBeLessThanOrEqual(6);
      expect(scenes(name, 9)).toHaveLength(3);
      // The week's question is put on Monday and again on Tuesday.
      for (const day of [8, 9])
        expect(
          scenes(name, day).some((line) => line.text.includes('Friday')),
          `day ${day}`,
        ).toBe(true);
      expect(days[4]!.at(-1)!.moment).toMatch(/^(?:call|hands)-12$/u);
    },
  );

  it('begins the second Monday with what the first week did to Ece', () => {
    const owned = scenes('against', 8)[0]!;
    const blamed = scenes('along', 8)[0]!;
    expect(played.against!.first.state.chosen['mistake-2']).toBe('own');
    expect(owned.moment).toBe('back-8');
    expect(owned.text).toContain('That was me. Ece.”');
    expect(blamed.moment).toBe('back-8');
    expect(blamed.text).toContain('I don’t trust my scanner');
  });

  it('repeats the words that got her up on one quiet morning only', () => {
    const { state, shown } = played.against!.second;
    const before = shown.filter((l) => l.kind === 'reply' && l.day !== 11).map((l) => l.text);
    expect(before.filter((line) => line === 'Put your feet on the floor.')).toHaveLength(1);
    // She did use them more often than that, and the evening pages still count it.
    const used = state.pages.filter(
      (p) => p.day >= 8 && p.turnedAlone.includes('Put your feet on the floor'),
    );
    expect(used.length).toBeGreaterThan(1);
  });

  it.each(['against', 'along'])('says nothing untrue to someone who goes %s the other voice', (name) => {
    const { first, second } = played[name]!;
    expect(contradictions({ ...second, shown: [...first.shown, ...second.shown] })).toEqual([]);
  });

  it('brings choices back the next day, and names them on Saturday', () => {
    const { state, shown } = played.against!.second;
    const lines = [9, 10, 11, 12].map((day) => {
      const first = scenes('against', day)[0]!;
      const line = morningAfter(state, first.at);
      expect(first.text, `day ${day}`).toContain(line ?? 'a morning line');
      return line;
    });
    expect(new Set(lines).size).toBe(4);
    const led = choicesThatLedHere(state, momentRecords(state));
    expect(led.map((choice) => choice.person).sort()).toEqual(['Aylin', 'Ece', 'Mum', 'The letter']);
    for (const choice of led)
      expect(
        shown.some((line) => line.text === choice.outcome && DAY_NAMES[line.day] === choice.day),
        choice.outcome,
      ).toBe(true);
  }, 240_000);
});

// The cards themselves, with only the facts they read.
const context = (ids: string[], flags: Flags = {}): Ctx => ({
  ...ctxOf(newGame(17)),
  day: 12,
  week: 2,
  flags,
  facts: ids.map((id) => ({ id }) as ActionFact),
});
const text = (value: string | ((c: Ctx) => string) | undefined, c: Ctx) =>
  typeof value === 'function' ? value(c) : (value ?? '');
const options = (id: string, c: Ctx) => {
  const { options } = momentById(id);
  return typeof options === 'function' ? options(c) : options;
};

it('puts the week’s question on the screen before “More”', () => {
  const histories = [
    context([], { eceBlamed: true }),
    context(['mistake-2:own']),
    context([]),
    context([], { w2: { begun: 'list' } }),
  ];
  for (const id of ['back-8', 'word-9'])
    for (const c of histories)
      for (const late of [false, true]) {
        const { lead, rest } = scenePreview(
          text(momentById(id).scene, { ...c, flags: { ...c.flags, late } }),
        );
        expect(lead).toContain('Friday');
        expect(rest).toBe('');
      }
});

it('lets her tell Ece about the scanner at last, and not twice', () => {
  const blamed = context([], { eceBlamed: true });
  expect(options('back-8', blamed).map((o) => o.id)).toContain('tell');
  expect(options('back-8', context(['mistake-2:own'])).map((o) => o.id)).not.toContain('tell');
  const s = newGame(17);
  s.flags.eceBlamed = true;
  momentById('back-8').after?.(s, 'tell');
  expect(s.flags).toMatchObject({ eceBlamed: false, ownedMistake: true });
});

it('lets what Ece learned decide what happens when Dilan does not help', () => {
  const taught = context(['back-8:ask', 'returns-8:let', 'alarm-11:ask']);
  const untaught = context(['back-8:luck', 'returns-8:redo', 'alarm-11:up']);
  expect([eceIsReady(taught), eceIsReady(untaught)]).toEqual([true, false]);
  for (const [id, option] of [
    ['call-12', 'ask'],
    ['call-12', 'leave'],
    ['hands-12', 'wait'],
  ] as const) {
    const done = (c: Ctx) => text(options(id, c).find((o) => o.id === option)?.done, c);
    expect(done(taught)).not.toBe(done(untaught));
  }
});

it('does not tell her to go home when she is there, or offer “Say nothing” twice', () => {
  const inks = (id: string, c: Ctx) => options(id, c).map((o) => text(o.ink, c));
  expect(inks('evening-11', context([]))).toContain('Finish the shelf.');
  expect(inks('evening-11', context([], { w2: { practice: 'thursday' } }))).toContain(
    'Go home. Finish the shelf.',
  );
  expect(inks('hands-12', context([])).join(' ')).not.toContain('Say nothing');
});

it('remembers how far the shelf got', () => {
  const scene = (shelf?: number) => text(momentById('evening-11').scene, context([], shelf ? { shelf } : {}));
  expect(scene()).toContain('in pieces');
  expect(scene(1)).not.toContain('in pieces');
  expect(scene(1)).toContain('two sides and a back');
});

it('stops Ece asking when she was corrected in front of everyone', () => {
  const shamed = context(['reading-10:public', 'error-10:room']);
  const once = context(['error-10:room']);
  expect([eceKeepsQuiet(shamed), eceKeepsQuiet(once)]).toEqual([true, false]);
  expect(text(momentById('call-12').scene, shamed)).toContain('This message was deleted.');
  expect(text(momentById('call-12').scene, once)).toContain('It is Ece.');
});

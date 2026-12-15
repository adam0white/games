/** Every weekday of the first week has its own shape, and the shape follows from what has already happened. */
import { expect, it } from 'vitest';
import { clock } from '../src/sim/game.ts';
import { momentById } from '../src/sim/moments.ts';
import { type Player, playWeek } from './played-week.ts';

const against: Player = (card) => ({ option: card.options.find((id) => id !== card.pullTo)! });
const along: Player = (card) => ({ option: card.pullTo });
const only =
  (wishes: Record<string, string>): Player =>
  (card) =>
    wishes[card.id] ? { option: wishes[card.id]!, insist: true } : against(card);

/** The cards of each weekday, in order, with the minute of the first. */
function shapeOf(player: Player) {
  const week = playWeek(17, player);
  const scenes = week.shown.filter((line) => line.kind === 'scene');
  const days = [1, 2, 3, 4, 5].map((day) => {
    const cards = scenes.filter((line) => line.day === day);
    return {
      ids: cards.map((line) => line.moment),
      starts: clock(cards[0]!.at),
      places: [...new Set(cards.map((line) => momentById(line.moment).place))],
    };
  });
  return { ...week, days, text: (id: string) => scenes.find((line) => line.moment === id)?.text ?? '' };
}

it.each([
  ['argues with the other voice', against],
  ['repeats the other voice', along],
  ['says nothing', () => null],
] as [string, Player][])(
  'gives someone who %s five different days',
  (_, player) => {
    const { days, shown, state } = shapeOf(player);
    const [mon, tue, wed, thu, fri] = days as [
      (typeof days)[0],
      (typeof days)[0],
      (typeof days)[0],
      (typeof days)[0],
      (typeof days)[0],
    ];
    // The alarm is a card on Monday, and on Friday when it has been switched off. No other morning asks about it.
    expect(days.flatMap((day) => day.ids).filter((id) => id.startsWith('alarm-'))).toEqual([
      'alarm-1',
      'alarm-5',
    ]);
    expect(new Set(days.map((day) => day.ids[0]!.split('-')[0])).size).toBeGreaterThanOrEqual(4);
    expect(new Set(days.map((day) => day.places.join())).size).toBe(5);
    expect(new Set(days.map((day) => day.ids.length)).size).toBeGreaterThanOrEqual(3);
    for (const day of days) expect(day.ids.length).toBeGreaterThanOrEqual(4);
    // Only Monday is the long ordinary day.
    for (const day of [tue, wed, thu, fri]) expect(day.ids.length).toBeLessThan(mon.ids.length);

    expect(tue.ids[0]).toBe('late-2');
    expect(wed.ids.slice(-3)).toEqual(['table-3', 'dinner-3', 'door-3']);
    expect(thu.starts).toBe('17:05');
    expect(fri.starts).toBe('06:40');

    // The mornings without a card still happened: each left a fact and a line, and none counts as your silence.
    for (const day of [2, 3, 4]) {
      const fact = state.facts.find((f) => f.id.startsWith(`alarm-${day}:`))!;
      expect(fact.how).toMatch(/^(?:get-up|snooze)$/u);
      expect(state.log.some((line) => line.who === 'narrator' && line.at === fact.minute)).toBe(true);
    }
    expect(shown.some((line) => /^(?:alarm-[234]|lunch-4)$/u.test(line.moment))).toBe(false);

    // Murat writes a late hour down once on each day she is late, and Thursday's is told with her lunch.
    const late = (day: number) => state.facts.some((f) => f.id === `alarm-${day}:snooze`);
    const lunch = state.log.find((line) => line.text.includes('At lunch Ece did an impression'))!.text;
    expect(lunch.includes('Murat wrote this morning’s time next to her name')).toBe(late(4));
    expect(lunch.includes('next to her name again')).toBe(late(4) && late(3));
    expect(shown.find((line) => line.moment === 'ece-4' && line.kind === 'scene')!.text).not.toContain(
      'in pen',
    );
  },
  200_000,
);

it('makes the second alarm, and the call on Thursday, answer for what came before', () => {
  const up = shapeOf(only({ 'alarm-1': 'up', 'door-3': 'mine' }));
  const slept = shapeOf(only({ 'alarm-1': 'snooze', 'door-3': 'hers' }));
  expect(up.state.chosen['alarm-1']).toBe('up');
  expect(slept.state.chosen['alarm-1']).toBe('snooze');
  expect(up.text('alarm-5')).toContain('On Monday you spoke first.');
  expect(slept.text('alarm-5')).toContain('On Monday she stayed in bed');
  expect(up.text('mum-4')).toContain('told Mum she would ring at eight');
  expect(slept.text('mum-4')).toContain('The phone rings. It is Mum');
}, 200_000);

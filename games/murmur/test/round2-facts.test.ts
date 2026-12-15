import { expect, it } from 'vitest';
import { dayStart, LABEL } from '../src/sim/dilan-content.ts';
import { WILLINGNESS_OUTCOMES_EDITION, WILLINGNESS_THREE_WEEK_EDITION } from '../src/sim/edition.ts';
import { callFacts, completedChoices, promisesForDay } from '../src/sim/facts.ts';
import { ctxOf, newGame } from '../src/sim/game.ts';
import { momentsOf } from '../src/sim/moments.ts';
import type { ActionFact } from '../src/sim/types.ts';
import { dayRecap, type RecapEvent, recapLabel } from '../src/ui/recap.ts';

const fact = (id: string, day: number, how: string, at = 18 * 60): ActionFact => ({
  id,
  day,
  minute: dayStart(day) + at,
  who: 'dilan',
  how,
});

it('keeps the Wednesday morning call on Wednesday and waits for the full week-two conversation', () => {
  const morning = fact('note-3:call', 3, 'call-mum', 7 * 60 + 35);
  const dial = fact('bus-8:call', 8, 'call-mum');
  const photographs = fact('photos-16:photos', 16, 'call-mum');
  const record = { facts: [morning, dial, photographs] };
  const missed = [LABEL.alarm, LABEL.mum];
  expect(callFacts(record)).toEqual([morning]);
  expect(promisesForDay(record, 3, [], missed)).toEqual({ kept: [LABEL.mum], missed: [LABEL.alarm] });
  expect(promisesForDay(record, 4, [], missed)).toEqual({ kept: [], missed });
  expect(promisesForDay(record, 8, [], missed)).toEqual({ kept: [], missed });

  const conversation = fact('mum-attention-8:listen', 8, 'listen-to-mum');
  record.facts.push(conversation);
  expect(callFacts(record)).toEqual([morning, conversation]);
  expect(promisesForDay(record, 8, [], missed)).toEqual({ kept: [LABEL.mum], missed: [LABEL.alarm] });
});

it('uses completion for later choices and leaves out automatic routine activity', () => {
  const chosen = { 'alarm-1': 'up', 'murat-2': 'own', 'route-3': 'no' };
  const facts = [
    fact('alarm-1:up', 1, 'get-up'),
    fact('routine:1:7', 1, 'meal'),
    fact('route-3:route', 3, 'extra-route'),
    fact('shelf-visit-6:also', 6, 'shelf'),
  ];
  expect(completedChoices({ facts, chosen })).toEqual({ 'alarm-1': 'up', 'route-3': 'route' });
  expect(completedChoices({ chosen })).toBe(chosen);
});

it('keeps the words Dilan recorded before deciding to call on Saturday', () => {
  const state = newGame(17);
  state.day = 6;
  state.facts = [fact('note-3:call', 3, 'call-mum'), fact('bowl-5:call', 5, 'call-mum')];
  const draft = ctxOf(state).note;
  state.facts.push(fact('voice-6:call', 6, 'call-mum'));
  expect(callFacts(state)).toHaveLength(3);
  expect(ctxOf(state).note).toBe(draft);
});

it('shows in-person time that kept the promise without reporting it as a call', () => {
  const dinner: RecapEvent = {
    id: 'dinner-3:truth',
    moment: 'dinner-3',
    action: 'dinner',
    day: 3,
    start: dayStart(3) + 19 * 60 + 45,
    end: dayStart(3) + 21 * 60 + 15,
    text: 'Mum put down the knife and sat with her.',
    fulfilled: true,
    call: false,
  };
  const recap = dayRecap(3, [dinner], { kept: [LABEL.aylin, LABEL.mum], missed: [] });
  expect(recap.checks).toEqual([
    { label: LABEL.aylin, event: dinner },
    { label: LABEL.mum, event: dinner },
  ]);
  expect(recapLabel(LABEL.mum, false, recap.factBased, dinner)).toBe('time with Mum');
});

it('gives each repeated third-week routine its own scene', () => {
  for (const [version, routines] of [
    [WILLINGNESS_THREE_WEEK_EDITION, ['alarm']],
    [WILLINGNESS_OUTCOMES_EDITION, ['alarm', 'bus', 'bed']],
  ] as const) {
    for (const routine of routines) {
      const scenes = [15, 16, 17, 18, 19].map((day) => {
        const scene = momentsOf(day, version).find((m) => m.id === `${routine}-${day}`)?.scene;
        return typeof scene === 'function'
          ? scene({
              day,
              version,
              flags: {},
              missedMum: 0,
              tired: false,
              chosen: {},
              note: '',
              week: 3,
              weekday: day - 14,
              phrases: [],
            })
          : scene;
      });
      expect(scenes.every(Boolean)).toBe(true);
      expect(new Set(scenes).size).toBe(5);
    }
  }
});

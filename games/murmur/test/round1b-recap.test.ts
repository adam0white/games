import { beforeAll, describe, expect, it } from 'vitest';
import { dayStart, LABEL } from '../src/sim/dilan-content.ts';
import { PLAYTEST_EDITION } from '../src/sim/edition.ts';
import { newGame, nextCardAt, queueInput, runToCard } from '../src/sim/game.ts';
import type { GameState } from '../src/sim/types.ts';
import {
  conversationWords,
  intentionWords,
  sceneWords,
  sentenceWords,
  spokenAction,
} from '../src/ui/presentation.ts';
import { dayRecap, type RecapEvent, recapEvents, recapThreads } from '../src/ui/recap.ts';

let week: GameState;
let events: RecapEvent[];

function reachNextCard(s: GameState) {
  const at = nextCardAt(s);
  if (at !== null) s.minute = Math.max(s.minute, at);
  runToCard(s);
}

beforeAll(() => {
  week = newGame(17, PLAYTEST_EDITION);
  for (let turns = 0; week.phase !== 'end' && turns < 80; turns++) {
    if (week.phase === 'evening') {
      queueInput(week, { kind: 'next' });
      continue;
    }
    reachNextCard(week);
    if (!week.card) continue;

    if (week.card.moment === 'alarm-5') queueInput(week, { kind: 'say', option: 'up', insist: true });
    else if (week.card.moment === 'lunch-5') queueInput(week, { kind: 'say', option: 'bowl' });
    else if (week.card.moment === 'bowl-5') queueInput(week, { kind: 'say', option: 'call' });
    else queueInput(week, { kind: 'quiet' });
  }
  expect(week.phase).toBe('end');
  events = recapEvents(week);
}, 120_000);

function recap(day: number) {
  return dayRecap(
    day,
    events,
    week.pages.find((page) => page.day === day),
  );
}

it('does not give Wednesday call credit after Dilan leaves Mum’s message and attends dinner', () => {
  expect(week.log).toContainEqual(
    expect.objectContaining({ text: 'She left the message without replying. The kettle boiled twice.' }),
  );
  // The retained replay still treats dinner as time with Mum. The player sees a call check only for an actual call.
  expect(week.pages.find((page) => page.day === 3)?.kept).toContain(LABEL.mum);
  expect(recap(3).checks.map((check) => check.label)).not.toContain(LABEL.mum);
});

it('describes actual actions in all six daily summaries, including Tuesday and Friday', () => {
  for (let day = 1; day <= 6; day++) expect(recap(day).highlights.length).toBeGreaterThan(0);
  expect(recap(2).highlights).toContainEqual(expect.objectContaining({ moment: 'mistake-2' }));
  expect(recap(5).highlights).toContainEqual(
    expect.objectContaining({ moment: 'bowl-5', text: expect.stringContaining('called from the car park') }),
  );
});

it('returns the exact scene and completed action behind both Saturday checks', () => {
  const dayThree = recap(3).checks;
  expect(dayThree).toContainEqual({
    label: LABEL.aylin,
    event: expect.objectContaining({ moment: 'dinner-3', action: 'dinner', fulfilled: true }),
  });
  expect(recap(5).checks).toContainEqual({
    label: LABEL.mum,
    event: expect.objectContaining({
      moment: 'bowl-5',
      action: 'call-mum',
      text: expect.stringContaining('called from the car park'),
      fulfilled: true,
    }),
  });
  expect(recapThreads(week.final?.threads ?? [], events)).not.toEqual(
    expect.arrayContaining([expect.stringContaining('lock screen')]),
  );
});

describe('completed action wording', () => {
  it('explains how the same tiredness outlasted water and a walk', () => {
    const state = newGame(17, PLAYTEST_EDITION);
    for (let turn = 0; turn < 10; turn++) {
      reachNextCard(state);
      if (state.card?.moment === 'slump-1') break;
      queueInput(state, { kind: 'quiet' });
    }
    expect(state.card?.moment).toBe('slump-1');
    queueInput(state, { kind: 'say', option: 'walk', insist: true });
    expect(state.chosen['slump-1']).toBe('walk');
    expect(recapEvents(state).find((event) => event.moment === 'slump-1')?.text).toMatch(
      /water.+still tired.+fell asleep/i,
    );
  }, 120_000);

  it('puts the Friday board decision into Dilan’s first person', () => {
    expect(spokenAction('Finish your own board with a coffee.')).toBe('finish my own board with a coffee');
  });

  it('describes a repeat overshoot and leaves out an unsupported coffee count', () => {
    const line = 'She kept scrolling and missed her stop by two stops.';
    const first = week.log.find((item) => item.text === line);
    const second = week.log.find((item) => item.text === line && first && item.at > first.at);
    expect(first).toBeDefined();
    expect(second).toBeDefined();
    expect(conversationWords(week, line, second?.at)).toContain('two stops late again');
    expect(conversationWords(week, 'She lay awake past midnight because of the third coffee.')).toBe(
      'The afternoon coffee kept her awake past midnight.',
    );
  });

  it('does not present an unattended call as a promise, and keeps letter details on the reading event', () => {
    const s = newGame(17, PLAYTEST_EDITION);
    const at = dayStart(1) + 60;
    expect(intentionWords(s, LABEL.mum)).toBe('I want to make time to talk to Mum.');
    s.chosen['note-1'] = 'reply';
    expect(intentionWords(s, LABEL.mum)).toBe('I told Aylin I’d call Mum tonight.');
    const text =
      'Dilan has read the tenancy letter. It is still unsigned. The envelope is open by her shoes. The renewal is for one year.';
    expect(sceneWords(s, text, at)).toContain('The renewal is for one year.');
    s.log.push({
      at: at - 1,
      who: 'narrator',
      text: 'She read the tenancy letter. The renewal is for one year.',
    });
    expect(sceneWords(s, text, at)).toBe(
      'The tenancy letter is still unsigned. The envelope is open by her shoes.',
    );
  });

  it('never moves a second period outside a complete quotation', () => {
    expect(sentenceWords('She said, “I’m going to sleep.”.')).toBe('She said, “I’m going to sleep.”');
  });
});

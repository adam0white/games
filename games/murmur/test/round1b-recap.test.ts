import { beforeAll, describe, expect, it } from 'vitest';
import { dayStart, LABEL } from '../src/sim/dilan-content.ts';
import { newGame, nextCardAt, queueInput, runToCard } from '../src/sim/game.ts';
import type { GameState } from '../src/sim/types.ts';
import {
  conversationWords,
  intentionWords,
  sceneWords,
  sentenceWords,
  spokenAction,
} from '../src/ui/presentation.ts';
import { dayRecap, type RecapEvent, recapEvents, recapLabel, recapThreads } from '../src/ui/recap.ts';

let week: GameState;
let events: RecapEvent[];

function reachNextCard(s: GameState) {
  const at = nextCardAt(s);
  if (at !== null) s.minute = Math.max(s.minute, at);
  runToCard(s);
}

beforeAll(() => {
  week = newGame(17);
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

it('gives no call credit for Wednesday’s dinner, after Dilan left Mum’s message', () => {
  expect(week.facts.some((fact) => fact.id === 'note-3:call')).toBe(false);
  // Dinner was time with Mum, and the page says that, never that Dilan called.
  const shown = recap(3).checks.map(({ label, event }) => recapLabel(label, false, true, event));
  expect(shown).toContain('time with Mum');
  expect(shown).not.toContain('call to Mum');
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
    const state = newGame(17);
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

  it('never counts a third coffee that nobody drank', () => {
    expect(conversationWords(week, 'She lay awake past midnight because of the third coffee.')).toBe(
      'The afternoon coffee kept her awake past midnight.',
    );
  });

  it('keeps the renewal deadline on the second card after she reads the letter', () => {
    const s = newGame(17);
    const at = dayStart(1) + 60;
    expect(intentionWords(s, LABEL.mum)).toBe('I want to make time to talk to Mum.');
    s.facts.push({ id: 'note-1:reply', day: 1, minute: at - 5, who: 'dilan', how: 'reply' });
    expect(intentionWords(s, LABEL.mum)).toBe('I told Aylin I’d call Mum tonight.');
    const text =
      'Dilan has read the tenancy letter. It is still unsigned. The envelope is open on the table. The renewal is for one year. The signed copy is due back Friday at 17:00.';
    expect(conversationWords(s, text, at)).toContain('“Another year. I’ve got till five on Friday');
    s.facts.push({ id: 'letter-1:read', day: 1, minute: at - 1, who: 'dilan', how: 'read-letter' });
    expect(sceneWords(s, text, at)).toBe(
      'The lease renewal is still unsigned. “I’ve got till five on Friday to sign it and take it back,” she thinks.',
    );
  });

  it('never moves a second period outside a complete quotation', () => {
    expect(sentenceWords('She said, “I’m going to sleep.”.')).toBe('She said, “I’m going to sleep.”');
  });
});

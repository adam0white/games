import { exportRun, readRunHistory } from '@adam0white/human-framework';
import { describe, expect, it } from 'vitest';
import { dayStart, LABEL } from '../src/sim/dilan-content.ts';
import {
  CORRECTED_OUTCOMES_EDITION,
  PLAYTEST_EDITION,
  PLAYTEST_THREE_WEEK_EDITION,
} from '../src/sim/edition.ts';
import { cardView, NEXT_VERSION, newGame, queueInput, runToCard } from '../src/sim/game.ts';
import { ctxOf } from '../src/sim/game-hf4.ts';
import { momentById, momentsOf } from '../src/sim/moments.ts';
import { weekStanding } from '../src/sim/standing.ts';
import type { Ctx, GameState, Opt } from '../src/sim/types.ts';
import { journalLines, type MomentRecord } from '../src/ui/journal.ts';
import { finalInputWords, finalNoteLabel } from '../src/ui/presentation.ts';
import { notebookTally } from '../src/ui/tally.ts';

function reach(s: GameState, id: string) {
  for (let count = 0; count < 150; count++) {
    if (s.phase === 'day') {
      runToCard(s);
      if (s.card?.moment === id) return;
      if (s.card) queueInput(s, { kind: 'quiet' });
    } else queueInput(s, { kind: 'next' });
  }
  throw Error(`Did not reach ${id}`);
}

describe('completed native actions on an ordinary week', () => {
  const s = newGame(17);
  it('publishes the completed bedtime line before the evening page', () => {
    reach(s, 'bed-1');
    const bedtime = s.minute;
    queueInput(s, { kind: 'quiet' });
    runToCard(s);
    expect(s.phase).toBe('evening');
    const completed = s.log.find((l) => l.at > bedtime && l.who === 'narrator');
    expect(completed).toBeDefined();
    expect(s.minute).toBe(completed?.at);
    expect(journalLines(s)).toContainEqual(completed);
  }, 120_000);

  it('counts Wednesday’s completed kitchen call in Saturday’s note', () => {
    reach(s, 'note-3');
    expect(cardView(s)?.options.some((o) => o.id === 'call')).toBe(true);
    queueInput(s, { kind: 'say', option: 'call', insist: true });
    expect(s.chosen['note-3']).toBe('call');
    expect(s.log.at(-1)?.text).toContain('called from the kitchen');
    expect(ctxOf(s).note).toContain('I didn’t call every day.');
  }, 120_000);

  it('submits only the available Wednesday route options and advice to HF', () => {
    s.cast!.extraWork.dilan = false;
    reach(s, 'route-3');
    const view = cardView(s);
    expect(view?.options.map((o) => o.id)).toEqual(['no', 'reveal-murat']);
    queueInput(s, { kind: 'quiet' });
    const entries = readRunHistory(exportRun(s.hf.run)).flatMap((turn) => turn.inputs);
    const offers = entries.find((i) => i.id === 'route-3:offers');
    const advice = entries.find((i) => i.id === 'route-3:pull');
    expect(offers?.kind === 'offers.received' && offers.payload.offers.map((offer) => offer.id)).toEqual([
      'no',
      'reveal-murat',
    ]);
    expect(advice?.kind === 'suggestion.received' && advice.payload.received).toMatchObject({
      suggestion: { affordanceId: 'no' },
    });
  }, 120_000);
});

function authoredText(o: Opt, c: Ctx) {
  return typeof o.done === 'function' ? o.done(c) : o.done;
}

it('records the second oversleep and describes the third without saying twice', () => {
  const s = newGame(17);
  const c = ctxOf(s);
  const truth = (moment: string) => {
    const opts = momentById(moment, s.version).options;
    return (typeof opts === 'function' ? opts(c) : opts).find((o) => o.id === 'truth')!;
  };
  c.flags.lateDays = 1;
  expect(authoredText(truth('late-2'), c)).toContain('That’s twice');
  c.flags.lateDays = 2;
  expect(authoredText(truth('late-3'), c)).not.toContain('That’s twice');
});

it('gives each completed week-two call its own conversation', () => {
  const s = newGame(17);
  const c = { ...ctxOf(s), week: 2 };
  const endings = [8, 9, 10, 11, 12].map((day) => {
    const m = momentsOf(day, s.version).find((m) => m.id === `mum-attention-${day}`)!;
    const ctx = { ...c, day, weekday: day - 7 };
    const opts = typeof m.options === 'function' ? m.options(ctx) : m.options;
    return authoredText(opts.find((o) => o.id === 'listen')!, ctx);
  });
  expect(new Set(endings).size).toBe(5);
});

it.each([NEXT_VERSION, CORRECTED_OUTCOMES_EDITION])(
  'varies week-one bus calls in the %s campaign',
  (edition) => {
    const c = ctxOf(newGame(17, edition));
    const endings = [1, 2, 4, 5].map((day) => {
      const ctx = { ...c, day, weekday: day };
      const { options } = momentById(`bus-${day}`, edition);
      const call = (typeof options === 'function' ? options(ctx) : options).find((o) => o.id === 'call');
      if (!call) throw Error('Missing call option');
      return authoredText(call, ctx);
    });
    expect(new Set(endings).size).toBe(4);
  },
);

it('recalls advice on the actual third Saturday card', () => {
  const s = newGame(17, NEXT_VERSION);
  s.day = 20;
  const record = (moment: string, id: string, ink: string): MomentRecord => {
    const option = { id, ink };
    return {
      moment,
      sceneAt: dayStart(20),
      scene: '',
      answer: { moment, at: dayStart(20), chosen: id, pullWon: false, borrowed: false, said: id },
      said: option,
      chosen: option,
      chosenAction: '',
      insisted: false,
      quiet: null,
      completed: true,
    };
  };
  expect(
    finalInputWords(s, [
      record('voice-6', 'delete', 'Delete the first note.'),
      record('voice-20', 'revise', 'Change the advice before sending.'),
    ]),
  ).toContain('Change the advice');
});

function finishedWeek(day: number, version?: string) {
  const s = newGame(17, version);
  s.day = day;
  s.phase = 'end';
  s.final = {} as NonNullable<GameState['final']>;
  return s;
}

it('counts only recorded inputs from the third week', () => {
  const s = finishedWeek(20, PLAYTEST_THREE_WEEK_EDITION);
  for (const day of [1, 8, 15]) s.inputs.push({ kind: 'quiet', at: dayStart(day) });
  expect(notebookTally(s, true)).toContain('1 recorded choice');
});

it('names missed alarms without predicting loss of the route', () => {
  const s = finishedWeek(6);
  s.pages = [
    {
      day: 4,
      kept: [],
      missed: Array.from({ length: 3 }, () => LABEL.alarm),
      style: 'accounting',
      resolves: [],
      aboutYou: '',
      herLine: '',
      phrases: [],
      turnedAlone: [],
      learned: [],
      hands: { you: 0.5, pull: 0.5 },
    },
  ];
  // From 0.11 the first week also names what people lost.
  expect(weekStanding(s)?.line).toBe(
    'Dilan overslept on several mornings this week. She never called Mum. She left Ece to manage alone at the depot.',
  );
});

it('answers Saturday’s text without saying Dilan is at work', async () => {
  const { replyWords } = await import('../src/ui/reply.ts');
  const s = newGame(17, PLAYTEST_EDITION);
  s.day = 13;
  s.queue = ['ece-13'];
  s.card = { moment: 'ece-13', openedAt: s.minute, closesAt: s.minute + 5, borrowed: false };
  queueInput(s, { kind: 'say', option: 'offer' });
  expect(s.answer).toMatchObject({ chosen: 'down' });
  if (!s.answer) throw Error('Missing answer');
  expect(replyWords(s, s.answer)).toBe(
    'I’ve read her message. It can wait. I’m going to leave the phone down.',
  );
});

it('labels a completed third Saturday note as kept or revised and sent', () => {
  const s = newGame(17, NEXT_VERSION);
  s.day = 20;
  s.flags.w3 = { note: 'Mum, it’s me.' };
  const page = { ...finishedWeek(20).final!, note: 'Mum, it’s me.' };
  expect(finalNoteLabel(s, { ...page, sent: 'keep' })).toBe('Voice note to Mum · kept');
  expect(finalNoteLabel(s, { ...page, sent: 'revise' })).toBe('Voice note to Mum · revised and sent');
});

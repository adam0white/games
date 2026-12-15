import { exportRun, forkRun, readRunHistory } from '@adam0white/human-framework';
import { expect, it } from 'vitest';
import { dayStart, LABEL } from '../src/sim/dilan-content.ts';
import {
  CORRECTED_EDITION,
  CORRECTED_OUTCOMES_EDITION,
  PLAYTEST_EDITION,
  PLAYTEST_OUTCOMES_EDITION,
} from '../src/sim/edition.ts';
import { playedFirstWeek } from '../src/sim/firstweek.ts';
import {
  anotherWeek,
  canAnotherWeek,
  ctxOf,
  NEXT_VERSION,
  newGame,
  queueInput,
  runToCard,
} from '../src/sim/game.ts';
import { momentById, momentsOf } from '../src/sim/moments.ts';
import { outcomeThreads } from '../src/sim/outcomes.ts';
import type { Ctx, GameState, Opt } from '../src/sim/types.ts';
import { weekTwoThreads } from '../src/sim/week2.ts';
import { trustChangeWords } from '../src/ui/presentation.ts';

let started: GameState | undefined;
function freshWeekTwo(): GameState {
  started ??= anotherWeek(playedFirstWeek(17, NEXT_VERSION));
  const { hf, ...host } = started;
  const { run, ...bridge } = hf;
  return { ...structuredClone(host), hf: { ...structuredClone(bridge), run: forkRun(run) } };
}

const words = (value: string | ((c: Ctx) => string), c: Ctx) =>
  typeof value === 'function' ? value(c) : value;

function option(s: GameState, id: string, choice: string, c: Ctx): Opt {
  const m = momentById(id, s.version);
  const o = (typeof m.options === 'function' ? m.options(c) : m.options).find((o) => o.id === choice);
  if (!o) throw Error(`Missing ${id}/${choice}`);
  return o;
}

it('records and penalizes the second oversleep on day eight', () => {
  const state = freshWeekTwo();
  // Control only the authored prior-offence count; the new oversleep and admission go through HF.
  state.flags.lateDays = 1;
  runToCard(state);
  expect(state.card?.moment).toBe('alarm-8');
  queueInput(state, { kind: 'say', option: 'snooze' });
  for (let turns = 0; turns < 4; turns++) {
    runToCard(state);
    if (state.card?.moment === 'late-8') break;
    queueInput(state, { kind: 'quiet' });
  }
  expect(state.card?.moment).toBe('late-8');
  const c = ctxOf(state);
  const truth = option(state, 'late-8', 'truth', c);
  expect(words(truth.done, c)).toMatch(/Murat wrote it down/);
  expect(typeof truth.gives === 'function' && truth.gives(c)).toEqual({ esteem: -0.2, competence: -0.1 });
  queueInput(state, { kind: 'say', option: 'truth', insist: true });
  expect(state.chosen['late-8']).toBe('truth');
  expect(state.flags.lateDays).toBe(2);
  expect(state.log.some((line) => line.at >= dayStart(8) && /Murat wrote it down/.test(line.text))).toBe(
    true,
  );
  const native = readRunHistory(exportRun(state.hf.run)).flatMap((turn) => turn.inputs);
  const completed = native.findLast(
    (input) =>
      input.kind === 'action.resolved' &&
      input.payload.outcome?.actionId === 'own-up' &&
      input.payload.disposition === 'completed' &&
      input.at >= dayStart(8) * 60_000,
  );
  expect(completed).toMatchObject({
    payload: { outcome: { actual: { psychological: { esteem: -0.2, competence: -0.1 } } } },
  });
  const retained = newGame(17, CORRECTED_EDITION);
  const oldCtx = { ...c, version: retained.version };
  const oldTruth = option(retained, 'late-8', 'truth', oldCtx);
  expect(words(oldTruth.done, oldCtx)).toContain('handed her the tea');
  expect(typeof oldTruth.gives === 'function' && oldTruth.gives(oldCtx)).toEqual({
    esteem: 0.1,
    safety: 0.1,
  });
}, 180_000);

it('reports the dance outcome only from Tuesday of the outcomes week', () => {
  const state = newGame(17, PLAYTEST_OUTCOMES_EDITION);
  state.day = 15;
  expect(outcomeThreads(state)).toEqual(['The old covered-delivery grievance remains open.']);
  state.day = 16;
  expect(outcomeThreads(state).join(' ')).toContain('did not attend Aylin’s dance night');
  state.flags.outcomes = { dance: 'attended' };
  expect(outcomeThreads(state).join(' ')).toContain('attended Aylin’s dance night on her terms');
  const retained = newGame(17, CORRECTED_OUTCOMES_EDITION);
  retained.day = 15;
  expect(outcomeThreads(retained).join(' ')).toContain('did not attend Aylin’s dance night');
});

it('starts the selected three-week campaign at Monday of week two and continues to week three', () => {
  const state = freshWeekTwo();
  runToCard(state);
  expect(state.version).toBe(NEXT_VERSION);
  expect(state.card?.moment).toBe('alarm-8');
  for (let turns = 0; turns < 90 && state.phase !== 'end'; turns++) {
    if (state.phase === 'evening') queueInput(state, { kind: 'next' });
    runToCard(state);
    if (state.card) queueInput(state, { kind: 'quiet' });
  }
  expect(state).toMatchObject({ day: 13, phase: 'end' });
  expect(canAnotherWeek(state)).toBe(true);
  anotherWeek(state);
  runToCard(state);
  expect(state).toMatchObject({ day: 15, phase: 'day', card: { moment: 'alarm-15' } });
}, 240_000);

it('keeps Mum’s Monday, Wednesday, and Thursday interruptions distinct in each new campaign', () => {
  for (const version of [newGame(17).version, NEXT_VERSION, PLAYTEST_OUTCOMES_EDITION]) {
    const state = newGame(17, version);
    const descriptions = [8, 10, 11].map((day) => {
      const m = momentsOf(day, version).find((m) => m.id === `mum-attention-${day}`);
      if (!m) throw Error(`Missing call scene ${day} in ${version}`);
      const context = { ...ctxOf(state), day, weekday: day - 7, week: 2 };
      expect(words(m.scene, context)).toMatch(/twenty minutes/);
      expect(option(state, m.id, 'listen', context).phrase?.text).not.toMatch(/ten minutes/);
      expect(option(state, `bus-${day}`, 'call', context).phrase).toBeUndefined();
      return words(m.scene, context);
    });
    expect(new Set(descriptions).size).toBe(3);
  }
});

it('resolves the missed Friday deadline and the cancelled tea on Saturday', () => {
  const state = newGame(17);
  state.day = 13;
  state.minute = dayStart(13) + 600;
  state.flags.w2 = { letter: 'bowl', letterRead: true, aylin: 'yes', close: 'stay' };
  const lines = weekTwoThreads(state).join(' ');
  expect(lines).toMatch(/Friday’s deadline had passed without her signed copy/);
  expect(lines).toMatch(/Aylin replied to the apology Dilan sent after staying at the depot/);
  expect(lines).not.toMatch(/Aylin rang|angry|waited by the phone/);
  state.version = CORRECTED_EDITION;
  expect(weekTwoThreads(state)).toContain('A corner of the letter sticks out under the fruit bowl.');
});

it('links the returned copy and the tea that happened to their completed choices', () => {
  const state = newGame(17);
  state.day = 13;
  state.flags.w2 = { letter: 'sign', aylin: 'yes', close: 'open', earlyBus: true };
  const c = ctxOf(state);
  const sign = option(state, 'letter-decision-8', 'sign', c);
  expect(words(sign.done, c)).toContain('office’s letter slot');
  expect(words(momentById('bed-12', state.version).scene, { ...c, day: 12, weekday: 5 })).toContain(
    'home after tea at Aylin’s',
  );
  const lines = weekTwoThreads(state).join(' ');
  expect(lines).toMatch(/office.*received her signed copy on time/);
  expect(lines).toMatch(/Aylin.*Friday’s tea/);
});

it('counts the two kept Mum calls from the second-week pages without assigning Mum a reaction', () => {
  const state = newGame(17, PLAYTEST_EDITION);
  state.day = 13;
  state.pages = [8, 9, 10, 11, 12].map((day) => ({
    day,
    kept: day === 8 || day === 11 ? [LABEL.mum] : [],
    missed: day === 8 || day === 11 ? [] : [LABEL.mum],
    style: 'accounting',
    resolves: [],
    aboutYou: '',
    herLine: '',
    phrases: [],
    turnedAlone: [],
    learned: [],
    hands: { you: 0.5, pull: 0.5 },
  }));
  const lines = weekTwoThreads(state).join(' ');
  expect(lines).toContain('Dilan kept two of her promised calls to Mum this week.');
  expect(lines).not.toMatch(/list|waited by the phone/);
});

it('describes trust moving even while Dilan still trusts the other voice more', () => {
  const edition = newGame(17).version;
  const start = { you: 0.5, pull: 0.75 };
  expect(trustChangeWords(edition, { start, end: { you: 0.62, pull: 0.74 } })).toContain('your advice more');
  expect(trustChangeWords(edition, { start, end: { you: 0.4, pull: 0.75 } })).toContain('your advice less');
  expect(trustChangeWords(edition, { start, end: { you: 0.49, pull: 0.74 } })).toContain(
    'stayed about the same',
  );
  expect(trustChangeWords(CORRECTED_EDITION, { start, end: { you: 0.4, pull: 0.75 } })).toBeUndefined();
});

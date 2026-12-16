/** Scope: physical guidance and actual food work through existing HF choices.
 * This adds no cognitive faculty, private competence read, synthetic skill witness
 * or felt/voice outcome. Compliance after ordinary insist is not voluntary assent.
 */
import { beforeAll, expect, it } from 'vitest';
import { replayExport } from '../src/sim/continuation.ts';
import { communityRun, interrupt, verifyCommunity } from '../src/sim/hf4-person.ts';
import {
  boardDefaults,
  copyKitchen,
  exportRun,
  fingerprint,
  forkState,
  inKitchen,
  newGame,
  openKitchen,
  personOf,
  queueInput,
  replay,
  stationOf,
  step,
} from '../src/sim/kitchen.ts';
import { attentionAvailable, grillLessonAvailable } from '../src/sim/kitchen-edition.ts';
import prefix from './fixtures/grill-lesson-prefix.json';

const raw = (s: ReturnType<typeof newGame>) => JSON.parse(fingerprint(s));
let checkpoint: ReturnType<typeof newGame>;
/** The kitchen as Resume opens it. Nothing is played again, so this costs no second run of the story. */
const reopened = (s: ReturnType<typeof newGame>) => openKitchen(structuredClone(copyKitchen(s)));
beforeAll(() => {
  // Original ordinary-input night-two prefix, followed by an actual private invite.
  // No Person, task demand, body, skill, clock, actor or horizon is edited.
  const s = replay(prefix.seed, prefix.inputs as Parameters<typeof replay>[1], prefix.minute, 'pass@21');
  queueInput(s, { kind: 'cast-talk', who: 'selim', choice: 'invite' });
  for (let i = 0; i < 5; i++) step(s);
  expect(s.privateAccounts?.selim).toBeDefined();
  // The first later minute in which a lesson is possible: an order waits for the grill, and both cooks are free.
  for (let i = 0; i < 200 && !grillLessonAvailable(s, 'rafi'); i++) step(s);
  checkpoint = s;
}, 300_000);

it('offers no lesson before actual disclosure or without a waiting grill order', () => {
  const s = newGame(42, 'pass@21');
  expect(grillLessonAvailable(s, 'dilek')).toBe(false);
  queueInput(s, { kind: 'cast-talk', who: 'selim', choice: 'listen' });
  queueInput(s, { kind: 'board', rows: boardDefaults(s) });
  queueInput(s, { kind: 'open' });
  expect(grillLessonAvailable(s, 'dilek')).toBe(false);
  expect(grillLessonAvailable(s, 'selim')).toBe(false);
});

it('records real guidance and later food work, preserving full replay and cold continuation', () => {
  const s = forkState(checkpoint);
  expect(grillLessonAvailable(s, 'rafi')).toBe(true);
  queueInput(s, { kind: 'grill-lesson', learner: 'rafi' });
  expect(s.grillLessons?.[0]?.teacherVerdict).toBe('assented');
  expect(stationOf(s, 'selim')).toBeNull();
  const teacherWork = personOf(s, 'selim').activity;
  expect(teacherWork?.affordanceId).toBe('conversation');
  expect((teacherWork?.endsAt ?? 0) - (teacherWork?.startedAt ?? 0)).toBe(3);
  expect(stationOf(s, 'rafi')).toBe('dish');
  queueInput(s, { kind: 'ask', cook: 'rafi', verb: 'grill', insist: true });
  for (let i = 0; i < 25 && s.grillLessons?.[0]?.state !== 'practised'; i++) step(s);
  const lesson = s.grillLessons?.[0];
  expect(lesson?.state).toBe('practised');
  expect(['assented', 'complied']).toContain(lesson?.learnerVerdict);
  expect(lesson?.learnerInsisted).toBe(true);
  expect(lesson?.guidedWork).toBeGreaterThan(0);
  expect(lesson?.learnerWork).toBeGreaterThan(0);
  expect(lesson?.food).toBeDefined();
  expect(lesson?.food?.at).toBeGreaterThan(lesson?.teacherCompleted ?? 0);
  const food = s.tickets.find((ticket) => ticket.id === lesson?.food?.ticket);
  expect(food).toBeDefined();
  expect(food?.doneGrill).toBeGreaterThan(0);
  expect(lesson?.teacherCompleted).toBeGreaterThan(lesson?.at ?? 0);
  expect(s.inputs[lesson?.id ?? -1]?.kind).toBe('grill-lesson');
  const file = exportRun(s, '4.12.0');
  const replayed = replayExport(file),
    cold = reopened(s);
  expect(raw(replayed)).toEqual(raw(s));
  expect(raw(cold)).toEqual(raw(s));
  for (let i = 0; i < 30; i++) {
    step(s);
    step(replayed);
    step(cold);
  }
  expect(raw(replayed)).toEqual(raw(s));
  expect(raw(cold)).toEqual(raw(s));
  expect(verifyCommunity(s.chef).verified).toBe(true);
}, 300_000);

it('does not credit food work to a learner who was never asked to the grill', () => {
  const s = forkState(checkpoint);
  queueInput(s, { kind: 'grill-lesson', learner: 'rafi' });
  expect(s.grillLessons?.[0]?.teacherVerdict).toBe('assented');
  for (let i = 0; i < 40; i++) step(s);
  const lesson = s.grillLessons?.[0];
  expect(lesson?.teacherCompleted).toBeGreaterThan(lesson?.at ?? 0);
  expect(lesson?.learnerVerdict).toBe('not-asked');
  expect(lesson?.learnerActivity).toBeUndefined();
  expect(lesson?.guidedWork).toBe(0);
  expect(lesson?.learnerWork).toBe(0);
  expect(lesson?.food).toBeUndefined();
  expect(lesson?.state).not.toBe('practised');
  // The test above replays the whole story. This one only goes on from a reopened save.
  const cold = reopened(s);
  expect(raw(cold)).toEqual(raw(s));
  for (const state of [s, cold]) queueInput(state, { kind: 'ask', cook: 'dilek', verb: 'cold' });
  for (let i = 0; i < 8; i++) {
    step(s);
    step(cold);
  }
  expect(raw(cold)).toEqual(raw(s));
}, 300_000);

it('does not offer a second lesson to a learner already working at the grill', () => {
  const s = forkState(checkpoint);
  queueInput(s, { kind: 'grill-lesson', learner: 'rafi' });
  queueInput(s, { kind: 'ask', cook: 'rafi', verb: 'grill', insist: true });
  for (let i = 0; i < 15 && stationOf(s, 'rafi') !== 'grill'; i++) step(s);
  expect(stationOf(s, 'rafi')).toBe('grill');
  for (let i = 0; i < 15 && ['waiting', 'watching'].includes(s.grillLessons?.[0]?.state ?? ''); i++) step(s);
  // Everything else a lesson needs is there, so only his place at the grill can stop a second one.
  const ticket = s.tickets.find((x) => x.status === 'open') ?? s.tickets[0];
  if (ticket) Object.assign(ticket, { status: 'open', grill: 2, doneGrill: 0 });
  for (const who of ['rafi', 'selim']) {
    expect(inKitchen(s, who)).toBe(true);
    expect(attentionAvailable(s, who)).toBe(true);
  }
  expect(grillLessonAvailable(s, 'rafi')).toBe(false);
  queueInput(s, { kind: 'grill-lesson', learner: 'rafi' });
  expect(s.grillLessons).toHaveLength(1);
}, 300_000);

it('never completes interrupted guidance from a later ordinary activity', () => {
  const s = forkState(checkpoint);
  queueInput(s, { kind: 'grill-lesson', learner: 'rafi' });
  const activity = s.grillLessons?.[0]?.teacherActivity;
  expect(activity).toBeDefined();
  interrupt(personOf(s, 'selim'), s.minute, 'control:guidance-interrupted');
  queueInput(s, { kind: 'ask', cook: 'rafi', verb: 'grill', insist: true });
  for (let i = 0; i < 10; i++) step(s);
  expect(s.grillLessons?.[0]?.state).toBe('interrupted');
  expect(s.grillLessons?.[0]?.food).toBeUndefined();
  expect(s.grillLessons?.[0]?.teacherCompleted).toBeUndefined();
  expect(verifyCommunity(s.chef).verified).toBe(true);
}, 300_000);

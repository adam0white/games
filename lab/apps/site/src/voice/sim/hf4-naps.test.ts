import { expect, test } from 'vitest';
import { MINUTES_PER_DAY } from './hf4-model.ts';
import { voiceNapAudit } from './hf4-naps.ts';
import { MINUTE_MS } from './hf4-run.ts';
import { TOWN_DEFAULTS } from './town.ts';

type Event = Parameters<typeof voiceNapAudit>[0][number];
type Decision = Extract<Event['data'], { kind: 'decision' }>['decision'];
type Choice = Decision['considered'][number];
const { ramadanFirstDay, ramadanDays, dayFrom, dayTo } = TOWN_DEFAULTS;
const at = (day: number, time: number) => ((day + ramadanFirstDay) * MINUTES_PER_DAY + time) * MINUTE_MS;
const choice = (id: string, utility: number, terms: Choice['terms'] = []): Choice => ({
  affordanceId: id,
  action: id,
  utility,
  terms,
});

function start(
  id: string,
  now: number,
  alternatives: Choice[] = [],
  person = 'halil',
  terms: Choice['terms'] = [{ source: 'need:sleep', value: 0.1 }],
): [Event, Event, Event] {
  const request = {
    kind: 'action',
    id,
    person,
    activityId: id,
    offerId: 'sleep',
    offerRevision: 1,
    issuedAt: now,
    boundaryAt: now,
    stage: 'start',
    worldRevision: 1,
    requestHash: 'fixture',
    participants: [],
  } as const;
  const decision = {
    id,
    at: now,
    chosenAction: 'sleep',
    chosenAffordanceId: 'sleep',
    intention: 'sleep',
    considered: [choice('sleep', 0.3, terms), ...alternatives],
  };
  return [
    { at: now, person, data: { kind: 'decision', decision } },
    { at: now, person, data: { kind: 'action-requested', request } },
    {
      at: now,
      person,
      data: {
        kind: 'action-settled',
        requestId: id,
        activityId: id,
        disposition: 'accepted',
        worldRevision: 2,
      },
    },
  ];
}

test('a nap is one accepted daytime start in Ramadan, including the opening minute and excluding the closing minute', () => {
  const first = start('dawn', at(0, dayFrom));
  const last = start('dusk', at(ramadanDays - 1, dayTo - 1));
  const events = [
    ...start('before', at(-1, dayFrom)),
    ...start('night', at(0, dayFrom - 1)),
    ...first,
    ...first,
    ...start('someone', at(0, dayFrom + 1), [], 'selin'),
    ...last,
    ...start('evening', at(ramadanDays - 1, dayTo)),
    ...start('eid', at(ramadanDays, dayFrom)),
  ];
  const prior = structuredClone(events);
  const report = voiceNapAudit(events);
  expect(events).toEqual(prior);
  expect(report).toMatchObject({ starts: 2, mean: 2 / ramadanDays, matched: 2, complete: true });
  expect(report.perDay[0]).toBe(1);
  expect(report.perDay.at(-1)).toBe(1);
  expect(voiceNapAudit(first).mean).toBeNull();
});

test('a review, rejection, unresolved request and finishing receipt cannot count as a new nap', () => {
  const [choice, request, settled] = start('new', at(0, dayFrom));
  if (
    choice.data.kind !== 'decision' ||
    request.data.kind !== 'action-requested' ||
    settled.data.kind !== 'action-settled'
  )
    throw new Error('broken fixture');
  const review = { ...choice, data: { ...choice.data, decision: { ...choice.data.decision, review: true } } };
  const refused = { ...settled, data: { ...settled.data, disposition: 'rejected' as const } };
  const finish = {
    ...request,
    data: { ...request.data, request: { ...request.data.request, stage: 'finish' as const } },
  };
  expect(voiceNapAudit([choice, review, request, refused])).toMatchObject({ starts: 0, rejected: 1 });
  expect(voiceNapAudit([choice, request])).toMatchObject({ starts: 0, pending: 1 });
  expect(voiceNapAudit([finish, settled])).toMatchObject({ starts: 0, pending: 0 });
  expect(voiceNapAudit([request, settled])).toMatchObject({
    starts: 1,
    matched: 0,
    fractionWithWorkOrDuty: null,
  });
  expect(
    voiceNapAudit([
      { ...choice, data: { ...choice.data, decision: { ...choice.data.decision, at: 0 } } },
      request,
      settled,
    ]),
  ).toMatchObject({ starts: 1, matched: 0 });
});

test('the same offer can meet work and duty but counts once. Vetoes and always-available prayer stay separate', () => {
  const commitment = [{ source: 'commitment:due', value: 0.1 }];
  const events = [
    ...start('shift', at(0, dayFrom), [choice('work-extra', 0.25, commitment), choice('wait', 0.125)]),
    ...start('due', at(1, dayFrom), [choice('pray-home', 0.2, commitment)]),
    ...start('menu', at(2, dayFrom), [choice('pray', 0.1)]),
    ...start('blocked', at(3, dayFrom), [
      { ...choice('work-repair', 0.5), vetoed: { kind: 'cannot', reason: 'unavailable' } },
    ]),
    ...start('rent', at(4, dayFrom), [choice('pay-rent', 0.05)]),
  ];
  const result = voiceNapAudit(events);
  expect(result).toMatchObject({
    starts: 5,
    decisionDays: 5,
    matched: 5,
    withWork: 1,
    withDuty: 3,
    withEither: 3,
    vetoOnly: 1,
    fractionWithWorkOrDuty: 0.6,
    prayer: 2,
    sleepNeed: 5,
    scores: { alternativesCount: 4, multipleAlternativesCount: 1, medianOtherRange: 0.125, medianSleep: 0.3 },
  });
  expect(result.scores.medianBestOther).toBeCloseTo(0.15);
  expect(result.scores.medianMargin).toBeCloseTo(0.15);
});

test('margins use the strongest eligible offer per nap. Missing sleep terms contribute zero.', () => {
  const report = voiceNapAudit([
    ...start(
      'morning',
      at(2, 9 * 60),
      [
        choice('work-repair', 0.5),
        choice('pray-qada', 0.7),
        choice('pay-rent', 0.4),
        { ...choice('pray', 0.85), vetoed: { kind: 'cannot', reason: 'unavailable' } },
      ],
      'halil',
      [
        { source: 'need:sleep', value: 0.15 },
        { source: 'need:rest', value: 0.08 },
        { source: 'habit', value: 0.14 },
        { source: 'expectation', value: -0.07 },
      ],
    ),
    ...start('later', at(3, 16 * 60), [choice('wait', 0.05)]),
  ]);
  expect(report).toMatchObject({
    starts: 2,
    withWork: 1,
    withDuty: 1,
    withEither: 1,
    scores: { otherHigher: 1, workHigher: 1, dutyHigher: 1 },
    medianSleepTerms: { sleep: 0.125, rest: 0.04, habit: 0.07, expectation: -0.035 },
  });
  expect(report.scores.medianWorkMargin).toBeCloseTo(-0.2);
  expect(report.scores.medianDutyMargin).toBeCloseTo(-0.4);
  expect(voiceNapAudit([]).scores.medianWorkMargin).toBeNull();
  expect(voiceNapAudit([]).medianSleepTerms.habit).toBeNull();
});

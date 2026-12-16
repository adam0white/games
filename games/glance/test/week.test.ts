import { beforeAll, describe, expect, it } from 'vitest';
import {
  clock,
  type GameState,
  INN_CALLS,
  type Job,
  keeperAsleep,
  keeperOf,
  newGame,
  queueInput,
  step,
  watchFrom,
  watchTo,
} from '../src/sim/dam.ts';
import { NAMES } from '../src/sim/keepers.ts';
import { dayGate, newWater } from '../src/sim/water.ts';
import { MORGAN_RINGS, WEEK } from '../src/sim/week.ts';

/** Every figure, word and order is in the order it reached the desk. */
const outOfOrder = (s: GameState) => s.said.filter((x, i) => i > 0 && x.at < (s.said[i - 1]?.at ?? 0));

it('is five nights long, and each night has its own forecast', () => {
  expect(WEEK.map((n) => n.title)).toEqual(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']);
  expect(WEEK.filter((n) => n.inn).map((n) => n.title)[0]).toBe('Tuesday');
});

it('lets out by day what comes in, and no more than three turns', () => {
  const w = newWater();
  for (const store of [0, 5, 1000]) {
    w.store = store;
    expect(dayGate(w)).toBeGreaterThanOrEqual(0);
    expect(dayGate(w)).toBeLessThanOrEqual(3);
  }
});

// One Monday in which the desk changes its mind all night.
describe('orders', () => {
  let s: GameState;
  const asked: { at: number; job: Job; target?: number }[] = [];
  beforeAll(() => {
    s = newGame(7);
    const jobs: { job: Job; target?: number }[] = [
      { job: 'level' },
      { job: 'gate', target: 3 },
      { job: 'nap' },
      { job: 'gate', target: 4 },
      { job: 'level' },
      { job: 'stove' },
      { job: 'gate', target: 2 },
    ];
    while (s.phase === 'watch') {
      const m = s.minute - watchFrom(1);
      // Every seven minutes: often before the last order is finished.
      if (m % 7 === 0 && m < 420) {
        const order = jobs[(m / 7) % jobs.length] as { job: Job; target?: number };
        asked.push({ at: s.minute, ...order });
        queueInput(s, { kind: 'ask', keeper: 'dai', insist: m % 3 === 0, ...order });
      }
      step(s);
    }
  });
  it('answers every order aloud before the next one', () => {
    const silent = asked.filter(
      (a) => !s.said.some((x) => x.who === 'dai' && x.kind === 'answer' && x.at >= a.at && x.at < a.at + 7),
    );
    expect(silent.map((a) => `${clock(a.at)} ${a.job}`)).toEqual([]);
  });
  it('never calls an order an option that is not available', () => {
    expect(s.said.filter((x) => /not available|option/i.test(x.text))).toEqual([]);
  });
  it('keeps the radio in order', () => {
    expect(outOfOrder(s)).toEqual([]);
  });
  it('goes on with the same job when he is asked for it twice', () => {
    const run = newGame(7);
    queueInput(run, { kind: 'ask', keeper: 'dai', job: 'level' });
    for (let i = 0; i < 4; i++) step(run);
    const started = keeperOf(run, 'dai').job?.startedAt;
    expect(started).toBeDefined();
    queueInput(run, { kind: 'ask', keeper: 'dai', job: 'level' });
    step(run);
    expect(keeperOf(run, 'dai').job?.startedAt).toBe(started);
    expect(run.said.at(-1)?.text).toContain('doing it now');
  });
});

it('repeats a standing order back, and it can only open the gate', () => {
  const s = newGame(7);
  queueInput(s, { kind: 'standing', keeper: 'dai', threshold: 4.5, target: 3 });
  step(s);
  expect(s.said.at(-1)?.text).toContain('four point five');
  expect(s.said.at(-1)?.text).toContain('three turns');
  queueInput(s, { kind: 'standing', keeper: 'dai', threshold: 4.5, target: 0 });
  step(s);
  expect(s.standing.dai).toMatchObject({ threshold: 4.5, target: 3 });
  queueInput(s, { kind: 'cancel-standing', keeper: 'dai' });
  step(s);
  expect(s.standing.dai).toBeUndefined();
});

// Monday with the gate open, then Tuesday with a warning at ten o'clock for a river that stays low.
describe('a false alarm on Tuesday', () => {
  let s: GameState;
  let mondayLevel = 0;
  beforeAll(() => {
    s = newGame(7);
    const night = (open: number[]) => {
      const from = watchFrom(s.night);
      while (s.phase === 'watch') {
        const at = s.minute - from;
        if (open.includes(at))
          queueInput(s, { kind: 'ask', keeper: 'dai', job: 'gate', target: 4, insist: true });
        if (s.night === 2 && at === 2) queueInput(s, { kind: 'warn' });
        step(s);
      }
    };
    night([1, 60, 120]);
    mondayLevel = s.series.at(-1)?.level ?? 0;
    queueInput(s, { kind: 'next' });
  });
  it('starts the night from the water that was left in the morning', () => {
    expect(s.night).toBe(2);
    step(s);
    expect(Math.abs((s.series[0]?.level ?? 0) - mondayLevel)).toBeLessThan(0.4);
  });
  it('is answered the next night: no eyes on the river, and a slower lane', () => {
    while (s.phase === 'watch') {
      const at = s.minute - watchFrom(2);
      if (at === 2) queueInput(s, { kind: 'warn' });
      // The morning comes while she is on her way to the steps.
      if (at === 477) queueInput(s, { kind: 'ring' });
      if (at === 1 || at === 60)
        queueInput(s, { kind: 'ask', keeper: 'dai', job: 'gate', target: 2, insist: true });
      step(s);
    }
    const tuesday = s.dawns.at(-1);
    expect(tuesday).toMatchObject({ mill: 'dry', falseAlarm: true, phoneOff: false });
    expect(s.distrust).toBe(1);
    expect(s.people.filter((p) => p.activity && p.id === 'nerys')).toEqual([]);
    queueInput(s, { kind: 'next' });
    // She ate that day.
    expect(s.people.find((p) => p.id === 'nerys')?.body.hydration).toBeGreaterThan(0.8);
    expect(s.nerys.phoneOff).toBe(true);
    queueInput(s, { kind: 'ring' });
    queueInput(s, { kind: 'warn' });
    step(s);
    const heard = s.said.map((x) => x.text).join(' ');
    expect(heard).toContain('taken it off the hook');
    expect(heard).toContain('for nothing once already this week');
    expect(s.nerys.ringing).toBeNull();
  });
  it('counts sleep on the watch only between ten at night and six in the morning', () => {
    for (const d of s.dawns)
      for (const z of d.dozes) {
        expect(z.from).toBeGreaterThanOrEqual(watchFrom(d.night));
        expect(z.to).toBeLessThanOrEqual(watchTo(d.night));
      }
    expect(outOfOrder(s)).toEqual([]);
  });
});

it('answers Dai’s question: Morgan lives in the last house in Mill Lane, and rings on Friday', () => {
  const told = WEEK.flatMap((n) => n.beats.map((b) => b.text));
  expect(told.some((t) => typeof t === 'string' && t.includes('Where has Morgan gone'))).toBe(true);
  expect(told.some((t) => typeof t === 'string' && t.includes('last house in Mill Lane'))).toBe(true);
  expect(MORGAN_RINGS).toBe(180);
  expect(INN_CALLS).toBeGreaterThanOrEqual(5);
  expect(NAMES.callum).toBe('Callum');
});

it('calls a keeper who fell asleep before he could answer, and says so', () => {
  const s = newGame(7);
  while (s.phase === 'watch' && !keeperAsleep(s, 'dai')) step(s);
  expect(s.phase).toBe('watch');
  // He had agreed to nothing yet when he fell asleep.
  const from = s.minute;
  keeperOf(s, 'dai').pending = {
    s: { voiceId: 'engineer', affordanceId: 'level', strength: 0.6, insist: false },
    job: 'level',
  } as NonNullable<ReturnType<typeof keeperOf>['pending']>;
  for (let i = 0; i < 25 && s.phase === 'watch'; i++) step(s);
  const heard = s.said.filter((x) => x.at >= from).map((x) => x.text);
  expect(heard.filter((x) => x === 'Dai does not answer. I keep calling him.')).toHaveLength(1);
  expect(heard).toContain('Yes. Yes, I’m here.');
});

import { expect, it } from 'vitest';
import { DAY, NIGHT_LENGTH, ROPE_DAWN_MEND } from './config.ts';
import { FIRST_DAY } from './life.ts';
import { answerMoment, ask, readWords } from './moments.ts';
import { applyInput, ringBell, stepMinute, stepPeople } from './night.ts';
import { nightActs } from './night-actions.ts';
import { followNightRecords, wakeQuestion } from './night-records.ts';
import { Pacer } from './pace.ts';
import { WatchWorld } from './people.ts';
import { publicFixture, requirePerson } from './public-fixture.ts';
import { markLegacyWatchRules, markWatchScenario } from './rules.ts';
import { WatchRun } from './run.ts';
import { SPRING_DAY } from './season.ts';
import { buildFrame } from './view.ts';

function atNight(author?: Parameters<typeof publicFixture>[1]) {
  const s = publicFixture(1280, author);
  s.phase = 'night';
  s.nightStart = 1080;
  s.lantern = { x: 1, target: 1 };
  s.place.tamar = 'gate-1';
  s.posts.tamar = 'gate-1';
  s.place.kian = 'gate-2';
  s.posts.kian = 'gate-2';
  return s;
}

it('offers Help for a frozen watcher with a thief at their wall', () => {
  const s = atNight();
  const world = new WatchWorld(s);
  const offers = world.affordancesFor.bind(world);
  s.tokens = [
    { id: 1, kind: 'thief', section: 'gate', state: 'foot', pos: 1, hp: 2, climb: 0, since: s.minute },
  ];
  // Author an actual freeze start without relying on a particular fear roll.
  world.affordancesFor = (p) =>
    p.id === 'tamar'
      ? [
          {
            id: 'freeze:gate-1',
            label: 'freeze on the wall',
            action: 'freeze',
            duration: 8,
            effort: 0,
            advertises: {},
          },
        ]
      : offers(p);
  stepPeople(s, 1281, world);
  expect(requirePerson(s, 'tamar').activity?.action).toBe('freeze');
  expect(
    nightActs(s, 'tamar').some((a) => a.input.k === 'help' && a.input.by === 'kian' && a.available),
  ).toBe(true);
});

it('shows what the spoken caution did in player language', () => {
  const s = atNight();
  expect(applyInput(s, { k: 'local-warning', who: 'tamar' })).toBe(true);
  const pending = buildFrame(s, 0, false).watchers.find((w) => w.id === 'tamar')?.localWarning?.account;
  expect(pending).toContain('Waiting to see whether Tamar of the Wall heard');
  expect(pending).not.toContain('actor minute');
  for (let i = 0; i < 5; i++) stepMinute(s);
  const after = buildFrame(s, 0, false).watchers.find((w) => w.id === 'tamar')?.localWarning?.account;
  expect(after).toMatch(/Heard:|Expired:/);
});

it('acknowledges a callback before a real decision without speaking for a sleeper', () => {
  const s = atNight((people) => {
    const kian = people.find((p) => p.id === 'kian');
    if (!kian) throw new Error('Missing Kian');
    kian.state.body.asleep = true;
  });
  s.place.kian = 'home';
  expect(requirePerson(s, 'kian').body.asleep).toBe(true);
  s.moment = {
    id: 1,
    kind: 'waver',
    who: 'kian',
    post: 'gate-2',
    section: 'gate',
    text: '',
    opened: 1281,
    until: 1284,
    options: [{ id: 'urge', label: 'Call him back' }],
  };
  expect(answerMoment(s, 1, 'urge')).toBe(true);
  expect(s.alerts.at(-1)?.text).toMatch(/You call Kian back.*Waiting for Kian to answer/);
  expect(s.alerts.at(-1)?.text).not.toMatch(/answers|I’ll go|I’ll see/);
});

it('rings the bell without forecasting quoted assent', () => {
  const s = atNight();
  expect(ringBell(s, undefined)).toBe(true);
  expect(s.alerts.at(-1)?.text).not.toMatch(/[“”]|answers/);
});

it.each([false, true])('capitalizes Kian after a named call, legacy=%s', (legacy) => {
  const s = atNight();
  if (legacy) markLegacyWatchRules(s);
  const world = new WatchWorld(s);
  const offers = world.affordancesFor.bind(world);
  world.affordancesFor = (p) =>
    p.id === 'kian'
      ? [{ id: 'flee', action: 'flee', label: 'leave the wall', duration: 20, effort: 0, advertises: {} }]
      : offers(p);
  expect(ringBell(s, 'kian')).toBe(true);
  const events = stepPeople(s, 1281, world);
  expect(events.some((e) => e.personId === 'kian' && e.kind === 'begin' && e.action === 'flee')).toBe(true);
  const prefix = 'You called out by name, but ';
  expect(s.alerts.find((a) => a.text.startsWith(prefix))?.text).toContain(
    `${prefix}${legacy ? 'kian' : 'Kian'} leaves`,
  );
  const visible = buildFrame(s, 0, false).alerts.find((a) => a.text.startsWith(prefix));
  expect(visible?.text).toContain(`${prefix}Kian leaves`);
});

it('uses player language for the reason in request previews', () => {
  expect(readWords({ word: "won't", confidence: 0.9, why: 'not-sleepy' })).toContain('not sleepy enough');
  expect(readWords({ word: "won't", confidence: 0.9, why: 'not-sleepy' })).not.toContain('not-sleepy');
});

it('shows an observable development in the first twenty Steady seconds of night one', () => {
  const run = new WatchRun(7);
  expect(run.input({ k: 'start' })).toBe(true);
  expect(run.input({ k: 'begin' })).toBe(true);
  const pacer = new Pacer();
  for (let i = 0; i < 80; i++) pacer.tick(run, 250);
  const frame = buildFrame(run.state, 0, false);
  expect(frame.alerts.some((a) => a.kind === 'motion' || a.kind === 'sighted')).toBe(true);
});

it('keeps a planned post occupied until its watcher explicitly leaves it', () => {
  const run = new WatchRun(7);
  expect(run.input({ k: 'start' })).toBe(true);
  expect(run.input({ k: 'post', watcher: 'tamar', post: 'gate-1', press: 'ask' })).toBe(true);
  expect(run.input({ k: 'post', watcher: 'kian', post: 'gate-1', press: 'insist' })).toBe(false);
  expect(run.state.posts.tamar).toBe('gate-1');
  expect(run.input({ k: 'post', watcher: 'tamar', post: null })).toBe(true);
  expect(run.input({ k: 'post', watcher: 'kian', post: 'gate-1', press: 'urge' })).toBe(true);
  const watcher = buildFrame(run.state, 0, false).watchers.find((w) => w.id === 'kian');
  expect(watcher).toHaveProperty('postingStatus', expect.stringMatching(/Urge.*Waiting/));
});

it('credits a scout when both waves came by the second route they named', () => {
  const s = atNight();
  s.minute = s.nightStart + NIGHT_LENGTH - 1;
  s.spawns = [];
  s.warned = 'west';
  s.warnedAlso = 'east';
  s.leadCame = ['east'];
  stepMinute(s);
  expect(s.phase).toBe('dawn');
  expect(s.dawn?.scout).toBeNull();
});

it('does not mistake an old recorded crossing for a threat visible when a watcher wakes', () => {
  const s = atNight();
  s.tokens = [
    { id: 1, kind: 'thief', section: 'gate', state: 'in', pos: 1, hp: 2, climb: 0, since: s.minute - 30 },
  ];
  followNightRecords(s, [{ kind: 'wake', personId: 'tamar', at: s.minute }], s.place, s.minute);
  expect(s.observedWakes).toHaveLength(1);
  expect(wakeQuestion(s, 'tamar')).toBeNull();
});

it('clears last night’s warning flags and knots the snapped rope after the final dawn', () => {
  const s = publicFixture((SPRING_DAY - FIRST_DAY - 1) * DAY + 360);
  s.winterNight = s.winter.nights;
  s.called.gate = true;
  s.rope = { snapped: true, wear: 1 };
  expect(applyInput(s, { k: 'toDusk' })).toBe(true);
  expect(s.called.gate).toBe(false);
  expect(s.rope).toEqual({ snapped: false, wear: 1 - ROPE_DAWN_MEND });
});

it('leaves a casualty in place when a carry is interrupted before completion', () => {
  const s = atNight((people) => {
    const tamar = people.find((p) => p.id === 'tamar');
    if (!tamar) throw new Error('Missing Tamar');
    tamar.state.body.downed = { since: 1280 * 60_000, reason: 'injury' };
  });
  const world = new WatchWorld(s);
  const offers = world.affordancesFor.bind(world);
  let offerCarry = true;
  world.affordancesFor = (p) =>
    p.id === 'kian' && offerCarry
      ? offers(p).filter((a) => a.id === 'carry:tamar')
      : offers(p).filter((a) => a.id !== 'carry:tamar');
  ask(s, 'kian', 'carry:tamar', { kind: 'carry', who: 'tamar', section: 'gate' });
  const start = stepPeople(s, 1281, world);
  expect(start.some((e) => e.kind === 'begin' && e.affordanceId === 'carry:tamar')).toBe(true);
  expect(s.place.tamar).toBe('gate-1');
  s.minute = 1281;
  offerCarry = false;
  ask(s, 'kian', 'post:gate-2');
  const events = stepPeople(s, 1282, world);
  expect(
    events.some((e) => e.kind === 'finish' && e.affordanceId === 'carry:tamar' && e.status === 'interrupted'),
  ).toBe(true);
  expect(s.place.tamar).toBe('gate-1');
  expect(s.carried.tamar).toBeUndefined();
});

it.each(
  [26, 27, 28].flatMap((version) =>
    (['fallen', 'fallen asleep', 'not fallen', 'already carried', 'already home'] as const).map(
      (condition) => [version, condition] as const,
    ),
  ),
)('scenario %i survives a carry order for a watcher who is %s', (version, condition) => {
  const s = atNight((people) => {
    const tamar = people.find((p) => p.id === 'tamar');
    if (!tamar) throw new Error('Missing Tamar');
    if (condition !== 'not fallen') tamar.state.body.downed = { since: 1280 * 60_000, reason: 'injury' };
    if (condition === 'fallen asleep') tamar.state.body.sleepPressure = 1;
  });
  markWatchScenario(s, version);
  if (condition === 'already carried') {
    s.carried.tamar = true;
    s.place.tamar = 'hall';
  }
  if (condition === 'already home') s.place.tamar = 'home';
  const before = s.place.tamar;
  for (let minute = 0; minute < 25; minute++) {
    if (minute % 5 === 0) ask(s, 'kian', 'carry:tamar', { kind: 'carry', who: 'tamar', section: 'gate' });
    stepMinute(s);
  }
  expect(s.minute).toBe(1305);
  if (condition === 'not fallen') expect(s.carried.tamar).toBeUndefined();
  if (condition === 'already carried' || condition === 'already home') expect(s.place.tamar).toBe(before);
});

it('lets a frightened watcher defend the wall instead of offering to freeze or doze', () => {
  const raid = (version: number) => {
    const s = atNight();
    markWatchScenario(s, version);
    s.tokens = [
      { id: 1, kind: 'wolf', section: 'gate', state: 'foot', pos: 1, hp: 1, climb: 0, since: s.minute },
    ];
    return new WatchWorld(s).affordancesFor(requirePerson(s, 'tamar')).map((a) => a.action);
  };
  expect(raid(27)).toContain('hold-post');
  for (const action of ['freeze', 'run-off', 'doze']) expect(raid(27)).not.toContain(action);
  expect(raid(28)).toEqual(raid(27));
  // Older chronicles replay the offers they were played with.
  expect(raid(26)).toEqual(expect.arrayContaining(['freeze', 'run-off', 'doze']));
});

it('drives raiders off a lit and manned wall on the first night', () => {
  const run = new WatchRun(2);
  const s = run.state;
  run.input({ k: 'start' });
  const posts = s.openPosts.filter((p) => p.startsWith(s.warned));
  for (const id of ['tamar', 'kian', 'samira']) run.input({ k: 'post', watcher: id, post: null });
  run.input({ k: 'post', watcher: 'tamar', post: posts[0] ?? null, press: 'ask' });
  run.input({ k: 'post', watcher: 'kian', post: posts[1] ?? null, press: 'ask' });
  run.input({ k: 'lantern', section: s.warned });
  run.input({ k: 'begin' });
  let thrown = 0;
  while (s.phase === 'night') {
    run.step();
    thrown += s.throws.length;
  }
  expect(thrown).toBeGreaterThan(10);
  expect(Object.values(s.tally.driven[s.warned]).reduce((a, b) => a + b, 0)).toBeGreaterThan(2);
}, 120_000);

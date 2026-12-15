import { expect, test } from 'vitest';
import { ECE, RADIO_LINE, SIT_LINES, THIRD_STEP } from '../src/sim/building-copy.ts';
import {
  actBuilding,
  advanceBuildingMinute,
  buildingTravelMinutes,
  openBuilding,
} from '../src/sim/hf-game.ts';
import { canStartWork } from '../src/sim/hf-view.ts';
import { GAME_VERSION, MONTH_VERSION } from '../src/sim/hf-world.ts';

test.each([GAME_VERSION, MONTH_VERSION] as const)(
  'ordinary work starts at the current location in %s',
  (edition) => {
    const world = openBuilding(740488, edition);
    const task = world.tasks.find(
      (entry) =>
        entry.kind === 'job' &&
        entry.work &&
        !entry.pickup &&
        entry.from > world.minute + buildingTravelMinutes(world, world.k.at, entry.place) + 15,
    );
    if (!task?.work) throw Error('Missing early arrival job');
    actBuilding(world, { kind: 'go', to: task.place });
    while (world.k.walk) advanceBuildingMinute(world);
    while (world.minute < task.from) advanceBuildingMinute(world);
    expect(canStartWork(world, task)).toBe(true);
    actBuilding(world, { kind: 'start-work', task: task.id });
    expect(world.k.busyTask).toBe(task.id);
    expect(world.k.busyUntil).toBe(world.minute + task.work);
    const recipient = world.residents.find((person) => person.id === task.for)!;
    recipient.where = 'work'; // Synthetic absence; the work itself runs through HF.
    for (let i = 0; i < task.work; i++) advanceBuildingMinute(world);
    expect(task.done).toBeDefined();
    expect(world.pendingWork.some((entry) => entry.task === task.id)).toBe(true);
  },
  120000,
);

test('same-place parcel delivery does not claim nothing happened', () => {
  const world = openBuilding(740488);
  const task = world.tasks.find((entry) => entry.kind === 'parcel');
  if (!task) throw Error('Missing parcel');
  world.k.at = task.place;
  task.carried = true;
  const resident = world.residents.find((entry) => entry.id === task.for);
  if (!resident) throw Error('Missing recipient');
  resident.where = 'home';
  actBuilding(world, { kind: 'go', to: task.place });
  expect(world.tasks.find((entry) => entry.id === task.id)?.done).toBeDefined();
  expect(world.said.at(-1)?.text).not.toContain('nothing to pick up or deliver');
});

test('a resident acknowledges completed work at the next face-to-face encounter', async () => {
  const { completeBuildingTask } = await import('../src/sim/hf-game.ts');
  const world = openBuilding(740488);
  const task = world.tasks.find((entry) => entry.kind === 'job' && entry.for === 'hacer');
  if (!task) throw Error('Missing Hacer job');
  const hacer = world.residents.find((entry) => entry.id === 'hacer')!;
  world.k.at = task.place;
  hacer.where = 'work';
  completeBuildingTask(world, task, false);
  expect(world.said.some((line) => line.who === 'hacer' && line.text.startsWith('I noticed'))).toBe(false);
  hacer.where = 'home';
  actBuilding(world, { kind: 'news', who: 'hacer' });
  expect(world.said.some((line) => line.who === 'hacer' && line.text.startsWith('I noticed'))).toBe(true);
});

test('a personal reply takes time and lets the resident choose whether to continue', async () => {
  const { buildingEngine } = await import('../src/sim/hf-game.ts');
  const world = openBuilding(7);
  world.k.at = 'door:hacer';
  actBuilding(world, { kind: 'sit', who: 'hacer' });
  for (let i = 0; i < 10; i++) advanceBuildingMinute(world);
  const before = world.minute;
  actBuilding(world, { kind: 'reply', who: 'hacer', reply: 'thank' } as never);
  expect(world.said.some((line) => line.who === 'kapici' && line.text === 'Thank you for telling me.')).toBe(
    true,
  );
  expect(world.k.walk?.at1).toBe(before + 2);
  expect(
    buildingEngine(world).active.some(
      (activity) => activity.person === 'kapici' && activity.offer.durationMs === 120000,
    ),
  ).toBe(true);
  for (let i = 0; i < 2; i++) advanceBuildingMinute(world);
  expect(
    world.said.some(
      (line) =>
        line.who === 'hacer' &&
        (line.text === 'I am glad you listened.' || line.text === 'I would rather leave it there.'),
    ),
  ).toBe(true);
});

test('waiting with a parcel for an absent recipient uses the chosen clock speed', async () => {
  const { playback } = await import('../src/ui/playback.ts');
  const world = openBuilding(740488);
  const parcel = world.tasks.find((task) => task.kind === 'parcel')!;
  parcel.carried = true;
  parcel.from = world.minute;
  world.k.at = parcel.place;
  world.residents.find((person) => person.id === parcel.for)!.where = 'work';
  expect(playback(world, false, false, 3)).toEqual({
    rate: 3,
    reason: 'You are waiting with a parcel. Time follows your chosen speed.',
  });
});

test('a quiet break is an ordinary timed activity without repeating a resident story', async () => {
  const { buildingEngine } = await import('../src/sim/hf-game.ts');
  const world = openBuilding(7);
  const voiceCount = world.said.filter((line) => line.kind === 'voice').length;
  actBuilding(world, { kind: 'rest' } as never);
  expect(world.k.walk?.at1).toBe(world.minute + 10);
  expect(
    buildingEngine(world).active.some(
      (activity) => activity.person === 'kapici' && activity.offer.actionId === 'rest',
    ),
  ).toBe(true);
  expect(world.said.filter((line) => line.kind === 'voice')).toHaveLength(voiceCount);
});

test('exhausted sitting stories do not cycle back to the first line', () => {
  const world = openBuilding(7);
  world.k.at = 'door:hacer';
  world.residents.find((person) => person.id === 'hacer')!.sits = 3;
  actBuilding(world, { kind: 'sit', who: 'hacer' });
  expect(world.said.some((line) => line.text.includes('I used to work behind a shop counter'))).toBe(false);
});

test('a reply interrupted before completion produces no resident answer', async () => {
  const { interruptBuildingPerson } = await import('../src/sim/hf-game.ts');
  const world = openBuilding(7);
  world.k.at = 'door:hacer';
  actBuilding(world, { kind: 'sit', who: 'hacer' });
  for (let i = 0; i < 10; i++) advanceBuildingMinute(world);
  actBuilding(world, { kind: 'reply', who: 'hacer', reply: 'thank' });
  interruptBuildingPerson(world, 'hacer', 'The resident leaves the conversation.');
  for (let i = 0; i < 3; i++) advanceBuildingMinute(world);
  expect(
    world.said.some(
      (line) => line.text === 'I am glad you listened.' || line.text === 'I would rather leave it there.',
    ),
  ).toBe(false);
});

test('an exhausted sitting can still reveal a confidence after trust rises', async () => {
  const { applyBuildingEvents, buildingTransaction } = await import('../src/sim/hf-game.ts');
  const { trustedStoryListenerBuilding } = await import('../src/sim/hf-stories.ts');
  const { PRIVATE_FACTS } = await import('../src/sim/stories.ts');
  const world = openBuilding(7);
  world.k.at = 'door:hacer';
  world.residents.find((person) => person.id === 'hacer')!.sits = 3;
  for (let i = 0; i < 30 && !trustedStoryListenerBuilding(world, 'hacer'); i++) {
    buildingTransaction(world, (candidate) =>
      applyBuildingEvents(candidate, [
        {
          kind: 'social.received',
          payload: {
            person: 'hacer',
            other: 'kapici',
            evidenceId: `trust-test:${i}`,
            event: { kind: 'gift', byMe: false, magnitude: 1 },
          },
        },
      ]),
    );
  }
  expect(trustedStoryListenerBuilding(world, 'hacer')).toBe(true);
  expect(world.secrets[PRIVATE_FACTS.hacer]).toBeUndefined();
  actBuilding(world, { kind: 'sit', who: 'hacer' });
  expect(world.k.walk?.at1).toBe(world.minute + 10);
  expect(world.secrets[PRIVATE_FACTS.hacer]).toBeDefined();
});

test('Derya always answers the question about her work, and it leaves the sitting for the same day', async () => {
  const { NOT_YET } = await import('../src/sim/hf-player-actions.ts');
  const world = openBuilding(7);
  const derya = () => world.residents.find((person) => person.id === 'derya')!;
  world.k.at = 'door:derya';
  derya().where = 'home';
  const ask = () => {
    const from = world.lineNo;
    actBuilding(world, { kind: 'sit', who: 'derya', topic: 'boundaries' });
    world.k.walk = null;
    derya().where = 'home';
    return world.said
      .filter((line) => (line.n ?? 0) >= from && line.who === 'derya')
      .map((line) => line.text);
  };
  expect(ask()).toEqual([NOT_YET]);
  // Asking again gets an answer too, not silence.
  expect(ask()).toEqual([NOT_YET]);
  expect(derya()).toMatchObject({ sits: 0 });
  expect(derya().sitDay).not.toBe(1);
  expect(derya().memories?.some((memory) => memory.kind === 'sat') ?? false).toBe(false);
  actBuilding(world, { kind: 'sit', who: 'derya' });
  expect(derya()).toMatchObject({ sits: 1, sitDay: 1 });
});

test('once Derya trusts the caretaker, the question brings the whole answer', async () => {
  const { applyBuildingEvents, buildingTransaction } = await import('../src/sim/hf-game.ts');
  const { PRIVATE_FACTS, PRIVATE_LINES } = await import('../src/sim/stories.ts');
  const world = openBuilding(7);
  const derya = world.residents.find((person) => person.id === 'derya')!;
  world.k.at = 'door:derya';
  derya.where = 'home';
  derya.sits = 3;
  for (let i = 0; i < 12; i++)
    buildingTransaction(world, (candidate) =>
      applyBuildingEvents(candidate, [
        {
          kind: 'social.received',
          payload: {
            person: 'derya',
            other: 'kapici',
            evidenceId: `trust-test:${i}`,
            event: { kind: 'gift', byMe: false, magnitude: 1 },
          },
        },
      ]),
    );
  actBuilding(world, { kind: 'sit', who: 'derya', topic: 'boundaries' });
  expect(world.secrets[PRIVATE_FACTS.derya]).toBe(1);
  expect(world.said.some((line) => line.text === PRIVATE_LINES.derya)).toBe(true);
});

test('a refused sitting does not offer a personal reply', async () => {
  const { canReplyBuilding } = await import('../src/sim/hf-player-actions.ts');
  const world = openBuilding(7);
  world.k.at = 'door:hacer';
  world.residents.find((person) => person.id === 'hacer')!.sitDay = 1;
  actBuilding(world, { kind: 'sit', who: 'hacer' });
  expect(canReplyBuilding(world, 'hacer')).toBe(false);
});

test.each([1, 20])('a reply replaces the old resident boundary of %s minutes', (oldRemaining) => {
  const world = openBuilding(7);
  world.k.at = 'door:hacer';
  actBuilding(world, { kind: 'sit', who: 'hacer' });
  for (let i = 0; i < 10; i++) advanceBuildingMinute(world);
  const resident = world.residents.find((person) => person.id === 'hacer');
  if (!resident) throw Error('Missing resident');
  resident.until = world.minute + oldRemaining; // Controlled interrupted timetable.
  const expected = world.minute + 2;
  actBuilding(world, { kind: 'reply', who: 'hacer', reply: 'listen' });
  expect(() => advanceBuildingMinute(world)).not.toThrow();
  expect(resident.until).toBe(expected);
  expect(() => advanceBuildingMinute(world)).not.toThrow();
  expect(world.pendingReply).toBeNull();
  expect(
    world.said.some(
      (line) =>
        line.who === 'hacer' &&
        (line.text === 'I am glad you listened.' || line.text === 'I would rather leave it there.'),
    ),
  ).toBe(true);
});

test('a played reply keeps complete native/file replay and an identical continuation', async () => {
  const { buildingEngine } = await import('../src/sim/hf-game.ts');
  const { nativeNotebook, restoreNativeNotebook } = await import('../src/ui/native-notebook.ts');
  const { readNativeFileText } = await import('../src/ui/native-file.ts');
  const { replayBuilding } = await import('../src/sim/hf-replay.ts');
  const world = openBuilding(7);
  actBuilding(world, { kind: 'go', to: 'door:hacer' });
  while (world.k.walk) advanceBuildingMinute(world);
  actBuilding(world, { kind: 'sit', who: 'hacer' });
  while (world.k.walk) advanceBuildingMinute(world);
  actBuilding(world, { kind: 'reply', who: 'hacer', reply: 'listen' });
  expect(world.pendingReply).not.toBeNull();
  const notebook = nativeNotebook(world);
  const native = restoreNativeNotebook(JSON.parse(JSON.stringify(notebook))).world;
  const file = readNativeFileText(JSON.stringify(notebook)).world;
  for (let i = 0; i < 3; i++) {
    advanceBuildingMinute(world);
    advanceBuildingMinute(native);
    advanceBuildingMinute(file);
  }
  const expected = buildingEngine(world).checkpoint();
  expect(buildingEngine(native).checkpoint()).toEqual(expected);
  expect(buildingEngine(file).checkpoint()).toEqual(expected);
  expect(buildingEngine(replayBuilding(expected)).checkpoint()).toEqual(expected);
});

test('the shared lines are said once, and Ece comes with the parcel on Tuesday', () => {
  const world = openBuilding(7);
  const bread = world.tasks.find((task) => task.kind === 'bread' && task.for === 'hacer')!;
  actBuilding(world, { kind: 'go', to: 'bakery' });
  while (world.k.walk) advanceBuildingMinute(world);
  actBuilding(world, { kind: 'go', to: 'door:hacer' });
  while (world.k.walk) advanceBuildingMinute(world);
  expect(bread.done).toBeDefined();
  const said = (words: string) => world.said.filter((line) => line.text.includes(words)).length;
  expect(said(THIRD_STEP)).toBe(1);
  // In the evening her radio comes first, and it does not use up one of her own lines.
  while (world.minute < 17 * 60) advanceBuildingMinute(world);
  const hacer = () => world.residents.find((person) => person.id === 'hacer')!;
  const sit = () => {
    world.k.at = 'door:hacer';
    hacer().where = 'home';
    actBuilding(world, { kind: 'sit', who: 'hacer' });
    world.k.walk = null;
    hacer().sitDay = 0;
  };
  sit();
  expect(world.said.findLast((line) => line.who === 'hacer')?.text).toBe(RADIO_LINE);
  sit();
  expect(world.said.findLast((line) => line.who === 'hacer')?.text).toBe(SIT_LINES.hacer[0]);
});

test('Ece leaves her parcel and rests on the step before noon on Tuesday', () => {
  const world = openBuilding(7);
  while (world.minute < ECE.from)
    if (world.phase === 'day') advanceBuildingMinute(world);
    else actBuilding(world, { kind: 'next' });
  expect(world.said.filter((line) => line.at === ECE.from).map((line) => line.text)).toEqual(
    expect.arrayContaining([ECE.arrives, ECE.sits]),
  );
  expect(
    world.tasks.some((task) => task.kind === 'parcel' && task.for === 'burak' && task.from === ECE.from),
  ).toBe(true);
  advanceBuildingMinute(world);
  expect(world.said.filter((line) => line.text === ECE.sits)).toHaveLength(1);
});

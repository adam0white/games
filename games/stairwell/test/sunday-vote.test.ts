import { expect, test } from 'vitest';
import { RIDS, type Rid } from '../src/sim/building-cast.ts';
import { VOTE_NOTE } from '../src/sim/building-copy.ts';
import { decodeBuildingWorld } from '../src/sim/building-decode.ts';
import { MEMORY_KINDS, type Memory } from '../src/sim/building-types.ts';
import {
  actBuilding,
  advanceBuildingMinute,
  buildingEngine,
  buildingTransaction,
  openBuilding,
} from '../src/sim/hf-game.ts';
import { replayBuilding } from '../src/sim/hf-replay.ts';
import { activeContestedSituation, canResolveContestedSituation } from '../src/sim/hf-situations.ts';
import { nameOf, openTasks, rOf } from '../src/sim/hf-view.ts';
import {
  askForVote,
  castVotes,
  ENOUGH,
  isWavering,
  meetingOptions,
  openVote,
  remember,
  speakAtMeeting,
  weigh,
} from '../src/sim/hf-vote.ts';
import type { BuildingWorld } from '../src/sim/hf-world.ts';
import { memoryWords, standWords } from '../src/sim/vote-words.ts';

const bread = (world: BuildingWorld, who: Rid) => {
  const task = world.tasks.find((t) => t.for === who && t.kind === 'bread');
  if (!task) throw Error('Every flat has bread on Monday.');
  return task.id;
};
/** A Monday world in which these things are on record. Rules only: the clock does not move. */
function recorded(weeks: Partial<Record<Rid, Memory['kind'][]>>): BuildingWorld {
  const world = openBuilding(7);
  world.situations = [
    { kind: 'favour', people: ['hacer', 'sevim'], opensAt: 2040, variant: 0, result: 0 },
    { kind: 'loan', people: ['tarik', 'burak'], opensAt: 2340, variant: 0, result: 'expired' },
  ];
  for (const who of RIDS)
    rOf(world, who).memories = (weeks[who] ?? []).map((kind) => memory(world, who, kind));
  return world;
}
function memory(world: BuildingWorld, who: Rid, kind: Memory['kind']): Memory {
  const request = world.situations?.find((s) => s.people.includes(who))?.opensAt;
  return {
    at: world.minute,
    kind,
    ...(['helped', 'let-down', 'crossed', 'unsettled'].includes(kind) ? { of: request } : {}),
    ...(['on-time', 'late', 'missed', 'wrong-door'].includes(kind) ? { of: bread(world, who) } : {}),
    ...(['compared', 'false-story', 'comment'].includes(kind)
      ? { from: who === 'hacer' ? 'sevim' : 'hacer' }
      : {}),
  };
}
const ask = (world: BuildingWorld, who: Rid) => buildingTransaction(world, (w) => askForVote(w, who));
const note = (world: BuildingWorld, who: Rid, kind: Memory['kind']) =>
  buildingTransaction(world, (w) => {
    w.minute++;
    remember(w, who, memory(w, who, kind));
    w.minute--;
  });
const good: Memory['kind'][] = ['on-time', 'on-time', 'on-time', 'on-time'];

test('the answer follows the week, and a refusal names the heaviest complaint', () => {
  const world = recorded({ hacer: good, sevim: [...good, 'late', 'missed'], tarik: [] });
  for (const who of ['hacer', 'sevim', 'tarik'] as const) ask(world, who);
  expect(rOf(world, 'hacer').word).toBe('yes');
  expect(rOf(world, 'sevim')).toMatchObject({ word: 'no', answered: { why: { kind: 'missed' } } });
  expect(world.said.findLast((l) => l.who === 'sevim')?.text).toContain('On Monday I had no bread from you.');
  expect(rOf(world, 'tarik').answered?.why).toBeUndefined();
  expect(world.said.findLast((l) => l.who === 'tarik')?.text).toContain(
    'I have seen very little of you this week.',
  );
  // A refusal stands for the day.
  rOf(world, 'sevim').memories = good.map((kind) => memory(world, 'sevim', kind));
  ask(world, 'sevim');
  expect(rOf(world, 'sevim').word).toBe('no');
});

test('a promise wavers, comes back, and ends only for something that came after it', () => {
  // The complaint before the promise is already in the answer.
  const world = recorded({ hacer: [...good, ...good, 'missed'], sevim: good });
  ask(world, 'hacer');
  expect(rOf(world, 'hacer').word).toBe('yes');
  note(world, 'hacer', 'missed');
  expect(isWavering(rOf(world, 'hacer'))).toBe(true);
  expect(world.said.at(-1)?.text).toContain(
    'Hacer is no longer sure about Sunday. “On Monday I had no bread',
  );
  note(world, 'hacer', 'on-time');
  expect(isWavering(rOf(world, 'hacer'))).toBe(false);
  expect(world.said.at(-1)?.text).toBe('Hacer is sure about Sunday again.');
  note(world, 'hacer', 'missed');
  const { word, answered } = rOf(world, 'hacer');
  expect(word).toBe('no');
  expect(answered).toMatchObject({ tookBack: true, why: { kind: 'missed', at: world.minute + 1 } });
  expect(world.said.at(-1)?.text).toContain('Hacer has taken back her promise for Sunday.');
  // One story that comes out as false is enough.
  ask(world, 'sevim');
  note(world, 'sevim', 'false-story');
  expect(rOf(world, 'sevim')).toMatchObject({ word: 'no', answered: { why: { kind: 'false-story' } } });
});

test('a resident who took a promise back gives another only after a request is settled for them', () => {
  const world = recorded({ tarik: [...good, ...good, ...good], sevim: [...good, ...good] });
  ask(world, 'tarik');
  ask(world, 'sevim');
  note(world, 'tarik', 'missed');
  note(world, 'tarik', 'missed');
  note(world, 'sevim', 'false-story');
  const taken = structuredClone(rOf(world, 'tarik').answered);
  expect(taken?.tookBack).toBe(true);
  // The next day, with a week that would win the promise of anybody else.
  world.minute += 1440;
  expect(weigh(rOf(world, 'tarik').memories ?? [])).toBeGreaterThanOrEqual(ENOUGH);
  ask(world, 'tarik');
  expect(rOf(world, 'tarik')).toMatchObject({ word: 'no', answered: taken });
  expect(world.said.at(-1)?.text).toContain('Settle something for me first, or say sorry on Sunday.');
  // A lie cannot be mended with a word on Sunday, so nobody offers that.
  ask(world, 'sevim');
  expect(world.said.at(-1)?.text).toMatch(/Settle something for me first\.$/);
  // Orders on time are the job. They do not earn it.
  note(world, 'tarik', 'on-time');
  ask(world, 'tarik');
  expect(rOf(world, 'tarik').word).toBe('no');
  note(world, 'tarik', 'helped');
  ask(world, 'tarik');
  expect(rOf(world, 'tarik').word).toBe('yes');
});

test('at the meeting every standing promise is a yes, present or not, and each resident says why', () => {
  const world = recorded({
    hacer: [...good, 'helped'],
    sevim: [...good, 'helped'],
    burak: [...good, 'let-down'],
    derya: good,
    tarik: ['missed'],
  });
  for (const who of ['hacer', 'derya', 'tarik'] as const) ask(world, who);
  buildingTransaction(world, (w) => {
    openVote(w, ['hacer', 'sevim', 'burak', 'tarik']);
    w.phase = 'sunday';
  });
  const stand = (who: Rid) => world.meeting?.stands?.find((s) => s.who === who);
  expect(world.meeting?.done).toBe(false);
  expect(stand('hacer')).toMatchObject({ vote: 'yes', basis: 'promise' });
  expect(stand('derya')).toMatchObject({ vote: 'yes', basis: 'promise', absent: true });
  expect(stand('tarik')).toMatchObject({ vote: 'no', basis: 'refused', why: { kind: 'missed' } });
  expect(stand('sevim')).toMatchObject({ vote: 'yes', basis: 'unasked', why: { kind: 'helped' } });
  expect(stand('burak')).toMatchObject({ vote: 'no', basis: 'unasked', why: { kind: 'let-down' } });
  for (const s of world.meeting?.stands ?? [])
    expect(world.said.some((l) => l.text.includes(standWords(world, s)))).toBe(true);
  expect(decodeBuildingWorld(structuredClone(world)).meeting).toEqual(world.meeting);

  // One thing to say. An apology settles the one complaint; it cannot do more than that.
  expect(meetingOptions(world).map((o) => `${o.move} ${o.who} ${o.friend ?? ''}`)).toEqual([
    // Tarık has already answered, so he speaks before Burak, who was never asked.
    'apologise tarik ',
    'favour tarik hacer',
    'ask burak ',
    'favour burak hacer',
  ]);
  const before = buildingEngine(world).checkpoint();
  const outcome = (move: 'ask' | 'apologise' | 'favour', who: Rid) => {
    let result: { worked?: boolean; yes?: number } = {};
    const stop = Error('look only');
    expect(() =>
      buildingTransaction(world, (w) => {
        speakAtMeeting(w, move, who);
        const { yes } = castVotes(w);
        result = { worked: w.meeting?.move?.worked, yes };
        throw stop;
      }),
    ).toThrow(stop);
    return result;
  };
  expect(outcome('ask', 'burak')).toEqual({ worked: false, yes: 3 });
  expect(outcome('favour', 'burak')).toEqual({ worked: true, yes: 4 });
  expect(outcome('apologise', 'tarik')).toEqual({ worked: false, yes: 3 });
  expect(buildingEngine(world).checkpoint()).toEqual(before);
  expect(() => buildingTransaction(world, (w) => speakAtMeeting(w, 'apologise', 'hacer'))).toThrow(
    'Nobody at this meeting',
  );
});

test('every kind of memory has words, and a claim about nothing is refused', () => {
  const world = recorded({});
  for (const kind of MEMORY_KINDS)
    expect(memoryWords(world, 'hacer', memory(world, 'hacer', kind))).toMatch(/^On Monday .+\.$/);
  expect(() => memoryWords(world, 'hacer', { at: 420, kind: 'missed', of: 9999 })).toThrow('does not exist');
  expect(() => memoryWords(world, 'derya', { at: 420, kind: 'helped', of: 2040 })).toThrow('no part');
});

/** Look the claim up in the records the older rules already kept. This does not use the code that wrote it. */
function happened(world: BuildingWorld, who: Rid, m: Memory): boolean {
  const day = Math.floor(m.at / 1440) + 1;
  const task = world.tasks.find((t) => t.id === m.of);
  const request = world.situations?.find((s) => s.opensAt === m.of);
  const side = request?.people.indexOf(who);
  const line = (text: RegExp) => world.said.some((l) => l.at === m.at && text.test(l.text));
  switch (m.kind) {
    case 'on-time':
      return task?.for === who && task.done === m.at && m.at <= task.by && !task.wrongDoor;
    case 'late':
      return task?.for === who && task.done === m.at && m.at > task.by;
    case 'missed':
      return task?.for === who && task.hook === undefined && m.at % 1440 === 1260;
    case 'wrong-door':
      return task?.for === who && !!task.wrongDoor && task.done === m.at;
    case 'helped':
      return side !== undefined && side >= 0 && request?.result === side;
    case 'let-down':
      return side !== undefined && side >= 0 && request?.result === 1 - side;
    case 'crossed':
      return side !== undefined && side >= 0 && request?.result !== undefined && request.result !== side;
    case 'unsettled':
      return side !== undefined && side >= 0 && request?.result === 'expired';
    case 'sat':
      return world.inputs.some((i) => i.kind === 'sit' && i.who === who && i.at === m.at);
    case 'compared':
      return rOf(world, who).caught.includes(m.at) && line(/compared notes/);
    case 'false-story':
      return (
        rOf(world, who).caught.includes(m.at) || rOf(world, who).grudges.some((g) => g.lie && g.at === m.at)
      );
    case 'comment':
      return rOf(world, who).grudges.some((g) => !g.lie && g.at === m.at && g.from === m.from);
    default:
      return !!world.reports
        .find((r) => r.day === day)
        ?.consequences?.some((c) => c.sore === who && line(new RegExp(c.summary.slice(0, 20))));
  }
}

test('in a played week every claim at the meeting points at a real event, and the saved week replays', () => {
  const world = openBuilding(453);
  let turn = 0;
  // Kept by this test, minute by minute, so that the rules cannot vouch for themselves.
  const promisedAt: Partial<Record<Rid, number>> = {};
  const promisedAtNow: Partial<Record<Rid, number>> = {};
  const tookBack: string[] = [];
  while (world.phase === 'day' || world.phase === 'night') {
    if (world.phase === 'night') {
      actBuilding(world, { kind: 'next' });
      continue;
    }
    const day = Math.floor(world.minute / 1440) + 1;
    if (!world.k.walk && world.k.busyTask === null && world.k.busyUntil <= world.minute) {
      const here = world.residents.filter((r) => r.where === 'home' && world.k.at === `door:${r.id}`);
      for (const { id } of here) {
        if (day >= 4) actBuilding(world, { kind: 'word', who: id });
        if (day === 3 && turn % 2 && id !== 'sevim')
          actBuilding(world, { kind: 'invent', who: id, about: 'sevim', trait: 'lazy' });
      }
      // Every request settled and good work until Thursday, nothing after that.
      const request = activeContestedSituation(world);
      if (request && day < 5 && canResolveContestedSituation(world))
        actBuilding(world, { kind: 'settle-situation', situation: request.id, choice: 0 });
      const next = openTasks(world)
        .filter(() => day < 5)
        .map((t) => (t.carried || !t.pickup ? t.place : t.pickup))
        .find((place) => place !== world.k.at);
      if (next && !world.k.walk) actBuilding(world, { kind: 'go', to: next });
      turn++;
    }
    for (const r of world.residents)
      if (r.word !== 'yes') delete promisedAtNow[r.id];
      else promisedAt[r.id] = promisedAtNow[r.id] ??= world.minute;
    advanceBuildingMinute(world);
  }
  const stands = world.meeting?.stands ?? [];
  expect(stands.map((s) => s.who).sort()).toEqual([...RIDS].sort());
  let claims = 0;
  for (const who of RIDS) {
    const resident = rOf(world, who);
    for (const m of resident.memories ?? [])
      expect(happened(world, who, m), `${who} ${JSON.stringify(m)}`).toBe(true);
    const stand = stands.find((s) => s.who === who);
    if (!stand?.why) continue;
    claims++;
    expect(resident.memories).toContainEqual(stand.why);
    if (stand.basis === 'took-back') {
      expect(stand.why.at).toBeGreaterThan(promisedAt[who] ?? Number.POSITIVE_INFINITY);
      expect(world.said.some((l) => l.text.startsWith(`${nameOf(who)} has taken back`))).toBe(true);
      tookBack.push(who);
    }
  }
  expect(claims).toBeGreaterThan(2);
  // This week has at least one broken promise, so the check above has something to check.
  expect(tookBack.length).toBeGreaterThan(0);
  expect(weigh(rOf(world, 'hacer').memories ?? [])).not.toBe(0);
  // The check above can fail: a claim with the wrong day is caught.
  const first = rOf(world, 'hacer').memories?.find((m) => m.kind === 'on-time') as Memory;
  expect(happened(world, 'hacer', { ...first, at: first.at + 1 })).toBe(false);

  const option = meetingOptions(world)[0];
  if (option) actBuilding(world, { kind: 'speak', move: option.move, who: option.who });
  else actBuilding(world, { kind: 'next' });
  const { meeting } = world;
  expect(meeting?.done).toBe(true);
  for (const s of meeting?.stands ?? [])
    expect(rOf(world, s.who).vote).toBe(meeting?.move?.worked && meeting.move.who === s.who ? 'yes' : s.vote);
  expect(meeting?.yes).toBe(world.residents.filter((r) => r.vote === 'yes').length);
  expect(meeting?.raise).toBe((meeting?.yes ?? 0) >= 3);
  expect(replayBuilding(structuredClone(buildingEngine(world).checkpoint())).meeting).toEqual(meeting);
}, 900_000);

test('before noon on Monday a player has been told that residents must be asked', () => {
  const world = openBuilding(7);
  while (world.minute < 720) advanceBuildingMinute(world);
  const notes = world.said.filter((line) => line.text === VOTE_NOTE);
  expect(notes).toMatchObject([{ kind: 'event', at: 8 * 60 + 40 }]);
  expect(world.inputs.some((input) => input.kind === 'word')).toBe(false);
});

import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { RIDS, type Rid } from '../src/sim/building-cast.ts';
import { PUMP_NOTE, SIT_LINES, WISHES } from '../src/sim/building-copy.ts';
import { decodeBuildingWorld } from '../src/sim/building-decode.ts';
import {
  type ContestedSituation,
  FIRST_KINDS,
  SITUATION_KINDS,
  STORY_KINDS,
} from '../src/sim/building-types.ts';
import {
  actBuilding,
  advanceBuildingMinute,
  buildingEngine,
  buildingTransaction,
  openBuilding,
  restoreBuilding,
} from '../src/sim/hf-game.ts';
import { activeContestedSituation, planContestedSituations } from '../src/sim/hf-situations.ts';
import { boilerFoundBuilding, DOOR_WORDS, storyEventsBuilding } from '../src/sim/hf-stories.ts';
import { nameOf, rOf } from '../src/sim/hf-view.ts';
import {
  askForVote,
  meetingOptions,
  openVote,
  remember,
  unforgivenLie,
  VOTES_NEEDED,
} from '../src/sim/hf-vote.ts';
import { type BuildingWorld, GAME_VERSION, WORK_START_VERSION } from '../src/sim/hf-world.ts';
import { STORY_FACTS, STORY_LINES } from '../src/sim/stories.ts';
import { INVENT_EXPLAINED, treatWords, VOTE_RULE } from '../src/ui/plain-guidance.ts';
import { nightRecap, voteCount, voteLine } from '../src/ui/recap.ts';

/** A week in which everybody has had a good one, with one request open now. */
function withRequest(kind: ContestedSituation['kind'], people: [Rid, Rid]): BuildingWorld {
  const world = openBuilding(7);
  world.situations = [{ kind, people, opensAt: world.minute, variant: 0 }];
  for (const id of RIDS)
    rOf(world, id).memories = Array.from({ length: 5 }, () => ({ at: world.minute, kind: 'sat' as const }));
  return world;
}
const ask = (world: BuildingWorld, who: Rid) => buildingTransaction(world, (w) => askForVote(w, who));
const settle = (world: BuildingWorld, choice: 0 | 1) => {
  const open = activeContestedSituation(world);
  if (!open) throw Error('Nothing is open.');
  actBuilding(world, { kind: 'settle-situation', situation: open.id, choice });
};
const peopleOf = (kind: ContestedSituation['kind']): [Rid, Rid] =>
  kind === 'pump' ? ['tarik', 'sevim'] : ['hacer', 'derya'];

test('no request comes twice in a week, and the two story requests come on Friday and Saturday', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const world = openBuilding(seed);
    // Monday’s own request is planned when the game opens.
    for (let day = 2; day <= 6; day++) planContestedSituations(world, day);
    const all = world.situations ?? [];
    const kinds = all.map(({ kind }) => kind);
    expect(new Set(kinds).size).toBe(kinds.length);
    expect(new Set(kinds)).toEqual(new Set([...FIRST_KINDS, ...SITUATION_KINDS, ...STORY_KINDS]));
    const dayOfKind = (kind: string) =>
      Math.floor((all.find((entry) => entry.kind === kind)?.opensAt ?? 0) / 1440) + 1;
    expect([dayOfKind('door'), dayOfKind('pump')]).toEqual([5, 6]);
  }
});

test('the four-week game has the street door, and settles the pump through its payments', () => {
  const world = openBuilding(7, WORK_START_VERSION);
  for (const day of [2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 13]) planContestedSituations(world, day);
  const kinds = (week: number) =>
    (world.situations ?? []).filter((s) => Math.floor(s.opensAt / 10080) === week).map((s) => s.kind);
  expect(kinds(0).filter((kind) => kind === 'door')).toHaveLength(1);
  expect(world.situations?.some((s) => s.kind === 'pump')).toBe(false);
  expect(kinds(1)).toHaveLength(12);
});

test('what a request says it will cost is what it costs', () => {
  for (const kind of [...FIRST_KINDS, ...SITUATION_KINDS, ...STORY_KINDS])
    for (const choice of [0, 1] as const)
      for (const promised of [true, false]) {
        const people = peopleOf(kind);
        const world = withRequest(kind, people);
        const down = people[1 - choice] as Rid;
        if (promised) {
          ask(world, down);
          // A good day cannot be saved up against the next decision.
          buildingTransaction(world, (w) => {
            for (let i = 0; i < 5; i++) remember(w, down, { kind: 'sat' });
          });
        }
        const said = activeContestedSituation(world)?.choices[choice].cost ?? '';
        expect(said).toContain(nameOf(down));
        expect(said.includes('take it back')).toBe(promised);
        settle(world, choice);
        expect(rOf(world, down).word).toBe(promised ? 'no' : null);
        expect(world.said.some((l) => l.text.startsWith(`${nameOf(down)} has taken back`))).toBe(promised);
      }
});

test('a vote that rests on a story request is lost at once, and orders on time do not bring it back', () => {
  for (const kind of STORY_KINDS) {
    const [a, b] = peopleOf(kind);
    const world = withRequest(kind, [a, b]);
    for (const id of [a, b]) ask(world, id);
    settle(world, 0);
    expect(rOf(world, a).word).toBe('yes');
    expect(rOf(world, b)).toMatchObject({
      word: 'no',
      answered: { tookBack: true, why: { kind: 'crossed' } },
    });
    buildingTransaction(world, (w) => {
      for (let i = 0; i < 9; i++) remember(w, b, { kind: 'sat' });
    });
    world.minute += 1440;
    ask(world, b);
    expect(rOf(world, b).word).toBe('no');
    buildingTransaction(world, (w) =>
      remember(w, b, { kind: 'helped', of: w.situations?.[0]?.opensAt ?? 0 }),
    );
    ask(world, b);
    expect(rOf(world, b).word).toBe('yes');
  }
});

test('a resident who still refuses says so when you have settled something for them since', () => {
  for (const helped of [true, false]) {
    const world = withRequest('door', ['hacer', 'derya']);
    const [open] = world.situations ?? [];
    if (!open) throw Error('Nothing is open.');
    open.result = 1;
    const of = open.opensAt;
    rOf(world, 'hacer').memories = [
      { at: world.minute - 10, kind: 'crossed', of },
      ...(helped ? [{ at: world.minute - 5, kind: 'helped' as const, of }] : []),
    ];
    ask(world, 'hacer');
    expect(rOf(world, 'hacer').word).toBe('no');
    expect(/settled something for me since/.test(world.said.at(-1)?.text ?? '')).toBe(helped);
  }
});

test('no request or note tells the player about a talk they never had', () => {
  for (const kind of [...FIRST_KINDS, ...SITUATION_KINDS, ...STORY_KINDS])
    for (const variant of [0, 1] as const) {
      const world = withRequest(kind, peopleOf(kind));
      const request = world.situations?.[0];
      if (request) request.variant = variant;
      expect(activeContestedSituation(world)?.prompt).not.toMatch(/\btold you\b|you know that|you promised/i);
    }
});

test('the page for a made-up story says what it costs, and it costs that', () => {
  const world = withRequest('loan', ['hacer', 'derya']);
  ask(world, 'hacer');
  expect(rOf(world, 'hacer').word).toBe('yes');
  world.k.at = 'door:hacer';
  rOf(world, 'hacer').where = 'home';
  actBuilding(world, { kind: 'invent', who: 'hacer', about: 'derya', trait: 'lazy' });
  expect(INVENT_EXPLAINED).toContain('that costs you their vote');
  expect(world.said.some((l) => l.text.startsWith('Tell me who saw it'))).toBe(true);
  expect(rOf(world, 'hacer').word).toBe('no');
});

test('a story that is found out costs the vote, even in the minute of the promise, and no neighbour mends it', () => {
  const world = withRequest('favour', ['hacer', 'sevim']);
  for (const id of RIDS) ask(world, id);
  expect(voteCount(world).promised).toEqual([...RIDS]);
  world.k.at = 'door:hacer';
  rOf(world, 'hacer').where = 'home';
  // The same minute as the promise.
  actBuilding(world, { kind: 'invent', who: 'hacer', about: 'sevim', trait: 'lazy' });
  expect(rOf(world, 'hacer')).toMatchObject({ word: 'no', answered: { why: { kind: 'made-up' } } });
  // Told first and asked later: the lie is the reason for the refusal.
  const other = withRequest('favour', ['burak', 'sevim']);
  buildingTransaction(other, (w) => {
    for (let i = 0; i < 9; i++) remember(w, 'hacer', { kind: 'sat' });
    remember(w, 'hacer', { kind: 'made-up' });
    remember(w, 'burak', { kind: 'helped', of: w.minute });
  });
  if (other.situations?.[0]) other.situations[0].result = 0;
  ask(other, 'hacer');
  ask(other, 'burak');
  expect(rOf(other, 'hacer')).toMatchObject({ word: 'no', answered: { why: { kind: 'made-up' } } });
  expect(unforgivenLie(rOf(other, 'hacer'))).toBeDefined();
  buildingTransaction(other, (w) => {
    openVote(w, RIDS);
    w.phase = 'sunday';
  });
  const options = meetingOptions(other);
  expect(options.some((option) => option.move === 'favour')).toBe(true);
  expect(options.some((option) => option.who === 'hacer')).toBe(false);
});

test('Tarık’s offer, carried to Burak, pays for the pump and nobody has to be named', () => {
  const world = openBuilding(7);
  buildingTransaction(world, boilerFoundBuilding);
  const meet = (who: Rid) => {
    world.k.at = `door:${who}`;
    world.k.walk = null;
    rOf(world, who).where = 'home';
  };
  meet('tarik');
  rOf(world, 'tarik').sits = 1;
  actBuilding(world, { kind: 'sit', who: 'tarik' });
  expect(world.said.some((line) => line.text === STORY_LINES.instalments)).toBe(true);
  while (world.k.busyUntil > world.minute) advanceBuildingMinute(world);
  meet('burak');
  actBuilding(world, { kind: 'tell', who: 'burak', prop: STORY_FACTS.instalments, value: true, sure: true });
  expect(world.stories?.fund).toMatchObject({ consentPassed: true, agreed: true });
  expect(world.said.some((line) => line.text === STORY_LINES.agreement)).toBe(true);
  // The request that was coming does not open.
  world.situations = [{ kind: 'pump', people: ['tarik', 'sevim'], opensAt: world.minute + 1, variant: 0 }];
  advanceBuildingMinute(world);
  expect(activeContestedSituation(world)).toBeUndefined();
  expect(world.situations).toEqual([]);
});

test('naming the flat mends the pump the same evening, and keeping quiet does not', () => {
  const named = withRequest('pump', ['tarik', 'sevim']);
  named.boilerBroken = true;
  settle(named, 1);
  expect(named.stories?.fund).toMatchObject({ agreed: true, named: true, repairAt: 19 * 60 });
  // The fixture opens its request on Monday, which no saved week does.
  expect(decodeBuildingWorld({ ...structuredClone(named), situations: [] }).stories).toEqual(named.stories);
  named.minute = 19 * 60;
  buildingTransaction(named, storyEventsBuilding);
  expect(named.boilerBroken).toBe(false);
  expect(named.said.at(-1)?.text).toBe(STORY_LINES.repairNamed);
  const quiet = withRequest('pump', ['tarik', 'sevim']);
  quiet.boilerBroken = true;
  settle(quiet, 0);
  expect(quiet.stories?.fund.agreed).toBe(false);
});

test('on Saturday the man at flat 5 has a name, and what he says follows from the door', () => {
  const week = openBuilding(7);
  while (week.minute < 5 * 1440 + 425)
    if (week.phase === 'day') advanceBuildingMinute(week);
    else actBuilding(week, { kind: 'next' });
  const saturday = buildingEngine(week).state();
  const lines = (result: 0 | 1 | 'expired', at: 'step' | 'roof', until: number) => {
    const world = restoreBuilding(saturday);
    const door = world.situations?.find(({ kind }) => kind === 'door');
    if (!door) throw Error('The door request is missing.');
    door.result = result;
    world.k.at = at;
    while (world.minute < 5 * 1440 + until) advanceBuildingMinute(world);
    const said = world.said.map(({ text }) => text);
    const heard = Object.values(DOOR_WORDS).filter((words) => said.includes(words));
    expect(world.secrets['derya:brother']).toBe(heard.length ? 6 : undefined);
    return heard;
  };
  // At the street door the caretaker meets him in the morning. Elsewhere they hear of him at noon.
  expect(lines(0, 'step', 426)).toEqual([DOOR_WORDS.bolted]);
  expect(lines(1, 'step', 426)).toEqual([DOOR_WORDS.latch]);
  expect(lines('expired', 'step', 426)).toEqual([DOOR_WORDS.bolted]);
  expect(lines(1, 'roof', 719)).toEqual([]);
  expect(lines(1, 'roof', 721)).toEqual([DOOR_WORDS.found]);
}, 300_000);

test('the night page counts every vote once and gives a reason for everybody who is sore', () => {
  const world = withRequest('favour', ['hacer', 'sevim']);
  for (const id of ['hacer', 'burak', 'tarik'] as const) ask(world, id);
  settle(world, 0);
  buildingTransaction(world, (w) => {
    remember(w, 'burak', { kind: 'gate' });
    remember(w, 'tarik', { kind: 'made-up' });
  });
  const count = voteCount(world);
  expect(count).toEqual({
    promised: ['hacer'],
    doubtful: ['burak'],
    refused: ['tarik'],
    unasked: ['sevim', 'derya'],
  });
  expect(voteLine(count, VOTES_NEEDED)).toBe(
    '1 promised (Hacer). 1 promised, but doubtful (Burak). 1 refused (Tarık). 2 not asked yet (Sevim, Derya). You need 3.',
  );
  const recap = nightRecap(world);
  expect(recap.sore).toContain('Sevim');
  expect(recap.reasons).toHaveLength(recap.sore.length);
  for (const reason of recap.reasons) expect(reason.length).toBeGreaterThan(10);
  expect(recap.pleased.filter((name) => recap.sore.includes(name))).toEqual([]);
});

test('six sittings with one resident, one a day, are never silent and never the same', () => {
  for (const who of ['hacer', 'burak'] as const) {
    const world = openBuilding(7);
    const heard: string[] = [];
    while (heard.length < 6) {
      if (world.phase === 'night') {
        actBuilding(world, { kind: 'next' });
        continue;
      }
      const day = Math.floor(world.minute / 1440) + 1;
      if (
        heard.length < day &&
        world.minute % 1440 >= 18 * 60 + 30 &&
        !world.k.walk &&
        world.k.busyTask === null
      ) {
        world.k.at = `door:${who}`;
        rOf(world, who).where = 'home';
        const from = world.lineNo;
        actBuilding(world, { kind: 'sit', who });
        const line = world.said.find((entry) => (entry.n ?? 0) >= from && entry.who === who);
        if (line) heard.push(line.text);
      }
      advanceBuildingMinute(world);
    }
    expect(new Set(heard).size).toBe(6);
    expect(heard).toContain(WISHES[who]);
    expect(world.said.some((line) => line.text.startsWith('You sit quietly'))).toBe(false);
    expect(SIT_LINES[who].length).toBeGreaterThanOrEqual(6);
  }
}, 600_000);

test('three candies are one line', () => {
  const candy = 'a lemon candy from Mr Tarık';
  expect(treatWords([candy])).toBe(candy);
  expect(treatWords([candy, 'a coffee from Burak', candy, candy])).toBe(
    `${candy}, 3 times; a coffee from Burak`,
  );
});

test('the note about the pump names nobody', () => {
  expect(GAME_VERSION).toBe('stairwell@35');
  expect(PUMP_NOTE).not.toMatch(/Tarık|flat 7/);
});

test('the rule on every page is the rule of the vote', () => {
  expect(VOTES_NEEDED).toBe(3);
  expect(VOTE_RULE).toContain('Three yes votes');
  const sources = ['src/ui/app.ts', 'src/ui/meeting.ts', 'src/ui/plain-guidance.ts', 'src/sim/hf-day.ts'];
  for (const file of sources)
    expect(readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')).not.toMatch(
      /\b(four|4)\b( yes)? (votes|for\b|of the five)/i,
    );
});

// Plays whole weeks and checks that no line claims something the player did not do.
// node scripts/truth.ts [seeds] [first seed]   (SHOW=1 prints each untrue line)
import { RESIDENTS, RIDS, type Rid } from '../src/sim/building-cast.ts';
import type { Place, Said } from '../src/sim/building-types.ts';
import {
  actBuilding as act,
  buildingEngine,
  openBuilding,
  advanceBuildingMinute as step,
} from '../src/sim/hf-game.ts';
import { currentBody } from '../src/sim/hf-readings.ts';
import { activeContestedSituation, canResolveContestedSituation } from '../src/sim/hf-situations.ts';
import { faceToFace, type GameState, openTasks, rOf, travelMinutes } from '../src/sim/hf-view.ts';

/** One line, and where everybody was when it was said. */
export interface Spoken {
  line: Said;
  day: boolean;
  at: Place;
  walking: boolean;
  /** Places the player passed or stood at in the last ten minutes. */
  lately: Place[];
  where: Record<Rid, string>;
  /** Where everybody was when the minute began. */
  before: Record<Rid, string>;
  asleep: Record<Rid, boolean>;
}
export interface Record_ {
  world: GameState;
  spoken: Spoken[];
}
const dayOf = (minute: number) => Math.floor(minute / 1440) + 1;
const inputs = (r: Record_, kind: string, who: string | undefined, until: number) =>
  r.world.inputs.filter((i) => i.kind === kind && i.at <= until && (!who || ('who' in i && i.who === who)));
const doneFor = (r: Record_, who: string, until: number) =>
  r.world.tasks.filter((t) => t.for === who && t.kind !== 'bins' && t.done !== undefined && t.done <= until);
const onTime = (r: Record_, who: string, until: number) =>
  doneFor(r, who, until).filter((t) => (t.done ?? 0) <= t.by && t.hook !== undefined);
const satToday = (r: Record_, s: Spoken) =>
  inputs(r, 'sit', s.line.who, s.line.at - 1).some(
    (i) => dayOf(i.at) === dayOf(s.line.at) && !('topic' in i),
  );
const answer = (r: Record_, kind: 'notice' | 'door') =>
  r.world.situations?.find((entry) => entry.kind === kind)?.result;
const together = (s: Spoken, who: Rid) =>
  !s.walking &&
  (((s.at === `door:${who}` || s.at === `landing:${RESIDENTS[who].floor}`) && s.where[who] === 'home') ||
    s.where[who] === s.at ||
    (s.at.startsWith('door:') && s.where[who] === `visit:${s.at.slice(5)}`));
/** A resident may speak and then leave within the same minute, so the place at its start counts too. */
const present = (s: Spoken, who: Rid) => together(s, who) || together({ ...s, where: s.before }, who);

/** A claim about the player, and the record that has to bear it out. */
export const RULES: { name: string; says: RegExp; true: (r: Record_, s: Spoken) => boolean }[] = [
  {
    name: 'rang the bell',
    says: /hear your bell|you rang/i,
    true: (r, s) => inputs(r, 'knock', undefined, s.line.at).length > 0,
  },
  {
    name: 'never rang the bell',
    says: /never rung/i,
    true: (r, s) => !inputs(r, 'knock', undefined, s.line.at).length,
  },
  { name: 'came up the stairs', says: /coming up|up here/i, true: (_, s) => s.at === `door:${s.line.who}` },
  {
    name: 'never sits',
    says: /always busy/i,
    true: (r, s) => !inputs(r, 'sit', s.line.who, s.line.at).length,
  },
  {
    name: 'has not sat today',
    says: /\bSit (for )?a minute|Sit and have|will you sit/i,
    true: (r, s) => !satToday(r, s),
  },
  { name: 'uses the notice board', says: /before you pin something/i, true: () => false },
  {
    name: 'a job that waited a week',
    says: /for a week/i,
    true: (r, s) =>
      doneFor(r, s.line.who, s.line.at).some((t) => t.done === s.line.at && s.line.at - t.from >= 5 * 1440),
  },
  {
    name: 'helped often',
    says: /helped me so much/i,
    true: (r, s) => doneFor(r, s.line.who, s.line.at).length >= 3,
  },
  {
    name: 'got it wrong before',
    says: /for once/i,
    true: (r, s) =>
      doneFor(r, s.line.who, s.line.at - 1).length > onTime(r, s.line.who, s.line.at - 1).length,
  },
  {
    name: 'came on time',
    says: /^You (arrived|came) on time|^You are quick/i,
    true: (r, s) => onTime(r, s.line.who, s.line.at).some((t) => t.done === s.line.at && s.line.at <= t.by),
  },
  {
    name: 'climbs the stairs every day',
    says: /climb those stairs|every day\./i,
    true: (r, s) => doneFor(r, s.line.who, s.line.at).length >= 3,
  },
  {
    name: 'did the job they noticed',
    says: /^I noticed (you|the work)/i,
    true: (r, s) => doneFor(r, s.line.who, s.line.at).some((t) => t.kind === 'job'),
  },
  {
    name: 'was at the street door',
    says: /held the street door for you|when you came out/i,
    true: (_, s) => s.lately.some((p) => ['step', 'room', 'landing:0'].includes(p)),
  },
  { name: 'answered Ece', says: /You said nobody does/i, true: () => false },
  {
    name: 'sat with them',
    says: /you sat with me|You have sat with me/i,
    true: (r, s) => inputs(r, 'sit', s.line.who, s.line.at).length > 0,
  },
  {
    name: 'played a prank',
    says: /^You (swapped|left the courtyard)|you swap the|You had left it like that|You had swapped/i,
    true: (r, s) => inputs(r, 'prank', undefined, s.line.at).length > 0,
  },
  {
    name: 'settled a request',
    says: /^You (gave|helped|put (?!up neither)|recorded|returned|extended|hung .* (line|sheets)|kept the|drilled|carried the table|told|pinned)/i,
    true: (r, s) => inputs(r, 'settle-situation', undefined, s.line.at).length > 0,
  },
  {
    name: 'that notice hangs by the street door',
    says: /^There is a notice about night visitors|^Visitors after eleven give their name/i,
    true: (r, s) => answer(r, 'notice') === (/^There/.test(s.line.text) ? 0 : 1),
  },
  {
    name: 'that was decided about the street door',
    says: /^The street door was bolted|^I sat up by the door|^I bolted the street door|^He slept in a bed|^He did not get in/i,
    true: (r, s) =>
      /^The street/.test(s.line.text)
        ? answer(r, 'door') === 0
        : /^I bolted/.test(s.line.text)
          ? answer(r, 'door') === 'expired'
          : /^He did not/.test(s.line.text)
            ? answer(r, 'door') !== 1
            : answer(r, 'door') === 1,
  },
  {
    name: 'the fund is still short',
    says: /fund is ₺600 short/i,
    true: (r, s) =>
      !r.spoken.some((x) => x.line.at <= s.line.at && /I’ll book the engineer/.test(x.line.text)),
  },
];

export interface Fault {
  rule: string;
  at: number;
  who: string;
  text: string;
}
export function check(r: Record_): { faults: Fault[]; fired: Record<string, number> } {
  const faults: Fault[] = [];
  const fired: Record<string, number> = {};
  const test = (rule: string, s: Spoken, ok: boolean) => {
    fired[rule] = (fired[rule] ?? 0) + 1;
    if (!ok) faults.push({ rule, at: s.line.at, who: s.line.who, text: s.line.text });
  };
  for (const s of r.spoken) {
    const who = RIDS.find((id) => id === s.line.who);
    if (who && s.day && s.line.kind === 'voice')
      test('is awake and here when speaking', s, present(s, who) && !s.asleep[who]);
    if (who && s.day && s.line.kind === 'heard')
      test(
        'is awake and in the building when answering',
        s,
        !s.asleep[who] && s.where[who] !== 'work' && s.where[who] !== 'asleep',
      );
    if (who || s.line.who === 'narrator')
      for (const rule of RULES) if (rule.says.test(s.line.text)) test(rule.name, s, rule.true(r, s));
  }
  return { faults, fired };
}

export type Habit = { news: boolean; sit: boolean; ring: boolean; request: 0 | 1 | 'mixed' | 'never' };
export const HABITS: Record<string, Habit> = {
  'talks and sits, never rings': { news: true, sit: true, ring: false, request: 'mixed' },
  'rings, never sits': { news: true, sit: false, ring: true, request: 1 },
  'answers no requests': { news: true, sit: false, ring: false, request: 'never' },
};
/** Plays one week and writes down where everybody was at each line. */
export function playRecorded(seed: number, habit: Habit, until = Number.POSITIVE_INFINITY): Record_ {
  const world = openBuilding(seed);
  const spoken: Spoken[] = [];
  let seen = 0;
  const places = () => Object.fromEntries(world.residents.map((x) => [x.id, x.where])) as Spoken['where'];
  let before = places();
  let trail: { at: number; place: Place }[] = [];
  const note = () => {
    trail = [...trail.filter((x) => world.minute - x.at <= 10), { at: world.minute, place: world.k.at }];
    for (const line of world.said)
      if ((line.n ?? 0) >= seen)
        spoken.push({
          line: { ...line },
          day: world.phase === 'day',
          at: world.k.at,
          walking: !!world.k.walk && world.k.walk.from !== world.k.walk.to,
          lately: trail.map((x) => x.place),
          where: places(),
          before,
          asleep: Object.fromEntries(
            RIDS.map((id) => [id, currentBody(buildingEngine(world), id).state.asleep]),
          ) as Spoken['asleep'],
        });
    seen = world.lineNo;
    before = places();
  };
  const doing = (input: Parameters<typeof act>[1]) => {
    act(world, input);
    note();
  };
  note();
  const free = () =>
    world.phase === 'day' && !world.k.walk && world.k.busyTask === null && world.k.busyUntil <= world.minute;
  const talked = new Set<string>();
  while ((world.phase === 'day' || world.phase === 'night') && world.minute < until) {
    if (world.phase === 'night') {
      doing({ kind: 'next' });
      continue;
    }
    const request = activeContestedSituation(world);
    if (free() && request && habit.request !== 'never' && canResolveContestedSituation(world))
      doing({
        kind: 'settle-situation',
        situation: request.id,
        choice: habit.request === 'mixed' ? ((request.id % 2) as 0 | 1) : habit.request,
      });
    if (free() && world.k.at === 'door:derya' && habit.ring && rOf(world, 'derya').where === 'asleep')
      doing({ kind: 'knock', who: 'derya' });
    for (const who of faceToFace(world)) {
      const key = `${dayOf(world.minute)}:${who}`;
      if (!free()) break;
      if (!talked.has(`${key}:news`) && habit.news) {
        talked.add(`${key}:news`);
        doing({ kind: 'news', who });
        if (dayOf(world.minute) >= 4 && !rOf(world, who).word) doing({ kind: 'word', who });
      }
      if (free() && !talked.has(`${key}:sit`) && habit.sit && faceToFace(world).includes(who)) {
        talked.add(`${key}:sit`);
        doing({ kind: 'sit', who });
      }
    }
    if (free()) {
      const goal = (t: ReturnType<typeof openTasks>[number]) => (t.carried || !t.pickup ? t.place : t.pickup);
      const open = openTasks(world)
        .filter((t) => goal(t) !== world.k.at && !t.wrongDoor)
        .sort(
          (a, b) =>
            a.by - b.by ||
            travelMinutes(world, world.k.at, goal(a)) - travelMinutes(world, world.k.at, goal(b)),
        );
      const visit = RIDS.find(
        (id) =>
          habit.sit &&
          rOf(world, id).where === 'home' &&
          rOf(world, id).sitDay !== dayOf(world.minute) &&
          world.k.at !== `door:${id}`,
      );
      const to = open[0]
        ? goal(open[0])
        : visit
          ? (`door:${visit}` as Place)
          : world.k.at === 'room'
            ? null
            : 'room';
      if (to) doing({ kind: 'go', to });
    }
    step(world);
    note();
  }
  if (world.phase === 'sunday' && world.meeting && !world.meeting.done) doing({ kind: 'next' });
  return { world, spoken };
}

if (process.argv[1]?.endsWith('truth.ts')) {
  const seeds = Number(process.argv[2] ?? 8);
  const first = Number(process.argv[3] ?? 1000);
  let failed = 0;
  const all: Record<string, number> = {};
  for (let i = 0; i < seeds; i++)
    for (const [name, habit] of Object.entries(HABITS)) {
      const seed = first + i * 17;
      const { faults, fired } = check(playRecorded(seed, habit));
      for (const [rule, n] of Object.entries(fired)) all[rule] = (all[rule] ?? 0) + n;
      failed += faults.length;
      console.log(`${seed} ${name}: ${faults.length} untrue`);
      for (const f of process.env.SHOW ? faults : [])
        console.log(
          `   day ${dayOf(f.at)} ${Math.floor((f.at % 1440) / 60)}:${String(f.at % 60).padStart(2, '0')} [${f.rule}] ${f.who}: ${f.text.slice(0, 110)}`,
        );
    }
  console.log('checked', all);
  console.log(`${failed} untrue lines`);
  if (failed) process.exitCode = 1;
}

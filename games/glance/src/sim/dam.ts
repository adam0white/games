import { canonicalPersona } from '@adam0white/lab-client';
import { required } from '../required.ts';
import { ALLOCATION, type CastId, lifeReady, VISIT_FROM } from './cast.ts';
import { displayArchive, displayOwner } from './display.ts';
/**
 * The Glance: the dam host. Pure and deterministic: state is plain JSON, world draws come from `rng.ts` keyed by
 * night and minute, and every player input is stamped with the sim minute it applies at. Replaying the same seed
 * and input log rebuilds the same state (`replay`).
 *
 * Covers: the storm and the water (`water.ts`), the keepers' jobs (walk, read, turn the gate, rest, sleep) decided
 * through HF (decide/begin/finish; predict and bodyForecast for the telegraph), readings whose error comes from
 * the keeper's true state and whose words come from his felt state (`reading.ts`), noticing through HF `perceive`,
 * public HF dozing and actual reached-instrument quantity observations, the inn by the bridge, the town warning, lightning,
 * radio drop-outs, the tree on the screen, and the hours between nights lived through HF (home, review, sleep).
 * What the week says and what the weather does live in `week.ts`; what a keeper says to an order, in `orders.ts`.
 * Does not cover: the town as people, automatic engineering authority or certain weather forecasts.
 */
import {
  type Activity,
  type Affordance,
  archiveWatch,
  begin,
  beginTogether,
  bodyForecast,
  type DecisionRecord,
  decide,
  decideTogether,
  estimateQuantity,
  finish,
  forecastThresholds,
  injure,
  interrupt,
  type Outcome,
  openWatch,
  type Person,
  perceive,
  predict,
  readDoze,
  readPerson,
  restoreWatch,
  reviewed,
  type Suggestion,
  type SuggestionResolution,
  setDozeContext,
  tick,
  type WatchArchive,
} from './hf4.ts';
import { ENGINEER, KEEPERS, type KeeperId, NAMES, WATCH_FROM, WATCH_MINUTES } from './keepers.ts';
import {
  acceptWords,
  type Job,
  laterWords,
  leaveWords,
  type Manner,
  refuseWords,
  turnsIn,
} from './orders.ts';
import { admitResident, type Chapter, checkChapter, lifeAdmission } from './passport.ts';
import { type Clarity, estimateRead, hedge, skipsWalk, spoken, spokenFine } from './reading.ts';
import { DRAW, hashNormal, hashUnit } from './rng.ts';
import {
  bridgeOf,
  CREST,
  dayGate,
  inflowOf,
  LIP,
  MILL_LANE,
  newWater,
  rainAt,
  SQUARE,
  stepWater,
  TURNS,
  type Water,
  weirOf,
} from './water.ts';
import { type Beat, MORGAN_RINGS, type NightPlan, WEEK } from './week.ts';

/** Change this when the rules, the words kept in a run, or the saved form change: earlier runs are then refused by name. */
export const GAME_VERSION = 'glance@week-1';
export const NIGHTS = WEEK.length;
export type { Job } from './orders.ts';
export { type NightPlan, WEEK } from './week.ts';

export type Gauge = 'level' | 'weir' | 'gate' | 'bridge';
export type Place = 'hut' | 'gate' | 'staff' | 'weir';

export type Input =
  | { at: number; kind: 'ask'; keeper: KeeperId; job: Job; target?: number; insist?: boolean }
  | { at: number; kind: 'standing'; keeper: KeeperId; threshold: number; target: number }
  | { at: number; kind: 'cancel-standing'; keeper: KeeperId }
  | { at: number; kind: 'doubt'; report: number; marked: boolean }
  | { at: number; kind: 'ring' }
  | { at: number; kind: 'warn' }
  | { at: number; kind: 'next' };

type DistOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
export type NewInput = DistOmit<Input, 'at'>;

export interface Report {
  at: number;
  /** The time he wrote in the log (a tired man can slip half an hour). */
  wrote: number;
  who: KeeperId | 'nerys';
  gauge: Gauge;
  value: number;
  truth: number;
  conf: number;
  /** True clarity when read, 0..1 (handwriting looseness is 1 - this). */
  clarity: number;
  cause: Clarity['cause'] | 'skipped' | 'gossip';
  skipped: boolean;
  /** Held back by a dead radio, delivered late. */
  late?: boolean;
  /** A player note, never a claim that the reading is wrong. */
  doubted?: boolean;
}

export interface Said {
  at: number;
  who: CastId | 'narrator' | 'radio' | 'morgan';
  text: string;
  kind: 'answer' | 'report' | 'journal' | 'radio';
}

export interface JobState {
  job: Job;
  from: Place;
  to: Place;
  walk: number;
  startedAt: number;
  target?: number;
  /** Turning progress toward the next turn, 0..1. */
  progress: number;
  skip: boolean;
}

/** What the desk told him to do. He keeps it until he has done it, refused it aloud or been told something else. */
export interface Order {
  s: Suggestion;
  job: Job;
  target?: number;
  manner?: Manner;
  /** Minutes in a row that he could not begin it. */
  tries?: number;
  /** He has put it off once already. */
  put?: true;
  /** The job he drops for this one. */
  left?: Job;
  /** The minute when the desk found him asleep and began to call him. */
  calledAt?: number;
}

export interface KeeperState {
  id: KeeperId;
  on: boolean;
  place: Place;
  job: JobState | null;
  pending: Order | null;
  /** He said he would do something else first. */
  deferred: Order | null;
  /** He said yes and has not finished. Sleep does not cancel it. */
  owed: Order | null;
  idleUntil: number;
  orderedNap?: boolean;
  night: { asked: number; insisted: number; refused: number; complied: number; naps: number; turns: number };
  /** The same counts for the nights already over. */
  week: { asked: number; insisted: number; refused: number; complied: number; naps: number; turns: number };
  dozes: { from: number; to: number }[];
  trustAtOpen: number;
  /** He has hurt his shoulder this week. */
  strained: boolean;
  /** He hurt it tonight. */
  strainedTonight: boolean;
}

export interface Standing {
  threshold: number;
  target: number;
  after: number;
  /** When he read the level at the mark and acted on it. The order has then been used. */
  used?: number;
}

export interface Flash {
  at: number;
  level: number;
}

export interface Miss {
  at: number;
  who: KeeperId | 'nerys';
  gauge: Gauge;
  said: number;
  truth: number;
  cause: Report['cause'];
  caught: boolean;
}

export interface Dawn {
  daytimeLoss?: { at: number };
  doubts: { at: number; who: Report['who']; gauge: Gauge; value: number; truth: number; wrong: boolean }[];
  night: number;
  series: { m: number; level: number; bridge: number; gate: number; rain: number }[];
  reports: Report[];
  flashes: Flash[];
  mill: 'dry' | 'saved' | 'flooded';
  square: 'dry' | 'saved' | 'flooded';
  warnedAt: number | null;
  /** A warning on a night when the river stayed below the fourth step. */
  falseAlarm: boolean;
  /** A warning on a night when the river reached the fourth step and went no higher. */
  closeCall: boolean;
  /** How Mill Lane took a warning tonight: at once, slowly, or not at all. */
  heed: Heed;
  /** The inn's phone was off the hook all night. */
  phoneOff: boolean;
  overtopped: boolean;
  spilled: boolean;
  maxLevel: number;
  maxBridge: number;
  misses: Miss[];
  dozes: { who: KeeperId; from: number; to: number }[];
  strain: KeeperId[];
  lines: { id: KeeperId; aboutYou: string }[];
}

export type Heed = 'at once' | 'slowly' | 'no';

export interface GameState {
  standing: Partial<Record<KeeperId, Standing>>;
  version: string;
  seed: number;
  chapter: Chapter | null;
  life: Partial<Record<CastId, ReturnType<typeof lifeAdmission>>>;
  night: number;
  phase: 'watch' | 'dawn' | 'end';
  minute: number;
  people: Person[];
  keepers: KeeperState[];
  water: Water;
  board: Record<Gauge, Report | null>;
  reports: Report[];
  held: Report[];
  /** What the keepers said while the radio was out. The desk hears it when the signal returns. */
  unheard: Said[];
  flashes: Flash[];
  series: Dawn['series'];
  nerys: { ringing: number | null; calls: number; phoneOff: boolean };
  warnedAt: number | null;
  falseAlarms: number;
  /** False alarms since a warning was last right: 0, 1 or 2. Mill Lane answers the next warning accordingly. */
  distrust: number;
  firstMillAt: number | null;
  firstSquareAt: number | null;
  treeKnown: boolean;
  treeAt: number | null;
  /** A keeper has asked tonight for an order about the gate. */
  askedForOrder: boolean;
  radioOut: boolean;
  said: Said[];
  dawns: Dawn[];
  inputs: Input[];
  applied: number;
}

// ---------- the nights ----------

const nightStart = (night: number) => (night - 1) * 1440;
export const watchFrom = (night: number) => nightStart(night) + WATCH_FROM;
export const watchTo = (night: number) => watchFrom(night) + WATCH_MINUTES;
export const planOf = (s: GameState): NightPlan => WEEK[s.night - 1] as NightPlan;
export const nightTitle = (night: number) => WEEK[night - 1]?.title ?? '';

/** A keeper's line is heard only when he is awake and the radio works; Nerys's only when her phone is on the hook. */
function beatHeard(s: GameState, beat: Beat): boolean {
  if (beat.free && (!lifeReady(s, beat.free) || s.people.find((p) => p.id === beat.free)?.body.asleep))
    return false;
  if (beat.who === 'nerys') return !s.nerys.phoneOff;
  if (beat.who !== 'dai' && beat.who !== 'callum') return true;
  return keeperOf(s, beat.who).on && !s.radioOut && !keeperAsleep(s, beat.who);
}

const WALK: Record<string, number> = {
  'hut-gate': 3,
  'hut-staff': 6,
  'gate-staff': 4,
  'hut-weir': 14,
  'gate-weir': 13,
  'staff-weir': 15,
};
export function walkMinutes(a: Place, b: Place): number {
  if (a === b) return 0;
  return WALK[`${a}-${b}`] ?? WALK[`${b}-${a}`] ?? 10;
}
const DEST: Record<Job, Place> = {
  level: 'staff',
  weir: 'weir',
  gate: 'gate',
  stove: 'hut',
  nap: 'hut',
  clear: 'gate',
};

// ---------- setup ----------

export function newGame(seed: number, chapter?: Chapter): GameState {
  if (chapter) checkChapter(chapter);
  const actors = openWatch(seed, chapter?.initial);
  const now = VISIT_FROM;
  const s: GameState = {
    version: GAME_VERSION,
    chapter: chapter ? structuredClone(chapter) : null,
    life: {},
    seed,
    night: 1,
    phase: 'watch',
    minute: now,
    people: actors.people,
    standing: {},
    keepers: KEEPERS.map((id) => ({
      id,
      on: false,
      place: 'hut',
      job: null,
      pending: null,
      deferred: null,
      owed: null,
      idleUntil: 0,
      night: blankNight(),
      week: blankNight(),
      dozes: [],
      trustAtOpen: 0,
      strained: false,
      strainedTonight: false,
    })),
    water: newWater(),
    board: { level: null, weir: null, gate: null, bridge: null },
    reports: [],
    held: [],
    unheard: [],
    flashes: [],
    series: [],
    nerys: { ringing: null, calls: 0, phoneOff: false },
    warnedAt: null,
    falseAlarms: 0,
    distrust: 0,
    askedForOrder: false,
    firstMillAt: null,
    firstSquareAt: null,
    treeKnown: false,
    treeAt: null,
    radioOut: false,
    said: [],
    dawns: [],
    inputs: [],
    applied: 0,
  };
  dayHours(s, 1);
  startNight(s, 1);
  if (chapter) {
    checkChapter(chapter);
    for (const input of chapter.inputs) {
      const cast = ALLOCATION.find((c) => c.castId === input.parent.castId);
      if (cast) s.life[cast.id] = lifeAdmission(input, 'glance');
    }
  }

  return s;
}

const blankNight = () => ({ asked: 0, insisted: 0, refused: 0, complied: 0, naps: 0, turns: 0 });

export const personOf = (s: GameState, id: KeeperId): Person => s.people.find((p) => p.id === id) as Person;
export const keeperOf = (s: GameState, id: KeeperId): KeeperState =>
  s.keepers.find((k) => k.id === id) as KeeperState;
/** Physical sleep, including HF doze after its stopped activity has been resolved. */
export function keeperAsleep(s: GameState, id: KeeperId): boolean {
  const p = personOf(s, id);
  const activity = p.activity?.affordanceId;
  return activity === 'doze' || activity === 'nap' || readDoze(p)?.asleep === true;
}
export const trustOf = (p: Person) => p.will.voices.find((v) => v.voiceId === ENGINEER)?.trust ?? 0.5;

function offer(id: string, over: Partial<Affordance> = {}): Affordance {
  return { id, action: id, label: id, duration: 20, effort: 0.05, advertises: {}, ...over };
}

/** Shared source time: every actor advances together; scheduled meals are offers, not grants. */
function routineGroup(
  s: GameState,
  at: number,
  affordance: (p: Person) => Affordance | undefined,
  wait = true,
) {
  tick(s.people[0]!, at);
  const candidates = s.people
    .filter((p) => !p.activity && !readDoze(p)?.asleep)
    .flatMap((p) => {
      const aff = affordance(p);
      return aff ? [{ person: p, affordances: [aff], aff }] : [];
    });
  if (!candidates.length) return;
  const records = decideTogether(candidates);
  const chosen = candidates.filter((c, i) => records[i]?.chosenAffordanceId === c.aff.id);
  beginTogether(chosen.map((c) => c.person));
  if (!wait) return;
  for (const c of chosen.sort(
    (a, b) => (a.person.activity?.endsAt ?? Infinity) - (b.person.activity?.endsAt ?? Infinity),
  )) {
    const a = c.person.activity;
    if (!a) continue;
    tick(c.person, a.endsAt);
    finish(c.person, {
      affordanceId: c.aff.id,
      action: c.aff.action,
      at: a.endsAt,
      status: 'completed',
      ...(c.aff.id === 'meal' ? { needs: { food: 0.6, water: 0.6 } } : {}),
    });
  }
}
function dayHours(s: GameState, night: number) {
  const d = nightStart(night);
  for (const hour of [16, 20])
    routineGroup(s, d + hour * 60, () =>
      offer('meal', { duration: 30, advertises: { food: 0.6, water: 0.6 } }),
    );
  tick(s.people[0]!, d + 21 * 60 + 50);
}
/** SCOPE: the source water and all five bodies consume the same day interval.
 * Routines are voluntary physical offers. A flood never earns later sleep. */
function advanceDay(s: GameState): boolean {
  const day = nightStart(s.night) + 1440;
  s.water.blocked = false;
  const boundaries = new Set([390, 480, 840, 930, 960, 990, 1200, 1230, 1320]);
  const consume = () => {
    tick(s.people[0]!, s.minute);
    for (const p of s.people) {
      const a = p.activity;
      if (a && ['meal', 'sleep'].includes(a.affordanceId) && a.endsAt <= p.now)
        finish(p, { action: a.action, at: p.now, status: 'completed' });
    }
  };
  for (let at = watchTo(s.night); at < watchFrom(s.night + 1); at++) {
    s.minute = at;
    const m = at - day;
    if (boundaries.has(m)) {
      consume();
      if (m === 390 || m === 960 || m === 1200)
        routineGroup(
          s,
          at,
          () => offer('meal', { duration: 30, advertises: { food: 0.6, water: 0.6 } }),
          false,
        );
      if (m === 480 || m === 840)
        routineGroup(
          s,
          at,
          (p) =>
            m === 480 || p.id === 'callum'
              ? offer('sleep', {
                  mode: 'sleep',
                  duration: m === 840 ? 90 : p.id === 'callum' ? 270 : 360,
                  effort: 0,
                  advertises: { sleep: 1, rest: 0.5 },
                })
              : undefined,
          false,
        );
    }
    s.water.gate = dayGate(s.water);
    stepWater(s.water, 0.35);
    if (s.water.overtopped) {
      s.minute = at + 1;
      consume();
      const dawn = s.dawns.at(-1);
      if (dawn) dawn.daytimeLoss = { at: s.minute };
      s.phase = 'end';
      say(
        s,
        'narrator',
        `The day keeper reports water over the top of the dam at ${clock(s.minute)}. There will be no next watch.`,
        'journal',
      );
      return false;
    }
  }
  s.water.gate = Math.max(1, Math.round(s.water.gate));
  s.minute = watchFrom(s.night + 1);
  consume();
  return true;
}

/** A sound loud enough to wake him, through HF's own attention. */
function wake(p: Person, kind: string, summary: string) {
  perceive(p, [{ kind, at: p.now, channel: 'heard', salience: 1, near: true, targetId: p.id, summary }]);
}

function startNight(s: GameState, night: number) {
  const plan = WEEK[night - 1] as NightPlan;
  s.night = night;
  s.phase = 'watch';
  s.minute = watchFrom(night);
  s.board = { level: null, weir: null, gate: null, bridge: null };
  s.reports = [];
  s.held = [];
  s.unheard = [];
  s.flashes = [];
  s.series = [];
  s.warnedAt = null;
  s.firstMillAt = null;
  s.firstSquareAt = null;
  s.treeKnown = false;
  s.treeAt = null;
  s.radioOut = false;
  s.standing = {};
  s.askedForOrder = false;
  // She goes to bed with the phone off the hook on the night after she was got up for nothing.
  s.nerys = { ringing: null, calls: 0, phoneOff: s.dawns.at(-1)?.falseAlarm === true };
  for (const k of s.keepers) {
    const p = personOf(s, k.id);
    k.on = plan.keepers.includes(k.id);
    k.place = 'hut';
    k.job = null;
    k.pending = null;
    k.deferred = null;
    k.owed = null;
    k.idleUntil = s.minute;
    for (const key of Object.keys(k.week) as (keyof KeeperState['week'])[]) k.week[key] += k.night[key];
    k.night = blankNight();
    delete k.orderedNap;
    k.dozes = [];
    k.strainedTonight = false;
    k.trustAtOpen = trustOf(p);
    if (p.activity) endActivity(p, 'interrupted', Math.max(p.now, p.activity.startedAt));
    tick(p, Math.max(p.now, s.minute));
    // He comes to the dam awake. Sleep from the day is not sleep on watch.
    if (k.on && p.body.asleep) wake(p, 'handover-alarm', 'It is ten at night, and the watch begins.');
  }
  const last = s.dawns.at(-1)?.series.at(-1)?.level;
  if (last !== undefined)
    say(
      s,
      'narrator',
      `By day the keeper lets out only what comes in. I left the water at ${spoken(last)} this morning, and the night starts from there.`,
      'journal',
    );
  for (const line of plan.intro) say(s, 'narrator', line, 'journal');
  // The handover: the day man's figures, written at ten, read fresh.
  const w = s.water;
  const lead = plan.keepers[0] as KeeperId;
  s.board.gate = gateReport(s, lead);
  if (night === 1) {
    // He has not been down to the gauge yet: the level is the first thing the desk asks for.
    say(
      s,
      lead,
      `Good evening. This is Dai, at the dam. It is raining up here, and the gate is ${turnWords(w.gate)}. I have not been down to read the level yet.`,
      'answer',
    );
  } else {
    const level = readGauge(s, lead, 'level', false);
    s.board.level = level;
    say(
      s,
      lead,
      `Good evening. The level is ${spoken(level.value)}, and the gate is ${turnWords(w.gate)}.`,
      'report',
    );
  }
  recordSeries(s);
}

/** He sets the gate with his hands, so its figure is always right. */
function gateReport(s: GameState, who: KeeperId): Report {
  const g = s.water.gate;
  const r: Report = {
    at: s.minute,
    wrote: s.minute,
    who,
    gauge: 'gate',
    value: g,
    truth: g,
    conf: 1,
    clarity: 1,
    cause: 'fresh',
    skipped: false,
  };
  s.reports.push(r);
  return r;
}

// ---------- offers ----------

const turnWords = (n: number) =>
  n === 0 ? 'shut' : n === 1 ? 'open by one turn' : `open by ${spoken(n).split(' point ')[0]} turns`;

/**
 * Where a night keeper's forecast starts to bite (HF 2.8.0 `forecastAt`): sleepiness in the small hours sits at
 * 0.6 to 0.85, near HF's day default comfortAt 0.8. Engineering assumption, tuned headlessly over six seeds:
 * at 0.78 the measured policies fare as at the default; at 0.74 and below the keepers turn the wheel down through
 * the trough and every policy but the oracle loses the dam (a cliff, not a slope; docs/hf-requests.md).
 */
export const NIGHT_FORECAST = { comfortAt: 0.78, spentAt: 0.97 };

function rest(_s: GameState) {
  return [{ label: 'the next round', duration: 60, effort: 0.35 }];
}

/** The keeper's offers right now. `target` sets the gate offer (default one turn more open). */
export function offersFor(s: GameState, id: KeeperId, target?: number, wantsNap = false): Affordance[] {
  const k = keeperOf(s, id);
  const p = personOf(s, id);
  const plan = planOf(s);
  const list: Affordance[] = [];
  const work = (job: Job, over: Partial<Affordance>) =>
    offer(job, {
      tags: ['work'],
      material: 4,
      placeId: 'dam',
      advertises: { competence: 0.12 + 0.2 * (p.skills.gauges?.level ?? 0.4), esteem: 0.1 },
      followedBy: rest(s),
      forecastAt: NIGHT_FORECAST,
      ...over,
    });
  list.push(
    work('level', {
      label: 'read the level',
      duration: walkMinutes(k.place, 'staff') + 3,
      effort: 0.4,
      focus: 0.6,
      skill: { id: 'gauges', difficulty: 0.3 },
    }),
  );
  if (plan.weir)
    list.push(
      work('weir', {
        label: 'walk up to the weir',
        duration: walkMinutes(k.place, 'weir') + 3,
        effort: 0.45,
        focus: 0.6,
        skill: { id: 'gauges', difficulty: 0.3 },
      }),
    );
  // The wheel is offered only when the desk asks for a setting: a standing "open the gate" option made every
  // other ask come back as "rather check the gate" (Priya's playtest, 2026-10-19).
  const gate = s.water.gate;
  const t = Math.max(0, Math.min(TURNS, target ?? Math.min(TURNS, gate + 1)));
  const turns = Math.abs(t - Math.round(gate));
  if (target !== undefined)
    list.push(
      work('gate', {
        label: t > gate ? 'open the gate' : t < gate ? 'close the gate' : 'check the gate',
        duration: walkMinutes(k.place, 'gate') + Math.max(2, Math.ceil(turns / turnRate(s, k, p, false))),
        effort: turns === 0 ? 0.2 : t > gate ? 0.78 : 0.65,
        skill: { id: 'gate', difficulty: 0.5 },
      }),
    );
  if (s.treeKnown && s.water.blocked)
    list.push(
      work('clear', {
        label: 'clear the debris screen',
        duration: walkMinutes(k.place, 'gate') + 22,
        effort: 0.9,
        skill: { id: 'gate', difficulty: 0.6 },
      }),
    );
  list.push(
    offer('stove', {
      label: 'sit by the stove',
      duration: walkMinutes(k.place, 'hut') + 20,
      effort: 0.03,
      advertises: { rest: 0.25, food: 0.05, water: 0.15 },
    }),
  );
  if (wantsNap)
    list.push(
      offer('nap', {
        action: 'sleep',
        label: 'take a nap',
        mode: 'sleep',
        duration: walkMinutes(k.place, 'hut') + 30,
        effort: 0,
        advertises: { sleep: 0.6, rest: 0.4 },
      }),
    );
  return list;
}

const suggestion = (job: Job, insist = false): Suggestion => ({
  voiceId: ENGINEER,
  affordanceId: job,
  strength: insist ? 0.85 : 0.6,
  insist,
});

// ---------- the telegraph ----------

export interface Hint {
  job: Job;
  target?: number;
  verdict: SuggestionResolution['verdict'] | 'unknown';
  says: string;
  short: string;
  /** His own forecast for the work, in his words; '' when nothing follows. */
  forecast: string;
  /** About how long the job takes him, walk included, rounded to five minutes (0 when not offered). */
  minutes: number;
}

/** How he would likely answer, right now. Pure: no state change, no randomness. */
export function hint(s: GameState, id: KeeperId, job: Job, target?: number, insist = false): Hint {
  const p = personOf(s, id);
  const k = keeperOf(s, id);
  const offers = offersFor(s, id, target, job === 'nap');
  const r = predict(p, offers, suggestion(job, insist));
  const aff = offers.find((o) => o.id === job);
  const out: Hint = {
    job,
    verdict: r?.verdict ?? 'unknown',
    says: r?.says ?? '',
    short: r ? shortOf(r) : 'Call and wait for an answer.',
    forecast: '',
    minutes: aff ? Math.max(5, Math.round(aff.duration / 5) * 5) : 0,
  };
  if (target !== undefined) out.target = target;
  // A sleeping man forecasts nothing.
  const asleep = keeperAsleep(s, id);
  if (aff?.followedBy && !asleep) out.forecast = forecastWords(p, aff);
  return out;
}

/**
 * His forecast in words, from HF's spans (`bodyForecast`): his own simulation of his body as he feels it, judged
 * against the offer's thresholds (`forecastThresholds`, set by `NIGHT_FORECAST`).
 */
export function forecastWords(p: Person, aff: Affordance): string {
  const forecast = bodyForecast(p, aff);
  if (!forecast || !('kind' in forecast) || forecast.kind !== 'conditional-body') return '';
  const spans = forecast.spans.slice(1);
  if (spans.length === 0) return '';
  const worst = Math.max(...spans.map((x) => x.worst));
  const at = forecastThresholds(aff);
  const dai = p.id === 'dai';
  if (worst < at.comfortAt)
    return dai
      ? 'That is easy. I’ll have plenty of energy for the next round of checks.'
      : 'I can do that, sir.';
  if (worst < (at.comfortAt + at.spentAt) / 2)
    return dai
      ? 'I can do it, but the next round of checks will be slow.'
      : 'I can do it, sir. The next round of checks might be slow.';
  return dai
    ? 'I’ll do it. Don’t ask me to do much afterwards.'
    : 'I’ll do it, sir. I’ll be exhausted afterwards.';
}

function shortOf(r: SuggestionResolution): string {
  switch (r.verdict) {
    case 'assented':
      return 'He agrees.';
    case 'complied':
      return 'He agrees reluctantly.';
    case 'deferred':
      // The stove is where he already is: "after I sit by the stove" read as a loop.
      if (/sit by the stove/.test(r.counterOffer?.label ?? '')) return 'He wants to warm up first.';
      return r.counterOffer?.label
        ? `He says, “I can do it after I ${r.counterOffer.label.replace(/^after I /, '')}.”`
        : 'He wants to wait.';
    case 'modified':
      return r.counterOffer?.label
        ? `He would rather ${r.counterOffer.label.replace(/^after I /, '')}.`
        : 'He wants another job.';
    case 'refused':
      return r.kind === 'cannot' ? 'He cannot do it.' : 'He refuses.';
    default:
      return '';
  }
}

// ---------- inputs ----------

// Optional, session-local evidence for a host observing the desk. Scheduled lines, reports
// from a keeper acting on his own and replayed state carry no input ID. Never save these links.
const requests = new WeakMap<object, string>();
export function replyRequest(line: Said): string | undefined {
  return requests.get(line);
}
function linked<T extends object>(value: T, source?: object | null): T {
  const id = source && requests.get(source);
  if (id) requests.set(value, id);
  return value;
}

export function queueInput(s: GameState, input: NewInput, requestId?: string): void {
  if (displayOwner(s)) throw Error('This watch is held by its source worker.');
  const queued = { ...input, at: s.minute } as Input;
  if (requestId) requests.set(queued, requestId);
  s.inputs.push(queued);
  if (s.phase !== 'watch') applyPending(s);
}

function applyPending(s: GameState) {
  while (s.applied < s.inputs.length) {
    const inp = s.inputs[s.applied] as Input;
    if (inp.at > s.minute) break;
    s.applied += 1;
    apply(s, inp);
  }
}

function apply(s: GameState, inp: Input) {
  switch (inp.kind) {
    case 'cancel-standing': {
      if (s.phase !== 'watch' || s.radioOut || !s.standing[inp.keeper] || s.standing[inp.keeper]?.used)
        return;
      delete s.standing[inp.keeper];
      say(s, 'narrator', `I take back my standing order to ${NAMES[inp.keeper]}.`, 'journal', inp);
      return;
    }
    case 'standing': {
      const k = s.keepers.find((k) => k.id === inp.keeper);
      if (
        s.phase !== 'watch' ||
        s.radioOut ||
        !k?.on ||
        !Number.isFinite(inp.threshold) ||
        inp.threshold < 2 ||
        inp.threshold > CREST ||
        !Number.isInteger(inp.target) ||
        inp.target < 1 ||
        inp.target > TURNS
      )
        return;
      s.standing[k.id] = { threshold: inp.threshold, target: inp.target, after: s.minute };
      const mark = spoken(inp.threshold);
      say(
        s,
        k.id,
        k.id === 'dai'
          ? `If I read ${mark} or more, I’ll open the gate to ${turnsIn(inp.target)}. I’ve got that.`
          : `If I read ${mark} or more, I open the gate to ${turnsIn(inp.target)}. Yes, sir.`,
        'answer',
        inp,
      );
      return;
    }
    case 'doubt': {
      const report = Number.isInteger(inp.report) ? s.reports[inp.report] : undefined;
      if (report && Object.values(s.board).includes(report) && typeof inp.marked === 'boolean')
        report.doubted = inp.marked;
      return;
    }
    case 'ask': {
      if (s.phase !== 'watch') return;
      const k = keeperOf(s, inp.keeper);
      if (!k?.on) return;
      if (s.radioOut) {
        say(s, 'radio', `The radio has only static. ${NAMES[k.id]} can’t hear me.`, 'radio', inp);
        return;
      }
      if (s.life[inp.keeper] && !s.life[inp.keeper]?.availableForExtraWork && s.minute < watchFrom(1) + 30) {
        say(s, inp.keeper, 'I’ve only just got here. Give me half an hour, and ask me again.', 'answer', inp);
        return;
      }
      const p = personOf(s, inp.keeper);
      // Asked again for what he is already doing, he goes on with it: starting again would only make it later.
      if (
        k.job?.job === inp.job &&
        !keeperAsleep(s, k.id) &&
        (inp.job !== 'gate' || k.job.target === inp.target)
      ) {
        say(s, k.id, k.id === 'dai' ? 'I’m doing it now.' : 'I’m doing it now, sir.', 'answer', inp);
        return;
      }
      const left = (k.pending ?? k.owed ?? k.deferred)?.job;
      const napping = p.activity?.affordanceId === 'nap';
      const dozing = readDoze(p)?.asleep === true;
      if (dozing) {
        tick(p, s.minute);
        wake(p, 'radio-alarm', 'The desk calls urgently on the radio.');
        const doze = k.dozes.at(-1);
        if (doze) doze.to = s.minute;
        if (p.activity?.dozedAt !== undefined) endActivity(p, 'interrupted', p.activity.dozedAt);
        k.job = null;
      }
      if (dozing && readDoze(p)?.asleep) say(s, 'radio', noAnswer(k.id), 'radio', inp);
      else if (dozing || napping) say(s, k.id, awakeWords(k.id), 'answer', inp);
      k.night.asked += 1;
      if (inp.insist) k.night.insisted += 1;
      k.pending = linked({ s: suggestion(inp.job, inp.insist), job: inp.job }, inp);
      if (inp.target !== undefined) k.pending.target = inp.target;
      if (left && left !== inp.job && left !== 'stove' && left !== 'nap') k.pending.left = left;
      k.deferred = null;
      k.owed = null;
      if (p.activity) interrupt(p, s.minute, 'voice:engineer');
      return;
    }
    case 'ring': {
      if (s.phase !== 'watch' || !planOf(s).inn || s.nerys.ringing !== null) return;
      ringInn(s, inp);
      return;
    }
    case 'warn': {
      if (s.phase !== 'watch' || !planOf(s).inn || s.warnedAt !== null) return;
      s.warnedAt = s.minute;
      say(
        s,
        'narrator',
        s.distrust === 0
          ? 'I called the warden. He is knocking on doors in Mill Lane, telling people to get their things upstairs.'
          : s.distrust === 1
            ? 'I called the warden. He said Mill Lane had been got up for nothing once already this week. He will knock, but he thinks it will take them an hour.'
            : 'I called the warden. He said he would knock, but nobody in Mill Lane would get out of bed for me again.',
        'journal',
        inp,
      );
      return;
    }
    case 'next': {
      if (s.phase !== 'dawn') return;
      if (!advanceDay(s)) return;
      startNight(s, s.night + 1);
      return;
    }
  }
}

/** Nerys walks to the steps this many times in one night. After that she goes to bed, and says so. */
export const INN_CALLS = 6;

function ringInn(s: GameState, inp: Input) {
  if (!lifeReady(s, 'nerys')) {
    say(s, 'nerys', 'I’ve only just got back to the inn. Ring me again after half past ten.', 'answer', inp);
    return;
  }
  s.nerys.calls += 1;
  if (s.nerys.phoneOff) {
    say(
      s,
      'radio',
      s.nerys.calls === 1
        ? 'The phone at the Bridge Inn is engaged. It stays engaged. Nerys was got out of bed for nothing last night, and she has taken it off the hook.'
        : 'The phone at the Bridge Inn is still off the hook.',
      'radio',
      inp,
    );
    return;
  }
  if (s.nerys.calls > INN_CALLS) {
    if (s.nerys.calls === INN_CALLS + 1)
      say(
        s,
        'nerys',
        'You’ve had me down those steps all night. I’m going to bed. Good night.',
        'answer',
        inp,
      );
    else say(s, 'radio', 'Nobody answers at the Bridge Inn. Nerys has gone to bed.', 'radio', inp);
    return;
  }
  const p = s.people.find((p) => p.id === 'nerys') as Person;
  if (p.body.asleep) wake(p, 'phone', 'The inn’s phone is ringing.');
  if (p.activity) endActivity(p, 'interrupted', s.minute);
  const minutes = s.minute - watchFrom(s.night) > 90 ? 6 : 3;
  hostAct(
    p,
    offer('inn-report', {
      action: 'walk',
      duration: minutes,
      effort: 0.12,
      label: 'walk to the river steps and report what is seen',
    }),
  );
  linked(s.nerys, inp);
  s.nerys.ringing = s.minute + minutes;
  say(s, 'nerys', 'I’ll go down to the steps and look.', 'answer', inp);
}

/** The step the river really stands at. She sees at once whether there is water in the lane or in the square. */
export function stepOf(bridge: number): number {
  if (bridge > SQUARE) return 6;
  if (bridge > MILL_LANE) return 5;
  return Math.min(4, Math.max(1, Math.round(bridge)));
}

function innAnswers(s: GameState) {
  s.nerys.ringing = null;
  const p = s.people.find((p) => p.id === 'nerys') as Person;
  if (p.activity) finish(p, { action: 'walk', at: s.minute, status: 'completed' });
  if (p.body.asleep) wake(p, 'river', 'The river is loud below the steps.');
  const b = bridgeOf(s.water);
  const truth = stepOf(b);
  const estimate = p.body.asleep
    ? { value: b, confidence: 0.5 }
    : estimateQuantity(p, { truth: b, difficulty: 0.25 });
  // In the dark she can be one step out. She cannot be wrong about water in the lane.
  const value =
    truth >= 5 ? truth : Math.min(4, Math.max(1, truth - 1, Math.min(truth + 1, Math.round(estimate.value))));
  const r: Report = {
    at: s.minute,
    wrote: s.minute,
    who: 'nerys',
    gauge: 'bridge',
    value,
    truth,
    conf: estimate.confidence,
    clarity: estimate.confidence,
    cause: 'unattributed',
    skipped: false,
  };
  s.reports.push(r);
  s.board.bridge = r;
  const words = [
    'The river is at the bottom step. There is nothing to worry about.',
    'The river is at the second step. The water is a bit brown.',
    'The river is at the third step. It’s moving fast.',
    'The river is at the fourth step. That’s high. One more, and it’s in Mill Lane.',
    'The river is over the top step! There’s water in Mill Lane!',
    'There’s water in the square. It’s at my door.',
  ][value - 1] as string;
  say(s, 'nerys', words, 'report', s.nerys);
  requests.delete(s.nerys);
}

// ---------- the minute ----------

/** Advance one sim minute of the watch. */
export function step(s: GameState): void {
  if (displayOwner(s)) throw Error('This watch is held by its source worker.');
  if (s.phase !== 'watch') return;
  applyPending(s);
  const plan = planOf(s);
  const m = s.minute - watchFrom(s.night);
  // World.
  const rain = rainAt(s.seed, s.night, m, plan.storm);
  if (plan.tree !== undefined && m === plan.tree) {
    s.water.blocked = true;
    s.treeAt = s.minute;
  }
  stepWater(s.water, rain);
  const b = bridgeOf(s.water);
  if (b > MILL_LANE && s.firstMillAt === null) s.firstMillAt = s.minute;
  if (b > SQUARE && s.firstSquareAt === null) s.firstSquareAt = s.minute;
  if (isFlash(s, m, rain)) {
    s.flashes.push({ at: s.minute, level: s.water.level });
    if (s.flashes.length === 1 && s.night === 1)
      say(
        s,
        'narrator',
        'Lightning flashed over the valley. For a moment the camera on the dam showed the wall.',
        'journal',
      );
  }
  const out = (plan.radio ?? []).some(([a, z]) => m >= a && m < z);
  if (out !== s.radioOut) {
    s.radioOut = out;
    say(s, 'radio', out ? 'The radio has only static.' : 'The radio signal returns.', 'radio');
    if (!out) deliverHeld(s);
  }
  for (const beat of plan.beats) {
    if (beat.at !== m || !beatHeard(s, beat)) continue;
    const text = typeof beat.text === 'function' ? beat.text(s) : beat.text;
    if (text) say(s, beat.who, text, beat.who === 'radio' ? 'radio' : 'answer');
  }
  // Morgan goes round with the warden, so one false alarm is forgiven.
  if (s.night === NIGHTS && m === MORGAN_RINGS && s.distrust === 1) s.distrust = 0;
  if (s.nerys.ringing !== null && s.minute >= s.nerys.ringing) innAnswers(s);
  // Supporting people have their own HF bodies, not dam operating skills.
  for (const p of s.people) if (!s.keepers.some((k) => k.id === p.id)) tick(p, s.minute);
  // People.
  for (const k of s.keepers) if (k.on) keeperMinute(s, k);
  if (m % 5 === 0) recordSeries(s, rain);
  s.minute += 1;
  if (s.water.overtopped) {
    say(s, 'narrator', 'Water came over the top of the dam.', 'journal');
    closeNight(s, true);
    return;
  }
  if (s.minute >= watchTo(s.night)) closeNight(s, false);
}

function isFlash(s: GameState, m: number, rain: number): boolean {
  const plan = planOf(s);
  if (plan.firstFlash !== undefined && m === plan.firstFlash) return true;
  if (rain < 7) return false;
  const block = Math.floor(m / 10);
  if (hashUnit(s.seed, DRAW.lightning, s.night, block) >= 0.16) return false;
  return m % 10 === Math.floor(hashUnit(s.seed, DRAW.lightning, s.night, block, 9) * 10);
}

function recordSeries(s: GameState, rain = 0) {
  s.series.push({
    m: s.minute,
    level: round3(s.water.level),
    bridge: round3(bridgeOf(s.water)),
    gate: s.water.gate,
    rain: round3(rain),
  });
}

const round3 = (x: number) => Math.round(x * 1000) / 1000;

function weatherAt(s: GameState): number {
  const m = s.minute - watchFrom(s.night);
  const r = rainAt(s.seed, s.night, m, planOf(s).storm);
  return Math.min(1, r / 14 + (planOf(s).radio ? 0.2 : 0));
}

/** He fell asleep before he could answer. The desk says so once, and calls every five minutes until he wakes. */
function callAgain(s: GameState, k: KeeperState, p: Person, order: Order) {
  if (order.calledAt === undefined && s.said.at(-1)?.text !== noAnswer(k.id))
    say(s, 'radio', noAnswer(k.id), 'radio', order);
  order.calledAt ??= s.minute;
  const called = s.minute - order.calledAt;
  if (called === 0 || called % 5 !== 0) return;
  wake(p, 'radio-alarm', 'The desk calls urgently on the radio.');
  if (!readDoze(p)?.asleep) say(s, k.id, awakeWords(k.id), 'answer', order);
}
const noAnswer = (id: KeeperId) => `${NAMES[id]} does not answer. I keep calling him.`;
const awakeWords = (id: KeeperId) => (id === 'dai' ? 'Yes. Yes, I’m here.' : 'I’m sorry, sir! I’m here.');

function keeperMinute(s: GameState, k: KeeperState) {
  const p = personOf(s, k.id);
  const sitting = k.place === 'hut' && k.job?.job === 'stove' && s.minute >= k.job.startedAt + k.job.walk;
  const context = {
    posture: sitting ? ('seated' as const) : ('upright' as const),
    stimulation: sitting ? 0.1 : 1,
  };
  // His body keeps the last setting. Telling it again each minute cost a third of a whole night's work.
  const held = p.body.doze?.context;
  if (!readDoze(p)?.asleep && (held?.posture !== context.posture || held.stimulation !== context.stimulation))
    setDozeContext(p, context);
  tick(p, s.minute);
  if (readDoze(p)?.asleep) {
    // HF may already have resolved its interruption and removed the activity.
    // The public doze boundary still owns the stopped physical job and span.
    const since = (p.body.doze?.since ?? 0) / 60000;
    if (k.job || p.activity) {
      finish(p, { action: p.activity?.action ?? k.job?.job ?? 'wait', at: since, status: 'interrupted' });
      k.job = null;
    }
    // Only sleep on this watch counts as sleep on watch.
    const from = Math.max(watchFrom(s.night), since);
    if (k.dozes.at(-1)?.from !== from) k.dozes.push({ from, to: s.minute });
    (k.dozes.at(-1) as { to: number }).to = s.minute;
    if (k.pending && !s.radioOut) callAgain(s, k, p, k.pending);
    return;
  }
  let a = p.activity;
  if (a && k.job) workMinute(s, k, p, a);
  a = p.activity;
  if (a && s.minute >= a.endsAt) {
    completeJob(s, k, p);
    a = null;
  }
  // He agreed, and then he fell asleep or was stopped. The order still stands.
  if (!a && !k.job && !k.pending && k.owed) {
    k.pending = linked<Order>({ ...k.owed, manner: 'woke', tries: 0 }, k.owed);
    k.owed = null;
  }
  // He has done the thing he wanted to do first.
  if (!a && !k.pending && k.deferred) {
    k.pending = k.deferred;
    k.deferred = null;
  }
  if (k.pending) {
    takeOrder(s, k, p, k.pending);
    return;
  }
  if (a ? s.minute < a.reviewAt : s.minute < k.idleUntil) return;
  if (a?.affordanceId === 'nap') {
    reviewed(p);
    return;
  }
  const offers = withShortcuts(
    s,
    k,
    p,
    idleOffers(s, k).filter((o) => !a || o.id !== a.affordanceId),
  );
  const rec = decide(p, offers.list, {});
  const aff = offers.list.find((o) => o.id === rec.chosenAffordanceId);
  if (!aff) {
    if (a) reviewed(p);
    else k.idleUntil = s.minute + 4;
    return;
  }
  if (a) endActivity(p, 'interrupted', s.minute);
  if (!startJob(s, k, p, aff, rec, undefined, offers.skipped.has(aff.id))) k.idleUntil = s.minute + 4;
}

/** Which readings he would copy from the book instead of walking down for. */
function withShortcuts(s: GameState, k: KeeperState, p: Person, list: Affordance[], ordered = false) {
  const m = s.minute - watchFrom(s.night);
  const skipped = new Set(
    list
      .filter((o) => {
        const prior = o.id === 'level' || o.id === 'weir' ? s.board[o.id] : undefined;
        if (!prior || s.minute - prior.at < 15) return false;
        // On Tuesday, the first time he is asked in the small hours, he copies the last figure.
        if (
          ordered &&
          s.night === 2 &&
          o.id === 'level' &&
          m >= 180 &&
          s.minute - prior.at < 90 &&
          !s.reports.some((r) => r.skipped)
        )
          return true;
        return skipsWalk(
          p,
          o.id,
          s.minute - prior.at,
          hashUnit(s.seed, DRAW.skip, s.night, s.minute, KEEPERS.indexOf(k.id)),
        );
      })
      .map((o) => o.id),
  );
  // Register the actual short physical activity before HF chooses and starts it.
  return { list: list.map((o) => (skipped.has(o.id) ? { ...o, duration: 4 } : o)), skipped };
}

/** Minutes he may be unable to begin before he says so. */
const TRIES = 5;

/**
 * One order, to its end: he begins the job and says so, says what he will do first, or refuses aloud. HF decides
 * which. An order is never dropped in silence, and he never says yes to a job that he has not begun.
 */
function takeOrder(s: GameState, k: KeeperState, p: Person, order: Order) {
  const offers = withShortcuts(s, k, p, offersFor(s, k.id, order.target, order.job === 'nap'), true);
  const aff = offers.list.find((o) => o.id === order.job);
  // The job has gone: the tree was cleared before he reached it.
  if (!aff) {
    k.pending = null;
    if (order.job === 'clear')
      say(
        s,
        k.id,
        k.id === 'dai' ? 'The screen is clear already.' : 'The screen is clear already, sir.',
        'answer',
        order,
      );
    return;
  }
  const rec = decide(p, offers.list, { suggestion: order.s });
  const r = rec.suggestion;
  const chosen = offers.list.find((o) => o.id === rec.chosenAffordanceId);
  if (chosen?.id === order.job) {
    const manner: Manner =
      order.manner ?? (r?.verdict === 'complied' ? 'reluctant' : order.s.insist ? 'ordered' : 'willing');
    if (startJob(s, k, p, chosen, rec, order.target, offers.skipped.has(chosen.id))) {
      k.pending = null;
      k.owed = order;
      if (r?.verdict === 'complied') k.night.complied += 1;
      // The desk cannot hear him agree while the radio is out.
      if (!s.radioOut)
        say(
          s,
          k.id,
          `${order.left ? `${leaveWords(order.left)} ` : ''}${acceptWords(k.id, order.job, order.target, s.water.gate, manner)}`,
          'answer',
          order,
        );
      return;
    }
  }
  const tries = (order.tries ?? 0) + 1;
  // He cannot begin yet: he is still getting up, or still putting something down.
  if (tries < TRIES && (chosen?.id === order.job || !chosen || r?.kind === 'cannot')) {
    order.tries = tries;
    return;
  }
  k.pending = null;
  if (chosen && chosen.id !== order.job && r?.verdict === 'deferred' && !order.put) {
    k.deferred = linked<Order>({ ...order, put: true, manner: 'later', tries: 0 }, order);
    say(s, k.id, laterWords(k.id, order.job, order.target, chosen.id as Job), 'answer', order);
  } else {
    k.night.refused += 1;
    say(
      s,
      k.id,
      refuseWords(
        k.id,
        order.job,
        order.target,
        r,
        chosen && chosen.id !== order.job ? (chosen.id as Job) : undefined,
      ),
      'answer',
      order,
    );
  }
  if (
    !chosen ||
    chosen.id === order.job ||
    !startJob(s, k, p, chosen, rec, undefined, offers.skipped.has(chosen.id))
  )
    k.idleUntil = s.minute + 4;
}

/** What he weighs when nobody is asking: the stove, and (Dai's habit) a look at the level now and then. */
function idleOffers(s: GameState, k: KeeperState): Affordance[] {
  const all = offersFor(s, k.id);
  const lastLevel = [...s.reports].reverse().find((r) => r.who === k.id && r.gauge === 'level');
  // On the first night he has read nothing yet, and leaves the desk time to ask before he goes on his own.
  const since = lastLevel?.at ?? (s.night === 1 ? watchFrom(1) : null);
  const stale = since === null || s.minute - since > 50;
  return all.filter((o) => o.id === 'stove' || (o.id === 'level' && stale));
}

function startJob(
  s: GameState,
  k: KeeperState,
  p: Person,
  aff: Affordance,
  rec: DecisionRecord,
  target: number | undefined,
  skip: boolean,
): boolean {
  const job = aff.id as Job;
  const to = skip ? k.place : DEST[job];
  const walk = walkMinutes(k.place, to);
  if (!begin(p, aff, rec)) return false;
  const js: JobState = { job, from: k.place, to, walk, startedAt: s.minute, progress: 0, skip };
  if (job === 'gate') js.target = target ?? Math.round(s.water.gate);
  k.job = js;
  if (job === 'nap') {
    k.night.naps += 1;
    if (rec.suggestion) k.orderedNap = true;
  }
  return true;
}

/** Turns per minute at the wheel: skill, true capacity, protest; the first turn of a cold gate is stiff. */
export function turnRate(s: GameState, k: KeeperState, p: Person, protest: boolean): number {
  const skill = p.skills.gate?.level ?? 0.4;
  const cap = readPerson(p).body.capacity;
  const stiff = k.night.turns === 0 && s.night <= 2 ? 0.75 : 1;
  return ((0.6 + 0.4 * skill) * (0.4 + 0.6 * cap) * (protest ? 0.7 : 1) * stiff) / 3.5;
}

/** Turning the wheel: progress by skill, true capacity and protest; the first turn of a cold gate is stiff. */
function workMinute(s: GameState, k: KeeperState, p: Person, a: Activity) {
  const j = k.job as JobState;
  if (j.job !== 'gate' || j.target === undefined) return;
  if (s.minute < j.startedAt + j.walk) return;
  const w = s.water;
  if (w.gate === j.target) return;
  j.progress += turnRate(s, k, p, Boolean(a.protest));
  if (j.progress >= 1) {
    j.progress -= 1;
    w.gate += j.target > w.gate ? 1 : -1;
    k.night.turns += 1;
    if (w.gate === j.target) {
      // The gate reached its target. The actual accepted HF activity continues to its boundary.
    }
  }
}

function completeJob(s: GameState, k: KeeperState, p: Person) {
  const j = k.job;
  endActivity(p, 'completed', s.minute);
  k.job = null;
  if (!j) return;
  k.place = j.to;
  const order = k.owed;
  k.owed = null;
  const dai = k.id === 'dai';
  if (j.job === 'level' || j.job === 'weir') {
    const r = readGauge(s, k.id, j.job, j.skip);
    deliver(s, r, reportWords(s, r), order);
    if (!j.skip) notice(s, k, p);
    if (j.job === 'level') afterLevel(s, k, r);
  } else if (j.job === 'gate') {
    const r = gateReport(s, k.id);
    const unfinished = j.target !== undefined && r.value !== j.target;
    deliver(
      s,
      r,
      unfinished
        ? dai
          ? `The wheel is stiff. The gate is ${turnWords(r.value)} so far.`
          : `The wheel is stiff, sir. The gate is ${turnWords(r.value)} so far.`
        : dai
          ? `The gate is ${turnWords(r.value)}.`
          : `I’ve finished, sir. The gate is ${turnWords(r.value)}.`,
      order,
    );
    strain(s, k, p);
    notice(s, k, p);
    if (unfinished && order && !k.pending)
      k.pending = linked<Order>({ ...order, manner: 'later', tries: 0 }, order);
  } else if (j.job === 'clear') {
    s.water.blocked = false;
    say(
      s,
      k.id,
      dai
        ? 'The debris screen is clear. I scraped the skin off my hands.'
        : 'I got the tree off, sir! The debris screen is clear.',
      'report',
      order,
    );
    strain(s, k, p);
  }
}

/** What he does about the figure he has just read: his standing order, or a question when the water is high. */
function afterLevel(s: GameState, k: KeeperState, r: Report) {
  const standing = s.standing[k.id];
  if (standing && !standing.used && !r.skipped && r.at > standing.after && r.value >= standing.threshold) {
    standing.used = s.minute;
    if (s.water.gate >= standing.target)
      say(
        s,
        k.id,
        `That’s the mark you gave me${k.id === 'dai' ? '' : ', sir'}. The gate is ${turnWords(s.water.gate)} already.`,
        'answer',
      );
    else if (!k.pending)
      k.pending = { s: suggestion('gate'), job: 'gate', target: standing.target, manner: 'standing' };
    return;
  }
  if (s.askedForOrder || r.value < LIP || s.water.gate >= 4 || k.pending) return;
  s.askedForOrder = true;
  say(
    s,
    k.id,
    k.id === 'dai'
      ? 'It’s up to the spillway. I don’t touch the wheel without an order. Give me one.'
      : 'It’s up to the spillway, sir. Do you want the gate opened? I need an order.',
    'answer',
  );
}

/** Callum will turn the wheel past what his shoulder can take, and not say so. */
function strain(s: GameState, k: KeeperState, p: Person) {
  if (k.id !== 'callum' || k.strained) return;
  const dep = p.body.depletion ?? 0;
  if (dep < 0.1) return;
  if (hashUnit(s.seed, DRAW.strain, s.night, s.minute) < (dep - 0.08) * 3) {
    injure(p, { part: 'shoulder', severity: 0.35, healRatePerDay: 0.08 });
    k.strained = true;
    k.strainedTonight = true;
    say(s, 'callum', 'I’m fine, sir.', 'answer');
  }
}

/** What he notices at the dam, through HF attention: he mentions only what got through. */
function notice(s: GameState, k: KeeperState, p: Person) {
  if (!s.water.blocked || s.treeKnown) return;
  if (k.place !== 'gate' && k.place !== 'staff') return;
  const at = s.minute;
  const wx = weatherAt(s);
  const seen = perceive(p, [
    { at, channel: 'felt', kind: 'rain', salience: 0.3 + 0.4 * wx, summary: 'rain on my face' },
    { at, channel: 'heard', kind: 'wind', salience: 0.25 + 0.4 * wx, summary: 'the wind in the wires' },
    { at, channel: 'heard', kind: 'spill', salience: 0.35, summary: 'the water through the gate' },
    { at, channel: 'saw', kind: 'torch', salience: 0.2, summary: 'my torch flickering' },
    {
      at,
      channel: 'saw',
      kind: 'debris',
      salience: k.place === 'gate' ? 0.5 : 0.3,
      placeId: 'dam',
      summary: 'a tree across the trash screen',
      valence: -0.4,
    },
  ]);
  if (!seen.some((x) => x.kind === 'debris')) return;
  s.treeKnown = true;
  say(
    s,
    k.id,
    k.id === 'dai'
      ? 'There’s a tree on the debris screen. The gate is open, but less than half the water gets through. I can clear it, if you tell me to.'
      : 'Sir, there’s a whole tree on the debris screen! Hardly any water is getting through the gate! Shall I clear it?',
    'report',
  );
}

/** A reading: the truth, plus his error. Words from how he feels. */
function readGauge(s: GameState, who: KeeperId, gauge: Gauge, skipped: boolean): Report {
  const p = personOf(s, who);
  const w = s.water;
  const truth = gauge === 'level' ? w.level : weirOf(inflowOf(w));
  const estimate = skipped ? null : estimateRead(p, who, truth, weatherAt(s), gauge === 'level' ? 1 : 0.35);
  const prior = s.board[gauge];
  if (skipped && !prior) throw Error('No retained reading exists for a stale report');
  let value = estimate ? estimate.value : prior!.value;
  value = Math.max(0, gauge === 'level' ? Math.round(value * 10) / 10 : Math.round(value * 100) / 100);
  const wrote = skipped ? prior!.wrote : s.minute;
  const conf = estimate?.confidence ?? prior!.conf;
  const r: Report = {
    at: s.minute,
    wrote,
    who,
    gauge,
    value,
    truth: round3(truth),
    conf: round3(conf),
    clarity: round3(estimate?.clarity ?? prior!.clarity),
    cause: skipped ? 'skipped' : estimate!.cause,
    skipped,
  };
  s.reports.push(r);
  return r;
}

/** The figure reaches the board when the desk hears it. */
function deliver(s: GameState, r: Report, words: string, order?: Order | null) {
  if (s.radioOut) s.held.push(r);
  else s.board[r.gauge] = r;
  say(s, r.who, words, 'report', order);
}

/** The radio is back: the desk hears what it missed, in the order it was said, each with its own time. */
function deliverHeld(s: GameState) {
  for (const r of s.held) {
    r.late = true;
    if (r.at >= (s.board[r.gauge]?.at ?? -1)) s.board[r.gauge] = r;
  }
  s.held = [];
  const missed = s.unheard;
  s.unheard = [];
  for (const x of missed) say(s, x.who, `This is from ${clock(x.at)}. ${x.text}`, x.kind, x);
}

export function reportWords(_s: GameState, r: Report): string {
  const who = r.who as KeeperId;
  const fig = r.gauge === 'level' ? spoken(r.value) : spokenFine(r.value);
  const k = r.at + KEEPERS.indexOf(who) * 7;
  const lead =
    r.gauge === 'weir' ? (who === 'dai' ? 'This is the weir reading. ' : 'I read the weir board. ') : '';
  return `${lead}${hedge(who, r.conf, fig, k)}`;
}

export const clock = (m: number) => {
  const h = Math.floor((m % 1440) / 60);
  const mm = Math.floor(m % 60);
  return `${String(h).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
};

function endActivity(p: Person, status: Outcome['status'], at: number) {
  const a = p.activity as Activity;
  const out: Outcome = { affordanceId: a.affordanceId, action: a.action, status, at };
  if (a.affordanceId === 'stove') out.needs = { water: 0.15, food: 0.05 };
  finish(p, out);
}

/** The host has him do `aff`: she has already agreed to it on the phone. */
function hostAct(p: Person, aff: Affordance) {
  const rec = decide(p, [aff], {});
  if (rec.chosenAffordanceId === aff.id) begin(p, aff, rec);
}

function say(s: GameState, who: Said['who'], text: string, kind: Said['kind'], source?: object | null) {
  const line: Said = linked({ at: s.minute, who, text, kind }, source);
  if (s.radioOut && (who === 'dai' || who === 'callum')) {
    s.unheard.push(line);
    return;
  }
  s.said.push(line);
  if (s.said.length > 240) s.said.splice(0, s.said.length - 240);
}

// ---------- dawn ----------

/** What one keeper lived through tonight, as far as his parting words depend on it. */
export interface NightFacts {
  id: KeeperId;
  night: number;
  overtopped: boolean;
  /** Water went over the spillway lip. */
  spilled: boolean;
  mill: Dawn['mill'];
  /** The desk sent the warden to Mill Lane. */
  warned: boolean;
  /** The desk had the gate at two turns or more for an hour, well before the storm's peak. */
  openedEarly: boolean;
  /** He fell asleep on watch without being told to rest. */
  dozed: boolean;
  /** He took a nap because the desk asked him to. */
  sentToSleep: boolean;
  /** The desk left him a standing order. */
  otherContact: boolean;
  asked: number;
  insisted: number;
  complied: number;
  refused: number;
  turns: number;
  trustGained: number;
}

/**
 * The one thing he says about the desk at first light. The gravest event of the night comes first, so he never
 * praises a night that went wrong, and each line needs the fact it names.
 */
export function aboutYou(f: NightFacts): string {
  const dai = f.id === 'dai';
  if (f.overtopped)
    return dai
      ? 'Water came over the dam. I have worked here for thirty years, and water came over the dam.'
      : 'I’m sorry, sir. I didn’t expect the water to come over the dam. Nobody told me.';
  const turn = (xs: [string, string]) => xs[f.night % 2] as string;
  if (f.mill === 'flooded' && f.warned)
    return dai
      ? 'There is water in Mill Lane this morning. The warden knocked, and it did not help them.'
      : 'The warden knocked, sir, and the water still came in on them.';
  if (f.mill === 'flooded')
    return dai
      ? turn([
          'The dam held. Mill Lane did not stay dry, and nobody warned them in time. I keep thinking about that.',
          'There is water in Mill Lane this morning. They should have heard from us first.',
        ])
      : turn([
          'Mill Lane flooded, sir. Nobody told them in time.',
          'There’s water in the lane this morning, sir. I wish we had warned them sooner.',
        ]);
  if (f.mill === 'saved')
    return dai
      ? 'The lane flooded, but you had them warned in time. That is worth something.'
      : 'You warned the lane in time, sir. They got their things upstairs.';
  // He gave way against his own judgement at least once.
  if (f.insisted >= 2 && f.complied >= 1)
    return dai
      ? `You insisted ${f.insisted} times. I don’t forget that.`
      : 'I did what you said, sir, even when I wasn’t sure.';
  if (f.insisted === 1 && f.complied >= 1)
    return dai ? 'You insisted once. Once is enough.' : 'You had to insist, sir. I’m sorry.';
  // Drawing her down before the storm is the whole job, and a keeper says so.
  if (f.openedEarly && f.spilled)
    return dai
      ? 'You had the gate open early. The water still went over the spillway lip. It was that kind of night.'
      : 'We opened early, sir, and the water still reached the spillway.';
  if (f.openedEarly)
    return dai
      ? turn([
          'You opened early, and the river had time to carry it away. Good.',
          'You had the gate open before the worst of the rain. That’s the job. Morgan did that.',
        ])
      : turn([
          'The gate was open before the rain came, sir. I think I see why now.',
          'Mr Pugh said opening early was right, sir. He said it to me, not to you.',
        ]);
  if (f.dozed)
    return dai
      ? turn([
          'I fell asleep on watch. Write it down. I won’t argue.',
          'I closed my eyes, and time went by. A man on watch should not do that.',
        ])
      : turn([
          'I fell asleep, sir. I’m sorry. I only sat down for a minute.',
          'I was asleep when I should have been awake, sir. I know it.',
        ]);
  if (f.sentToSleep)
    return dai
      ? 'You sent me to sleep on watch. Nobody did that in thirty years.'
      : 'Thank you for the sleep, sir. I didn’t say, but I needed it.';
  // He agreed each time, but he heard every one of them as an order.
  if (f.insisted >= 2 && dai) return `You insisted ${f.insisted} times. I don’t forget that.`;
  if (f.asked === 0 && !f.otherContact)
    return dai
      ? 'You were quiet on the radio tonight. Were you even there?'
      : 'You didn’t need me tonight, sir?';
  if (f.asked > 14)
    return dai
      ? 'You had me walk up and down those steps all night.'
      : 'I did a lot of walking tonight, sir. It’s fine. It’s fine.';
  if (f.insisted === 0 && f.asked > 0) {
    if (f.refused >= 1)
      return dai
        ? 'I said no to you tonight. You accepted it. That was good.'
        : 'I’m sorry I couldn’t do it earlier.';
    if (f.trustGained > 0.01)
      return dai
        ? 'You asked me properly. Not many people do.'
        : 'You listen, sir. The people at my last workplace didn’t listen.';
  }
  if (dai) return turn(['It was a long night. You were there for it.', 'The old dam held. It usually does.']);
  return f.night % 2 && f.turns > 0
    ? 'I think I’m learning how to use the wheel.'
    : 'I wish you a good night, sir. I mean, a good morning.';
}

function nightFacts(
  s: GameState,
  k: KeeperState,
  night: Pick<NightFacts, 'overtopped' | 'spilled' | 'mill'>,
): NightFacts {
  const from = watchFrom(s.night);
  const early = s.series.filter(
    (x) => x.m >= from && x.m - from < planOf(s).storm.peakAt - 120 && x.gate >= 2,
  );
  const tonight = s.inputs.slice(0, s.applied).filter((i) => i.at >= from);
  return {
    ...night,
    id: k.id,
    night: s.night,
    // The series has one point every five minutes.
    openedEarly: early.length >= 12,
    dozed: k.dozes.length > 0,
    sentToSleep: k.orderedNap === true,
    warned: s.warnedAt !== null,
    otherContact: tonight.some((i) => i.kind === 'standing' && i.keeper === k.id),
    asked: k.night.asked,
    insisted: k.night.insisted,
    complied: k.night.complied,
    refused: k.night.refused,
    turns: k.night.turns,
    trustGained: trustOf(personOf(s, k.id)) - k.trustAtOpen,
  };
}

/** Minutes of warning that Mill Lane needs. After one false alarm they are slow; after two they stay in bed. */
const NEEDS: Record<Heed, number> = { 'at once': 25, slowly: 60, no: Number.POSITIVE_INFINITY };

function houseFate(firstAt: number | null, warnedAt: number | null, heed: Heed): 'dry' | 'saved' | 'flooded' {
  if (firstAt === null) return 'dry';
  return warnedAt !== null && warnedAt <= firstAt - NEEDS[heed] ? 'saved' : 'flooded';
}

/** How far out a report may be before the morning page lists it as wrong. */
export function wrongBy(r: Pick<Report, 'gauge' | 'value' | 'truth'>): boolean {
  const off = Math.abs(r.value - r.truth);
  return r.gauge === 'level' ? off >= 0.2 : r.gauge === 'weir' ? off >= 0.06 : off >= 1;
}

function closeNight(s: GameState, overtopped: boolean) {
  const night = s.night;
  // A walk to the steps that the morning cut short is over. Left open, it would keep her from her meals for days.
  for (const p of s.people)
    if (!s.keepers.some((k) => k.id === p.id) && p.activity) endActivity(p, 'interrupted', s.minute);
  s.nerys.ringing = null;
  for (const k of s.keepers) {
    const p = personOf(s, k.id);
    if (k.on && p.activity) endActivity(p, 'interrupted', s.minute);
    k.job = null;
    k.pending = null;
    k.deferred = null;
    k.owed = null;
  }
  s.radioOut = false;
  deliverHeld(s);
  const series = s.series;
  const maxLevel = Math.max(...series.map((x) => x.level), s.water.level);
  const maxBridge = Math.max(...series.map((x) => x.bridge));
  const heed: Heed = s.distrust === 0 ? 'at once' : s.distrust === 1 ? 'slowly' : 'no';
  const mill = houseFate(s.firstMillAt, s.warnedAt, heed);
  const square = houseFate(s.firstSquareAt, s.warnedAt, heed);
  const dry = s.firstMillAt === null && !overtopped;
  const falseAlarm = s.warnedAt !== null && dry && stepOf(maxBridge) < 4;
  const closeCall = s.warnedAt !== null && dry && !falseAlarm;
  if (falseAlarm) {
    s.falseAlarms += 1;
    s.distrust = Math.min(2, s.distrust + 1);
  } else if (s.firstMillAt !== null) s.distrust = 0;
  const misses: Miss[] = [];
  for (const r of s.reports) {
    if (r.gauge === 'gate' || !wrongBy(r)) continue;
    // Caught: you asked for that gauge again within twenty minutes, or lightning showed you the wall.
    const again = s.inputs.some(
      (i) =>
        (r.gauge === 'bridge' ? i.kind === 'ring' : i.kind === 'ask' && i.job === r.gauge) &&
        i.at > r.at &&
        i.at <= r.at + 20,
    );
    const flash = r.gauge === 'level' && s.flashes.some((f) => f.at > r.at && f.at <= r.at + 20);
    misses.push({
      at: r.at,
      who: r.who,
      gauge: r.gauge,
      said: r.value,
      truth: r.truth,
      cause: r.cause,
      caught: again || flash || r.doubted === true,
    });
  }
  for (const k of s.keepers) {
    const p = personOf(s, k.id);
    if (!readDoze(p)?.asleep) continue;
    tick(p, s.minute);
    wake(p, 'handover-alarm', 'The day keeper calls at the hut for the handover.');
    const span = k.dozes.at(-1);
    if (span) span.to = Math.min(s.minute, p.now);
  }
  // End at the actual reached source frontier. Daytime is a separate input.
  tick(s.people[0]!, s.minute);
  s.dawns.push({
    doubts: s.reports
      .filter((r) => r.doubted)
      .map((r) => ({
        at: r.at,
        who: r.who,
        gauge: r.gauge,
        value: r.value,
        truth: r.truth,
        wrong: wrongBy(r),
      })),
    night,
    series,
    reports: s.reports,
    flashes: s.flashes,
    mill,
    square,
    warnedAt: s.warnedAt,
    falseAlarm,
    closeCall,
    heed,
    phoneOff: s.nerys.phoneOff,
    overtopped,
    spilled: maxLevel > LIP,
    maxLevel: round3(maxLevel),
    maxBridge: round3(maxBridge),
    misses,
    dozes: s.keepers.flatMap((k) => k.dozes.map((d) => ({ who: k.id, from: d.from, to: d.to }))),
    strain: s.keepers.filter((k) => k.strainedTonight).map((k) => k.id),
    lines: s.keepers
      .filter((k) => k.on)
      .map((k) => ({
        id: k.id,
        aboutYou: aboutYou(nightFacts(s, k, { overtopped, spilled: maxLevel > LIP, mill })),
      })),
  });
  s.phase = overtopped || night >= NIGHTS ? 'end' : 'dawn';
}

export const levelCrest = CREST;

// ---------- save, export, replay ----------

export interface Export {
  game: string;
  framework: string;
  seed: number;
  inputs: Input[];
  state: GameState;
}

export function exportRun(s: GameState, framework: string): Export {
  return { game: GAME_VERSION, framework, seed: s.seed, inputs: s.inputs, state: savedState(s) };
}

/**
 * The state a save, a download and a lab record keep. It leaves out the person engine's own history, which made up
 * 97 percent of a late save (6 million characters on night 11, more than a browser's local storage holds). Opening
 * a run rebuilds that history from the seed and the inputs, and compares the result with this state.
 */
export function savedState(s: GameState): GameState {
  const detached = displayArchive(s);
  if (detached) return structuredClone(detached);
  return {
    ...structuredClone({ ...s, people: [] }),
    hf: archiveWatch(s.people[0]!, false),
  } as unknown as GameState;
}

/** A complete copy that can go on being played: only the owner of the live run can make one. */
export function cloneState(s: GameState): GameState {
  return { ...structuredClone({ ...s, people: [] }), hf: archiveWatch(s.people[0]!) } as unknown as GameState;
}
export function restoreState(json: GameState): GameState {
  const raw = json as GameState & { hf: WatchArchive };
  const restored = restoreWatch(raw.hf);
  const { hf: _archive, ...host } = structuredClone(raw);
  return { ...host, people: restored.people };
}

/** Rebuild a run from its seed and input log, stepping watch minutes until `until` (or the last input). */
export function replay(
  seed: number,
  inputs: readonly Input[],
  until?: number,
  chapter?: Chapter,
  applied?: number,
): GameState {
  if (
    applied !== undefined &&
    (!Number.isInteger(applied) ||
      applied < 0 ||
      applied > inputs.length ||
      until === undefined ||
      !Number.isInteger(until))
  )
    throw new Error('Invalid replay frontier.');
  return carryOn(newGame(seed, chapter), inputs, until, applied);
}

/** Goes on from a live run with the inputs that came after it. */
export function carryOn(s: GameState, inputs: readonly Input[], until?: number, applied?: number): GameState {
  let previous = s.minute;
  for (const inp of inputs) {
    if (applied !== undefined && (!Number.isInteger(inp.at) || inp.at < previous || inp.at > until!))
      throw new Error('Invalid replay input time.');
    previous = inp.at;
    while (s.phase === 'watch' && s.minute < inp.at) step(s);
    s.inputs.push(inp);
    if (s.phase !== 'watch') applyPending(s);
  }
  if (until !== undefined) while (s.phase === 'watch' && s.minute < until) step(s);
  if (applied !== undefined && (s.applied !== applied || s.minute !== until))
    throw new Error('The requested replay frontier is not reachable.');
  return s;
}

/** A compact fingerprint of everything that matters, for replay checks. */
export function fingerprint(s: GameState): string {
  return JSON.stringify({
    night: s.night,
    phase: s.phase,
    minute: s.minute,
    water: [round3(s.water.level), s.water.gate, round3(s.water.wet)],
    reports: s.reports.map((r) => [r.at, r.who, r.gauge, r.value]),
    dawns: s.dawns.map((d) => [d.night, d.mill, d.square, d.maxLevel, d.misses.length, d.lines]),
    people: s.people.map((p) => [p.id, p.trace.length, p.now, trustOf(p)]),
  });
}

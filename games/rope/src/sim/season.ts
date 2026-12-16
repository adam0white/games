/**
 * The season: the same five people across three climbs. Trust, grudges, memories and injuries carry over because
 * the HF people do: between climbs they live a few days in the valley (sleep, meals, rest, each other's company),
 * stepped through the same HF decide/begin/finish loop. SCOPE: the valley is offers only, no places or events; a
 * season ends after the last mountain or when the party can no longer climb. Not modelled: jobs, families, travel.
 */
import type { PersonAuthoring } from '@adam0white/human-framework';
import { canonicalPersona, lifeAdmission } from '@adam0white/lab-client';
import {
  type ClimbState,
  hurtLevel,
  hurtNow,
  makeWorld,
  type NarrationVersion,
  readSaved,
  replay,
  replayFrames,
  snapshot,
  startClimb,
} from './climb.ts';
import { interruptActivity } from './commands.ts';
import { atOrOn, type Branch, type Facts, factsOf } from './debrief.ts';
import { type Memory, remembers, type YourDay, yourDay } from './evening.ts';
import { type Affordance, forgetPast, type Person, packState, stepPeople } from './hf4.ts';
import { SEASON } from './mountain.ts';
import { createParty, MEMBERS } from './party.ts';
import { admitClimber, type Chapter, checkChapter } from './passport.ts';

export interface ClimbSummary {
  climbNo: number;
  mountain: string;
  facts: Facts;
  you: YourDay;
  /** What each of the five will remember of it. */
  remembered: Memory[];
  /** Who went home still hurt. */
  unhealed: string[];
  branch: Branch | null;
  /** Story and person lines kept for the season's notebook. */
  notes: string[];
}

/** All a rebuild needs of a finished climb: what the player did and when it ended. Not a second copy of its state. */
export interface PastClimb {
  inputs: ClimbState['inputs'];
  until: number;
  branch: Branch | null;
  /** The lines of the story the player saw on that climb. Without it the notebook keeps them all. */
  told?: string[];
}

export interface SeasonState {
  v: 1;
  seed: number;
  climbNo: number;
  people: Person[];
  history: ClimbSummary[];
  /** The climb under way: its start (the replay substrate) and its live state. */
  start: string | null;
  over: boolean;
  chapter?: Chapter;
  past?: PastClimb[];
}

/** First climb day of a season; each climb is four days after the last. */
export const FIRST_DAY = 3;
export const DAYS_BETWEEN = 4;

export const dayOfClimb = (climbNo: number): number => FIRST_DAY + DAYS_BETWEEN * (climbNo - 1);

export function openingParty(seed: number): PersonAuthoring[] {
  return createParty(seed, dayOfClimb(1) * 1440 + (SEASON[0]?.startMinuteOfDay ?? 300));
}
export function newSeason(seed: number, chapter?: Chapter): { season: SeasonState; climb: ClimbState } {
  const day = dayOfClimb(1);
  if (chapter) {
    checkChapter(chapter);
    const expected = Object.fromEntries(openingParty(seed).map((p) => [p.id, p]));
    for (const input of chapter.inputs) {
      const id = input.castId.split('.')[2] ?? '';
      const opening = expected[id];
      if (!opening) throw new Error('This person does not belong in the starting party.');
      expected[id] = admitClimber(input, opening);
    }
    if (canonicalPersona(expected) !== canonicalPersona(chapter.initial))
      throw new Error('The starting party does not match the accepted history records.');
  }
  const people = chapter
    ? MEMBERS.map((m) => {
        const p = chapter.initial[m.id];
        if (!p) throw new Error('The starting party is incomplete.');
        return structuredClone(p);
      })
    : openingParty(seed);
  const climb = startClimb(seed, day, people, SEASON[0]?.id ?? 'hollin', 1);
  for (const preparation of chapter?.preparations ?? []) {
    const life = lifeAdmission(preparation, 'rope');
    const id = preparation.parent.castId.split('.')[2]!;
    const member = climb.members.find((m) => m.id === id)!;
    const name = MEMBERS.find((m) => m.id === id)!.name;
    const routine =
      life.life.work === 'free-time'
        ? 'left time free'
        : life.life.work === 'local-help'
          ? 'set aside time for local help'
          : 'kept time for their own routine';
    const place =
      life.life.place === 'home'
        ? 'home'
        : life.life.place === 'local-workplace'
          ? 'their local workplace'
          : 'the public garden';
    if (!life.availableForExtraWork) member.idleUntil = climb.minute + (life.startsAtHome ? 8 : 4);
    climb.journal.push({
      at: climb.minute,
      who: id,
      text: `${name} is assigned to ${life.assignment} and ${routine}; their last local stop was ${place}.${life.contacts.length ? ` They read public work notes from ${life.contacts.join(', ')}.` : ''} ${life.availableForExtraWork ? 'They have time to help with preparations.' : 'They have preparations to make at the hut.'}`,
      story: true,
    });
  }
  const season: SeasonState = {
    v: 1,
    seed,
    climbNo: 1,
    people: [],
    history: [],
    start: packState(climb),
    over: false,
    ...(chapter ? { chapter: structuredClone(chapter) } : {}),
  };
  return { season, climb };
}

/** The lines people have said on earlier evenings of this season. */
export const saidBefore = (season: SeasonState): string[] =>
  season.history.flatMap((day) => day.remembered.map((x) => x.text));

/** The day's lines of the story, or those of them the player saw. */
export function scenesOf(played: ClimbState, told?: string[]): string[] {
  return played.journal
    .filter((j) => j.scene && !j.before && (!told || told.includes(j.text)))
    .map((j) => j.text);
}

/** Close a played climb into the season, then live the valley days and start the next climb (or end). */
export function nextClimb(season: SeasonState, played: ClimbState, branch: Branch | null): ClimbState | null {
  const frames = nextClimbFrames(season, played, branch);
  let result = frames.next();
  while (!result.done) result = frames.next();
  return result.value;
}
/** Explicit paused transition; callers may yield rendering between each public HF call. */
export function* nextClimbFrames(
  season: SeasonState,
  played: ClimbState,
  branch: Branch | null,
  told?: string[],
): Generator<number | undefined, ClimbState | null, void> {
  season.past ??= [];
  season.past.push({
    inputs: structuredClone(played.inputs),
    until: played.minute,
    branch,
    ...(told ? { told: [...told] } : {}),
  });
  season.history.push({
    climbNo: played.climbNo,
    mountain: played.mountain,
    facts: factsOf(played),
    you: yourDay(played),
    remembered: remembers(played, factsOf(played), saidBefore(season)),
    unhealed: hurtNow(played),
    branch,
    notes: scenesOf(played, told),
  });
  const next = SEASON[played.climbNo];
  if (!next) {
    season.over = true;
    season.people = played.people;
    season.start = null;
    return null;
  }
  const day = dayOfClimb(played.climbNo + 1);
  yield* valleyFrames(played, day * 1440 + next.startMinuteOfDay);
  season.climbNo = played.climbNo + 1;
  const climb = startClimb(season.seed, day, undefined, next.id, season.climbNo, played);
  if (played.fieldRules) climb.fieldRules = { ...played.fieldRules };
  aftermath(climb, season.history.at(-1)?.facts ?? {});
  yield climb.minute;
  season.start = packState(climb);
  season.people = [];
  return climb;
}

/** The next climb recalls recorded physical events. Current condition is unavailable. */
export function aftermath(climb: ClimbState, facts: Facts): void {
  const at = climb.minute;
  const add = (text: string, who?: string) =>
    climb.journal.splice(1, 0, { at, text, story: true, scene: true, before: true, ...(who ? { who } : {}) });
  const lines: [string, string | undefined][] = [];
  // Back after dark is back. Only someone who never came down spent the night out.
  const out = MEMBERS.filter((m) => facts[m.id] && !facts[m.id]?.stayed && facts[m.id]?.homeAt === null);
  if (out.length)
    lines.push([
      `After the last climb, ${out
        .map((m) => m.name)
        .join(', ')
        .replace(
          /, ([^,]*)$/,
          ' and $1',
        )} stayed on the mountain overnight. The hut warden's party brought ${out.length > 1 ? 'them' : out[0]?.they === 'she' ? 'her' : 'him'} down at first light.`,
      undefined,
    ]);
  const unhealed = hurtNow(climb);
  for (const p of climb.people) {
    const m = MEMBERS.find((x) => x.id === p.id);
    if (!m) continue;
    const f = facts[m.id];
    if (f && (hurtLevel(f.hurt) === 'hurt' || hurtLevel(f.hurt) === 'badly'))
      lines.push([
        `${m.name} was hurt on the last climb, ${f.hurtWhere ? atOrOn(climb, f.hurtWhere) : 'somewhere on the mountain'}.${unhealed.includes(m.id) ? ` The injury had not healed. ${m.they === 'she' ? 'She' : 'He'} would be slower today.` : ' The injury had healed.'}`,
        m.id,
      ]);
  }
  for (const [t, w] of lines.reverse()) add(t, w);
}

const SLEEP: Affordance = {
  id: 'sleep',
  action: 'sleep',
  label: 'sleep',
  duration: 480,
  effort: 0,
  mode: 'sleep',
  advertises: { sleep: 1 },
};
const BED = 20 * 60 + 30;
/** Nobody starts a night's sleep after this. Whoever is asleep sleeps on. */
const LATEST = 3 * 60;
/** Before a climb: to bed an hour earlier, and up an hour before leaving, with time to eat. */
const EARLY = 60;

type Hours = 'day' | 'night' | 'morning';
/**
 * The days between two climbs, cut where what people can do changes. Sleep is offered from an evening into the night
 * and at no other hour. Offered all day, it was taken twice a day, and people were still in bed when a climb began.
 * The last hour is for getting ready.
 */
export function valleyHours(from: number, leave: number): { until: number; hours: Hours }[] {
  const out: { until: number; hours: Hours }[] = [];
  const up = leave - EARLY;
  for (let day = Math.floor(from / 1440) * 1440; day < up; day += 1440) {
    // After a rescue that ended at 02:00, two hours to get to bed.
    const late = from - day < LATEST ? from + 120 : 0;
    const latest = Math.max(day + LATEST, late);
    const bed = day + BED - (day + 1440 > up - BED ? EARLY : 0);
    if (latest > from && latest < up) out.push({ until: latest, hours: 'night' });
    if (bed > from && bed < up) out.push({ until: bed, hours: 'day' });
  }
  if (up > from) out.push({ until: up, hours: 'night' });
  out.push({ until: leave, hours: 'morning' });
  return out;
}

const VALLEY: Affordance[] = [
  {
    id: 'meal',
    action: 'eat',
    label: 'eat a meal',
    duration: 40,
    effort: 0.05,
    advertises: { food: 0.8, water: 0.4 },
  },
  {
    id: 'rest',
    action: 'rest',
    label: 'rest',
    duration: 90,
    effort: 0.02,
    advertises: { rest: 0.4, leisure: 0.2 },
  },
  {
    id: 'walk',
    action: 'walk',
    label: 'walk by the river',
    duration: 60,
    effort: 0.3,
    advertises: { leisure: 0.3, meaning: 0.05 },
  },
  {
    id: 'relieve',
    action: 'relieve',
    label: 'wash',
    duration: 15,
    effort: 0.05,
    advertises: { relief: 0.9 },
  },
];

/** Live the days between climbs: each person decides among the valley's offers until `to`. */
export function valley(state: ClimbState, to: number): void {
  const frames = valleyFrames(state, to);
  let result = frames.next();
  while (!result.done) result = frames.next();
}
/** Yields the minute reached after each public HF call. */
export function* valleyFrames(state: ClimbState, to: number): Generator<number, void, void> {
  state.hfMode = 'valley';
  for (const p of state.people) interruptActivity(state, p, 'the climb ended; return to the valley');
  let hours: Hours = 'day';
  let forgot = state.minute;
  const world = (s: ClimbState) => ({
    ...makeWorld(s),
    affordancesFor: (p: Person): Affordance[] =>
      hours === 'morning'
        ? VALLEY.filter((o) => o.action === 'relieve' || o.action === 'eat')
        : [
            ...(hours === 'night' ? [SLEEP] : []),
            ...VALLEY,
            ...MEMBERS.filter((m) => m.id !== p.id).map((m) => ({
              id: `talk:${m.id}`,
              action: 'talk',
              label: `talk with ${m.name}`,
              targetId: m.id,
              with: [m.id],
              placeId: 'valley',
              duration: 60,
              effort: 0.05,
              advertises: { belonging: 0.4, leisure: 0.15 },
              tags: ['social'],
            })),
          ],
    beginOptions: () => true,
    resolve: (
      _p: Person,
      a: import('./hf4.ts').Activity,
      reason: 'ended' | 'interrupted',
    ): import('./hf4.ts').Outcome => ({
      affordanceId: a.affordanceId,
      action: a.action,
      targetId: a.targetId,
      status: reason === 'ended' ? 'completed' : 'interrupted',
      at: s.minute,
      ...(reason === 'ended' && a.action === 'eat' ? { needs: { food: 0.8, water: 0.4 } } : {}),
      ...(reason === 'ended' && a.action === 'relieve' ? { voidedBladder: true } : {}),
    }),
    converse: () => ({ placeId: 'valley' }),
  });
  // The public Run advances every bodily/agenda owner across the actual valley interval.
  for (const stage of valleyHours(state.minute, to)) {
    hours = stage.hours;
    // Somebody knocks on every door before a climb, and stops the talk by the stove.
    if (hours === 'morning')
      for (const p of state.people) if (p.activity) interruptActivity(state, p, 'woken to climb');
    const days = stepPeople(state, world, stage.until, {}, undefined, 30);
    while (!days.next().done) {
      // As on the mountain: the engine's record of what is already lived goes, or four days of it pile up. The steps
      // here are 30 minutes from wherever the climb ended, so they seldom meet a full hour.
      if (state.minute - forgot >= 60) {
        forgetPast(state);
        forgot = state.minute;
      }
      yield state.minute;
    }
    state.minute = stage.until;
    delete state.hfPhase;
  }
  delete state.hfMode;
}

/** Where a rebuild has got to: which climb, and whether it is the climb itself or the valley days after it. */
export interface RebuildProgress {
  climbNo: number;
  valley: boolean;
  minute: number;
}

/**
 * Live the season again from its seed, up to the start of the current climb. Each climb and each valley interval
 * runs once, and the next starts from the live result. Restoring text by playing it again would execute every
 * earlier climb again.
 */
export function* seasonFrames(
  seed: number,
  chapter: Chapter | undefined,
  past: PastClimb[],
): Generator<RebuildProgress, { season: SeasonState; climb: ClimbState }, void> {
  if (
    !Array.isArray(past) ||
    past.length > 2 ||
    past.some((entry) => !Array.isArray(entry?.inputs) || !Number.isSafeInteger(entry.until))
  )
    throw new Error('This saved history contains an unsupported sequence of earlier climbs.');
  const opening = newSeason(seed, chapter);
  const season = opening.season;
  let climb = opening.climb;
  for (const entry of past) {
    const climbNo = climb.climbNo;
    const replaying = replayFrames(climb, entry.inputs, entry.until);
    let minute = replaying.next();
    for (; !minute.done; minute = replaying.next()) yield { climbNo, valley: false, minute: minute.value };
    const played = minute.value;
    if (!played.over || played.minute !== entry.until)
      throw new Error('An earlier climb does not replay to its saved outcome.');
    const days = nextClimbFrames(season, played, entry.branch, entry.told);
    let day = days.next();
    for (; !day.done; day = days.next()) yield { climbNo, valley: true, minute: day.value ?? played.minute };
    if (!day.value) throw new Error('The season has ended, so there is no next climb.');
    climb = day.value;
  }
  return { season, climb };
}

const checkStart = (season: SeasonState, start: string): void => {
  if (season.start !== start)
    throw new Error('This climb’s starting state does not match the accepted people and earlier climbs.');
};

/** The saved season and its current climb, rebuilt and checked byte for byte against the saved state. */
export function* rebuildFrames(
  seed: number,
  chapter: Chapter | undefined,
  past: PastClimb[],
  start: string,
  inputs: ClimbState['inputs'],
  state: string,
): Generator<RebuildProgress, { season: SeasonState; climb: ClimbState }, void> {
  const { season, climb } = yield* seasonFrames(seed, chapter, past);
  if (start) checkStart(season, start);
  const saved = readSaved(state);
  if (saved.minute < climb.minute || saved.minute > climb.minute + 10080)
    throw new Error('Unsupported replay boundary.');
  const replaying = replayFrames(climb, inputs, saved.minute, undefined, saved.hfPhase);
  let minute = replaying.next();
  for (; !minute.done; minute = replaying.next())
    yield { climbNo: climb.climbNo, valley: false, minute: minute.value };
  if (snapshot(minute.value) !== state)
    throw new Error('This saved season does not replay exactly. Keep it and start fresh.');
  return { season, climb: minute.value };
}

/** Playtest export (AGENTS.md): seed, start state, input log and final state replay the player's climb. */
export interface PlaytestExport {
  game: 'rope';
  v: 3;
  engine: string;
  seed: number;
  climbNo: number;
  /** Day of the season, 1-based (the simulation's own day counter starts at FIRST_DAY). */
  seasonDay: number;
  mountain: string;
  start: string;
  inputs: ClimbState['inputs'];
  state: string;
  chapter?: Chapter;
  past?: PastClimb[];
}

export function exportClimb(
  start: string,
  s: ClimbState,
  engine: string,
  chapter?: Chapter,
  past?: PastClimb[],
): PlaytestExport {
  return {
    game: 'rope',
    v: 3,
    engine,
    seed: s.seed,
    climbNo: s.climbNo,
    seasonDay: s.day - FIRST_DAY + 1,
    mountain: s.mountain,
    // A run copy is large and trusted, so it stays in this browser's save. The seed and inputs give the start again.
    start: start.includes('"hfCopy":') ? '' : start,
    inputs: s.inputs,
    state: snapshot(s),
    ...(chapter ? { chapter: structuredClone(chapter) } : {}),
    ...(past ? { past: structuredClone(past) } : {}),
  };
}

/** The play log for the lab: what the player did, not a copy of everyone's state. The seed replays the rest. */
export function tapeOf(season: SeasonState, s: ClimbState, engine: string) {
  return {
    game: 'rope' as const,
    v: 3 as const,
    tape: true as const,
    engine,
    seed: s.seed,
    climbNo: s.climbNo,
    seasonDay: s.day - FIRST_DAY + 1,
    mountain: s.mountain,
    minute: s.minute,
    over: s.over,
    inputs: structuredClone(s.inputs),
    past: structuredClone(season.past ?? []),
    results: season.history.map(({ climbNo, facts }) => ({ climbNo, facts: structuredClone(facts) })),
  };
}

/** Reconstruct the exact current Run, host phase and input tape. Older save formats refuse. */
export function replayExport(e: PlaytestExport): ClimbState {
  const saved = readSaved(e.state);
  const narration: NarrationVersion | undefined = undefined;
  let start = e.start;
  if (!start) {
    const frames = seasonFrames(e.seed, e.chapter, e.past ?? []);
    let frame = frames.next();
    while (!frame.done) frame = frames.next();
    start = frame.value.season.start!;
  }
  const reconstructed = replay(start, e.inputs, saved.minute, narration, saved.hfPhase);
  if (snapshot(reconstructed) !== e.state)
    throw new Error(
      'This saved climb uses different narration or rules. Keep its export and start a fresh climb.',
    );
  return reconstructed;
}

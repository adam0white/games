/**
 * A run: the state plus the Keeper's input log, stamped by sim minute. Inputs apply between minutes, so the
 * same seed and log give the same run whatever the real-time pacing was. The playtest export is the seed, the
 * log and the end state; `replay` rebuilds the end state from seed and log and is pinned by `run.test.ts`.
 * The full state holds every person's memory and is megabytes long, so the export's `end` is a summary (`RunSummary`)
 * with one hash. `ruleHash` covers the rule state only (`ruleState`: what the rules decide, without the words they
 * are told in), and a replay on a later build of the same scenario must match it (watch.md, Export provenance and
 * hash policy).
 */

import type { CastChapter } from '../../shared/cast-chapter.ts';
import { FRAMEWORK_PACKAGE_VERSION, stableStringify } from '../../shared/playtest.ts';
import { actorRuntime, adoptRuntime, observerCues, type SimEvent, saveActors } from './actor.ts';
import { readCapacities } from './actor-effects.ts';
import { ALL_POST_IDS, DAY, WINTER_RULES } from './config.ts';
import { WATCH_OLD_SAVE, WatchActors } from './hf4.ts';
import { ownsWarningCast, validateLocalWarningState, validLocalWarningInput } from './local-warning.ts';
import { applyInput, canPass, clockRuns, type Input, newGame, passDay, stepMinute } from './night.ts';
import { WATCH_SCENARIO_VERSION } from './rules.ts';
import type { WatchState } from './state.ts';
import { installActorViews } from './state.ts';

export { WATCH_SCENARIO_VERSION };

const keeperImpression = (s: WatchState, id: string) => ({
  targetId: id,
  cues: observerCues(s, 'keeper', id),
});

/** A person as the export shows them: enough to read a run, not to resume it. */
export interface PersonSummary {
  id: string;
  now: number;
  activity: string | null;
  needs: Record<string, number>;
  health: number;
  injuries: { part: string; severity: number; bleeding?: number }[];
  capacities: Record<string, number>;
  fear: { targetId?: string; intensity: number }[];
  stress: number | null;
  inBreak: string | null;
  downed: boolean;
  trustInKeeper: number | null;
  ties: { otherId: string; affection: number; trust: number }[];
}

export interface EndState extends Omit<WatchState, 'community' | 'keeper' | 'percepts' | 'refugeDeparture'> {
  refugeDeparture?: Omit<NonNullable<WatchState['refugeDeparture']>, 'archive'> & { sourceHash: string };
  people: PersonSummary[];
  /** What the Keeper believes of each watcher (cue, value, confidence). */
  keeperImpressions: ReturnType<typeof keeperImpression>[];
  /** FNV-1a of `ruleState`: a replay of the same scenario must reproduce it, on any build. */
  ruleHash: string;
  /** FNV-1a of the full state JSON, words included: equal only on the build that made the export (advisory). */
  fullHash: string;
}

/**
 * The rule state: what the rules decided, with nothing that is only told in words, so a change of wording leaves it
 * alone and a change of rules does not (watch.md, Export provenance and hash policy). Kept: the clock and phase; the three RNG streams; grain and the
 * year's grain; the winter's plan without its words (length, lead, twist, peak, the question's kind and people and
 * whether it was met); the night's plan (lead, warned stretches, waves, spawns) and threats on the wall; postings,
 * presses and places; the lantern, rope and bell; commands and asks by target and end; the village's people (ids,
 * homes, usual posts, status, limp, parents), marks, Gate keeper and heir, pairings by who, with whom and until when,
 * expecting mothers and newborns; the night history; moments by kind, person, minute and choice; each person's
 * summary (`PersonSummary`) and the Keeper's impressions. Left out: the chronicle, alerts, dawn and day pages, the
 * scout's words, notes, last voices, cards and the fair's offers (their texts), talks, volumes and leaves, and the
 * pacing (`slowUntil`).
 */
export function ruleState(s: WatchState, people = summarise(installActorViews(s))): unknown {
  installActorViews(s);
  const w = s.winter;
  return {
    minute: s.minute,
    phase: s.phase,
    night: s.night,
    year: s.year,
    winterNight: s.winterNight,
    nightStart: s.nightStart,
    rng: s.rng,
    world: s.world.rng,
    grain: s.grain,
    yearGrain: s.yearGrain,
    winter: {
      nights: w.nights,
      lead: w.lead,
      twist: w.twist,
      peak: w.peak,
      question: w.question
        ? { kind: w.question.kind, who: w.question.who, who2: w.question.who2, met: w.question.met }
        : null,
    },
    ...(s.refugeVisit ? { refugeVisit: s.refugeVisit } : {}),
    ...(s.refugeDeparture
      ? {
          refugeDeparture: {
            portable: s.refugeDeparture.portable,
            watchCare: s.refugeDeparture.watchCare,
            sourceHash: s.refugeDeparture.archive.hashes.full,
          },
        }
      : {}),
    ...(s.warrenCareReturn ? { warrenCareReturn: s.warrenCareReturn } : {}),
    ...(s.duskRest ? { duskRest: s.duskRest } : {}),
    ...(s.localWarning ? { localWarning: s.localWarning } : {}),
    ...(s.nightDepartureEffort ? { nightDepartureEffort: true } : {}),
    ...(s.hardship ? { hardship: true } : {}),
    ...(s.winterSetting ? { winterSetting: s.winterSetting, winterRules: WINTER_RULES } : {}),
    leads: s.leads,
    lead: s.lead,
    warned: s.warned,
    warnedAlso: s.warnedAlso,
    leadCame: s.leadCame,
    spawns: s.spawns,
    tokens: s.tokens,
    nextTokenId: s.nextTokenId,
    called: s.called,
    openPosts: s.openPosts,
    posts: s.posts,
    press: s.press,
    postedAt: s.postedAt,
    place: s.place,
    letGo: s.letGo,
    carried: s.carried,
    homeThreat: s.homeThreat,
    lantern: s.lantern,
    rope: s.rope,
    bell: s.bell,
    commands: Object.fromEntries(
      Object.entries(s.commands).map(([id, c]) => [id, c ? [c.cmd.affordanceId, c.until] : null]),
    ),
    asks: Object.fromEntries(
      Object.entries(s.asks).map(([id, a]) => [
        id,
        a ? [a.sug.affordanceId ?? a.sug.action ?? null, a.until] : null,
      ]),
    ),
    order: s.order,
    cast: Object.fromEntries(
      Object.entries(s.cast).map(([id, v]) => [
        id,
        [v.home, v.usual, v.status, v.limp ?? false, v.until ?? null, v.parents ?? []],
      ]),
    ),
    marks: s.marks,
    gateKeeper: s.gateKeeper,
    heir: s.heir,
    gateWilling: s.gateWilling,
    ...(s.nightRequests ? { nightRequests: s.nightRequests } : {}),
    ...(s.proposalHolds ? { proposalHolds: s.proposalHolds } : {}),
    pairings: s.pairings.map((p) => [p.who, p.with, p.until]),
    expecting: s.expecting,
    newborns: s.newborns,
    nextBorn: s.nextBorn,
    history: s.history,
    moments: s.momentLog,
    people,
    keeperImpressions: s.community.people.map((p) => keeperImpression(s, p.id)),
  };
}

function fnv(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

const r3 = (x: number): number => Math.round(x * 1000) / 1000;

/** Each person as the export shows them (`PersonSummary`). */
function summarise(s: WatchState): PersonSummary[] {
  return s.community.people.map((p) => ({
    id: p.id,
    now: p.now,
    activity: p.activity?.affordanceId ?? null,
    needs: Object.fromEntries(Object.entries(p.needs).map(([k, v]) => [k, r3(v)])),
    health: r3(p.body.health),
    injuries: p.body.injuries.map((i) => ({
      part: i.part,
      severity: r3(i.severity),
      ...(i.bleeding !== undefined ? { bleeding: r3(i.bleeding) } : {}),
    })),
    capacities: Object.fromEntries(Object.entries(readCapacities(p)).map(([k, v]) => [k, r3(v)])),
    fear: p.affect.emotions
      .filter((e) => e.id === 'fear')
      .map((e) => ({
        ...(e.targetId !== undefined ? { targetId: e.targetId } : {}),
        intensity: r3(e.intensity),
      })),
    stress: null,
    inBreak: ['freeze', 'run-off'].includes(p.activity?.action ?? '') ? (p.activity?.action ?? null) : null,
    downed: p.body.downed !== undefined,
    trustInKeeper: p.will.voices.find((v) => v.voiceId === 'keeper')?.trust ?? null,
    ties: p.social.relationships.map((r) => ({
      otherId: r.otherId,
      affection: r3(r.affection),
      trust: r3(r.trust),
    })),
  }));
}

/** The rule-state hash of a state (see `ruleState`). */
export function ruleHash(s: WatchState): string {
  return fnv(JSON.stringify(ruleState(s)));
}

/**
 * What leaves the game beside the seed and the input log, in a download, a feedback note or a lab record: how the
 * run stands, in a few kilobytes. The saved copy and the people's archive are megabytes and the log rebuilds both, so
 * neither may be added here. Nothing here needs the people's history to be packed.
 */
export interface RunSummary {
  year: number;
  phase: WatchState['phase'];
  minute: number;
  night: number;
  winterNight: number;
  nights: number;
  grain: number;
  yearGrain: WatchState['yearGrain'];
  history: WatchState['history'];
  villagers: { id: string; status: string }[];
  people: PersonSummary[];
  ruleHash: string;
}

export function runSummary(s: WatchState): RunSummary {
  installActorViews(s);
  const people = summarise(s);
  return structuredClone({
    year: s.year,
    phase: s.phase,
    minute: s.minute,
    night: s.night,
    winterNight: s.winterNight,
    nights: s.winter.nights,
    grain: s.grain,
    yearGrain: s.yearGrain,
    history: s.history,
    villagers: Object.values(s.cast).map((v) => ({ id: v.id, status: v.status })),
    people,
    ruleHash: fnv(JSON.stringify(ruleState(s, people))),
  });
}

/** Everything about a state but its people's archive, with a hash of all of it: for proving two runs the same. */
export function endState(s: WatchState): EndState {
  installActorViews(s);
  saveActors(s);
  const { community, keeper, percepts: _p, refugeDeparture, ...rest } = s;
  const people = summarise(s);
  return {
    ...structuredClone(rest),
    // The source journal carries the complete custody archive. The end reading
    // names that archive without making the public download exceed its file limit.
    ...(refugeDeparture
      ? {
          refugeDeparture: {
            person: structuredClone(refugeDeparture.person),
            portable: structuredClone(refugeDeparture.portable),
            watchCare: structuredClone(refugeDeparture.watchCare),
            sourceHash: refugeDeparture.archive.hashes.full,
          },
        }
      : {}),
    people,
    keeperImpressions: community.people.map((p) => keeperImpression(s, p.id)),
    ruleHash: fnv(JSON.stringify(ruleState(s, people))),
    fullHash: fnv(JSON.stringify(s)),
  };
}

/**
 * Bump when rules change so an old export is not replayed against new rules. 8: the bell rings from the Gate for
 * everyone in range, and world draws have their own streams (2026-10-05). 9: old age kills (natural death at
 * `MORTALITY_MULTIPLIER` times HF's hazard) and households of the old no longer leave (2026-10-07).
 * 13: accepted night helpers leaving another post pay a small exertion cost.
 * 12: an opt-in milder winter, applied from the next dusk.
 * 11: in-person relief, help and rest asks at night.
 * 10: each pair waits one year after a proposal; legacy pages without proposalHolds retain the old rules.
 * 20–22: immediate dusk decisions and an explicit silence input.
 * 27: repairs to night requests and the dawn account.
 * 28: still stretches of the night, and the days nobody watches, are lived in longer steps.
 */
export function scenarioForState(s: WatchState, scenario = WATCH_SCENARIO_VERSION): number {
  checkScenario(scenario);
  if (!s || s.version !== 5 || !s.actors) throw new Error(WATCH_OLD_SAVE);
  if (!s.hardship || !s.duskRest || !s.localWarning) throw new Error(WATCH_OLD_SAVE);
  validateEdition(s);
  return scenario;
}
function checkScenario(scenario: number): void {
  if (scenario !== WATCH_SCENARIO_VERSION) throw new Error(WATCH_OLD_SAVE);
}
function validateEdition(s: WatchState): void {
  validateLocalWarningState(s);
  if (!s.duskRest) throw new Error('Invalid night-off state');
  if (
    s.duskRest.edition !== 'dusk-rest@1' ||
    !s.duskRest.requests ||
    typeof s.duskRest.requests !== 'object' ||
    Array.isArray(s.duskRest.requests)
  )
    throw new Error('Invalid night-off state');
  for (const [who, r] of Object.entries(s.duskRest.requests)) {
    if (
      !r ||
      !s.cast[who] ||
      !['pending', 'deferred', 'refused', 'resting', 'ended', 'returned', 'expired'].includes(r.status) ||
      !Number.isFinite(r.askedAt) ||
      !Number.isFinite(r.until) ||
      r.until <= r.askedAt ||
      (r.priorPost !== null && !ALL_POST_IDS.includes(r.priorPost)) ||
      ['decisionAt', 'begunAt', 'endedAt', 'returnedAt'].some((k) => {
        const at = r[k as 'decisionAt'];
        return at !== undefined && (!Number.isFinite(at) || at < r.askedAt);
      }) ||
      (r.begunAt !== undefined && r.begunAt >= r.until) ||
      (r.status === 'resting' && (r.begunAt === undefined || r.endedAt !== undefined)) ||
      (['ended', 'returned'].includes(r.status) && (r.begunAt === undefined || r.endedAt === undefined)) ||
      (['refused', 'expired'].includes(r.status) && r.endedAt === undefined) ||
      (r.status === 'returned' && r.returnedAt === undefined) ||
      (r.endedAt !== undefined && r.endedAt > r.until) ||
      (r.returnedAt !== undefined && (r.endedAt === undefined || r.returnedAt < r.endedAt))
    )
      throw new Error('Invalid night-off request');
  }
}

export interface LogEntry {
  /** The sim minute the input applied at (before that minute resolved). */
  m: number;
  i: Input;
}

export interface PlaytestExport {
  castChapter?: CastChapter;
  game: 'the-night-watch';
  phase: 'G3-4';
  scenario: number;
  /** Commit of the deployed build (`/release.json`, filled in by the page), or 'dev'. */
  build: string;
  /** `@adam0white/human-framework` package version. */
  framework: string;
  seed: number;
  inputs: LogEntry[];
  endMinute: number;
  end: RunSummary;
  /**
   * The worker's clock diagnostic (WATCH-cold-timing), added to the downloaded file only; replay ignores it. Real
   * milliseconds offered by the page and admitted to the clock (each tick is capped), over the run and over the
   * timed decision open at export.
   */
  clock?: {
    ticks: number;
    rawMs: number;
    admittedMs: number;
    cappedTicks: number;
    maxRawMs: number;
    heldTicks: number;
    moment: null | { id: number; ticks: number; rawMs: number; admittedMs: number };
  };
}

/**
 * A saved page of the chronicle: the whole state and the input log up to it (G3-3 saves). Resuming continues the
 * same run: the log keeps growing from the snapshot, so a later export still replays from the seed.
 */
export interface Snapshot {
  /** File bytes never confer local ownership, including through a season backup. */
  fileOrigin?: true;
  castOwnership?: import('../../shared/cast-runtime.ts').CastHeads;
  /** Shelf transport metadata, retained across native saves. */
  castAuthority?: import('../../shared/cast-authority.ts').CastAuthority;
  castSources?: Record<string, unknown>;
  castLocalOnly?: boolean;
  castSkipped?: string[];
  scenario: number;
  seed: number;
  log: LogEntry[];
  state: WatchState;
}

/** Refuses a page that is not a page of these rules, from its shape alone. */
function admitSnapshot(snap: Snapshot): void {
  if (
    !snap ||
    !snap.state ||
    snap.state.version !== 5 ||
    !snap.state.actors ||
    !Number.isSafeInteger(snap.seed) ||
    !Array.isArray(snap.log)
  )
    throw new Error(WATCH_OLD_SAVE);
  if (
    Object.keys(snap).some(
      (key) =>
        ![
          'scenario',
          'seed',
          'log',
          'state',
          'fileOrigin',
          'castOwnership',
          'castLocalOnly',
          'castAuthority',
          'castSources',
          'castSkipped',
        ].includes(key),
    ) ||
    (snap.castLocalOnly !== undefined && typeof snap.castLocalOnly !== 'boolean') ||
    (snap.castSkipped !== undefined &&
      (!Array.isArray(snap.castSkipped) || snap.castSkipped.some((id) => typeof id !== 'string')))
  )
    throw new Error(WATCH_OLD_SAVE);
  WatchActors.admit(snap.state.actors.archive);
  scenarioForState(snap.state, snap.scenario);
  if (
    snap.log.some(
      (e) =>
        e.i.k === 'local-warning' &&
        (!snap.state.localWarning ||
          !validLocalWarningInput(e.i) ||
          !ownsWarningCast(snap.state, e.i.who) ||
          !Number.isFinite(e.m) ||
          e.m < 0 ||
          e.m > snap.state.minute),
    )
  )
    throw new Error('Local warning input is not admitted in this save');
  if (!snap.state.duskRest && snap.log.some((e) => e.i.k === 'dusk-rest'))
    throw new Error('Night-off input is not admitted in this save');
}

/**
 * Opens a saved page in slices, so that whoever opens it can show how far it is and go on answering.
 *
 * The page is rebuilt once, from its seed and input log, and must equal the saved state in full: the rules, the words
 * and the people's whole archive. So a damaged page is refused, and nothing else has to check the archive: restoring
 * it would live the same winter a second time. The run goes on from the rebuilt state, which holds the live people.
 */
export class PageOpening {
  private readonly rebuild: Rebuild;
  private readonly snap: Snapshot;

  constructor(snap: Snapshot) {
    admitSnapshot(snap);
    this.snap = snap;
    this.rebuild = new Rebuild({
      scenario: snap.scenario,
      seed: snap.seed,
      inputs: snap.log,
      endMinute: snap.state.minute,
      castChapter: snap.state.castChapter,
    });
    // A page made by another build of the people would fail only at the end. Say so now.
    WatchActors.admit(snap.state.actors.archive, this.rebuild.engine());
  }

  /** 0 to 1, by the work done. */
  get progress(): number {
    return this.rebuild.progress;
  }

  /** Where the rebuild stands, for showing which night it has reached. */
  get state(): WatchState {
    return this.rebuild.state;
  }

  /** Works until `enough` says so (asked often). Gives the opened run once the page has been rebuilt and checked. */
  work(enough: () => boolean = () => false): WatchRun | null {
    const state = this.rebuild.work(enough);
    if (!state) return null;
    if (stableStringify(state) !== stableStringify(this.snap.state))
      throw new Error('The Watch save differs from its complete input log.');
    return WatchRun.rebuilt(this.snap, state);
  }
}

export class WatchRun {
  readonly state: WatchState;
  readonly log: LogEntry[] = [];

  readonly seed: number;
  readonly fileOrigin?: true;
  /** A day or the rest of the winter being lived in parts, and the way back if it fails. */
  private passing: {
    m: number;
    i: Input;
    parts: Generator<SimEvent[], void>;
    back: () => void;
  } | null = null;
  /** What people did in the last part `pass` lived. */
  happened: readonly SimEvent[] = [];

  constructor(
    seed: number,
    from?: Pick<Snapshot, 'state' | 'log' | 'fileOrigin'>,
    castChapter?: CastChapter,
  ) {
    this.seed = seed;
    if (from) {
      this.state = from.state;
      this.log = from.log.map((e) => ({ m: e.m, i: { ...e.i } }));
      this.fileOrigin = from.fileOrigin;
    } else {
      this.state = newGame(seed, castChapter);
    }
  }

  /** Resumes a saved page (see `Snapshot`). */
  static resume(snap: Snapshot): WatchRun {
    const run = new PageOpening(snap).work();
    if (!run) throw new Error('replay did not finish');
    return run;
  }

  /** Goes on from a state already rebuilt from this page's seed and log and found equal to it. */
  static rebuilt(page: Pick<Snapshot, 'seed' | 'log' | 'fileOrigin'>, state: WatchState): WatchRun {
    return new WatchRun(page.seed, { state, log: page.log, fileOrigin: page.fileOrigin });
  }

  /** The current page as snapshot JSON, without copying the state first (for saving between minutes). */
  snapshotText(shelf: Omit<Snapshot, 'scenario' | 'seed' | 'log' | 'state' | 'fileOrigin'> = {}): string {
    if (this.passing) throw new Error('The day is not over: there is no page to keep yet.');
    saveActors(this.state);
    return JSON.stringify({
      scenario: scenarioForState(this.state),
      seed: this.seed,
      log: this.log,
      state: this.state,
      ...(this.fileOrigin ? { fileOrigin: true } : {}),
      ...shelf,
    });
  }

  /** The current page as a snapshot (deep copies: the run goes on unchanged). */
  snapshot(): Snapshot {
    saveActors(this.state);
    const state = installActorViews(structuredClone(this.state));
    return {
      scenario: scenarioForState(this.state),
      seed: this.seed,
      log: this.log.map((e) => ({ m: e.m, i: { ...e.i } })),
      state,
      ...(this.fileOrigin ? { fileOrigin: true } : {}),
    };
  }

  /** Applies and logs an input; inputs that do not apply in this phase are dropped unlogged. */
  input(i: Input): boolean {
    if (this.passing) return false;
    if (i.k === 'toDusk') {
      if (!this.beginPassing()) return false;
      while (!this.pass());
      return true;
    }
    const m = this.state.minute;
    if (!applyInput(this.state, i)) return false;
    this.log.push({ m, i });
    return true;
  }

  /** A copy of everything the run stands on. The people's archive is not copied: it is packed again when needed. */
  private apart() {
    const { archive: _packed, ...actors } = this.state.actors;
    return {
      people: actorRuntime(this.state).fork(),
      before: structuredClone({ ...this.state, actors }),
    };
  }

  /** The same run, to be lived on by itself: nothing done to the branch reaches this one. */
  branch(): WatchRun {
    if (this.passing) throw new Error('The day is not over: there is nothing whole to branch.');
    const { people, before } = this.apart();
    const state: WatchState = {
      ...before,
      actors: { archive: this.state.actors.archive, ...before.actors },
    };
    adoptRuntime(state, people);
    installActorViews(state);
    return WatchRun.rebuilt({ seed: this.seed, log: this.log, fileOrigin: this.fileOrigin }, state);
  }

  /** Whether a day, or the rest of the winter, has begun and is not over. The state is then no page: do not save it. */
  get passes(): boolean {
    return this.passing !== null;
  }

  /** Begins the 'toDusk' input in parts (`pass` lives them). False when it does not apply now. */
  beginPassing(): boolean {
    if (this.passing || !canPass(this.state)) return false;
    // Daylight advances many actors and admits scheduled people. A failed transition
    // must not leave unlogged partial state for the next tick or autosave.
    const { people, before } = this.apart();
    this.passing = {
      m: this.state.minute,
      i: { k: 'toDusk' },
      parts: passDay(this.state),
      back: () => {
        for (const key of Object.keys(this.state)) Reflect.deleteProperty(this.state, key);
        Object.assign(this.state, before, {
          actors: { archive: people.snapshot(), ...before.actors },
        });
        adoptRuntime(this.state, people);
        installActorViews(this.state);
      },
    };
    return true;
  }

  /** Lives the next part. True once the day is over; the input is logged then, as if it had been taken at once. */
  pass(): boolean {
    const p = this.passing;
    if (!p) return true;
    try {
      const part = p.parts.next();
      this.happened = part.value ?? [];
      if (!part.done) return false;
    } catch (error) {
      this.passing = null;
      p.back();
      throw error;
    }
    this.passing = null;
    this.log.push({ m: p.m, i: p.i });
    return true;
  }

  step(): void {
    stepMinute(this.state);
  }

  export(): PlaytestExport {
    return {
      ...(this.state.castChapter ? { castChapter: structuredClone(this.state.castChapter) } : {}),
      game: 'the-night-watch',
      phase: 'G3-4',
      scenario: scenarioForState(this.state),
      build: 'dev',
      framework: FRAMEWORK_PACKAGE_VERSION,
      seed: this.seed,
      inputs: this.log.map((e) => ({ m: e.m, i: { ...e.i } })),
      endMinute: this.state.minute,
      end: runSummary(this.state),
      ...(this.fileOrigin ? { fileOrigin: true } : {}),
    };
  }
}

type Replayed = Pick<PlaytestExport, 'scenario' | 'seed' | 'inputs' | 'endMinute' | 'castChapter'>;

/**
 * About how long a minute of each kind takes to rebuild, against a minute of a night: the day between two watches is
 * lived an hour at a time and the rest of the winter in a few steps a day. Measured in scenario 28 over two nights
 * and twelve days. Used only to show how far a rebuild is.
 */
const DAY_WORK = 0.3;
const ROUTINE_WORK = 0.07;

/** The share of the rebuild done when the clock stands at `minute`. */
function workShare(exp: Replayed): (minute: number) => number {
  const marks = [...exp.inputs.map((e) => e.m), exp.endMinute];
  const spans = exp.inputs.flatMap((e, i) => {
    if (e.i.k !== 'toDusk') return [];
    const to = marks.slice(i + 1).find((m) => m > e.m);
    return to === undefined ? [] : [{ from: e.m, to, work: to - e.m > DAY ? ROUTINE_WORK : DAY_WORK }];
  });
  const start = marks[0] ?? exp.endMinute;
  const done = (minute: number) =>
    Math.max(0, minute - start) -
    spans.reduce((sum, p) => sum + Math.max(0, Math.min(minute, p.to) - p.from) * (1 - p.work), 0);
  const all = done(exp.endMinute);
  return (minute) => (all > 0 ? Math.max(0, Math.min(1, done(minute) / all)) : 1);
}

/** Rebuilds a run's end state from its seed and input log, in slices. Throws if the log does not fit the rules. */
class Rebuild {
  readonly state: WatchState;
  private readonly exp: Replayed;
  private readonly share: (minute: number) => number;
  private idx = 0;
  private parts: Generator<SimEvent[], void> | null = null;

  constructor(exp: Replayed) {
    checkScenario(exp.scenario);
    if ('origin' in exp) throw new Error(WATCH_OLD_SAVE);
    this.exp = exp;
    this.state = new WatchRun(exp.seed, undefined, exp.castChapter).state;
    this.share = workShare(exp);
  }

  get progress(): number {
    return this.share(this.state.minute);
  }

  /** The build of the people this rebuild runs on. */
  engine() {
    return this.state.actors.archive.archive.engine;
  }

  work(enough: () => boolean): WatchState | null {
    const { exp, state: s } = this;
    for (;;) {
      if (this.parts) {
        if (this.parts.next().done) {
          this.parts = null;
          this.idx += 1;
        }
      } else {
        const next = exp.inputs[this.idx];
        if (next && next.m === s.minute) {
          const { idx } = this;
          const refused = () => new Error(`input ${idx} (${next.i.k}) did not apply at minute ${next.m}`);
          if (next.i.k === 'toDusk') {
            if (!canPass(s)) throw refused();
            this.parts = passDay(s);
          } else {
            if (!applyInput(s, next.i)) throw refused();
            this.idx += 1;
          }
        } else {
          if (next === undefined && s.minute >= exp.endMinute) {
            saveActors(s);
            return s;
          }
          if (!clockRuns(s))
            throw new Error(`replay stuck at minute ${s.minute} (${s.phase}) waiting for input ${this.idx}`);
          if (next !== undefined && next.m < s.minute)
            throw new Error(`input ${this.idx} at minute ${next.m} is behind the clock (${s.minute})`);
          stepMinute(s);
        }
      }
      if (enough()) return null;
    }
  }
}

/** Rebuilds a run's end state from its seed and input log. Throws if the log does not fit the rules. */
export function replay(exp: Replayed): WatchState {
  const state = new Rebuild(exp).work(() => false);
  if (!state) throw new Error('replay did not finish');
  return state;
}

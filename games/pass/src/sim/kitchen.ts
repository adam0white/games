/**
 * The Pass: the kitchen host. Pure and deterministic: state is plain JSON, world draws come from `rng.ts` keyed
 * by night and ticket index, and every player input is stamped with the sim minute it applies at. Replaying the
 * same seed and input log rebuilds the same state (`replay`).
 *
 * Covers: tickets, stations (grill, cold, dish, and from week 2 the oven, which must be heated before it bakes),
 * plates, the pass, walkouts, the till, the jar, the regulars and their tabs, cooks' requests of the chef, the
 * weekly bill, hiring and leaving on Sundays; the cooks' decisions through HF (decide/begin/finish; predict, or
 * the chef's impression via `predictAs` for a new hire, for the telegraph); the hours between services lived
 * through HF (meals, sleep, the evening review). A host rule keeps somebody on the line: the last cook in the
 * kitchen is not offered a break (HF has no shared duty; docs/hf-requests.md). Does not cover: front of house,
 * customers as people, spatial movement.
 */

import type { RunCopy } from '@adam0white/human-framework';
import { required } from '../required.ts';
import {
  isLastOfWeek,
  LAST_NIGHT,
  MURAT_EVENING,
  NIGHT_PLANS,
  type NightPlan,
  nightStart,
  PARTIES,
  partyOf,
  planOf,
  REGULARS,
  type RequestPlan,
  regularOf,
  type TabChoice,
  weekOf,
} from './campaign.ts';
import { AUTHORITY, CAST, type KitchenChapter, requireChapterAuthority } from './cast-chapter.ts';
import { episodeText, PRIVATE_CLUES } from './cast-scenes.ts';
import { actedUnasked, weekNote } from './cook-words.ts';
import {
  acceptKitchenShift,
  CHEF,
  CLOSE,
  type CookId,
  type CrewMember,
  FOUNDERS,
  HIRES,
  hireTemplate,
  OPEN,
  RUSH_FROM,
  RUSH_TO,
  STATIONS,
  type Station,
} from './cooks.ts';
import { hf4ReleaseProjection } from './hf4-cast.ts';
import {
  type Activity,
  type Affordance,
  acquaintPerson,
  arriveStagedVisitor,
  begin,
  checkpoint,
  closedDays,
  communityAround,
  communityIds,
  communityRun,
  type DecisionRecord,
  decide,
  finish,
  forkCommunity,
  freshCommunity,
  glimpsePerson,
  interrupt,
  learnPromptingResponse,
  livedHoursSlices,
  type Outcome,
  type Person,
  perceive,
  personFromCommunity,
  predict,
  predictAs,
  promise,
  readPerson,
  releaseCommitment,
  restoreCommunity,
  type Suggestion,
  type SuggestionResolution,
  setKitchenWorld,
  socialEvent,
  stageRetainedVisitor,
  tick,
} from './hf4-person.ts';
import { HF4_HOST, type KitchenCheckpoint, KitchenRun, type KitchenRunHost, MINUTE_MS } from './hf4-run.ts';
import {
  answerTable,
  attentionAvailable,
  clearTable,
  type GrillLesson,
  grillLesson,
  heardTopic,
  type KitchenWorld,
  kitchenCompleted,
  kitchenInterrupted,
  kitchenMinute,
  kitchenNight,
  kitchenOffers,
  kitchenStarted,
  kitchenTask,
  noteLessonFood,
  noteLessonLearner,
  noteLessonWork,
  recordPrivateAccount,
  reserveAttention,
  roomDelivery,
  type TableAsk,
  takeIngredient,
} from './kitchen-edition.ts';
import {
  aboutYou,
  lapseLine,
  MOTHER_NEXT_DAY,
  type NightEvent,
  REQUEST_LINES,
  resolveSeen,
  suggestionWords,
  VERB_WORD,
} from './lines.ts';
import { type NarrationEvidence, observeNarration } from './narration-edition.ts';
import { SELIM_PRAYER_WINDOW } from './public-calendar.ts';
import { hashUnit } from './rng.ts';
import { drain, type Slices } from './slices.ts';
import { PRAYER_NOW, PRAYER_SOON, SMOKE_THEN_MEAL, voiceOf } from './voices.ts';

export const GAME_VERSION = 'pass@21';
export const PRICE = 40;
export const PIDE_PRICE = 15;
const ASK = 0.5;
const INSIST = 0.85;
const GRILL_WORK = 5;
const COLD_WORK = 3.5;
const OVEN_WORK = 6;
const WASH_WORK = 1.4;
const PLATES = 12;
/** With this many clean plates or fewer, washing cannot wait. The picture shows it from here too. */
export const FEW_PLATES = 3;
const HF_WAGE = 6;
/** Oven heat (0..1) at which pide bakes. */
export const OVEN_HOT = 0.7;
const OFF_LINE = ['break', 'smoke', 'eat', 'phone', 'toilet'];
const REST_WORD: Record<string, string> = {
  break: 'ten-minute break',
  smoke: 'cigarette',
  eat: 'meal',
  phone: 'phone call',
};

export type Verb = Station | 'break' | 'eat' | 'home';
export const VERBS: readonly Verb[] = ['grill', 'cold', 'dish', 'oven', 'break', 'eat', 'home'];
export interface BoardRow {
  cook: CookId;
  station: Station;
  /** Local kitchen minute, carried unchanged between nights. */
  breakAt: number;
  cover: CookId | null;
  accepted?: boolean;
  answer?: string;
  coverAccepted?: boolean;
}
export interface StaffingDecision {
  id: number;
  who: CookId;
  station: Station;
  until: number;
  reason: string;
  /** `lapsed`: nobody answered and the stated time passed with the station still empty. */
  state: 'asking' | 'covered' | 'left' | 'lapsed';
  cover?: CookId;
  /** The absence this decision belongs to has not ended yet. */
  open?: boolean;
  /** Cooks who already said no to this one. */
  refused?: CookId[];
}
export type Input =
  | { at: number; kind: 'grill-lesson'; learner: string }
  | { at: number; kind: 'kitchen-task'; who: string; task: 'room' | 'conversation' }
  | { at: number; kind: 'clear-table'; who: string; ticket: number }
  | { at: number; kind: 'replacement' }
  | { at: number; kind: 'cast-invite'; who: string }
  | { at: number; kind: 'cast-release'; who: string }
  | {
      at: number;
      kind: 'cast-talk';
      who: string;
      choice: 'listen' | 'leave' | 'check-in' | 'follow-up' | 'invite';
      topic?: string;
    }
  | { at: number; kind: 'board'; rows: BoardRow[] }
  | { at: number; kind: 'staff'; id: number; cover: CookId | null }
  | { at: number; kind: 'ask'; cook: CookId; verb: Verb; insist?: boolean; counter?: boolean }
  | { at: number; kind: 'jar'; choice: 'move' | 'talk' | 'leave' }
  | { at: number; kind: 'answer'; choice: 'yes' | 'no' }
  | { at: number; kind: 'table'; choice: 'go' | 'stay' }
  | { at: number; kind: 'choose'; key: string; value: string }
  | { at: number; kind: 'pace'; value: 'nevin' }
  | { at: number; kind: 'open' };

type DistOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
export type NewInput = DistOmit<Input, 'at'>;

export type FoodStation = 'grill' | 'cold' | 'oven';
export interface Ticket {
  id: number;
  table: number;
  at: number;
  grill: number;
  cold: number;
  oven: number;
  doneGrill: number;
  doneCold: number;
  doneOven: number;
  patience: number;
  price: number;
  critic?: boolean;
  regular?: string;
  friend?: boolean;
  /** A returning party's id (see `PARTIES`). */
  party?: string;
  /** Actual party payment, including any kept-promise premium. */
  partyPay?: number;
  /** What this table added for a quick meal (`QUICK_PAY`). */
  quick?: number;
  /** The wedding order: trays due by this minute; no plates. */
  due?: number;
  status: 'waiting' | 'open' | 'served' | 'walked';
  servedAt?: number;
  platedAt?: number;
  quality?: 'careful' | 'plain' | 'mixed';
  freshness?: 'hot' | 'cooling';
  called?: boolean;
}

export interface Said {
  at: number;
  who: CookId | 'narrator';
  text: string;
  kind: 'answer' | 'journal' | 'prompt' | 'call';
}

/** The last answer given at the pass, for the caption. */
export interface PassAnswer {
  at: number;
  who: CookId;
  verb: Verb;
  verdict: SuggestionResolution['verdict'] | 'countered';
  text: string;
  /** A counter-offer the chef can take with one tap. */
  counter?: Verb;
  insisted?: boolean;
}

export type Detour = 'bathroom' | 'prayer' | 'hunger';

export interface CookState {
  id: CookId;
  here: boolean;
  /** Left for the night (walked out, sent home, or went to someone). */
  gone: boolean;
  pending: { s: Suggestion; verb: Verb; counter?: boolean; quiet?: boolean; heard?: boolean } | null;
  deferred: { s: Suggestion; verb: Verb; until: number } | null;
  /** A station turned down because of a break in progress: kept for the rest of that break. */
  breakDeferred: { verb: Verb; endsAt: number; rest: string; reason?: string; short?: string } | null;
  /** Where the cook works now by agreement: their promise, or somebody else's station for a while. */
  cover?: { station: Station; until: number } | null;
  /** The cook's word. Meals, prayer, the bathroom and relief work interrupt it; only the chef or going home ends it. */
  promise?: { station: Station; until: number } | null;
  /** A short absence the cook announced. It starts at `at`, and the cook then comes back alone. */
  detour?: { why: Detour; at: number; started?: boolean } | null;
  /** The chef agreed, or the cook decided, that they go home at this minute. */
  leavesAt?: number;
  /** An HF4 quiet action completed during this agreed break; resume its meal once. */
  mealContinuationUntil?: number;
  idleUntil: number;
  progress: number;
  /** Portions made in the current stretch (an honest world effect at its end). */
  made: number;
  night: {
    asked: number;
    insisted: number;
    refused: number;
    complied: number;
    assented: number;
    events: NightEvent[];
    /** Stations the cook worked tonight, asked or not. */
    worked: string[];
    /** The meal they really had tonight, and who worked at their station meanwhile. */
    meal?: { at: number; cover?: CookId };
  };
  week: { complied: number; insisted: number; nights: number };
  /** Times made to comply in earlier weeks, halved each week: old pushing fades but is not forgotten. */
  pushedBefore: number;
  trustAtOpen: number;
  remembered: boolean;
}

export interface RegularState {
  regard: number;
  tab: 'open' | 'asked' | 'forgiven' | 'paying';
  visits: number;
  friendNext: boolean;
}

export interface Request {
  kind: string;
  who: CookId;
  state: 'asking' | 'yes' | 'no';
  at: number;
  /** Nobody answered in time, so the cook decided for themselves. */
  ignored?: boolean;
  /** The granted call has been made (it is offered once). */
  rang?: boolean;
}

export interface BillResult {
  week: number;
  owed: string;
  amount: number;
  paid: boolean;
  short: number;
  /** A promise was broken this week (one strike with any shortfall). */
  promiseBroken?: boolean;
}

/** A table served within this many minutes adds this much to what it pays. */
export const QUICK_WAIT = 8;
export const QUICK_PAY = 20;

export interface NightReport {
  night: number;
  served: number;
  /** Tables that got their food within QUICK_WAIT minutes and paid QUICK_PAY more. */
  quick: number;
  walked: number;
  takings: number;
  tips: number;
  skimmed: number;
  critic?: 'pleased' | 'walked' | 'cold';
  reviews: { id: CookId; line: string; aboutYou: string }[];
  request?: { kind: string; who: CookId; answer: 'yes' | 'no' | 'none' };
  wedding?: 'on time' | 'late' | 'lost';
  gas?: boolean;
  apron?: CookId;
  bill?: BillResult;
  stamps: string[];
  regulars: { id: string; came: boolean; pleased: boolean }[];
  /** Tonight's returning parties. */
  parties?: {
    party: string;
    promised: boolean;
    outcome: Booking['outcome'];
    waited?: number;
    walked?: boolean;
  }[];
}

export interface SundayPage {
  week: number;
  changes: { id: CookId; line: string }[];
  quits: { id: CookId; words: string }[];
  candidates: string[];
  offday: boolean;
  tabs: string[];
  price: boolean;
  letgo: boolean;
  sell: boolean;
  /** Party ids offered for next week; chosen keys are `promise:<id>` = 'promise' | 'plain'. */
  parties?: string[];
  chosen: Record<string, string>;
  stamps: string[];
}

/** A returning party booked for a night of next week. */
export interface Booking {
  party: string;
  week: number;
  night: number;
  /** Absolute minutes. */
  at: number;
  servedBy: number;
  order: { grill: number; cold: number; oven: number };
  signature: FoodStation;
  promised: boolean;
  ticket?: number;
  outcome?: 'kept' | 'broken' | 'served' | 'walked';
  /** The table number that waited longest while the chef cooked the signature. */
  waited?: number;
  /** Result of the reserved signature alone, independent of other chef portions. */
  signatureQuality?: 'careful' | 'plain';
  signatureStartedAt?: number;
  waitedMinutes?: number;
}

/** What the Sunday card shows for one offered party . */
export interface PartyCard {
  party: string;
  host: string;
  /** e.g. 'Thursday'. */
  night: string;
  at: number;
  servedBy: number;
  /** e.g. 'two grill, two cold, one pide'. */
  order: string;
  signature: string;
  /** The signature station's cook, by trust; null when nobody holds that station. */
  cook: { who: CookId; text: string } | null;
}

export interface GameState {
  hf4?: KitchenCheckpoint;
  hf4Settled?: number;
  narration?: NarrationEvidence;
  /** Marks a run told in plain sentences, for whoever reads the file. */
  plainNarration?: boolean;
  kitchen?: KitchenWorld;
  /** Actual demonstration/practice receipts, retained beyond a night or journal. */
  grillLessons?: GrillLesson[];
  /** Player-heard private accounts survive the rolling journal and night reset. */
  privateAccounts?: Record<string, { at: number; text: string }>;
  version: string;
  castRevisions?: Record<string, string>;
  seed: number;
  night: number;
  phase: 'board' | 'service' | 'evening' | 'sunday' | 'end';
  castChapter?: KitchenChapter;
  visitorDecisions?: Record<string, { chosen: string | null }>;
  releasedCast?: string[];
  releasedCastProjections?: Record<
    string,
    ReturnType<typeof hf4ReleaseProjection> | { unavailable: string; sourceAt: number }
  >;
  board?: { rows: BoardRow[]; agreed: boolean };
  previousBoard?: BoardRow[];
  staffing?: StaffingDecision[];
  minute: number;
  people: Person[];
  chef: Person;
  crew: CrewMember[];
  cooks: CookState[];
  tickets: Ticket[];
  plates: { clean: number; pile: number; dirty: { at: number; abandonedTicket?: number }[] };
  oven: { heat: number };
  lastPromptAt: Record<string, number>;
  work: { grill: number; cold: number; oven: number };
  till: number;
  jar: number;
  jarSkimmed: number;
  jarPlace: 'counter' | 'pass';
  /** The chef has decided about the jar (once, on Wednesday of week 1). */
  jarDecided: boolean;
  talkedToRafi: boolean;
  request: Request | null;
  /** The table that asked a cook about its food, with the chef's answer. */
  tableAsk?: TableAsk | null;
  regulars: Record<string, RegularState>;
  price: number;
  raises: number;
  carry: number;
  strikes: number;
  lost: boolean;
  sold: boolean | null;
  wagesDue: number;
  apron: CookId | null;
  myWay: CookId | null;
  stamps: { id: string; night: number }[];
  lastAnswer: PassAnswer | null;
  usedLines: string[];
  sunday: SundayPage | null;
  /** Returning parties, booked on Sunday pages. */
  bookings?: Booking[];
  /** Added to next week's bill because whoever is owed saw the kitchen doing well. */
  seen?: number;
  /** Nevin's pace (week-1 patience all month), set by the first input. */
  pace?: 'nevin';
  said: Said[];
  reports: NightReport[];
  inputs: Input[];
  applied: number;
}

// ---------- tickets ----------

/** Pre-roll a night's walk-in tables from the seed alone: no input can move a later table. */
export function rollTickets(
  seed: number,
  n: number,
  firstId: number,
  count?: number,
  price = PRICE,
): Ticket[] {
  const plan = planOf(n);
  const tables = count ?? plan.tables;
  const patience = weekOf(plan.week).patience;
  const out: Ticket[] = [];
  const span = CLOSE - 45 - OPEN;
  const open = nightStart(n) + OPEN;
  for (let k = 0; k < tables; k++) {
    // Arrivals bunch toward the middle of the evening (a triangular draw), later on a match night.
    const u = (hashUnit(seed, 11, n, k) + hashUnit(seed, 12, n, k)) / 2;
    let off = Math.round(Math.min(1, u + (plan.late ?? 0)) * span);
    if (k === 0) off = 1;
    const g = hashUnit(seed, 13, n, k);
    const c = hashUnit(seed, 14, n, k);
    const o = plan.oven ? hashUnit(seed, 17, n, k) : 0;
    const t: Ticket = {
      id: firstId + k,
      table: 1 + Math.floor(hashUnit(seed, 15, n, k) * 9),
      at: open + off,
      grill: g < 0.25 ? 0 : g < 0.8 ? 1 : 2,
      cold: c < 0.3 ? 0 : c < 0.85 ? 1 : 2,
      oven: o < 0.62 ? 0 : o < 0.92 ? 1 : 2,
      doneGrill: 0,
      doneCold: 0,
      doneOven: 0,
      patience,
      price,
      status: 'waiting',
    };
    if (t.grill + t.cold + t.oven === 0) t.cold = 1;
    t.price = price + PIDE_PRICE * t.oven;
    out.push(t);
  }
  if (plan.critic) {
    const k = Math.floor(hashUnit(seed, 16, n) * tables * 0.6) + 2;
    const t = out[Math.min(k, out.length - 1)];
    if (t) {
      t.critic = true;
      t.grill = Math.max(1, t.grill);
    }
  }
  return out.sort((a, b) => a.at - b.at || a.id - b.id);
}

// ---------- setup ----------

/** A new kitchen in short pieces: the first day is lived before the first board. */
export function* newGameSlices(
  seed: number,
  edition: string = GAME_VERSION,
  chapter?: KitchenChapter,
): Slices<GameState> {
  if (!canReplay(edition))
    throw new Error('Keep this file and start a new game. This kitchen uses an older version.');

  chapter ??= {
    version: 'pass-cast/2',
    authority: AUTHORITY,
    skipped: [],
    plainNarration: true,
    seed,
    inputs: [],
    actors: {},
    facts: {},
    portable: {},
  };
  requireChapterAuthority(chapter);

  const now = 9 * 60;
  yield now;
  const community = freshCommunity(seed, chapter.portable);
  const people = FOUNDERS.map((m) => personFromCommunity(required(community.people[0]), m.id));
  const chef = personFromCommunity(required(community.people[0]), 'chef');
  yield now;
  for (const p of people) acquaintPerson(chef, p, 0.5, now);
  const regulars: Record<string, RegularState> = {};
  for (const r of REGULARS)
    regulars[r.id] = { regard: 0.6, tab: r.tab ? 'open' : 'paying', visits: 0, friendNext: false };
  const s: GameState = {
    version: edition,
    narration: { v: 1 as const, causes: [] },
    plainNarration: true,
    castRevisions: Object.fromEntries(CAST.map((c) => [c.castId, c.revision])),
    seed,
    night: 1,
    phase: 'service',
    minute: now,
    people,
    chef,
    crew: FOUNDERS.map((m) => ({
      ...m,
      castId: required(CAST.find((c) => c.castId.split('.')[2] === m.id)).castId,
    })),
    cooks: FOUNDERS.map((m) => blankCook(m.id)),
    tickets: [],
    plates: { clean: PLATES, pile: 0, dirty: [] },
    oven: { heat: 0 },
    lastPromptAt: {},
    work: { grill: 0, cold: 0, oven: 0 },
    till: 0,
    jar: 0,
    jarSkimmed: 0,
    jarPlace: 'counter',
    jarDecided: false,
    talkedToRafi: false,
    request: null,
    regulars,
    price: PRICE,
    raises: 0,
    carry: 0,
    strikes: 0,
    lost: false,
    sold: null,
    wagesDue: 0,
    apron: null,
    myWay: null,
    stamps: [],
    lastAnswer: null,
    usedLines: [],
    sunday: null,
    said: [],
    reports: [],
    inputs: [],
    applied: 0,
  };
  bindHF4World(s);
  yield* dayHours(s, planOf(1).day);
  startNight(s, 1);
  s.castChapter = structuredClone(chapter);
  for (const p of s.people)
    if (chapter.actors[p.id] || chapter.portable?.[p.id]) acceptKitchenShift(p, s.minute);
  for (const [id, facts] of Object.entries(chapter.facts))
    s.said.push({ at: s.minute, who: id, kind: 'journal', text: facts.line });
  return s;
}

export const newGame = (...args: Parameters<typeof newGameSlices>): GameState =>
  drain(newGameSlices(...args));

function bindHF4World(s: GameState) {
  const run = communityRun(s.chef);
  setKitchenWorld(
    s.chef,
    {
      available: (who, a) =>
        a.durationMs > 0 &&
        (who === 'chef' ||
          !!s.people.find((p) => p.id === who) ||
          !!CAST.find((c) => c.castId.split('.')[2] === who)),
      outcome: (a, request) => {
        const fraction = Math.min(1, (request.boundaryAt - a.start) / a.offer.durationMs),
          c = s.cooks.find((c) => c.id === a.person);
        const food = ['meal', 'eat'].includes(a.offer.actionId);
        return {
          exposures: [],
          observedProgress: [],
          ...(food ? { consumed: { food: 0.6 * fraction, water: 0.6 * fraction } } : {}),
          ...(a.offer.actionId === 'toilet' && request.kind === 'action' && request.stage === 'finish'
            ? { voidedBladder: true }
            : {}),
          ...(c && c.made > 0 && ['grill', 'cold', 'dish', 'oven'].includes(a.offer.actionId)
            ? {
                psychological: {
                  competence: Math.min(0.2, c.made * 0.03),
                  esteem: Math.min(0.15, c.made * 0.02),
                },
              }
            : {}),
          ...(a.offer.actionId === 'skim' ? { material: s.jar > 0 ? 3 : 0 } : {}),
        };
      },
    },
    () => {
      const completed = run.completed;
      for (const work of completed.filter((c) => c.sequence > (s.hf4Settled ?? 0))) {
        const c = s.cooks.find((c) => c.id === work.person);
        if (c) {
          c.made = 0;
        }
        if (c && work.status === 'completed')
          kitchenCompleted(s, c.id, work.action, Math.ceil(work.at / MINUTE_MS), work.activity);
        else if (c) kitchenInterrupted(s, c.id, work.action, Math.ceil(work.at / MINUTE_MS), work.activity);
        const row = s.board?.rows.find((r) => r.cook === work.person && r.accepted);
        if (
          c &&
          row &&
          work.status === 'completed' &&
          ['skim', 'pray', 'smoke', 'phone'].includes(work.action)
        ) {
          const start = nightStart(s.night) + row.breakAt;
          const at = work.at / MINUTE_MS;
          if (at > start && at < start + 20) c.mealContinuationUntil = start + 20;
        }
        if (work.action === 'skim') {
          const took = Math.min(s.jar, 12);
          s.jar -= took;
          s.jarSkimmed += took;
        }
      }
      s.hf4Settled = run.completedCount;
    },
  );
}

function blankCook(id: CookId): CookState {
  return {
    id,
    here: false,
    gone: false,
    pending: null,
    deferred: null,
    breakDeferred: null,
    idleUntil: 0,
    progress: 0,
    made: 0,
    night: blankNight(),
    week: { complied: 0, insisted: 0, nights: 0 },
    pushedBefore: 0,
    trustAtOpen: 0,
    remembered: false,
  };
}

const blankNight = () => ({
  asked: 0,
  insisted: 0,
  refused: 0,
  complied: 0,
  assented: 0,
  events: [],
  worked: [] as string[],
});

export const personOf = (s: GameState, id: CookId): Person => s.people.find((p) => p.id === id) as Person;
export const cookOf = (s: GameState, id: CookId): CookState => s.cooks.find((c) => c.id === id) as CookState;
export const memberOf = (s: GameState, id: CookId): CrewMember =>
  s.crew.find((c) => c.id === id) as CrewMember;
export const nameOf = (s: GameState, id: CookId): string => s.crew.find((c) => c.id === id)?.name ?? id;
/** Crew still on the books (not left). */
export const activeCrew = (s: GameState): CrewMember[] => s.crew.filter((m) => !m.left);
/** Crew working tonight and not gone home. */
export const onShift = (s: GameState): CookId[] =>
  s.crew.filter((m) => !m.left && cookOf(s, m.id).here && !cookOf(s, m.id).gone).map((m) => m.id);
export const trustOf = (p: Person) => p.will.voices.find((v) => v.voiceId === CHEF)?.trust ?? 0.5;
export const plan = (s: GameState): NightPlan => planOf(s.night);
export const openAt = (n: number) => nightStart(n) + OPEN;
export const closeAt = (n: number) => nightStart(n) + CLOSE;

function* livedKitchenHours(
  s: GameState,
  tasks: Parameters<typeof livedHoursSlices>[1],
  until: number,
): Slices<void> {
  yield* livedHoursSlices(
    s.chef,
    tasks,
    until,
    s.crew.filter((m) => m.left).map((m) => m.id),
  );
}

/** Live the day before a service: meals, an afternoon, arriving at 17:00. */
function* dayHours(s: GameState, day: number): Slices<void> {
  const d = day * 1440;

  const people = [...livePeople(s), s.chef];
  const times = [
    { at: d + 600, affordance: offer('meal', { duration: 30, advertises: { food: 0.6, water: 0.6 } }) },
    { at: d + 840, affordance: offer('meal', { duration: 30, advertises: { food: 0.6, water: 0.6 } }) },
    {
      at: d + 1014,
      affordance: offer('toilet', {
        label: 'use the bathroom',
        duration: 3,
        effort: 0,
        advertises: { relief: 0.4 },
      }),
    },
    { at: d + 1020, affordance: offer('wait', { duration: 20 }) },
  ];
  yield* livedKitchenHours(
    s,
    times.flatMap((t) => people.map((person) => ({ ...t, person }))),
    d + 1040,
  );
  s.minute = d + 1040;
}

/** A day without a service: meals, rest and sleep. */
function* offDay(s: GameState, day: number): Slices<void> {
  const d = day * 1440;

  const people = [...livePeople(s), s.chef],
    tasks = people.flatMap((person) => [
      {
        person,
        at: d + 600,
        affordance: offer('meal', { duration: 30, advertises: { food: 0.6, water: 0.6 } }),
      },
      {
        person,
        at: d + 660,
        affordance: offer('rest', { duration: 120, effort: 0, advertises: { rest: 0.4, leisure: 0.3 } }),
      },
      {
        person,
        at: d + 840,
        affordance: offer('meal', { duration: 30, advertises: { food: 0.6, water: 0.6 } }),
      },
      {
        person,
        at: d + 1140,
        affordance: offer('meal', { duration: 30, advertises: { food: 0.6, water: 0.6 } }),
      },
      {
        person,
        at: d + 1380,
        affordance: offer('sleep', {
          mode: 'sleep',
          duration: 540,
          effort: 0,
          advertises: { sleep: 1, rest: 0.5 },
        }),
      },
    ]);
  for (const person of people.filter((p) => p.agenda.commitments.some((c) => c.label === 'maghrib')))
    tasks.push({
      person,
      at: d + 1125,
      affordance: offer('pray', {
        duration: 8,
        effort: 0,
        advertises: { meaning: 0.3 },
        norms: [{ normId: 'salah', relation: 'fulfills' }],
      }),
    });
  yield* livedKitchenHours(s, tasks, d + 1920);
}

/** The people still with the lokanta (a cook who left is no longer lived). */
function livePeople(s: GameState): Person[] {
  return s.people.filter((p) => !s.crew.find((m) => m.id === p.id)?.left);
}

/** Live the hours after a service: home, a late meal, the evening review. */
function* nightHours(s: GameState, n: number): Slices<void> {
  const d = nightStart(n);

  const people = [...livePeople(s), s.chef];
  yield* livedKitchenHours(
    s,
    people.flatMap((person) => [
      {
        person,
        at: Math.max(person.now + 4, d + 1325),
        affordance: offer('meal', { duration: 30, advertises: { food: 0.5, water: 0.5 } }),
      },
      {
        person,
        at: Math.max(person.now + 30, d + 1360),
        affordance: offer('rest', { duration: 30, advertises: { rest: 0.3 } }),
      },
    ]),
    Math.max(d + 1385, ...people.map((p) => p.now + 65)),
  );
}

function* sleepHours(s: GameState, n: number): Slices<void> {
  const d = nightStart(n);

  const people = [...livePeople(s), s.chef],
    at = Math.max(d + 1410, ...people.map((p) => p.now));
  yield* livedKitchenHours(
    s,
    people.map((person) => ({
      person,
      at,
      affordance: offer('sleep', {
        mode: 'sleep',
        duration: 540,
        effort: 0,
        advertises: { sleep: 1, rest: 0.5 },
      }),
    })),
    at + 540,
  );
}

/** Cold dishes that Dilek prepares before opening, on the day after the chef let her go to her mother. */
const EARLY_SALADS = 12;

function startNight(s: GameState, n: number) {
  const pl = planOf(n);
  s.night = n;
  s.phase = 'service';
  s.minute = openAt(n) - 5;
  s.request = null;
  s.tableAsk = null;
  s.apron = null;
  s.myWay = null;
  s.lastAnswer = null;
  s.sunday = null;

  if (s.board?.agreed) s.previousBoard = structuredClone(s.board.rows);
  s.board = { rows: [], agreed: false };
  s.staffing = [];
  s.phase = 'board';

  const firstId = (s.tickets.at(-1)?.id ?? 0) + 1;
  const count = Math.max(8, pl.tables - s.raises) + (pl.anniversary ? anniversaryGuests(s) : 0);
  s.tickets = rollTickets(s.seed, n, firstId, count, s.price);

  if (n === 1) {
    for (const [i, t] of s.tickets.slice(0, 3).entries()) t.at = openAt(n) + 1 + i * 8;
    s.tickets.sort((a, b) => a.at - b.at || a.id - b.id);
  }

  s.plates = { clean: PLATES, pile: 0, dirty: [] };
  s.work = { grill: 0, cold: 0, oven: 0 };
  s.oven = { heat: 0 };
  for (const line of pl.intro) say(s, 'narrator', line, 'journal');
  if (s.pace === 'nevin') for (const t of s.tickets) t.patience = 38;
  // One early booking overlaps the default grill meal. A different break or relief saves it.
  if (n <= 3) {
    const early = required(s.tickets[3]);
    early.at = nightStart(n) + 18 * 60 + 12;
    early.grill = 2;
    early.cold = 1;
    early.patience = 12;
    s.tickets.sort((a, b) => a.at - b.at || a.id - b.id);
    say(
      s,
      'narrator',
      'An early table needs its meal by 18:24. Keep the grill and cold side covered at 18:12, or the table will leave without paying ₺40.',
      'journal',
    );
  }

  const mother = s.reports.at(-1)?.request;
  if (mother?.kind === 'mother' && cookOf(s, mother.who) && !memberOf(s, mother.who).left) {
    if (mother.answer === 'yes') {
      // She pays the evening back: the first salads are ready before the doors open.
      let ready = EARLY_SALADS;
      for (const t of s.tickets) {
        if (t.cold > ready) continue;
        t.doneCold = t.cold;
        ready -= t.cold;
      }
      say(s, 'dilek', MOTHER_NEXT_DAY.yes, 'answer');
      say(
        s,
        'narrator',
        `Dilek came in early. The first ${EARLY_SALADS - ready} cold dishes are ready.`,
        'journal',
      );
    } else say(s, 'dilek', mother.answer === 'no' ? MOTHER_NEXT_DAY.no : MOTHER_NEXT_DAY.none, 'answer');
  }

  if (pl.week >= 2) addRegulars(s, pl);
  addParties(s);
  if (pl.wedding) {
    const w = pl.wedding;
    s.tickets.unshift({
      id: Math.max(firstId, ...s.tickets.map((t) => t.id)) + 1,
      table: 0,
      at: openAt(n),
      grill: w.grill,
      cold: w.cold,
      oven: w.oven,
      doneGrill: 0,
      doneCold: 0,
      doneOven: 0,
      patience: 9999,
      price: w.pay,
      due: nightStart(n) + w.due,
      status: 'waiting',
    });
  }
  for (const m of s.crew) {
    if (!s.cooks.find((c) => c.id === m.id)) s.cooks.push(blankCook(m.id));
    const c = cookOf(s, m.id);
    const p = personOf(s, m.id);
    c.here = !m.left && m.since <= pl.week && m.offDay !== pl.weekday && !(pl.n === 1 && m.id === 'rafi');
    c.gone = false;
    c.pending = null;
    c.cover = null;
    c.deferred = null;
    c.breakDeferred = null;
    c.idleUntil = s.minute;
    c.progress = 0;
    c.made = 0;
    c.remembered = false;
    c.night = blankNight();
    delete c.mealContinuationUntil;
    c.promise = null;
    c.detour = null;
    delete c.leavesAt;
    if (isFirstOfWeek(n)) {
      c.pushedBefore = (c.pushedBefore ?? 0) / 2 + c.week.complied;
      c.week = { complied: 0, insisted: 0, nights: 0 };
    }
    if (!c.here) continue;
    c.trustAtOpen = trustOf(p);
    tick(p, Math.max(p.now, s.minute));
  }
  kitchenNight(s);
  if (pl.n === 5 || pl.call) {
    const dilek = s.crew.find((m) => m.id === 'dilek' && !m.left) ? personOf(s, 'dilek') : null;
    // Dilek's mother lives alone; tonight she will call.
    if (dilek && cookOf(s, 'dilek').here)
      promise(dilek, {
        kind: 'promise',
        toId: 'mother',
        label: 'going to my mother',
        actions: ['home'],
        from: nightStart(n) + 19 * 60 + 45,
        until: nightStart(n) + 21 * 60,
        importance: 0.75,
      });
  }
}

const isFirstOfWeek = (n: number) => n === 1 || planOf(n - 1).week !== planOf(n).week;

function anniversaryGuests(s: GameState): number {
  let extra = 2;
  for (const r of REGULARS) {
    const st = s.regulars[r.id];
    if (!st) continue;
    if (st.tab === 'forgiven') extra += 2;
    if (st.regard > 0.75) extra += 1;
  }
  return extra;
}

function addRegulars(s: GameState, pl: NightPlan) {
  const d = nightStart(pl.n);
  let id = Math.max(0, ...s.tickets.map((t) => t.id)) + 1;
  for (const r of REGULARS) {
    if (!r.weekdays.includes(pl.weekday)) continue;
    if (partiesTonight(s).some((b) => partyOf(b.party)?.regular === r.id)) continue;
    const st = s.regulars[r.id] as RegularState;
    if (st.regard < 0.3) {
      if (st.visits > 0) say(s, 'narrator', `${r.name} didn’t come tonight.`, 'journal');
      continue;
    }
    const mk = (at: number, friend: boolean): Ticket => ({
      id: id++,
      table: 1 + Math.floor(hashUnit(s.seed, 18, pl.n, r.id.length) * 9),
      at,
      grill: r.order.grill ?? 0,
      cold: r.order.cold ?? 0,
      oven: pl.oven ? (r.order.oven ?? 0) : 0,
      doneGrill: 0,
      doneCold: 0,
      doneOven: 0,
      patience: s.pace === 'nevin' ? 38 : (r.patience ?? weekOf(pl.week).patience),
      price: s.price + PIDE_PRICE * (pl.oven ? (r.order.oven ?? 0) : 0),
      regular: r.id,
      friend,
      status: 'waiting',
    });
    s.tickets.push(mk(d + r.at, false));
    if (st.friendNext) {
      s.tickets.push(mk(d + r.at + 4, true));
      st.friendNext = false;
    }
  }
  s.tickets.sort((a, b) => a.at - b.at || a.id - b.id);
}

// ---------- offers ----------

function offer(id: string, over: Partial<Affordance> = {}): Affordance {
  return { id, action: id, label: id, duration: 20, effort: 0.05, advertises: {}, ...over };
}

function remainingRush(s: GameState): number {
  // Until the rush ends (or the hour after it), capped at two hours: what a cook can see ahead.
  const rushEnd = nightStart(s.night) + RUSH_TO + 30;
  return Math.min(120, Math.max(0, rushEnd - s.minute));
}

const LABEL: Record<Verb, string> = {
  grill: 'work the grill',
  cold: 'work the cold side',
  dish: 'wash plates',
  oven: 'mind the oven',
  break: 'take ten out back',
  eat: 'eat something',
  home: 'go home',
};

/** Whether a cook counts as in the kitchen: on a station, at the pass, or between jobs. */
export function inKitchen(s: GameState, id: CookId): boolean {
  const c = cookOf(s, id);
  if (!c.here || c.gone) return false;
  const a = personOf(s, id).activity;
  if (['room', 'explain-wait', 'clear-table'].includes(a?.affordanceId ?? '')) return false;
  return !a || (!OFF_LINE.includes(a.affordanceId) && a.affordanceId !== 'pray' && a.affordanceId !== 'skim');
}

/** Whether the chef can ask this cook to talk now. */
export function contactAvailable(s: GameState, who: CookId, topic: 'check-in' | 'follow-up'): boolean {
  return (
    s.people.some((p) => p.id === who) &&
    s.crew.some((m) => m.id === who && !m.left) &&
    inKitchen(s, who) &&
    (topic !== 'follow-up' || !!heardTopic(s, who)) &&
    attentionAvailable(s, who) &&
    !['conversation', 'no-replies', 'resign'].includes(personOf(s, who).activity?.affordanceId ?? '')
  );
}

/** Who else is in the kitchen right now. */
export function othersIn(s: GameState, id: CookId): CookId[] {
  return onShift(s).filter((x) => x !== id && inKitchen(s, x));
}

/** Stations on tonight's menu. */
export function stationsTonight(s: GameState): Station[] {
  const pl = plan(s);
  return STATIONS.filter((st) => (st === 'dish' ? pl.dish : st === 'oven' ? pl.oven : true));
}

export function offersFor(s: GameState, id: CookId, requested?: Verb): Affordance[] {
  const all = everyOffer(s, id, requested);
  const c = cookOf(s, id);
  // A cook who gave their word, or is asked for it at the plan, weighs one job against another. Their body and
  // their prayer have their own announced time (`promiseMinute`), so those are no reason to walk off.
  if (s.phase !== 'board' && !(c.promise && s.minute < c.promise.until)) return all;
  const running = personOf(s, id).activity?.affordanceId;
  const called = s.request?.state === 'yes' && s.request.who === id ? s.request.kind : '';
  const asked = [
    requested,
    c.pending?.verb,
    c.pending?.s.affordanceId,
    called,
    ...(running === 'toilet' || running === 'pray' ? [running] : []),
  ];
  // With little waiting at their own station, staying there is no answer to a request for help.
  const helps = [requested, c.pending?.verb].some(
    (v) => v && isStation(v) && v !== c.promise?.station && all.some((a) => a.id === v),
  );
  const idle =
    helps && c.promise && waitingAt(s, c.promise.station) <= (c.promise.station === 'dish' ? 3 : 1);
  const kept = all.filter(
    (a) => asked.includes(a.id) || (!LEAVES_THE_LINE.includes(a.id) && !(idle && isStation(a.id))),
  );
  return kept.length ? kept : all;
}

const LEAVES_THE_LINE = ['toilet', 'break', 'eat', 'wait', 'home', 'smoke', 'phone', 'skim', 'pray', 'apron'];

function everyOffer(s: GameState, id: CookId, requested?: Verb): Affordance[] {
  const p = personOf(s, id);
  const m = memberOf(s, id);
  const left = remainingRush(s);
  const asked = requested ?? cookOf(s, id).pending?.verb;
  const list: Affordance[] = [];
  for (const st of stationsTonight(s)) {
    // Nobody leaves their own work to wash while there are plates enough, unless the chef asks or they gave their word.
    if (
      st === 'dish' &&
      s.phase === 'service' &&
      m.home !== 'dish' &&
      asked !== 'dish' &&
      p.activity?.affordanceId !== 'dish' &&
      cookOf(s, id).promise?.station !== 'dish' &&
      s.plates.clean > FEW_PLATES
    )
      continue;
    const effort = st === 'grill' ? 0.75 : st === 'cold' ? 0.58 : st === 'oven' ? 0.66 : 0.62;
    const a = offer(st, {
      label: LABEL[st],
      duration: asked === st ? askedUntil(s, id, st) - s.minute : 25,
      effort,
      focus: 0.5,
      placeId: 'line',
      skill: { id: st, difficulty: st === 'grill' ? 0.5 : st === 'oven' ? 0.45 : 0.35 },
      // Honest per person: a station you are good at feels like competence; your own station, like standing.
      // Work waiting on the rail pulls a cook to it (they can all see the tickets); an idle station pulls less.
      advertises: {
        competence: 0.1 + 0.35 * (p.skills[st]?.level ?? 0.3),
        esteem: st === m.home ? 0.2 : 0.05,
        belonging: 0.05,
        meaning: 0.2 * Math.min(1, waitingAt(s, st) / (st === 'dish' ? 6 : 3)),
      },
      tags: ['work'],
      // Paid by the hour: a stretch on the line is a stretch of wages.
      material: HF_WAGE,
    });
    if (left > 45 && asked !== st)
      a.followedBy = [{ label: 'the rest of the rush', duration: left - 25, effort: effort * 0.9 }];
    list.push(a);
  }
  // Somebody stays on the line: the last cook in the kitchen is not offered a way off it.
  const canLeave = othersIn(s, id).length > 0;
  if (canLeave) {
    list.push(
      offer('toilet', { label: 'use the bathroom', duration: 3, effort: 0, advertises: { relief: 0.4 } }),
    );
    list.push(
      offer('break', {
        action: 'rest',
        label: LABEL.break,
        duration: 10,
        effort: 0,
        advertises: { rest: 0.35, leisure: 0.1 },
      }),
    );
    list.push(
      offer('eat', { label: LABEL.eat, duration: 12, effort: 0, advertises: { food: 0.5, water: 0.4 } }),
    );
  }
  list.push(offer('wait', { label: 'catch my breath', duration: 5, effort: 0, advertises: {} }));
  // The crew rule holds for going home too: the last cook in leaves only with leave given, or once the rail is empty.
  const released = s.request?.who === id && s.request.state === 'yes';
  const railEmpty = !s.tickets.some((t) => t.status === 'open' || t.status === 'waiting');
  if (canLeave || released || railEmpty)
    list.push(
      offer('home', { label: LABEL.home, duration: 30, effort: 0.1, advertises: { rest: 0.5, sleep: 0.2 } }),
    );
  if (canLeave && id === 'dilek')
    list.push(
      offer('smoke', {
        label: 'have a cigarette in the yard',
        duration: 7,
        effort: 0,
        placeId: 'line',
        advertises: { leisure: 0.25, relief: 0.1 },
      }),
    );
  if (canLeave && id === 'murat')
    list.push(
      offer('phone', {
        label: 'check the score out back',
        duration: 6,
        effort: 0,
        placeId: 'line',
        advertises: { leisure: 0.3 },
      }),
    );
  if (
    canLeave &&
    s.request?.state === 'yes' &&
    s.request.who === id &&
    s.request.kind === 'phone' &&
    !s.request.rang
  )
    list.push(
      offer('phone', {
        label: 'ring my mother',
        duration: 5,
        effort: 0,
        advertises: { belonging: 0.3, relief: 0.2 },
      }),
    );
  if (id === 'rafi' && s.night >= 3 && s.jarPlace === 'counter' && s.jar >= 10)
    list.push(
      offer('skim', {
        label: 'take a few notes from the jar',
        duration: 2,
        effort: 0,
        placeId: 'line',
        material: 3,
        advertises: {},
        norms: [{ normId: 'theft', relation: 'violates' }],
      }),
    );
  const mm = s.minute - nightStart(s.night);
  const praying = p.activity?.affordanceId === 'pray';
  if (id === 'selim' && ((mm >= 18 * 60 + 35 && mm <= 19 * 60 + 15) || praying))
    list.push(
      offer('pray', {
        label: 'pray maghrib',
        duration: 8,
        effort: 0,
        advertises: { meaning: 0.3 },
        norms: [{ normId: 'salah', relation: 'fulfills' }],
      }),
    );
  // Nevin's apron, on the anniversary: offered to Selim, never asked for. What it means to him rises with what
  // he has come to think of the chef (an honest, per-person advertisement).
  if (id === 'selim' && plan(s).anniversary && mm >= 19 * 60 + 10 && mm <= 21 * 60 && !s.apron) {
    const warmth = Math.max(0, trustOf(p) - 0.45);
    list.push(
      offer('apron', {
        label: 'tie on Nevin’s apron and call the pass',
        duration: 90,
        effort: 0.35,
        placeId: 'line',
        advertises: { meaning: 0.15 + 1.6 * warmth, belonging: 0.1 + 1.2 * warmth, esteem: 0.2 },
      }),
    );
  }
  list.push(...kitchenOffers(s, id));
  return list;
}

// ---------- the telegraph ----------

export interface Hint {
  verb: Verb;
  verdict: SuggestionResolution['verdict'];
  says: string;
  short: string;
  /** The chef's guess about a cook they do not know yet (pencil). */
  guess: boolean;
}

/** Jobs the chef can ask for tonight. */
export function verbsTonight(s: GameState): Verb[] {
  return [...stationsTonight(s), 'break', 'eat', 'home'];
}

/**
 * What each cook would likely say to each verb, right now. Pure: no state change, no randomness.
 * `only` asks about one verb; each verb's answer is independent, so it equals that entry of the full list.
 */
export function hints(s: GameState, id: CookId, insist = false, only?: Verb): Hint[] {
  const p = personOf(s, id);
  const m = memberOf(s, id);
  const verbs = verbsTonight(s);
  const visit = p.activity && s.minute < p.activity.endsAt ? p.activity.affordanceId : '';
  return (only === undefined ? verbs : verbs.filter((v) => v === only)).map((verb) => {
    if (visit === 'toilet' || visit === 'pray') {
      const says = voiceOf(id).first[visit === 'pray' ? 'prayer' : 'bathroom'] ?? voiceOf(id).notNow;
      return {
        verb,
        verdict: 'deferred',
        says,
        short: visit === 'pray' ? 'after the sunset prayer' : 'after the bathroom',
        guess: false,
      };
    }
    const offers = offersFor(s, id, verb);
    const sug = suggestion(verb, insist);
    // Nevin's established cooks are known. New hires use the chef's growing impression.
    if (!m.founder) {
      const g = predictAs(s.chef, p, offers, sug);
      return {
        verb,
        verdict: g.resolution.verdict,
        says: answerWords(s, p, g.resolution, verb)?.text || g.resolution.says,
        short: crewShort(s, id, verb, offers) ?? shortOf(g.resolution, s, p, verb),
        guess: g.confidence < 0.6,
      };
    }
    const r = predict(p, offers, sug);
    return {
      verb,
      verdict: r.verdict,
      says: answerWords(s, p, r, verb)?.text || r.says,
      short: crewShort(s, id, verb, offers) ?? shortOf(r, s, p, verb),
      guess: false,
    };
  });
}

/** The crew rule, as the cook would put it: who is already out back. */
function crewShort(s: GameState, id: CookId, verb: Verb, offers: Affordance[]): string | null {
  if ((verb !== 'break' && verb !== 'eat' && verb !== 'home') || offers.some((o) => o.id === verb))
    return null;
  const out = onShift(s)
    .filter((x) => x !== id && !inKitchen(s, x))
    .map((x) => nameOf(s, x));
  return out.length ? `not now, ${listOf(out)} stepped out` : 'someone must stay';
}

const afterless = (label: string) => label.replace(/^after I /, '');

/** A remembered break deferral keeps the reason HF originally gave until that break ends. */
function answerWords(s: GameState, p: Person, r: SuggestionResolution, verb: Verb) {
  const remembered = cookOf(s, p.id).breakDeferred;
  if (
    ['deferred', 'modified'].includes(r.verdict) &&
    remembered?.verb === verb &&
    s.minute < remembered.endsAt &&
    remembered.reason
  )
    return { text: remembered.reason, short: remembered.short ?? 'not now' };
  return suggestionWords(p, r, verb);
}

function shortOf(r: SuggestionResolution, s: GameState, p: Person, verb: Verb): string {
  const words = answerWords(s, p, r, verb);
  if (words) return words.short;

  switch (r.verdict) {
    case 'assented':
      return 'yes';
    case 'complied':
      return 'if I must';
    case 'deferred':
      return r.counterOffer?.label ? `after I ${afterless(r.counterOffer.label)}` : 'not now';
    case 'modified':
      return r.counterOffer?.label ? `I’d rather ${r.counterOffer.label}` : 'something else';
    case 'refused':
      return r.kind === 'cannot' ? 'I cannot' : 'no';
    default:
      return '';
  }
}

const suggestion = (verb: Verb, insist = false): Suggestion => ({
  voiceId: CHEF,
  affordanceId: verb,
  strength: insist ? INSIST : ASK,
  insist,
});

// ---------- inputs ----------

/** Answers and short talks take effect in the minute they are given. A request for a job is heard in the next one. */
const AT_ONCE: readonly Input['kind'][] = [
  'cast-invite',
  'cast-talk',
  'kitchen-task',
  'clear-table',
  'grill-lesson',
  'replacement',
  'cast-release',
  'staff',
  'answer',
  'table',
];

export function queueInput(s: GameState, input: NewInput): void {
  s.inputs.push({ ...input, at: s.minute } as Input);
  if (s.phase !== 'service' || AT_ONCE.includes(input.kind)) applyPending(s);
}

/** `queueInput` in short pieces. Until it finishes, this state belongs to it alone. */
export function* queueInputSlices(s: GameState, input: NewInput): Slices<void> {
  if (!['open', 'board'].includes(input.kind) || s.phase === 'service') {
    queueInput(s, input);
    return;
  }
  s.inputs.push({ ...input, at: s.minute } as Input);
  yield* applyPendingSlices(s);
}

function applyPending(s: GameState) {
  drain(applyPendingSlices(s));
}

function* applyPendingSlices(s: GameState): Slices<void> {
  while (s.applied < s.inputs.length) {
    const inp = s.inputs[s.applied] as Input;
    if (inp.at > s.minute) break;
    s.applied += 1;
    if (inp.kind === 'open') yield* openSlices(s);
    else if (inp.kind === 'board' && s.phase === 'board') yield* agreeBoard(s, inp.rows);
    else apply(s, inp);
  }
}

function apply(s: GameState, inp: Input) {
  switch (inp.kind) {
    case 'kitchen-task':
      kitchenTask(s, inp.who, inp.task);
      return;
    case 'replacement':
      if (
        s.kitchen?.supply.failed &&
        !s.kitchen.supply.replacement &&
        s.phase === 'service' &&
        s.till >= 240
      ) {
        s.till -= 240;
        s.kitchen.supply.replacement = { paid: 240, arrives: s.minute + 45, delivered: false };
        say(
          s,
          'narrator',
          'The replacement lamb costs ₺240. The van needs 45 minutes. The wedding deadline stays at eight.',
          'journal',
        );
      }
      return;
    case 'cast-invite': {
      if (
        s.night !== 1 ||
        s.phase !== 'board' ||
        s.minute !== openAt(1) - 5 ||
        s.crew.some((m) => m.id === inp.who) ||
        s.inputs.slice(0, s.applied - 1).some((i) => i.kind === 'cast-invite' && i.who === inp.who)
      )
        return;
      const initial = s.castChapter?.portable?.[inp.who]
          ? stageRetainedVisitor(
              s.seed,
              inp.who,
              required(s.castChapter.portable[inp.who]),
              communityRun(s.chef).now,
            )
          : s.castChapter?.actors[inp.who],
        t = hireTemplate(inp.who);
      if (!initial || !t || initial.now !== s.minute || initial.activity) return;
      const p = initial;
      const facts = s.castChapter?.facts[inp.who];
      const choice = decide(
        p,
        [
          offer('kitchen-job', {
            label: 'take the paid kitchen work',
            duration: 1,
            effort: 0,
            advertises: { competence: 0.2, belonging: 0.1 },
            material: t.wage / 10,
          }),
          offer('keep-own-plans', {
            label: 'keep my own plans',
            duration: 1,
            effort: 0,
            advertises: {
              autonomy: facts?.availableForExtraWork ? 0.1 : 0.4,
              rest: facts?.startsAtHome ? 0.25 : 0.05,
              competence: facts?.availableForExtraWork ? 0 : 0.2,
            },
          }),
        ],
        { now: s.minute },
      );
      if (choice.chosenAffordanceId !== 'kitchen-job') {
        s.visitorDecisions ??= {};
        s.visitorDecisions[inp.who] = { chosen: choice.chosenAffordanceId };

        say(s, p.id, 'I’ll keep my own plans today. My own story stays as it was in the notebook.', 'answer');
        return;
      }
      const accepted = s.castChapter?.portable?.[inp.who]
        ? arriveStagedVisitor(
            s.chef,
            p,
            required(s.castChapter.portable[inp.who]),
            required(CAST.find((c) => c.castId.split('.')[2] === inp.who)).castId,
          )
        : p;
      if (p !== accepted) {
        s.visitorDecisions ??= {};
        s.visitorDecisions[inp.who] = { chosen: choice.chosenAffordanceId };
      }
      acceptKitchenShift(accepted, s.minute);
      s.people.push(accepted);
      s.crew.push({
        id: t.id,
        castId: required(CAST.find((c) => c.castId.split('.')[2] === t.id)).castId,
        name: t.name,
        home: t.home,
        founder: false,
        since: 1,
        wage: t.wage,
        template: t.id,
      });
      s.cooks.push(blankCook(t.id));
      const cook = cookOf(s, t.id);
      cook.here = true;
      cook.trustAtOpen = trustOf(accepted);
      if (facts?.startsAtHome)
        cook.pending = { s: { voiceId: CHEF, affordanceId: 'eat', strength: 0.5 }, verb: 'eat', quiet: true };
      glimpsePerson(s.chef, accepted, s.minute, 1);
      say(
        s,
        accepted.id,
        'I’ll take the paid kitchen work. I still keep my own promises, and I still leave at my usual time.',
        'answer',
      );
      return;
    }
    case 'cast-release': {
      const p = s.people.find((p) => p.id === inp.who);
      if (!p || p.activity || !['evening', 'sunday', 'end'].includes(s.phase)) return;
      for (const c of p.agenda.commitments)
        if (c.toId === CHEF && c.label === 'my shift' && c.status === 'pending') releaseCommitment(p, c.id);
      s.releasedCast ??= [];
      const alreadyReleased = s.releasedCast.includes(p.id);
      if (!alreadyReleased) s.releasedCast.push(p.id);
      const establishedSource =
        s.castChapter?.authority === AUTHORITY && Array.isArray(s.castChapter.skipped);
      const skippedSource = s.castChapter?.skipped?.some((castId) => castId.split('.')[2] === p.id);
      if (!alreadyReleased && establishedSource && !skippedSource) {
        s.releasedCastProjections ??= {};
        if (!s.releasedCastProjections[p.id]) {
          try {
            s.releasedCastProjections[p.id] = hf4ReleaseProjection(p);
          } catch (error) {
            s.releasedCastProjections[p.id] = {
              unavailable:
                error instanceof Error ? error.message : 'This history cannot be carried to another story.',
              sourceAt: communityRun(p).now,
            };
            say(
              s,
              p.id,
              'This saved history cannot be carried to another story. Keep this notebook.',
              'answer',
            );
          }
        }
      }
      const m = s.crew.find((m) => m.id === p.id);
      if (m) m.left = { night: s.night, words: 'The chef has released me from my kitchen shifts.' };
      s.said.push({
        at: s.minute,
        who: 'chef',
        kind: 'journal',
        text: `${p.name}, you do not have to work any more kitchen shifts. Your own duties still stand.`,
      });
      return;
    }
    case 'clear-table':
      clearTable(s, inp.who, inp.ticket);
      return;
    case 'cast-talk': {
      if (inp.choice !== 'leave' && !(inp.choice === 'listen')) {
        kitchenTask(
          s,
          inp.who,
          inp.choice === 'follow-up' ? 'follow-up' : inp.choice === 'invite' ? 'private' : 'conversation',
          inp.topic,
        );
        return;
      }
      const p = s.people.find((p) => p.id === inp.who);
      if (
        !p ||
        (p.activity && s.phase === 'service') ||
        s.privateAccounts?.[inp.who] ||
        s.said.some((line) => line.who === inp.who && line.text === PRIVATE_CLUES[inp.who]) ||
        !inKitchen(s, inp.who) ||
        !s.crew.some((m) => m.id === inp.who && !m.left) ||
        s.inputs
          .slice(0, s.applied - 1)
          .some((i) => i.kind === 'cast-talk' && i.who === inp.who && i.choice === 'listen')
      )
        return;
      if (inp.choice === 'listen') {
        s.said.push({ at: s.minute, who: p.id, kind: 'journal', text: PRIVATE_CLUES[p.id] ?? '' });
        recordPrivateAccount(s, p.id, s.minute);
      }
      return;
    }
    case 'pace':
      if (s.applied === 1 && inp.value === 'nevin') s.pace = 'nevin';
      return;
    case 'grill-lesson':
      grillLesson(s, inp.learner);
      return;
    case 'board':
      if (s.phase === 'board') drain(agreeBoard(s, inp.rows));
      return;
    case 'staff': {
      if (s.phase !== 'service') return;
      const decision = s.staffing?.find((d) => d.id === inp.id && d.state === 'asking');
      if (!decision) return;
      if (inp.cover === null) decision.state = 'left';
      else if (!staffingOptions(s, decision).includes(inp.cover)) {
        // The click went stale before it was applied. This is the game's notice, not the cook's
        // answer: nobody was asked, so no refusal is recorded and the question stays open.
        say(
          s,
          'narrator',
          `${nameOf(s, inp.cover)} is no longer on the list for ${VERB_WORD[decision.station]}. Nobody was asked. Choose again, or leave it empty.`,
          'journal',
        );
      } else {
        const cover = cookOf(s, inp.cover);
        const accepted = takeStation(s, cover, decision.station, decision.until, false);
        if (accepted.accepted) {
          decision.state = 'covered';
          decision.cover = inp.cover;
        } else {
          // Their no counts for this absence, so nobody is asked the same thing twice.
          decision.refused = [...(decision.refused ?? []), inp.cover];
          say(s, inp.cover, voiceOf(inp.cover).cannotCover, 'answer');
        }
      }
      return;
    }
    case 'ask': {
      if (s.phase !== 'service') return;
      const c = s.cooks.find((x) => x.id === inp.cook);
      if (!c?.here || c.gone) return;
      const p = personOf(s, inp.cook);
      if (!attentionAvailable(s, inp.cook)) return;
      if (['no-replies', 'resign', 'conversation'].includes(p.activity?.affordanceId ?? '')) return;

      c.night.asked += 1;
      if (inp.insist) {
        c.night.insisted += 1;
        c.week.insisted += 1;
      }
      c.pending = { s: suggestion(inp.verb, inp.insist), verb: inp.verb, counter: inp.counter };
      c.deferred = null;
      // A cook asked during a bathroom visit or a prayer answers and goes on with it. Interrupting it made it
      // start again from the beginning, so asking twice could cost Selim his prayer time.
      if (p.activity && !['toilet', 'pray'].includes(p.activity.affordanceId))
        interrupt(p, s.minute, 'voice:chef');
      return;
    }
    case 'jar': {
      if (s.phase !== 'evening' || s.night !== 3 || s.jarDecided) return;
      s.jarDecided = true;
      jarChoice(s, inp.choice);
      return;
    }
    case 'answer': {
      if (s.phase !== 'service' || s.request?.state !== 'asking') return;
      answerRequest(s, inp.choice);
      return;
    }
    case 'table': {
      if (s.phase === 'service') answerTable(s, inp.choice);
      return;
    }
    case 'choose': {
      if (s.phase !== 'sunday' || !s.sunday) return;
      choose(s, inp.key, inp.value);
      return;
    }
    case 'open':
      drain(openSlices(s));
      return;
  }
}

/** Open the doors, or live the days until the next page. */
function* openSlices(s: GameState): Slices<void> {
  if (s.phase === 'board' && s.board?.agreed) {
    s.phase = 'service';
    return;
  }
  if (s.phase === 'evening') {
    if (s.lost) {
      s.phase = 'end';
      return;
    }
    if (isLastOfWeek(s.night)) yield* enterSunday(s);
    else yield* nextNight(s);
  } else if (s.phase === 'sunday') {
    if (s.night >= LAST_NIGHT) {
      s.phase = 'end';
      return;
    }
    yield* leaveSunday(s);
  }
}

function jarChoice(s: GameState, choice: 'move' | 'talk' | 'leave') {
  if (choice === 'move') {
    s.jarPlace = 'pass';
    say(
      s,
      'narrator',
      'I moved the tip jar to the pass, where I can see it. Rafi watched me carry it and said nothing.',
      'journal',
    );
  } else if (choice === 'talk') {
    s.talkedToRafi = true;
    const rafi = personOf(s, 'rafi');
    perceive(rafi, [
      {
        at: rafi.now,
        channel: 'told',
        kind: 'advice',
        actorId: CHEF,
        targetId: 'rafi',
        salience: 0.9,
        valence: 0.2,
        summary: 'the chef said: when the jar calls you, go scrub the trays, and we split it on Saturday',
      },
    ]);
    learnPromptingResponse(rafi, { id: 'trays', kind: 'redirect', practice: 0.2 });
    say(s, 'narrator', 'I sat with Rafi on the back step. I did not say the word thief.', 'journal');
    say(s, 'rafi', 'When the jar tempts me, I’ll go and scrub the trays. Okay, Chef.', 'answer');
  } else say(s, 'narrator', 'I left the tip jar where it was.', 'journal');
}

// ---------- requests ----------

function requestKind(s: GameState, r: RequestPlan): { kind: string; who: CookId } | null {
  if (r.who !== 'hire') return { kind: r.kind, who: r.who };
  const hire = [...s.crew].reverse().find((m) => !m.founder && !m.left && cookOf(s, m.id).here);
  if (!hire) return null;
  const kind = hire.template === 'can' ? 'eat-first' : hire.template === 'hulya' ? 'my-way' : 'leave-early';
  return { kind, who: hire.id };
}

export function requestText(s: GameState, rq: Request): string {
  const lines = REQUEST_LINES[rq.kind];
  if (lines?.ask) return lines.ask;
  return hireTemplate(memberOf(s, rq.who).template ?? '')?.asks ?? '';
}

function releaseShift(p: Person, now: number) {
  for (const c of p.agenda.commitments)
    if (c.status === 'pending' && c.label === 'my shift' && c.from <= now + 60 && now < c.until)
      releaseCommitment(p, c.id);
}

/** Minutes a cook waits for an answer before deciding for themselves. */
const REQUEST_WAIT: Record<string, number> = { mother: 6, phone: 10 };

/** Nobody answered: Dilek goes to her mother anyway; anyone else lets it drop. Both cost more trust than a no. */
function ignoreRequest(s: GameState) {
  const rq = s.request as Request;
  rq.ignored = true;
  answerRequest(s, rq.kind === 'mother' ? 'yes' : 'no', true);
}

function answerRequest(s: GameState, choice: 'yes' | 'no', ignored = false) {
  const rq = s.request as Request;
  rq.state = choice;
  const p = personOf(s, rq.who);
  const c = cookOf(s, rq.who);
  const lines = REQUEST_LINES[rq.kind];
  if (ignored) {
  } else if (choice === 'yes') {
    socialEvent(p, { at: s.minute, kind: 'help', otherId: CHEF, byMe: false, magnitude: 0.6 });
  }
  if (lines)
    say(
      s,
      rq.who,
      ignored
        ? rq.kind === 'mother'
          ? 'I can’t wait for you, Chef. I’m going.'
          : 'Never mind. Forget I asked.'
        : choice === 'yes'
          ? lines.yes
          : lines.no,
      'answer',
    );
  const d = nightStart(s.night);
  switch (rq.kind) {
    case 'mother':
      if (choice === 'yes') {
        releaseShift(p, s.minute);
        c.pending = { s: { voiceId: CHEF, affordanceId: 'home', strength: 0.8 }, verb: 'home', quiet: true };
      } else {
        c.night.asked += 1;
        // She stays where she is until nine, and then she goes.
        c.leavesAt = d + 21 * 60;
        const station = c.promise?.station ?? 'cold';
        c.promise = { station, until: c.leavesAt };
        if (c.cover) c.cover.until = Math.min(c.cover.until, c.leavesAt);
        else resumeBoardStation(s, c, station);
      }
      break;
    case 'advance':
      if (choice === 'yes') s.till -= 50;
      break;
    case 'phone':
      if (choice === 'yes')
        c.pending = {
          s: { voiceId: CHEF, affordanceId: 'phone', strength: 0.8 },
          verb: 'break',
          quiet: true,
        };
      break;
    case 'leave-early':
      if (choice === 'yes') {
        releaseShift(p, s.minute);
        promise(p, {
          kind: 'promise',
          toId: 'self',
          label: 'going at nine',
          actions: ['home'],
          from: d + 21 * 60,
          until: d + 21 * 60 + 40,
          importance: 0.6,
        });
        c.leavesAt = d + 21 * 60;
        if (c.promise) c.promise.until = c.leavesAt;
      }
      break;
    case 'eat-first':
      if (choice === 'yes')
        c.pending = { s: { voiceId: CHEF, affordanceId: 'eat', strength: 0.8 }, verb: 'eat', quiet: true };
      break;
    case 'my-way':
      if (choice === 'yes') s.myWay = rq.who;
      break;
  }
  if (p.activity && c.pending) interrupt(p, s.minute, 'voice:chef');
}

// ---------- the minute ----------

/** Advance one sim minute of service. */
export function step(s: GameState): void {
  drain(stepSlices(s));
}

/** The same minute. The closing minute also lives the hours after the service, so it pauses on the way. */
export function* stepSlices(s: GameState): Slices<void> {
  if (s.phase !== 'service') return;
  applyPending(s);
  const m = s.minute;
  const pl = plan(s);
  kitchenMinute(s);
  for (const t of s.tickets) if (t.status === 'waiting' && t.at <= m) arrive(s, t);
  scripted(s, m, pl);
  if (s.request?.state === 'asking' && m - s.request.at >= (REQUEST_WAIT[s.request.kind] ?? 12))
    ignoreRequest(s);
  for (const c of s.cooks) {
    if (!c.here) continue;
    if (c.gone) {
      // A cook who went home finishes going home (so a promise kept by leaving is kept).
      const p = personOf(s, c.id);
      if (p.activity && m >= p.activity.endsAt) endActivity(p, 'completed', m);
      continue;
    }
    cookMinute(s, c);
    noteMeal(s, c);
  }

  produce(s);
  detectBoardGaps(s);
  pass(s);

  for (const t of s.tickets) {
    if (t.status !== 'open') continue;
    if (t.due !== undefined) {
      if (m > t.due + 60) {
        t.status = 'walked';
        say(
          s,
          'narrator',
          'The wedding hall sent someone to the restaurant on the corner for the trays.',
          'journal',
        );
      }
      continue;
    }
    const patience = t.patience + (bookingOf(s, t.id)?.promised ? 0 : s.apron ? 12 : 0);
    if (m - t.at > patience) walk(s, t);
  }
  s.plates.dirty = s.plates.dirty.filter((d) => {
    if (d.at > m) return true;
    if (!pl.dish)
      s.plates.clean += 1; // Monday I wash them myself between plates
    else s.plates.pile += 1;
    return false;
  });
  if (m % 15 === 0) for (const id of onShift(s)) glimpsePerson(s.chef, personOf(s, id), m, 0.8);
  s.minute += 1;
  if (s.minute >= closeAt(s.night)) yield* closeNight(s);
}

function arrive(s: GameState, t: Ticket) {
  if (t.due === undefined) {
    const occupied = new Set(
      s.tickets.filter((other) => other.status === 'open').map((other) => other.table),
    );
    if (occupied.has(t.table)) {
      let table = 1;
      while (occupied.has(table)) table++;
      t.table = table;
    }
  }
  t.status = 'open';
  const booking = bookingOf(s, t.id);
  if (booking) {
    const p = partyOf(booking.party);
    const regular = p?.regular ? s.regulars[p.regular] : undefined;
    if (regular) regular.visits += 1;
    if (p) say(s, 'narrator', p.sits, 'journal');
    if (booking.promised) {
      say(
        s,
        'narrator',
        `Table ${t.table} comes first, as promised. Their food must go out by ${publicClock(booking.servedBy)}.`,
        'call',
      );
    }
    return;
  }
  if (t.regular) {
    const r = regularOf(t.regular);
    const st = s.regulars[t.regular];
    if (r && st && !t.friend) {
      st.visits += 1;
      say(s, 'narrator', r.sits, 'journal');
    } else if (r && t.friend) say(s, 'narrator', `${capital(r.name)} brought a friend tonight.`, 'journal');
  }
  if (t.due !== undefined)
    say(s, 'narrator', 'The wedding order has come in. They want twenty trays by eight o’clock.', 'journal');
}

function walk(s: GameState, t: Ticket) {
  if (t.platedAt !== undefined) s.plates.dirty.push({ at: s.minute + 18, abandonedTicket: t.id });
  t.status = 'walked';
  say(
    s,
    'narrator',
    `Table ${t.table} left after waiting ${s.minute - t.at} minutes. ₺${t.price} in meal payment was lost.`,
    'journal',
  );
  if (bookingOf(s, t.id)) {
    finishParty(s, t);
    return;
  }
  const r = t.regular ? regularOf(t.regular) : undefined;
  if (r && !t.friend) {
    const st = s.regulars[r.id] as RegularState;
    st.regard = clamp(st.regard - 0.2);
    say(s, 'narrator', r.cross, 'journal');
    return;
  }
  if (t.critic) say(s, 'narrator', `One of the people at table ${t.table} had a notebook.`, 'journal');
}

/** What Murat's one evening adds at this minute of the day. Nothing, when he works here or came from another game. */
export const guestLines = (
  s: Pick<GameState, 'night' | 'crew' | 'castChapter'>,
  minute: number,
): readonly string[] =>
  s.night === MURAT_EVENING.night &&
  minute === MURAT_EVENING.at &&
  !s.crew.some((member) => member.id === 'murat') &&
  !s.castChapter?.actors.murat &&
  !s.castChapter?.portable?.murat
    ? MURAT_EVENING.lines
    : [];

function scripted(s: GameState, m: number, pl: NightPlan) {
  const d = nightStart(s.night);
  // One seeded opening decision; no second request is added later in the night.
  if (s.night === 1 && m === d + 18 * 60 + 28 + Math.floor(hashUnit(s.seed, 1956, 1) * 5))
    startRequest(s, { kind: 'phone', who: 'dilek' });
  if (pl.call && m === d + 19 * 60 + 40) startRequest(s, { kind: 'mother', who: 'dilek' });
  if (pl.request && m === d + pl.request.at) {
    const k = requestKind(s, pl.request);
    if (k) startRequest(s, k);
  }
  for (const line of guestLines(s, m - d)) say(s, 'narrator', line, 'journal');
  if (pl.gasOut) {
    if (m === d + pl.gasOut.from)
      say(
        s,
        'narrator',
        'The gas went out with a soft hiss. There is no flame in the grill or the oven.',
        'journal',
      );
    if (m === d + pl.gasOut.until)
      say(
        s,
        'narrator',
        'The gas came back. Selim swore at it, the way you swear at an old friend.',
        'journal',
      );
  }
}

function startRequest(s: GameState, k: { kind: string; who: CookId }) {
  const c = s.cooks.find((x) => x.id === k.who);
  if (!c?.here || c.gone || s.crew.find((x) => x.id === k.who)?.left) return;
  s.request = { kind: k.kind, who: k.who, state: 'asking', at: s.minute };
  say(s, k.who, requestText(s, s.request), 'call');
}

export const gasOut = (s: GameState): boolean => {
  const g = plan(s).gasOut;
  const mm = s.minute - nightStart(s.night);
  return !!g && mm >= g.from && mm < g.until;
};

/** Time left on a running activity, in minutes at whole-millisecond precision (at least one millisecond). */
export function remainingMinutes(endsAt: number, minute: number): number {
  return Math.max(1, Math.round((endsAt - minute) * MINUTE_MS)) / MINUTE_MS;
}

/** Nobody is called out of the bathroom or a prayer, however firmly. They say so, and answer when they come back. */
function finishesFirst(s: GameState, c: CookState): boolean {
  const asked = c.pending;
  const activity = personOf(s, c.id).activity;
  if (!asked || !activity || !['toilet', 'pray'].includes(activity.affordanceId)) return false;
  if (s.minute >= activity.endsAt) {
    c.detour = null;
    return false;
  }
  if (asked.heard) return true;
  asked.heard = true;
  const first = voiceOf(c.id).first;
  const text = (activity.affordanceId === 'pray' ? first.prayer : first.bathroom) ?? voiceOf(c.id).notNow;
  say(s, c.id, text, 'answer');
  s.lastAnswer = {
    at: s.minute,
    who: c.id,
    verb: asked.verb,
    verdict: 'deferred',
    text,
    insisted: !!asked.s.insist,
  };
  return true;
}

function noteMeal(s: GameState, c: CookState) {
  const meal = personOf(s, c.id).activity;
  if (!c.here || c.gone || meal?.affordanceId !== 'eat') return;
  c.night.meal ??= { at: Math.floor(meal.startedAt) };
  const own = s.board?.rows.find((row) => row.cook === c.id)?.station ?? memberOf(s, c.id).home;
  const cover = onShift(s).find((id) => id !== c.id && stationOf(s, id) === own);
  if (cover) c.night.meal.cover ??= cover;
}

function cookMinute(s: GameState, c: CookState) {
  const p = personOf(s, c.id);

  observeNarration(s, p);
  tick(p, s.minute);
  // A foreground request already received HF's choice in this minute. Do not
  // immediately reconsider the new activity before any of its time can pass.
  if (
    p.activity &&
    p.activity.startedAt >= s.minute &&
    s.kitchen?.foregroundAt?.[c.id] === p.activity.startedAt
  )
    return;
  if (
    p.activity &&
    ['room', 'conversation', 'explain-wait', 'no-replies', 'clear-table'].includes(p.activity.affordanceId) &&
    !c.pending
  )
    return;
  if (c.pending && finishesFirst(s, c)) return;
  if (promiseMinute(s, c)) return;
  // A bathroom visit or prayer is shorter than the five-minute review. Reviewing it with its own offer
  // withdrawn cut it off before it finished, so the need was never met and the cook began again.
  if (
    p.activity &&
    ['toilet', 'pray'].includes(p.activity.affordanceId) &&
    !c.pending &&
    s.minute < p.activity.endsAt
  )
    return;
  let a = p.activity;
  if (c.cover) {
    if (s.minute >= c.cover.until || a?.affordanceId !== c.cover.station) c.cover = null;
    else if (!c.pending) return;
  }
  let ended: string | undefined;
  if (a && s.minute >= a.endsAt) {
    ended = a.affordanceId;
    endActivity(p, 'completed', s.minute);
    a = null;
  }
  const due = c.pending !== null || (a ? s.minute % 5 === 0 : s.minute >= c.idleUntil);
  if (!due) return;
  // The running activity stays on the review menu with the time it has left (to the millisecond),
  // and no suggestion.
  // HF continues it when it chooses that offer (or none); choosing another offer interrupts it.
  const offers = offersFor(s, c.id).flatMap((o) => {
    if (!a || o.id !== a.affordanceId || c.pending?.verb === o.id) return [o];
    return [{ ...o, duration: remainingMinutes(a.endsAt, s.minute) }];
  });
  const voice = c.pending ?? (!a && c.deferred && s.minute <= c.deferred.until ? c.deferred : null);
  // Before deciding: which other stations this cook would take now (pure), in case a break turns one down.
  const onBreak = a && OFF_LINE.includes(a.affordanceId) ? a : null;
  const station = voice && (STATIONS as readonly string[]).includes(voice.verb);
  const would =
    voice && c.pending && onBreak && station && !voice.s.insist
      ? stationsTonight(s).filter(
          (st) =>
            st !== voice.verb && predict(p, offersFor(s, c.id, st), suggestion(st)).verdict === 'assented',
        )
      : [];
  const rec: DecisionRecord = decide(p, offers, voice ? { suggestion: voice.s } : {});
  if (voice) {
    const wasDeferred = voice === c.deferred;
    c.pending = null;
    c.deferred = null;
    const r = rec.suggestion;
    if (r) answered(s, c, p, voice, r, rec, onBreak, would, wasDeferred);
  }
  notePrompt(s, c.id, p);
  noteResolve(s, c, p, rec);
  if (a && rec.chosenAffordanceId === a.affordanceId) {
    if (voice && isStation(voice.verb) && ['assented', 'complied'].includes(rec.suggestion?.verdict ?? '')) {
      agreeStation(s, c, voice.verb);
    } else if (voice) keepPromise(s, c);

    reserveAttention(s, c.id, rec.suggestion?.verdict ?? '');
    return;
  }
  const aff = offers.find((o) => o.id === rec.chosenAffordanceId);
  if (!aff) {
    c.idleUntil = s.minute + 3;
    if (voice) keepPromise(s, c);
    return;
  }
  const from = a?.affordanceId ?? ended;

  // Sent home by the chef: the chef has released the shift, so going is not a broken promise.
  if (aff.id === 'home' && voice?.verb === 'home') releaseShift(p, s.minute);
  if (!begin(p, aff, rec)) {
    c.idleUntil = s.minute + 3;
    return;
  }
  reserveAttention(s, c.id, rec.suggestion?.verdict ?? '');
  if (aff.id === 'grill' && voice?.verb === 'grill')
    noteLessonLearner(s, c.id, rec.suggestion?.verdict ?? '', !!voice.s.insist);
  c.made = 0;

  c.cover =
    voice &&
    isStation(aff.id) &&
    voice.verb === aff.id &&
    ['assented', 'complied'].includes(rec.suggestion?.verdict ?? '')
      ? { station: aff.id, until: askedUntil(s, c.id, aff.id) }
      : null;

  if (c.cover) agreeStation(s, c, c.cover.station);
  else if (voice && aff.id !== voice.s.affordanceId && (isStation(aff.id) || aff.id === 'wait')) {
    // A no to the new job is not a no to the old one.
    if (keepPromise(s, c)) return;
  }

  if (isStation(aff.id) && !c.night.worked.includes(aff.id)) c.night.worked.push(aff.id);
  // A cook who moves station on their own says so in the journal, with what a watcher would see as the reason.
  if (!voice && from && from !== aff.id && isStation(from) && isStation(aff.id)) {
    const w = waitingAt(s, from);
    say(
      s,
      'narrator',
      `${nameOf(s, c.id)} left ${VERB_WORD[from]} for ${VERB_WORD[aff.id]}${w === 0 ? `; ${CLEAR[from]}` : waitingAt(s, aff.id) > w ? ', where more was waiting' : ''}.`,
      'journal',
    );
  }
  if (aff.id === 'phone' && s.request?.kind === 'phone' && s.request.who === c.id) s.request.rang = true;
  kitchenStarted(s, c.id, aff.id);
  if (aff.id === 'home') wentHome(s, c);
  if (
    aff.id === 'pray' &&
    !s.said.some(
      (x) => x.at >= openAt(s.night) && (x.text.includes('maghrib') || x.text.includes('sunset prayer')),
    )
  )
    say(s, 'narrator', 'Selim stepped into the storeroom to say the sunset prayer.', 'journal');
  if (aff.id === 'apron') wearApron(s, c);
}

function wentHome(s: GameState, c: CookState) {
  c.gone = true;
  c.promise = null;
  c.detour = null;
  c.cover = null;
  const rq = s.request?.who === c.id ? s.request : null;
  const name = nameOf(s, c.id);
  say(
    s,
    'narrator',
    rq?.kind === 'mother'
      ? rq.state === 'yes'
        ? 'Dilek took her coat and ran.'
        : 'It is nine o’clock. Dilek took her coat and went to her mother.'
      : rq?.state === 'yes'
        ? `${name} said goodnight and left.`
        : `${name} hung up the apron and went home.`,
    'journal',
  );
}

/** Book a cook's answer: the caption at the pass, the night's events, and the line they say. */
function answered(
  s: GameState,
  c: CookState,
  p: Person,
  voice: { s: Suggestion; verb: Verb; counter?: boolean; quiet?: boolean },
  r: SuggestionResolution,
  rec: DecisionRecord,
  onBreak: Activity | null,
  would: Station[],
  wasDeferred: boolean,
) {
  if (r.verdict === 'refused') c.night.refused += 1;
  if (r.verdict === 'complied') {
    c.night.complied += 1;
    c.week.complied += 1;
  }
  if (r.verdict === 'assented') c.night.assented += 1;
  const verb = voice.verb;
  const previousBreak = c.breakDeferred;
  const reason = answerWords(s, p, r, voice.verb);
  let text = reason?.text ?? r.says;
  let counter: Verb | undefined;
  const crewRule =
    r.verdict === 'refused' && r.reason === 'unavailable' && (OFF_LINE.includes(verb) || verb === 'home');
  if (crewRule) {
    const out = onShift(s)
      .filter((x) => x !== c.id && !inKitchen(s, x))
      .map((x) => nameOf(s, x));
    text =
      out.length > 0
        ? `I can’t go yet. ${listOf(out)} already stepped out of the kitchen.`
        : 'Somebody has to stay and cook.';
  }
  // A break turns down one station but not another: say what is different about this one.
  if (
    onBreak &&
    (r.verdict === 'deferred' || r.verdict === 'modified') &&
    rec.chosenAffordanceId === onBreak.affordanceId &&
    (STATIONS as readonly string[]).includes(verb)
  ) {
    const job = VERB_WORD[verb] ?? verb;
    const why =
      onBreak.affordanceId === 'eat'
        ? `Stop eating to work at ${job}? Let me eat first.`
        : onBreak.affordanceId === 'smoke'
          ? `Put out my cigarette to work at ${job}? Let me finish it.`
          : onBreak.affordanceId === 'phone'
            ? `End my call to work at ${job}? Give me one minute.`
            : `Cut my ten-minute break short to work at ${job}? Let me have my break.`;
    text =
      reason?.text ?? `${why}${would[0] ? ` I would work at ${VERB_WORD[would[0]] ?? ''}, though.` : ''}`;
    c.breakDeferred = {
      verb,
      endsAt: onBreak.endsAt,
      rest: REST_WORD[onBreak.affordanceId] ?? 'ten-minute break',
      ...(reason ? { reason: reason.text, short: reason.short } : {}),
    };
    if (previousBreak?.verb === verb && s.minute < previousBreak.endsAt) c.breakDeferred = previousBreak;
    if (would[0]) counter = would[0];
  } else if (
    !onBreak &&
    (r.verdict === 'deferred' || r.verdict === 'modified') &&
    c.breakDeferred?.verb === verb &&
    s.minute < c.breakDeferred.endsAt
  ) {
    text = c.breakDeferred.reason ?? reason?.text ?? 'Not now, Chef.';
  } else if (
    onBreak &&
    (r.verdict === 'assented' || r.verdict === 'complied') &&
    rec.chosenAffordanceId === verb &&
    (STATIONS as readonly string[]).includes(verb)
  ) {
    // Off a break for the job: a person says what they are giving up.
    const cut: Record<string, string> = {
      eat: 'I’ll leave my food, then.',
      smoke: 'I’ll put out the cigarette.',
      phone: 'I’ll call back later.',
      break: 'There goes my ten-minute break.',
    };
    text = `${cut[onBreak.affordanceId] ?? cut.break} ${text}`;
    if (c.breakDeferred?.verb === verb) c.breakDeferred = null;
  } else if (r.verdict === 'assented' && c.breakDeferred?.verb === verb) {
    if (s.minute < c.breakDeferred.endsAt && !onBreak)
      text = `I’m up now anyway. Fine, I’ll work at ${VERB_WORD[verb] ?? verb}.`;
    c.breakDeferred = null;
  }
  if (
    r.verdict === 'modified' &&
    r.counterOffer &&
    (VERBS as readonly string[]).includes(r.counterOffer.affordanceId ?? '')
  )
    counter = r.counterOffer.affordanceId as Verb;
  if (isStation(verb) && rec.chosenAffordanceId === verb && ['assented', 'complied'].includes(r.verdict))
    text = `${text} ${stationPromise(s, c.id, verb)}`;
  if (isStation(verb) && ['deferred', 'modified'].includes(r.verdict)) text = text.trim();
  if (!memberOf(s, c.id).founder) text = `${hireServiceWords(c.id, r.verdict)} ${text}`;
  const verdict = voice.counter && r.verdict === 'assented' ? 'countered' : r.verdict;
  c.night.events.push({ at: s.minute, verb, verdict, insisted: !!voice.s.insist, crewRule });
  if (voice.quiet) return;
  if (!wasDeferred || r.verdict !== 'deferred') {
    say(s, c.id, text, 'answer');
    s.lastAnswer = { at: s.minute, who: c.id, verb, verdict, text, counter, insisted: !!voice.s.insist };
  }
}

const listOf = (xs: string[]) =>
  xs.length <= 1 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`;

function notePrompt(s: GameState, id: CookId, p: Person) {
  const r = p.promptings?.recent.at(-1);
  if (!r || r.at !== s.minute || s.lastPromptAt[id] === r.at) return;
  s.lastPromptAt[id] = r.at;
  // A current cook's thought is theirs. The room sees only what they do, once a night.

  if (r.outcome === 'assented') return;
  if (
    s.said.some(
      (x) =>
        x.at >= openAt(s.night) && x.kind === 'prompt' && x.text.startsWith('Rafi looked at the tip jar'),
    )
  )
    return;
  // HF's lens vocabulary is not a caption (docs/hf-requests.md); the game says what a watcher would see.
  const line =
    r.outcome === 'turned'
      ? 'Rafi looked at the tip jar, then went and scrubbed the trays.'
      : 'Rafi looked at the tip jar for a long moment, and then he left it alone.';
  say(s, 'narrator', line, 'prompt');
}

/** HF muhasaba: a resolve formed last night weighed in a choice tonight. Said once a night. */
function noteResolve(s: GameState, c: CookState, p: Person, rec: DecisionRecord) {
  if (c.remembered) return;
  const chosen = rec.considered.find((x) => x.affordanceId === rec.chosenAffordanceId);
  if (!chosen?.terms.some((t) => t.source.startsWith('review:') && t.value > 0.02)) return;
  c.remembered = true;

  const term = chosen.terms.find((t) => t.source === 'review:resolve' && t.value > 0.02);
  const resolve = term?.ref ? p.review?.resolves.find((r) => r.key === term.ref) : undefined;
  const line = resolve ? resolveSeen(nameOf(s, c.id), resolve.label ?? resolve.key) : null;
  if (line) say(s, 'narrator', line, 'journal');
}

const capital = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
const clamp = (x: number) => Math.max(0, Math.min(1, x));

function endActivity(p: Person, status: Outcome['status'], at: number) {
  const a = p.activity as Activity;

  if (a) finish(p, { affordanceId: a.affordanceId, action: a.action, status, at });
}

// ---------- the line ----------

/** How fast a cook works their station right now: skill, body capacity, protest. */
export function pace(s: GameState, id: CookId, st: Station): number {
  const p = personOf(s, id);
  const skill = p.skills[st]?.level ?? 0.3;
  const cap = readPerson(p).body.capacity;
  const protest = p.activity?.protest ? 0.65 : 1;
  const own = s.myWay === id && st === 'oven' ? 1.25 : 1;
  const mood = (pacesTonight(s, id).at(-1)?.times ?? 1) * pushedPace(s, id);
  return (0.55 + 0.75 * skill) * (0.4 + 0.6 * cap) * protest * own * mood;
}

/** Each firm request costs speed for the rest of the night, up to four of them. */
const PUSHED = 0.15;
export const pushedPace = (s: GameState, id: CookId): number =>
  1 - PUSHED * Math.min(4, cookOf(s, id).night.insisted);

/** Why a cook is faster or slower tonight, in words the player can read beside the number. */
export function pacesTonight(s: GameState, id: CookId): { times: number; why: string }[] {
  if (id !== 'dilek') return [];
  const asked = s.request?.kind === 'mother' && s.request.who === id ? s.request : null;
  if (asked?.state === 'no') return [{ times: 0.7, why: 'Dilek is worried about her mother.' }];
  const before = s.reports.at(-1);
  if (before?.request?.kind !== 'mother' || before.night !== s.night - 1) return [];
  return before.request.answer === 'yes'
    ? [{ times: 1.2, why: 'Dilek is rested. Her mother is at home.' }]
    : [{ times: 0.75, why: 'Dilek sat up all night beside her mother.' }];
}

export function stationOf(s: GameState, id: CookId): Station | null {
  const c = s.cooks.find((x) => x.id === id);
  if (!c?.here || c.gone) return null;
  const a = personOf(s, id).activity;
  if (!a) return null;
  return (STATIONS as readonly string[]).includes(a.affordanceId) ? (a.affordanceId as Station) : null;
}

/** What the open tickets still owe each station, in portions. */
const CLEAR: Record<string, string> = {
  grill: 'nothing was waiting at the grill',
  cold: 'nothing was waiting on the cold side',
  dish: 'the dishes were all clean',
  oven: 'nothing was in the oven',
};

const isStation = (x: string): x is Station => (STATIONS as readonly string[]).includes(x);

/** Work waiting at a station: portions owed, or dirty plates. */
export function waitingAt(s: GameState, st: string): number {
  if (st === 'dish') return s.plates.pile;
  const o = owed(s);
  return st in o ? o[st as keyof typeof o] : 0;
}

export function owed(s: GameState): Record<'grill' | 'cold' | 'oven', number> {
  const o = { grill: 0, cold: 0, oven: 0 };
  for (const t of s.tickets)
    if (t.status === 'open') {
      o.grill += t.grill - t.doneGrill;
      o.cold += t.cold - t.doneCold;
      o.oven += t.oven - t.doneOven;
    }

  return o;
}

function produce(s: GameState) {
  const dark = gasOut(s);
  let tended = false;
  for (const c of s.cooks) {
    const st = stationOf(s, c.id);
    if (!st) continue;

    const r = pace(s, c.id, st);
    if (st === 'grill') {
      if (!dark) {
        s.work.grill += r;
        c.made += r / GRILL_WORK;
        noteLessonWork(s, c.id, r / GRILL_WORK);
      }
    } else if (st === 'cold') {
      s.work.cold += r;
      c.made += r / COLD_WORK;
    } else if (st === 'oven') {
      tended = true;
      if (!dark) {
        s.oven.heat = Math.min(1, s.oven.heat + 0.04 * r);
        if (s.oven.heat >= OVEN_HOT) {
          s.work.oven += r;
          c.made += r / OVEN_WORK;
        }
      }
    } else {
      if (s.plates.pile <= 0) continue;
      c.progress += r;
      while (c.progress >= WASH_WORK && s.plates.pile > 0) {
        c.progress -= WASH_WORK;
        s.plates.pile -= 1;
        s.plates.clean += 1;
        c.made += 0.3;
      }
      if (s.plates.pile <= 0) c.progress = 0;
    }
  }
  if (!tended || dark) s.oven.heat = Math.max(0, s.oven.heat - (dark ? 0.03 : 0.008));
  if (s.minute - nightStart(s.night) === RUSH_FROM && s.oven.heat >= OVEN_HOT) stamp(s, 'oven');
  // Portions go to the oldest table first.
  for (const t of allocationOrder(s)) {
    if (t.status !== 'open') continue;
    while (t.doneGrill < t.grill && s.work.grill >= GRILL_WORK && takeIngredient(s, 'grill')) {
      s.work.grill -= GRILL_WORK;
      t.doneGrill += 1;
      noteLessonFood(s, t.id);
    }
    while (t.doneCold < t.cold && s.work.cold >= COLD_WORK && takeIngredient(s, 'cold')) {
      s.work.cold -= COLD_WORK;
      t.doneCold += 1;
    }
    while (t.doneOven < t.oven && s.work.oven >= OVEN_WORK && takeIngredient(s, 'oven')) {
      s.work.oven -= OVEN_WORK;
      t.doneOven += 1;
    }
  }
  // Nothing to cook: the effort is not banked beyond one portion's worth.
  s.work.grill = Math.min(s.work.grill, GRILL_WORK);
  s.work.cold = Math.min(s.work.cold, COLD_WORK);
  s.work.oven = Math.min(s.work.oven, OVEN_WORK);
}

const ready = (t: Ticket) => t.doneGrill >= t.grill && t.doneCold >= t.cold && t.doneOven >= t.oven;

function pass(s: GameState) {
  for (const t of allocationOrder(s)) {
    if (t.status === 'open' && bookingOf(s, t.id)?.promised && s.minute - t.at > 35) {
      walk(s, t);
      continue;
    }
    const priority = promisedPriority(s);
    if (priority?.status === 'open' && t.id !== priority.id && s.plates.clean <= 1) continue;
    if (t.status !== 'open' || !ready(t)) continue;
    if (t.due !== undefined) {
      if (priority?.id === t.id)
        say(
          s,
          'narrator',
          `Table ${t.table} got the first portions and the first clean plate, as promised. The other tables are moving again.`,
          'journal',
        );
      t.status = 'served';
      t.servedAt = s.minute;
      const onTime = s.minute <= t.due;
      const pay = onTime ? t.price : Math.round(t.price * 0.55);
      s.till += pay;
      say(s, 'narrator', `Wedding order served. ₺${pay} added to the till.`, 'journal');
      say(
        s,
        'narrator',
        onTime
          ? 'The twenty trays went across the road on time. The bride’s father paid in an envelope and kissed Selim on both cheeks.'
          : 'The trays went over late. The bride’s father paid less than we agreed, and he did not look at me.',
        'journal',
      );
      if (onTime) stamp(s, 'wedding');
      continue;
    }
    if (!roomDelivery(s, t.id, t.table)) continue;
    if (!(t.platedAt !== undefined)) {
      if (s.plates.clean <= 0) return;
      s.plates.clean -= 1;
    }
    s.plates.dirty.push({ at: s.minute + 18 });
    if (priority?.id === t.id)
      say(
        s,
        'narrator',
        `Table ${t.table} got the first portions and the first clean plate, as promised. The other tables are moving again.`,
        'journal',
      );
    t.status = 'served';
    t.servedAt = s.minute;
    const wait = s.minute - t.at;
    let pay = t.price;
    const r = t.regular ? regularOf(t.regular) : undefined;
    const st = t.regular ? s.regulars[t.regular] : undefined;
    if (bookingOf(s, t.id)) pay = finishParty(s, t);
    else if (r && st && !t.friend) {
      if (st.tab === 'open') pay = 0;
      if (st.tab === 'asked') {
        const part = Math.min(r.owes, 300);
        pay += part;
        st.tab = 'paying';
        say(
          s,
          'narrator',
          `${capital(r.name)} put ₺${part} on the pass without a word. Then they paid for supper too.`,
          'journal',
        );
      }
      st.regard = clamp(st.regard + (wait < 15 ? 0.1 : wait > 25 ? -0.05 : 0.03));
      if (st.regard > 0.8 && !st.friendNext) {
        st.friendNext = true;
        stamp(s, 'friend');
      }
      if (wait <= 25) say(s, 'narrator', r.pleased, 'journal');
    }
    const quick = pay > 0 && !bookingOf(s, t.id) && wait <= QUICK_WAIT;
    if (quick) {
      t.quick = QUICK_PAY;
      pay += QUICK_PAY;
    }
    const before = s.till;
    s.till += pay;
    say(
      s,
      'narrator',
      `Table ${t.table} served. ₺${pay} added to the till.${quick ? ` ₺${QUICK_PAY} of that is thanks for a quick meal.` : ''}`,
      'journal',
    );
    const due = billTonight(s);
    if (due !== null && before < due && s.till >= due)
      say(
        s,
        'narrator',
        `The till now holds the ₺${due} for ${weekOf(plan(s).week).owed}. What we earn from now on is ours.`,
        'call',
      );
    const tip = wait < 15 ? 6 : wait < 25 ? 3 : 1;
    s.jar += tip;
    if (t.critic)
      say(
        s,
        'narrator',
        wait < 22
          ? `Table ${t.table} ate slowly and wrote a lot. The one with the notebook smiled.`
          : `Table ${t.table} ate without a word. The one with the notebook did not look up.`,
        'journal',
      );
  }
}

function say(s: GameState, who: Said['who'], text: string, kind: Said['kind']) {
  if (!text) return;
  s.said.push({
    at: s.minute,
    who,
    text: episodeText(text),
    kind,
  });
  if (s.said.length > 200) s.said.splice(0, s.said.length - 200);
}

function stamp(s: GameState, id: string) {
  if (s.stamps.some((x) => x.id === id && (id !== 'friend' || x.night === s.night))) return;
  if (s.stamps.some((x) => x.id === id) && !['bill-1', 'bill-2', 'bill-3', 'bill-4'].includes(id)) return;
  s.stamps.push({ id, night: s.night });
}

// ---------- the evening ----------

const clock = (m: number) => {
  const d = ((m % 1440) + 1440) % 1440;
  return `${String(Math.floor(d / 60)).padStart(2, '0')}:${String(d % 60).padStart(2, '0')}`;
};
// Format only the spoken deadline; retain exact HF timestamps and durations.
const publicClock = (minute: number) => clock(Math.ceil(minute));

function evening(s: GameState, c: CookState): string {
  const rq = s.request;
  if (rq && rq.who === c.id && rq.state !== 'asking') {
    const l = REQUEST_LINES[rq.kind];
    if (l) {
      if (rq.ignored)
        return rq.kind === 'mother'
          ? 'I asked you and you didn’t even look up. I went anyway.'
          : 'I asked you something tonight. You never answered.';
      if (rq.kind === 'mother' && rq.state === 'no' && c.night.refused > 0)
        return 'You asked me to stay while she lay on the floor.';
      return rq.state === 'yes' ? l.eveYes : l.eveNo;
    }
  }
  const used = new Set(s.usedLines);
  const line = aboutYou({
    seed: s.seed,
    night: s.night,
    id: c.id,
    founder: memberOf(s, c.id).founder,
    events: c.night.events,
    worked: c.night.worked,
    asked: c.night.asked + (s.board?.rows.some((row) => row.cook === c.id) ? 1 : 0),
    trustDelta: trustOf(personOf(s, c.id)) - c.trustAtOpen,
    used,
    clock,
  });
  s.usedLines = [...used].slice(-400);
  return line;
}

/** Tonight's named lapse, if the evening review found one the cook would talk about. */
function lapseOf(s: GameState, id: CookId): string {
  const p = personOf(s, id);

  const last = p.review?.last;
  return last ? lapseLine(memberOf(s, id).template ?? id, last.missed, last.resolved) : '';
}

function* closeNight(s: GameState): Slices<void> {
  const n = s.night;
  const pl = plan(s);
  const skimBefore = s.jarSkimmed;
  for (const t of s.tickets)
    if (t.status === 'open' || t.status === 'waiting') {
      t.status = 'walked';
      if (bookingOf(s, t.id)) finishParty(s, t);
    }
  for (const c of s.cooks) {
    const p = personOf(s, c.id);
    if (c.here && p.activity) {
      if (c.gone && p.activity.affordanceId === 'resign' && p.activity.endsAt > s.minute) {
        // Closing the kitchen does not shorten the departed cook's journey.
        const arrival = p.activity.endsAt;
        tick(p, arrival);
        endActivity(p, 'completed', arrival);
      } else endActivity(p, 'completed', s.minute);
    }
  }
  const unanswered = s.request?.state === 'asking';
  if (s.request && unanswered) s.request.state = 'no';
  yield* nightHours(s, n);
  const tonight = s.tickets;
  const served = tonight.filter((t) => t.status === 'served');
  const walked = tonight.filter((t) => t.status === 'walked' && t.due === undefined).length;
  const critic = tonight.find((t) => t.critic);
  const wedding = tonight.find((t) => t.due !== undefined);
  const prevSkim = s.reports.reduce((a, r) => a + r.skimmed, 0);
  const report: NightReport = {
    night: n,
    served: served.filter((t) => t.due === undefined).length,
    walked,
    takings: served.reduce(
      (a, t) =>
        a +
        (t.quick ?? 0) +
        (t.partyPay ?? (t.regular && s.regulars[t.regular]?.tab === 'open' && !t.friend ? 0 : t.price)),
      0,
    ),
    quick: served.filter((t) => t.quick).length,
    tips: s.jar,
    skimmed: s.jarSkimmed - prevSkim,
    reviews: s.cooks
      .filter((c) => c.here)
      .map((c) => ({ id: c.id, line: lapseOf(s, c.id), aboutYou: evening(s, c) })),
    stamps: [],
    regulars: tonight
      .filter((t) => t.regular && !t.friend)
      .map((t) => ({
        id: t.regular as string,
        came: true,
        pleased: t.status === 'served' && (t.servedAt ?? 0) - t.at <= 25,
      })),
  };
  if (pl.week >= 2)
    report.parties = partiesTonight(s).map((b) => ({
      party: b.party,
      promised: b.promised,
      outcome: b.outcome,
      ...(b.waited === undefined ? {} : { waited: b.waited }),
      ...(b.ticket !== undefined && s.tickets.find((x) => x.id === b.ticket)?.status === 'walked'
        ? { walked: true }
        : {}),
    }));
  void skimBefore;
  if (critic)
    report.critic =
      critic.status === 'walked' ? 'walked' : (critic.servedAt ?? 0) - critic.at < 22 ? 'pleased' : 'cold';
  if (report.critic === 'pleased') stamp(s, 'critic');
  if (wedding)
    report.wedding =
      wedding.status === 'walked'
        ? 'lost'
        : (wedding.servedAt ?? 0) <= (wedding.due ?? 0)
          ? 'on time'
          : 'late';
  if (s.request)
    report.request = {
      kind: s.request.kind,
      who: s.request.who,
      answer: unanswered || s.request.ignored ? 'none' : s.request.state === 'yes' ? 'yes' : 'no',
    };
  if (pl.gasOut) {
    report.gas = true;
    if (report.walked <= 3) stamp(s, 'dark');
  }
  if (s.apron) report.apron = s.apron;
  if (report.walked === 0 && report.served >= 20) stamp(s, 'full-house');
  for (const c of s.cooks) {
    if (!c.here) continue;
    c.week.nights += 1;
    const m = memberOf(s, c.id);
    if (!m.founder) {
      s.wagesDue += m.wage;
      acquaintPerson(
        s.chef,
        personOf(s, c.id),
        Math.min(0.85, 0.2 * c.week.nights + 0.15 * (pl.week - m.since)),
        s.minute,
      );
    }
  }
  if (isLastOfWeek(n)) report.bill = settle(s, pl.week);
  report.stamps = s.stamps.filter((x) => x.night === n).map((x) => x.id);
  s.reports.push(report);
  s.minute = Math.max(...livePeople(s).map((p) => p.now));
  s.phase = 'evening';
}

/** What must be in the till at closing time tonight. Null on every night but the last of the week. */
export function billTonight(s: GameState): number | null {
  if (!isLastOfWeek(s.night)) return null;
  const wages = s.crew
    .filter((m) => !m.founder && !m.left && cookOf(s, m.id).here)
    .reduce((sum, m) => sum + m.wage, 0);
  return weekOf(plan(s).week).bill + s.wagesDue + wages + s.carry + (s.seen ?? 0);
}

/** Saturday close: the week's bill comes out of the till. */
function settle(s: GameState, week: number): BillResult {
  const w = weekOf(week);
  const amount = w.bill + s.wagesDue + s.carry + (s.seen ?? 0);
  s.wagesDue = 0;
  if (s.seen) s.seen = 0;
  const weekReports = [...s.reports.filter((r) => planOf(r.night).week === week)];
  const walks =
    weekReports.reduce((a, r) => a + r.walked, 0) +
    s.tickets.filter((t) => t.status === 'walked' && t.due === undefined).length;
  if (walks === 0) stamp(s, 'clean-week');
  if (s.cooks.every((c) => c.week.insisted === 0)) stamp(s, 'no-push');
  const promiseBroken = (s.bookings ?? []).some(
    (b) => b.week === week && b.promised && b.outcome === 'broken',
  );
  const promiseField = week >= 2 ? { promiseBroken } : {};
  if (s.till >= amount) {
    if (promiseBroken) {
      s.strikes += 1;
      if (s.strikes >= 2) s.lost = true;
    }
    s.till -= amount;
    s.carry = 0;
    stamp(s, `bill-${week}`);
    return { week, owed: w.owed, amount, paid: true, short: 0, ...promiseField };
  }
  const short = amount - s.till;
  s.till = 0;
  s.strikes += 1;
  s.carry = Math.round((short * 1.1) / 10) * 10;
  if (s.strikes >= 2 || week === 4) s.lost = true;
  return { week, owed: w.owed, amount, paid: false, short, ...promiseField };
}

function* nextNight(s: GameState): Slices<void> {
  const n = s.night;
  yield* sleepHours(s, n);
  const next = planOf(n + 1);
  for (let d = planOf(n).day + 1; d < next.day; d++) yield* offDay(s, d);
  yield* dayHours(s, next.day);
  startNight(s, n + 1);
}

// ---------- Sunday ----------

function* enterSunday(s: GameState): Slices<void> {
  const n = s.night;
  const pl = planOf(n);
  yield* sleepHours(s, n);
  const sunday = (pl.week - 1) * 7 + 6;
  yield* livedKitchenHours(
    s,
    [...livePeople(s), s.chef].map((person) => ({
      person,
      at: sunday * 1440 + 600,
      affordance: offer('meal', { duration: 30, advertises: { food: 0.6, water: 0.6 } }),
    })),
    sunday * 1440 + 720,
  );
  s.minute = sunday * 1440 + 12 * 60;
  s.phase = 'sunday';
  // Word gets around. Whoever is owed next week saw the queue, and asks half of what was left over.
  if (s.pace !== 'nevin' && pl.week < 4 && s.carry === 0 && !s.lost)
    s.seen = Math.round((s.till * SEEN_SHARE) / 10) * 10;
  const week = pl.week;
  const quits = week < 4 ? decideQuits(s, week) : [];
  const page: SundayPage = {
    week,
    changes: changesThisWeek(s),
    quits,
    // Hiring opens in week 2; a cook who walks after week 1 opens it early.
    candidates: week === 2 || week === 3 || (week === 1 && quits.length > 0) ? candidates(s, week) : [],
    offday: week === 2 && !!activeCrew(s).find((m) => m.id === 'dilek'),
    tabs:
      week === 3
        ? REGULARS.filter(
            (r) => r.tab && (s.regulars[r.id]?.visits ?? 0) > 0 && s.regulars[r.id]?.tab === 'open',
          ).map((r) => r.id)
        : [],
    price: week === 2 || week === 3,
    letgo: week === 3,
    sell: week === 4,
    chosen: {},
    stamps: weekStamps(s, week),
  };
  if (
    s.reports.filter((r) => planOf(r.night).week === week).every((r) => r.skimmed === 0) &&
    s.crew.find((m) => m.id === 'rafi' && !m.left)
  )
    if (week >= 1 && s.night >= 3) {
      stamp(s, 'jar-week');
      if (!page.stamps.includes('jar-week')) page.stamps.push('jar-week');
    }
  const unasked = livePeople(s).some((p) => actedUnasked(closedDays(p)));
  if (unasked) {
    stamp(s, 'unprompted');
    if (!page.stamps.includes('unprompted')) page.stamps.push('unprompted');
  }
  s.sunday = page;
  if (week < 4) bookParties(s, page);
}

function weekStamps(s: GameState, week: number): string[] {
  const nights = new Set(s.reports.filter((r) => planOf(r.night).week === week).map((r) => r.night));
  return s.stamps.filter((x) => nights.has(x.night)).map((x) => x.id);
}

/** HF chronicle: what each cook now does unprompted, or has started doing, compared with before. */
function changesThisWeek(s: GameState): { id: CookId; line: string }[] {
  return livePeople(s).flatMap((p) => {
    const line = weekNote(nameOf(s, p.id), closedDays(p));
    return line ? [{ id: p.id, line }] : [];
  });
}

/** Each cook decides whether to come back next week. The chef asks them to; HF decides. */
function decideQuits(s: GameState, _week: number): { id: CookId; words: string }[] {
  const out: { id: CookId; words: string }[] = [];
  for (const m of activeCrew(s)) {
    const c = cookOf(s, m.id);
    const p = personOf(s, m.id);
    const pushed = c.week.complied + (c.pushedBefore ?? 0) / 2;
    const trust = trustOf(p);
    // Honest per person: a kitchen that has worn your trust away feels less like belonging and more like a cage.
    const stay = offer('stay', {
      label: 'come back on Wednesday',
      duration: 60,
      effort: 0,
      advertises: {
        belonging: (0.1 + (m.founder ? 0.15 : 0)) * (0.4 + trust),
        competence: 0.1,
        esteem: 0.05,
      },
      material: m.founder ? 4 : Math.round(m.wage / 15),
    });
    const leave = offer('leave', {
      label: 'find other work',
      duration: 60,
      effort: 0,
      advertises: {
        rest: 0.1 + 0.04 * pushed,
        autonomy: 0.05 + 0.05 * pushed + 0.8 * Math.max(0, 0.45 - trust),
        leisure: 0.05,
      },
      material: 3,
    });
    const rec = decide(p, [stay, leave], {
      suggestion: { voiceId: CHEF, affordanceId: 'stay', strength: 0.5 },
    });
    if (rec.chosenAffordanceId !== 'leave') continue;
    const words =
      pushed >= 3
        ? 'You push people too hard, Chef. I’ve found a kitchen that asks instead of orders.'
        : trust < 0.35
          ? 'I don’t trust this kitchen any more. Nevin’s gone, and so am I.'
          : 'I’m tired, Chef. I’ve found work closer to home.';
    m.left = { night: s.night, words };
    out.push({ id: m.id, words });
  }
  return out;
}

function candidates(s: GameState, week: number): string[] {
  const taken = new Set(s.crew.map((m) => m.template).filter(Boolean));
  const pool = HIRES.filter(
    (h) =>
      !taken.has(h.id) && !s.castChapter?.actors[h.id] && !s.castChapter?.portable?.[h.id] && h.id !== 'can',
  );
  const order = [...pool].sort(
    (a, b) =>
      hashUnit(s.seed, 41, week, Math.max(0, HIRES.indexOf(a) - 1)) -
      hashUnit(s.seed, 41, week, Math.max(0, HIRES.indexOf(b) - 1)),
  );
  return order.slice(0, 2).map((h) => h.id);
}

function choose(s: GameState, key: string, value: string) {
  const page = s.sunday as SundayPage;
  if (page.chosen[key] !== undefined) return;
  if (key.startsWith('promise:')) {
    const id = key.slice(8);
    if (!page.parties?.includes(id) || !['promise', 'plain'].includes(value)) return;
    const b = s.bookings?.find((b) => b.party === id && b.week === page.week + 1);
    if (!b) return;
    b.promised = value === 'promise';
    page.chosen[key] = value;
    return;
  }
  page.chosen[key] = value;
  if (key === 'hire' && value !== 'none') {
    const t = hireTemplate(value);
    if (!t || !page.candidates.includes(value)) return;
    const carried = s.castChapter?.actors[t.id] ?? s.castChapter?.portable?.[t.id];
    if (carried) {
      say(
        s,
        'narrator',
        `${t.name} cannot join from here. Their saved story from another game would skip days they have not lived. Start a matching chapter for them instead.`,
        'journal',
      );
      return;
    }
    const p = personFromCommunity(s.chef, t.id);
    acceptKitchenShift(p, s.minute);
    s.people.push(p);
    s.crew.push({
      id: t.id,
      castId: required(CAST.find((c) => c.castId.split('.')[2] === t.id)).castId,
      name: t.name,
      home: t.home,
      founder: false,
      since: page.week + 1,
      wage: t.wage,
      template: t.id,
    });
    s.cooks.push(blankCook(t.id));
    // First impressions: what the chef sees and is told at the back door.
    glimpsePerson(s.chef, p, s.minute, 1);
  } else if (key === 'offday') {
    const p = personOf(s, 'dilek');
    if (value === 'yes') {
      memberOf(s, 'dilek').offDay = 2;

      socialEvent(p, { at: s.minute, kind: 'help', otherId: CHEF, byMe: false, magnitude: 0.7 });
    }
  } else if (key.startsWith('tab:')) {
    const st = s.regulars[key.slice(4)];
    if (!st) return;
    const choice = value as TabChoice;
    if (choice === 'ask') st.tab = 'asked';
    if (choice === 'forgive') {
      st.tab = 'forgiven';
      st.regard = clamp(st.regard + 0.25);
    }
  } else if (key === 'price' && value === 'raise') {
    s.price += 5;
    s.raises += 1;
    for (const r of Object.values(s.regulars)) r.regard = clamp(r.regard - 0.08);
  } else if (key === 'letgo' && value !== 'none') {
    const m = s.crew.find((x) => x.id === value && !x.left);
    if (m)
      m.left = {
        night: s.night,
        words: m.founder ? 'Twenty years, and a niece lets me go. Fine.' : 'Fine. Pay me for the week.',
      };
  } else if (key === 'sell') s.sold = value === 'sell';
}

function* leaveSunday(s: GameState): Slices<void> {
  const n = s.night;
  const pl = planOf(n);
  const sunday = (pl.week - 1) * 7 + 6;

  const people = [...livePeople(s), s.chef],
    tasks = people.map((person) => ({
      person,
      at: sunday * 1440 + 1380,
      affordance: offer('sleep', {
        mode: 'sleep',
        duration: 540,
        effort: 0,
        advertises: { sleep: 1, rest: 0.5 },
      }),
    }));
  for (const person of people.filter((p) => p.agenda.commitments.some((c) => c.label === 'maghrib')))
    tasks.push({
      person,
      at: sunday * 1440 + 1125,
      affordance: offer('pray', {
        duration: 8,
        effort: 0,
        advertises: { meaning: 0.3 },
        norms: [{ normId: 'salah', relation: 'fulfills' }],
      }),
    });
  yield* livedKitchenHours(s, tasks, sunday * 1440 + 1920);
  const next = planOf(n + 1);
  for (let d = sunday + 1; d < next.day; d++) yield* offDay(s, d);
  yield* dayHours(s, next.day);
  startNight(s, n + 1);
}

// ---------- save, export, replay ----------

export interface Export {
  game: string;
  framework: string;
  plainNarration?: boolean;
  seed: number;
  inputs: Input[];
  state: GameState;
  hf4Host?: { schema: string };
  castChapter?: KitchenChapter;
  releasedCast?: string[];
}

/**
 * A copy of the game for a file. The seed and the inputs give the same run again, so the framework's archive is
 * left out: a kitchen opened from a save no longer holds its whole past and could not write one.
 */
export function exportRun(s: GameState, framework: string): Export {
  return {
    game: s.version,
    framework,
    ...(s.plainNarration ? { plainNarration: true } : {}),
    seed: s.seed,
    inputs: s.inputs,
    state: plainState(s),
    hf4Host: { schema: HF4_HOST.schema },
    ...(s.castChapter ? { castChapter: structuredClone(s.castChapter) } : {}),
  };
}

/** The kitchen's own state with its people as read from the run, without the run itself. */
export const plainState = (s: GameState): GameState => structuredClone(s);

/** The kitchen with the framework's full archive. Only a kitchen played from its start can write one. */
export function cloneState(s: GameState): GameState {
  return { ...structuredClone(s), hf4: checkpoint(s.chef) };
}

export function restoreState(json: GameState): GameState {
  if (json.version !== GAME_VERSION) throw new Error('Invalid saved kitchen.');
  requireChapterAuthority(json.castChapter);
  if (!json.hf4) throw new Error('Keep this file and start a new game.');
  const c = restoreCommunity(json.hf4, [...json.people, json.chef]);
  const { hf4: _archive, ...state } = json;
  const restored = {
    ...structuredClone(state),
    people: json.people.map((p) => personFromCommunity(required(c.people[0]), p.id)),
    chef: personFromCommunity(required(c.people[0]), 'chef'),
  };
  bindHF4World(restored);
  return restored;
}

/**
 * A second kitchen from this exact moment, for working something out without touching this one. It costs a
 * copy. `restoreState(cloneState(s))` gives the same kitchen but executes the whole run again.
 */
export function forkState(s: GameState): GameState {
  const people = forkCommunity(s.chef);
  const of = (id: string) => required(people.find((p) => p.id === id));
  const fork: GameState = {
    ...structuredClone({ ...s, people: [], chef: null as unknown as Person }),
    people: s.people.map((p) => of(p.id)),
    chef: of('chef'),
  };
  bindHF4World(fork);
  return fork;
}

/** A kitchen whole: its own state, its people and their run, all from one moment. */
export interface KitchenCopy {
  state: GameState;
  people: string[];
  host: KitchenRunHost;
  run: RunCopy;
}
export function copyKitchen(s: GameState): KitchenCopy {
  return { state: structuredClone(s), people: communityIds(s.chef), ...communityRun(s.chef).copy() };
}
/** Go on from a copy this page stored. Nothing is played again. A copy that cannot continue throws. */
export function openKitchen({ state, people, host, run }: KitchenCopy): GameState {
  if (state.version !== GAME_VERSION) throw new Error('Invalid saved kitchen.');
  requireChapterAuthority(state.castChapter);
  const c = communityAround(KitchenRun.fromCopy(host, run), people, [...state.people, state.chef]);
  const opened = {
    ...structuredClone(state),
    people: state.people.map((p) => personFromCommunity(required(c.people[0]), p.id)),
    chef: personFromCommunity(required(c.people[0]), 'chef'),
  };
  bindHF4World(opened);
  return opened;
}

/** Rebuild a run from its seed and input log, stepping service minutes until `until` (or the last input). */
export function* replaySlices(
  seed: number,
  inputs: readonly Input[],
  until?: number,
  edition: string = GAME_VERSION,
  chapter?: KitchenChapter,
): Slices<GameState> {
  const s = yield* newGameSlices(seed, edition, chapter);
  for (const inp of inputs) {
    while (s.phase === 'service' && s.minute < inp.at) {
      yield* stepSlices(s);
      yield s.minute;
    }
    s.inputs.push(inp);
    if (s.phase !== 'service' || AT_ONCE.includes(inp.kind)) yield* applyPendingSlices(s);
  }
  if (until !== undefined)
    while (s.phase === 'service' && s.minute < until) {
      yield* stepSlices(s);
      yield s.minute;
    }
  return s;
}

export const replay = (...args: Parameters<typeof replaySlices>): GameState => drain(replaySlices(...args));

/** Whether an export or save can be replayed by this edition of the game. */
export const canReplay = (game: string | undefined): boolean => game === GAME_VERSION;

/** A compact fingerprint of everything that matters, for replay checks. */
export function fingerprint(s: GameState): string {
  const { host, run } = communityRun(s.chef).copy();
  // The living state alone: the copy's journal depends on when the past was last dropped.
  return JSON.stringify({ state: plainState(s), host, living: JSON.parse(run.body).current });
}

export { CLOSE, OPEN, RUSH_FROM, RUSH_TO };

function coverUntil(s: GameState): number {
  return closeAt(s.night);
}

/** How long a cook helps at another station before going back to the one they promised. */
export const HELP = 25;

/** Until when a cook asked for this station now would stay there. */
export function askedUntil(s: GameState, id: CookId, station: Station): number {
  const held = cookOf(s, id).promise;
  if (held && s.minute < held.until && held.station !== station) return Math.min(held.until, s.minute + HELP);
  return cookOf(s, id).leavesAt ?? coverUntil(s);
}

function stationPromise(s: GameState, id: CookId, station: Station): string {
  const held = cookOf(s, id).promise;
  const end = publicClock(askedUntil(s, id, station));
  const place = VERB_WORD[station] ?? station;
  if (held && held.station !== station) return voiceOf(id).cover(place, end);
  return voiceOf(id).promise(place, end);
}

export function stationRequestLine(s: GameState, _id: CookId): string | null {
  return `Ask the cook to work at a station until ${publicClock(coverUntil(s))}. Another request can change it.`;
}

export function coverLine(s: GameState, id: CookId): string | null {
  const c = cookOf(s, id);
  const held = c.cover ?? c.promise;
  if (!held || s.minute >= held.until) return null;
  const place = VERB_WORD[held.station] ?? held.station;
  return held.station === c.promise?.station || !c.promise
    ? voiceOf(id).promise(place, publicClock(held.until))
    : voiceOf(id).cover(place, publicClock(held.until));
}

/** The promised party comes first, then the tables in order. */
const promisedPriority = (s: GameState): Ticket | undefined =>
  s.tickets.find((t) => t.status === 'open' && bookingOf(s, t.id)?.promised);

function allocationOrder(s: GameState): Ticket[] {
  const promised = promisedPriority(s);
  return promised ? [promised, ...s.tickets.filter((t) => t !== promised)] : s.tickets;
}

// ---------- the agreed board ----------

export function boardDefaults(s: GameState): BoardRow[] {
  const ids = onShift(s);
  const previous = s.previousBoard ?? [];
  return ids.map((id, i) => {
    const old = previous.find((r) => r.cook === id);
    const home = memberOf(s, id).home;
    const fallback = stationsTonight(s)[i % stationsTonight(s).length] ?? 'cold';
    return {
      cook: id,
      station:
        old && stationsTonight(s).includes(old.station)
          ? old.station
          : stationsTonight(s).includes(home)
            ? home
            : fallback,
      breakAt: old?.breakAt ?? 18 * 60 + 10 + i * 25,
      cover: old
        ? old.cover && ids.includes(old.cover)
          ? old.cover
          : null
        : (ids.find((x) => x !== id && memberOf(s, x).home === 'dish') ?? null),
    };
  });
}

/** Match ad-hoc requests: a request to change jobs reviews the current activity rather than offering it anew. */
function coverOffers(s: GameState, id: CookId, station: Station, duration: number): Affordance[] {
  const current = personOf(s, id).activity?.affordanceId;
  return offersFor(s, id, station)
    .filter((a) => !current || a.id !== current || a.id === station)
    .map((a) =>
      a.id === station ? { ...a, duration, ...(a.followedBy ? { followedBy: undefined } : {}) } : a,
    );
}

/** HF decides the requested station for the agreed interval; cover is the existing cover state. */
function takeStation(
  s: GameState,
  c: CookState,
  station: Station,
  until: number,
  quiet: boolean,
): { accepted: boolean; says: string } {
  const p = personOf(s, c.id);
  if (p.activity) interrupt(p, s.minute, 'voice:chef');
  const offers = coverOffers(
    s,
    c.id,
    station,
    Math.max(1, s.phase === 'board' ? closeAt(s.night) - s.minute - 20 : until - s.minute),
  ).map((a) =>
    a.id === station
      ? {
          ...a,
          // HF weighs the whole night's work. Execution ends the first span at the agreed meal break.
          duration: Math.max(1, s.phase === 'board' ? closeAt(s.night) - s.minute - 20 : until - s.minute),
          ...(a.followedBy ? { followedBy: undefined } : {}),
        }
      : a,
  );
  const rec = decide(p, offers, { suggestion: suggestion(station) });
  const r = rec.suggestion;
  const says = r ? (suggestionWords(p, r, station)?.text ?? r.says) : 'No, Chef.';
  const aff = offers.find((a) => a.id === station);
  const accepted = !!aff && rec.chosenAffordanceId === station && r?.verdict === 'assented';
  if (!quiet)
    say(
      s,
      c.id,
      accepted ? voiceOf(c.id).cover(VERB_WORD[station] ?? station, publicClock(until)) : says,
      'answer',
    );
  if (!accepted || !aff) return { accepted: false, says };

  if (!begin(p, aff, rec)) return { accepted: false, says: 'I cannot start that work now.' };
  c.cover = { station, until };

  if (!c.night.worked.includes(station)) c.night.worked.push(station);
  return { accepted: true, says };
}

function* agreeBoard(s: GameState, rows: BoardRow[]): Slices<void> {
  const result: BoardRow[] = [];
  // A revision replaces the proposal. A refused revision must not leave an invisible old yes running.
  for (const id of onShift(s)) {
    const c = cookOf(s, id);
    const p = personOf(s, id);
    if (c.cover && p.activity) endActivity(p, 'interrupted', s.minute);
    c.cover = null;
    c.promise = null;
  }
  // One row per present cook; malformed or absent rows cannot create commitments.
  for (const id of onShift(s)) {
    const raw = rows.find((r) => r.cook === id);
    if (!raw || !stationsTonight(s).includes(raw.station) || !Number.isFinite(raw.breakAt)) continue;
    const breakAt = Math.round(Math.max(17 * 60 + 30, Math.min(CLOSE - 25, raw.breakAt)));
    const row: BoardRow = {
      cook: id,
      station: raw.station,
      breakAt,
      cover: raw.cover !== id && onShift(s).includes(raw.cover ?? '') ? raw.cover : null,
    };
    const c = cookOf(s, id);
    const until = nightStart(s.night) + breakAt;
    yield { answering: id };
    const reply = takeStation(s, c, row.station, until, true);
    row.accepted = reply.accepted;
    if (reply.accepted) c.promise = { station: row.station, until: closeAt(s.night) };
    row.answer = row.accepted
      ? `${voiceOf(id).promise(VERB_WORD[row.station] ?? row.station, publicClock(closeAt(s.night)))} I eat at ${publicClock(until)}, for twenty minutes.`
      : reply.says;
    // Keep the actual HF answer rather than replacing a no with a generic yes.
    say(s, id, row.answer, 'answer');

    result.push(row);
  }
  // A named relief cook gets their own HF answer, separately from their home station.
  for (const row of result) {
    if (!row.accepted || !row.cover) continue;
    const p = personOf(s, row.cover);
    const own = result.find((r) => r.cook === row.cover);
    const collision = result.some(
      (other) =>
        other !== row &&
        other.cover === row.cover &&
        other.coverAccepted &&
        Math.abs(other.breakAt - row.breakAt) < 20,
    );
    if ((own && Math.abs(own.breakAt - row.breakAt) < 20) || collision) {
      row.coverAccepted = false;
      const line =
        'That time overlaps with my own break, or with another station I agreed to take over. I cannot promise both.';
      row.answer += ` ${nameOf(s, row.cover)}: “${line}”`;
      say(s, row.cover, line, 'answer');
      continue;
    }
    const affs = coverOffers(s, row.cover, row.station, 20);
    yield { answering: row.cover };
    if (p.activity) interrupt(p, s.minute, 'voice:chef');
    const rec = decide(p, affs, { suggestion: suggestion(row.station) });

    row.coverAccepted = rec.chosenAffordanceId === row.station && rec.suggestion?.verdict === 'assented';
    const answer = rec.suggestion;
    const says = answer ? (suggestionWords(p, answer, row.station)?.text ?? answer.says) : 'No.';
    const line = row.coverAccepted
      ? voiceOf(row.cover).relief(VERB_WORD[row.station] ?? row.station, publicClock(row.breakAt))
      : says;
    row.answer += ` ${nameOf(s, row.cover)}: “${line}”`;
    say(s, row.cover, line, 'answer');
    if (own?.accepted) {
      const cook = cookOf(s, row.cover);
      cook.cover = null;
      if (!resumeBoardStation(s, cook, own.station, nightStart(s.night) + own.breakAt)) {
        own.accepted = false;
        own.answer += ' I cannot resume that station now.';
        cook.cover = null;
      }
    }
  }
  s.board = { rows: result, agreed: true };
}

/** A deferred answer is deliberately a no, never an invisible queue. */
export function pendingCoverLine(s: GameState, id: CookId): string | null {
  const a = s.lastAnswer;
  if (a?.who !== id || !['deferred', 'modified'].includes(a.verdict)) return null;
  const station = stationOf(s, id);
  return `${nameOf(s, id)} ${station ? `is at ${VERB_WORD[station]} now, but` : ''} has not promised to stay at a station. Ask another cook, or ask again later.`.replace(
    / {2}/g,
    ' ',
  );
}

export function staffingOptions(s: GameState, d: StaffingDecision): CookId[] {
  return onShift(s).filter((id) => {
    if (
      id === d.who ||
      d.refused?.includes(id) ||
      !inKitchen(s, id) ||
      cookOf(s, id).pending ||
      stationOf(s, id) === d.station
    )
      return false;
    const offers = coverOffers(s, id, d.station, Math.max(1, d.until - s.minute));
    return (
      predictAs(s.chef, personOf(s, id), offers, suggestion(d.station)).resolution.verdict === 'assented'
    );
  });
}

/** Said when a cook walks away from the station they agreed to. The panel tells what they are doing instead. */
export const LEFT_STATION = 'I have left my station, Chef.';

function raiseStaffing(
  s: GameState,
  who: CookId,
  station: Station,
  until: number,
  reason: string,
  words = reason,
) {
  s.staffing ??= [];
  const list = s.staffing;
  if (list.some((d) => d.who === who && d.station === station && (d.until > s.minute || d.open === true)))
    return;
  const d: StaffingDecision = {
    id: list.length,
    who,
    station,
    until,
    reason,
    state: 'asking',
    open: true,
  };
  list.push(d);
  say(s, who, words, 'call');
}

/** The first yes of the night is the cook's word until closing time. After that, another station is help for a while. */
function agreeStation(s: GameState, c: CookState, station: Station) {
  c.cover = { station, until: askedUntil(s, c.id, station) };
  const held = c.promise;
  if (!held || s.minute >= held.until || held.station === station) c.promise = { ...c.cover };
}

/** Back to the promised station, without a new question. False when there is no promise to keep. */
function keepPromise(s: GameState, c: CookState): boolean {
  const held = c.promise;
  if (!held || s.minute >= held.until) return false;
  if (c.cover && c.cover.until > s.minute && stationOf(s, c.id) === c.cover.station) return true;
  if (stationOf(s, c.id) === held.station) {
    c.cover = { ...held };
    return true;
  }
  return resumeBoardStation(s, c, held.station, held.until);
}

/** Minutes between saying it and going, so the chef can plan for it. */
export const NOTICE = 5;
const BLADDER_NOTICE = 0.72;
const HUNGRY = 0.16;
const MEAL = 20;

const prayedTonight = (s: GameState) =>
  s.said.some((x) => x.at >= openAt(s.night) - 5 && x.who === 'narrator' && x.text.includes('sunset prayer'));

/** What this cook needs soon, if they should say so now. */
function needSoon(s: GameState, c: CookState, breakAt: number | undefined): Detour | null {
  const p = personOf(s, c.id);
  const m = s.minute - nightStart(s.night);
  const meal = breakAt !== undefined && m < breakAt + MEAL ? breakAt - m : Number.POSITIVE_INFINITY;
  if (p.body.satiety < HUNGRY || p.body.hydration < HUNGRY || p.body.exertion > 0.9) {
    if (meal > NOTICE + 5) return 'hunger';
  }
  // He prays inside his meal break when that comes in time. Otherwise he goes before the window closes.
  const prays =
    c.id === 'selim' && m >= SELIM_PRAYER_WINDOW.from && m <= SELIM_PRAYER_WINDOW.until - 8 - NOTICE;
  if (prays && !prayedTonight(s) && !(breakAt !== undefined && m < breakAt && breakAt <= 18 * 60 + 55))
    return 'prayer';
  if ((p.body.bladder?.fill ?? 0) >= BLADDER_NOTICE && meal > NOTICE) return 'bathroom';
  return null;
}

const DETOUR: Record<Detour, Affordance> = {
  bathroom: offer('toilet', {
    label: 'use the bathroom',
    duration: 3,
    effort: 0,
    advertises: { relief: 0.4 },
  }),
  prayer: offer('pray', {
    label: 'pray maghrib',
    duration: 8,
    effort: 0,
    advertises: { meaning: 0.3 },
    norms: [{ normId: 'salah', relation: 'fulfills' }],
  }),
  hunger: offer('eat', {
    label: 'eat and catch my breath',
    duration: MEAL,
    effort: 0,
    advertises: { food: 0.6, water: 0.6, rest: 0.5 },
  }),
};

/**
 * A promise holds. The cook stays where they said, and leaves only for what they announced, for what the chef asked
 * or allowed, and for the meal in the plan. After each of these they come back alone. True when this minute is
 * settled and nothing is left to decide.
 */
function promiseMinute(s: GameState, c: CookState): boolean {
  const m = s.minute;
  if (c.mealContinuationUntil !== undefined && m >= c.mealContinuationUntil) delete c.mealContinuationUntil;
  if (c.pending) return false;
  if (c.leavesAt !== undefined && m >= c.leavesAt) {
    // Going at nine was agreed, so nothing is weighed against it now. The last cook in the kitchen waits for another.
    const person = personOf(s, c.id);
    const home = everyOffer(s, c.id).find((a) => a.id === 'home');
    if (home) {
      releaseShift(person, m);
      if (person.activity) endActivity(person, 'completed', m);
      if (begin(person, home, decide(person, [home]))) {
        delete c.leavesAt;
        kitchenStarted(s, c.id, 'home');
        wentHome(s, c);
        return true;
      }
    }
  }
  const held = c.promise;
  if (!held) return false;
  if (m >= held.until) {
    c.promise = null;
    return false;
  }
  const p = personOf(s, c.id);
  const voice = voiceOf(c.id);
  const place = VERB_WORD[held.station] ?? held.station;
  const back = () => {
    if (keepPromise(s, c)) say(s, c.id, voice.back(place), 'journal');
  };
  if (c.mealContinuationUntil !== undefined && p.activity) delete c.mealContinuationUntil;

  const row = s.board?.rows.find((r) => r.cook === c.id);
  const start = row ? nightStart(s.night) + row.breakAt : Number.NaN;
  const end = start + MEAL;
  if (row && m >= start && m <= end) {
    c.detour = null;
    if (m === start) {
      if (p.activity) endActivity(p, 'completed', m);
      c.cover = null;
      beginBoardBreak(s, c, end);
      const smokes = p.activity?.affordanceId === 'smoke';
      say(s, c.id, (smokes ? SMOKE_THEN_MEAL : voice.meal)(publicClock(end)), 'journal');
      if (row.cover && row.coverAccepted && inKitchen(s, row.cover)) {
        const relief = cookOf(s, row.cover);
        if (!relief.detour?.started && resumeBoardStation(s, relief, held.station, end))
          say(s, relief.id, voiceOf(relief.id).cover(place, publicClock(end)), 'journal');
      }
    } else if (m === end) {
      if (!stationOf(s, c.id)) {
        if (p.activity) endActivity(p, 'completed', m);
        back();
      }
      return true;
    } else if (!stationOf(s, c.id) && (!p.activity || m >= p.activity.endsAt)) {
      // A private moment can happen during the agreed break, then the cook eats before returning.
      if (p.activity) endActivity(p, 'completed', m);
      delete c.mealContinuationUntil;
      beginBoardBreak(s, c, end, false);
    }
    askWhoCovers(s, c, held.station, end);
    return true;
  }
  if (row && m === start - NOTICE && !c.detour) say(s, c.id, voice.mealSoon, 'call');

  if (c.detour?.started) {
    if (p.activity?.affordanceId === DETOUR[c.detour.why].id && m < p.activity.endsAt) {
      if (c.detour.why === 'hunger') askWhoCovers(s, c, held.station, p.activity.endsAt);
      return true;
    }
    const long = c.detour.why !== 'bathroom';
    if (p.activity) endActivity(p, 'completed', m);
    c.detour = null;
    if (long) back();
    else keepPromise(s, c);
    return true;
  }
  const here = stationOf(s, c.id);
  if (c.detour && m >= c.detour.at && (here || !p.activity)) {
    const { why } = c.detour;
    if (p.activity) endActivity(p, 'completed', m);
    c.cover = null;
    const away = DETOUR[why];
    if (begin(p, away, decide(p, [away]))) {
      c.detour.started = true;
      say(
        s,
        c.id,
        why === 'prayer' ? PRAYER_NOW : why === 'hunger' ? voice.hungryNow : voice.bathroomNow,
        'journal',
      );
      if (why === 'prayer')
        say(s, 'narrator', 'Selim stepped into the storeroom to say the sunset prayer.', 'journal');
    } else {
      c.detour = null;
      keepPromise(s, c);
    }
    return true;
  }
  if (!c.detour && here) {
    const why = needSoon(s, c, row?.breakAt);
    if (why) {
      c.detour = { why, at: m + NOTICE };
      say(
        s,
        c.id,
        why === 'prayer' ? PRAYER_SOON : why === 'hunger' ? voice.hungrySoon : voice.bathroomSoon,
        'call',
      );
    }
  }
  if (here && c.cover && m < c.cover.until) return apronMinute(s, c, here) || true;
  // Anything else running now is something the chef asked for or allowed. Afterwards the cook returns.
  if (p.activity && !here && m < p.activity.endsAt) return true;
  const was = p.activity?.affordanceId ?? '';
  if (p.activity) endActivity(p, 'completed', m);
  if (['break', 'eat', 'phone'].includes(was) || (here && here !== held.station)) back();
  else keepPromise(s, c);
  return true;
}

/** Nevin's apron is Selim's own decision, on the one night it is offered. It is the one thing that outranks his word. */
function apronMinute(s: GameState, c: CookState, station: Station): boolean {
  if (s.minute % 5 !== 0 || s.apron) return false;
  const apron = everyOffer(s, c.id).find((a) => a.id === 'apron');
  const p = personOf(s, c.id);
  const work = everyOffer(s, c.id).find((a) => a.id === station);
  if (!apron || !work || !p.activity) return false;
  const rec = decide(p, [{ ...work, duration: remainingMinutes(p.activity.endsAt, s.minute) }, apron]);
  if (rec.chosenAffordanceId !== 'apron' || !begin(p, apron, rec)) return false;
  c.cover = null;
  wearApron(s, c);
  return true;
}

function wearApron(s: GameState, c: CookState) {
  s.apron = c.id;
  say(
    s,
    'narrator',
    'Selim came out of the storeroom and tied on Nevin’s apron. He said nothing. He called out the next order.',
    'journal',
  );
  stamp(s, 'apron');
}

/** A station nobody covers becomes a question once work waits there. It is asked once for each absence. */
function askWhoCovers(s: GameState, c: CookState, station: Station, until: number) {
  if (waitingAt(s, station) <= 0 || onShift(s).some((id) => stationOf(s, id) === station)) return;
  raiseStaffing(
    s,
    c.id,
    station,
    until,
    'I am eating now, Chef.',
    voiceOf(c.id).needCover(VERB_WORD[station] ?? station),
  );
}

/** The break stays twenty minutes; the cook still has their own quiet life inside it. */
function beginBoardBreak(s: GameState, c: CookState, end: number, personal = true) {
  const p = personOf(s, c.id);
  const meal = offer('eat', {
    label: 'take my agreed meal break',
    duration: Math.max(1, end - s.minute),
    effort: 0,
    advertises: { food: 0.5, water: 0.5, rest: 0.35 },
  });
  const quiet = personal
    ? everyOffer(s, c.id).filter((a) => ['skim', 'pray', 'smoke', 'phone'].includes(a.id))
    : [];
  const rec = decide(p, [meal, ...quiet]);
  const chosen = [meal, ...quiet].find((a) => a.id === rec.chosenAffordanceId);
  if (chosen) begin(p, chosen, rec);
  notePrompt(s, c.id, p);
  noteResolve(s, c, p, rec);
  // Quiet acts have no staffing alert, objective, or reward. Return time is unchanged.
  if (chosen?.id === 'pray' && !prayedTonight(s))
    say(s, 'narrator', 'Selim stepped into the storeroom to say the sunset prayer.', 'journal');
  if (chosen?.id === 'phone' && s.request?.kind === 'phone' && s.request.who === c.id) s.request.rang = true;
}

/** Execute an agreement already accepted through HF, using the same cover and activity as an ad-hoc yes. */
function resumeBoardStation(s: GameState, c: CookState, station: Station, until = closeAt(s.night)) {
  const p = personOf(s, c.id);
  if (p.activity) endActivity(p, 'interrupted', s.minute);
  const aff = offersFor(s, c.id, station).find((a) => a.id === station);
  if (!aff) return false;
  const agreed = { ...aff, duration: Math.max(1, until - s.minute), followedBy: undefined };
  // No new suggestion: this is carrying out the prior agreement, not asking again.
  const rec = decide(p, [agreed]);
  if (begin(p, agreed, rec)) {
    c.cover = { station, until };

    return true;
  }
  return false;
}

function detectBoardGaps(s: GameState) {
  for (const decision of s.staffing ?? []) {
    const staffed = onShift(s).some((id) => stationOf(s, id) === decision.station);

    // The answer belongs to the actual absence: it ends when somebody works there, or when a
    // relief cook's agreed window ends. A guessed deadline never counts as anyone covering it.
    if (decision.open !== false && (staffed || (decision.cover && s.minute >= decision.until)))
      decision.open = false;
    if (decision.state === 'asking') {
      if (staffed) decision.state = 'covered';
      else if (s.minute >= decision.until) decision.state = 'lapsed';
    }
  }
  for (const row of s.board?.rows ?? []) {
    if (!row.accepted) continue;
    const c = cookOf(s, row.cook);
    const local = s.minute - nightStart(s.night);
    if (local >= row.breakAt && local < row.breakAt + 20) continue;
    if (
      s.board?.rows.some(
        (other) =>
          other.cover === row.cook &&
          other.coverAccepted &&
          local >= other.breakAt &&
          local < other.breakAt + 20,
      )
    )
      continue;
    // Every other absence was announced, and its question was asked when it began.
    if (!c.gone) continue;
    if (onShift(s).some((id) => stationOf(s, id) === row.station)) continue;

    raiseStaffing(
      s,
      row.cook,
      row.station,
      closeAt(s.night),
      'I have to leave the kitchen.',
      voiceOf(row.cook).first.home ?? voiceOf(row.cook).left,
    );
  }
}

// ---------- returning parties and promises ----------

/** Share of the till left after a paid bill that next week's creditor adds, having seen the queue. */
export const SEEN_SHARE = 0.5;
/** The Sunday card for one offered party. */
export function partyCard(s: GameState, party: string): PartyCard | null {
  const b = [...(s.bookings ?? [])].reverse().find((b) => b.party === party);
  const p = partyOf(party);
  if (!b || !p) return null;
  const cook = activeCrew(s).find(
    (m) => (s.board?.rows.find((r) => r.cook === m.id && r.accepted)?.station ?? m.home) === b.signature,
  );
  const trust = cook ? trustOf(personOf(s, cook.id)) : 0.5;
  const band = trust > 0.55 ? 'warm' : trust < 0.42 ? 'cool' : 'even';
  const words = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
  return {
    party,
    host: p.host,
    night: planOf(b.night).title,
    at: b.at,
    servedBy: b.servedBy,
    order: (['grill', 'cold', 'oven'] as const)
      .filter((st) => b.order[st] > 0)
      .map(
        (st) =>
          `${words[b.order[st]] ?? b.order[st]} ${st === 'oven' ? 'from the oven' : st === 'cold' ? 'from the cold side' : 'from the grill'}`,
      )
      .join(', '),
    signature: 'Their order comes first and goes out on time.',
    cook: cook
      ? {
          who: cook.id,
          text:
            band === 'warm'
              ? 'We can put them first. Keep someone at each station.'
              : band === 'cool'
                ? 'A promise needs enough people. Do not count on me skipping my break.'
                : 'They come first, but the other tables still need their food.',
        }
      : null,
  };
}

/** Tonight's returning parties, booked earlier. */
export function partiesTonight(s: GameState): Booking[] {
  return (s.bookings ?? []).filter((b) => b.night === s.night);
}

/** The booking a ticket belongs to, if any. */
export function bookingOf(s: GameState, ticket: number): Booking | undefined {
  return s.bookings?.find((b) => b.ticket === ticket && b.night === s.night);
}

/** Stable Sunday guests; only the food writer's earned invitation is conditional. */
export function partyChoices(seed: number, week: number, criticSmiled = false): string[] {
  if (week < 1 || week > 3) return [];
  const pool = PARTIES.filter((p) => !p.critic).sort(
    (a, b) => hashUnit(seed, 51, week, PARTIES.indexOf(a)) - hashUnit(seed, 51, week, PARTIES.indexOf(b)),
  );
  const first = week === 1 && criticSmiled ? partyOf('writer') : pool[0];
  const second = pool.find((p) => p.id !== first?.id && p.weekday !== first?.weekday);
  return [first, second].flatMap((p) => (p ? [p.id] : []));
}

function bookParties(s: GameState, page: SundayPage) {
  const smiled = s.reports.some((r) => r.night === 5 && r.critic === 'pleased');
  page.parties = partyChoices(s.seed, page.week, smiled);
  s.bookings ??= [];
  const clean = s.reports.filter((r) => planOf(r.night).week === page.week).every((r) => r.walked === 0);
  const bonus = Number(clean) + Math.min(2, s.bookings.filter((b) => b.outcome === 'kept').length);
  for (const id of page.parties) {
    const p = partyOf(id);
    const night = NIGHT_PLANS.find((n) => n.week === page.week + 1 && n.weekday === p?.weekday);
    if (!p || !night) continue;
    const order = { grill: p.order.grill ?? 0, cold: p.order.cold ?? 0, oven: p.order.oven ?? 0 };
    order[p.grows] += bonus;
    const at = nightStart(night.n) + p.at;
    s.bookings.push({
      party: id,
      week: page.week + 1,
      night: night.n,
      at,
      servedBy: at + 25,
      order,
      signature: p.signature.station,
      promised: false,
    });
  }
}

function addParties(s: GameState) {
  let id = Math.max(0, ...s.tickets.map((t) => t.id)) + 1;
  for (const b of partiesTonight(s)) {
    const p = partyOf(b.party);
    if (!p) continue;
    const t: Ticket = {
      id: id++,
      table: 1 + Math.floor(hashUnit(s.seed, 52, b.night, PARTIES.indexOf(p)) * 9),
      at: b.at,
      ...b.order,
      doneGrill: 0,
      doneCold: 0,
      doneOven: 0,
      patience: b.promised ? 35 : s.pace === 'nevin' ? 38 : weekOf(b.week).patience,
      price: s.price + PIDE_PRICE * b.order.oven,
      party: b.party,
      status: 'waiting',
    };
    if (p.regular) t.regular = p.regular;
    b.ticket = t.id;
    s.tickets.push(t);
  }
  s.tickets.sort((a, b) => a.at - b.at || a.id - b.id);
}

export const PROMISE_PREMIUM = 650;

function finishParty(s: GameState, t: Ticket): number {
  const b = bookingOf(s, t.id);
  const p = b ? partyOf(b.party) : undefined;
  if (!b || !p) return t.price;
  if (b.outcome) return t.partyPay ?? t.price;
  const kept = !!(b.promised && t.status === 'served' && (t.servedAt ?? Infinity) <= b.servedBy);
  b.outcome = b.promised ? (kept ? 'kept' : 'broken') : t.status === 'served' ? 'served' : 'walked';
  const st = p.regular ? s.regulars[p.regular] : undefined;
  if (st) {
    if (b.promised || t.status === 'walked') st.regard = clamp(st.regard + (kept ? 0.15 : -0.2));
    if (kept) st.friendNext = true;
  }
  say(
    s,
    'narrator',
    t.status === 'walked'
      ? p.walked
      : b.promised
        ? kept
          ? `${p.host}: “It came on time, as you promised. Thank you.”`
          : `${p.host}: “We agreed on a time.”`
        : b.promised
          ? kept
            ? p.kept
            : p.broken
          : p.served,
    'journal',
  );
  if (b.promised && t.status === 'walked') say(s, 'narrator', 'I had promised them.', 'journal');

  t.partyPay = t.status === 'served' ? partyBasePay(s, t, b) + (kept ? PROMISE_PREMIUM : 0) : 0;
  return t.partyPay;
}

/** A returning regular still has their tab; an ordinary party keeps their usual response to the wait. */
function partyBasePay(s: GameState, t: Ticket, b: Booking): number {
  let pay = t.price;
  const r = t.regular ? regularOf(t.regular) : undefined;
  const st = t.regular ? s.regulars[t.regular] : undefined;
  if (!r || !st) return pay;
  if (st.tab === 'open') pay = 0;
  if (st.tab === 'asked') {
    const part = Math.min(r.owes, 300);
    pay += part;
    st.tab = 'paying';
    say(
      s,
      'narrator',
      `${capital(r.name)} put ₺${part} on the pass without a word. Then they paid for supper too.`,
      'journal',
    );
  }
  if (!b.promised) {
    const wait = (t.servedAt ?? s.minute) - t.at;
    st.regard = clamp(st.regard + (wait < 15 ? 0.1 : wait > 25 ? -0.05 : 0.03));
    if (st.regard > 0.8 && !st.friendNext) {
      st.friendNext = true;
      stamp(s, 'friend');
    }
  }
  return pay;
}

function hireServiceWords(id: string, verdict: string): string {
  const yes = ['assented', 'complied'].includes(verdict);
  const words: Record<string, [string, string]> = {
    zeynep: ['I can do that before I leave for my boys.', 'My paid shift has limits, Chef.'],
    hulya: [
      'I worked in Antalya kitchens. I will take this job.',
      'I worked in Antalya kitchens. I still need you to hear my answer.',
    ],
    murat: [
      'I will take that job; watch how it goes.',
      'I said I could do a lot. That does not mean everything at once.',
    ],
    sam: [
      'Show me if I get it wrong. I am still learning this kitchen.',
      'I need paid hours. I am still learning this kitchen.',
    ],
  };
  return words[id]?.[yes ? 0 : 1] ?? '';
}

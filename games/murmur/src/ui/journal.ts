import { dayStart, PULL, WAKE, YOU } from '../sim/dilan-content.ts';
import { callFacts, completedChoices } from '../sim/facts.ts';
import {
  ctxOf,
  forkState,
  newGame,
  openMoment,
  optionsOf,
  otherVoiceInsists,
  queueInput,
  type ReplayWatch,
  replay,
  step,
  trustOf,
} from '../sim/game.ts';
import { momentById } from '../sim/moments.ts';
import type { Answer, GameState, LogLine } from '../sim/types.ts';

/** A retained edition may leave its play clock behind the HF action as the page turns. */
export function journalMinute(s: Pick<GameState, 'phase' | 'minute' | 'log'>): number {
  return s.phase === 'day' ? s.minute : Math.max(s.minute, s.log.at(-1)?.at ?? s.minute);
}

/** The outcome becomes visible when the sim clock reaches its completion. */
export function doneLine(s: GameState, a: Answer | null = s.answer): LogLine | undefined {
  if (!a) return undefined;
  return s.log.find((l) => l.who === 'narrator' && l.at >= a.at && l.at <= journalMinute(s));
}

/** Today's journal; only the still-open scene and pull remain on the choice card. */
export function journalLines(s: GameState): LogLine[] {
  const morning = dayStart(s.day) + WAKE - 1;
  return s.log.filter(
    (l) =>
      l.at >= morning &&
      l.at <= journalMinute(s) &&
      !(s.card && l.at === s.card.openedAt && (l.who === 'scene' || l.who === 'pull')),
  );
}

export interface MomentRecord {
  moment: string;
  sceneAt: number;
  scene: string;
  answer: Answer;
  said?: { id: string; ink: string };
  chosen: { id: string; ink: string };
  chosenAction: string;
  chosenLabel?: string;
  insisted: boolean;
  trustBefore?: number;
  trustAfter?: number;
  quiet: 'explicit' | 'timeout' | null;
  done?: LogLine;
  completed: boolean;
  /** What held just before she answered, so her reply needs no second replay of the week. */
  before?: { tired: boolean; missedMum: number; calledToday: boolean };
}

// Keep the forecast with the answer in memory only. The journal is also packed into saves.
const insisted = new WeakMap<Answer, boolean>();
export function pullInsisted(s: GameState, record: MomentRecord) {
  const { answer, sceneAt } = record;
  const known = insisted.get(answer);
  if (known !== undefined) return known;
  // A packed journal has no display metadata. Only a qualifying week-one streak needs earlier trust.
  const facts = s.facts.filter((fact) => fact.minute <= sceneAt);
  const result = otherVoiceInsists(
    s,
    momentById(record.moment),
    answer.borrowed,
    completedChoices({ facts, chosen: {} }),
    () => {
      const before = replay(
        s.seed,
        s.inputs.filter((input) => input.at < sceneAt),
        sceneAt,
        s.version,
        s.castChapter,
        s.plainEnglish,
      );
      return trustOf(before, PULL) >= trustOf(before, YOU);
    },
  );
  insisted.set(answer, result);
  return result;
}

/** Writes a record whenever an action settles the open card. Records keep their outcome line ungated. */
function recorder(raw: MomentRecord[]) {
  return (history: GameState, action: () => void, quiet: 'explicit' | 'timeout' | null) => {
    const card = history.card;
    const m = openMoment(history);
    const c = ctxOf(history);
    const options = m ? optionsOf(history, m) : [];
    const ink = (id: string) => {
      const option = options.find((o) => o.id === id);
      return option ? { id, ink: typeof option.ink === 'function' ? option.ink(c) : option.ink } : undefined;
    };
    // Materialize conditional text before action mutates c.flags or c.chosen.
    const words = new Map(options.map((o) => [o.id, ink(o.id)]));
    const trustBefore = card ? trustOf(history, YOU) : undefined;
    const pull =
      card &&
      m &&
      otherVoiceInsists(
        history,
        m,
        card.borrowed,
        c.chosen,
        () => trustOf(history, PULL) >= trustOf(history, YOU),
      );
    const logLength = history.log.length;
    const calledToday = callFacts(history).some((fact) => fact.day === history.day);
    action();
    const answer = history.answer;
    if (!card || history.card || !answer || answer.moment !== card.moment) return;
    insisted.set(answer, !!pull);
    const chosen =
      words.get(answer.chosen) ??
      (answer.chosen === 'none' ? { id: 'none', ink: 'Stay where she is.' } : undefined);
    if (!chosen) return;
    const chosenOption = options.find((o) => o.id === answer.chosen);
    const done = history.log.slice(logLength).find((l) => l.who === 'narrator');
    raw.push({
      moment: answer.moment,
      sceneAt: card.openedAt,
      scene: history.log.find((l) => l.who === 'scene' && l.at === card.openedAt)?.text ?? '',
      answer,
      said: answer.said ? words.get(answer.said) : undefined,
      chosen,
      chosenAction: chosenOption?.action ?? '',
      chosenLabel: chosenOption?.label,
      insisted: answer.insisted === true,
      trustBefore,
      trustAfter: trustOf(history, YOU),
      quiet: answer.said ? null : quiet,
      done,
      completed: done !== undefined,
      before: { tired: c.tired, missedMum: c.missedMum, calledToday },
    });
  };
}

/** The last step of a card's time settles it without the player. */
const runsOut = (s: GameState) => s.card !== null && s.minute >= s.card.closesAt;

interface Replayed {
  history: GameState;
  raw: MomentRecord[];
  consumed: number;
}

/** A replay of the player's inputs that can resume where it stopped, or continue from one already made. */
function replayer(
  s: GameState,
  from: Replayed = {
    history: newGame(s.seed, s.version, s.castChapter, s.plainEnglish),
    raw: [],
    consumed: 0,
  },
) {
  const { history, raw } = from;
  const record = recorder(raw);
  const advance = (action: () => void, quiet: 'explicit' | 'timeout' | null) =>
    record(history, action, quiet);
  const minute = () => {
    if (runsOut(history)) advance(() => step(history), 'timeout');
    else step(history);
  };
  let consumed = from.consumed;
  /** Replay inputs `consumed..s.applied` and the clock up to `s.minute`. */
  const catchUp = (s: GameState) => {
    for (const input of s.inputs.slice(consumed, s.applied)) {
      // This is replay's evening rule: next can share the last answer's minute.
      while (
        history.phase === 'day' &&
        (history.minute < input.at || input.kind === 'next' || input.kind === 'cast-pause')
      )
        minute();
      advance(() => queueInput(history, input), input.kind === 'quiet' ? 'explicit' : null);
    }
    consumed = Math.max(consumed, s.applied);
    while (history.phase === 'day' && history.minute < s.minute) minute();
  };
  const read = (s: GameState) => visibleRecords(raw, s);
  return { history, raw, catchUp, read, consumed: () => consumed };
}

/** Outcome lines stay hidden until the player's clock reaches them. */
function visibleRecords(raw: MomentRecord[], s: GameState): MomentRecord[] {
  const visibleAt = journalMinute(s);
  return raw.map((r) => {
    const shown = r.done && r.done.at <= visibleAt ? r.done : undefined;
    return { ...r, done: shown, completed: shown !== undefined };
  });
}

/**
 * Rebuild all resolved moments in one pass. Read option text before resolve changes flags,
 * and keep future narrator lines hidden until the player's clock reaches them.
 * Call once when rendering a changed journal, then index by sceneAt.
 */
export function momentRecords(s: GameState): MomentRecord[] {
  const r = replayer(s);
  r.catchUp(s);
  return r.read(s);
}

/** Games rebuilt from a save, with the journal's own replay already made. Each is used once. */
const replayed = new WeakMap<GameState, Replayed>();

/**
 * Checking a save replays the whole week, and the journal needs the same replay. `watch` collects the records on the
 * way; `keep` then hands them to the journal with a separate copy of the game, so opening a save replays it once.
 */
export function journalWatch() {
  const raw: MomentRecord[] = [];
  const record = recorder(raw);
  const watch: ReplayWatch = (s, act, input) => {
    if (input) record(s, act, input.kind === 'quiet' ? 'explicit' : null);
    else if (runsOut(s)) record(s, act, 'timeout');
    else act();
  };
  return {
    watch,
    raw,
    read: (s: GameState) => visibleRecords(raw, s),
    keep: (s: GameState) => void replayed.set(s, { history: forkState(s), raw, consumed: s.applied }),
  };
}

/**
 * The same records as `momentRecords`, but each call continues the previous replay of the same game instead of
 * starting again from Monday (a full replay took seconds by midweek). It starts over when the game, its earlier
 * inputs or its clock no longer extend what was replayed.
 */
export function recordsCache() {
  let state: GameState | null = null;
  let r: ReturnType<typeof replayer> | null = null;
  let prefix = '';
  let rebuilds = 0;
  const get = (s: GameState): MomentRecord[] => {
    const seen = r ? JSON.stringify(s.inputs.slice(0, r.consumed())) : '';
    if (
      !r ||
      state !== s ||
      seen !== prefix ||
      s.applied < r.consumed() ||
      (r.history.phase === 'day' && s.minute < r.history.minute)
    ) {
      const ready = state === s ? undefined : replayed.get(s);
      replayed.delete(s);
      // Play may have gone on since the save was checked, but only forward from it.
      const usable =
        ready &&
        s.applied >= ready.consumed &&
        JSON.stringify(s.inputs.slice(0, ready.consumed)) === JSON.stringify(ready.history.inputs);
      state = s;
      r = replayer(s, usable ? ready : undefined);
      if (!usable) rebuilds += 1;
    }
    r.catchUp(s);
    prefix = JSON.stringify(s.inputs.slice(0, r.consumed()));
    return r.read(s);
  };
  /** Every record with its outcome line, hidden or not: what a save keeps. */
  const all = (s: GameState): MomentRecord[] => {
    get(s);
    return r?.raw ?? [];
  };
  return { get, all, rebuilds: () => rebuilds };
}

const live = recordsCache();
/** The app's records for the game being played, resumed from the previous call. */
export function liveRecords(s: GameState): MomentRecord[] {
  return live.get(s);
}
export const journalCopy = (s: GameState): MomentRecord[] => live.all(s);
/** Hands a restored game the records its save kept, so the journal replays nothing. */
export const resumeJournal = (s: GameState, raw: MomentRecord[]): void =>
  void replayed.set(s, { history: forkState(s), raw, consumed: s.applied });

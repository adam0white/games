import { dayStart, WAKE, YOU } from '../sim/dilan-content.ts';
import { callFacts } from '../sim/facts.ts';
import { ctxOf, newGame, openMoment, optionsOf, queueInput, step, trustOf } from '../sim/game.ts';
import type { Answer, GameState, LogLine } from '../sim/types.ts';

/** A retained edition may leave its play clock behind the HF action as the page turns. */
export function journalMinute(s: GameState): number {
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

/** A replay of the player's inputs that can resume where it stopped. Records keep their outcome line ungated. */
function replayer(s: GameState) {
  const history = newGame(s.seed, s.version, s.castChapter, s.plainEnglish);
  const raw: MomentRecord[] = [];
  const advance = (action: () => void, quiet: 'explicit' | 'timeout' | null) => {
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
    const logLength = history.log.length;
    const calledToday = callFacts(history).some((fact) => fact.day === history.day);
    action();
    const answer = history.answer;
    if (!card || history.card || !answer || answer.moment !== card.moment) return;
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
  const minute = () => {
    if (history.card && history.minute >= history.card.closesAt) advance(() => step(history), 'timeout');
    else step(history);
  };
  let consumed = 0;
  /** Replay inputs `consumed..s.applied` and the clock up to `s.minute`. */
  const catchUp = (s: GameState) => {
    for (const input of s.inputs.slice(consumed, s.applied)) {
      // This is replay's evening rule: next can share the last answer's minute.
      while (
        history.phase === 'day' &&
        (history.minute < input.at ||
          input.kind === 'next' ||
          input.kind === 'one-cast-release' ||
          input.kind === 'cast-pause')
      )
        minute();
      advance(() => queueInput(history, input), input.kind === 'quiet' ? 'explicit' : null);
    }
    consumed = Math.max(consumed, s.applied);
    while (history.phase === 'day' && history.minute < s.minute) minute();
  };
  /** Outcome lines stay hidden until the player's clock reaches them. */
  const read = (s: GameState): MomentRecord[] => {
    const visibleAt = journalMinute(s);
    return raw.map((r) => {
      const shown = r.done && r.done.at <= visibleAt ? r.done : undefined;
      return { ...r, done: shown, completed: shown !== undefined };
    });
  };
  return { history, catchUp, read, consumed: () => consumed };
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
      state = s;
      r = replayer(s);
      rebuilds += 1;
    }
    r.catchUp(s);
    prefix = JSON.stringify(s.inputs.slice(0, r.consumed()));
    return r.read(s);
  };
  return { get, rebuilds: () => rebuilds };
}

/** A journal scene boundary's resolved suggestion and choice. */
export function momentRecord(s: GameState, sceneAt: number): MomentRecord | undefined {
  return momentRecords(s).find((record) => record.sceneAt === sceneAt);
}

/** The same record while the latest answer is still below the current card. */
export function answerRecord(s: GameState, a: Answer): MomentRecord | undefined {
  return momentRecords(s).find((record) => record.moment === a.moment && record.answer.at === a.at);
}

const live = recordsCache();
/** The app's records for the game being played, resumed from the previous call. */
export function liveRecords(s: GameState): MomentRecord[] {
  return live.get(s);
}

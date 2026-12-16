import { type ClimbState, canHear, distance, memberState, nightWarning } from '../sim/climb.ts';
import { memberOf } from '../sim/party.ts';
import { askingWords, haltCall, hurtCall, openAsks, openHurtCall, promiseDue } from './calls.ts';
import { PACE } from './pace.ts';

/** Observe delivered words, injuries, calls, promises and arrivals, never private person scores. */
export function eventStamp(c: ClimbState): string {
  return JSON.stringify([
    c.lines.at(-1),
    c.journal.at(-1),
    c.leader.pos.place,
    c.members.map((m) => [m.id, m.pos.place, m.homeAt, m.summitAt, m.asks, m.injuries.length]),
    promiseDue(c),
    hurtCall(c),
    haltCall(c),
  ]);
}

const PAIR_FOR = 30;

/**
 * The pair named in the latest rope-up or close-up request, once both are out, untied and close enough to rope
 * (the same 40 m the request itself needs). Null while they are apart, so Skip stops when the window opens.
 */
export function ropeWindow(c: ClimbState): string[] | null {
  const ask = c.inputs.findLast((i) => i.t === 'say' && (i.act === 'rope' || i.act === 'gather'));
  if (ask?.t !== 'say' || !ask.with) return null;
  // An old request is nothing to stop for: the player has gone on to other things.
  if (c.minute - ask.at > PAIR_FOR) return null;
  // A pair asked for on the way up is nothing to stop for once you lead down.
  if (c.leader.turnedAt !== null && ask.at < c.leader.turnedAt) return null;
  const a = memberState(c, ask.to);
  const b = memberState(c, ask.with);
  if (a.homeAt !== null || b.homeAt !== null || a.ropedTo !== null || b.ropedTo !== null) return null;
  return distance(c, a.pos, b.pos) < 40 ? [a.id, b.id] : null;
}

/** What a Skip compares before and after a minute, from the same reads the sheet uses. */
export interface SkipFacts {
  hearing: [string, 'home' | 'near' | 'far'][];
  pair: string[] | null;
  halt: string | null;
  stamp: string;
}

/** What a Skip last said about each person's hearing, and when. */
export type HeardTold = Map<string, { kind: 'near' | 'far'; at: number }>;
const TOLD_FOR = 30;

/** Remembers the hearing changes a Skip stopped for. */
export function tellHeard(told: HeardTold, before: SkipFacts, c: ClimbState): void {
  const now = skipFacts(c, told).hearing;
  for (const [id, kind] of now)
    if (kind !== 'home' && before.hearing.some(([who, was]) => who === id && was !== kind))
      told.set(id, { kind, at: c.minute });
}

/**
 * Somebody who walks at the edge of earshot goes in and out of it every few minutes. Once a Skip has said so, it does
 * not stop for that person's hearing again for half an hour.
 */
export function skipFacts(c: ClimbState, told?: HeardTold): SkipFacts {
  const hears = (id: string): 'near' | 'far' => {
    const last = told?.get(id);
    const ago = last ? c.minute - last.at : -1;
    return last && ago >= 0 && ago < TOLD_FOR ? last.kind : canHear(c, id) ? 'near' : 'far';
  };
  // Once you have turned for home, who falls behind is nothing to act on. Nor is somebody who went down earlier.
  const behind = c.leader.turnedAt === null;
  return {
    hearing: behind
      ? c.members.map((m) => [m.id, m.homeAt !== null || m.turnedAt !== null ? 'home' : hears(m.id)])
      : [],
    pair: ropeWindow(c),
    halt: haltCall(c),
    stamp: skipEventStamp(c),
  };
}

const names = (ids: string[]): string => {
  const all = ids.map((id) => memberOf(id).name);
  return all.length < 3 ? all.join(' and ') : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`;
};

/** Why a Skip stopped, in words, from the facts before the minute and the facts now. Empty when none changed. */
export function skipStopWords(before: SkipFacts, c: ClimbState, told?: HeardTold): string {
  const after = skipFacts(c, told);
  const words: string[] = [];
  if (after.pair && after.pair.join() !== before.pair?.join())
    words.push(`${names(after.pair)} came close enough to rope up.`);
  const kind = (facts: SkipFacts, id: string) => facts.hearing.find(([who]) => who === id)?.[1];
  const changed = (from: string, to: string) =>
    c.members.filter((m) => kind(before, m.id) === from && kind(after, m.id) === to).map((m) => m.id);
  const lost = changed('near', 'far');
  if (lost.length) words.push(`${names(lost)} can no longer hear you.`);
  return words.length ? `Skip stopped: ${words.join(' ')}` : '';
}

const SKIP_NEWS = /fell|slipped|asked who would come|went down alone|set off alone|stood on the summit/;

/**
 * The events a Skip stops for: a line of the story, a fall, somebody on the summit, somebody who wants to go down, the
 * answer of the one person you spoke to, and the dark. Who comes back into earshot, who is home, and what everyone says
 * to a request for all of them can wait for the journal. Nothing here goes back to an earlier value by itself, so one
 * event stops one Skip.
 */
export function skipEventStamp(c: ClimbState): string {
  const answered = c.lines.flatMap((line) => {
    const asked = c.inputs[line.input];
    // The first answer only: the same request weighed again is no news.
    return asked?.t === 'ask-life' || (asked?.t === 'say' && asked.to !== 'all')
      ? [`${line.input}:${line.who}`]
      : [];
  });
  const news = c.journal.filter(
    (entry) =>
      (entry.scene && !entry.before) ||
      SKIP_NEWS.test(entry.text) ||
      (c.leader.turnedAt === null && entry.text.includes('turned for home')),
  );
  const night = nightWarning(c);
  return JSON.stringify([
    [...new Set(answered)],
    news.map((entry) => [entry.at, entry.text]),
    c.members.map((member) => [member.id, member.summitAt, member.injuries.length]),
    // Which warning it is, not whom it names: the names change as people come in.
    night ? (night.includes('dark at') ? 'dark' : 'end') : '',
    c.over,
  ]);
}

/** Whether something happened since `before` that a Skip stops for. */
export function skipStops(before: SkipFacts, c: ClimbState, told?: HeardTold): boolean {
  const halt = haltCall(c);
  return (
    skipEventStamp(c) !== before.stamp ||
    (halt !== null && halt !== before.halt) ||
    skipStopWords(before, c, told) !== '' ||
    skipHeld(c)
  );
}

/** Something waits for an answer. Time runs slowly by itself until then, and Skip still works. */
export function attentionNeeded(c: ClimbState): boolean {
  return !!(openHurtCall(c) || promiseDue(c) || haltCall(c) || openAsks(c).length > 0);
}

/** Only the promised hour holds a Skip: you turn, or you lead on. */
export const skipHeld = (c: ClimbState): boolean => promiseDue(c) !== null;

/** The thing that holds time and Skip, in words: the same reads that make `attentionNeeded` true. */
export function attentionWords(c: ClimbState): string {
  const hurt = openHurtCall(c);
  // The panel below says who, where and how badly.
  if (hurt) return 'Someone is hurt.';
  const due = promiseDue(c);
  if (due) return `It is ${due.hour}:00, the time you promised to turn back.`;
  if (openAsks(c).length) return askingWords(c);
  return haltCall(c) ?? '';
}

/** UI time only. Choosing waits; reading slows to at most the attention rate; an unanswered call leaves time to respond. */
export function playbackRate(
  choosing: boolean,
  reading: boolean,
  attention: boolean,
  untilEvent: boolean,
  speed: 'auto' | 'slow' | 'normal' | 'fast' = 'auto',
): number {
  if (choosing) return 0;
  // What a Skip should stop for has stopped it already. The rest is read while time goes on.
  if (untilEvent) return PACE.untilEvent;
  const base = { auto: 0.8, slow: 0.15, normal: 0.8, fast: 2.4 }[speed];
  if (reading) return Math.min(PACE.attention, base);
  return attention ? PACE.attention : base;
}

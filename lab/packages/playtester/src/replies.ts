import { answers, type ShownEvent } from './adapter.ts';
import type { Beat, SessionTrace } from './session.ts';

/** New traces give every applied action a request ID, including a game control named "wait".
 * In old traces "wait" always meant the player did nothing. */
export function acted(beat: Pick<Beat, 'choice' | 'requestId'>): boolean {
  return beat.requestId !== undefined || beat.choice !== 'wait';
}

type Attempt = { id: string; requestId?: string };
/** Assign each reply once. A named request takes precedence over a prefix, then an unqualified
 * reply. When the producer can't identify the request, acknowledge the oldest matching press. */
export function matchReplies<A extends Attempt, E>(
  open: readonly A[],
  events: readonly E[],
  target: (e: E) => ShownEvent['a'],
): Map<A, E> {
  const matched = new Map<A, E>();
  const rank = (a: ShownEvent['a']) => (a === 1 ? 2 : Array.isArray(a) ? 1 : 0);
  const replies = events.map((event) => ({ event, a: target(event) })).filter((r) => r.a);
  replies.sort((x, y) => rank(x.a) - rank(y.a));
  for (const { event, a } of replies) {
    const targets =
      a && typeof a === 'object' && 'batch' in a
        ? [...new Set(a.batch)].map((requestId) => ({ requestId }))
        : [a];
    for (const link of targets) {
      const attempt = open.find((o) => !matched.has(o) && answers(link, o.id, o.requestId));
      if (attempt) matched.set(attempt, event);
    }
  }
  return matched;
}

export function* shownScreens(trace: SessionTrace) {
  for (const beat of trace.beats) yield { t: beat.t, shown: beat.shown };
  if (trace.closingShown) yield { t: trace.ended.t, shown: trace.closingShown };
}

/** Structural evidence includes every visible response. Observe a screen before handling
 * the input on it, so a line already visible never answers the next press. */
export function answeredInputs(trace: SessionTrace, seconds: number): Set<number> {
  const answered = new Set<number>();
  let open: (Attempt & { index: number; t: number })[] = [];
  const observe = (t: number, shown: ShownEvent[]) => {
    open = open.filter((o) => !answered.has(o.index) && t - o.t <= seconds);
    if (!open.length || !shown.length) return;
    for (const o of matchReplies(open, shown, (event) => event.a).keys()) answered.add(o.index);
  };
  for (const [index, beat] of trace.beats.entries()) {
    observe(beat.t, beat.shown);
    if (acted(beat)) open.push({ id: beat.choice, requestId: beat.requestId, index, t: beat.t });
  }
  if (trace.closingShown) observe(trace.ended.t, trace.closingShown);
  return answered;
}

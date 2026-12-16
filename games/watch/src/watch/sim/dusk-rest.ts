/**
 * One voluntary night-off request in the current rules. HF owns choice and sleep.
 * This host records actual events, ends the request by dawn, and observes later post work.
 * It adds no healing, guaranteed sleep/return, remote voice or general promise faculty.
 */
import { interruptActor, type SimEvent, type Suggestion } from './actor.ts';
import { reasonOf } from './actor-world.ts';
import type { PostId, WatcherId } from './config.ts';
import { postSection } from './config.ts';
import { requestReason } from './moments.ts';
import { inVoice, nightEnd, presentIds, voiceReach } from './night.ts';
import { KEEPER_ID, nameOf, personOf, their, them } from './people.ts';
import type { WatchState } from './state.ts';

export interface DuskRestRequest {
  askedAt: number;
  until: number;
  priorPost: PostId | null;
  status: 'pending' | 'deferred' | 'refused' | 'resting' | 'ended' | 'returned' | 'expired';
  decisionAt?: number;
  begunAt?: number;
  endedAt?: number;
  endReason?: 'dawn' | 'left-rest' | 'reposted' | 'unavailable';
  returnedAt?: number;
}
export interface DuskRestState {
  edition: 'dusk-rest@1';
  requests: Partial<Record<WatcherId, DuskRestRequest>>;
}
export type DuskRestInput = { k: 'dusk-rest'; who: WatcherId; until: 'dawn' };
export function activeRest(r: DuskRestRequest | undefined, at: number): boolean {
  return !!r && at < r.until && ['pending', 'deferred', 'resting'].includes(r.status);
}
export function duskRestUnavailable(s: WatchState, who: WatcherId): string | null {
  if (!s.duskRest || s.phase !== 'dusk') return 'Night-off requests are available at dusk.';
  if (!presentIds(s).includes(who)) return 'This watcher is not here for tonight’s watch.';
  const name = nameOf(s, who);
  const p = personOf(s, who);
  if (!p || p.body.downed || p.body.asleep) return `${name} cannot answer you now.`;
  // At dusk the map shows planned posts. A villager can be addressed at their planned post.
  const planned = s.place[who] === 'village' ? s.posts[who] : null;
  if (!inVoice(s, who) && !(planned && voiceReach(s).includes(postSection(planned))))
    return planned
      ? `Your voice does not reach ${their(s, who)} post. Carry the lantern nearer.`
      : `${name} is away from the wall. Ask ${them(s, who)} at a post or in the hall.`;
  if (activeRest(s.duskRest.requests[who], s.minute))
    return `You have already asked ${name} to take the night off.`;
  if (
    (s.asks[who]?.until ?? -1) > s.minute ||
    (s.commands[who]?.until ?? -1) > s.minute ||
    Object.entries(s.nightRequests ?? {}).some(
      ([id, r]) => r && (id === who || r.who === who) && r.until > s.minute,
    )
  )
    return `${name} is answering something you asked before.`;
  return null;
}
export function applyDuskRest(s: WatchState, input: DuskRestInput): boolean {
  if (input.until !== 'dawn' || duskRestUnavailable(s, input.who)) return false;
  const p = personOf(s, input.who);
  if (!p || !s.duskRest) return false;
  s.duskRest.requests[input.who] = {
    askedAt: s.minute,
    until: nightEnd(s),
    priorPost: s.posts[input.who] ?? null,
    status: 'pending',
  };
  interruptActor(s, p.id, 'The Keeper offers a night off.');
  return true;
}
export function restSuggestion(s: WatchState, who: WatcherId): Suggestion | undefined {
  const r = s.duskRest?.requests[who];
  return activeRest(r, s.minute)
    ? { voiceId: KEEPER_ID, affordanceId: 'dusk-rest', strength: 0.85, appeal: 'duty', since: r?.askedAt }
    : undefined;
}
export function endDuskRest(
  s: WatchState,
  who: WatcherId,
  at: number,
  reason: DuskRestRequest['endReason'],
): void {
  const r = s.duskRest?.requests[who];
  if (!r || !['pending', 'deferred', 'resting'].includes(r.status)) return;
  r.status = r.begunAt === undefined ? 'expired' : 'ended';
  r.endedAt = at;
  r.endReason = reason;
}
/** Events may span the remainder of dusk. Their clocks, never the old host minute, stamp the account. */
export function resolveDuskRest(s: WatchState, events: SimEvent[], until: number): void {
  if (!s.duskRest) return;
  // Stable time order preserves same-minute decide/begin order from the driver.
  for (const e of [...events].sort((a, b) => a.at - b.at)) {
    const r = s.duskRest.requests[e.personId];
    if (!r || e.at < r.askedAt) continue;
    if (e.at >= r.until) endDuskRest(s, e.personId, r.until, 'dawn');
    if (
      r.begunAt !== undefined &&
      r.endedAt !== undefined &&
      e.at >= r.endedAt &&
      e.kind === 'begin' &&
      e.affordanceId?.startsWith('post:')
    ) {
      r.status = 'returned';
      r.returnedAt ??= e.at;
      continue;
    }
    if (!activeRest(r, e.at)) continue;
    if (r.begunAt === undefined && e.kind === 'decide' && e.verdict) {
      r.decisionAt = e.at;
      if (e.verdict === 'refused') {
        r.status = 'refused';
        r.endedAt = e.at;
      } else if (e.verdict === 'deferred' || e.verdict === 'modified') r.status = 'deferred';
    }
    if (e.kind === 'begin' && e.affordanceId === 'dusk-rest') {
      r.status = 'resting';
      r.begunAt ??= e.at;
    } else if (
      r.status === 'resting' &&
      (e.kind === 'died' || (e.kind === 'finish' && e.affordanceId === 'dusk-rest') || e.kind === 'begin')
    ) {
      endDuskRest(s, e.personId, e.at, e.kind === 'died' ? 'unavailable' : 'left-rest');
      if (e.kind === 'begin' && e.affordanceId?.startsWith('post:')) {
        r.status = 'returned';
        r.returnedAt = e.at;
      }
    }
  }
  for (const [who, r] of Object.entries(s.duskRest.requests)) {
    if (!r) continue;
    if (until >= r.until) endDuskRest(s, who, r.until, 'dawn');
    else if (!presentIds(s).includes(who)) endDuskRest(s, who, until, 'unavailable');
  }
}
const refusalReasons = new WeakMap<DuskRestRequest, string>();

function duskRestReason(s: WatchState, who: WatcherId, r: DuskRestRequest): string {
  const cached = refusalReasons.get(r);
  if (cached) return cached;
  const reason = requestReason(s, who, reasonOf(s, who, 'refused', r.decisionAt));
  refusalReasons.set(r, reason);
  return reason;
}

export function duskRestAccount(s: WatchState, who: WatcherId, r: DuskRestRequest): string {
  const name = nameOf(s, who);
  const They = s.cast[who]?.sex === 'female' ? 'She' : 'He';
  if (r.status === 'returned') return `${name} rested and is back on the wall.`;
  if (r.status === 'resting') return `${name} is resting at home. ${They} may come back before dawn.`;
  if (r.status === 'refused') return `${name} said no to a night off. ${duskRestReason(s, who, r)}`;
  if (r.status === 'expired') return `The night is over. You did not see ${name} rest.`;
  if (r.status === 'ended')
    return r.endReason === 'reposted'
      ? `${name} stopped resting when you changed ${their(s, who)} post.`
      : `${name} has finished resting.`;
  if (r.status === 'deferred')
    return `${name} chose something else first. ${They} may still rest before dawn.`;
  if (r.decisionAt !== undefined) return `${name} agreed to rest tonight.`;
  return `You asked ${name} to take tonight off, until dawn. No answer yet.`;
}

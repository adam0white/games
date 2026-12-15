/** Host accounts of actual night requests and visible events. These records never choose an act,
 * read private motives, force rest, or attribute a later return to a bell. Full records stay in the save.
 */
import { actorReport, actorRuntime, type Percept, type SimEvent } from './actor.ts';
import { type PostId, postSection, type SectionId, type WatcherId } from './config.ts';
import { requestReason } from './moments.ts';
import { alert, litSection, nightEnd, TOKEN_LINGER, theSection } from './night.ts';
import type { NightInput, NightRequest } from './night-actions.ts';
import { isPost, nameOf, personOf } from './people.ts';
import { legacyWatchRules } from './rules.ts';
import type { WatchState } from './state.ts';

export interface NightRecord {
  id: number;
  nightStart: number;
  kind: NightInput['k'] | 'callback' | 'cover' | 'carry' | 'hold';
  moment?: true;
  who: WatcherId;
  by: WatcherId;
  section: SectionId;
  affordance: string;
  sentAt: number;
  until: number;
  answer?: 'refused' | 'deferred' | 'modified' | 'not-started' | 'replaced' | 'begun' | 'expired';
  answeredAt?: number;
  requestEndedAt?: number;
  ended?: { at: number; status: SimEvent['status']; observed: boolean; receipt?: string };
  returned?: { at: number; post: PostId };
}
export interface BellRecord {
  who: WatcherId;
  nightStart: number;
  rungAt: number;
  fromWall: boolean;
  until: number;
  perceptId?: string;
  checkedAt?: number;
  heardAt?: number;
  wakeAt?: number;
  returned?: { at: number; post: PostId };
}
/** Sound carry is a host fact; it is not proof of attention or return. */
export function beginBellRecords(s: WatchState): void {
  s.bellRecords ??= [];
  for (const who of Object.keys(s.bell.heard))
    s.bellRecords.push({
      who,
      nightStart: s.nightStart,
      rungAt: s.minute,
      until: s.bell.until,
      fromWall: isPost(s.place[who]),
    });
}
/** Retain the exact IDs assigned by the existing public observation input. No input is changed. */
export function bindBellPercepts(
  s: WatchState,
  who: WatcherId,
  percepts: readonly Percept[],
  ids: readonly string[],
): void {
  percepts.forEach((p, i) => {
    if (p.kind !== 'bell') return;
    const r = s.bellRecords?.findLast((r) => r.who === who && r.rungAt === p.at && !r.perceptId);
    if (r && ids[i]) r.perceptId = ids[i];
  });
}

export interface ObservedWake {
  who: WatcherId;
  nightStart: number;
  at: number;
  section: SectionId;
  /** A threat actually visible when the Keeper looked; this does not explain the wake. */
  threatAt?: number;
}

function appendNightRecord(s: WatchState, r: Omit<NightRecord, 'id' | 'sentAt' | 'nightStart'>): number {
  s.nightRecords ??= [];
  for (const old of s.nightRecords) {
    if (old.by !== r.by || old.requestEndedAt !== undefined) continue;
    old.requestEndedAt = Math.min(s.minute, old.until);
    if (!old.answer) {
      old.answer = 'replaced';
      old.answeredAt = s.minute;
    }
  }
  const id = s.nightRecords.length;
  s.nightRecords.push({ ...r, id, nightStart: s.nightStart, sentAt: s.minute });
  return id;
}
export function beginNightRecord(s: WatchState, input: NightInput, by: WatcherId, r: NightRequest): number {
  return appendNightRecord(s, {
    kind: input.k,
    who: input.who,
    by,
    section: r.section,
    affordance: r.affordance,
    until: r.until,
  });
}

export function beginPostingRecord(s: WatchState, who: WatcherId, post: PostId | null): void {
  if (post) {
    appendNightRecord(s, {
      kind: 'hold',
      who,
      by: who,
      section: postSection(post),
      affordance: `post:${post}`,
      until: nightEnd(s),
    });
  } else {
    const old = s.nightRecords?.findLast(
      (r) => r.nightStart === s.nightStart && r.by === who && r.kind === 'hold' && !r.moment && !r.answer,
    );
    if (old) {
      old.answer = 'replaced';
      old.answeredAt = s.minute;
      old.requestEndedAt = s.minute;
    }
  }
}

export function postingStatus(s: WatchState, who: WatcherId): string | null {
  const post = s.posts[who];
  if (!post || (s.phase !== 'dusk' && s.phase !== 'night')) return null;
  const press = s.press[who] ?? 'ask';
  const effect =
    press === 'urge'
      ? 'Urge: more pressure may cost goodwill.'
      : press === 'insist'
        ? 'Insist: treats this as a duty and earns no goodwill.'
        : 'Ask: a lower-pressure request.';
  const r = s.nightRecords?.findLast(
    (r) => r.nightStart === s.nightStart && r.by === who && r.kind === 'hold' && !r.moment,
  );
  if (r) return `${effect} ${requestStatus(s, r)}`;
  return `${effect} ${s.phase === 'dusk' ? 'Waiting for their answer.' : s.place[who] === post ? 'Started: at the assigned post.' : 'Waiting to see them at the post.'}`;
}
export function beginMomentRecord(
  s: WatchState,
  by: WatcherId,
  affordance: string,
  context: {
    kind: 'callback' | 'cover' | 'carry' | 'hold';
    who: WatcherId;
    section: SectionId;
  },
): void {
  const request = s.asks[by];
  if (request) appendNightRecord(s, { ...context, by, affordance, until: request.until, moment: true });
}
export function answerNightRecord(
  s: WatchState,
  r: NightRequest,
  answer: NonNullable<NightRecord['answer']>,
  at: number,
  reason?: string,
): void {
  const record = r.accountId === undefined ? undefined : s.nightRecords?.[r.accountId];
  if (!record || record.answer) return;
  record.answer = answer;
  record.answeredAt = at;
  if (reason) accountReasons.set(record, requestReason(reason));
}

export function acceptNightRecord(s: WatchState, r: NightRequest, at: number): void {
  const record = r.accountId === undefined ? undefined : s.nightRecords?.[r.accountId];
  if (record) record.answeredAt ??= at;
}

export function expireNightRecords(s: WatchState): void {
  for (const r of s.nightRecords ?? []) {
    if (r.nightStart !== s.nightStart || r.requestEndedAt !== undefined) continue;
    r.requestEndedAt = Math.min(s.minute, r.until);
    if (!r.answer) {
      r.answer = 'expired';
      r.answeredAt = r.requestEndedAt;
    }
  }
}

const accountReasons = new WeakMap<NightRecord, string>();

function refusalReason(s: WatchState, r: NightRecord): string {
  const cached = accountReasons.get(r);
  if (cached) return cached;
  const decision = actorRuntime(s)
    .read({ perspective: { kind: 'host' }, people: [r.by], select: ['events'] })
    .events.findLast(
      (e) =>
        e.at / 60_000 === r.answeredAt &&
        e.data.kind === 'decision' &&
        e.data.decision.suggestion?.verdict === r.answer,
    );
  const text = requestReason(
    decision?.data.kind === 'decision' ? decision.data.decision.suggestion?.reason : undefined,
  );
  accountReasons.set(r, text);
  return text;
}

function requestStatus(s: WatchState, r: NightRecord): string {
  const name = nameOf(s, r.by);
  switch (r.answer) {
    case 'begun':
      return `Started: ${name} began.${r.ended?.status === 'completed' ? ' Done: the action finished.' : r.ended?.status === 'interrupted' ? ' Interrupted before completion.' : r.ended?.status === 'failed' ? ' The action failed.' : ''}`;
    case 'refused':
      return `Heard and refused: ${name} declined. ${refusalReason(s, r)}`;
    case 'deferred':
      return `Heard and deferred: ${name} put it off. ${refusalReason(s, r)}`;
    case 'modified':
      return `Heard: ${name} chose something else. ${refusalReason(s, r)}`;
    case 'not-started':
      return `${name} did not start.`;
    case 'replaced':
      return 'A newer request replaced it.';
    case 'expired':
      return `Expired: ${name} did not answer in time.`;
    default:
      return r.answeredAt === undefined
        ? `Waiting for ${name} to answer.`
        : `Heard and accepted: waiting for ${name} to start.`;
  }
}

/** Only real finish/wake events and the Keeper's current lit view add evidence. */
export function followNightRecords(
  s: WatchState,
  events: SimEvent[],
  before: WatchState['place'],
  until: number,
): void {
  const legacy = legacyWatchRules(s);
  for (const e of events) {
    for (const r of s.nightRecords ?? []) {
      const posting =
        !legacy &&
        r.kind === 'hold' &&
        !r.moment &&
        s.posts[r.by] &&
        r.affordance === `post:${s.posts[r.by]}`;
      if ((!r.moment && !posting) || r.by !== e.personId || r.answer || e.at < r.sentAt || e.at >= r.until)
        continue;
      if (
        !legacy &&
        e.kind === 'decide' &&
        e.affordanceId === r.affordance &&
        (e.verdict === 'assented' || e.verdict === 'complied')
      ) {
        r.answeredAt ??= e.at;
        if (r.moment)
          alert(s, {
            kind: 'person',
            section: r.section,
            who: r.by,
            slowed: false,
            text: `Heard and accepted: ${nameOf(s, r.by)} chose to follow your request.`,
          });
      }
      if (e.kind === 'decide' && e.affordanceId !== r.affordance) {
        if (posting && !e.verdict) continue;
        r.answer =
          e.verdict === 'refused' || e.verdict === 'deferred' || e.verdict === 'modified'
            ? e.verdict
            : 'not-started';
        r.answeredAt = e.at;
        if (e.suggestion?.reason) accountReasons.set(r, requestReason(e.suggestion.reason));
      } else if (e.kind === 'begin' && e.affordanceId === r.affordance) {
        r.answer = 'begun';
        r.answeredAt = e.at;
      }
    }
    if (e.kind === 'finish') {
      const r = s.nightRecords?.findLast(
        (r) =>
          r.by === e.personId &&
          r.answer === 'begun' &&
          !r.ended &&
          (r.answeredAt ?? Infinity) <= e.at &&
          r.affordance === e.affordanceId,
      );
      if (r)
        r.ended = {
          at: e.at,
          status: e.status,
          observed: isPost(before[e.personId]) && postSection(before[e.personId] as PostId) === litSection(s),
          ...(e.actionReceipt ? { receipt: e.actionReceipt } : {}),
        };
    }
    if (e.kind === 'wake') {
      const post = before[e.personId];
      if (!isPost(post) || postSection(post) !== litSection(s)) continue;
      const section = postSection(post);
      const bell = s.bellRecords?.findLast(
        (r) => r.who === e.personId && r.nightStart === s.nightStart && r.rungAt <= e.at && e.at <= r.until,
      );
      if (bell && bell.wakeAt === undefined) bell.wakeAt = e.at;
      s.observedWakes ??= [];
      s.observedWakes.push({
        who: e.personId,
        nightStart: s.nightStart,
        at: e.at,
        section,
        ...(s.tokens.some(
          (t) =>
            t.section === section &&
            (t.state === 'foot' || (t.state === 'in' && (legacy || s.minute - t.since <= TOKEN_LINGER))),
        )
          ? { threatAt: s.minute }
          : {}),
      });
    }
  }
  // Check actual public attended observations once per pull, after the queued percepts settle.
  const pending = (s.bellRecords ?? []).filter(
    (r) => r.checkedAt === undefined && r.perceptId !== undefined && until > r.rungAt,
  );
  for (const r of pending) {
    const reading = actorRuntime(s).read({
      perspective: { kind: 'host' },
      people: [r.who],
      select: ['events'],
    });
    const heard = reading.events.find(
      (e) =>
        e.at >= r.rungAt * 60_000 &&
        e.data.kind === 'observation-attended' &&
        e.data.perceptId === r.perceptId &&
        e.data.attention > 0,
    );
    r.checkedAt = until;
    if (heard) r.heardAt = heard.at / 60_000;
  }
  for (const r of s.bellRecords ?? []) {
    const post = s.place[r.who];
    if (
      !r.fromWall &&
      !r.returned &&
      r.nightStart === s.nightStart &&
      isPost(post) &&
      postSection(post) === litSection(s)
    )
      r.returned = { at: until, post };
  }
  for (const r of s.nightRecords ?? []) {
    if (until >= r.until && r.requestEndedAt === undefined) {
      r.requestEndedAt = r.until;
      if (!r.answer) {
        r.answer = 'expired';
        r.answeredAt = r.until;
      }
    }
    const post = s.place[r.by];
    if (
      r.nightStart === s.nightStart &&
      r.kind === 'down' &&
      r.answer === 'begun' &&
      r.ended &&
      !r.returned &&
      isPost(post) &&
      postSection(post) === litSection(s)
    )
      r.returned = { at: until, post };
  }
}
// Use the same parts of night as the watch clock, retaining exact times in the records.
const nightTime = (at: number): string => {
  const h = Math.floor((((at % 1440) + 1440) % 1440) / 60);
  if (h === 17) return 'at dusk';
  if (h >= 18 && h < 20) return 'at nightfall';
  if (h >= 20 && h < 23) return 'at night';
  if (h >= 23 || h < 1) return 'around midnight';
  if (h < 4) return 'after midnight';
  if (h < 5) return 'before dawn';
  if (h < 7) return 'at dawn';
  if (h < 12) return 'in the morning';
  return 'in the afternoon';
};
export function nightHistory(s: WatchState, who: WatcherId): string[] {
  const requests = (s.nightRecords ?? [])
    .filter((r) => r.nightStart === s.nightStart && (r.who === who || r.by === who))
    .map((r) => {
      const name = nameOf(s, r.by);
      const request =
        r.kind === 'down'
          ? 'go down'
          : r.kind === 'callback'
            ? `return to ${theSection(r.section)}`
            : r.kind === 'hold'
              ? `hold ${theSection(r.section)}`
              : r.kind === 'cover'
                ? `cover for ${nameOf(s, r.who)} at ${theSection(r.section)}`
                : r.kind === 'carry'
                  ? `carry ${nameOf(s, r.who)} down`
                  : `${r.kind === 'relieve' ? 'relieve' : 'help'} ${nameOf(s, r.who)} at ${theSection(r.section)}`;
      let line = `Asked ${name} to ${request} ${nightTime(r.sentAt)}. `;
      if (r.answer !== 'begun') return line + requestStatus(s, r);
      line += `Started: ${name} began ${r.affordance === 'sleep' ? 'to rest' : `to ${request}`} ${nightTime(r.answeredAt ?? r.sentAt)}.`;
      if (r.ended?.status === 'completed') line += ' Done: the action finished.';
      if (r.ended?.observed)
        line += ` ${name} ${r.affordance === 'sleep' ? (r.ended.status === 'completed' ? 'finished resting' : 'stopped resting') : 'stopped'} ${nightTime(r.ended.at)}${r.ended.status === 'interrupted' ? ' after an interruption' : ''}.`;
      if (r.returned && !r.ended?.observed && r.affordance === 'sleep')
        line += ' The rest ended before this sighting.';
      if (r.returned)
        line += ` Seen back at ${theSection(postSection(r.returned.post))} ${nightTime(r.returned.at)}.`;
      return line;
    });
  const bells = (s.bellRecords ?? [])
    .filter((r) => r.who === who && r.nightStart === s.nightStart && (!r.fromWall || r.wakeAt !== undefined))
    .map((r) => {
      let line = `The bell rang ${nightTime(r.rungAt)}. Its sound carried to ${nameOf(s, who)}.`;
      if (r.heardAt !== undefined) line += ` ${nameOf(s, who)} heard it ${nightTime(r.heardAt)}.`;
      if (r.wakeAt !== undefined) line += ` Seen waking ${nightTime(r.wakeAt)}.`;
      if (r.returned)
        line += ` Seen back at ${theSection(postSection(r.returned.post))} ${nightTime(r.returned.at)}.`;
      return line;
    });
  return [...requests, ...bells];
}
export function witnessedWake(s: WatchState, who: WatcherId): ObservedWake | undefined {
  return s.observedWakes?.findLast(
    (w) => w.who === who && w.nightStart === s.nightStart && w.threatAt !== undefined,
  );
}
export function wakeQuestion(s: WatchState, who: WatcherId): string | null {
  const wake = witnessedWake(s, who);
  return wake ? `Tell me about waking at ${theSection(wake.section)}` : null;
}
export function wakeAccount(s: WatchState, who: WatcherId): string | null {
  const wake = witnessedWake(s, who);
  return wake
    ? `You saw ${nameOf(s, who)} wake at ${theSection(wake.section)} ${nightTime(wake.at)}. A threat was at that wall when you looked ${nightTime(wake.threatAt ?? wake.at)}.`
    : null;
}

/** A current public self-report reading, not a speech receipt or a remembered cause. */
export function wakeReading(s: WatchState, who: WatcherId): string | null {
  if (s.phase !== 'dawn' || !witnessedWake(s, who)) return null;
  const person = personOf(s, who);
  if (!person) return null;
  const report = actorReport(person);
  const fatigue = report.fatigue > 0.55 ? 'very tired' : report.fatigue > 0.35 ? 'tired' : 'not very tired';
  const fear = report.fear > 0.45 ? 'very afraid' : report.fear > 0.22 ? 'uneasy' : 'steady';
  const pain = report.pain > 0.45 ? 'in great pain' : report.pain > 0.2 ? 'in some pain' : 'in little pain';
  return `${nameOf(s, who)} seems ${fatigue}, ${fear}, and ${pain} now.`;
}

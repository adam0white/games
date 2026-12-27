/** Read an existing Voice event stream without touching the town or stepping an actor.
 * Counts accepted starts, not sleep proposals, reviews, completions or wake announcements. */
import { MINUTES_PER_DAY } from './hf4-model.ts';
import { MINUTE_MS, type VoiceRunSnapshot } from './hf4-run.ts';
import { TOWN_DEFAULTS } from './town.ts';

type Evidence = Pick<VoiceRunSnapshot['events'][number], 'at' | 'person' | 'data'>;
type Decision = Extract<Evidence['data'], { kind: 'decision' }>['decision'];
type Choice = Decision['considered'][number];
type Start = { day: number; activity: string; decision?: Decision };

function work(o: Choice) {
  return o.affordanceId === 'work-repair' || o.affordanceId === 'work-extra';
}
function duty(o: Choice) {
  // The town always offers both forms of prayer. The menu alone cannot
  // establish that any prayer is due. Rent and a make-up require actual debt.
  return (
    o.affordanceId === 'pay-rent' ||
    o.affordanceId === 'pray-qada' ||
    o.terms.some((t) => t.value > 0 && (t.source === 'commitment' || t.source.startsWith('commitment:')))
  );
}
function median(values: number[]) {
  if (!values.length) return null;
  values.sort((a, b) => a - b);
  const hi = values[Math.floor(values.length / 2)];
  const lo = values[Math.floor((values.length - 1) / 2)];
  return hi === undefined || lo === undefined ? null : (lo + hi) / 2;
}
// Include every scored start, even when it has no term from this source.
function medianTerm(choices: Choice[], source: string) {
  return median(choices.map((o) => o.terms.reduce((sum, t) => sum + (t.source === source ? t.value : 0), 0)));
}

export function voiceNapAudit(events: readonly Evidence[]) {
  const { ramadanFirstDay: first, ramadanDays: days, dayFrom, dayTo } = TOWN_DEFAULTS;
  function daytimeIndex(at: number) {
    const minute = at / MINUTE_MS;
    const day = Math.floor(minute / MINUTES_PER_DAY) - first;
    const local = minute % MINUTES_PER_DAY;
    return day >= 0 && day < days && local >= dayFrom && local < dayTo ? day : -1;
  }
  const perDay: number[] = Array(days).fill(0);
  const pending = new Map<string, Start>();
  const seen = new Set<string>();
  const daysWithDecision = new Set<number>();
  const decisions: Decision[] = [];
  let last: Decision | undefined;
  let rejected = 0;
  for (const { data, person } of events) {
    if (data.kind === 'decision' && person === 'halil') {
      last = data.decision;
      const day = daytimeIndex(last.at);
      if (day >= 0) daysWithDecision.add(day);
    }
    if (data.kind === 'action-requested') {
      const r = data.request;
      if (r.person !== 'halil' || r.stage !== 'start' || r.offerId !== 'sleep') continue;
      const day = daytimeIndex(r.boundaryAt);
      if (day < 0) continue;
      // Match at issue time, before a later review can replace the decision.
      const linked = last?.at === r.issuedAt && last.chosenAffordanceId === r.offerId;
      pending.set(r.id, { day, activity: r.activityId, ...(linked ? { decision: last } : {}) });
    }
    if (data.kind !== 'action-settled') continue;
    const request = pending.get(data.requestId);
    if (!request || request.activity !== data.activityId) continue;
    pending.delete(data.requestId);
    if (data.disposition !== 'accepted') {
      rejected++;
      continue;
    }
    if (seen.has(data.activityId)) continue;
    seen.add(data.activityId);
    perDay[request.day] = (perDay[request.day] ?? 0) + 1;
    if (request.decision) decisions.push(request.decision);
  }

  const sleep: Choice[] = [],
    alternatives: number[] = [],
    ranges: number[] = [],
    margins: number[] = [],
    workMargins: number[] = [],
    dutyMargins: number[] = [];
  let withEither = 0,
    vetoOnly = 0,
    prayer = 0;
  let sleepNeed = 0,
    grief = 0;
  for (const d of decisions) {
    const own = d.considered.find((o) => o.affordanceId === 'sleep');
    if (!own) continue;
    const others = d.considered.filter((o) => o.affordanceId !== 'sleep');
    const allowed = others.filter((o) => !o.vetoed);
    const jobs = allowed.filter(work),
      duties = allowed.filter(duty);
    if (jobs.length) workMargins.push(own.utility - Math.max(...jobs.map((o) => o.utility)));
    if (duties.length) dutyMargins.push(own.utility - Math.max(...duties.map((o) => o.utility)));
    if (jobs.length || duties.length) withEither++;
    else if (others.some((o) => work(o) || duty(o))) vetoOnly++;
    if (allowed.some((o) => o.affordanceId === 'pray' || o.affordanceId === 'pray-home')) prayer++;
    sleep.push(own);
    if (own.terms.some((t) => t.source === 'need:sleep' && t.value > 0)) sleepNeed++;
    if (own.terms.some((t) => /^emotion:grief($|:)/.test(t.source) && t.value > 0)) grief++;
    if (allowed.length) {
      const scores = allowed.map((o) => o.utility);
      const best = Math.max(...scores);
      alternatives.push(best);
      margins.push(own.utility - best);
      if (scores.length > 1) ranges.push(best - Math.min(...scores));
    }
  }
  // Refuse to divide a short trace by the full length of Ramadan.
  const complete =
    (events[0]?.at ?? Infinity) <= (first * MINUTES_PER_DAY + dayFrom) * MINUTE_MS &&
    (events.at(-1)?.at ?? -Infinity) >= ((first + days - 1) * MINUTES_PER_DAY + dayTo) * MINUTE_MS;
  return {
    first,
    days,
    dayFrom,
    dayTo,
    complete,
    decisionDays: daysWithDecision.size,
    perDay,
    starts: seen.size,
    mean: complete ? seen.size / days : null,
    rejected,
    pending: pending.size,
    matched: decisions.length,
    withWork: workMargins.length,
    withDuty: dutyMargins.length,
    withEither,
    vetoOnly,
    prayer,
    sleepNeed,
    grief,
    fractionWithWorkOrDuty: sleep.length ? withEither / sleep.length : null,
    scores: {
      sleepCount: sleep.length,
      alternativesCount: alternatives.length,
      multipleAlternativesCount: ranges.length,
      medianOtherRange: median(ranges),
      medianSleep: median(sleep.map((o) => o.utility)),
      medianBestOther: median(alternatives),
      medianMargin: median(margins),
      otherHigher: margins.filter((gap) => gap < 0).length,
      workHigher: workMargins.filter((gap) => gap < 0).length,
      dutyHigher: dutyMargins.filter((gap) => gap < 0).length,
      medianWorkMargin: median(workMargins),
      medianDutyMargin: median(dutyMargins),
    },
    medianSleepTerms: {
      sleep: medianTerm(sleep, 'need:sleep'),
      rest: medianTerm(sleep, 'need:rest'),
      habit: medianTerm(sleep, 'habit'),
      expectation: medianTerm(sleep, 'expectation'),
    },
  };
}

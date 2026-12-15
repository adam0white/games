import { exportRun, readRunHistory } from '@adam0white/human-framework';
import { DAY0, dayStart, LABEL } from '../sim/dilan-content.ts';
import { callFacts } from '../sim/facts.ts';
import { weekOf } from '../sim/game.ts';
import type { GameState, Page } from '../sim/types.ts';
import type { MomentRecord } from './journal.ts';
import { conversationWords, sentenceWords, spokenAction } from './presentation.ts';

export interface RecapEvent {
  id: string;
  moment: string;
  action: string;
  start: number;
  end: number;
  text: string;
  fulfilled: boolean;
  day?: number;
  call?: boolean;
}

/** Use the completed actions to give each kept promise its own evidence. */
export function recapEvents(s: GameState, records: readonly MomentRecord[] = []): RecapEvent[] {
  const entries = readRunHistory(exportRun(s.hf.run)).flatMap((turn) => turn.inputs);
  const narrator = new Map(
    s.log.filter((line) => line.who === 'narrator').map((line) => [line.at, line.text]),
  );
  for (const record of records) {
    if (record.done) narrator.set(record.done.at, record.done.text);
  }
  const completed: RecapEvent[] = [];
  let offered: { moment: string; offers: ReadonlyMap<string, string> } | undefined;
  const active = new Map<string, { moment: string; offers: ReadonlyMap<string, string> }>();
  for (const input of entries) {
    if (input.kind === 'offers.received' && input.payload.person === 'dilan' && input.payload.offers.length) {
      offered = {
        moment: input.id.replace(/:offers$/u, ''),
        offers: new Map(input.payload.offers.map((offer) => [offer.id, offer.label])),
      };
    }
    if (input.kind !== 'action.resolved' || input.payload.person !== 'dilan' || !offered) continue;
    const { activityId, disposition } = input.payload;
    if (input.payload.stage === 'start') {
      if (disposition === 'accepted') active.set(activityId, offered);
      continue;
    }
    const source = active.get(activityId);
    active.delete(activityId);
    const outcome = input.payload.outcome;
    if (!source || disposition !== 'completed' || outcome?.status !== 'completed') continue;
    const label = source.offers.get(outcome.offerId);
    if (label === undefined) continue;
    const start = Math.floor(outcome.start / 60_000);
    const end = Math.floor(outcome.end / 60_000);
    const authored = source.moment.includes(':') ? undefined : narrator.get(end);
    completed.push({
      id: `${source.moment}:${outcome.offerId}`,
      moment: source.moment,
      action: outcome.actionId,
      start,
      end,
      text: authored
        ? conversationWords(s, authored, end)
        : sentenceWords(`She chose to ${spokenAction(label)}`),
      fulfilled: outcome.fulfills.length > 0,
    });
  }
  if (!s.facts) return completed;
  // The notebook's facts establish that something happened. HF's history supplies the exact duration and text.
  const activity = new Map(completed.map((event) => [event.id, event]));
  const calls = new Set(callFacts(s).map((fact) => fact.id));
  const recorded = new Map(records.map((record) => [`${record.moment}:${record.chosen.id}`, record.done]));
  return s.facts.map((fact) => {
    const event = activity.get(fact.id);
    const moment = fact.id.slice(0, fact.id.lastIndexOf(':'));
    const line = recorded.get(fact.id);
    const authored = line?.text ?? narrator.get(fact.minute);
    return {
      id: fact.id,
      moment,
      action: fact.how,
      day: fact.day,
      start: event?.start ?? fact.minute,
      end: fact.minute,
      text: authored ? conversationWords(s, authored, line?.at ?? fact.minute) : (event?.text ?? ''),
      fulfilled: event?.fulfilled === true || calls.has(fact.id),
      call: calls.has(fact.id),
    };
  });
}

const PREFERS = new Map([
  [1, 'ece-1'],
  [2, 'mistake-2'],
  [3, 'dinner-3'],
  [4, 'shadow-4'],
  [5, 'handover-5'],
]);
const CHECK_ACTIONS: Readonly<Record<string, readonly string[]>> = {
  [LABEL.alarm]: ['get-up'],
  [LABEL.mum]: ['call-mum', 'listen-to-mum'],
  [LABEL.aylin]: ['dinner'],
  [LABEL.bedtime]: ['write', 'lights-out'],
  'my board practice with Ece': ['practice-ece'],
  'my word to Ece': ['close-with-ece'],
};

export function recapLabel(label: string, missed = false, factBased = false, event?: RecapEvent): string {
  if (missed && !factBased && label === LABEL.mum) return 'evening call to Mum';
  if (label === LABEL.mum && event?.day !== undefined && event.call === false) return 'time with Mum';
  if (label === LABEL.aylin) return 'dinner with Aylin';
  if (label === 'my word to Ece') return 'close the depot with Ece';
  return label.replace(/^my /u, '');
}

export function dayRecap(day: number, events: readonly RecapEvent[], page?: Pick<Page, 'kept' | 'missed'>) {
  const today = events.filter((event) => (event.day ?? Math.floor((event.start - DAY0) / 1440) + 1) === day);
  const choices = today.filter((event) => !event.moment.includes(':') && event.text);
  const factBased = events.some((event) => event.day !== undefined);
  const isCall = (event: RecapEvent) =>
    event.call ??
    (event.action === 'listen-to-mum' || (event.action === 'call-mum' && event.end - event.start > 3));
  const timeWithMum = factBased
    ? today.find(
        (event) =>
          event.fulfilled &&
          ((event.moment === 'dinner-3' && event.action === 'dinner') || event.id === 'photos-16:photos'),
      )
    : undefined;
  const checks = (page?.kept ?? []).flatMap((label) => {
    const event =
      label === LABEL.mum
        ? (today.find((candidate) => candidate.fulfilled && isCall(candidate)) ?? timeWithMum)
        : today.find((candidate) => candidate.fulfilled && CHECK_ACTIONS[label]?.includes(candidate.action));
    return event ? [{ label, event }] : [];
  });
  // Select one key scene and the end of the day. Always include a completed call when one occurred.
  const selected = new Set([
    choices.find((event) => event.moment === PREFERS.get(day)),
    choices.findLast(isCall),
    choices.at(-1),
  ]);
  return {
    checks,
    factBased,
    missed: page?.missed ?? [],
    highlights: choices.filter((event) => selected.has(event)),
  };
}

/** Two holds a day, Monday to Saturday, is the most a week can have. */
const HOLD_WORDS = 'three four five six seven eight nine ten eleven twelve'.split(' ');

/** A completed decision supplies the two story prompts. The journal supplies the player's actual gestures. */
export function anotherWeekSuggestions(
  s: GameState,
  events: readonly RecapEvent[],
  records: readonly MomentRecord[],
  otherStarted: boolean,
): string[] {
  const start = dayStart((weekOf(s.day) - 1) * 7 + 1);
  const thisWeek = records.filter((record) => record.sceneAt >= start);
  const did = (id: string) => events.some((event) => event.start >= start && event.id === id);
  const suggestions: string[] = [];
  if (did('mistake-2:quiet') || did('mistake-2:system'))
    suggestions.push('On Tuesday afternoon there was a silence. Someone else filled it.');
  if (did('route-3:route'))
    suggestions.push('Murat asked about Wednesday evening. Aylin was already cooking.');
  const holds = thisWeek.filter((record) => record.insisted).length;
  if (holds >= 3)
    suggestions.push(`You raised your voice ${HOLD_WORDS[holds - 3] ?? holds} times. What if you didn’t?`);
  if (thisWeek.length && thisWeek.every((record) => record.said))
    suggestions.push('You spoke every time. She can also surprise you.');
  if (!otherStarted) suggestions.push('Halil, 61, is cooking for one.');
  return suggestions.slice(0, 2);
}

/** Keep the week-one follow-ups in order and quote the actions the notebook captured. */
export function recapThreads(threads: readonly string[], events: readonly RecapEvent[]): string[] {
  const tiedToMoment: [RegExp, RegExp][] = [
    [/^Ece (has her own columns|never asked)/u, /^shadow-4$/u],
    [/^Ece still thinks it was her scanner/u, /^ece-4$/u],
    [/^Ece knows the new housing estate/u, /^ece-1$/u],
    [/^Murat (stopped asking|wrote)/u, /^late-[1-5]$/u],
    [/^(Dilan (and Aylin finished|left the shelf)|Aylin came to help)/u, /^shelf-visit-6$/u],
    [/^She put the gym bag by the door/u, /^gymgo-5$/u],
  ];
  return threads.flatMap((line) => {
    const source = tiedToMoment.find(([opening]) => opening.test(line))?.[1];
    const event = source ? events.findLast((candidate) => source.test(candidate.moment)) : undefined;
    return event ? [event.text] : [];
  });
}

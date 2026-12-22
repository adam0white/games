import { DAY0, LABEL } from '../sim/dilan-content.ts';
import { callFacts } from '../sim/facts.ts';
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
  const narrator = new Map(
    s.log.filter((line) => line.who === 'narrator').map((line) => [line.at, line.text]),
  );
  for (const record of records) {
    if (record.done) narrator.set(record.done.at, record.done.text);
  }
  const completed: RecapEvent[] = s.hf.activity.done.map((done) => {
    const authored = done.moment.includes(':') ? undefined : narrator.get(done.end);
    return {
      id: `${done.moment}:${done.offer}`,
      moment: done.moment,
      action: done.action,
      start: done.start,
      end: done.end,
      text: authored
        ? conversationWords(s, authored, done.end)
        : sentenceWords(`She chose to ${spokenAction(done.label)}`),
      fulfilled: done.fulfilled,
    };
  });
  // The notebook's facts establish that something happened. The activity log supplies the exact duration and text.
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
  [12, 'close-12'],
  [15, 'floor-15'],
  [16, 'photos-16'],
  [17, 'route-17'],
  [18, 'complaint-18'],
  [19, 'close-19'],
]);
const CHECK_ACTIONS: Readonly<Record<string, readonly string[]>> = {
  [LABEL.alarm]: ['get-up'],
  [LABEL.mum]: ['call-mum', 'listen-to-mum'],
  [LABEL.aylin]: ['dinner'],
  [LABEL.six]: ['help-aylin'],
  [LABEL.bedtime]: ['write', 'lights-out'],
  'my board practice with Ece': ['practice-ece'],
  'my word to Ece': ['close-with-ece'],
};

export function recapLabel(
  label: string,
  missed = false,
  factBased = false,
  event?: RecapEvent,
  current = true,
): string {
  if (current && label === LABEL.alarm) return 'get up by seven';
  if (current && label === LABEL.bedtime) return 'put the phone down by 21:55';
  if (missed && !factBased && label === LABEL.mum) return 'evening call to Mum';
  if (label === LABEL.mum && event?.day !== undefined && event.call === false) return 'time with Mum';
  if (current && label === LABEL.six) return 'help Aylin at six';
  if (label === LABEL.aylin) return 'dinner with Aylin';
  if (label === 'my board practice with Ece') return 'practise using the delivery board with Ece';
  if (label === 'my word to Ece') return 'close the depot with Ece';
  return label.replace(/^my /u, '');
}

export function dayRecap(
  day: number,
  events: readonly RecapEvent[],
  page?: Pick<Page, 'kept' | 'missed'>,
  current = true,
) {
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
    if (!current && label === LABEL.six) return [];
    const event =
      label === LABEL.mum
        ? (today.find((candidate) => candidate.fulfilled && isCall(candidate)) ?? timeWithMum)
        : today.find((candidate) => candidate.fulfilled && CHECK_ACTIONS[label]?.includes(candidate.action));
    if (current && label === 'my word to Ece' && event) {
      const close = choices.find((item) => item.moment === 'hands-12');
      if (close) return [{ label, event: { ...event, text: `${event.text} ${close.text}`, end: close.end } }];
    }
    return event ? [{ label, event }] : [];
  });
  // Select one key scene and the end of the day. Always include a completed call when one occurred.
  const selected = new Set([
    current && choices.find((event) => event.moment === 'lunch-1'),
    (current || day <= 5) && choices.find((event) => event.moment === PREFERS.get(day)),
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

/** Keep the week-one follow-ups in order and quote the actions the notebook captured. */
export function recapThreads(
  threads: readonly string[],
  events: readonly RecapEvent[],
  current = true,
): string[] {
  const tiedToMoment: [RegExp, RegExp][] = [
    [/^Ece (has her own columns|never asked)/u, /^shadow-4$/u],
    [/^Ece still thinks it was her scanner/u, /^ece-4$/u],
    [/^Ece knows the new housing estate/u, /^ece-1$/u],
    [/^Murat (stopped asking|wrote)/u, /^late-[12]$/u],
    [/^(Dilan (and Aylin finished|left the shelf)|Aylin came to help)/u, /^shelf-visit-6$/u],
    [/^She put the gym bag by the door/u, /^gymgo-5$/u],
  ];
  return threads.flatMap((line) => {
    const source = tiedToMoment.find(([opening]) => opening.test(line))?.[1];
    const event = source ? events.findLast((candidate) => source.test(candidate.moment)) : undefined;
    if (current && !event && line.startsWith('Aylin came to help')) return [line];
    return event
      ? [current && event.moment === 'shadow-4' ? `Ece, Thursday. ${event.text}` : event.text]
      : [];
  });
}

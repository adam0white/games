import { exportRun, readRunHistory } from '@adam0white/human-framework';
import { DAY0, LABEL } from '../sim/dilan-content.ts';
import type { GameState, Page } from '../sim/types.ts';
import { conversationWords, sentenceWords, spokenAction } from './presentation.ts';

export interface RecapEvent {
  moment: string;
  action: string;
  start: number;
  end: number;
  text: string;
  fulfilled: boolean;
}

/** The saved pages record HF's review. Read the completed actions separately for the player-facing account. */
export function recapEvents(s: GameState): RecapEvent[] {
  const entries = readRunHistory(exportRun(s.hf.run)).flatMap((turn) => turn.inputs);
  const narrator = new Map(
    s.log.filter((line) => line.who === 'narrator').map((line) => [line.at, line.text]),
  );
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
  return completed;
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

export function recapLabel(label: string, missed = false): string {
  if (missed && label === LABEL.mum) return 'evening call to Mum';
  if (label === LABEL.aylin) return 'dinner with Aylin';
  if (label === 'my word to Ece') return 'close the depot with Ece';
  return label.replace(/^my /u, '');
}

export function dayRecap(day: number, events: readonly RecapEvent[], page?: Pick<Page, 'kept' | 'missed'>) {
  const today = events.filter((event) => Math.floor((event.start - DAY0) / 1440) + 1 === day);
  const choices = today.filter((event) => !event.moment.includes(':'));
  const isCall = (event: RecapEvent) =>
    event.action === 'listen-to-mum' || (event.action === 'call-mum' && event.end - event.start > 3);
  const checks = (page?.kept ?? []).flatMap((label) => {
    const event = today.find(
      (candidate) =>
        candidate.fulfilled &&
        CHECK_ACTIONS[label]?.includes(candidate.action) &&
        (label !== LABEL.mum || isCall(candidate)),
    );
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
    missed: page?.missed ?? [],
    highlights: choices.filter((event) => selected.has(event)),
  };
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

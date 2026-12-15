/**
 * What Dilan finished, with its start, its end and the words it was offered in. The evening page and the recap need
 * this for the whole week, and a saved run keeps only its newest inputs, so it is noted as each input is accepted.
 */
import type { DeepReadonly, Input } from '@adam0white/human-framework';

interface Offered {
  moment: string;
  labels: Record<string, string>;
}
export interface Activity {
  moment: string;
  offer: string;
  action: string;
  label: string;
  start: number;
  end: number;
  fulfilled: boolean;
}
export interface ActivityLog {
  offered?: Offered;
  /** Started and not yet finished, by activity. */
  open: Record<string, Offered>;
  done: Activity[];
}
export const noActivity = (): ActivityLog => ({ open: {}, done: [] });

/** Call once for each accepted input, in order. */
export function noteActivity(log: ActivityLog, input: DeepReadonly<Input>): void {
  if (input.kind === 'offers.received') {
    if (input.payload.person === 'dilan' && input.payload.offers.length)
      log.offered = {
        moment: input.id.replace(/:offers$/u, ''),
        labels: Object.fromEntries(input.payload.offers.map((offer) => [offer.id, offer.label])),
      };
    return;
  }
  if (input.kind !== 'action.resolved' || input.payload.person !== 'dilan' || !log.offered) return;
  const { activityId, disposition, outcome } = input.payload;
  if (input.payload.stage === 'start') {
    if (disposition === 'accepted') log.open[activityId] = log.offered;
    return;
  }
  const source = log.open[activityId];
  delete log.open[activityId];
  if (!source || disposition !== 'completed' || outcome?.status !== 'completed') return;
  const label = source.labels[outcome.offerId];
  if (label === undefined) return;
  log.done.push({
    moment: source.moment,
    offer: outcome.offerId,
    action: outcome.actionId,
    label,
    start: Math.floor(outcome.start / 60_000),
    end: Math.floor(outcome.end / 60_000),
    fulfilled: outcome.fulfills.length > 0,
  });
}

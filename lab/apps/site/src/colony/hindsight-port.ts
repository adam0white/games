/** One local channel per request. The opening cast and stores stay between workers. */
import type { ColonyGame } from './sim/game.ts';
import type { Hindsight } from './sim/hindsight.ts';
import {
  type ComparisonSource,
  comparisonSource,
  type OrderChange,
  type OrderComparison,
  type ReportDay,
} from './sim/order-comparison.ts';

export type OpenComparison = (day: ReportDay, seed: number, port: MessagePort) => void;
export type SourceRequest = {
  type: 'comparisonSource';
  gen: number;
  day: ReportDay;
  seed: number;
  port: MessagePort;
};
export type SourceReply = { ok: true; source: ComparisonSource } | { ok: false };
export type HindsightChoice = { kind: 'order'; change: OrderChange } | { kind: 'policy' };
export type HindsightRequest = { port: MessagePort; choice: HindsightChoice };
export type HindsightReply =
  | { kind: 'started' }
  | { kind: 'progress'; minute: number }
  | { kind: 'order'; result: OrderComparison }
  | { kind: 'policy'; result: Hindsight | null }
  | { kind: 'error' };

/** A replaced game or an unfinished report cannot supply a comparison. */
export function sendComparisonSource(
  request: SourceRequest,
  game: ColonyGame | null | undefined,
  gen: number,
) {
  try {
    if (!game || request.gen !== gen || request.seed !== game.seed) throw Error('Run changed.');
    const source = comparisonSource(game, request.day);
    request.port.postMessage({ ok: true, source } satisfies SourceReply);
  } catch {
    request.port.postMessage({ ok: false } satisfies SourceReply);
  } finally {
    request.port.close();
  }
}

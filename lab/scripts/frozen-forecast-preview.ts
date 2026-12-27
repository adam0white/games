/** Apply the published study rules without opening an outcome file. */
import {
  type FrozenForecastReceipt,
  freezeForecastCohort,
  scoreFrozenForecast,
} from '../packages/lab-kit/src/frozen-forecast.ts';
import { snapshot } from '../packages/lab-kit/src/frozen-forecast-json.ts';

async function qualifyingTime(receipt: FrozenForecastReceipt, count: number) {
  if (!count) return null;
  const { metadata, selectedRunIds, binding } = receipt;
  const id = selectedRunIds[count - 1];
  if (id) {
    const matches = metadata.filter((row) => row.runId === id);
    if (matches.length === 1) return matches[0]?.receivedAt ?? null;
  }
  // A duplicate can precede the eligible receipt. Overflow rows carry no selected ID.
  // Eligible counts only increase as later receipts arrive. Find the first prefix
  // that reached the count, keeping every admission rule in the published kit.
  let low = count;
  let high = metadata.length;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    const prefix = await freezeForecastCohort(metadata.slice(0, mid), binding);
    if (prefix.selectedRunIds.length + prefix.overflowCount < count) low = mid + 1;
    else high = mid;
  }
  return metadata[low - 1]?.receivedAt ?? null;
}

export async function previewFrozenForecast(input: FrozenForecastReceipt, reviewDate: string) {
  const receipt = snapshot(input);
  // The kit applies the review-date cutoff in score and requires one entry per
  // selected run. No observations are supplied. Discard all outcome calculations.
  const { cohortCount, derivedBuild, exclusions, overflowCount } = await scoreFrozenForecast(
    receipt,
    {
      schemaVersion: 1,
      scope: 'metadata-instrument-only',
      receiptSha256: receipt.receiptSha256,
      labels: receipt.selectedRunIds.map((runId) => ({
        runId,
        quit: { evidence: 'unknown', reason: 'insufficient-observation' },
        confusion: { evidence: 'unknown', reason: 'insufficient-observation' },
      })),
    },
    reviewDate,
  );
  const latestSelectedAt = await qualifyingTime(receipt, cohortCount);
  return {
    schemaVersion: 1,
    scope: 'metadata-instrument-only',
    reviewDate,
    derivedBuild,
    latestSelectedAt,
    latestQualifyingAt: overflowCount
      ? await qualifyingTime(receipt, cohortCount + overflowCount)
      : latestSelectedAt,
    cohortCount,
    overflowCount,
    exclusions,
  };
}

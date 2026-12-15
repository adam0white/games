import type { WatchState } from './state.ts';

/** The existing scenario number selects the rules without adding a field to the saved state. */
export const LEGACY_WATCH_SCENARIO = 26;
export const WATCH_SCENARIO_VERSION = 27;

const legacyRuns = new WeakSet<WatchState>();

export function markLegacyWatchRules(s: WatchState): void {
  legacyRuns.add(s);
}

export function legacyWatchRules(s: WatchState): boolean {
  return legacyRuns.has(s);
}

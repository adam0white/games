import type { WatchState } from './state.ts';

/** The existing scenario number selects the rules without adding a field to the saved state. */
export const LEGACY_WATCH_SCENARIO = 26;
/** 28: quiet stretches are lived in longer steps (`quietWatchRules`). 27 keeps its rules for the chronicles it made. */
export const WATCH_SCENARIO_VERSION = 28;
/** Every scenario whose chronicles still open, oldest first. */
export const WATCH_SCENARIOS: readonly number[] = [LEGACY_WATCH_SCENARIO, 27, WATCH_SCENARIO_VERSION];

/** The runs of an older scenario. A run not named here has the newest rules. */
const older = new WeakMap<WatchState, number>();

export function markWatchScenario(s: WatchState, scenario: number): void {
  if (scenario === WATCH_SCENARIO_VERSION) older.delete(s);
  else older.set(s, scenario);
}

export function watchScenario(s: WatchState): number {
  return older.get(s) ?? WATCH_SCENARIO_VERSION;
}

export function markLegacyWatchRules(s: WatchState): void {
  markWatchScenario(s, LEGACY_WATCH_SCENARIO);
}

export function legacyWatchRules(s: WatchState): boolean {
  return watchScenario(s) === LEGACY_WATCH_SCENARIO;
}

/** From scenario 28: the still minutes of a night, and the days nobody watches, are lived in longer steps. */
export function quietWatchRules(s: WatchState): boolean {
  return watchScenario(s) >= 28;
}

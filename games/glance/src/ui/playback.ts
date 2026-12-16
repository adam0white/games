import type { GameState } from '../sim/dam.ts';

/** How fast the night runs, in minutes a second. Looking at a sheet stops it. */
export function playback(inspecting: boolean, reading: boolean, selectedRate = 1.4, skipping = false) {
  if (inspecting) return { rate: 0, reason: 'Time has stopped.' };
  if (skipping) return { rate: 6, reason: 'Skipping to the next message.' };
  if (reading) return { rate: 0.35, reason: '' };
  return { rate: selectedRate, reason: '' };
}

/** Observe delivered information, not unseen water state or simulated thought. */
export function eventStamp(s: GameState): string {
  return `${s.said.length}|${JSON.stringify(s.said.at(-1))}|${s.reports.length}|${s.flashes.length}`;
}

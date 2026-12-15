/**
 * What the lab is sent about a week: its version, its inputs and a short summary. The version and the inputs rebuild
 * the rest, so the saved copy (several megabytes by the end) never leaves the device.
 */
import type { GameState } from '../sim/types.ts';

export const labRun = (s: GameState) => ({
  game: 'murmur',
  version: s.version,
  seed: s.seed,
  inputs: s.inputs,
  summary: {
    day: s.day,
    minute: s.minute,
    phase: s.phase,
    days: s.pages.map(({ day, kept, missed }) => ({ day, kept, missed })),
    // These weeks need more than their inputs to be rebuilt.
    ...(s.castChapter ? { guests: true } : {}),
    ...(s.fileHistory ? { fromFile: true } : {}),
  },
});

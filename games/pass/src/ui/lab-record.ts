import type { GameState } from '../sim/kitchen.ts';

/**
 * Everything the lab receives about a run. The version, the seed and the inputs give the same run again, so the
 * kitchen's state, its saved copy and the framework's archive stay on the player's device. They are several
 * megabytes; this is a few kilobytes. `test/lab-record.test.ts` holds the size.
 */
export function labRecord(s: GameState, framework: string) {
  return {
    game: s.version,
    framework,
    ...(s.plainNarration ? { plainNarration: true } : {}),
    seed: s.seed,
    inputs: s.inputs,
    minute: s.minute,
    /** A run that began from a shared story needs that story too, and it is not sent. */
    ...(Object.keys(s.castChapter?.portable ?? {}).length || s.castChapter?.claims?.length
      ? { startedFromCast: true }
      : {}),
    summary: {
      night: s.night,
      phase: s.phase,
      lost: !!s.lost,
      till: s.till,
      carry: s.carry,
      crew: s.crew.map((m) => (m.left ? `${m.id} (left)` : m.id)),
      nights: s.reports.map(({ night, served, walked, takings, tips, skimmed }) => ({
        night,
        served,
        walked,
        takings,
        tips,
        skimmed,
      })),
      stamps: s.stamps.map((x) => x.id),
    },
  };
}

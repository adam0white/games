import { HF4_HOST } from '../sim/hf4-run.ts';
import type { GameState } from '../sim/kitchen.ts';
import type { OneCastRow } from './continuity.ts';

const ROWS = 8;

/**
 * Everything the lab receives about a run. The version, the seed and the inputs give the same run again, so the
 * kitchen's state, its saved copy and the framework's archive stay on the player's device. They are several
 * megabytes; this is a few kilobytes. `test/lab-record.test.ts` holds the size.
 */
export function labRecord(s: GameState, framework: string, oneCast: readonly OneCastRow[] = []) {
  const chapter = s.castChapter;
  const carried =
    !!chapter &&
    [chapter.inputs, chapter.claims, chapter.actors, chapter.portable].some(
      (x) => Object.keys(x ?? {}).length,
    );
  return {
    game: s.version,
    framework,
    /** With this the lab's copy opens in the game like any other file, and is played again to check it. */
    hf4Host: { schema: HF4_HOST.schema },
    ...(s.plainNarration ? { plainNarration: true } : {}),
    seed: s.seed,
    inputs: s.inputs,
    minute: s.minute,
    // A run that began from a shared story needs that story to play again, and a story is never sent.
    ...(carried ? { startedFromCast: true } : { castChapter: chapter }),
    /** The lab's One cast counts read these rows. One is about 350 bytes; a run has few. */
    ...(oneCast.length ? { oneCast: structuredClone(oneCast.slice(-ROWS)) } : {}),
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

/**
 * The week as a file the player can keep. It holds the seed and the inputs, which is all the rules need, and a check
 * of where they led. Loading it plays the week again and compares. A run opened from its saved copy has no past of its
 * own, so its archive must never be offered as a file.
 */

import { type CastChapter, validateCastChapter } from '../sim/cast-chapter.ts';
import { castDigest } from '../sim/cast-source.ts';
import { replay, step } from '../sim/game.ts';
import type { GameState, Input } from '../sim/types.ts';
import { weekMark } from './cast-chapter.ts';

export interface WeekFile {
  game: 'murmur';
  version: string;
  seed: number;
  inputs: Input[];
  /** Where the week had got to. A file written by hand may leave these out: it then runs to the next card. */
  minute?: number;
  phase?: GameState['phase'];
  check?: string;
  plainEnglish?: boolean;
  /** People who came from another game. */
  chapter?: CastChapter;
}

export async function weekFile(s: GameState): Promise<WeekFile> {
  return {
    game: 'murmur',
    version: s.version,
    seed: s.seed,
    inputs: s.inputs,
    minute: s.minute,
    phase: s.phase,
    check: await castDigest(weekMark(s)),
    ...(s.plainEnglish === false ? { plainEnglish: false } : {}),
    ...(s.castChapter ? { chapter: s.castChapter } : {}),
  };
}

/** `same` is undefined when the file says nothing about where it led. */
export async function openWeekFile(file: WeekFile): Promise<{ s: GameState; same: boolean | undefined }> {
  if (file.chapter) await validateCastChapter(file.chapter, file.seed);
  const s = replay(
    file.seed,
    file.inputs,
    file.minute,
    file.version,
    file.chapter,
    file.plainEnglish ?? true,
  );
  // Time running out can end a day without moving its clock.
  if (file.phase && file.phase !== 'day' && s.phase === 'day') step(s);
  return { s, same: file.check === undefined ? undefined : file.check === (await castDigest(weekMark(s))) };
}

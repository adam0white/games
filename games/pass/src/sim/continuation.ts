/** A saved file is checked by playing it again. */

import { canonicalPersona } from '@adam0white/lab-client';
import { requireChapterAuthority, validateKitchenChapter } from './cast-chapter.ts';
import { HF4_HOST } from './hf4-run.ts';
import { canReplay, type Export, GAME_VERSION, type GameState, plainState, replaySlices } from './kitchen.ts';
import { drain, type Slices } from './slices.ts';

type ReplayFile = Pick<Export, 'game' | 'seed' | 'inputs'> &
  Partial<Pick<Export, 'state' | 'castChapter' | 'plainNarration'>> & {
    minute?: number;
    hf4Host?: { schema?: string };
  };

const canonicalJson = (value: unknown) => canonicalPersona(JSON.parse(JSON.stringify(value)));

export const replayExport = (ex: ReplayFile): GameState => drain(replayExportSlices(ex));

/** `replayExport` in short pieces. A file is checked by playing it again, however long that takes. */
export function* replayExportSlices(ex: ReplayFile): Slices<GameState> {
  if (ex.game !== GAME_VERSION)
    throw new Error('Keep this file and start a new game. This notebook uses an older version.');
  requireChapterAuthority(ex.castChapter ?? ex.state?.castChapter);
  const host = ex.state?.hf4?.archive.host;
  // A file names the host rules it was played under. An earlier file named them in its archive.
  if (
    (host
      ? ex.state?.hf4?.schema !== HF4_HOST.schema ||
        host.id !== HF4_HOST.id ||
        host.edition !== HF4_HOST.edition ||
        host.schema !== HF4_HOST.schema
      : ex.hf4Host?.schema !== HF4_HOST.schema) ||
    (ex.hf4Host !== undefined && ex.hf4Host.schema !== HF4_HOST.schema)
  )
    throw new Error('Keep this file and start a new game. This kitchen uses different guest request rules.');
  if (!canReplay(ex.game) || !Number.isSafeInteger(ex.seed) || !Array.isArray(ex.inputs))
    throw new Error('That is not a supported Pass notebook.');
  return yield* replaySlices(
    ex.seed,
    ex.inputs,
    ex.state?.minute ?? ex.minute,
    ex.game,
    ex.castChapter ?? ex.state?.castChapter,
  );
}

/** Validate portable checksums before a file or saved chapter can affect upload consent or a loaded run. */
export async function validateReplayFile(
  ex: ReplayFile,
  run: (work: Slices<GameState>) => GameState | Promise<GameState> = drain,
): Promise<GameState> {
  if (ex.game !== GAME_VERSION)
    throw new Error('Keep this file and start a new game. This notebook uses an older version.');
  // An earlier file carries the framework's archive and the older sentences. Say so now, not after a long replay.
  if (ex.state?.hf4?.schema === HF4_HOST.schema)
    throw new Error('Keep this file and start a new game. This kitchen was made in an earlier version.');
  const chapter = ex.castChapter ?? ex.state?.castChapter;
  if (chapter) await validateKitchenChapter(chapter);
  const state = await run(replayExportSlices(ex));
  if (Object.hasOwn(ex, 'state') && canonicalJson(plainState(state)) !== canonicalJson(ex.state))
    throw new Error('The full notebook does not match its replay.');
  return state;
}

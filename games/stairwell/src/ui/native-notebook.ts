import {
  type DeepReadonly,
  exportRun,
  type RunJournalChunk,
  type RunJournalHead,
  type RunJournalOpening,
  restoreRunJournal,
} from '@adam0white/human-framework';
import { assertPlainBuildingData } from '../sim/building-decode.ts';
import type { Input } from '../sim/building-types.ts';
import { buildingEngine } from '../sim/hf-game.ts';
import { type ReplayProgress, replayBuilding, resumeBuilding } from '../sim/hf-replay.ts';
import type { BuildingCheckpoint } from '../sim/hf-run.ts';
import { BUILDING_EDITIONS, type BuildingEdition, type BuildingWorld } from '../sim/hf-world.ts';
import { validateNativeReceiptMetadata } from '../sim/native-cast-life.ts';

export type NativeJournalSnapshot = {
  token: number;
  world: BuildingWorld;
  receipts?: unknown;
  archive: BuildingCheckpoint<BuildingWorld>['archive'];
  journal: {
    opening?: DeepReadonly<RunJournalOpening>;
    chunk: DeepReadonly<RunJournalChunk> | null;
    head: RunJournalHead;
  };
};

export function notebookFromJournal(
  world: BuildingWorld,
  receipts: unknown,
  journal: {
    opening: DeepReadonly<RunJournalOpening>;
    chunks: DeepReadonly<RunJournalChunk>[];
    head: RunJournalHead;
  },
): NativeNotebook {
  const restored = restoreRunJournal(journal);
  if (!restored.ok)
    throw new Error('The saved journal cannot be restored. Start fresh. Keep the original notebook.');
  return readNativeNotebook(notebookEnvelope(world, receipts, exportRun(restored.value.run)));
}

export type NativeNotebook = {
  format: 'stairwell-notebook/4';
  game: BuildingEdition;
  seed: number;
  minute: number;
  inputs: Input[];
  engine: BuildingCheckpoint<BuildingWorld>;
  castReceipts?: unknown;
};
export type NativeFileNotebook = {
  format: 'stairwell-file/4';
  notebook: NativeNotebook;
  provenance: unknown;
};

export function notebookEnvelope(
  world: BuildingWorld,
  receipts: unknown,
  archive: NativeJournalSnapshot['archive'],
): NativeNotebook {
  return {
    format: 'stairwell-notebook/4',
    game: world.version as BuildingEdition,
    seed: world.seed,
    minute: world.minute,
    inputs: structuredClone(world.inputs),
    engine: { format: 'stairwell-engine/1', world, archive },
    ...(receipts === undefined ? {} : { castReceipts: receipts }),
  };
}

const object = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v);
const same = (a: unknown, b: unknown): boolean => {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b))
    return a.length === b.length && a.every((value, i) => same(value, b[i]));
  if (!object(a) || !object(b)) return false;
  const keys = Object.keys(a).sort(),
    other = Object.keys(b).sort();
  return keys.length === other.length && keys.every((key, i) => key === other[i] && same(a[key], b[key]));
};
const invalid = (): never => {
  throw new Error('This notebook cannot be opened by this game version. Start fresh. Keep the file.');
};

/** Complete detached checkpoint; receipts are provenance, never ownership. */
export function nativeNotebook(world: BuildingWorld, castReceipts?: unknown): NativeNotebook {
  const engine = buildingEngine(world).checkpoint();
  return structuredClone(notebookEnvelope(engine.world, castReceipts, engine.archive));
}

/** Validate envelope and binding. The host decoder validates the full world on restore. */
export function readNativeNotebook(input: unknown): NativeNotebook {
  try {
    assertPlainBuildingData(input);
  } catch {
    return invalid();
  }
  if (!object(input)) return invalid();
  const keys = Object.keys(input).sort().join(',');
  if (
    keys !== 'engine,format,game,inputs,minute,seed' &&
    keys !== 'castReceipts,engine,format,game,inputs,minute,seed'
  )
    return invalid();
  if (
    input.format !== 'stairwell-notebook/4' ||
    !BUILDING_EDITIONS.some((edition) => edition === input.game) ||
    typeof input.seed !== 'number' ||
    !Number.isFinite(input.seed) ||
    !Number.isSafeInteger(input.minute) ||
    (input.minute as number) < 0 ||
    !Array.isArray(input.inputs) ||
    !object(input.engine) ||
    Object.keys(input.engine).sort().join(',') !== 'archive,format,world' ||
    input.engine.format !== 'stairwell-engine/1' ||
    !object(input.engine.world)
  )
    return invalid();
  const world = input.engine.world;
  const archive = input.engine.archive;
  if (
    !object(archive) ||
    !object(archive.engine) ||
    archive.engine.package !== '@adam0white/human-framework@4.17.0' ||
    archive.engine.build !== '31b2e76cda7c85a9429256be6b75d76bfcb346bf0eb9e3d047884bc0f6755894' ||
    archive.engine.schema !== '5ccc2e20c0cb082825cb64fd91c7cff7c57c2907e6c93713780f9d0508d27001'
  )
    throw new Error('This save needs an older game version. Keep the original notebook and start fresh.');
  if (
    world.version !== input.game ||
    world.seed !== input.seed ||
    world.minute !== input.minute ||
    !Array.isArray(world.inputs) ||
    !same(input.inputs, world.inputs)
  )
    return invalid();
  validateNativeReceiptMetadata(input.castReceipts);
  return structuredClone(input) as NativeNotebook;
}

type RestoredNotebook = { world: BuildingWorld; castReceipts?: unknown };
export function restoreNativeNotebook(input: unknown): RestoredNotebook {
  return restoreWith(replayBuilding, input);
}

/** The same acceptance for this browser's own save, with one replay. */
export function resumeNativeNotebook(input: unknown, onProgress?: ReplayProgress): RestoredNotebook {
  return restoreWith((checkpoint) => resumeBuilding(checkpoint, onProgress), input);
}

function restoreWith(replay: (checkpoint: unknown) => BuildingWorld, input: unknown): RestoredNotebook {
  const notebook = readNativeNotebook(input);
  const world = replay(notebook.engine);
  return {
    world,
    ...(Object.hasOwn(notebook, 'castReceipts') ? { castReceipts: notebook.castReceipts } : {}),
  };
}

/** Preserve file provenance separately from opaque source receipts. */
export function nativeFileNotebook(world: BuildingWorld, provenance: unknown): NativeFileNotebook {
  return structuredClone({
    format: 'stairwell-file/4' as const,
    notebook: nativeNotebook(world),
    provenance,
  });
}

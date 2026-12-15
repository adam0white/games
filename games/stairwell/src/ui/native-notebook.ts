import { restoreRunCopy } from '@adam0white/human-framework';
import { canonicalPersona } from '@adam0white/lab-client';
import { assertPlainBuildingData } from '../sim/building-decode.ts';
import type { Input } from '../sim/building-types.ts';
import { buildingEngine, restoreBuilding } from '../sim/hf-game.ts';
import { type ReplayProgress, replayBuilding } from '../sim/hf-replay.ts';
import type { BuildingCheckpoint, BuildingState } from '../sim/hf-run.ts';
import { BUILDING_EDITIONS, type BuildingEdition, type BuildingWorld } from '../sim/hf-world.ts';
import { validateNativeReceiptMetadata } from '../sim/native-cast-life.ts';

export type NativeNotebook = {
  format: 'stairwell-notebook/5';
  game: BuildingEdition;
  seed: number;
  minute: number;
  inputs: Input[];
  engine: BuildingCheckpoint<BuildingWorld>;
  castReceipts?: unknown;
};
export type NativeFileNotebook = {
  format: 'stairwell-file/5';
  notebook: NativeNotebook;
  provenance: unknown;
};

const object = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v);
const invalid = (): never => {
  throw new Error('This notebook cannot be opened by this game version. Start fresh. Keep the file.');
};

/** The game as its inputs and result; receipts are provenance, never ownership. */
export function nativeNotebook(world: BuildingWorld, castReceipts?: unknown): NativeNotebook {
  const engine = buildingEngine(world).checkpoint();
  return structuredClone({
    format: 'stairwell-notebook/5',
    game: world.version as BuildingEdition,
    seed: world.seed,
    minute: world.minute,
    inputs: world.inputs,
    engine,
    ...(castReceipts === undefined ? {} : { castReceipts }),
  });
}

/** Validate envelope and binding. The replay validates the rest. */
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
    input.format !== 'stairwell-notebook/5' ||
    !BUILDING_EDITIONS.some((edition) => edition === input.game) ||
    typeof input.seed !== 'number' ||
    !Number.isFinite(input.seed) ||
    !Number.isSafeInteger(input.minute) ||
    (input.minute as number) < 0 ||
    !Array.isArray(input.inputs) ||
    !object(input.engine) ||
    Object.keys(input.engine).sort().join(',') !== 'arrivals,engine,format,run,world' ||
    input.engine.format !== 'stairwell-engine/2' ||
    !Array.isArray(input.engine.arrivals) ||
    !object(input.engine.world)
  )
    return invalid();
  const world = input.engine.world;
  if (
    world.version !== input.game ||
    world.seed !== input.seed ||
    world.minute !== input.minute ||
    !Array.isArray(world.inputs) ||
    canonicalPersona(input.inputs) !== canonicalPersona(world.inputs)
  )
    return invalid();
  validateNativeReceiptMetadata(input.castReceipts);
  return structuredClone(input) as NativeNotebook;
}

/** Check a file or a recovery record by playing it again. */
export function restoreNativeNotebook(
  input: unknown,
  onProgress?: ReplayProgress,
): { world: BuildingWorld; castReceipts?: unknown } {
  const notebook = readNativeNotebook(input);
  const world = replayBuilding(notebook.engine, onProgress);
  return {
    world,
    ...(Object.hasOwn(notebook, 'castReceipts') ? { castReceipts: notebook.castReceipts } : {}),
  };
}

/** This browser's own save. It stays on the device: it is not a file, a lab record or a character record. */
export type NativeSave = {
  format: 'stairwell-save/1';
  state: BuildingState<BuildingWorld>;
  castReceipts?: unknown;
};
export const EARLIER_WEEK = 'This week was made in an earlier version and can’t continue.';
/** The save was made under other rules or by another HF version. */
export class EarlierSaveError extends Error {
  constructor() {
    super(EARLIER_WEEK);
    this.name = 'EarlierSaveError';
  }
}
export class DamagedSaveError extends Error {
  constructor(cause: unknown) {
    super('This saved week is damaged and can’t continue.', { cause });
    this.name = 'DamagedSaveError';
  }
}

/** Say at once whether a save can continue. This plays nothing again. */
export function readNativeSave(input: unknown): NativeSave {
  const state = object(input) && input.format === 'stairwell-save/1' ? input.state : undefined;
  const world = object(state) ? state.world : undefined;
  if (
    !object(state) ||
    state.format !== 'stairwell-state/1' ||
    !object(world) ||
    !BUILDING_EDITIONS.some((edition) => edition === world.version)
  )
    throw new EarlierSaveError();
  try {
    const run = restoreRunCopy(state.run);
    if (!run.ok) {
      if (run.error.code === 'unsupported-archive') throw new EarlierSaveError();
      throw new Error(`${run.error.code} ${run.error.path}: ${run.error.message}`);
    }
    // The same opening as Continue uses, so that Continue cannot refuse what this accepts.
    restoreBuilding(state);
  } catch (cause) {
    throw cause instanceof EarlierSaveError ? cause : new DamagedSaveError(cause);
  }
  return input as NativeSave;
}

/** Preserve file provenance separately from opaque source receipts. */
export function nativeFileNotebook(world: BuildingWorld, provenance: unknown): NativeFileNotebook {
  return structuredClone({
    format: 'stairwell-file/5' as const,
    notebook: nativeNotebook(world),
    provenance,
  });
}

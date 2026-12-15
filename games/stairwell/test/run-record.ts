import { exportRun, restoreRunCopy } from '@adam0white/human-framework';
import { buildingEngine } from '../src/sim/hf-game.ts';
import { admitted } from '../src/sim/hf-run.ts';
import type { BuildingWorld } from '../src/sim/hf-world.ts';

/** HF's own public record of a building's residents now, read from the copy that a save holds. */
export const runRecord = (world: BuildingWorld) =>
  exportRun(admitted(restoreRunCopy(buildingEngine(world).state().run)));

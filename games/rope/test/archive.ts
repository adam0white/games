import { type DeepReadonly, exportRun, type Input, type RunArchive } from '@adam0white/human-framework';
import type { ClimbState } from '../src/sim/climb.ts';
import { hfRunOf, observeSteps } from '../src/sim/hf4.ts';

/** The Run's public archive: its opening, its state now, and its past if the climb has not yet dropped it (it does so each game hour). */
export const archiveOf = (s: ClimbState): RunArchive => exportRun(hfRunOf(s)) as RunArchive;

/** Every input Human Framework admits from here on, until the next call. A climb drops them from its Run each hour. */
export function recordInputs(): DeepReadonly<Input>[] {
  const admitted: DeepReadonly<Input>[] = [];
  observeSteps((inputs) => admitted.push(...inputs));
  return admitted;
}

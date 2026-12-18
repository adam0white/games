import { GAME_VERSION } from '../sim/game.ts';
import { SECOND_WEEK_SEED, type SecondWeekCopy } from './second-week-copy.ts';
import { unpackWeek, type WeekLog } from './week-save.ts';

function playInWorker(seed: number): Promise<SecondWeekCopy> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./second-week-worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }: MessageEvent<SecondWeekCopy | { error: string }>) => {
      worker.terminate();
      if ('error' in data) reject(new Error(data.error));
      else resolve(data);
    };
    worker.onerror = worker.onmessageerror = () => {
      worker.terminate();
      reject(new Error('The first week could not be played.'));
    };
    worker.postMessage(seed);
  });
}

export async function openSecondWeek(seed = SECOND_WEEK_SEED) {
  let copy: SecondWeekCopy | undefined;
  if (seed === SECOND_WEEK_SEED) {
    // Regenerate this copy with scripts/build-second-week.ts when the opening changes.
    const { default: built } = await import('./second-week-data.json');
    if (built.log.version === GAME_VERSION)
      copy = {
        log: built.log as WeekLog,
        packed: Uint8Array.from(atob(built.packed), (c) => c.charCodeAt(0)),
      };
  }
  copy ??= await playInWorker(seed);
  const next = await unpackWeek(copy.packed, copy.log);
  if (!next || next.day !== 8 || next.seed !== seed || next.version !== GAME_VERSION)
    throw new Error('The second week could not be opened.');
  return { next, packed: copy.packed };
}

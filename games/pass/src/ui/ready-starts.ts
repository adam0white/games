/**
 * The kitchen on the first Sunday, made in advance for every story in `FIRST_WEEKS`, so that the two later starts
 * open at once. `scripts/first-weeks.ts` makes the files. Each is fetched only when its start is chosen.
 */
import { FIRST_WEEKS } from '../sim/firstweek.ts';
import { type GameState, type KitchenCopy, openKitchen } from '../sim/kitchen.ts';
import { unpack } from './autosave.ts';

const files = import.meta.glob<string>('../starts/*.bin', { query: '?url', import: 'default', eager: true });
const fetched = async (name: string): Promise<ArrayBuffer> => {
  const url = files[`../starts/${name}`];
  const answer = url ? await fetch(url) : undefined;
  if (!answer?.ok) throw new Error(`The file ${name} could not be read.`);
  return answer.arrayBuffer();
};
export const startFile = (seed: number, pace?: 'nevin') => `${pace ?? 'usual'}-${seed}.bin`;

export async function openStart(packed: ArrayBuffer): Promise<GameState> {
  return openKitchen(JSON.parse(await unpack(packed)) as KitchenCopy);
}
/**
 * The first Sunday of one story. `pick` is a random number from 0 up to 1. `null` when the file is missing or the
 * rules or the framework have changed since it was made: the week is then played instead.
 */
export async function readyFirstSunday(
  pick: number,
  pace?: 'nevin',
  read: (name: string) => Promise<ArrayBuffer> = fetched,
): Promise<GameState | null> {
  const seeds = FIRST_WEEKS[pace ?? 'usual'];
  try {
    return await openStart(await read(startFile(seeds[Math.floor(pick * seeds.length)] as number, pace)));
  } catch (error) {
    console.warn('The prepared first week did not open, so it is played now.', error);
    return null;
  }
}

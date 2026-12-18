import { playedFirstWeek } from '../sim/firstweek.ts';
import { anotherWeek, GAME_VERSION, runToCard } from '../sim/game.ts';
import { journalWatch } from './journal.ts';
import { packWeek, type WeekLog, weekLog } from './week-save.ts';

export const SECOND_WEEK_SEED = 17;

export interface SecondWeekCopy {
  log: WeekLog;
  packed: Uint8Array<ArrayBuffer>;
}

/** Record the journal as the choices happen, so packing the copy does not play the week again. */
export async function buildSecondWeek(seed: number): Promise<SecondWeekCopy> {
  const journal = journalWatch();
  const s = playedFirstWeek(seed, GAME_VERSION, journal.watch);
  anotherWeek(s);
  runToCard(s);
  journal.keep(s);
  return { log: weekLog(s, '', 0), packed: await packWeek(s) };
}

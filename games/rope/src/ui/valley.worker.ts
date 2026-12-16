/// <reference lib="webworker" />
/**
 * Lives the days in the valley off the main thread, and hands back the season with the next climb as text. When the
 * worker stops, the memory those days needed goes with it: on the page it stayed for the rest of the visit.
 */
import { restore } from '../sim/climb.ts';
import { nextClimbFrames, type SeasonState } from '../sim/season.ts';
import { runInWorker, throwInWorker } from './frames.ts';

export interface ValleyJob {
  played: string;
  season: SeasonState;
}
export type ValleyMessage = { minute: number } | { season: SeasonState };

/** The whole job, apart from the thread it runs on. */
export function* liveValley({ played, season }: ValleyJob): Generator<ValleyMessage, void, void> {
  for (const minute of nextClimbFrames(season, restore(played), null))
    if (minute !== undefined) yield { minute };
  yield { season };
}

const port = self as unknown as Worker;
if (typeof document === 'undefined')
  self.onmessage = (e: MessageEvent<ValleyJob>) => {
    runInWorker(liveValley(e.data), (message) => port.postMessage(message)).catch(throwInWorker);
  };

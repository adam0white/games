/// <reference lib="webworker" />
/** Plays the day once without one thing the player said, off the main thread. One worker, one replay. */
import type { ClimbState } from '../sim/climb.ts';
import { type Branch, replayWithout } from '../sim/debrief.ts';
import { runInWorker, throwInWorker } from './frames.ts';

export type ReplayMessage = { minute: number } | { branch: Branch | null };

const port = self as unknown as Worker;
self.onmessage = (e: MessageEvent<{ start: string; played: string; input: number }>) => {
  const frames = replayWithout(e.data.start, JSON.parse(e.data.played) as ClimbState, e.data.input);
  runInWorker(frames, (minute) => {
    if (minute % 5 === 0) port.postMessage({ minute } satisfies ReplayMessage);
  })
    .then((branch) => port.postMessage({ branch } satisfies ReplayMessage))
    .catch(throwInWorker);
};

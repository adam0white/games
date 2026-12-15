/// <reference lib="webworker" />
/** Runs the counterfactual replays off the main thread, and says how far it has got after each one. */
import type { ClimbState } from '../sim/climb.ts';
import { type DebriefProgress, debriefFrames } from '../sim/debrief.ts';

self.onmessage = (e: MessageEvent<{ start: string; played: string }>) => {
  const played = JSON.parse(e.data.played) as ClimbState;
  const frames = debriefFrames(e.data.start, played, 20);
  let last: DebriefProgress = { checked: 0, of: 0, best: null };
  for (const progress of frames) {
    last = progress;
    (self as unknown as Worker).postMessage(progress);
  }
  (self as unknown as Worker).postMessage({ ...last, done: true });
};

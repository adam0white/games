import { buildSecondWeek } from './second-week-copy.ts';

const worker = self as unknown as DedicatedWorkerGlobalScope;
worker.onmessage = async ({ data: seed }: MessageEvent<number>) => {
  try {
    const copy = await buildSecondWeek(seed);
    worker.postMessage(copy, [copy.packed.buffer]);
  } catch (error) {
    worker.postMessage({ error: String(error) });
  }
};

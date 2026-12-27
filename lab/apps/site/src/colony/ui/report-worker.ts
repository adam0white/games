import type { HindsightChoice, HindsightReply, HindsightRequest, OpenComparison } from '../hindsight-port.ts';
import type { EndSummary } from './contract.ts';

/** One request at a time. Never copy the opening people into React state or Lab records. */
export function runComparison(
  report: Pick<EndSummary, 'day' | 'seed'>,
  open: OpenComparison,
  choice: HindsightChoice,
  update: (reply: HindsightReply) => void,
): () => void {
  let worker: Worker | undefined, channel: MessageChannel | undefined;
  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    clearTimeout(timer);
    worker?.terminate();
    channel?.port1.close();
    channel?.port2.close();
  };
  const fail = () => {
    if (stopped) return;
    stop();
    update({ kind: 'error' });
  };
  // A stale game worker may disappear without answering its channel. Leave running simulations
  // under the player's control once the comparison worker has confirmed its inputs.
  const timer = setTimeout(fail, 30_000);
  try {
    worker = new Worker(new URL('../hindsight-worker.ts', import.meta.url), { type: 'module' });
    worker.addEventListener('error', fail);
    worker.addEventListener('messageerror', fail);
    worker.addEventListener('message', (event: MessageEvent<HindsightReply>) => {
      if (stopped) return;
      const reply = event.data;
      if (reply.kind === 'started' || reply.kind === 'progress') clearTimeout(timer);
      else if (reply.kind === choice.kind) stop();
      else return fail();
      update(reply);
    });
    channel = new MessageChannel();
    worker.postMessage({ choice, port: channel.port1 } satisfies HindsightRequest, [channel.port1]);
    open(report.day, report.seed, channel.port2);
  } catch {
    fail();
  }
  return stop;
}

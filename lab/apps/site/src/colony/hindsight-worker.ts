/** Replay only on an explicit request. The UI owns this worker and can terminate it at any time. */
import type { HindsightReply, HindsightRequest, SourceReply } from './hindsight-port.ts';
import { hindsight } from './sim/hindsight.ts';
import { createFrameworkHumanSide } from './sim/human.ts';
import { compareOrder } from './sim/order-comparison.ts';

const reply = (msg: HindsightReply) => postMessage(msg);

addEventListener(
  'message',
  (event: MessageEvent<HindsightRequest>) => {
    const { port, choice } = event.data;
    port.onmessageerror = () => {
      port.close();
      reply({ kind: 'error' });
    };
    port.onmessage = (e: MessageEvent<SourceReply>) => {
      port.close();
      try {
        if (!e.data.ok) throw Error('Source unavailable.');
        const source = e.data.source;
        const progress = (minute: number) => reply({ kind: 'progress', minute });
        reply({ kind: 'started' });
        if (choice.kind === 'order')
          reply({
            kind: 'order',
            result: compareOrder(source, choice.change, createFrameworkHumanSide, progress),
          });
        else if (choice.kind === 'policy' && source.day === 2)
          reply({
            kind: 'policy',
            result: hindsight(source.seed, createFrameworkHumanSide, source.log, source.cast, progress),
          });
        else throw Error('Comparison unavailable.');
      } catch {
        // Keep simulation details and source material out of the message.
        reply({ kind: 'error' });
      }
    };
  },
  { once: true },
);

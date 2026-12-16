/** A stand-in for the page's workers in happy-dom: it does the valley's work for real, in turns with the page. */
import { liveValley, type ValleyJob, type ValleyMessage } from '../src/ui/valley.worker.ts';

export class ValleyWorker {
  onmessage: ((e: { data: ValleyMessage }) => void) | null = null;
  onerror: ((e: { message: string }) => void) | null = null;
  terminated = false;
  readonly valley: boolean;
  constructor(url: URL | string) {
    this.valley = String(url).includes('valley.worker');
  }
  postMessage(job: ValleyJob): void {
    if (!this.valley) return;
    const messages = liveValley(structuredClone(job));
    const turn = () => {
      if (this.terminated) return;
      try {
        const next = messages.next();
        if (next.done) return;
        this.onmessage?.({ data: structuredClone(next.value) });
        setTimeout(turn, 0);
      } catch (error) {
        this.onerror?.({ message: String(error) });
      }
    };
    setTimeout(turn, 0);
  }
  terminate(): void {
    this.terminated = true;
  }
}

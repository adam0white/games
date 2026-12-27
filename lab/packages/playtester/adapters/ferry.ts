/** Deterministic control for timeline rendering. The service stops briefly at low tide. */
import type { GameAdapter, PlayEvent } from '../src/index.ts';

export function make(seed: number): GameAdapter {
  let seconds = 0,
    last = -10,
    count = 0;
  let events: PlayEvent[] = [];
  const closed = () => seconds >= 36 && seconds < 117 + Math.abs(seed % 5);
  return {
    name: 'ferry',
    build: 'synthetic',
    observe() {
      const shown = events;
      events = [];
      return {
        clock: String(seconds),
        phase: closed() ? 'low tide' : 'crossing',
        events: shown,
        features: {},
        over: seconds >= 180,
      };
    },
    actions() {
      if (closed() || seconds - last < 9) return [];
      return [{ id: 'bell', kind: 'signal', label: 'Ring for the ferry', promise: 1, focus: 0 }];
    },
    apply(id, requestId) {
      if (id !== 'bell' || !requestId) throw Error('Expected a bell and a request ID');
      count++;
      last = seconds;
      // In a crowd, the flag can escape notice. These events share the same wording.
      const crowd = count % 3 === 0;
      if (crowd)
        for (let i = 0; i < 10; i++)
          events.push({ kind: 'passenger', summary: 'A hand goes up.', valence: 0, salience: 0.8 });
      events.push({
        kind: 'reply',
        summary: 'A hand goes up.',
        salience: crowd ? 0 : 1,
        valence: 0.8,
        answers: { requestId },
      });
    },
    advance(delta) {
      seconds += delta;
    },
  };
}

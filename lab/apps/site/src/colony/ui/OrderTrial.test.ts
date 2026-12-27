// @vitest-environment happy-dom
import { MessageChannel } from 'node:worker_threads';
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createPlaceholderHumanSide } from '../../../test/colony/placeholder-human.fixture.ts';
import type { HindsightReply, HindsightRequest } from '../hindsight-port.ts';
import { ColonyGame } from '../sim/game.ts';
import { END_MINUTE } from '../sim/world-types.ts';
import { OrderTrial } from './OrderTrial.tsx';
import { runComparison } from './report-worker.ts';

const workers: TestWorker[] = [];
class TestWorker extends EventTarget {
  terminate = vi.fn();
  postMessage = vi.fn((_msg: HindsightRequest, _ports: Transferable[]) => {});
  constructor() {
    super();
    workers.push(this);
  }
  send(reply: HindsightReply) {
    this.dispatchEvent(new MessageEvent('message', { data: reply }));
  }
}

beforeEach(() => {
  workers.length = 0;
  vi.stubGlobal('Worker', TestWorker);
  vi.stubGlobal('MessageChannel', MessageChannel);
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('opens the Cedar comparison by choice, stops it, retries and ignores a late reply', async () => {
  const game = new ColonyGame(17, createPlaceholderHumanSide);
  game.issue({ personId: 'maryam', placeId: 'kitchen' });
  game.issue({ personId: 'idris', placeId: 'cedar' });
  game.advance(END_MINUTE);
  const summary = game.summary();
  const saved = structuredClone(summary.log);
  const open = vi.fn();
  const node = document.createElement('div');
  document.body.append(node);
  const root = createRoot(node);
  const click = async (text: string) => {
    const button = [...node.querySelectorAll('button,summary')].find((e) => e.textContent === text);
    if (!(button instanceof HTMLElement)) throw Error(`Missing ${text}`);
    await act(() => button.click());
  };
  try {
    await act(() => root.render(createElement(OrderTrial, { summary, open })));
    expect(workers).toHaveLength(0);
    await click('Try a different order');
    const [order, place] = node.querySelectorAll('select');
    if (!order || !place) throw Error('Missing comparison inputs.');
    expect(order.value).toBe('1');
    expect(place.value).toBe('forest');
    await act(() => {
      place.value = 'well';
      place.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(workers).toHaveLength(0);
    await click('Compare orders');
    const first = workers[0];
    if (!first) throw Error('No comparison worker.');
    expect(open.mock.calls[0]?.slice(0, 2)).toEqual([2, game.seed]);
    const request = first.postMessage.mock.calls[0]?.[0];
    expect(request?.choice).toEqual({ kind: 'order', change: { index: 1, placeId: 'well' } });
    expect(first.postMessage.mock.calls[0]?.[1]).toEqual([request?.port]);
    expect(Object.keys(request ?? {}).sort()).toEqual(['choice', 'port']);
    await act(() => first.send({ kind: 'progress', minute: 120 }));
    expect(node.querySelector('.trial-progress')?.textContent).toContain('Day 1 07:00');
    await click('Stop comparison');
    expect(first.terminate).toHaveBeenCalledOnce();
    await click('Compare orders');
    await act(() => first.send({ kind: 'error' }));
    expect(node.querySelector('[role=alert]')).toBeNull();
    const again = workers[1];
    if (!again) throw Error('Missing second comparison.');
    await act(() => again.send({ kind: 'error' }));
    expect(node.querySelector('[role=alert]')?.textContent).toContain('unchanged');
    expect(again.terminate).toHaveBeenCalledOnce();
    await click('Compare orders');
    const ok = workers[2];
    if (!ok) throw Error('Missing final comparison.');
    const original = { grain: 1, water: 1, timber: 3, meals: 8 };
    const alternative = { ...original, timber: 6 };
    await act(() =>
      ok.send({
        kind: 'order',
        result: {
          first: { minute: 75, original, alternative },
          final: { minute: END_MINUTE, original, alternative },
          injuries: 2,
          goals: summary.goals.map(({ id, human }) => ({ id, human })),
        },
      }),
    );
    expect(node.querySelector('.trial-result')?.textContent).toContain('Day 1 06:15');
    expect(node.querySelector('.trial-result li')?.textContent).toContain(
      '3 in your run, 6 with the new order.',
    );
    expect(node.querySelectorAll('.trial-result tbody tr')).toHaveLength(8);
    expect(summary.log).toEqual(saved);
    expect(ok.terminate).toHaveBeenCalledOnce();
    await click('Compare orders');
  } finally {
    await act(() => root.unmount());
    node.remove();
  }
  expect(workers.at(-1)?.terminate).toHaveBeenCalledOnce();
});

it('recovers when the original worker is gone or never acknowledges the port', () => {
  vi.useFakeTimers();
  const report = { day: 2, seed: 11 } as const;
  const deliver = vi.fn();
  const stop = runComparison(report, () => {}, { kind: 'policy' }, deliver);
  expect(workers[0]?.terminate).not.toHaveBeenCalled();
  vi.advanceTimersByTime(30_001);
  expect(deliver).toHaveBeenCalledExactlyOnceWith({ kind: 'error' });
  stop();
  expect(workers[0]?.terminate).toHaveBeenCalledOnce();
  deliver.mockClear();
  runComparison(
    report,
    () => {
      throw Error('Missing source worker');
    },
    { kind: 'policy' },
    deliver,
  );
  expect(deliver).toHaveBeenCalledExactlyOnceWith({ kind: 'error' });
  expect(workers[1]?.terminate).toHaveBeenCalledOnce();
});

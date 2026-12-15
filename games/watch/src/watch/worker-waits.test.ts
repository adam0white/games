/** The waits: a day lived ahead while the dawn is read, and a saved page rebuilt before it is asked for. */
import 'fake-indexeddb/auto';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import type { MainToWorker, WorkerReply } from './protocol.ts';
import { type LogEntry, WATCH_SCENARIO_VERSION, WatchRun } from './sim/run.ts';
import { listPages, loadPage, savePage } from './store.ts';

type Reply = WorkerReply & { gen: number };
const replies: Reply[] = [];
let receive: ((event: MessageEvent<MainToWorker>) => void) | undefined;

async function startWorker(): Promise<void> {
  vi.resetModules();
  replies.length = 0;
  vi.stubGlobal('addEventListener', (_type: string, callback: typeof receive) => {
    receive = callback;
  });
  vi.stubGlobal('postMessage', (value: Reply) => replies.push(structuredClone(value)));
  await import('./worker.ts');
}
const send = (data: MainToWorker) => receive?.({ data: structuredClone(data) } as MessageEvent<MainToWorker>);
const of = <T extends Reply['type']>(type: T) =>
  replies.filter((r): r is Extract<Reply, { type: T }> => r.type === type);
const until = (check: () => void | Promise<void>) => vi.waitFor(check, { timeout: 60_000, interval: 10 });
const settled = () => until(() => expect(of('shelf').length).toBeGreaterThan(0));

const SEED = 7;
let dawnLog: LogEntry[] = [];
let dusk = '';
let pageId = '';

/** Plays the first night in the worker and leaves it at its dawn page. */
async function toDawn(): Promise<void> {
  send({ type: 'init', gen: 1, seed: SEED, scenarioVersion: WATCH_SCENARIO_VERSION });
  await settled();
  send({
    type: 'castOwnership',
    heads: {},
    localOnly: true,
    skipped: [],
    authority: { format: 'site-cast-authority/1', mode: 'local', expectedHeads: {}, denied: [] },
    sources: {},
  });
  send({ type: 'input', input: { k: 'start' }, requestId: 1 });
  send({ type: 'input', input: { k: 'begin' }, requestId: 2 });
  send({ type: 'speed', speed: 'fast' });
  for (let i = 0; i < 4000 && of('frame').at(-1)?.frame.phase !== 'dawn'; i++) {
    const open = of('frame').at(-1)?.frame.moment;
    const choice = open?.options[0]?.id;
    if (choice) send({ type: 'input', input: { k: 'answer', id: open?.id ?? 0, choice }, requestId: 3 });
    send({ type: 'tick', dtMs: 250 });
  }
  expect(of('frame').at(-1)?.frame.phase).toBe('dawn');
}

beforeAll(async () => {
  await startWorker();
  await toDawn();
  send({ type: 'export', requestId: 1 });
  dawnLog = of('exported').at(-1)?.data.inputs ?? [];
  // The same run, its day taken at once.
  const control = new WatchRun(SEED);
  for (const { m, i } of dawnLog) {
    while (control.state.minute < m) control.step();
    control.input(i);
  }
  while (control.state.phase === 'night') control.step();
  control.input({ k: 'toDusk' });
  dusk = control.export().end.fullHash;
}, 120_000);
afterAll(() => vi.unstubAllGlobals());

it('shows the day as it is lived, keeps the dawn page until it is over, and ends where the day taken at once does', async () => {
  replies.length = 0;
  send({ type: 'input', input: { k: 'toDusk' }, requestId: 10 });
  // Nothing half-lived is drawn as a page or acknowledged, and a tap meanwhile is not taken.
  expect(of('frame')).toHaveLength(0);
  send({ type: 'input', input: { k: 'talk', who: 'tamar', topic: 'home' }, requestId: 11 });
  send({ type: 'save' });
  await until(() => expect(of('passing').length).toBeGreaterThan(2));
  await until(async () => {
    pageId = (await listPages()).find((p) => p.kind === 'auto')?.id ?? '';
    expect((await loadPage(pageId))?.state.phase).toBe('dawn');
  });
  // The next page drawn is the dusk.
  await until(() => expect(of('frame').at(-1)?.frame.phase).toBe('dusk'));
  expect(of('frame')[0]).toMatchObject({ inputAck: 11, frame: { phase: 'dusk' } });
  const shown = of('passing').map((r) => r.passing);
  expect(shown.map((p) => p.progress)).toEqual(shown.map((p) => p.progress).sort((a, b) => a - b));
  expect(shown.at(-1)?.lines.length).toBeGreaterThan(0);
  send({ type: 'export', requestId: 2 });
  const data = of('exported').at(-1)?.data;
  expect(data?.end.fullHash).toBe(dusk);
  expect(data?.inputs.at(-1)?.i).toEqual({ k: 'toDusk' });
  await until(async () => expect((await loadPage(pageId))?.state.phase).toBe('dusk'));
}, 120_000);

it('rebuilds the saved page from the title, joins the tap to it, and keeps the title still meanwhile', async () => {
  await startWorker();
  send({ type: 'init', gen: 1, seed: 8, scenarioVersion: WATCH_SCENARIO_VERSION });
  await settled();
  send({ type: 'prepare', id: pageId });
  await until(() => expect(of('opening').length).toBeGreaterThan(1));
  expect(of('loaded')).toHaveLength(0);
  const joined = of('opening').at(-1)?.progress ?? 0;
  send({ type: 'load', id: pageId, gen: 2 });
  await until(() =>
    expect(of('loaded')).toEqual([{ type: 'loaded', ok: true, id: pageId, seed: SEED, gen: 2 }]),
  );
  // One rebuild, not two: the progress never went back.
  const progress = of('opening').map((r) => r.progress);
  expect(joined).toBeGreaterThan(0);
  expect(progress).toEqual([...progress].sort((a, b) => a - b));
  expect(of('frame').at(-1)).toMatchObject({ gen: 2, frame: { phase: 'dusk' } });
  send({ type: 'export', requestId: 3 });
  expect(of('exported').at(-1)?.data.end.fullHash).toBe(dusk);
}, 120_000);

it('refuses a damaged page, prepared or not, and the open game goes on', async () => {
  const page = (await listPages()).find((p) => p.id === pageId);
  const snap = await loadPage(pageId);
  if (!page || !snap) throw new Error('The saved page is gone.');
  const id = 'damaged:auto';
  snap.state.grain += 5;
  await savePage({ ...page, id, chronicle: 'damaged' }, JSON.stringify(snap));
  await startWorker();
  send({ type: 'init', gen: 1, seed: 8, scenarioVersion: WATCH_SCENARIO_VERSION });
  await settled();
  send({ type: 'prepare', id });
  await until(() => expect(of('opening').length).toBeGreaterThan(0));
  for (const gen of [2, 3]) {
    send({ type: 'load', id, gen });
    await until(() => expect(of('loaded').filter((r) => r.gen === gen)).toHaveLength(1));
    expect(of('loaded').at(-1)).toMatchObject({ ok: false, id, gen });
    expect(of('loaded').at(-1)?.error).toContain('differs from its complete input log');
  }
  send({ type: 'input', input: { k: 'start' }, requestId: 5 });
  expect(of('frame').at(-1)).toMatchObject({ gen: 1, inputAck: 5, frame: { phase: 'dusk' } });
}, 180_000);

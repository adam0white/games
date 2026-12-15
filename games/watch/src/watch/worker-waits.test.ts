/** The waits: a day lived ahead while the dawn is read, and a saved page rebuilt before it is asked for. */
import 'fake-indexeddb/auto';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { labRecord } from './lab-record.ts';
import type { MainToWorker, WorkerReply } from './protocol.ts';
import { type LogEntry, type RunSummary, WATCH_SCENARIO_VERSION, WatchRun } from './sim/run.ts';
import { listPages, loadPage, savePage } from './store.ts';
import { digest } from './view-cache.ts';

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
let dusk: RunSummary | undefined;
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
  dusk = control.export().end;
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
  expect(data?.end).toEqual(dusk);
  expect(data?.inputs.at(-1)?.i).toEqual({ k: 'toDusk' });
  await until(async () => expect((await loadPage(pageId))?.state.phase).toBe('dusk'));
}, 120_000);

it('sends the lab a small record of the run, and never the saved page', async () => {
  const bytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).length;
  // Generous for one night (it is about a tenth of this), and far below any saved page.
  const most = 100_000;
  send({ type: 'telemetry', requestId: 71 });
  const record = of('telemetry').find((r) => r.requestId === 71);
  expect(record?.run).toMatchObject({
    seed: SEED,
    scenario: WATCH_SCENARIO_VERSION,
    inputs: [...dawnLog, { i: { k: 'toDusk' } }],
    end: { phase: 'dusk' },
  });
  expect(bytes(record?.run)).toBeLessThan(most);
  send({ type: 'export', requestId: 72 });
  expect(bytes(of('exported').find((r) => r.requestId === 72)?.data)).toBeLessThan(most);
  await until(() => expect(of('saved').length).toBeGreaterThan(0));
  for (const { value } of of('saved')) expect(bytes(value)).toBeLessThan(500);
  // The page itself would not pass.
  await until(async () => {
    const page = (await listPages()).find((p) => p.kind === 'auto');
    expect(bytes(await loadPage(page?.id ?? ''))).toBeGreaterThan(most);
  });
}, 60_000);

it('names the people brought from another chapter in a lab record, without what they bring', () => {
  const castChapter = { input: { parent: { castId: 'hf.cast.tamar.watch' } }, initial: 'x'.repeat(1e6) };
  const sent = labRecord({ seed: 1, inputs: [], castChapter });
  expect(sent).toEqual({ seed: 1, inputs: [], cast: ['hf.cast.tamar.watch'] });
});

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
  expect(of('exported').at(-1)?.data.end).toEqual(dusk);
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

type Kept = { page: string; save: string; marks: string; view: string; sum: string };
function views<T>(use: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('night-watch-views', 1);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const req = use(open.result.transaction('views', 'readwrite').objectStore('views'));
      req.onsuccess = () => {
        open.result.close();
        resolve(req.result);
      };
      req.onerror = () => reject(req.error);
    };
  });
}
/** Keeps `view` for a page as the game itself would, so that only the rebuilt page can tell it is wrong. */
async function keep(page: string, save: string, view: string): Promise<void> {
  const marks = ((await views((s) => s.get(pageId))) as Kept).marks;
  const sum = (await digest(JSON.stringify([page, save, marks, view]))) ?? '';
  await views((s) => s.put({ page, save, marks, view, sum } satisfies Kept));
}
async function open(id: string): Promise<void> {
  await startWorker();
  send({ type: 'init', gen: 1, seed: 8, scenarioVersion: WATCH_SCENARIO_VERSION });
  await settled();
  send({ type: 'load', id, gen: 2 });
  await until(() => expect(of('loaded')).toHaveLength(1));
}

it('shows the saved page to read at once, takes nothing on it, and then opens the same page', async () => {
  await startWorker();
  send({ type: 'init', gen: 1, seed: 8, scenarioVersion: WATCH_SCENARIO_VERSION });
  await settled();
  const before = (await listPages()).find((p) => p.id === pageId)?.savedAt;
  send({ type: 'load', id: pageId, gen: 2 });
  await until(() => expect(of('reading')).toHaveLength(1));
  expect(of('loaded')).toHaveLength(0);
  // Everything a player could send meanwhile. Ticks and taps reach neither the page nor the save.
  send({ type: 'input', input: { k: 'lantern', section: 'west' }, requestId: 20 });
  send({ type: 'input', input: { k: 'begin' }, requestId: 21 });
  send({ type: 'tick', dtMs: 250 });
  send({ type: 'save' });
  await until(() => expect(of('loaded')).toHaveLength(1));
  expect(of('loaded')[0]).toEqual({ type: 'loaded', ok: true, id: pageId, seed: SEED, gen: 2 });
  expect(of('reading')[0]).toMatchObject({ id: pageId, gen: 2 });
  const {
    villagers: _v,
    postingReads: _p,
    // The page read is still.
    rate: _r,
    ...opened
  } = JSON.parse(JSON.stringify(of('frame').at(-1)?.frame));
  expect(of('reading')[0]?.frame).toMatchObject(opened);
  send({ type: 'export', requestId: 4 });
  expect(of('exported').at(-1)?.data.end).toEqual(dusk);
  expect((await listPages()).find((p) => p.id === pageId)?.savedAt).toBe(before);
}, 120_000);

it('lets the rebuilt page win over a wrong view, says so, and keeps the right one', async () => {
  const kept = (await views((s) => s.get(pageId))) as Kept;
  const wrong = JSON.parse(kept.view);
  wrong.frame.grain += 3;
  await keep(pageId, kept.save, JSON.stringify(wrong));
  await open(pageId);
  expect(of('reading')[0]?.frame.grain).toBe(wrong.frame.grain);
  expect(of('loaded')[0]).toMatchObject({ ok: true, corrected: true });
  expect(of('frame').at(-1)?.frame.grain).toBe(wrong.frame.grain - 3);
  await until(async () => expect(((await views((s) => s.get(pageId))) as Kept).view).toBe(kept.view));
}, 120_000);

it('never shows a view of a save that was changed, and refuses the save even behind a view that fits it', async () => {
  const page = (await listPages()).find((p) => p.id === pageId);
  const snap = await loadPage(pageId);
  const kept = (await views((s) => s.get(pageId))) as Kept;
  if (!page || !snap) throw new Error('The saved page is gone.');
  const id = 'damaged:auto';
  snap.state.grain += 5;
  const text = JSON.stringify(snap);
  await savePage({ ...page, id, chronicle: 'damaged' }, text);
  await keep(id, kept.save, kept.view);
  await open(id);
  expect(of('reading')).toHaveLength(0);
  expect(of('loaded')[0]).toMatchObject({ ok: false });
  await keep(id, (await digest(text)) ?? '', kept.view);
  await open(id);
  expect(of('reading')).toHaveLength(1);
  expect(of('loaded')[0]).toMatchObject({ ok: false, id });
  // The title does not spend another rebuild on it.
  replies.length = 0;
  send({ type: 'prepare', id });
  await new Promise((r) => setTimeout(r, 500));
  expect(of('opening')).toHaveLength(0);
  send({ type: 'input', input: { k: 'start' }, requestId: 5 });
  expect(of('frame').at(-1)).toMatchObject({ gen: 1, frame: { phase: 'dusk' } });
}, 180_000);

it('opens without a view, and keeps one for the next time', async () => {
  await views((s) => s.clear());
  await open(pageId);
  expect(of('reading')).toHaveLength(0);
  expect(of('loaded')[0]).toMatchObject({ ok: true });
  await until(async () => expect(await views((s) => s.get(pageId))).toBeTruthy());
}, 120_000);

it('holds the clock of a page that was being read until the player goes on', async () => {
  await open(pageId);
  expect(of('reading')).toHaveLength(1);
  const minute = () => of('frame').at(-1)?.frame.minute ?? 0;
  const opened = minute();
  const live = async () => {
    for (let i = 0; i < 80; i++) send({ type: 'tick', dtMs: 250 });
    await new Promise((r) => setTimeout(r, 50));
  };
  await live();
  expect(minute()).toBe(opened);
  send({ type: 'hold', on: false });
  await live();
  expect(minute()).toBeGreaterThan(opened);
}, 120_000);

/** The waits, and the ways back: a day lived ahead while the dawn is read, saved pages, and nights that fail. */
import 'fake-indexeddb/auto';
import { beforeAll, expect, it, vi } from 'vitest';
import { labRecord } from './lab-record.ts';
import type { MainToWorker, WorkerReply } from './protocol.ts';
import { WATCH_OLD_SAVE } from './sim/hf4.ts';
import { Pacer } from './sim/pace.ts';
import { type LogEntry, type RunSummary, WATCH_SCENARIO_VERSION, WatchRun } from './sim/run.ts';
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
const until = (check: () => void | Promise<void>) => vi.waitFor(check, { timeout: 120_000, interval: 10 });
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
}, 300_000);
// The stubbed globals stay: they are this file's own, and a worker may still answer after the last test.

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
}, 300_000);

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
}, 180_000);

it('names the people brought from another chapter in a lab record, without what they bring', () => {
  const castChapter = { input: { parent: { castId: 'hf.cast.tamar.watch' } }, initial: 'x'.repeat(1e6) };
  const sent = labRecord({ seed: 1, inputs: [], castChapter });
  expect(sent).toEqual({ seed: 1, inputs: [], cast: ['hf.cast.tamar.watch'] });
});

async function open(id: string, times?: number): Promise<void> {
  await startWorker();
  send({ type: 'init', gen: 1, seed: 8, scenarioVersion: WATCH_SCENARIO_VERSION });
  await settled();
  send({ type: 'load', id, gen: 2, ...(times ? { lost: { times, night: true } } : {}) });
  await until(() => expect(of('loaded')).toHaveLength(1));
}

it('opens the saved page without living it again', async () => {
  await open(pageId);
  expect(of('loaded')).toEqual([{ type: 'loaded', ok: true, id: pageId, seed: SEED, gen: 2 }]);
  expect(of('frame').at(-1)).toMatchObject({ gen: 2, frame: { phase: 'dusk' } });
  send({ type: 'export', requestId: 3 });
  expect(of('exported').at(-1)?.data.end).toEqual(dusk);
  expect(of('returned')).toHaveLength(0);
}, 180_000);

/** Changes the kept bytes of a page as damage would, past the store's own writing. */
async function spoil(id: string, data: string): Promise<void> {
  const db = await new Promise<IDBDatabase>((resolve) => {
    const req = indexedDB.open('night-watch-pages', 1);
    req.onsuccess = () => resolve(req.result);
  });
  const tx = db.transaction('data', 'readwrite');
  tx.objectStore('data').put(data, id);
  await new Promise((resolve) => {
    tx.oncomplete = resolve;
  });
  db.close();
}

it('refuses a damaged page, and the open game goes on', async () => {
  const page = (await listPages()).find((p) => p.id === pageId);
  const snap = await loadPage(pageId);
  if (!page || !snap) throw new Error('The saved page is gone.');
  const id = 'damaged:auto';
  await savePage([{ ...page, id, chronicle: 'damaged' }], JSON.stringify(snap));
  snap.state.grain += 5;
  await spoil(id, `night-watch-page/1 ${'0'.repeat(64)}\n${JSON.stringify(snap)}`);
  await open(id);
  expect(of('loaded')[0]).toEqual({ type: 'loaded', ok: false, id, gen: 2 });
  send({ type: 'input', input: { k: 'start' }, requestId: 5 });
  expect(of('frame').at(-1)).toMatchObject({ gen: 1, inputAck: 5, frame: { phase: 'dusk' } });
}, 180_000);

it('says that a page of another version is from an earlier one, and never reads it', async () => {
  const page = (await listPages()).find((p) => p.id === pageId);
  if (!page) throw new Error('The saved page is gone.');
  const id = 'old:auto';
  await savePage([{ ...page, id, chronicle: 'old', engine: '0.0.1' }], 'not a page at all');
  await open(id);
  expect(of('loaded')[0]).toMatchObject({ ok: false, error: WATCH_OLD_SAVE });
  expect(of('shelf').at(-1)).toMatchObject({ old: true });
  expect(
    of('shelf')
      .at(-1)
      ?.pages.map((p) => p.id),
  ).not.toContain(id);
  expect(of('error')).toHaveLength(0);
}, 180_000);

const phase = () => of('frame').at(-1)?.frame.phase;
const ticks = (n: number) => {
  for (let i = 0; i < n; i++) send({ type: 'tick', dtMs: 250 });
};

it('goes back to dusk with the choices kept when a night fails, and passes over one that always fails', async () => {
  await open(pageId);
  const { WatchRun: Run } = await import('./sim/run.ts');
  send({ type: 'input', input: { k: 'lantern', section: 'west' }, requestId: 20 });
  const choice = of('frame').at(-1)?.frame.lantern;
  const grain = of('frame').at(-1)?.frame.grain;
  for (const time of [1, 2, 3]) {
    send({ type: 'input', input: { k: 'begin' }, requestId: 20 + time });
    expect(phase()).toBe('night');
    if (time === 1) ticks(20);
    const fail = vi.spyOn(Run.prototype, 'step').mockImplementation(function (this: WatchRun) {
      if (this.state.phase === 'night') throw new Error('limit-exceeded $.runtime');
    });
    ticks(40);
    fail.mockRestore();
    expect(of('error')).toHaveLength(0);
    expect(of('returned')).toHaveLength(time);
    expect(of('recovered')).toHaveLength(time);
    expect(of('recovered').at(-1)?.message).toContain('limit-exceeded $.runtime');
    if (time < 3) {
      expect(phase()).toBe('dusk');
      expect(of('returned').at(-1)?.text).toContain('back at dusk');
      expect(of('frame').at(-1)?.frame.lantern).toEqual(choice);
    }
  }
  expect(of('returned').at(-1)?.text).toContain('passed over');
  expect(of('frame').at(-1)?.frame).toMatchObject({
    phase: 'dawn',
    grain,
    dawn: { unkept: true, voices: [] },
  });
  // The day after it, and the night after that, are like any other.
  send({ type: 'input', input: { k: 'toDusk' }, requestId: 30 });
  await until(() => expect(phase()).toBe('dusk'));
  send({ type: 'input', input: { k: 'begin' }, requestId: 31 });
  expect(phase()).toBe('night');
  send({ type: 'save' });
}, 300_000);

it('begins a night again from its dusk when the worker was lost in it, and passes it over at the third loss', async () => {
  await until(async () => expect((await loadPage(pageId))?.state.phase).toBe('night'));
  const night = (await loadPage(pageId))?.state.winterNight;
  await open(pageId);
  expect(of('frame').at(-1)?.frame).toMatchObject({ phase: 'night', winter: { night } });
  // Keep that page as the running one before each loss.
  const text = JSON.stringify(await loadPage(pageId));
  for (const lost of [1, 3]) {
    const info = (await listPages()).find((p) => p.id === pageId);
    if (!info) throw new Error('The saved page is gone.');
    await savePage([info], text);
    await open(pageId, lost);
    expect(of('frame').at(-1)?.frame).toMatchObject({
      phase: lost === 1 ? 'dusk' : 'dawn',
      winter: { night },
    });
    expect(of('returned')).toHaveLength(1);
  }
}, 300_000);

it('passes over the ticks sent while a season day was lived, and keeps the village after it', async () => {
  const info = (await listPages()).find((p) => p.id === pageId);
  const snap = await loadPage(pageId);
  if (!info || !snap) throw new Error('The saved page is gone.');
  const text = JSON.stringify(snap);
  const from = snap.state.minute;
  snap.state.phase = 'spring';
  await savePage([info], JSON.stringify(snap));
  await open(pageId);
  send({ type: 'speed', speed: 'seasons' });
  const sentAt = Date.now();
  // The first day ends after the eight-second autosave interval. Every other tick
  // was sent while it ran. Keep the real timers for IndexedDB and the wait below.
  const clock = vi.spyOn(Date, 'now').mockReturnValue(sentAt + 10_000);
  try {
    for (let i = 0; i < 40; i++) send({ type: 'tick', dtMs: 250, sentAt });
  } finally {
    clock.mockRestore();
  }
  send({ type: 'export', requestId: 50 });
  const now = of('exported').at(-1)?.data.endMinute ?? 0;
  expect(now).toBe(from + 1440);
  await until(async () => expect((await loadPage(pageId))?.state.minute).toBe(now));
  send({ type: 'hold', on: true });
  await savePage([info], text);
}, 300_000);

it('waits with the weeks to the thaw while a page is being read', async () => {
  const info = (await listPages()).find((p) => p.id === pageId);
  const snap = await loadPage(pageId);
  if (!info || !snap) throw new Error('The saved page is gone.');
  // As if this were the last dawn of the winter.
  snap.state.phase = 'dawn';
  snap.state.winterNight = snap.state.winter.nights;
  await savePage([info], JSON.stringify(snap));
  await open(pageId);
  send({ type: 'input', input: { k: 'toDusk' }, requestId: 40 });
  await until(() => expect(of('passing').length).toBeGreaterThan(0));
  send({ type: 'hold', on: true });
  const shown = of('passing').length;
  await new Promise((done) => setTimeout(done, 12_000));
  expect(of('passing')).toHaveLength(shown);
  send({ type: 'hold', on: false });
  await until(() => expect(of('passing').length).toBeGreaterThan(shown + 1));
  // A new village ends this winter, so nothing goes on after the test.
  replies.length = 0;
  send({ type: 'init', gen: 2, seed: SEED, scenarioVersion: WATCH_SCENARIO_VERSION });
  await settled();
}, 300_000);

it('drops a partial spring day on hold so the first resumed frame advances only one day', () => {
  const run = new WatchRun(SEED);
  run.state.phase = 'spring';
  const pacer = new Pacer();
  expect(pacer.tick(run, 100)).toBe(0);
  expect(pacer.rate(run)).toBe(7);
  pacer.held = true;
  expect(pacer.tick(run, 250)).toBe(0);
  pacer.held = false;
  expect(pacer.tick(run, 200)).toBe(1);
});

it('holds the night and a partly elapsed decision until resumed', async () => {
  await startWorker();
  send({ type: 'init', gen: 1, seed: SEED, scenarioVersion: WATCH_SCENARIO_VERSION });
  await settled();
  send({ type: 'input', input: { k: 'start' } });
  send({ type: 'input', input: { k: 'begin' } });
  send({ type: 'speed', speed: 'days' });
  const frame = () => of('frame').at(-1)?.frame;
  const start = frame()?.minute;
  send({ type: 'hold', on: true });
  ticks(40);
  send({ type: 'hold', on: false });
  expect(frame()?.minute).toBe(start);
  for (let i = 0; i < 200 && !frame()?.moment && phase() === 'night'; i++) ticks(1);
  expect(frame()?.moment).toBeTruthy();
  ticks(20);
  const minute = frame()?.minute;
  const seconds = frame()?.decisionSeconds;
  expect(seconds).toBeGreaterThan(1);
  const moment = frame()?.moment;
  if (!moment) throw new Error('Missing first decision');
  const inputs = [
    { k: 'bell' },
    { k: 'lantern', section: 'west' },
    { k: 'answer', id: moment.id, choice: 'let' },
  ] as const;
  let requestId = 2;
  const attempt = () => {
    for (const input of inputs) send({ type: 'input', input, requestId: ++requestId });
    send({ type: 'export', requestId: ++requestId });
    return of('exported')
      .at(-1)
      ?.data.inputs.slice(2)
      .map(({ i }) => i);
  };
  send({ type: 'hold', on: true });
  expect(attempt()).toEqual([]);
  expect(of('frame').at(-1)?.inputAck).toBe(5);
  ticks(500);
  expect(frame()).toMatchObject({ minute, decisionSeconds: seconds, rate: 0 });
  send({ type: 'hold', on: false });
  expect(frame()).toMatchObject({ minute, decisionSeconds: seconds });
  ticks(4);
  expect(frame()?.decisionSeconds).toBe(Number(seconds) - 1);
  expect(attempt()).toEqual(inputs);
  // The menu holds the clock while the player sets the next night.
  send({ type: 'hold', on: true });
  send({ type: 'input', input: { k: 'winter', winter: 'milder' } });
  expect(frame()?.winterSetting).toEqual({ active: 'hard', next: 'milder' });
}, 120_000);

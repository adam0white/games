import { afterEach, expect, it, vi } from 'vitest';
import { SCENARIO_VERSION } from '../colony/sim/game.ts';
import { VOICE_SCENARIO_VERSION } from '../voice/protocol.ts';
import { fetchBuild, hashState, type PlaytestFile, stableStringify } from './playtest.ts';

type Game = 'voice' | 'colony';
type Reply = {
  gen: number;
  type: string;
  message?: string;
  requestId?: number;
  file?: PlaytestFile;
  result?: { matches: boolean };
  run?: PlaytestFile;
  logs?: unknown[];
  playback?: { autoPause: boolean };
};
async function fresh(game: Game) {
  vi.resetModules();
  let receive: ((e: MessageEvent) => void) | undefined;
  const replies: Reply[] = [];
  vi.stubGlobal('addEventListener', (event: string, fn: typeof receive) => {
    if (event === 'message') receive = fn;
  });
  vi.stubGlobal('postMessage', (m: Reply) => replies.push(structuredClone(m)));
  if (game === 'voice') await import('../voice/worker.ts');
  else await import('../colony/worker.ts');
  const send = async (data: Record<string, unknown>) => {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    if (!receive) throw Error('The worker did not bind its message handler.');
    receive({ data: structuredClone(data) } as MessageEvent);
  };
  const expectReply = async (type: string, gen: number, requestId?: number) =>
    vi.waitFor(
      () => {
        const reply = replies.find(
          (r) =>
            r.gen === gen &&
            (r.type === type || r.type === 'error' || r.type === 'playtestError') &&
            (requestId === undefined || r.requestId === requestId),
        );
        expect(reply?.type, reply?.message).toBe(type);
        return reply as Reply;
      },
      { timeout: 15000 },
    );
  const download = async (gen: number, requestId: number, full = true) => {
    await send({ type: 'exportPlaytest', full, requestId });
    const published = (await expectReply('playtest', gen, requestId)).file;
    if (!published) throw Error('No file in export reply');
    // Match the JSON boundary of downloadJson, including any Maps or Sets.
    return JSON.parse(JSON.stringify(published)) as PlaytestFile;
  };
  return { send, expectReply, download, replies };
}

afterEach(() => vi.unstubAllGlobals());
it('keeps Well suggestion slowdown out of recorded runs and logs in both positions', async () => {
  const native = await fresh('colony');
  await native.send({ type: 'init', gen: 1, seed: 17, scenarioVersion: SCENARIO_VERSION, autoPause: false });
  await native.expectReply('frame', 1);
  await native.send({ type: 'resume' });
  await native.send({ type: 'tick', dtMs: 250 });
  await native.send({ type: 'pause' });
  async function record(on: boolean, requestId: number) {
    await native.send({ type: 'setAutoPause', on });
    await native.send({ type: 'telemetry', requestId });
    const { run, logs } = await native.expectReply('telemetry', 1, requestId);
    expect(native.replies.filter((m) => m.type === 'frame').at(-1)?.playback?.autoPause).toBe(on);
    expect(run?.game).toBe('colony');
    expect(run?.minute).toBeGreaterThan(0);
    expect(Array.isArray(logs)).toBe(true);
    const bytes = JSON.stringify({ run, logs });
    expect(/autoPause|slow[ -]?down|setAutoPause/i.test(bytes)).toBe(false);
    return bytes;
  }
  const off = await record(false, 10);
  expect((await record(true, 11)) === off).toBe(true);
  expect((await record(false, 12)) === off).toBe(true);
}, 30_000);
it.each(['voice', 'colony'] as const)(
  'round trips the %s worker’s actual download and refuses hash drift without replacing the running game',
  async (game) => {
    const native = await fresh(game);
    await native.send({
      type: 'init',
      gen: 1,
      seed: 17,
      scenarioVersion: game === 'voice' ? VOICE_SCENARIO_VERSION : SCENARIO_VERSION,
      autoPause: false,
    });
    await native.expectReply('frame', 1);
    if (game === 'voice') {
      await native.send({ type: 'begin' });
      await native.send({ type: 'pause' });
    } else {
      await native.send({ type: 'resume' });
      await native.send({ type: 'tick', dtMs: 250 });
      await native.send({ type: 'pause' });
    }
    const file = await native.download(1, 11);
    expect(file.snapshotEncoding).toBe('json');
    expect(hashState(file.snapshot)).toBe(file.hash);
    const compact = await native.download(1, 15, false);
    const reader = await fresh(game);
    await reader.send({ type: 'fileSession' });
    await reader.send({ type: 'loadPlaytest', gen: 2, text: JSON.stringify(file) });
    expect((await reader.expectReply('replayed', 2)).result?.matches).toBe(true);
    const repeated = await reader.download(2, 12);
    expect(stableStringify(repeated.snapshot) === stableStringify(file.snapshot)).toBe(true);
    expect(repeated.hash).toBe(file.hash);
    // Older Well downloads and browser copies used the compact reader projection.
    await reader.send({ type: 'loadPlaytest', gen: 3, text: JSON.stringify(compact) });
    expect((await reader.expectReply('replayed', 3)).result?.matches).toBe(true);
    const badSnapshot = {
      ...file,
      snapshot: { ...(file.snapshot as object), extra: 'not in the recording' },
    };
    await reader.send({ type: 'loadPlaytest', gen: 4, text: JSON.stringify(badSnapshot) });
    await reader.expectReply('playtestError', 4);
    expect((await reader.download(3, 16)).hash).toBe(file.hash);
    const debug = await fresh(game);
    await debug.send({
      type: 'init',
      gen: 3,
      seed: 19,
      scenarioVersion: game === 'voice' ? VOICE_SCENARIO_VERSION : SCENARIO_VERSION,
      autoPause: true,
    });
    await debug.expectReply('frame', 3);
    const before = await debug.download(3, 13);
    const hash = file.hash.replace(/^./, (c) => (c === '0' ? '1' : '0'));
    await debug.send({ type: 'loadPlaytest', gen: 4, text: JSON.stringify({ ...file, hash }) });
    await vi.waitFor(() => expect(debug.replies.some((r) => r.gen === 4)).toBe(true), { timeout: 15000 });
    expect(debug.replies.filter((r) => r.gen === 4).map((r) => r.type)).toEqual(['playtestError']);
    const after = await debug.download(3, 14);
    expect(JSON.stringify(before) === JSON.stringify(after)).toBe(true);
    await debug.send({ type: 'loadPlaytest', gen: 5, text: JSON.stringify(file) });
    expect((await debug.expectReply('replayed', 5)).result?.matches).toBe(true);
  },
  60_000,
);

it('records the Lab build separately from the framework home page and falls back offline', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ commit: 'lab-build' }))
    .mockRejectedValueOnce(Error('offline'));
  vi.stubGlobal('fetch', fetch);
  expect(await fetchBuild()).toBe('lab-build');
  expect(fetch).toHaveBeenCalledWith('/lab/release.json', { credentials: 'omit', cache: 'no-store' });
  expect(await fetchBuild()).toBe('dev');
});

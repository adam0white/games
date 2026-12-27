/** One synthetic driver control: definite local refusals leave smaller stages available. */
import { EventEmitter } from 'node:events';
import { readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  home: `${process.env.HOME ?? process.cwd()}/code/.lab-scratch/codex/wai-runner-test-${process.pid}`,
  refill: vi.fn(),
}));
vi.mock('node:os', () => ({ homedir: () => mocks.home }));
vi.mock('./lab-wai-reading.ts', () => ({
  runReadingAndVariants: vi.fn(),
  refillReading: mocks.refill,
}));
vi.mock('node:child_process', async (original) => ({
  ...(await original<typeof import('node:child_process')>()),
  spawn: () => {
    const child = Object.assign(new EventEmitter(), {
      stdout: new EventEmitter(),
      exitCode: null as number | null,
      kill: () => {
        child.exitCode = 0;
        child.emit('exit', 0);
        return true;
      },
    });
    queueMicrotask(() => child.stdout.emit('data', Buffer.from('{"port":19370,"driver_check":true}\n')));
    return child;
  },
}));

import { attemptDirectory, runDaily } from './lab-wai-play.ts';

const argv = [...process.argv];
afterEach(async () => {
  vi.useRealTimers();
  process.argv = [...argv];
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  await rm(mocks.home, { recursive: true, force: true });
});
it('continues to control and refill after a local refusal and claims the UTC day only once', async () => {
  process.argv = [...argv, '--scheduled'];
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ json: async () => ({ visible: 'A choice is available.' }) })),
  );
  vi.spyOn(console, 'log').mockImplementation(() => {});
  const infer = vi
    .fn()
    .mockRejectedValueOnce(new Error('STOP: daily neuron cap reached'))
    .mockResolvedValueOnce(
      JSON.stringify({
        op: { op: 'log', kind: 'stop', reason: 'FINISHED', reaction: 'I made one choice.' },
        report: 'Control report.',
      }),
    );
  const budget = { models: async () => ['@cf/qwen/qwen3-30b-a3b-fp8'], infer, summary: async () => ({}) };
  const now = new Date();
  const result = await runDaily(budget, now);
  expect(result.halted).toBe(false);
  expect(infer.mock.calls).toHaveLength(2);
  expect(infer.mock.calls[1]?.[5]).toBe('control');
  expect(mocks.refill).toHaveBeenCalledOnce();
  await expect(runDaily(budget, now)).rejects.toThrow('EEXIST');
  expect(infer.mock.calls).toHaveLength(2);
});

it('opens a labelled probe and records an empty stop as incomplete', async () => {
  process.argv = [...argv, '--probe=murmur', '--attempt=empty'];
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ json: async () => ({ visible: 'A choice is available.' }) })),
  );
  vi.spyOn(console, 'log').mockImplementation(() => {});
  const infer = vi.fn().mockResolvedValue(
    JSON.stringify({
      op: { op: 'log', kind: 'stop', reason: 'FINISHED', reaction: 'I made one choice.' },
      report: '  ',
    }),
  );
  const now = new Date();
  await runDaily(
    { models: async () => ['@cf/qwen/qwen3-30b-a3b-fp8'], infer, summary: async () => ({}) },
    now,
  );
  const receipt = JSON.parse(
    await readFile(join(attemptDirectory(now, 'empty'), '0-murmur-0', 'report.json'), 'utf8'),
  );
  expect(receipt.status).toBe('incomplete');
  expect(receipt.stop).not.toHaveProperty('report');
  expect(new URL(receipt.session.url).searchParams.getAll('labRunSource')).toEqual(['agent']);
  expect(infer).toHaveBeenCalledOnce();
});

function timedDriver(at: string) {
  vi.useFakeTimers({ toFake: ['Date'] });
  const now = new Date(at);
  vi.setSystemTime(now);
  process.argv = [...argv, '--probe=murmur', '--attempt=clock'];
  vi.spyOn(console, 'log').mockImplementation(() => {});
  const commands: { op: string; kind?: string; reason?: string }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: unknown, request: { body: string }) => {
      commands.push(JSON.parse(request.body));
      return { json: async () => ({ visible: 'A choice is available.' }) };
    }),
  );
  const infer = vi.fn();
  const run = async () => {
    const summary = await runDaily(
      { models: async () => ['@cf/qwen/qwen3-30b-a3b-fp8'], infer, summary: async () => ({}) },
      now,
    );
    const receipt = JSON.parse(
      await readFile(join(attemptDirectory(now, 'clock'), '0-murmur-0', 'report.json'), 'utf8'),
    );
    return { summary, receipt };
  };
  return { now, commands, infer, run };
}
const tap = JSON.stringify({ op: { op: 'tap', name: 'Play' } });
const report = JSON.stringify({
  op: { op: 'log', kind: 'stop', reason: 'FINISHED', reaction: 'Done.' },
  report: 'Only saw the title.',
});
it('admits only a final report after inference consumes the session time', async () => {
  const { now, commands, infer, run } = timedDriver('2026-11-07T12:00:00Z');
  infer
    .mockImplementationOnce(async () => {
      vi.setSystemTime(now.getTime() + 25 * 60_000);
      return tap;
    })
    .mockResolvedValueOnce(tap)
    .mockResolvedValueOnce(report);
  const { receipt } = await run();
  expect(commands.map((m) => m.op)).toEqual(['open', 'log']);
  expect(commands[1]).toMatchObject({ kind: 'stop', reason: 'BUDGET' });
  expect(receipt.status).toBe('model-report');
  expect(receipt.stop.report).toBe('Only saw the title.');
});

it('refuses even a late stop report beyond the closing deadline', async () => {
  const { now, commands, infer, run } = timedDriver('2026-11-07T12:00:00Z');
  infer.mockImplementationOnce(async () => {
    vi.setSystemTime(now.getTime() + 27 * 60_000);
    return report;
  });
  const { receipt } = await run();
  expect(commands.map((m) => m.op)).toEqual(['open', 'log']);
  expect(receipt.stop).toBeNull();
  expect(receipt.status).toBe('incomplete');
});

it('halts the real runner at UTC midnight even during a model call', async () => {
  const { commands, infer, run } = timedDriver('2026-11-07T23:59:00Z');
  infer.mockImplementationOnce(async () => {
    vi.setSystemTime(new Date('2026-11-08T00:00:00Z'));
    return tap;
  });
  const { summary, receipt } = await run();
  expect(summary.halted).toBe(true);
  expect(infer).toHaveBeenCalledOnce();
  expect(commands.map((m) => m.op)).toEqual(['open', 'log']);
  expect(receipt.status).toBe('incomplete');
  expect(receipt.failure).toContain('UTC day ended');
});

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import { expect, it } from 'vitest';

const base = resolve(import.meta.dirname, '../apps/site/public/lab/island');
const viewer = runInNewContext(
  `${readFileSync(resolve(base, 'viewer.js'), 'utf8')}; globalThis.IslandReplay`,
) as {
  validateRecording: (recording: unknown) => unknown;
  readRecordings<T>(
    entries: T[],
    read: (entry: T) => Promise<unknown>,
  ): Promise<{ loaded: unknown[]; skipped: string }>;
};
const index = JSON.parse(readFileSync(resolve(base, 'runs/index.json'), 'utf8')) as { file: string }[];
const current = () => JSON.parse(readFileSync(resolve(base, 'runs/hf417-1.json'), 'utf8'));

it.each(index.map((entry) => entry.file))('loads the actual indexed recording %s', (file) => {
  const recording = JSON.parse(readFileSync(resolve(base, 'runs', file), 'utf8'));
  expect(viewer.validateRecording(recording)).toBe(recording);
});

it.each([-1, Number.NaN, Number.POSITIVE_INFINITY])('refuses invalid goal time %s', (minute) => {
  const recording = current();
  const frame = recording.frames.find((item: { inner?: { goals?: unknown[] } }) => item.inner?.goals?.length);
  if (!frame) throw new Error('Current recording has no actual goal');
  frame.inner.goals[0].minute = minute;
  expect(() => viewer.validateRecording(recording)).toThrow('island-recording@1 contract');
});

it('still requires integer frame steps and map cells', () => {
  for (const field of ['step', 'cell']) {
    const recording = current();
    if (field === 'step') recording.frames[0].s = 0.5;
    else recording.frames[0].me.x = 0.5;
    expect(() => viewer.validateRecording(recording)).toThrow('island-recording@1 contract');
  }
});

it('keeps valid files in index order if another recording fails to download or validate', async () => {
  const first = current(),
    last = current();
  const { loaded, skipped } = await viewer.readRecordings(
    ['one', 'missing', 'broken', 'last'],
    async (name) => {
      if (name === 'missing') throw Error('HTTP 404.');
      if (name === 'broken') return {};
      if (name === 'one') await new Promise((resolve) => setTimeout(resolve, 1));
      return name === 'one' ? first : last;
    },
  );
  expect(loaded).toHaveLength(2);
  expect(loaded[0]).toBe(first);
  expect(loaded[1]).toBe(last);
  expect(skipped).toContain('Skipped 2. missing: HTTP 404.');
});

it('identifies an unreadable local file and refuses an all-bad selection before replacement', async () => {
  const good = current();
  const files = [
    { name: 'broken.json', data: null },
    { name: 'good.json', data: good },
  ];
  const { loaded, skipped } = await viewer.readRecordings(files, async (file) => file.data);
  expect(skipped).toContain('broken.json');
  expect(loaded[0]).toBe(good);
  await expect(viewer.readRecordings(files.slice(0, 1), async (file) => file.data)).rejects.toThrow(
    'broken.json',
  );
  await expect(viewer.readRecordings([], async () => null)).resolves.toEqual({ loaded: [], skipped: '' });
});

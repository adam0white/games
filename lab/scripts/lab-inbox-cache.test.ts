import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  type LegacyEntry,
  previewInbox,
  receiptWindow,
  receiveLegacy,
  refreshDays,
  WindowClosed,
} from './lab-inbox-cache.ts';

const day = '2026-12-25';
const entry: LegacyEntry = {
  id: 'synthetic',
  hour: `${day}T12`,
  key: `runs/${day}/synthetic.json.gz`,
  game: 'pass',
};
const value = { v: 1, game: entry.game, run: { moves: [1, 3] }, note: 'do not print this' };
const download = (_key: string, file: string) => writeFileSync(file, gzipSync(JSON.stringify(value)));
let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'inbox-cache-'));
  for (const name of ['runs', 'replay', 'gz', 'linked']) mkdirSync(join(dir, name));
  writeFileSync(join(dir, 'index.json'), JSON.stringify({ runs: [entry] }));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

it('reserves half the window for payloads and rotates past slow and failed receipt days', () => {
  const days = [day, '2026-12-24', '2026-12-23', '2026-12-22'];
  const window = receiptWindow(100, 65_100);
  expect(window).toEqual({ legacy: 9850, manifest: 19600, days: 32600 });
  const attempts: string[] = [];
  for (let i = 0; i < 4; i++) {
    let now = window.manifest;
    const report = refreshDays(
      dir,
      days,
      window.days,
      (stamp, deadline) => {
        attempts.push(stamp);
        expect(deadline).toBe(stamp === day ? 26100 : 32600);
        now = deadline;
        if (stamp === days[1]) throw new Error('offline');
      },
      () => now,
    );
    expect(report).toEqual({ failures: Number(i % 3 === 0), deferred: 2 });
    expect(65100 - now).toBeGreaterThanOrEqual(32500);
  }
  expect(attempts).toEqual([day, days[1], day, days[2], day, days[3], day, days[1]]);
  // The cursor may name a day that just left the manifest.
  const afterChange: string[] = [];
  refreshDays(
    dir,
    [day, ...days.slice(2)],
    1000,
    (d) => afterChange.push(d),
    () => 0,
  );
  expect(afterChange).toEqual([day, days[2], days[3]]);
  expect(
    refreshDays(
      dir,
      days,
      0,
      () => {
        throw new Error('unreachable');
      },
      () => 0,
    ),
  ).toEqual({
    failures: 0,
    deferred: 4,
  });
});

it('repairs an interrupted replay and a stale replay from a validated envelope alone', () => {
  const path = join(dir, 'runs/synthetic.json');
  const replay = join(dir, 'replay/synthetic.json');
  const offline = vi.fn(() => {
    throw Error('offline');
  });
  mkdirSync(replay);
  expect(() => receiveLegacy(dir, entry, download)).toThrow();
  expect(JSON.parse(readFileSync(path, 'utf8'))).toEqual(value);
  expect(previewInbox(dir).days[0]).toEqual({ day, cached: 0, failed: 1, pending: 0 });
  rmSync(join(dir, 'gz/synthetic.json.gz'));
  rmSync(replay, { recursive: true });
  expect(receiveLegacy(dir, entry, offline)).toEqual({ value, fresh: false });
  expect(JSON.parse(readFileSync(replay, 'utf8'))).toEqual(value.run);
  expect(previewInbox(dir).days[0]).toEqual({ day, cached: 1, failed: 0, pending: 0 });
  writeFileSync(replay, '{}');
  expect(previewInbox(dir).days[0]?.failed).toBe(1);
  receiveLegacy(dir, entry, offline);
  expect(JSON.parse(readFileSync(replay, 'utf8'))).toEqual(value.run);
  expect(offline).not.toHaveBeenCalled();
  expect(readdirSync(join(dir, 'runs'))).toEqual(['synthetic.json']);
});

it('keeps partial and invalid submissions unpublished and retries from valid compressed bytes', () => {
  const submit = (bytes: Buffer) => () =>
    receiveLegacy(dir, entry, (_key, file) => writeFileSync(file, bytes));
  for (const body of [
    null,
    { ...value, v: 2 },
    { ...value, game: 'other' },
    { ...value, run: false },
    { ...value, build: { commit: 4 } },
    { ...value, note: {} },
    { ...value, run: { huge: 'x'.repeat(4 * 1024 * 1024) } },
  ])
    expect(submit(gzipSync(JSON.stringify(body)))).toThrow();
  expect(submit(Buffer.from('partial'))).toThrow();
  expect(readdirSync(join(dir, 'runs'))).toEqual(['synthetic.json.failed']);
  expect(readdirSync(join(dir, 'replay'))).toEqual([]);
  download(entry.key, join(dir, 'gz/synthetic.json.gz'));
  const fetch = vi.fn();
  expect(receiveLegacy(dir, entry, fetch)).toEqual({ value, fresh: true });
  expect(fetch).not.toHaveBeenCalled();
  expect(readdirSync(join(dir, 'runs'))).toEqual(['synthetic.json']);
});

it('counts only local records, deduplicates and never treats deferred work as a failure', () => {
  const missing = join(dir, 'absent');
  expect(previewInbox(missing)).toEqual({ days: [], invalidReceipts: 0 });
  expect(existsSync(missing)).toBe(false);
  const unsafe = { ...entry, id: '../other' };
  expect(() => receiveLegacy(dir, unsafe, download)).toThrow(/receipt/);
  expect(() =>
    receiveLegacy(dir, entry, () => {
      throw new WindowClosed();
    }),
  ).toThrow(WindowClosed);
  writeFileSync(join(dir, 'index.json'), JSON.stringify({ runs: [entry, null, unsafe, entry] }));
  writeFileSync(join(dir, `linked-index-${day}.json`), 'partial');
  const expected = { days: [{ day, cached: 0, failed: 0, pending: 1 }], invalidReceipts: 3 };
  expect(previewInbox(dir)).toEqual(expected);
  expect(previewInbox(dir, 'pass')).toEqual(expected);
  expect(previewInbox(dir, 'fox').days).toEqual([]);
  expect(previewInbox(dir, undefined, '2026-12-26').days).toEqual([]);
  expect(readdirSync(join(dir, 'runs'))).toEqual([]);
});

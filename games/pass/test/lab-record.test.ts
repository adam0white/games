/** What leaves the device. The saved copy is megabytes and must never be part of it. */
import { readdirSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { expect, it } from 'vitest';
import {
  boardDefaults,
  copyKitchen,
  type GameState,
  newGame,
  queueInput,
  replay,
  step,
} from '../src/sim/kitchen.ts';
import { labRecord } from '../src/ui/lab-record.ts';

const size = (value: unknown) => Buffer.byteLength(JSON.stringify(value));
const copySize = (s: GameState) => {
  let bytes = 0;
  JSON.stringify(copyKitchen(s), (_key, value) => {
    if (typeof value === 'string') bytes += value.length;
    else if (ArrayBuffer.isView(value)) {
      bytes += value.byteLength;
      return undefined;
    }
    return value;
  });
  return bytes;
};

it('sends the inputs, a summary and the version, and they are enough to play the run again', () => {
  const s = newGame(42, 'pass@20');
  queueInput(s, { kind: 'board', rows: boardDefaults(s) });
  queueInput(s, { kind: 'open' });
  while (s.phase === 'service') step(s);
  const sent = labRecord(s, '4.17.0');
  const upload = JSON.stringify(sent);
  expect(Object.keys(sent).sort()).toEqual(
    ['framework', 'game', 'inputs', 'minute', 'plainNarration', 'seed', 'summary'].filter((k) => k in sent),
  );
  expect(upload).not.toMatch(/"(state|people|copy|body|archive|journal|hf4|envelope|host|said)"/u);
  expect(size(sent)).toBeLessThan(10_000);
  expect(copySize(s)).toBeGreaterThan(50 * size(sent));
  const again = replay(sent.seed, JSON.parse(upload).inputs, sent.minute, 'pass@20');
  expect(labRecord(again, '4.17.0')).toEqual(sent);
  // Eighteen nights with a press every other minute is far more than anyone plays.
  const long = {
    ...s,
    inputs: Array.from({ length: 18 * 150 }, (_, i) => ({
      kind: 'ask' as const,
      at: 1000 + i,
      cook: 'selim',
      verb: 'grill' as const,
      insist: true,
    })),
    reports: Array.from({ length: 18 }, () => s.reports[0]),
  } as GameState;
  expect(gzipSync(JSON.stringify(labRecord(long, '4.17.0'))).byteLength).toBeLessThan(40_000);
}, 300_000);

it('hands the lab nothing but that record', () => {
  const ui = new URL('../src/ui/', import.meta.url);
  const source = readdirSync(ui)
    .filter((name) => name.endsWith('.ts'))
    .map((name) => readFileSync(new URL(name, ui), 'utf8'))
    .join('\n');
  expect(source).not.toMatch(/captureSave|lab\.sendRun|sendEnvelopeText|openSendDialog/u);
  expect(source.match(/trackRun\(/gu)).toHaveLength(1);
  expect(source).toContain('trackRun(recorded,');
  for (const given of source.matchAll(/getRun: \(\) => ([^,\n]+),/gu)) expect(given[1]).toBe('cast.record()');
});

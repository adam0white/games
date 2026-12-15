import { gzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import {
  fingerprint,
  GAME_VERSION,
  newGame,
  openMoment,
  optionsOf,
  queueInput,
  runToCard,
} from '../src/sim/game.ts';
import type { GameState } from '../src/sim/types.ts';
import { momentRecords, recordsCache } from '../src/ui/journal.ts';
import { labRun } from '../src/ui/lab-run.ts';
import { packWeek, readLog, unpackWeek, type WeekLog, weekLog } from '../src/ui/week-save.ts';

// These play whole days, so every limit allows for a machine several times slower than a desktop.
const SLOW = 180_000;

/** The first choice in her own voice on one card, silence on the next. */
function play(s: GameState, until: (s: GameState) => boolean) {
  for (let turn = 0; !until(s); turn++) {
    if (turn > 200) throw Error('The week did not get there.');
    if (s.phase === 'evening') queueInput(s, { kind: 'next' });
    runToCard(s);
    const moment = openMoment(s);
    if (!moment) continue;
    const option = optionsOf(s, moment).find((o) => o.id !== moment.pull.to)?.id;
    queueInput(s, option && turn % 2 ? { kind: 'say', option, insist: turn % 3 === 0 } : { kind: 'quiet' });
  }
}
/** What the browser's two stores give back. */
const stored = (s: GameState) => JSON.parse(JSON.stringify(weekLog(s, 'one', 0.25))) as WeekLog;

let monday: { s: GameState; packed: Uint8Array<ArrayBuffer>; log: WeekLog };
beforeAll(async () => {
  const s = newGame(17);
  play(s, (s) => s.phase === 'evening');
  monday = { s, packed: await packWeek(s), log: stored(s) };
}, SLOW);

it(
  'opens a week exactly as it was left, with the choices made after its copy',
  async () => {
    const opened = await unpackWeek(monday.packed, monday.log);
    if (!opened) throw Error('The copy was refused.');
    expect(fingerprint(opened)).toBe(fingerprint(monday.s));
    // Four more answers reach only the log. The page then closes between two cards.
    const later = await unpackWeek(monday.packed, monday.log);
    if (!later) throw Error('The copy was refused.');
    const more = later.inputs.length + 5;
    play(later, (s) => s.inputs.length >= more);
    const again = await unpackWeek(monday.packed, stored(later));
    if (!again) throw Error('The copy was refused.');
    expect(fingerprint(again)).toBe(fingerprint(later));
    // The journal carries on from the saved records. It replays nothing.
    const cache = recordsCache();
    expect(cache.get(again)).toEqual(momentRecords(later));
    expect(cache.rebuilds()).toBe(0);
    play(again, (s) => s.day === 3);
    play(later, (s) => s.day === 3);
    expect(fingerprint(again)).toBe(fingerprint(later));
  },
  SLOW,
);

it(
  'refuses a copy that is damaged, or that belongs to other choices',
  async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { packed, log } = monday;
    const other = structuredClone(log);
    const first = other.inputs[0];
    if (!first) throw Error('Monday has no answer.');
    first.at += 1;
    expect(await unpackWeek(packed, other)).toBeNull();
    expect(await unpackWeek(packed, { ...log, seed: 18 })).toBeNull();
    expect(await unpackWeek(packed, { ...log, inputs: log.inputs.slice(0, 2) })).toBeNull();
    expect(await unpackWeek(packed.slice(0, packed.length / 2), log)).toBeNull();
    const { gunzipSync } = await import('node:zlib');
    const copy = JSON.parse(gunzipSync(packed).toString()) as {
      run: { hash?: string } & Record<string, unknown>;
    };
    const { body } = copy.run as { body: string };
    const spoiled = body.replace('dilan', 'dilam');
    expect(spoiled).not.toBe(body);
    const changed = new Uint8Array(
      gzipSync(JSON.stringify({ ...copy, run: { ...copy.run, body: spoiled } })),
    );
    expect(await unpackWeek(changed, log)).toBeNull();
    vi.restoreAllMocks();
  },
  SLOW,
);

it('reads no log but its own, and opens nothing to decide', () => {
  const { log } = monday;
  expect(readLog(JSON.stringify(log))).toEqual(log);
  for (const raw of [
    null,
    'null',
    '[]',
    '{broken',
    JSON.stringify({ version: '0.9.0', seed: 17, inputs: [] }),
    JSON.stringify({ format: 'murmur-replay-save/1', host: { version: '0.11.0' } }),
    JSON.stringify({ format: 'murmur-notebook/1', encoding: 'gzip-base64', data: 'AAAA' }),
    JSON.stringify({ ...log, version: '0.11.0' }),
    JSON.stringify({ ...log, inputs: undefined }),
  ])
    expect(readLog(raw), String(raw).slice(0, 60)).toBeNull();
});

describe('what the lab is sent', () => {
  const size = (s: GameState) => gzipSync(JSON.stringify(labRun(s))).length;
  it(
    'stays a few kilobytes to the end of the week, and never holds the saved copy',
    async () => {
      const s = newGame(17);
      play(s, (s) => s.phase === 'evening');
      const first = size(s);
      play(s, (s) => s.phase === 'end');
      const last = size(s);
      console.info(`lab upload, compressed: ${first} bytes on Monday evening, ${last} on Saturday`);
      expect(first).toBeLessThan(1_500);
      expect(last).toBeLessThan(4_000);
      expect((await packWeek(s)).length).toBeGreaterThan(100 * last);
      expect(Object.keys(labRun(s)).sort()).toEqual(['game', 'inputs', 'seed', 'summary', 'version']);
      expect(labRun(s)).toMatchObject({ version: GAME_VERSION, summary: { day: 6, phase: 'end' } });
    },
    SLOW,
  );
});

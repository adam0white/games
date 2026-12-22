import { gunzipSync, gzipSync } from 'node:zlib';
import { hasFullHistory } from '@adam0white/human-framework';
import { beforeAll, expect, it, vi } from 'vitest';
import { createCastSource } from '../src/sim/cast-source.ts';
import { LABEL, promiseReview } from '../src/sim/dilan-content.ts';
import {
  cloneState,
  fingerprint,
  GAME_VERSION,
  newGame,
  openMoment,
  optionsOf,
  queueInput,
  restoreState,
  runToCard,
} from '../src/sim/game.ts';
import type { GameState } from '../src/sim/types.ts';
import { weekMark, wholeWeek } from '../src/ui/cast-chapter.ts';
import { momentRecords, recordsCache } from '../src/ui/journal.ts';
import { labRun } from '../src/ui/lab-run.ts';
import { recapEvents } from '../src/ui/recap.ts';
import { openWeekFile, weekFile } from '../src/ui/week-file.ts';
import {
  openWeek,
  packWeek,
  readLog,
  storeCopy,
  unpackWeek,
  type WeekLog,
  weekLog,
} from '../src/ui/week-save.ts';
import { memoryDb } from './memory-db.ts';

// These play whole days, so every limit allows for a machine several times slower than a desktop.
const SLOW = 180_000;

/** The first choice in her own voice on one card, silence on the next. */
function play(s: GameState, until: (s: GameState) => boolean) {
  for (let turn = 0; !until(s); turn++) {
    if (turn > 600) throw Error('The week did not get there.');
    if (s.phase !== 'day') queueInput(s, { kind: 'next' });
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
    expect(weekMark(opened)).toBe(weekMark(monday.s));
    // Four more answers reach only the log. The page then closes between two cards.
    const later = await unpackWeek(monday.packed, monday.log);
    if (!later) throw Error('The copy was refused.');
    const more = later.inputs.length + 5;
    play(later, (s) => s.inputs.length >= more);
    const again = await unpackWeek(monday.packed, stored(later));
    if (!again) throw Error('The copy was refused.');
    expect(weekMark(again)).toBe(weekMark(later));
    // The journal carries on from the saved records. It replays nothing.
    const cache = recordsCache();
    expect(cache.get(again)).toEqual(momentRecords(later));
    expect(cache.rebuilds()).toBe(0);
    play(again, (s) => s.day === 3);
    play(later, (s) => s.day === 3);
    expect(weekMark(again)).toBe(weekMark(later));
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

/** Saved and opened again: from here on it has no past of its own. */
async function reopened(s: GameState): Promise<GameState> {
  const opened = await unpackWeek(await packWeek(s), stored(s));
  if (!opened) throw Error('The copy was refused.');
  return opened;
}

it(
  'goes on from saved copies as the unbroken story does, into the second week',
  async () => {
    const whole = newGame(17);
    let saved = newGame(17);
    const uploads: number[] = [];
    const copies: number[] = [];
    for (const day of [1, 3, 6, 8]) {
      const there = (s: GameState) => s.day === day && s.phase !== 'day';
      play(whole, there);
      play(saved, there);
      expect(weekMark(saved)).toBe(weekMark(whole));
      // The evening page, her promises and the story so far read the whole past, not only what the copy kept.
      expect(saved.pages).toEqual(whole.pages);
      expect(saved.final).toEqual(whole.final);
      expect(recapEvents(saved)).toEqual(recapEvents(whole));
      if (whole.phase === 'end') {
        // Saturday's checkpoint sends people on to other games. After a Resume it needs the same complete week.
        const complete = await wholeWeek(saved);
        expect(hasFullHistory(saved.hf.run)).toBe(false);
        expect(fingerprint(complete)).toBe(fingerprint(whole));
        const { transfer } = await createCastSource(complete, 'aylin');
        expect(transfer).toEqual((await createCastSource(whole, 'aylin')).transfer);
      }
      copies.push((await packWeek(whole)).length);
      uploads.push(gzipSync(JSON.stringify(labRun(whole))).length);
      saved = await reopened(saved);
      expect(hasFullHistory(saved.hf.run)).toBe(false);
      expect(recapEvents(saved)).toEqual(recapEvents(whole));
    }
    console.info(`compressed bytes: copies ${copies.join(', ')}; lab uploads ${uploads.join(', ')}`);
    expect(Math.max(...copies)).toBeLessThan(700_000);
    // The lab gets a few kilobytes at most, and never the copy.
    expect(uploads[0]).toBeLessThan(1_500);
    expect(uploads[2]).toBeLessThan(4_000);
    expect(copies[2]).toBeGreaterThan(50 * (uploads[2] ?? 0));
    expect(Object.keys(labRun(whole)).sort()).toEqual(['game', 'inputs', 'seed', 'summary', 'version']);
    expect(labRun(whole)).toMatchObject({ version: GAME_VERSION, summary: { day: 8 } });
  },
  4 * SLOW,
);

it(
  'notes what she did as the complete archive has it',
  () => {
    const { activity } = monday.s.hf;
    expect(activity.done.length).toBeGreaterThan(5);
    expect(restoreState(structuredClone(cloneState(monday.s))).hf.activity).toEqual(activity);
  },
  SLOW,
);

it('has a sentence in her notebook for every promise she can make', () => {
  for (const label of [...Object.values(LABEL), 'my board practice with Ece', 'my word to Ece']) {
    expect(promiseReview([label], [], false), label).toMatch(/^Today I .+\.$/);
    expect(promiseReview([], [label], false), label).toMatch(/^I didn’t .+\./);
    expect(promiseReview([label], [], false)).not.toContain(label);
  }
  expect(promiseReview(['my swim'], [], false)).toBe('Today I kept my swim.');
});

it(
  'never gives an opened copy out as the complete week: a file holds the inputs and is checked by playing them',
  async () => {
    const s = await reopened(monday.s);
    expect(() => cloneState(s)).toThrow('without its past');
    const complete = await wholeWeek(s);
    expect(hasFullHistory(complete.hf.run)).toBe(true);
    expect(fingerprint(complete)).toBe(fingerprint(monday.s));

    const file = JSON.parse(JSON.stringify(await weekFile(s)));
    expect(JSON.stringify(file).length).toBeLessThan(4_000);
    const loaded = await openWeekFile(file);
    expect(loaded.same).toBe(true);
    expect(fingerprint(loaded.s)).toBe(fingerprint(monday.s));
    const said = file.inputs.find((input: { kind: string }) => input.kind === 'say');
    said.insist = !said.insist;
    expect((await openWeekFile(file)).same).toBe(false);
    // A week that its inputs do not lead to is refused a complete archive.
    s.stats.insisted += 1;
    await expect(wholeWeek(s)).rejects.toThrow('a different week');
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

it('rebuilds the 0.15 log when migration stopped before replacing the 0.14 copy', async () => {
  vi.stubGlobal('indexedDB', memoryDb());
  try {
    const start = newGame(17, '0.15.0');
    runToCard(start);
    expect(start.card?.moment).toBe('alarm-1');
    // Use the old edition stamp on the otherwise compatible Monday copy and log.
    const old = { ...start, version: '0.14.0' };
    const copy = JSON.parse(gunzipSync(await packWeek(start)).toString());
    copy.host.version = old.version;
    await storeCopy('one', new Uint8Array(gzipSync(JSON.stringify(copy))));
    const migrated = await openWeek(stored(old), () => {});
    if (!migrated) throw Error('Migration failed.');
    expect(migrated.version).toBe('0.15.0');
    queueInput(migrated, { kind: 'quiet' });
    const log = stored(migrated);
    expect(log.inputs).toHaveLength(1);
    // Close after the synchronous log write. IndexedDB still holds the old copy.
    const resumed = await openWeek(log, () => {});
    expect(resumed?.version).toBe('0.15.0');
    expect(resumed?.inputs).toEqual(log.inputs);
    expect(resumed?.answer).toEqual(migrated.answer);
    expect(await openWeek({ ...log, guests: true }, () => {})).toBeNull();
  } finally {
    vi.unstubAllGlobals();
  }
});

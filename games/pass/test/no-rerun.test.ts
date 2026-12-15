/**
 * The plan page once executed the whole run again on every press, so it froze for longer each night.
 * These tests count the engine's work instead of timing it: the count is the same on any machine.
 */
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { beforeEach, expect, it, vi } from 'vitest';

const ran = vi.hoisted(() => ({ steps: 0, restores: 0 }));
vi.mock('@adam0white/human-framework', async (load) => {
  const real = await load<typeof import('@adam0white/human-framework')>();
  return {
    ...real,
    step: ((...args: Parameters<typeof real.step>) => {
      ran.steps += 1;
      return real.step(...args);
    }) as typeof real.step,
    restoreRun: ((...args: Parameters<typeof real.restoreRun>) => {
      ran.restores += 1;
      return real.restoreRun(...args);
    }) as typeof real.restoreRun,
    restoreRunJournal: ((...args: Parameters<typeof real.restoreRunJournal>) => {
      ran.restores += 1;
      return real.restoreRunJournal(...args);
    }) as typeof real.restoreRunJournal,
    replay: ((...args: Parameters<typeof real.replay>) => {
      ran.restores += 1;
      return real.replay(...args);
    }) as typeof real.replay,
  };
});

import { communityRun } from '../src/sim/hf4-person.ts';
import {
  boardDefaults,
  fingerprint,
  forkState,
  newGame,
  openAt,
  queueInput,
  queueInputSlices,
  restoreJournalStateSlices,
  step,
} from '../src/sim/kitchen.ts';
import { boardReplies, boardRepliesReady } from '../src/ui/board.ts';
import { openingTill, rememberOpeningTill } from '../src/ui/till.ts';
import { inPieces } from '../src/ui/working.ts';

beforeEach(() => {
  ran.steps = 0;
  ran.restores = 0;
});

it('drawing the plan page again asks the engine for nothing', () => {
  const s = newGame(42, 'pass@20');
  ran.steps = 0;
  const first = boardReplies(s);
  expect(ran.restores).toBe(0);
  expect(boardRepliesReady(s)).toBe(true);
  const once = ran.steps;
  for (let press = 0; press < 20; press += 1) expect(boardReplies(s)).toEqual(first);
  expect(ran).toEqual({ steps: once, restores: 0 });
});

it('a question about a new plan is answered without running the past again', () => {
  const s = newGame(42, 'pass@20');
  boardReplies(s);
  ran.steps = 0;
  const pauses = [...queueInputSlices(s, { kind: 'board', rows: boardDefaults(s) })];
  expect(pauses.some((pause) => typeof pause === 'object')).toBe(true);
  expect(boardReplies(s)).toEqual(s.board?.rows);
  expect(ran.restores).toBe(0);
  // A handful of steps for each cook asked. The first morning alone takes several hundred.
  expect(ran.steps).toBeLessThan(100);
});

it('a copy of the kitchen matches it and leaves it alone', () => {
  const s = newGame(42, 'pass@20');
  const before = fingerprint(s);
  const copy = forkState(s);
  expect(fingerprint(copy)).toBe(before);
  queueInput(copy, { kind: 'board', rows: boardDefaults(copy) });
  expect(fingerprint(copy)).not.toBe(before);
  expect(fingerprint(s)).toBe(before);
});

it('the till bar keeps the till the doors opened with, and the page never replays to find it', () => {
  const s = newGame(42, 'pass@20');
  const till = s.till;
  expect(openingTill(s)).toEqual({ night: 1, till });
  queueInput(s, { kind: 'board', rows: boardDefaults(s) });
  queueInput(s, { kind: 'open' });
  while (s.minute < openAt(1)) step(s);
  s.till += 500;
  expect(openingTill(s)).toEqual({ night: 1, till });
  const reopened = { ...s };
  rememberOpeningTill(reopened, { night: 1, till });
  expect(openingTill(reopened)).toEqual({ night: 1, till });
  expect(ran.restores).toBe(0);
  const page = readFileSync(new URL('../src/ui/app.ts', import.meta.url), 'utf8');
  expect(page).not.toMatch(/(?<![\w.])(replay|replayExport|restoreState|restoreJournalState)\(/);
});

it('long work lets the page draw and listen between its pieces', async () => {
  let turns = 0;
  const ticking = setInterval(() => {
    turns += 1;
  }, 1);
  const shown: unknown[] = [];
  const result = await inPieces(
    (function* () {
      for (let minute = 1; minute <= 8; minute += 1) {
        const until = performance.now() + 30;
        while (performance.now() < until);
        yield minute;
      }
      return 'done';
    })(),
    (pause) => shown.push(pause),
  );
  clearInterval(ticking);
  expect(result).toBe('done');
  expect(shown).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  expect(turns).toBeGreaterThanOrEqual(7);
});

it('reopening in pieces gives the kitchen that was saved', () => {
  const s = newGame(42, 'pass@20');
  queueInput(s, { kind: 'board', rows: boardDefaults(s) });
  queueInput(s, { kind: 'open' });
  for (let minute = 0; minute < 30; minute += 1) step(s);
  const run = communityRun(s.chef);
  const pauses: unknown[] = [];
  const { opening, chunk, head } = run.journal();
  if (!opening || !chunk) throw new Error('A first export holds the whole run.');
  const work = restoreJournalStateSlices(structuredClone(s), run.journalHost(), {
    opening,
    chunks: [chunk],
    head,
  });
  for (;;) {
    const piece = work.next();
    if (piece.done) {
      // The same values; the engine may list an object's keys in another order after a reopening.
      expect(isDeepStrictEqual(JSON.parse(fingerprint(piece.value.state)), JSON.parse(fingerprint(s)))).toBe(
        true,
      );
      break;
    }
    pauses.push(piece.value);
  }
  expect(pauses.length).toBeGreaterThan(20);
});

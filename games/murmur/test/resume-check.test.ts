import { canonicalPersona } from '@adam0white/lab-client';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';

const calls = vi.hoisted(() => ({ replay: 0, restore: 0 }));
vi.mock('../src/sim/game.ts', async (original) => {
  const game = await original<typeof import('../src/sim/game.ts')>();
  return {
    ...game,
    replay: (...args: Parameters<typeof game.replay>) => {
      calls.replay += 1;
      return game.replay(...args);
    },
    restoreState: (...args: Parameters<typeof game.restoreState>) => {
      calls.restore += 1;
      return game.restoreState(...args);
    },
  };
});

import { cloneState, newGame, openMoment, optionsOf, queueInput, runToCard, step } from '../src/sim/game.ts';
import type { GameState, GameStateSnapshot } from '../src/sim/types.ts';
import { rebuildSnapshot, validateCanonicalRun } from '../src/ui/cast-chapter.ts';
import { momentRecords, recordsCache } from '../src/ui/journal.ts';

// These play the rules, so every limit allows for a machine several times slower than a desktop.
const SLOW = 180_000;

/** Suggestions, holds, silence and a card that runs out, in turn. */
function playOn(s: GameState, cards: number): void {
  for (let i = 0; i < cards && s.phase !== 'end'; i++) {
    if (s.phase === 'evening') queueInput(s, { kind: 'next' });
    runToCard(s);
    const moment = openMoment(s);
    if (!s.card || !moment) continue;
    const option = optionsOf(s, moment)[0]?.id ?? '';
    if (i % 4 === 1) queueInput(s, { kind: 'quiet' });
    else if (i % 4 === 2) {
      const closes = s.card.closesAt;
      while (s.card && s.minute <= closes) step(s);
    } else queueInput(s, { kind: 'say', option, insist: i % 4 === 3 });
  }
}
function played(seed: number, cards: number): GameState {
  const s = newGame(seed);
  playOn(s, cards);
  return s;
}
/** What comes back from the browser's storage. */
const stored = (s: GameState) => JSON.parse(JSON.stringify(cloneState(s))) as GameStateSnapshot;
const plain = (value: unknown) => JSON.parse(JSON.stringify(value));

let monday: GameStateSnapshot;
let otherWeek: GameStateSnapshot;
beforeAll(() => {
  monday = stored(played(17, 4));
  otherWeek = stored(played(18, 4));
}, SLOW);
beforeEach(() => {
  calls.replay = 0;
  calls.restore = 0;
});

it(
  'opens a save with one replay, in the identical state, with the journal ready',
  async () => {
    const played2 = played(17, 10);
    expect(played2.day).toBeGreaterThan(1);
    const save = stored(played2);
    calls.replay = 0;
    const opened = await validateCanonicalRun(save);
    expect(calls).toEqual({ replay: 1, restore: 0 });
    expect(canonicalPersona(cloneState(opened))).toBe(canonicalPersona(save));
    const cache = recordsCache();
    expect(plain(cache.get(opened))).toEqual(plain(momentRecords(opened)));
    expect(cache.rebuilds()).toBe(0);
    // The journal's copy is separate: reading it leaves the game alone, and it follows the game as play goes on.
    expect(canonicalPersona(cloneState(opened))).toBe(canonicalPersona(save));
    for (let i = 0; i < 3; i++) {
      playOn(opened, 1);
      playOn(played2, 1);
      expect(plain(cache.get(opened))).toEqual(plain(momentRecords(opened)));
    }
    expect(cache.rebuilds()).toBe(0);
    expect(canonicalPersona(cloneState(opened))).toBe(canonicalPersona(cloneState(played2)));
  },
  SLOW,
);

it(
  'uses the replay that rebuilt an inputs-only save once, and only once',
  async () => {
    const { hf: _hf, ...host } = monday;
    const state = rebuildSnapshot(host);
    expect(canonicalPersona(state)).toBe(canonicalPersona(monday));
    const first = await validateCanonicalRun(state);
    expect(calls).toEqual({ replay: 1, restore: 0 });
    playOn(first, 1);
    const second = await validateCanonicalRun(state);
    expect(calls.replay).toBe(2);
    expect(second).not.toBe(first);
    expect(canonicalPersona(cloneState(second))).toBe(canonicalPersona(monday));
    // A rebuilt snapshot that is altered afterwards is compared like any other.
    const altered = rebuildSnapshot(host);
    altered.stats.insisted += 1;
    await expect(validateCanonicalRun(altered)).rejects.toThrow();
  },
  SLOW,
);

// biome-ignore lint/suspicious/noExplicitAny: each case damages a field the types protect
const damage: [string, (s: any) => void][] = [
  ['a host number', (s) => (s.stats.insisted += 1)],
  ['a host flag', (s) => (s.flags.shelf = 4)],
  ['an added host field', (s) => (s.extra = true)],
  ['a removed host field', (s) => delete s.stats],
  ['a journal line', (s) => (s.log[0].text += ' ')],
  ['the minute', (s) => (s.minute += 2000)],
  ['the day', (s) => (s.day += 1)],
  ['the phase', (s) => (s.phase = 'evening')],
  ['the seed', (s) => (s.seed += 1)],
  ['an input’s option', (s) => (s.inputs.find((i: { kind: string }) => i.kind === 'say').option = 'nothing')],
  ['an input’s hold', (s) => (s.inputs.find((i: { kind: string }) => i.kind === 'say').insist = true)],
  ['a removed input', (s) => s.inputs.pop()],
  ['the count of applied inputs', (s) => (s.applied -= 1)],
  ['the edition', (s) => (s.version = '0.10.0')],
  ['the offer counter', (s) => (s.hf.offerRevision += 1)],
  ['the command counter', (s) => (s.hf.nextCommand += 1)],
  ['a companion counter', (s) => (s.hf.companionRevisions.ece += 1)],
  ['an added counter', (s) => (s.hf.extra = 0)],
  ['the session format', (s) => (s.hf.format = 'murmur-hf4-session/2')],
  ['the archive’s hash', (s) => (s.hf.run.hashes.full = '0'.repeat(64))],
  ['the archive’s engine', (s) => (s.hf.run.engine = { ...s.hf.run.engine, extra: 1 })],
  [
    'the archive’s history',
    (s) => {
      const lists = Object.values(s.hf.run.history).filter((part) => Array.isArray(part) && part.length > 1);
      if (!lists.length) throw Error('The archive holds no accepted history.');
      (lists[0] as unknown[]).pop();
    },
  ],
  ['an archived person', (s) => delete s.hf.run.current.people.ece],
  ['a missing archive', (s) => delete s.hf.run],
  ['the cast', (s) => (s.cast.assignments.dilan = 'elsewhere')],
  ['an unknown owner', (s) => (s.castHeads = { 'hf.cast.unknown.murmur': {} })],
  ['an invalid admission', (s) => (s.castAdmission = { kind: 'shared' })],
];
it.each(damage)(
  'refuses a save with a change to %s',
  async (_name, change) => {
    const save = structuredClone(monday);
    change(save);
    expect(canonicalPersona(save)).not.toBe(canonicalPersona(monday));
    await expect(validateCanonicalRun(save)).rejects.toThrow();
  },
  SLOW,
);

it(
  'refuses a valid archive from another week, and still says what is wrong with a damaged one',
  async () => {
    const swapped = { ...structuredClone(monday), hf: structuredClone(otherWeek.hf) };
    await expect(validateCanonicalRun(swapped)).rejects.toThrow(/does not replay exactly/);
    const counter = structuredClone(monday);
    counter.hf.offerRevision += 1;
    await expect(validateCanonicalRun(counter)).rejects.toThrow(/offer revision disagrees/);
    await expect(validateCanonicalRun(structuredClone(monday))).resolves.toBeDefined();
  },
  SLOW,
);

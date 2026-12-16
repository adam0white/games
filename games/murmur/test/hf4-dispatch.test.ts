import { createHash } from 'node:crypto';
import { canonicalPersona } from '@adam0white/lab-client';
import { expect, it } from 'vitest';
import * as game from '../src/sim/game.ts';
import type { Input } from '../src/sim/types.ts';

it('refuses older saves and starts with a plain start-fresh message', () => {
  for (const version of ['0.6.1', '0.9.2', '0.10.8', '0.11.0', '0.12.0']) {
    expect(() => game.newGame(17, version)).toThrow(/earlier version/);
    expect(() => game.restoreState({ version } as never)).toThrow(/earlier version/);
    expect(() => game.replay(17, [], undefined, version)).toThrow(/earlier version/);
  }
});

it('starts the current edition', () => {
  const state = game.newGame(17);
  expect(state.version).toBe('0.13.0');
  expect(state.hf.run).toBeDefined();
});

it('plays the first card through the new game host', () => {
  const state = game.newGame(17);
  game.runToCard(state);
  const card = game.cardView(state);
  expect(card).not.toBeNull();
  const option = card?.options[0];
  if (!option) throw new Error('Missing opening option');
  game.queueInput(state, { kind: 'say', option: option.id });
  game.runToCard(state);
  expect(state.inputs.length).toBeGreaterThan(0);
});

it('renders the new edition journal after an actual choice', async () => {
  const { momentRecords } = await import('../src/ui/journal.ts');
  const { replyWords } = await import('../src/ui/reply.ts');
  const state = game.newGame(17);
  game.runToCard(state);
  // She gets up for a tap on Monday, so use the afternoon walk, which she turns down while she is tired.
  for (let n = 0; n < 8 && game.cardView(state)?.id !== 'slump-1'; n++) {
    game.queueInput(state, { kind: 'quiet' });
    game.runToCard(state);
  }
  const earlier = momentRecords(state).length;
  game.queueInput(state, { kind: 'say', option: 'walk' });
  expect(momentRecords(state).length).toBe(earlier + 1);
  expect(state.answer).toMatchObject({ said: 'walk', chosen: 'coffee' });
  if (!state.answer) throw new Error('Missing answer');
  expect(replyWords(state, state.answer)).toContain('I’m going to have the coffee.');
}, 60_000);

it('previews the offered choice through HF without changing any full state value', () => {
  const state = game.newGame(17);
  game.runToCard(state);
  const before = game.fingerprint(state);
  const view = game.cardView(state)!;
  expect(view.options.every((o) => o.lean !== 'unknown' && o.pushed !== 'unknown')).toBe(true);
  expect(game.fingerprint(state)).toBe(before);
});

it('previews a hold after the day’s holds are used with the same suggestion that holding submits', () => {
  const state = game.newGame(17);
  for (let card = 0; card < 4; card++) {
    game.runToCard(state);
    const view = game.cardView(state)!;
    const option = view.options.find((choice) => !choice.isPull) ?? view.options[0]!;
    game.queueInput(state, { kind: 'say', option: option.id, insist: true });
  }
  game.runToCard(state);
  expect(game.insistCarries(state)).toBe(false);
  const before = game.fingerprint(state);
  const view = game.cardView(state)!;
  const readings = {
    assented: 'yes',
    complied: 'if pushed',
    deferred: 'later',
    modified: 'rather not',
    refused: 'no',
    commanded: 'no',
  };
  for (const option of view.options) {
    const held = game.restoreState(game.cloneState(state));
    game.queueInput(held, { kind: 'say', option: option.id, insist: true });
    expect(option.pushed).toBe(readings[held.answer!.verdict!]);
  }
  expect(game.fingerprint(state)).toBe(before);
}, 60_000);

// Seed 17, a tap on the alarm followed by silence through Monday's bedtime.
const firstBedtime: readonly Input[] = [
  { kind: 'say', option: 'up', at: 576401 },
  ...[576436, 576506, 576641, 576761, 576921, 577091, 577291].map((at): Input => ({ kind: 'quiet', at })),
];

// A changed hash means changed rules. Saves hold their own copy, so a change here breaks none of them.
it.each([
  ['0.13.0', '4e55a84e8a7f348bdf5edaf566c56366c8ef504c1be79ec7cc9003edec412c53'],
  ['0.13.1', '67900df1fbeb7661c9b7bb2595b02e152485e3354942301e0150941ac8e3dd99'],
  ['0.13.2', '33e7687491b1238322702f829c221424a2d2e1a64bd088d773c75cbfd546db0d'],
])(
  'replays edition %s to its first bedtime hash and resumes it from a cold notebook',
  (edition, hash) => {
    const state = game.replay(17, firstBedtime, undefined, edition);
    expect(state.phase).toBe('evening');
    const raw = game.cloneState(state);
    expect(createHash('sha256').update(canonicalPersona(raw)).digest('hex')).toBe(hash);
    const cold = game.restoreState(raw);
    expect(game.cloneState(cold)).toEqual(raw);
    game.queueInput(state, { kind: 'next' });
    game.queueInput(cold, { kind: 'next' });
    expect(cold.version).toBe(edition);
    expect(game.cloneState(cold)).toEqual(game.cloneState(state));
  },
  60_000,
);

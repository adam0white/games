import { createHash } from 'node:crypto';
import { canonicalPersona } from '@adam0white/lab-client';
import { expect, it } from 'vitest';
import * as game from '../src/sim/game.ts';
import type { Input } from '../src/sim/types.ts';

it('refuses older saves and starts with a plain start-fresh message', () => {
  for (const version of ['0.9.0', '0.9.1', '0.9.2', '0.6.1']) {
    expect(() => game.newGame(17, version)).toThrow(/older rules.*[Ss]tart a new week/);
    expect(() => game.restoreState({ version } as never)).toThrow(/older rules.*[Ss]tart a new week/);
    expect(() => game.replay(17, [], undefined, version)).toThrow(/older rules.*[Ss]tart a new week/);
  }
});

it('starts the new HF4 edition', () => {
  const state = game.newGame(17);
  expect(state.version).toBe('0.11.0');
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
});

it('previews the offered choice through HF without changing any full state value', () => {
  const state = game.newGame(17);
  game.runToCard(state);
  const before = game.fingerprint(state);
  const view = game.cardView(state)!;
  expect(view.options.every((o) => o.lean !== 'unknown' && o.pushed !== 'unknown')).toBe(true);
  expect(game.fingerprint(state)).toBe(before);
});

it('previews low-trust insistence with the same suggestion that holding submits', () => {
  const state = game.newGame(17, '0.10.6');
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

it('pins the original HF4 complete replay hash and cold continuation', () => {
  const state = game.newGame(17, '0.10.0');
  game.runToCard(state);
  game.queueInput(state, { kind: 'say', option: 'up' });
  game.runToCard(state);
  const raw = game.cloneState(state);
  // Pin the current HF 4.17.0 complete representation, first excluding only castAdmission.
  const { castAdmission, ...priorRepresentation } = raw;
  expect(castAdmission).toEqual({ kind: 'local' });
  expect(createHash('sha256').update(canonicalPersona(priorRepresentation)).digest('hex')).toBe(
    'c29893c29d0889ca1e642191a87ac760f084057c007b049867225cfb83a88f88',
  );
  expect(createHash('sha256').update(canonicalPersona(raw)).digest('hex')).toBe(
    '21d07c26bbc6e2c529fc03e471389e5f7251ce66b10f1b4dcffb56db32ef9b12',
  );
  const cold = game.restoreState(raw);
  const rebuilt = game.replay(state.seed, state.inputs, state.minute, state.version);
  expect(game.cloneState(rebuilt)).toEqual(raw);
  game.step(state);
  game.step(cold);
  game.step(rebuilt);
  expect(game.cloneState(cold)).toEqual(game.cloneState(state));
  expect(game.cloneState(rebuilt)).toEqual(game.cloneState(state));
});

// Seed 17, a tap on the alarm followed by silence through Monday's bedtime.
const firstBedtime: readonly Input[] = [
  { kind: 'say', option: 'up', at: 576401 },
  ...[576436, 576506, 576641, 576761, 576921, 577091, 577291].map((at): Input => ({ kind: 'quiet', at })),
];

it.each([
  ['0.10.0', '8601ff5c6b9264c55591dd9788f229be4a666641fe5a74d0f1385fd7f5af4cc0'],
  ['0.10.1', 'bee73801d1bbd30de8f5704b29918f4b6c9f63030c91a3d819815aee27d37b3f'],
  ['0.10.2', 'f5c9bac61f71ffe83fda8cc806a73f2b32596630f3c9015e4acc4bc2dff10879'],
  ['0.10.3', '902a8280087409c249a9d226be78b9989a824ebe285faf5d68fd500f66a57565'],
  ['0.10.4', 'fd4cf215d9bc0fab288f6de4bd36fe7d9e03fc7c2910f8031c6484b0aa2caaaf'],
  ['0.10.5', 'e4f6bc8be74dd5b03e7c2adbb71ebb94008fc9b6b580ed9b92a2472218722b49'],
  ['0.10.6', '8974ffdb45fbbefeb4fc6af323753ea30858da1a78ae1b9aa1699144deb84985'],
  ['0.10.7', '94b80cbf4aadf462c6eb0efffd748275e2fa2710d4ed738af86d8c67027286ff'],
  ['0.10.8', 'a62affa8274534c210c8183ba47698dc19d56ec2a9a709f42bc7bc686c296f06'],
])(
  'replays edition %s to its original first bedtime hash and resumes it from a cold notebook',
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

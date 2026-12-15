import { beforeEach, expect, it, vi } from 'vitest';
import { cardView, clock, cloneState, newGame, queueInput, runToCard } from '../src/sim/game.ts';
import * as catalog from '../src/sim/moments.ts';
import type { GameState } from '../src/sim/types.ts';
import { compactNotebook, expandNotebook } from '../src/ui/notebook.ts';
import { validateRun } from '../src/ui/one-cast.ts';

beforeEach(() => vi.restoreAllMocks());

function reach(s: GameState, moment: string, choose: (id: string) => string | undefined) {
  for (let n = 0; n < 100; n++) {
    if (s.phase !== 'day') queueInput(s, { kind: 'next' });
    runToCard(s);
    if (!s.card) continue;
    if (s.card.moment === moment) return;
    const option = choose(s.card.moment);
    queueInput(s, option ? { kind: 'say', option, insist: true } : { kind: 'quiet' });
  }
  throw new Error(`Did not reach ${moment}`);
}

it('admits the held 19:21 shelf choice on the second Monday after Aylin was asked to help', async () => {
  const state = newGame(17);
  reach(state, 'room-8', (id) => (id === 'shelf-4' ? 'aylin' : undefined));
  expect(state.chosen['shelf-4']).toBe('aylin');
  expect(clock(state.minute)).toBe('19:21');
  expect(cardView(state)?.options.map((o) => o.ink)).toEqual(['Put the books on it.', 'Have your tea.']);
  queueInput(state, { kind: 'say', option: 'shelf', insist: true });
  expect(state.card).toBeNull();
  expect(state.answer?.said).toBe('shelf');
}, 120_000);

it('keeps the last good notebook usable when HF refuses the follow-up to a completed action', async () => {
  const state = newGame(17);
  runToCard(state);
  const before = cloneState(state);
  const authored = catalog.momentById('alarm-1', state.version);
  const original = catalog.momentById;
  vi.spyOn(catalog, 'momentById').mockImplementation((id, edition) => {
    if (id !== authored.id) return original(id, edition);
    const options = authored.options;
    if (typeof options === 'function') throw new Error('Expected static alarm choices');
    return {
      ...authored,
      options: options.map((option) => ({
        ...option,
        alsoDoes: { action: 'unregistered-follow-up', duration: 1 },
      })),
    };
  });
  expect(() => queueInput(state, { kind: 'say', option: 'up', insist: true })).toThrow(
    'invalid-admission $.runtime: Invalid offer identity, action or duration',
  );
  vi.restoreAllMocks();

  // Model a pagehide checkpoint after the error, then use the same validation as Resume.
  const after = cloneState(state);
  const packed = await compactNotebook({
    version: after.version,
    seed: after.seed,
    inputs: after.inputs,
    state: after,
  });
  const resumed = await validateRun((await expandNotebook(packed)).state);
  expect(cloneState(resumed)).toEqual(before);
  queueInput(resumed, { kind: 'say', option: 'up', insist: true });
  expect(resumed.answer?.said).toBe('up');
}, 30_000);

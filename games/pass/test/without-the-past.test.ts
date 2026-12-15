/**
 * A save leaves out the framework's journal of the past, so nothing in play may read it. Here every reader of that
 * journal refuses while a kitchen opened from a save is played, saved and downloaded, and while a cook leaves it.
 */

import type * as Framework from '@adam0white/human-framework';
import { expect, it, vi } from 'vitest';

const past = vi.hoisted(() => ({ closed: false }));
vi.mock('@adam0white/human-framework', async (original) => {
  const real = await original<typeof Framework>();
  const refuse = () => {
    throw new Error('The run was asked for its past.');
  };
  const guard = <A extends unknown[], R>(read: (...args: A) => R) => {
    return (...args: A): R => (past.closed ? refuse() : read(...args));
  };
  return {
    ...real,
    exportRun: guard(real.exportRun),
    replay: guard(real.replay),
    readRunHistory: guard(real.readRunHistory),
    exportRunJournal: guard(real.exportRunJournal),
    inspect: (...args: Parameters<typeof real.inspect>) =>
      past.closed && (args[1].select.includes('events') || args[1].afterEvent !== undefined)
        ? refuse()
        : real.inspect(...args),
  };
});

const {
  boardDefaults,
  copyKitchen,
  exportRun,
  fingerprint,
  forkState,
  newGame,
  openKitchen,
  queueInput,
  step,
} = await import('../src/sim/kitchen.ts');
const { communityRun, forgetPast } = await import('../src/sim/hf4-person.ts');
type Kitchen = ReturnType<typeof newGame>;

const reopened = (s: Kitchen) => openKitchen(JSON.parse(JSON.stringify(copyKitchen(s))));
/** Plays without presses until `until` says so. The till is kept up so that the story goes on. */
function play(s: Kitchen, until: (s: Kitchen) => boolean) {
  while (!until(s)) {
    if (s.phase === 'service') step(s);
    else {
      if (s.phase === 'evening') s.till = Math.max(s.till, 20_000);
      if (s.phase === 'board') queueInput(s, { kind: 'board', rows: boardDefaults(s) });
      queueInput(s, { kind: 'open' });
    }
  }
}

it('plays on from a save and releases a cook without reading the run’s past', () => {
  const s = newGame(42, 'pass@20');
  play(s, (k) => k.night === 2 && k.phase === 'board');
  const saved = reopened(s);
  const days = communityRun(s.chef).closedDays('selim').length;
  expect(days).toBeGreaterThan(0);
  past.closed = true;
  try {
    const same = () => {
      const now = JSON.parse(fingerprint(s));
      for (const kitchen of [saved, reopened(saved), forkState(saved)])
        expect(JSON.parse(fingerprint(kitchen))).toEqual(now);
    };
    for (const kitchen of [s, saved]) play(kitchen, (k) => k.phase === 'evening');
    const whole = forkState(s);
    // The page also drops the past of the kitchen that it goes on playing.
    forgetPast(s.chef);
    expect(communityRun(saved.chef).closedDays('selim').length).toBeGreaterThanOrEqual(days);
    same();
    const file = exportRun(saved, '4.17.0');
    expect(file.inputs).toEqual(s.inputs);
    expect(JSON.stringify(file)).not.toMatch(/"archive"/u);
    // A cook who leaves takes the same story of their own from either kitchen.
    for (const kitchen of [whole, saved])
      for (const { id } of [...kitchen.crew]) queueInput(kitchen, { kind: 'cast-release', who: id });
    expect(saved.releasedCastProjections?.dilek).toHaveProperty('person');
    expect(saved.releasedCastProjections).toEqual(whole.releasedCastProjections);
    expect(() => communityRun(saved.chef).checkpoint()).toThrow('no longer holds its whole past');
  } finally {
    past.closed = false;
  }
}, 600_000);

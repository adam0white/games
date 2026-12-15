import { expect, test, vi } from 'vitest';
import { KAPICI } from '../src/sim/building-cast.ts';
import {
  actBuilding,
  advanceBuildingMinute,
  buildingEngine,
  openBuilding,
  restoreBuilding,
  usedLegacyMathRecovery,
} from '../src/sim/hf-game.ts';
import type { BuildingEdition } from '../src/sim/hf-world.ts';
import { portableLogOdds } from '../src/sim/portable-math.ts';
import { nativeNotebook, restoreNativeNotebook, resumeNativeNotebook } from '../src/ui/native-notebook.ts';
import { createNativeOwnerDispatcher, type OwnerView } from '../src/ui/native-owner-core.ts';

test.each([
  [0.000001, -13.815509557963773],
  [0.03, -3.476098689835273],
  [0.2, -1.3862943611198906],
  [0.5, 0],
  [0.8, 1.3862943611198908],
  [0.85, 1.7346010553881064],
  [0.95, 2.9444389791664394],
  [0.97, 3.4760986898352724],
  [0.999999, 13.815509557935018],
])('portable log odds at %s is exactly %s', (credence, exact) => {
  expect(portableLogOdds(credence)).toBe(exact);
  const odds = credence / (1 - credence);
  expect(portableLogOdds(credence)).toBeCloseTo(Math.log(odds), 13);
});

// These two results for the same odds were observed in different JS engines.
const hostLog = Math.log;
const odds = 0.85 / (1 - 0.85);
const first = 1.7346010553881062;
const second = 1.7346010553881064;

function withLog<T>(value: number, action: () => T): T {
  const log = vi.spyOn(Math, 'log').mockImplementation((input) => (input === odds ? value : hostLog(input)));
  try {
    return action();
  } finally {
    log.mockRestore();
  }
}

function playedNotebook(edition: BuildingEdition, logOdds: number) {
  return withLog(logOdds, () => {
    const world = openBuilding(7, edition);
    actBuilding(world, { kind: 'go', to: 'bakery' });
    while (world.minute < 495) advanceBuildingMinute(world);
    return nativeNotebook(world);
  });
}

test.each(['stairwell@20', 'stairwell@21', 'stairwell@22'] as const)(
  '%s produces identical complete notebooks and replays when native log changes',
  (edition) => {
    const notebook = playedNotebook(edition, first);
    expect(playedNotebook(edition, second)).toEqual(notebook);
    const restored = withLog(second, () => restoreNativeNotebook(notebook).world);
    expect(usedLegacyMathRecovery(restored)).toBe(false);
    expect(nativeNotebook(restored)).toEqual(notebook);
  },
);

test.each([
  [first, second],
  [second, first],
])('legacy recovery preserves %s when the local engine returns %s', (recorded, local) => {
  const notebook = playedNotebook('stairwell@17', recorded);
  expect(
    notebook.engine.archive.initial.people.find(({ id }) => id === KAPICI)?.state.beliefs[1]?.logOdds,
  ).toBe(recorded);
  const restored = withLog(local, () => restoreNativeNotebook(notebook).world);
  expect(usedLegacyMathRecovery(restored)).toBe(true);
  expect(nativeNotebook(restored)).toEqual(notebook);

  const expected = withLog(recorded, () => restoreNativeNotebook(notebook).world);
  actBuilding(expected, { kind: 'go', to: 'roof' });
  actBuilding(restored, { kind: 'go', to: 'roof' });
  expect(buildingEngine(restored).checkpoint()).toEqual(buildingEngine(expected).checkpoint());

  // A resumed save with this opening gets the complete check and the same recovery.
  const progress: (number | null)[] = [];
  const resumed = withLog(local, () => resumeNativeNotebook(notebook, (done) => progress.push(done)).world);
  expect(progress).toEqual([null]);
  expect(usedLegacyMathRecovery(resumed)).toBe(true);
  expect(nativeNotebook(resumed)).toEqual(notebook);

  const dispatch = createNativeOwnerDispatcher();
  const opened = withLog(local, () => dispatch({ kind: 'notebook', input: notebook }) as OwnerView);
  expect(opened.legacyMathRecovered).toBe(true);
  expect((dispatch({ kind: 'project' }) as OwnerView).legacyMathRecovered).toBeUndefined();
});

test('legacy log recovery still checks the whole host replay and rejects wider prior changes', () => {
  const notebook = playedNotebook('stairwell@17', first);
  const changed = structuredClone(notebook);
  changed.engine.world.k.money++;
  withLog(second, () => expect(() => restoreNativeNotebook(changed)).toThrow(/Keep the file/));

  const wider = playedNotebook('stairwell@17', 1.7346010553881077);
  withLog(second, () => expect(() => restoreBuilding(wider.engine)).toThrow(/character opening/));
});

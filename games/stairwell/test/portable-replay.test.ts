import { expect, test, vi } from 'vitest';
import { actBuilding, advanceBuildingMinute, openBuilding } from '../src/sim/hf-game.ts';
import type { BuildingEdition } from '../src/sim/hf-world.ts';
import { GAME_VERSION, MONTH_VERSION, WORK_START_VERSION } from '../src/sim/hf-world.ts';
import { portableLogOdds } from '../src/sim/portable-math.ts';
import { nativeNotebook, restoreNativeNotebook } from '../src/ui/native-notebook.ts';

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

test.each([GAME_VERSION, MONTH_VERSION, WORK_START_VERSION] as const)(
  '%s produces identical complete notebooks and replays when native log changes',
  (edition) => {
    const notebook = playedNotebook(edition, first);
    expect(playedNotebook(edition, second)).toEqual(notebook);
    const restored = withLog(second, () => restoreNativeNotebook(notebook).world);
    expect(nativeNotebook(restored)).toEqual(notebook);
  },
);

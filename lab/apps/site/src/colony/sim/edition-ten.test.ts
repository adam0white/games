import { expect, it } from 'vitest';
import { createPlaceholderHumanSide } from '../../../test/colony/placeholder-human.fixture.ts';
import type { CastChapter } from '../../shared/cast-chapter.ts';
import { ClassicSim } from './classic.ts';
import { ColonyGame, DEFAULT_SEED } from './game.ts';
import { CURRENT_RULES, WELL_OLD_SAVE } from './human-side.ts';
import { parseColonyPlaytest } from './playtest.ts';
import {
  applyWorldMinute,
  createSideWorld,
  SQUALL_END,
  SQUALL_START,
  STORM_END,
  STORM_START,
  VILLAGERS,
} from './world-types.ts';

it('pays out a single cedar when two workers are already felling it', () => {
  const world = createSideWorld();
  const sim = new ClassicSim(DEFAULT_SEED, VILLAGERS, world);
  for (const who of ['tariq', 'idris'] as const)
    sim.apply({
      orderId: who,
      personId: who,
      action: 'fell-cedar',
      placeId: 'cedar',
      rush: false,
      rollKey: 0,
    });
  const completed = [],
    noop = [];
  let workingTogether = false;
  for (let m = 0; m < 200; m++) {
    applyWorldMinute(world, m);
    const events = sim.step(m);
    workingTogether ||=
      sim.units.filter((u) => u.task?.action === 'fell-cedar' && u.task.started).length === 2;
    completed.push(...events.completed);
    noop.push(...events.noop);
  }
  expect(workingTogether).toBe(true);
  expect(world.cedarFelled).toBe(true);
  expect(completed).toHaveLength(1);
  expect(noop).toHaveLength(1);
  expect(noop[0]?.reason).toBe('cedar already felled');
  expect(noop[0]?.personId).not.toBe(completed[0]?.personId);
});

it.each([
  [SQUALL_START, SQUALL_END],
  [STORM_START, STORM_END],
])('releases shelter at the end of the weather starting at %d', (start, end) => {
  const world = createSideWorld();
  const sim = new ClassicSim(DEFAULT_SEED, VILLAGERS, world);
  applyWorldMinute(world, start);
  sim.apply({
    orderId: 'cover',
    personId: 'maryam',
    action: 'shelter',
    placeId: 'masjid',
    rush: true,
    rollKey: start,
  });
  const finished: number[] = [];
  for (let m = start; m <= end + 1; m++) {
    if (m > start) applyWorldMinute(world, m);
    const events = sim.step(m);
    if (events.completed.some((e) => e.orderId === 'cover')) finished.push(m);
  }
  expect(finished).toEqual([end]);
});

it.each([true, false])('preserves a cast opening on the no-order control (incremental=%s)', (incremental) => {
  // Exercise the host handoff independently of role-specific portable admission.
  const opening = { version: 'site-cast/1', initial: 'opening' } as CastChapter;
  const received: CastChapter[] = [];
  const game = new ColonyGame(
    DEFAULT_SEED,
    () => {
      const side = createPlaceholderHumanSide();
      side.admitCast = (chapter) => {
        received.push(chapter);
      };
      return side;
    },
    CURRENT_RULES,
    'early-warning',
    opening,
  );
  game.issue({ personId: 'idris', placeId: 'cedar' });
  game.advance(2);
  if (incremental) game.advanceSolo(1);
  const solo = game.solo();
  expect(received).toEqual([opening, opening]);
  expect(received[1]).not.toBe(opening);
  expect(solo.castChapter).toEqual(game.castChapter);
  expect(solo.village).toBe(game.village);
  expect(solo.log.map((e) => e.kind)).toEqual(['village']);
});

it('refuses earlier saves without attempting a replay under new rules', () => {
  expect(() => new ColonyGame(DEFAULT_SEED, createPlaceholderHumanSide, 9)).toThrow(WELL_OLD_SAVE);
  expect(() => parseColonyPlaytest(JSON.stringify({ scenario: 'colony-scenario@9' }))).toThrow(WELL_OLD_SAVE);
});

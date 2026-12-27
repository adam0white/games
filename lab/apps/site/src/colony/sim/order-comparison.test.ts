import { expect, it, vi } from 'vitest';
import { createPlaceholderHumanSide } from '../../../test/colony/placeholder-human.fixture.ts';
import type { CastChapter } from '../../shared/cast-chapter.ts';
import { type SourceReply, sendComparisonSource } from '../hindsight-port.ts';
import { ColonyGame, DEFAULT_SEED, type ResourcePoint } from './game.ts';
import { branch } from './hindsight.ts';
import { CURRENT_RULES } from './human-side.ts';
import { changeOrder, compareOrder, comparisonSource, firstDifference } from './order-comparison.ts';
import { colonyHash, colonyState } from './playtest.ts';
import { at, DAY3_END, END_MINUTE, type Resources } from './world-types.ts';

function village() {
  // The stub accepts this sentinel only to check transfer and isolation. No role eligibility is assumed.
  const opening = { version: 'site-cast/1', initial: 'prepared for early warning' } as CastChapter;
  const received: CastChapter[] = [];
  const factory = () => {
    const side = createPlaceholderHumanSide();
    side.admitCast = (chapter) => {
      received.push(chapter);
    };
    return side;
  };
  const game = new ColonyGame(DEFAULT_SEED, factory, CURRENT_RULES, 'early-warning', opening);
  game.dismissNudge('dawn-site');
  game.issue({ personId: 'yusuf', placeId: 'site' });
  game.advance(at(1, 8, 3));
  game.issue({ personId: 'idris', placeId: 'cedar', rush: true, insist: true, appeal: 'safety' }, 'cedar');
  game.issue({ personId: 'danyal', placeId: 'well' });
  game.cancel('o3');
  game.advance(END_MINUTE);
  return { opening, received, factory, game };
}

it('changes only the selected destination with all other inputs, cast, village and deadlines intact', () => {
  const { game, opening, received, factory } = village();
  const source = comparisonSource(game, 2);
  const before = structuredClone(source);
  const hash = colonyHash(game);
  expect(source.log[3]).toMatchObject({ kind: 'order', input: { placeId: 'cedar' }, nudgeId: 'cedar' });
  const changed = changeOrder(source.log, { index: 3, placeId: 'forest' });
  expect(changed).toEqual([
    ...source.log.slice(0, 3),
    {
      minute: at(1, 8, 3),
      kind: 'order',
      input: { personId: 'idris', placeId: 'forest', rush: true, insist: true, appeal: 'safety' },
      nudgeId: 'cedar',
    },
    ...source.log.slice(4),
  ]);
  const replay = vi.spyOn(ColonyGame, 'replay');
  try {
    const result = compareOrder(source, { index: 3, placeId: 'forest' }, factory);
    // The untouched run is already available. Do not replay it or launch a second Solo.
    expect(replay).toHaveBeenCalledTimes(1);
    const candidate: ColonyGame = replay.mock.results[0]?.value;
    expect(candidate.log).toEqual(changed);
    expect(candidate.seed).toBe(game.seed);
    expect(candidate.village).toBe('early-warning');
    expect(candidate.minute).toBe(END_MINUTE);
    expect(candidate.book.cards[2]?.status).toBe('cancelled');
    expect(result.goals).toEqual(candidate.goals(2).map(({ id, human }) => ({ id, human })));
    expect(result.first?.minute).toBeGreaterThan(at(1, 8, 3));
    expect(result.final.original).toEqual(game.humanWorld.resources);
    expect(result.final.alternative).toEqual(candidate.humanWorld.resources);
    expect(received).toEqual([opening, opening]);
    expect(received[1]).not.toBe(opening);
    expect(source).toEqual(before);
    expect(colonyHash(game)).toBe(hash);
    expect(Object.keys(colonyState(game))).not.toContain('resources');
  } finally {
    replay.mockRestore();
  }
});

it('can revisit the exact Day 2 report after continuing and can change a Day 3 order', () => {
  const { game, factory } = village();
  const day2 = comparisonSource(game, 2);
  expect(() => comparisonSource(game, 3)).toThrow(/unavailable/);
  expect(game.continueDay()).toBe(true);
  game.issue({ personId: 'tariq', placeId: 'site' });
  expect(() => comparisonSource(game, 3)).toThrow(/unavailable/);
  game.advance(DAY3_END);
  const day3 = comparisonSource(game, 3);
  expect(comparisonSource(game, 2)).toEqual(day2);
  expect(day3.log.at(-2)?.kind).toBe('continue');
  const changed = compareOrder(day3, { index: day3.log.length - 1, placeId: 'field' }, factory);
  expect(changed.final.minute).toBe(DAY3_END);
  expect(changed.goals.some((goal) => goal.id === 'project')).toBe(true);
  expect(changed.final.original).toEqual(game.humanWorld.resources);
});

it('refuses stale requests and sends the closed report directly to its local comparison port', async () => {
  const { game } = village();
  const ask = (gen: number, seed: number) =>
    new Promise<SourceReply>((resolve) => {
      const { port1, port2 } = new MessageChannel();
      port1.onmessage = (e: MessageEvent<SourceReply>) => {
        port1.close();
        resolve(e.data);
      };
      sendComparisonSource({ type: 'comparisonSource', gen, seed, day: 2, port: port2 }, game, 2);
    });
  expect(await ask(1, game.seed)).toEqual({ ok: false });
  expect(await ask(2, game.seed + 1)).toEqual({ ok: false });
  expect(await ask(2, game.seed)).toEqual({ ok: true, source: comparisonSource(game, 2) });
});

it('reports no effect for a cancelled command and rejects an impossible change or an inconsistent prefix', () => {
  const { game, factory } = village();
  const source = comparisonSource(game, 2);
  expect(compareOrder(source, { index: 4, placeId: 'kitchen' }, factory).first).toBeNull();
  expect(() => changeOrder(source.log, { index: 3, placeId: 'cedar' })).toThrow(/destination/);
  expect(() => changeOrder(source.log, { index: 3, placeId: 'home-yusuf' })).toThrow(/destination/);
  expect(() => changeOrder(source.log, { index: 5, placeId: 'field' })).toThrow(/destination/);
  expect(() => changeOrder(source.log, { index: 50, placeId: 'field' })).toThrow(/destination/);
  const initial = source.original[0];
  if (!initial) throw Error('Missing original stores');
  initial.meals += 1;
  expect(() => compareOrder(source, { index: 3, placeId: 'kitchen' }, factory)).toThrow(
    /before the selected order/,
  );
});

it('does not lose the cast opening in the separate repeated Rush plan', () => {
  const { game, received, factory, opening } = village();
  branch(game.seed, factory, game.log, at(2, 9), opening);
  expect(received).toEqual([opening, opening]);
  expect(received[1]).not.toBe(opening);
});

it('finds the first differing minute even when the totals meet again by dawn', () => {
  const point = (minute: number, delta: Partial<Resources> = {}): ResourcePoint => ({
    minute,
    water: 2,
    grain: 6,
    timber: 6,
    meals: 0,
    ...delta,
  });
  const a = [point(2), point(18, { grain: 3 }), point(27, { grain: 3, timber: 9 })];
  const b = [point(2), point(18, { grain: 3 }), point(25, { grain: 3, timber: 9 })];
  expect(firstDifference(a, b)).toMatchObject({
    minute: 25,
    original: { timber: 6 },
    alternative: { timber: 9 },
  });
  expect(firstDifference(b, a)?.minute).toBe(25);
  expect(firstDifference(a, a)).toBeNull();
  expect(() => firstDifference(a, [])).toThrow(/opening/);
});

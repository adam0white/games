// What a leader can count on: people wait for a decision that is the leader's, only steep ground without a rope can hurt
// somebody badly, and a day played the way the game teaches reaches the first summit with everybody home.
import { expect, it, vi } from 'vitest';
import {
  type ClimbState,
  hurtLevel,
  MOUNTAINS,
  memberState,
  offersFor,
  queueInput,
  startClimb,
  step,
} from '../src/sim/climb.ts';
import { factsOf } from '../src/sim/debrief.ts';
import { newSeason } from '../src/sim/season.ts';
import { playPlan } from './plans.ts';

const dice = vi.hoisted(() => ({ fall: false }));
vi.mock('../src/sim/rng.ts', async (original) => {
  const actual = await original<typeof import('../src/sim/rng.ts')>();
  return {
    ...actual,
    hashUnit: (seed: number, what: number, ...rest: number[]) => {
      // Every step is a fall, and each fall is as hard as a fall can be.
      if (dice.fall && what === actual.DRAW.slip) return 0;
      if (dice.fall && what === actual.DRAW.slipSeverity) return 0.999;
      return actual.hashUnit(seed, what, ...rest);
    },
  };
});

const run = (c: ClimbState, minutes: number) => {
  for (let i = 0; i < minutes; i++) step(c);
};

it('waits at the hut until you lead or ask', { timeout: 120_000 }, () => {
  const c = startClimb(3, 3, undefined, 'hollin', 1);
  run(c, 45);
  expect(c.members.map((m) => m.pos.place)).toEqual(c.members.map(() => 'hut'));
  queueInput(c, { t: 'say', to: 'nell', act: 'climb', force: 'ask' });
  run(c, 30);
  expect(memberState(c, 'nell').pos.place).not.toBe('hut');
  expect(c.members.filter((m) => m.pos.place !== 'hut').map((m) => m.id)).toEqual(['nell']);
});

it('waits where the path splits until you choose a way', { timeout: 120_000 }, () => {
  const c = startClimb(3, 3, undefined, 'hollin', 1);
  queueInput(c, { t: 'lead', dir: 'up' });
  step(c);
  c.leader.pos = { place: 'moraine', leg: null, t: 0 };
  c.leader.move = null;
  const up = MOUNTAINS.hollin!.legs.filter((lg) => lg.from === 'col').map((lg) => lg.id);
  expect(up).toHaveLength(2);
  for (const m of c.members) {
    m.pos = { place: 'col', leg: null, t: 0 };
    m.move = null;
  }
  // Whoever is still busy with the hut path lets go of it within this hour.
  const taken = new Set<string>();
  for (let i = 0; i < 60; i++) {
    step(c);
    for (const m of c.members) if (m.move?.dir === 'up') taken.add(m.move.leg);
  }
  expect([...taken].filter((leg) => up.includes(leg))).toEqual([]);
});

it('hurts nobody badly in a fall on easy ground, or where a rope is secured', { timeout: 120_000 }, () => {
  for (const [id, m] of Object.entries(MOUNTAINS))
    for (const lg of m.legs)
      for (const fixed of [false, true]) {
        const c = startClimb(3, 3, undefined, id, 1);
        queueInput(c, { t: 'lead', dir: 'up' });
        queueInput(c, { t: 'say', to: 'all', act: 'climb', force: 'urge' });
        run(c, 2);
        if (fixed) c.fixed.push(lg.id);
        const walker = c.members.find((x) => x.move)!;
        walker.move = { ...walker.move!, leg: lg.id };
        dice.fall = true;
        step(c);
        dice.fall = false;
        const fall = memberState(c, walker.id).injuries.find((x) => x.leg === lg.id);
        expect(fall, `${id} ${lg.id}`).toBeDefined();
        expect(hurtLevel(fall!.severity), `${id} ${lg.id} ${fixed ? 'with' : 'without'} a rope`).toBe(
          lg.fixable && !fixed ? 'badly' : 'hurt',
        );
      }
});

it('reaches the first summit and brings everybody home, played the way the game teaches', {
  timeout: 300_000,
}, () => {
  const facts = Object.values(factsOf(playPlan(startClimb(3, 3, undefined, 'hollin', 1), 'taught')));
  expect(facts.filter((f) => f.summit).length).toBeGreaterThan(0);
  expect(facts.filter((f) => f.home)).toHaveLength(5);
  expect(facts.filter((f) => hurtLevel(f.hurt) === 'badly')).toEqual([]);
});

it('follows the way you chose, and takes the other only when asked to', { timeout: 120_000 }, () => {
  for (const route of ['ridge', 'gully']) {
    const c = startClimb(3, 3, undefined, 'hollin', 1);
    queueInput(c, { t: 'lead', dir: 'up' });
    step(c);
    c.leader.pos = { place: 'col', leg: null, t: 0 };
    c.leader.move = null;
    c.leader.route = route;
    const nell = memberState(c, 'nell');
    nell.pos = { place: 'col', leg: null, t: 0 };
    const ways = (asked?: string) =>
      offersFor(c, 'nell', asked)
        .map((o) => o.id)
        .filter((id) => id.startsWith('up:'));
    expect(ways()).toEqual([`up:${route}`]);
    expect(ways(`up:${route === 'ridge' ? 'gully' : 'ridge'}`)).toHaveLength(2);
    // She can still say no: to rest, or to turn back, is open to her as before.
    expect(offersFor(c, 'nell').map((o) => o.id)).toContain('rest');
  }
});

it('reaches the summit before weighing a request put off until after it', { timeout: 180_000 }, () => {
  // Inputs of one played climb. She answered "After I climb the summit step", and turned round less than a second below it.
  const c = newSeason(373120122).climb;
  const inputs = [
    { t: 'promise', hour: 13, at: 4621 },
    { t: 'lead', dir: 'up', at: 4622 },
    { t: 'say', to: 'all', act: 'climb', force: 'ask', at: 4623 },
    { t: 'fix', via: 'ridge', at: 4844 },
    { t: 'lead', dir: 'up', via: 'ridge', at: 4872 },
    { t: 'say', to: 'all', act: 'climb', force: 'ask', at: 4873 },
    { t: 'fix', at: 4938 },
    { t: 'lead', dir: 'up', at: 4943 },
    { t: 'say', to: 'all', act: 'climb', force: 'ask', at: 4944 },
    { t: 'say', to: 'tamar', act: 'escort-reach', force: 'ask', with: 'bilal', at: 4959 },
    { t: 'say', to: 'bilal', act: 'wait', force: 'ask', at: 4992 },
    { t: 'lead', dir: 'down', at: 5017 },
    { t: 'say', to: 'all', act: 'descend', force: 'ask', at: 5018 },
    { t: 'lead', dir: 'near', who: 'wren', at: 5059 },
  ] as const;
  const left = [...inputs];
  while (c.minute < 5060) {
    while (left[0]?.at === c.minute + 1) {
      const { at: _, ...input } = left.shift()!;
      queueInput(c, input);
    }
    step(c);
  }
  const nell = memberState(c, 'nell');
  expect(nell.move?.dir).toBe('down');
  expect(nell.summitAt).not.toBeNull();
  expect(factsOf(c).nell?.summit).toBe(true);
});

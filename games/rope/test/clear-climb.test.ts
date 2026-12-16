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
  // Somebody in the last minute of the summit leg is told to go down. The walk ends in the same minute.
  const c = newSeason(7).climb;
  queueInput(c, { t: 'lead', dir: 'up' });
  queueInput(c, { t: 'say', to: 'all', act: 'climb', force: 'urge' });
  const last = () =>
    c.members.find(
      (m) =>
        m.move?.dir === 'up' &&
        c.leader.pos &&
        MOUNTAINS.hollin!.legs.find((l) => l.id === m.move?.leg)?.to === 'summit' &&
        m.move.end - c.minute < 1,
    );
  while (!c.over && !last()) {
    if (c.leader.pos.place && !c.leader.move) queueInput(c, { t: 'lead', dir: 'up' });
    step(c);
  }
  const who = last()!.id;
  const mem = memberState(c, who);
  mem.pending = {
    s: { voiceId: 'leader', action: 'descend', strength: 1, insist: true, since: c.minute },
    input: 0,
  };
  const asked = c.minute;
  step(c);
  step(c);
  // They stand on the top first, and only then do they turn. Not a second walk up the last step.
  expect(memberState(c, who).summitAt).not.toBeNull();
  expect(memberState(c, who).summitAt! - asked).toBeLessThanOrEqual(1);
  expect(factsOf(c)[who]?.summit).toBe(true);
});

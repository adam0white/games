import { expect, it } from 'vitest';
import {
  type ClimbState,
  dayEnd,
  MOUNTAINS,
  memberState,
  nightWarning,
  queueInput,
  step,
} from '../src/sim/climb.ts';
import { newSeason } from '../src/sim/season.ts';
import { skipEventStamp } from '../src/ui/playback.ts';

const SLOW = 120_000;
const agreed = ['assented', 'complied'];

/** Three hours up with everyone, then one request to turn back, asked while the leader still leads up. */
function askedToTurn(): { s: ClimbState; input: number } {
  const { climb: s } = newSeason(7);
  queueInput(s, { t: 'lead', dir: 'up' });
  queueInput(s, { t: 'say', to: 'all', act: 'climb', force: 'ask' });
  for (let i = 0; i < 180; i++) step(s);
  queueInput(s, { t: 'say', to: 'all', act: 'descend', force: 'ask' });
  return { s, input: s.inputs.length - 1 };
}

it(
  'turns the people who agree to turn back, and they do not climb again',
  () => {
    const { s, input } = askedToTurn();
    const since = new Map<string, number>();
    const turned = new Set<string>();
    for (let i = 0; i < 90; i++) {
      step(s);
      for (const line of s.lines)
        if (line.input === input && agreed.includes(line.verdict) && !since.has(line.who))
          since.set(line.who, line.at);
      for (const [who, at] of since) {
        const mem = memberState(s, who);
        if (mem.move?.dir === 'down' || mem.homeAt !== null) turned.add(who);
        if (s.minute > at + 5) expect(mem.move?.dir, `${who} at ${s.minute}`).not.toBe('up');
      }
    }
    expect(since.size).toBeGreaterThanOrEqual(3);
    expect([...turned].sort()).toEqual([...since.keys()].sort());
  },
  SLOW,
);

it(
  'stops a climber who was hurt today from climbing on',
  () => {
    const { climb: s } = newSeason(7);
    queueInput(s, { t: 'lead', dir: 'up' });
    queueInput(s, { t: 'say', to: 'all', act: 'climb', force: 'ask' });
    const nell = () => memberState(s, 'nell');
    for (let i = 0; i < 200 && !(nell().path.length && nell().move?.dir === 'up'); i++) step(s);
    expect(nell().move?.dir).toBe('up');
    nell().injuries.push({ at: s.minute, severity: 0.5, leg: nell().move!.leg, caught: false });
    const high = nell().path.length;
    for (let i = 0; i < 120; i++) step(s);
    expect(nell().move?.dir).not.toBe('up');
    expect(nell().path.length).toBeLessThanOrEqual(high + 1);
    queueInput(s, { t: 'say', to: 'nell', act: 'climb', force: 'insist' });
    for (let i = 0; i < 20; i++) {
      step(s);
      expect(nell().move?.dir).not.toBe('up');
    }
  },
  SLOW,
);

it('warns before dark and before the day ends, and stays open for a rescue', () => {
  const { climb: s } = newSeason(7);
  const m = MOUNTAINS[s.mountain]!;
  const at = (hour: number, minute = 0) => {
    s.minute = s.day * 1440 + hour * 60 + minute;
  };
  for (const mem of s.members) mem.homeAt = s.minute;
  const wren = memberState(s, 'wren');
  const leg = m.legs.find((l) => l.from === m.hut)!;
  wren.homeAt = null;
  wren.pos = { place: null, leg: leg.id, t: 0.9 };
  wren.path = [leg.id];
  at(18);
  expect(nightWarning(s)).toBeNull();
  const before = skipEventStamp(s);
  at(19, 20);
  expect(nightWarning(s)).toBe('It will be dark at 20:15. Wren is still on the mountain.');
  expect(skipEventStamp(s)).not.toBe(before);
  at(22, 5);
  expect(nightWarning(s)).toBe(
    'Wren is still on the mountain. The day ends at 23:00, unless you go out to them.',
  );
  expect(dayEnd(s)).toBe(s.day * 1440 + 23 * 60);
  s.leader.pos = { ...wren.pos };
  expect(nightWarning(s)).toContain('the day goes on until 02:00');
  expect(dayEnd(s)).toBe(s.day * 1440 + 26 * 60);
  at(25);
  expect(nightWarning(s)).toContain('02:00');
  wren.homeAt = s.minute;
  expect(nightWarning(s)).toBeNull();
  expect(dayEnd(s)).toBe(s.day * 1440 + 23 * 60);
});

import { expect, it } from 'vitest';
import { type ClimbState, type Force, memberState, queueInput, startClimb, step } from '../src/sim/climb.ts';
import { voiceOf } from '../src/sim/hf4.ts';

/** Authored physical position only; this does not claim a climb to the col. */
function toCol(seed: number): ClimbState {
  const s = startClimb(seed, 3);
  for (const member of s.members) {
    member.pos = { place: 'col', leg: null, t: 0 };
    member.path = ['meadow', 'moraine', 'snow'];
  }
  s.leader.pos = { place: 'col', leg: null, t: 0 };
  // The way is chosen, so they are climbing and not waiting for that when you ask.
  s.leader.route = 'ridge';
  return s;
}

function turnBack(force: Force) {
  const s = toCol(2);
  const wren = s.people.find((p) => p.id === 'wren');
  const before = wren ? (voiceOf(wren, 'leader')?.trust ?? 0) : 0;
  queueInput(s, { t: 'lead', dir: 'down' });
  queueInput(s, { t: 'say', to: 'all', act: 'descend', force });
  const asked = s.inputs.length - 1;
  for (let i = 0; i < 30; i++) step(s);
  const verdicts = s.lines.filter((l) => l.input === asked).map((l) => l.verdict);
  const current = s.people.find((p) => p.id === 'wren');
  const after = current ? (voiceOf(current, 'leader')?.trust ?? 0) : 0;
  return { verdicts, wrenTrust: after - before };
}

it('control: turning back at the col, asking gets deferrals that insisting does not', () => {
  const ask = turnBack('ask');
  const insist = turnBack('insist');
  expect(ask.verdicts).toContain('deferred');
  expect(insist.verdicts).not.toContain('deferred');
  expect(ask.wrenTrust).toBe(0);
});

/** One person told down, up, down, up, with the leader beside them each time. */
function backAndForth(force: Force): number {
  const s = toCol(2);
  const trust = () => voiceOf(s.people.find((p) => p.id === 'wren')!, 'leader')?.trust ?? 0;
  const before = trust();
  for (const act of ['descend', 'climb', 'descend', 'climb'] as const) {
    s.leader.move = null;
    s.leader.pos = structuredClone(memberState(s, 'wren').pos);
    queueInput(s, { t: 'say', to: 'wren', act, force });
    for (let i = 0; i < 8; i++) step(s);
  }
  return trust() - before;
}

it('control: insisting back and forth wears trust down, through HF, and asking does not', () => {
  expect(backAndForth('insist')).toBeLessThan(0);
  expect(backAndForth('ask')).toBe(0);
});

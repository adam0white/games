// A call holds time and Skip until the player has answered it, and no longer.
import { beforeEach, expect, it } from 'vitest';
import { type ClimbState, MOUNTAINS, memberState, step, waitingFor } from '../src/sim/climb.ts';
import { newSeason } from '../src/sim/season.ts';
import { askingWords, companyComing, haltReason, hurtCall, openAsks } from '../src/ui/calls.ts';
import {
  attentionNeeded,
  attentionWords,
  skipEventStamp,
  skipFacts,
  skipStopWords,
} from '../src/ui/playback.ts';

let c: ClimbState;
beforeEach(() => {
  c = newSeason(7).climb;
  const leg = MOUNTAINS[c.mountain]?.legs[0]?.id;
  if (!leg) throw Error('no leg');
  for (const m of c.members) m.pos = { leg, t: 0.2 } as never;
  c.leader.pos = { leg, t: 0.8 } as never;
});

it('lets time go on once somebody is on the way to the person who wants company', () => {
  const tamar = memberState(c, 'tamar');
  tamar.asks = { at: c.minute };
  expect(attentionWords(c)).toBe('Tamar Vale wants to go down.');
  const nell = memberState(c, 'nell');
  nell.escortMeeting = { with: 'tamar', input: 0, until: c.minute + 30 };
  // Only asked so far: Nell has not said yes.
  expect(companyComing(c, 'tamar')).toBeNull();
  expect(attentionNeeded(c)).toBe(true);
  nell.escortMeeting.answer = { verdict: 'assented' } as never;
  expect(companyComing(c, 'tamar')).toBe('nell');
  expect(attentionNeeded(c)).toBe(false);
  // Nell asks the same question herself: going to Tamar answers it.
  nell.asks = { at: c.minute };
  expect(attentionNeeded(c)).toBe(false);
  nell.asks = null;
  // A second person who asks is a new question, even while the first has company coming.
  memberState(c, 'bilal').asks = { at: c.minute };
  expect(openAsks(c).map((m) => m.id)).toEqual(['bilal']);
  expect(attentionWords(c)).toBe('Bilal wants to go down.');
  expect(askingWords(c)).toBe('Bilal wants to go down.');
  // Nobody is coming any more: the first question is open again.
  nell.escortMeeting = undefined;
  expect(askingWords(c)).toBe('Tamar Vale and Bilal want to go down.');
  for (const m of c.members) m.asks = { at: c.minute };
  expect(askingWords(c)).toBe('Everyone wants to go down.');
  c.leader.move = {
    leg: c.leader.pos.leg,
    dir: 'down',
    fromT: 0.8,
    toT: 0,
    start: c.minute,
    end: c.minute + 60,
  } as never;
  expect(openAsks(c)).toEqual([]);
});

it('takes a yes to waiting as an answer, and a no as none', () => {
  memberState(c, 'tamar').asks = { at: c.minute };
  c.inputs.push({ t: 'say', to: 'tamar', act: 'wait', force: 'ask', at: c.minute });
  const line = { at: c.minute, who: 'tamar', input: c.inputs.length - 1, reason: '', says: '' };
  c.lines.push({ ...line, verdict: 'refused' });
  expect(openAsks(c)).toHaveLength(1);
  c.lines.push({ ...line, verdict: 'assented' });
  expect(openAsks(c)).toHaveLength(0);
});

it('lets time go on while the leader walks to the person who is hurt', () => {
  const wren = memberState(c, 'wren');
  const leg = wren.pos.leg as string;
  wren.injuries.push({ at: c.minute, leg, severity: 0.5 } as never);
  expect(attentionWords(c)).toBe('Someone is hurt.');
  // Wren asks for company as well, and so does Oskar, who cannot hear an answer from here.
  wren.asks = { at: c.minute };
  memberState(c, 'oskar').asks = { at: c.minute };
  expect(openAsks(c)).toHaveLength(2);
  c.leader.near = 'wren';
  expect(hurtCall(c)?.who).toBe('wren');
  expect(attentionNeeded(c)).toBe(false);
});

it('lets time go on while the person who is hurt walks down', () => {
  const wren = memberState(c, 'wren');
  const leg = wren.pos.leg as string;
  wren.injuries.push({ at: c.minute, leg, severity: 0.2 } as never);
  expect(attentionNeeded(c)).toBe(true);
  wren.move = { leg, dir: 'down', fromT: 0.2, toT: 0, start: c.minute, end: c.minute + 30 } as never;
  expect(hurtCall(c)?.who).toBe('wren');
  expect(attentionNeeded(c)).toBe(false);
});

it('does not hold time only because the leader waits for people to catch up', () => {
  c.leader.move = { leg: c.leader.pos.leg, dir: 'up', fromT: 0.8, start: c.minute, minutes: 60 } as never;
  expect(waitingFor(c).length).toBeGreaterThan(0);
  expect(haltReason(c)).toMatch(/to catch up/);
  expect(attentionNeeded(c)).toBe(false);
});

it('walks on to the hut when the last person out, whom the leader walked beside, is home', () => {
  const last = memberState(c, 'oskar');
  for (const m of c.members) if (m !== last) m.homeAt = c.minute;
  last.homeAt = c.minute;
  c.leader.near = 'oskar';
  step(c);
  expect(c.leader.move?.dir).toBe('down');
  expect(c.journal.at(-1)?.text).toBe('Oskar was back at the hut. You walked on down.');
});

it('stops and says so when somebody else is still out', () => {
  memberState(c, 'oskar').homeAt = c.minute;
  c.leader.near = 'oskar';
  step(c);
  expect(c.leader.move).toBeNull();
  expect(c.journal.some((j) => j.text === 'Oskar was back at the hut. You stopped where you were.')).toBe(
    true,
  );
});

it('does not stop Skip for hearing and food once everybody walks home', () => {
  const tamar = memberState(c, 'tamar');
  const change = () => {
    const [stamp, facts] = [skipEventStamp(c), skipFacts(c)];
    tamar.rations = tamar.rations ? 0 : 1;
    tamar.pos = { ...tamar.pos, t: tamar.pos.t === 0.8 ? 0 : 0.8 } as never;
    return { stopped: skipEventStamp(c) !== stamp, words: skipStopWords(facts, c) };
  };
  expect(change()).toEqual({ stopped: true, words: expect.stringContaining('Tamar Vale') });
  c.leader.turnedAt = c.minute;
  for (const m of c.members) m.turnedAt = c.minute;
  expect(change()).toEqual({ stopped: false, words: '' });
  expect(change()).toEqual({ stopped: false, words: '' });
  // Somebody turned round again: it matters once more.
  memberState(c, 'nell').turnedAt = null;
  expect(change().stopped).toBe(true);
});

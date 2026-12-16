import { expect, it } from 'vitest';
import { type ClimbState, startClimb } from '../src/sim/climb.ts';
import { eventStamp, playbackRate, skipEventStamp, skipFacts, skipStops } from '../src/ui/playback.ts';

const copy = (c: ClimbState): ClimbState => structuredClone(c);

it('skip ignores ambient words while the ordinary event stamp still observes them', () => {
  const c = startClimb(41, 3);
  const before = skipEventStamp(c);
  const ordinary = eventStamp(c);
  c.lines.push({
    at: c.minute,
    who: 'nell',
    input: -1,
    verdict: 'heard',
    reason: '',
    says: 'The light is changing.',
  });
  c.journal.push({ at: c.minute, who: 'nell', text: 'Nell watched the changing light.' });
  expect(skipEventStamp(c)).toBe(before);
  expect(eventStamp(c)).not.toBe(ordinary);
});

it('skip stops for the answer of one person, a slip, a turn, a summit and a wish to go down', () => {
  const c = startClimb(41, 3);
  c.inputs.push({ t: 'say', to: 'nell', act: 'rest', force: 'ask', at: c.minute });
  const before = skipEventStamp(c);
  const reply = copy(c);
  reply.lines.push({
    at: c.minute,
    who: 'nell',
    input: 0,
    verdict: 'refused',
    reason: 'tired',
    says: 'Not yet.',
  });
  const slip = copy(c);
  slip.journal.push({ at: c.minute, who: 'nell', text: 'Nell slipped on the ice wall.' });
  const injury = copy(c);
  injury.members[0]?.injuries.push({ at: c.minute, severity: 0.4, leg: 'meadow', caught: false });
  const turn = copy(c);
  turn.journal.push({ at: c.minute, who: 'nell', text: 'Nell turned for home from the meadow.' });
  const call = copy(c);
  call.journal.push({
    at: c.minute,
    who: 'nell',
    text: 'Nell wanted to go down, and asked who would come.',
  });
  const summit = copy(c);
  const climber = summit.members[0];
  if (!climber) throw new Error('Missing member');
  climber.summitAt = c.minute;
  for (const changed of [reply, slip, injury, turn, call, summit])
    expect(skipEventStamp(changed)).not.toBe(before);
  expect(skipStops(skipFacts(c), copy(c))).toBe(false);
});

it('skip does not stop for what needs no answer: an arrival, everyone’s replies, the meadow grass', () => {
  const c = startClimb(41, 3);
  c.inputs.push({ t: 'say', to: 'all', act: 'climb', force: 'ask', at: c.minute });
  const before = skipFacts(c);
  const home = copy(c);
  home.members[0]!.homeAt = c.minute;
  home.journal.push({ at: c.minute, who: 'tamar', text: 'Tamar Vale was back at the hut.' });
  const replies = copy(c);
  replies.lines.push({ at: c.minute, who: 'nell', input: 0, verdict: 'assented', reason: '', says: 'Yes.' });
  const grass = copy(c);
  grass.journal.push({ at: c.minute, text: 'The meadow grass was soaked.', story: true });
  for (const changed of [home, replies, grass]) expect(skipStops(before, changed)).toBe(false);
  // The same reply from the one person you asked does stop it.
  const one = copy(replies);
  one.inputs[0] = { t: 'say', to: 'nell', act: 'climb', force: 'ask', at: c.minute };
  expect(skipStops(before, one)).toBe(true);
});

it('skip observes the promised hour without treating every passing minute as an event', () => {
  const c = startClimb(41, 3);
  c.promise = { at: c.minute, hour: 12, hearers: c.members.map((member) => member.id), status: 'open' };
  c.minute = c.day * 1440 + 12 * 60 - 2;
  const before = skipFacts(c);
  c.minute++;
  expect(skipStops(before, c)).toBe(false);
  c.minute++;
  expect(skipStops(before, c)).toBe(true);
  // To lead on is an answer as well as to turn.
  c.inputs.push({ t: 'lead', dir: 'up', at: c.minute + 1 });
  c.minute++;
  expect(skipStops(before, c)).toBe(false);
});

it('menu speed overrides retain attention and reading holds, and skip uses its own rate', () => {
  expect(playbackRate(false, false, false, false)).toBe(0.8);
  expect(playbackRate(false, false, false, false, 'slow')).toBe(0.15);
  expect(playbackRate(false, false, false, false, 'fast')).toBe(2.4);
  expect(playbackRate(false, false, true, true, 'fast')).toBe(1200);
  expect(playbackRate(false, true, false, false, 'fast')).toBe(0.25); // reading slows, never stops or speeds up
  expect(playbackRate(true, false, false, true, 'fast')).toBe(0);
  expect(playbackRate(false, false, false, true, 'slow')).toBe(1200);
});

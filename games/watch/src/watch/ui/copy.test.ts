import { expect, it } from 'vitest';
import { answerReason } from '../sim/actor-world.ts';
import { readWords, requestReason } from '../sim/moments.ts';
import { newGame, refusedPosting } from '../sim/night.ts';
import { rosterMark } from './words.ts';

const s = newGame(1);

it('names the person in a reading and says once how sure the Keeper is', () => {
  expect(readWords(s, 'samira', { word: 'likely', confidence: 0.2 })).toBe('Samira might agree.');
  expect(readWords(s, 'samira', { word: 'likely', confidence: 0.5 })).toBe('Samira will probably agree.');
  expect(readWords(s, 'samira', { word: "won't", confidence: 0.5, why: 'asleep' })).toBe(
    'Samira will probably not agree. She is asleep.',
  );
  expect(readWords(s, 'kian', { word: 'unsure', confidence: 0.2, why: 'need:food' })).toBe(
    'Kian might agree. He needs to eat first.',
  );
});

it('keeps an occupied post factual rather than inventing a reply', () => {
  expect(readWords(s, 'kian', { word: 'unsure', confidence: 1, why: 'someone else stands there now' })).toBe(
    'Someone else stands there now.',
  );
});

it('gives the reason the simulation recorded, with the right pronoun, and makes none up', () => {
  for (const code of [
    'curiosity:unknown',
    'not-sleepy',
    'need:safety',
    'norm:keep-watch',
    'capacity:moving',
  ]) {
    expect(requestReason(s, 'samira', code)).toMatch(/^She [^:{}]+\.$/);
    expect(requestReason(s, 'kian', code)).toMatch(/^He [^:{}]+\.$/);
  }
  expect(requestReason(s, 'samira', 'social:idris')).toBe('She wanted to be with Idris.');
  expect(requestReason(s, 'samira', undefined)).toBe('She gave no reason.');
  expect(requestReason(s, 'samira', 'a-code-from-later')).toBe('She gave no reason.');
  expect(
    refusedPosting(s, 'samira', {
      verdict: 'modified',
      section: 'east',
      chosen: 'flee',
      reason: 'need:safety',
      stood: true,
    }),
  ).toBe('Samira left the east wall and went down to the hall. She wanted to get to safety.');
  expect(
    refusedPosting(s, 'samira', {
      verdict: 'refused',
      section: 'west',
      chosen: 'sleep',
      reason: 'asleep',
      stood: true,
    }),
  ).toBe('Samira had fallen asleep and did not guard the west wall.');
  expect(
    refusedPosting(s, 'samira', {
      verdict: 'refused',
      section: 'west',
      chosen: 'sleep',
      reason: 'fear',
      stood: true,
    }),
  ).toBe('Samira left the west wall and went home to sleep. She thought the west wall was too dangerous.');
  // Someone who found the place taken did not refuse.
  expect(
    refusedPosting(s, 'samira', {
      verdict: 'refused',
      section: 'gate',
      chosen: 'post:west-1',
      reason: 'unavailable',
      holder: 'kian',
      stood: false,
    }),
  ).toBe(
    'Samira could not guard the Gate and went to the west wall. Kian was already standing in her place.',
  );
});

it('marks only what the Keeper can see of a watcher, and never calls an absent one posted', () => {
  const w = {
    post: 'gate-1',
    place: 'gate-1',
    lit: true,
    posture: 'stand',
    limp: false,
    signs: null,
  } as const;
  expect(rosterMark(w)).toMatchObject({ word: null, label: 'at the post' });
  expect(rosterMark({ ...w, posture: 'frozen' }).word).toBe('frozen');
  expect(rosterMark({ ...w, posture: 'doze' }).word).toBe('asleep');
  expect(rosterMark({ ...w, posture: 'down' }).word).toBe('down');
  expect(rosterMark({ ...w, lit: false, posture: 'figure' })).toMatchObject({
    word: null,
    label: 'at a dark post',
  });
  expect(rosterMark({ ...w, post: null, place: 'home' }).word).toBe('at home');
  expect(rosterMark({ ...w, post: null, place: 'hall' }).word).toBe('in the hall');
});

it('gives what set the choice above the thing asked, not the best thing about the choice', () => {
  const said = {
    voiceId: 'keeper',
    verdict: 'deferred',
    reason: 'curiosity:unknown',
    decidedBy: { kind: 'term', source: 'need:sleep', margin: 0.1 },
  } as const;
  expect(answerReason(said)).toBe('need:sleep');
  expect(answerReason({ ...said, decidedBy: { kind: 'inertia', margin: 0.1 } })).toBe('inertia');
  // A choice that no score decided has no reason to give.
  expect(
    answerReason({ voiceId: 'keeper', verdict: 'modified', reason: 'curiosity:unknown' }),
  ).toBeUndefined();
  expect(answerReason({ voiceId: 'keeper', verdict: 'refused', reason: 'asleep' })).toBe('asleep');
});

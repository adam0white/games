import { expect, it } from 'vitest';
import { readWords } from '../sim/moments.ts';
import { rosterMark, watchWords } from './words.ts';

it('keeps prediction uncertainty once and attributes imagined replies', () => {
  expect(watchWords(readWords({ word: 'likely', confidence: 0.2 }))).toBe('The watcher might agree.');
  expect(watchWords(readWords({ word: 'likely', confidence: 0.5 }))).toBe('The watcher will probably agree.');
  expect(watchWords(readWords({ word: "won't", confidence: 0.5, why: '“I’m asleep.”' }))).toBe(
    'The watcher will probably not agree. The watcher may be asleep.',
  );
  expect(watchWords(readWords({ word: 'unsure', confidence: 0.2, why: '“I am tired.”' }))).toBe(
    'The watcher might agree. The Keeper imagines the reply: “I am tired.”',
  );
});

it('keeps an occupied post factual rather than inventing a reply', () => {
  expect(watchWords(readWords({ word: 'unsure', confidence: 1, why: 'someone else stands there now' }))).toBe(
    'Someone else stands there now.',
  );
});

it('never prints a bare reason code kept in an older chronicle', () => {
  for (const code of ['curiosity:unknown', 'not-sleepy', 'need:safety', 'norm:keep-watch'])
    expect(watchWords(`The watcher might agree, maybe. (${code})`)).toMatch(
      /^The watcher might agree\. (?:They|That|Someone) [^:]+\.$/,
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

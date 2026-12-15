import { describe, expect, it } from 'vitest';
import { dawnOutcome, grainCondition, looksWords, thawProgress, winterWatchMarks } from './words.ts';

describe('the winter goal in approximate words', () => {
  it('relates grain to spring food without promising safety', () => {
    expect(grainCondition({ grain: 0, need: 5 })).toContain('no grain left');
    expect(grainCondition({ grain: 4, need: 5 })).toContain('households may leave');
    expect(grainCondition({ grain: 5, need: 5 })).toContain('none to spare');
    expect(grainCondition({ grain: 12, need: 5 })).toContain('plenty');
  });
  it('separates the last played watch from the rest of winter', () => {
    const winter = { night: 1, nights: 7, why: '', question: null };
    expect(thawProgress({ winter, phase: 'dusk' })).toContain('still far off');
    expect(thawProgress({ winter, phase: 'dusk' })).toContain('7 nights left to guard, counting this one');
    expect(thawProgress({ winter, phase: 'dawn' })).toContain('6 nights left to guard');
    expect(thawProgress({ winter: { ...winter, night: 5 }, phase: 'night' })).toContain(
      '3 nights left to guard',
    );
    expect(thawProgress({ winter: { ...winter, night: 7 }, phase: 'night' })).toContain(
      'last night you guard',
    );
    expect(thawProgress({ winter: { ...winter, night: 7 }, phase: 'dawn' })).toContain(
      'nights on the wall are over',
    );
    expect(thawProgress({ winter: { ...winter, night: 7 }, phase: 'dawn' })).toContain('keeps its own watch');
  });
  it('counts only controlled watches and handles one remaining watch and the thaw', () => {
    const winter = { night: 1, nights: 1, why: '', question: null };
    for (const phase of ['dusk', 'night'] as const) {
      expect(thawProgress({ winter, phase })).toContain('1 night left to guard, counting this one');
    }
    expect(thawProgress({ winter: { ...winter, nights: 2 }, phase: 'dawn' })).toContain(
      '1 night left to guard',
    );
    for (const phase of ['dawn', 'thaw'] as const) {
      expect(thawProgress({ winter, phase })).toContain('nights on the wall are over');
      expect(thawProgress({ winter, phase })).not.toContain('1 night');
    }
  });
});

describe('the morning outcome', () => {
  it('distinguishes a held night, a harmless crossing, a small loss and a serious breach', () => {
    const dawn = { grainBefore: 20, grainAfter: 20, crossed: false };
    expect(dawnOutcome(dawn)).toBe('The wall held. No grain was lost.');
    expect(dawnOutcome({ ...dawn, crossed: true })).toBe('The wall was crossed. No grain was lost.');
    expect(dawnOutcome({ ...dawn, crossed: true, grainAfter: 18 })).toContain('2 of 20 sacks of grain.');
    expect(dawnOutcome({ ...dawn, crossed: true, grainAfter: 12 })).toContain('8 of 20 sacks of grain.');
  });
  it('says an empty store lost nothing because nothing was there', () => {
    const empty = { grainBefore: 0, grainAfter: 0 };
    expect(dawnOutcome({ ...empty, crossed: true })).toBe(
      'The wall was crossed, but the grain store was already empty.',
    );
    expect(dawnOutcome({ ...empty, crossed: false })).toBe('The wall held. The grain store is empty.');
  });
  it('states the amount when attackers took half a small store', () => {
    expect(dawnOutcome({ grainBefore: 6, grainAfter: 3, crossed: true })).toContain('3 of 6 sacks');
  });
  it('draws coarse watched-night progress without claiming the thaw has arrived', () => {
    const winter = { night: 1, nights: 8, why: '', question: null };
    expect(winterWatchMarks({ winter, phase: 'dawn' })).toBe(1);
    expect(winterWatchMarks({ winter: { ...winter, night: 4 }, phase: 'dawn' })).toBe(2);
    expect(winterWatchMarks({ winter: { ...winter, night: 7 }, phase: 'dawn' })).toBe(3);
    expect(winterWatchMarks({ winter: { ...winter, night: 8 }, phase: 'dawn' })).toBe(4);
    expect(thawProgress({ winter: { ...winter, night: 8 }, phase: 'dawn' })).toContain('keeps its own watch');
  });
});

it('says what the light shows of someone who may leave, and nothing of someone in the dark', () => {
  expect(looksWords('Kian', { tired: true, afraid: true, hurt: false })).toBe(
    'In the light Kian looks afraid and tired.',
  );
  expect(looksWords('Kian', { tired: false, afraid: false, hurt: false })).toBeNull();
  expect(looksWords('Kian', null)).toBeNull();
});

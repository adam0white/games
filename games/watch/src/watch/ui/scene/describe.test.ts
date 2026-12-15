import { expect, describe as group, it } from 'vitest';
import { describe } from './describe.ts';
import { SAMPLE_SCENES, sampleNight, sampleNightAt } from './sample.ts';
import { emptyScene } from './types.ts';

group('describe', () => {
  it('gives one sentence per wall, west to east, then the village', () => {
    const lines = describe(SAMPLE_SCENES.wolf());
    expect(lines).toHaveLength(5);
    expect(lines.map((l) => l.split(':')[0])).toEqual([
      'West wall',
      'Gate',
      'Mill wall',
      'East wall',
      'Village',
    ]);
    expect(lines[2]).toBe(
      'Mill wall: Samira keeps watch, the lantern lights this wall and wolves are close.',
    );
    expect(lines[3]).toBe('East wall: Danyal stands in the dark and something moves in the dark far off.');
    expect(lines[4]).toBe(
      'Village: The store holds the food and the seed. The bell rope is sound. Some windows are still lit.',
    );
  });

  it('says where a posted watcher really is, what is at the wall, and what was lost', () => {
    const lines = describe(SAMPLE_SCENES.trouble());
    expect(lines[1]).toBe(
      'Gate: Tamar keeps watch but looks tired, Kian is frozen with fear, the lantern lights this wall and a thief is at the foot of the wall.',
    );
    expect(lines[2]).toBe(
      'Mill wall: Samira is posted here but is in the hall and there are tracks in the snow beyond it.',
    );
    expect(lines[3]).toBe(
      'East wall: Danyal is posted here but has gone home, something is at the foot of the wall and this wall was crossed tonight.',
    );
    expect(lines[4]).toContain('sacks have been taken tonight');
    expect(lines[4]).toContain('The bell rope is fraying');
  });

  it('covers an empty village and a fallen wall', () => {
    const s = emptyScene();
    for (const w of s.walls) if (w.id === 'east') w.fallen = true;
    const lines = describe(s);
    expect(lines[0]).toBe('West wall: Nobody is posted.');
    expect(lines[1]).toBe('Gate: Nobody is posted and the lantern lights this wall.');
    expect(lines[3]).toBe('East wall: this stretch has fallen and cannot be stood.');
  });

  it('prints no numbers and always ends each sentence, through the whole sample night', () => {
    const steps = sampleNight();
    for (const step of steps)
      for (const line of describe(sampleNightAt(step.at, steps))) {
        expect(line).not.toMatch(/\d/);
        expect(line).toMatch(/\.$/);
        expect(line).not.toMatch(/undefined|null|NaN/);
      }
  });
});

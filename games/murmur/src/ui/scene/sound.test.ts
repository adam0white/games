import { describe, expect, it } from 'vitest';
import { CUES, createSound, MASTER_GAIN } from './sound.ts';

describe('sound', () => {
  it('names the cues the brief asks for', () => {
    expect([...CUES].sort()).toEqual([
      'agree',
      'alarm',
      'brakes',
      'clink',
      'drum',
      'pencil',
      'refuse',
      'scanner',
      'tick',
    ]);
    expect(MASTER_GAIN).toBeGreaterThan(0);
    expect(MASTER_GAIN).toBeLessThanOrEqual(1);
  });

  it('makes no audio context until sound is on and a gesture has happened', () => {
    let made = 0;
    const g = globalThis as { AudioContext?: unknown };
    const before = g.AudioContext;
    g.AudioContext = class {
      constructor() {
        made += 1;
        throw new Error('not in node');
      }
    };
    try {
      const sound = createSound();
      for (const cue of CUES) sound.play(cue);
      sound.ambience('bus');
      expect(made).toBe(0);
      sound.gesture();
      sound.play('tick');
      expect(made).toBe(0);
      sound.setOn(true);
      expect(made).toBe(1);
      // A context that cannot be made is a silent scene, not an error.
      expect(() => sound.play('alarm')).not.toThrow();
      sound.setOn(false);
      sound.destroy();
    } finally {
      g.AudioContext = before;
    }
  });
});

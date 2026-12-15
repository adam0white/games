import { describe, expect, it } from 'vitest';
import { newGame } from '../src/sim/dam.ts';
import { sceneHit } from '../src/ui/scene.ts';

describe('scene selection in the space left above the responses', () => {
  it('maps a dam tap correctly when the scene shrinks vertically', () => {
    const run = newGame(7);
    // The 360×236 drawing fits at half size, centred in a 336×118 canvas.
    expect(sceneHit(run, 78 + 100 * 0.5, 100 * 0.5, 336, 118)).toBe('dam');
    expect(sceneHit(run, 10, 50, 336, 118)).toBeNull();
  });
});

it('keeps the lightning label clear of the words above the level line', async () => {
  const { flashLabelY } = await import('../src/ui/scene.ts');
  for (let level = 62; level <= 214; level++)
    for (let flash = 62; flash <= 214; flash++) {
      const y = flashLabelY(flash, level);
      // The level words fill from 34 above its line to 3 above it; the label is 10 up and 3 down.
      expect(y + 3 < level - 34 || y - 10 > level - 3, `${flash} and ${level}`).toBe(true);
      expect(Math.abs(y - flash)).toBeLessThanOrEqual(34);
    }
});

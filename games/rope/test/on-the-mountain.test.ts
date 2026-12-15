import { expect, it, vi } from 'vitest';
import { newSeason } from '../src/sim/season.ts';

vi.mock('pixi.js', () => ({
  Application: class {},
  Container: class {},
  Graphics: class {},
  Text: class {},
}));

it('draws nobody on the mountain who is back at the hut', async () => {
  const { onTheMountain } = await import('../src/ui/scene.ts');
  const c = newSeason(7).climb;
  expect(onTheMountain(c)).toHaveLength(5);
  c.members[1]!.homeAt = c.minute;
  expect(onTheMountain(c).map((m) => m.id)).not.toContain(c.members[1]!.id);
  expect(onTheMountain(c)).toHaveLength(4);
}, 30_000);

// @vitest-environment happy-dom
import { beforeEach, expect, it, vi } from 'vitest';
import { keepPace, paceFrom, readPace } from '../src/ui/pace.ts';

beforeEach(() => localStorage.clear());

it.each([
  ['?labPace=0.1&labRunSource=agent', 0.1],
  ['?labRunSource=agent&labPace=0.5', 0.5],
  ['?labPace=0.1', 1],
  ['?labPace=0.1&labRunSource=player', 1],
  ['?labRunSource=agent', 1],
  ['?labPace=0.05&labRunSource=agent', 1],
  ['?labPace=3&labRunSource=agent', 1],
  ['?labPace=slow&labRunSource=agent', 1],
])('reads the tester’s clock from %s', (search, pace) => {
  expect(paceFrom(search)).toBe(pace);
});

it('slows only the game’s clock', async () => {
  window.history.replaceState({}, '', '/glance/?labPace=0.1&labRunSource=agent');
  vi.resetModules();
  const slowed = await import('../src/ui/pace.ts');
  expect(slowed.labPace).toBe(0.1);
  expect(slowed.gameTime(5000)).toBeCloseTo(500);
  window.history.replaceState({}, '', '/glance/');
});

it('keeps the slowed clock after the lab client takes labRunSource out of the address, and tells the lab', async () => {
  window.history.replaceState({}, '', '/glance/?labPace=0.1&labRunSource=agent');
  vi.resetModules();
  const milestone = vi.fn();
  vi.doMock('@adam0white/lab-client', () => ({
    createLab: () => {
      window.history.replaceState({}, '', '/glance/?labPace=0.1');
      return { milestone };
    },
  }));
  await import('../src/ui/lab.ts');
  expect((await import('../src/ui/pace.ts')).labPace).toBe(0.1);
  expect(milestone).toHaveBeenCalledWith('labPace 0.1');
  vi.doUnmock('@adam0white/lab-client');
  window.history.replaceState({}, '', '/glance/');
});

it('keeps the chosen pace, and starts from Automatic without one or with an unknown one', () => {
  expect(readPace()).toBe('Automatic');
  keepPace('Slow');
  expect(readPace()).toBe('Slow');
  localStorage.setItem('glance-pace-v1', 'Faster');
  expect(readPace()).toBe('Automatic');
});

import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { dailyPlan, rotation, ROTATION_SWITCH } from '../src/instrument/wai-core.ts';
import { CEILINGS } from '../src/run.ts';

// Plans from the first live run through 2026-12-15, as origin/main produced them on 2026-12-08
// (JSON.stringify of dailyPlan(day, CEILINGS)). The original fixture ran through 2026-12-21.
const before: Record<string, string> = JSON.parse(
  readFileSync(new URL('./fixtures/plans-before-2026-12-16.json', import.meta.url), 'utf8'),
);
const DAY = 86_400_000;
const FIRST_DAY = Date.parse('2026-11-14T00:00:00Z');
const SWITCH = Date.parse('2026-12-16T00:00:00Z');

it('keeps every plan through 2026-12-15 byte-identical', () => {
  expect(Object.keys(before)).toHaveLength((SWITCH - FIRST_DAY) / DAY);
  for (let start = FIRST_DAY; start < SWITCH; start += DAY) {
    const day = new Date(start).toISOString().slice(0, 10);
    for (const at of [start, start + 22 * 3_600_000, start + DAY - 1])
      expect(JSON.stringify(dailyPlan(new Date(at), CEILINGS)), new Date(at).toISOString()).toBe(before[day]);
  }
});

it('drops the five archived games from 2026-12-16 00:00 UTC and keeps the remaining order', () => {
  const remaining = ['rope', 'glance', 'murmur', 'stairwell', 'pass', 'watch'];
  expect(ROTATION_SWITCH).toBe(SWITCH);
  expect(rotation(new Date(SWITCH)).map(({ id }) => id)).toEqual(remaining);
  for (let at = SWITCH; at < SWITCH + 3 * 366 * DAY; at += DAY) {
    const [focused] = dailyPlan(new Date(at), CEILINGS);
    const game = remaining[(at / DAY) % remaining.length];
    expect(focused?.game).toBe(game);
    expect(focused?.url).toBe(`https://pocketpicnic.party/${game}/?labRunSource=agent`);
  }
});

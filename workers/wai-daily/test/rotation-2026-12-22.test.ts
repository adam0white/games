import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { dailyPlan, ROTATION_SWITCH } from '../src/instrument/wai-core.ts';
import { CEILINGS } from '../src/run.ts';

// Every plan from the first live run (2026-11-14) to the last day before the switch, as origin/main produced
// it on 2026-12-08 before the switch existed (JSON.stringify of dailyPlan(day, CEILINGS)). A failure here
// means a day already played, or due before the switch, changed.
const before: Record<string, string> = JSON.parse(
  readFileSync(new URL('./fixtures/plans-before-2026-12-22.json', import.meta.url), 'utf8'),
);
const DAY = 86_400_000;

it('keeps every plan before 2026-12-22 byte-identical', () => {
  const days = Object.keys(before);
  expect(days[0]).toBe('2026-11-14');
  expect(days.at(-1)).toBe('2026-12-21');
  for (const [day, plan] of Object.entries(before)) {
    const start = Date.parse(`${day}T00:00:00Z`);
    for (const at of [start, start + 22 * 3_600_000, start + DAY - 1])
      expect(JSON.stringify(dailyPlan(new Date(at), CEILINGS)), `${day} ${new Date(at).toISOString()}`).toBe(plan);
  }
});

it('drops smallworks and neighbours from 2026-12-22 00:00 UTC on', () => {
  expect(ROTATION_SWITCH).toBe(Date.parse('2026-12-22T00:00:00Z'));
  // The last second before the switch still draws from the old list (a pin above); the first second after does not.
  expect(dailyPlan(new Date(ROTATION_SWITCH - 1), CEILINGS)[0]?.game).toBe(JSON.parse(before['2026-12-21']!)[0].game);
  const seen = new Set<string>();
  for (let at = ROTATION_SWITCH; at < ROTATION_SWITCH + 3 * 366 * DAY; at += DAY) {
    const [focused] = dailyPlan(new Date(at), CEILINGS);
    seen.add(focused!.game);
    expect(focused!.url).toBe(`https://play.adamwhite.work/${focused!.game}/?labRunSource=agent`);
  }
  expect(seen.has('smallworks')).toBe(false);
  expect(seen.has('neighbours')).toBe(false);
  // Every other game in the old rotation still comes round, and so does watch (registered 2026-12-15; the pins above
  // show it changes no plan before the switch).
  expect([...seen].sort()).toEqual(['glance', 'lefthand', 'murmur', 'pass', 'rope', 'stairwell', 'warren', 'watch', 'word']);
});

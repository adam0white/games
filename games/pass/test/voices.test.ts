/** Every cook has their own sentences in service. Nobody borrows a line from somebody else. */
import { expect, it } from 'vitest';
import { FOUNDERS, HIRES } from '../src/sim/cooks.ts';
import { VOICES } from '../src/sim/voices.ts';

/** Every sentence of a voice, with the same place, time, table and job for everybody. */
function lines(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (typeof value === 'function') {
    const places = /table/iu.test(String(value).split('=>')[0] ?? '') ? [4] : ['the grill', 'the cold side'];
    return places.map((place) => (value as (a: unknown, b: string) => string)(place, '21:30'));
  }
  return Object.values(value as object).flatMap(lines);
}

it('gives every cook a voice of their own', () => {
  const ids = [...FOUNDERS.map((c) => c.id), ...HIRES.map((c) => c.id)];
  expect(ids.length).toBeGreaterThan(7);
  for (const id of ids) expect(VOICES[id], id).toBeDefined();
  const owner = new Map<string, string>();
  for (const id of ids)
    for (const line of new Set(lines(VOICES[id]))) {
      expect(owner.get(line), `“${line}” is said by ${owner.get(line)} and ${id}`).toBeUndefined();
      owner.set(line, id);
      expect(line, id).not.toMatch(/undefined|\$\{|\[object/u);
      // Two rows on a phone.
      expect(line.length, line).toBeLessThanOrEqual(95);
    }
});

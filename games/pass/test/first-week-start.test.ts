/** “Begin at the second week” and “Begin at the first party” play a week before the player sees anything. */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { expect, it, vi } from 'vitest';
import { FIRST_WEEKS, paidFirstWeekSlices } from '../src/sim/firstweek.ts';
import { fingerprint, type GameState } from '../src/sim/kitchen.ts';
import { drain } from '../src/sim/slices.ts';
import { readyFirstSunday, startFile } from '../src/ui/ready-starts.ts';

it('tries another story when the helper ends the week short, instead of failing the start', () => {
  const tried: number[] = [];
  const start = (short: number, pace?: 'nevin') =>
    drain(
      paidFirstWeekSlices(0.99, pace, function* (seed) {
        tried.push(seed);
        yield 1;
        if (tried.length <= short) throw new Error('The first week ended short.');
        return { seed } as GameState;
      }),
    );
  for (const pace of [undefined, 'nevin'] as const) {
    const seeds = FIRST_WEEKS[pace ?? 'usual'];
    expect(new Set(seeds).size).toBe(seeds.length);
    expect(seeds.length).toBeGreaterThan(3);
    tried.length = 0;
    expect(start(2, pace).seed).toBe(tried[2]);
    expect(tried).toEqual([seeds.at(-1), seeds[0], seeds[1]]);
  }
});

const file = async (name: string) => {
  const bytes = readFileSync(new URL(`../src/starts/${name}`, import.meta.url));
  return new Uint8Array(bytes).buffer;
};

it('opens every prepared first week on its paid Sunday', async () => {
  const names: string[] = [];
  for (const pace of [undefined, 'nevin'] as const)
    for (const [i, seed] of FIRST_WEEKS[pace ?? 'usual'].entries()) {
      names.push(startFile(seed, pace));
      const s = await readyFirstSunday(i / 5, pace, file);
      if (!s) throw new Error(`${startFile(seed, pace)} did not open. Run \`pnpm run starts\`.`);
      expect(s.seed).toBe(seed);
      expect(s.phase).toBe('sunday');
      expect(s.reports.some((r) => r.bill?.week === 1 && r.bill.paid)).toBe(true);
      expect(s.inputs.some((x) => x.kind === 'pace')).toBe(pace === 'nevin');
    }
  expect(readdirSync(new URL('../src/starts/', import.meta.url)).sort()).toEqual(names.sort());
});

it('plays the week when a prepared file is missing or comes from other rules or another framework', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const copy = JSON.parse(
    gunzipSync(new Uint8Array(await file(startFile(FIRST_WEEKS.usual[0] as number)))).toString(),
  );
  const changed = (value: unknown) => async () => new Uint8Array(gzipSync(JSON.stringify(value))).buffer;
  expect(await readyFirstSunday(0, undefined, changed(copy))).not.toBeNull();
  for (const read of [
    () => Promise.reject(new Error('offline')),
    changed({ ...copy, state: { ...copy.state, version: 'pass@21' } }),
    changed({ ...copy, host: { ...copy.host, schema: 'pass-hf4/3' } }),
    changed({ ...copy, run: { ...copy.run, engine: { ...copy.run.engine, build: 'another' } } }),
  ])
    expect(await readyFirstSunday(0, undefined, read)).toBeNull();
  expect(warn).toHaveBeenCalledTimes(4);
  warn.mockRestore();
});

// One whole week, played: any change to the rules, the words or the helper shows here.
it('the prepared files are current (if this fails, run `pnpm run starts` in games/pass)', async () => {
  const ready = await readyFirstSunday(0, undefined, file);
  if (!ready) throw new Error('The prepared file did not open.');
  const digest = (s: GameState) => createHash('sha256').update(fingerprint(s)).digest('hex');
  expect(digest(ready)).toBe(digest(drain(paidFirstWeekSlices(0))));
}, 600_000);

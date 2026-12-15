import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { WatchActors } from './hf4.ts';
import { publicFixture } from './public-fixture.ts';
import { PageOpening, type Snapshot, WatchRun } from './run.ts';

afterEach(() => vi.restoreAllMocks());

let page = '';
const read = (): Snapshot => JSON.parse(page);
const differs = 'The Watch save differs from its complete input log.';

beforeAll(() => {
  const run = new WatchRun(7);
  run.input({ k: 'start' });
  run.input({ k: 'begin' });
  for (let i = 0; i < 12; i++) run.step();
  page = run.snapshotText();
}, 60000);

it('opens a page by living it once, in slices, and goes on exactly as the run would', () => {
  const restore = vi.spyOn(WatchActors, 'restore');
  const opening = new PageOpening(read());
  const seen: number[] = [];
  let run: WatchRun | null = null;
  while (!run) {
    run = opening.work(() => true);
    seen.push(opening.progress);
  }
  expect(restore).not.toHaveBeenCalled();
  expect(seen.length).toBeGreaterThan(10);
  expect(seen).toEqual([...seen].sort((a, b) => a - b));
  expect(seen.at(-1)).toBe(1);
  expect(run.snapshotText()).toBe(page);
  const straight = WatchRun.resume(read());
  run.step();
  straight.step();
  expect(run.snapshotText()).toBe(straight.snapshotText());
}, 60000);

it.each<[string, (snap: Snapshot) => void]>([
  ['the grain', (snap) => (snap.state.grain += 1)],
  ["the people's present", (snap) => Object.assign(snap.state.actors.archive.archive.current, { at: 1 })],
  ["the people's history", (snap) => Object.assign(snap.state.actors.archive.archive, { history: {} })],
  ['a hash', (snap) => Object.assign(snap.state.actors.archive.archive.hashes, { full: 'x' })],
])(
  'refuses a page with a change to %s',
  (_what, damage) => {
    const snap = read();
    damage(snap);
    expect(() => WatchRun.resume(snap)).toThrow();
  },
  60000,
);

it('refuses a page whose input log was changed or cut', () => {
  const moved = read();
  const last = moved.log.at(-1);
  if (last) last.m += 1;
  expect(() => WatchRun.resume(moved)).toThrow();
  const added = read();
  added.log.push({ m: added.state.minute, i: { k: 'lantern', section: 'east' } });
  expect(() => WatchRun.resume(added)).toThrow(differs);
}, 60000);

it('goes back to the dawn page when the day fails part way, and the day can be tried again', () => {
  const run = WatchRun.rebuilt({ seed: 7, log: [] }, publicFixture(1800));
  const before = run.snapshotText();
  const advance = WatchActors.prototype.advance;
  let left = 5;
  vi.spyOn(WatchActors.prototype, 'advance').mockImplementation(function (this: WatchActors, ...args) {
    if (left-- === 0) throw new Error('the day failed');
    return advance.apply(this, args);
  });
  expect(() => run.input({ k: 'toDusk' })).toThrow('the day failed');
  vi.restoreAllMocks();
  expect(run.passes).toBe(false);
  expect(run.snapshotText()).toBe(before);
  expect(run.beginPassing()).toBe(true);
  expect(() => run.snapshotText()).toThrow('no page to keep');
  while (!run.pass());
  expect(run.state.phase).toBe('dusk');
  expect(run.log.at(-1)?.i).toEqual({ k: 'toDusk' });
}, 120000);

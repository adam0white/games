import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { WATCH_OLD_SAVE, WatchActors } from './hf4.ts';
import { publicFixture } from './public-fixture.ts';
import { type Snapshot, WatchRun } from './run.ts';

afterEach(() => vi.restoreAllMocks());

let page = '';
const read = (): Snapshot => JSON.parse(page);

beforeAll(() => {
  const run = new WatchRun(7);
  run.input({ k: 'start' });
  run.input({ k: 'begin' });
  for (let i = 0; i < 12; i++) run.step();
  page = run.snapshotText();
}, 60000);

it('opens a page without living any of it again, and goes on as the run would', () => {
  const advance = vi.spyOn(WatchActors.prototype, 'advance');
  const input = vi.spyOn(WatchRun.prototype, 'input');
  const run = WatchRun.resume(read());
  expect(advance).not.toHaveBeenCalled();
  expect(input).not.toHaveBeenCalled();
  expect(run.snapshotText()).toBe(page);
  // The input log is kept for the lab; a wrong one changes nothing for the player.
  const other = WatchRun.resume({ ...read(), log: [] });
  for (let i = 0; i < 5; i++) {
    run.step();
    other.step();
  }
  expect(other.snapshotText()).toBe(JSON.stringify({ ...run.snapshot(), log: [] }));
}, 60000);

it.each<[string, (snap: Snapshot) => void]>([
  ['other rules', (snap) => (snap.scenario -= 1)],
  ['another framework build', (snap) => Object.assign(snap.state.actors.copy.run, { engine: 'other' })],
  ['people kept as a history', (snap) => Object.assign(snap.state.actors, { copy: undefined, archive: {} })],
])(
  'says that a page of %s was made in an earlier version',
  (_what, change) => {
    const snap = read();
    change(snap);
    expect(() => WatchRun.resume(snap)).toThrow(WATCH_OLD_SAVE);
  },
  60000,
);

it('goes on from a page kept on the way through the winter exactly as a winter never left', () => {
  const dawn = publicFixture(1800);
  dawn.winterNight = dawn.winter.nights;
  // Near the thaw, so that only a few days are lived.
  const straight = WatchRun.rebuilt({ seed: 7, log: [] }, dawn);
  let left = straight.branch();
  expect(straight.beginPassing()).toBe(true);
  expect(left.beginPassing()).toBe(true);
  let days = 0;
  let minute = left.state.minute;
  for (let parts = 0; days < 3; parts++) {
    if (parts > 2000) throw new Error('No day ended.');
    straight.pass();
    left.pass();
    if (!left.whole || left.state.minute === minute) continue;
    minute = left.state.minute;
    days += 1;
    left = WatchRun.resume(JSON.parse(left.snapshotText()));
    expect(left.passes).toBe(true);
  }
  expect(left.snapshotText()).toBe(straight.snapshotText());
}, 120000);

it('tells no part of a day as a page', () => {
  const run = WatchRun.rebuilt({ seed: 7, log: [] }, publicFixture(1800));
  expect(run.beginPassing()).toBe(true);
  run.pass();
  expect(run.whole).toBe(false);
  expect(() => run.snapshotText()).toThrow('no page to keep');
  while (!run.pass());
  expect(run.state.phase).toBe('dusk');
  expect(run.log.at(-1)?.i).toEqual({ k: 'toDusk' });
}, 120000);

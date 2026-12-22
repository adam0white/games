// node --test experiments/small/pitch/rebound.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { apply, clone, daily, snapshot } from './sim.js';
import { dailySeat, dailyTurn, replay } from './rebound.js';

const date = '2026-11-24', tomorrow = '2026-11-25', puzzle = daily(date);
const [first, second, goal] = puzzle.solution;
const old = { used: 2, solved: false };
const third = { used: 3, solved: false, chain: { day: date, try: 3, dirs: [first] } };

function tabs(record = old) {
  let day = date, disk = record && { daily: { [date]: record } }, writes = 0;
  const read = () => structuredClone(disk);
  const write = (source, next) => {
    writes++;
    disk = { ...source, daily: { ...source?.daily, [date]: next } };
    return true;
  };
  return {
    open: (save = write, memory) => dailyTurn(puzzle, read, save, { now: () => day, memory }),
    get saved() { return read()?.daily[date]; },
    get writes() { return writes; },
    midnight() { day = tomorrow; },
    replace(value) { disk.daily[date] = value; },
  };
}

test('old save, third try, reload after each rebound, one solved path and no extra try', () => {
  const t = tabs(), board = clone(puzzle.state);
  assert.equal(t.open().resumed, null);
  for (const d of puzzle.solution.slice(0, -1)) {
    apply(board, d);
    t.open().step(d);
    assert.equal(t.saved.used, 3);
    assert.deepEqual(snapshot(t.open().resumed), snapshot(board));
  }
  assert.equal(t.open().step(goal).board.how, 'goal');
  apply(board, goal);
  assert.deepEqual(t.saved, { used: 3, solved: true, path: board.log.slice(-3).map(e => e.slice(0, 2)) });
  assert.equal(t.open().step(goal), null);
  assert.equal(t.writes, 3);
});

test('midnight blocks a live continuation and a stale first tap, even with a date override', () => {
  for (const record of [old, third]) {
    const t = tabs(record), before = t.open();
    t.midnight();
    assert.equal(before.step(record.chain ? second : first), null);
    assert.equal(t.writes, 0);
    assert.equal(t.open().resumed, null);
    assert.equal(t.saved.chain, undefined);
  }
  const t = tabs();
  t.midnight();
  const override = t.open();
  for (const d of puzzle.solution) override.step(d);
  assert.equal(t.saved.solved, true, 'the fixed test date is still playable in one sitting');
});

test('invalid chains are discarded in full, preserving the try count and allowing a fresh try', () => {
  const base = { ...third.chain, try: 2 };
  for (const chain of [
    null, true, '0', [], {}, { ...base, extra: 1 }, { ...base, day: tomorrow },
    { ...base, try: 1 }, { ...base, try: '2' }, { ...base, try: 2.5 },
    ...[null, '0', [], ['0'], [false], [null], [-1], [8], [0.5], Array(500).fill(0),
      [first, 4], [first, 5], [first, 5, 0], puzzle.solution].map(dirs => ({ ...base, dirs })),
  ]) {
    const t = tabs({ ...old, chain }), turn = t.open();
    assert.equal(turn.resumed, null);
    assert.deepEqual(t.saved, old);
    turn.step(first);
    assert.deepEqual(t.saved, third);
  }
  for (const used of [0, 4, '2', 1.5]) assert.equal(replay(puzzle, { used, solved: false, chain: { ...base, try: used } }, date), null);
  for (const solved of [true, 0, null]) assert.equal(replay(puzzle, { ...third, solved }, date), null);
});

test('stale tabs cannot fork a try, resurrect a miss or repeat a goal, even without a lock or storage event', () => {
  const t = tabs(), a = t.open(), b = t.open();
  a.step(first);
  assert.equal(b.step(2), null);
  assert.deepEqual(t.saved, third);
  const c = t.open();
  a.step(second);
  assert.equal(c.step(2), null);
  const d = t.open();
  a.step(goal);
  assert.equal(d.step(goal), null);
  assert.equal(t.writes, 3);
  const miss = tabs(third), late = miss.open();
  miss.open().step(5);
  assert.deepEqual(miss.saved, { used: 3, solved: false });
  assert.equal(late.step(second), null);
  assert.equal(miss.open().step(first), null);
  assert.equal(miss.writes, 1);
});

test('a changed prefix of the same length or a corrupted prefix stops a live move', () => {
  for (const dirs of [[2], ['0']]) {
    const t = tabs(third), turn = t.open();
    t.replace({ ...third, chain: { ...third.chain, dirs } });
    assert.equal(turn.step(second), null);
    assert.equal(t.writes, 0);
  }
});

test('blocked storage plays in memory, a failed write on a saved try permits retry', () => {
  const page = tabs(null), deny = () => false;
  const start = page.open(deny);
  assert.equal(start.step(first).written, false);
  const blocked = page.open(deny, start.record);
  assert.ok(blocked.resumed);
  for (const d of [second, goal]) assert.equal(blocked.step(d).written, false);
  assert.equal(page.open(deny, blocked.record).step(first), null);
  assert.equal(blocked.record.used, 1);
  assert.equal(blocked.record.solved, true);
  const t = tabs(third), turn = t.open(() => false);
  assert.equal(turn.step(second).retry, true);
  assert.deepEqual(turn.record, third);
  assert.deepEqual(t.saved, third);
  assert.equal(t.open().step(second).written, true);
});

test('a second tab is read-only until the first leaves, with and without Web Locks', async () => {
  for (const browser of [navigator, {}, { get locks() { throw Error('denied'); } }]) {
    const owner = await dailySeat(date, browser);
    try { assert.equal(await dailySeat(date, browser), null); }
    finally { await owner.release(); }
    const next = await dailySeat(date, browser);
    assert.ok(next.active);
    await next.release();
  }
});

test('simultaneous entrants get only one writer', async () => {
  for (const browser of [navigator, {}]) {
    const owners = await Promise.all([dailySeat(date, browser), dailySeat(date, browser)]);
    try { assert.equal(owners.filter(o => o?.active).length, 1); }
    finally { for (const owner of owners) await owner?.release(); }
  }
});

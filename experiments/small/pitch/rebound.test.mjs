// node --test experiments/small/pitch/rebound.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { apply, clone, daily, snapshot } from './sim.js';
import { dailySeat, dailyTurn, replay, resultBoard } from './rebound.js';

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

test('a missing solved flag still permits a complete second try, including a reload', () => {
  const t = tabs({ used: 1 });
  t.open().step(first);
  assert.equal(t.saved.solved, false);
  const turn = t.open();
  assert.ok(turn.resumed);
  turn.step(second);
  turn.step(goal);
  assert.equal(t.saved.used, 2);
  assert.equal(t.saved.solved, true);
});

test('invalid try counts cannot start a turn', () => {
  for (const used of [null, false, true, '1', 1.5, -1, 4, undefined]) {
    const t = tabs({ used });
    assert.equal(t.open().step(first), null, String(used));
    assert.equal(t.writes, 0);
  }
});

async function storage(t, record = old, fields = {}) {
  const data = new Map([['pitch:v1', JSON.stringify({ daily: { [date]: record }, sound: true, ...fields })]]);
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const blocked = new Set();
  let homeWrites = 0;
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => data.get(key) ?? null,
    setItem(key, value) {
      if (key === 'hub:results') homeWrites++;
      if (blocked.has(key)) throw Error('full');
      data.set(key, value);
    },
  } });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else delete globalThis.localStorage;
  });
  // A fresh module gives each page its own in-memory save.
  const page = await import('./storage.js?' + encodeURIComponent(t.name));
  return {
    page, blocked,
    get save() { return JSON.parse(data.get('pitch:v1')); },
    get day() { return this.save.daily[date]; },
    get homeWrites() { return homeWrites; },
    get wins() { return JSON.parse(data.get('hub:results') ?? '{}').pitch?.wins ?? 0; },
    open: (tab = page) => tab.openDaily(puzzle, { active: true }, { now: () => date }),
  };
}

test('a queued goal, sound, name and ladder changes share the lock and merge their fields', async t => {
  const disk = await storage(t, third), turn = await disk.open();
  await turn.step(second);
  const before = disk.save, { match, setting } = disk.page;
  let writes;
  await navigator.locks.request('pitch:v1', () => {
    writes = [turn.step(goal), setting('sound', false), setting('name', 'Blue'), match(true, 0), match(true, 0)];
    assert.deepEqual(disk.save, before, 'none may write while another tab holds the lock');
  });
  await Promise.all(writes);
  assert.equal(disk.day.solved, true);
  assert.equal(disk.day.chain, undefined);
  assert.equal(disk.save.sound, false);
  assert.equal(disk.save.name, 'Blue');
  assert.equal(disk.save.wins, 2);
  assert.equal(disk.save.played, 2);
  assert.equal(await (await disk.open()).step(goal), null);
  assert.equal(disk.wins, 1);
});

test('without Web Locks two active tabs cannot replay a win or resume the other tab’s chain', async t => {
  const disk = await storage(t);
  t.mock.getter(navigator, 'locks', () => undefined);
  const other = await import('./storage.js?other');
  const [a, b] = await Promise.all([disk.open(), disk.open(other)]);
  await a.step(first);
  assert.deepEqual(disk.day, { used: 3, solved: false });
  assert.equal((await disk.open()).resumed, null);
  assert.equal(await b.step(first), null);
  await a.step(second);
  // Reopen the other tab after the goal is saved, during the home read-modify-write.
  const get = localStorage.getItem;
  let reopened;
  t.mock.method(localStorage, 'getItem', key => {
    const value = get(key);
    if (key === 'hub:results' && disk.day.solved && !reopened) {
      reopened = true;
      disk.open(other);
    }
    return value;
  });
  await a.step(goal);
  assert.ok(reopened);
  assert.equal(disk.day.solved, true);
  assert.equal(await b.step(goal), null);
  assert.equal(disk.wins, 1);
  assert.equal(disk.homeWrites, 1);
});

test('a failed home write leaves the solved day alone, even when two unlocked tabs reopen it', async t => {
  t.mock.getter(navigator, 'locks', () => undefined);
  const disk = await storage(t), turn = await disk.open();
  disk.blocked.add('hub:results');
  for (const d of puzzle.solution) await turn.step(d);
  assert.equal(disk.day.solved, true);
  assert.equal(disk.homeWrites, 1);
  disk.blocked.clear();
  await Promise.all([disk.open(), disk.open()]);
  await disk.page.setting('sound', false);
  assert.equal(disk.wins, 0);
  assert.equal(disk.homeWrites, 1);
  assert.deepEqual(Object.keys(disk.day).sort(), ['path', 'solved', 'used']);
});

test('a hand-edited solved record cannot award a win on reload or a later save', async t => {
  const disk = await storage(t, { used: 1, solved: true, pendingCredit: 99, chain: third.chain });
  const turn = await disk.open();
  assert.equal(turn.record.solved, true);
  assert.equal(await turn.step(goal), null);
  await disk.page.setting('name', 'Blue');
  assert.equal(disk.homeWrites, 0);
  assert.equal(disk.wins, 0);
});

test('a malformed result omits the whole path and a valid one draws the goal', () => {
  const board = clone(puzzle.state);
  for (const d of puzzle.solution) apply(board, d);
  const path = board.log.slice(-3).map(edge => edge.slice(0, 2));
  const draw = path => snapshot(resultBoard(puzzle, { solved: true, path }));
  assert.deepEqual(draw(path), snapshot(board));
  for (const bad of [[null], {}, [path[0], null], [path[0]], [[0, 1]], [...path, path[0]]]) {
    assert.deepEqual(draw(bad), snapshot(puzzle.state));
  }
});

test('leaving Daily cancels a move queued behind a save', async t => {
  const disk = await storage(t), owner = await dailySeat(date);
  const turn = await disk.page.openDaily(puzzle, owner, { now: () => date });
  let move;
  await navigator.locks.request('pitch:v1', () => {
    move = turn.step(first);
    owner.release();
  });
  assert.equal(await move, null);
  assert.deepEqual(disk.day, old);
});

test('blocked match writes keep counts and ladder progress until the next successful save', async t => {
  const disk = await storage(t, old, { played: 4, wins: 2, level: 1, lossStreak: 0 });
  const before = disk.save;
  disk.blocked.add('pitch:v1');
  let rung = 6, last;
  for (const [won, played, wins, level, lossStreak, next] of [
    [true,  5, 3, 2, 0, 7],
    [true,  6, 4, 2, 0, 7],
    [false, 7, 4, 2, 1, 7],
    [false, 8, 4, 1, 0, 6],
  ]) {
    await disk.page.match(won, rung, (fields, value) => { last = fields; rung = value; });
    assert.deepEqual(last, { played, wins, level, lossStreak });
    assert.equal(rung, next);
    assert.deepEqual(disk.save, before);
  }
  disk.blocked.clear();
  await disk.page.setting('sound', false);
  assert.deepEqual(disk.save, { ...before, ...last, sound: false });
});

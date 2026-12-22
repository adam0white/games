// node experiments/small/night-splitlight/logic.test.mjs — the turn counter, the daily run and the free bench's loader,
// without a browser. check.mjs runs it first. Each case is a sequence a review found (2026-12-22).
import assert from 'node:assert/strict';
import { turnCounter } from './turns.js';
import { credit, liveRun, readRun, seen, validDay } from './streak.js';
import { clean, LIMIT } from './free.js';

// ---- turns ----
function bench(values) {
  const s = { values: values.slice(), start: values.slice(), turns: 0, won: false, lastKey: -Infinity };
  s.t = turnCounter({ get: c => s.values[c], put: (c, v) => { s.values[c] = v; }, add: () => { s.turns++; }, won: () => s.won });
  // The page's setControl: a move belongs to its pointer's drag, or is a key press.
  s.move = (source, c, v) => { const from = s.values[c]; if (from === v) return; s.values[c] = v; if (!s.t.moved(source, c, from)) s.turns++; };
  return s;
}
{ // On release: away and back is free, and the part is back exactly (a daily-style start between ticks)
  const s = bench([.3004]);
  s.t.open(1, true); s.move(1, 0, .5); s.move(1, 0, .3); assert.equal(s.turns, 0); s.t.close(1);
  assert.deepEqual([s.turns, s.values[0]], [0, .3004]);
  s.t.open(1, true); s.move(1, 0, .5); s.t.close(1); assert.equal(s.turns, 1);
}
{ // High: plate 17. Drag the grating away and back and hold; move the mirror by keyboard; release. Never 0 turns.
  const s = bench([.7, .3]);
  s.t.open(1, true); s.move(1, 1, .6); s.move(1, 1, .3);
  s.move('key', 0, .3);
  s.t.close(1);
  assert.ok(s.values.some((v, c) => v !== s.start[c]) && s.turns >= 1, 'a bench that changed cost at least one turn: ' + s.turns);
  assert.equal(s.turns, 1);
}
{ // the same with the drag held away from its start: the drag and the key are two turns
  const s = bench([.7, .3]);
  s.t.open(1, true); s.move(1, 1, .6); s.move('key', 0, .3); assert.equal(s.turns, 2, 'both counted before the pointer lifts');
  s.t.close(1); assert.equal(s.turns, 2);
}
{ // Medium: pause while holding, then a key: the drag is counted at the pause, the key on its own
  const s = bench([.2]);
  s.t.open(1, true); s.move(1, 0, .4); s.t.settle(); assert.equal(s.turns, 1, 'the pause counts the waiting drag');
  s.move('key', 0, .41); assert.equal(s.turns, 2, 'a key after it is not absorbed');
  s.t.close(1); assert.equal(s.turns, 2);
}
{ // another part chosen while a drag waits, then the same pointer moves it: two turns
  const s = bench([.2, .2]);
  s.t.open(1, true); s.move(1, 0, .4); s.move(1, 1, .5); s.t.close(1); assert.equal(s.turns, 2);
}
{ // a second pointer pressing settles the first drag; exposed mid-drag counts once
  const s = bench([.2]);
  s.t.open(1, true); s.move(1, 0, .4); s.t.open(2, true); assert.equal(s.turns, 1);
  const w = bench([.2]);
  w.t.open(1, true); w.move(1, 0, .4); w.move(1, 0, .2); w.won = true; w.t.settle(); w.t.close(1); assert.equal(w.turns, 1, 'the drag that exposed the plate counts');
}
{ // On moving: counted at once, once a drag
  const s = bench([.2]);
  s.t.open(1, false); s.move(1, 0, .4); assert.equal(s.turns, 1); s.move(1, 0, .2); s.t.close(1); assert.equal(s.turns, 1);
}

// ---- the daily run ----
const D = n => new Date(Date.UTC(2026, 11, n)).toISOString().slice(0, 10); // December n
{ // High: midnight. Run of 3 through Dec 21; Dec 22's bench finished on Dec 23; then Dec 23's. Either order: one credit.
  const three = { last: D(21), run: 3, best: 3 };
  const late = credit(three, D(22), D(23)); assert.equal(late, three, 'a bench finished after its own day gives no credit');
  const a = credit(late, D(23), D(23));
  const b = credit(credit(three, D(23), D(23)), D(22), D(23));
  assert.deepEqual(a, b, 'the order of finishing does not matter');
  assert.deepEqual(a, { last: D(23), run: 1, best: 3 });
  assert.equal(credit(a, D(23), D(23)), a, 'one credit a day');
  // the daily's own record (now Dec 22, finished late) is not read as a credit once a run record exists
  assert.deepEqual(readRun(three, { day: D(22) }), three);
  // with no run record at all, the late bench leaves a record with no credit, and the next day is a run of one
  assert.deepEqual(credit(readRun(seen(D(22)), { day: D(22) }), D(23), D(23)), { last: D(23), run: 1, best: 1 });
}
{ // ordinary days
  let r = null;
  r = credit(r, D(1), D(1)); r = credit(r, D(2), D(2)); r = credit(r, D(3), D(3)); assert.deepEqual(r, { last: D(3), run: 3, best: 3 });
  r = credit(r, D(6), D(6)); assert.deepEqual(r, { last: D(6), run: 1, best: 3 });
  assert.equal(liveRun(r, D(7)), 1); assert.equal(liveRun(r, D(8)), 0);
  assert.deepEqual(credit(readRun(null, { day: D(9) }), D(10), D(10)), { last: D(10), run: 2, best: 2 }, 'yesterday in the daily record alone starts the run');
}
{ // Medium: a clock one day ahead, then corrected: the longest run stays
  let r = { last: D(10), run: 20, best: 20 };
  r = credit(r, D(12), D(12)); // clock ahead by a day: a gap
  r = credit(r, D(11), D(11)); // clock corrected
  assert.equal(r.best, 20); assert.deepEqual(r, { last: D(11), run: 1, best: 20 });
  assert.equal(readRun({ last: D(30), run: 4, best: 9 }).best, 9, 'a record dated ahead is kept, not thrown away');
}
{ // Medium: malformed dates are ignored and nothing throws
  assert.equal(validDay('2026-11-40'), false); assert.equal(validDay('2026-02-30'), false); assert.equal(validDay('2026-12-22'), true);
  for (const bad of [{ last: '2026-11-40', run: 2, best: 2 }, { last: 5 }, 'x', 7, [], { last: D(1), run: -1 }, { last: D(1), run: NaN }]) assert.equal(readRun(bad, { day: '2026-11-40' }), null);
  assert.equal(readRun(null, { day: '2026-11-40' }), null);
  const ok = { last: '2026-10-30', run: 2, best: 2 };
  assert.equal(credit(ok, '2026-11-40', '2026-11-40'), ok); assert.equal(liveRun(ok, '2026-11-40'), 0); assert.equal(liveRun(null, D(1)), 0);
}

// ---- the free bench's saved layout ----
{ // Medium: a coordinate of 1e308 is finite and must still end inside the bench
  const items = clean([{ k: 'prism', x: 1e308, y: 196, a: 0 }, { k: 'lamp', x: -1e308, y: 1e308, a: 1e308, band: 9 }, { k: 'mirror', x: 5e-324, y: NaN, a: 0 }, null, 7, { k: 'receiver', a: -1e9, band: 2 }]);
  assert.deepEqual(items.map(it => it.k), ['prism', 'lamp', 'receiver']);
  for (const it of items) for (const v of [it.x ?? 0, it.y ?? 0, it.a]) assert.ok(Number.isFinite(v) && v >= 0 && v <= 400, 'a loaded number is inside the bench: ' + v);
  assert.ok(Math.hypot(items[0].x - 180, items[0].y - 196) <= 96.01);
  assert.equal(clean('x'), null);
  assert.equal(clean(Array.from({ length: 30 }, () => ({ k: 'receiver', a: 10, band: 0 }))).length, LIMIT.receiver);
}
console.log('ok   splitlight logic: turns, daily run, free layout');

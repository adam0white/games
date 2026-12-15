import test from 'node:test';
import assert from 'node:assert/strict';
import { slowPace } from '../experiments/kit/pause.js';

const withSearch = (search, fn) => {
  const keep = { location: globalThis.location, raf: globalThis.requestAnimationFrame, now: performance.now };
  let clock = 1000, queued = null;
  performance.now = () => clock;
  globalThis.location = { search }; globalThis.requestAnimationFrame = f => { queued = f; };
  try { fn({ tick: ms => { clock += ms; }, frame: () => queued(clock) }); }
  finally { performance.now = keep.now; globalThis.requestAnimationFrame = keep.raf; if (keep.location === undefined) delete globalThis.location; else globalThis.location = keep.location; }
};

test('labPace halves the game clock and the frame time, and marks each run', () => withSearch('?labPace=0.5&labRunSource=agent', ({ tick, frame }) => {
  const runs = [], rec = { start: info => runs.push(info) };
  assert.equal(slowPace(rec), 0.5);
  assert.equal(performance.now(), 1000);
  tick(400);
  assert.equal(performance.now(), 1200);
  let given; requestAnimationFrame(t => { given = t; }); frame();
  assert.equal(given, 1200);
  rec.start({ level: 3 });
  assert.deepEqual(runs, [{ level: 3, labPace: 0.5 }]);
}));

for (const search of ['?labPace=0.5', '?labPace=3&labRunSource=agent', '?labPace=0&labRunSource=agent', '?labRunSource=agent'])
  test(`labPace does nothing for ${search}`, () => withSearch(search, ({ tick }) => {
    const start = () => {}, rec = { start };
    assert.equal(slowPace(rec), 1);
    tick(400);
    assert.equal(performance.now(), 1400);
    assert.equal(rec.start, start);
  }));

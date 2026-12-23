// node experiments/small/night-splitlight/logic.test.mjs — the turn counter, the daily run and the free bench's loader,
// without a browser. check.mjs runs it first. Each case is a sequence a review found (2026-12-22).
import assert from 'node:assert/strict';
import { DIAL_KEYS, turnCounter } from './turns.js';
import { credit, liveRun, readRun, saveDaily, validDay } from './streak.js';
import { clean, freeBench, FREE_KEY, LIMIT } from './free.js';
import { lightNews, numbers, ordinals, rayMarks } from './cues.js';
import { trace } from './bench.js';
import { LEVELS } from './levels.js';

// ---- turns ----
function bench(values) {
  const s = { values: values.slice(), start: values.slice(), turns: 0, won: false, lastKey: -Infinity };
  s.t = turnCounter({ get: c => s.values[c], put: (c, v) => { s.values[c] = v; }, add: () => { s.turns++; }, won: () => s.won });
  // The page's setControl: a move belongs to its pointer's drag, or is a key press.
  s.move = (source, c, v) => { s.t.claim?.(source, c); const from = s.values[c]; if (from === v) return; s.values[c] = v; if (!s.t.moved(source, c, from)) s.turns++; };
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
{ // Review 2: plate 2, drag the dial from 80 to 400, press Shift while holding, back to 80, release. Shift is no dial key,
  // so the page leaves the drag alone: nothing on release, one turn on moving. An arrow key in its place is a key's turn.
  const play = (release, key) => {
    const s = bench([.08]);
    s.t.open(1, release); s.move(1, 0, .4);
    if (DIAL_KEYS.has(key)) s.move('key', 0, .401); // the page: a dial key makes the dial's next change a key's
    s.move(1, 0, .08); s.t.close(1);
    return s.turns;
  };
  assert.deepEqual([play(true, 'Shift'), play(false, 'Shift'), play(true, 'Control'), play(true, 'a'), play(true, 'Tab')], [0, 1, 0, 0, 0]);
  assert.equal(play(true, 'ArrowRight'), 3, 'a key that moves the part settles the drag: drag, key, drag back');
  for (const k of ['Shift', 'Control', 'Alt', 'Meta', 'Tab', 'Enter', ' ', 'a']) assert.ok(!DIAL_KEYS.has(k), k + ' is not a dial key');
}

{ // Review 3, High: plate 8, On moving. Hold the dial at 646, press 2 without letting go, move to 540, let go: two parts
  // moved, so two turns (it was 1, under the par of 2). The same under On release, and back to the first part is a third.
  for (const release of [false, true]) {
    const s = bench([.15, .9]);
    s.t.open(1, release); s.move(1, 0, .646);
    s.t.settle(); // the page's select()
    s.move(1, 1, .54); s.t.close(1);
    assert.equal(s.turns, 2, `one press that moves two parts is two turns (${release ? 'On release' : 'On moving'})`);
    const b = bench([.15, .9]);
    b.t.open(1, release); b.move(1, 0, .646); b.t.settle(); b.move('key', 1, .54); b.t.settle(); b.move(1, 0, .6); b.t.close(1);
    assert.equal(b.turns, 3, 'drag, a key on the other part, the drag again: three');
  }
  const one = bench([.15, .9]);
  one.t.open(1, false); one.move(1, 0, .3); one.move(1, 0, .646); one.t.close(1); assert.equal(one.turns, 1, 'one part, one turn');
}
{ // Review 3, Medium: On release, plate 2 (dial at 80). Away to 400 and back, then Shift+Right before letting go: the drag
  // costs nothing and the key is the one turn (it was 2). To 90, then Shift+Left to 80: the drag and the key, two (it was 1).
  const back = bench([.08]);
  back.t.open(1, true); back.move(1, 0, .4); back.move(1, 0, .08); back.move('key', 0, .09); back.t.close(1);
  assert.deepEqual([back.turns, back.values[0]], [1, .09]);
  const away = bench([.08]);
  away.t.open(1, true); away.move(1, 0, .09); away.move('key', 0, .08); away.t.close(1);
  assert.deepEqual([away.turns, away.values[0]], [2, .08]);
}

// ---- the film of Long exposure: it fades by the time it is drawn, not by the clock ----
{ // Review 3, Low: a sweep, then the tab is away for a minute. Back on the bench the page must go on painting (live) until
  // the light is gone, and then stop.
  const g = new Proxy({}, { get: (o, k) => o[k] ?? (() => {}), set: (o, k, v) => { o[k] = v; return true; } });
  globalThis.document = { createElement: () => ({ getContext: () => g }) };
  try {
    const { film } = await import('./film.js');
    let laid = 0;
    const ctx = { save() {}, restore() {}, drawImage() { laid++; } }, f = film();
    f.expose({ rays: [] }, 360, 400, 10); f.draw(ctx, 10);
    assert.ok(f.live(10));
    assert.ok(f.live(70), 'after a minute away the film still asks to be painted');
    let now = 70, frames = 0;
    while (f.live(now) && frames < 1e4) { now += 1 / 60; f.draw(ctx, now); frames++; }
    assert.ok(frames > 60 * 40 && frames < 60 * 46, 'it fades in its own 45 seconds of painting, then rests: ' + frames);
    laid = 0; f.draw(ctx, now + 1); assert.equal(laid, 0, 'and leaves no light behind');
  } finally { delete globalThis.document; }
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
  // the daily's own record is never read as a credit
  assert.deepEqual(readRun(three, { day: D(22) }), three);
  assert.equal(readRun(null, { day: D(22) }), null);
}
{ // ordinary days
  let r = null;
  r = credit(r, D(1), D(1)); r = credit(r, D(2), D(2)); r = credit(r, D(3), D(3)); assert.deepEqual(r, { last: D(3), run: 3, best: 3 });
  r = credit(r, D(6), D(6)); assert.deepEqual(r, { last: D(6), run: 1, best: 3 });
  assert.equal(liveRun(r, D(7)), 1); assert.equal(liveRun(r, D(8)), 0);
}
// Review 2: the two writes of a finished daily, on a storage with faults (saveDaily is the page's own write path).
function storage(fail = () => false) {
  const kept = {}, order = [];
  const put = k => v => { order.push(k); if (fail(k, kept)) return false; kept[k] = JSON.parse(JSON.stringify(v)); return true; };
  return { kept, order, store: { run: () => kept.streak ?? null, putDaily: put('daily'), putRun: put('streak') } };
}
// main.js's record of a finish, as main wrote it before the run existed
const keepFor = (was, mine) => { const same = was?.day === mine.day, keep = same && was.turns <= mine.turns ? { ...was } : { ...mine }; keep.first = same && was.first ? was.first : same ? { turns: was.turns, seconds: was.seconds } : { turns: mine.turns, seconds: mine.seconds }; return keep; };
{ // the order is the daily, then the run; both are tried when the first fails
  const a = storage();
  assert.deepEqual(saveDaily(a.store, { day: D(23) }, D(23), D(23)), { saved: true, run: { last: D(23), run: 1, best: 1 } });
  assert.deepEqual(a.order, ['daily', 'streak']);
  const b = storage(k => k === 'daily');
  assert.equal(saveDaily(b.store, { day: D(23) }, D(23), D(23)).saved, false); assert.deepEqual(b.order, ['daily', 'streak']);
}
{ // Medium: no run key, Dec 22's bench finished on Dec 23, the run write fails, the daily saves; then Dec 23's bench: 1, not 2
  let failing = true;
  const s = storage(k => k === 'streak' && failing);
  const late = saveDaily(s.store, keepFor(null, { day: D(22), turns: 3, seconds: 9 }), D(22), D(23));
  assert.deepEqual([late.run, s.kept.daily.day, s.kept.streak], [null, D(22), undefined], 'a late finish credits nothing and writes no run');
  failing = false;
  assert.deepEqual(saveDaily(s.store, keepFor(s.kept.daily, { day: D(23), turns: 3, seconds: 9 }), D(23), D(23)).run, { last: D(23), run: 1, best: 1 });
  // and a bench finished on its own day whose run write failed: the next day starts at one (no proof of yesterday)
  failing = true;
  const t = storage(k => k === 'streak' && failing);
  const lost = saveDaily(t.store, keepFor(null, { day: D(22), turns: 3, seconds: 9 }), D(22), D(22));
  assert.deepEqual([lost.saved, lost.run], [false, null], 'a failed run write changes nothing shown');
  failing = false;
  assert.deepEqual(saveDaily(t.store, keepFor(t.kept.daily, { day: D(23), turns: 3, seconds: 9 }), D(23), D(23)).run, { last: D(23), run: 1, best: 1 });
  // while a stored record that holds yesterday still grows
  t.kept.streak = { last: D(23), run: 4, best: 4 };
  assert.deepEqual(saveDaily(t.store, { day: D(24) }, D(24), D(24)).run, { last: D(24), run: 5, best: 5 });
}
{ // Medium: room for one write only. Yesterday's daily is stored; today is finished in 10.1 s, then replayed in 15.1 s
  // with room again. The first result stays 10.1, as on main.
  let room = 1;
  const s = storage(() => room-- <= 0);
  s.kept.daily = { day: D(21), turns: 2, par: 2, seconds: 8 };
  const first = saveDaily(s.store, keepFor(s.kept.daily, { day: D(22), turns: 3, seconds: 10.1 }), D(22), D(22));
  assert.deepEqual([first.saved, s.kept.daily.day, s.kept.streak], [false, D(22), undefined], 'the daily record takes the one write');
  room = 9;
  saveDaily(s.store, keepFor(s.kept.daily, { day: D(22), turns: 3, seconds: 15.1 }), D(22), D(22));
  assert.equal(s.kept.daily.first.seconds, 10.1);
  assert.deepEqual(s.kept.streak, { last: D(22), run: 1, best: 1 });
}
{ // Medium: a clock one day ahead, then corrected: the longest run stays
  let r = { last: D(10), run: 20, best: 20 };
  r = credit(r, D(12), D(12)); // clock ahead by a day: a gap
  // Clock corrected: a stored day one ahead is left as it is and still shown; its own day adds nothing, the next one does.
  assert.equal(credit(r, D(11), D(11)), r); assert.equal(liveRun(r, D(11)), 1);
  assert.equal(credit(r, D(12), D(12)), r); assert.deepEqual(credit(r, D(13), D(13)), { last: D(13), run: 2, best: 20 });
  // More than one ahead counts as no run: it is not shown, the day starts a run of one, and the best stays.
  assert.equal(liveRun(r, D(10)), 0); assert.deepEqual(credit(r, D(10), D(10)), { last: D(10), run: 1, best: 20 });
  assert.equal(readRun({ last: D(30), run: 4, best: 9 }).best, 9, 'a record dated ahead is kept, not thrown away');
}
{ // A run is told only when it is read back: a write that answers true and keeps nothing shows the stored run.
  const s = storage(); s.kept.streak = { last: D(21), run: 3, best: 3 };
  const lost = saveDaily({ ...s.store, putRun: () => true }, { day: D(22) }, D(22), D(22));
  assert.deepEqual(lost, { saved: false, run: { last: D(21), run: 3, best: 3 } });
}
{ // Medium: malformed dates are ignored and nothing throws
  assert.equal(validDay('2026-11-40'), false); assert.equal(validDay('2026-02-30'), false); assert.equal(validDay('2026-12-22'), true);
  for (const bad of [{ last: '2026-11-40', run: 2, best: 2 }, { last: 5 }, 'x', 7, [], { last: D(1), run: -1 }, { last: D(1), run: NaN }]) assert.equal(readRun(bad), null);
  // Review 4: such a record counts as no run, but its best goes into the next one.
  for (const [bad, best] of [[{ last: '2026-12-40', run: 3, best: 5 }, 5], [{ last: 5, run: 4 }, 4], [{ last: D(21), run: -1, best: 7 }, 7], [{ last: '2026-12-40', run: 3, best: 'x' }, 3], [{ last: '2026-12-40', best: -2 }, 1], ['x', 1], [[], 1]]) {
    const s = storage(); s.kept.streak = bad;
    const next = { last: D(22), run: 1, best };
    assert.deepEqual(saveDaily(s.store, { day: D(22) }, D(22), D(22)), { saved: true, run: next }); assert.deepEqual(s.kept.streak, next);
    const late = storage(); late.kept.streak = bad;
    saveDaily(late.store, { day: D(21) }, D(21), D(22)); assert.equal(late.kept.streak, bad, 'a late finish leaves it as it is');
  }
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
{ // Review 2: writes blocked. A mirror added on the free bench is still there after a visit to the plates (the page
  // calls load() on entering); once a write holds again, load() reads storage as before.
  const kept = {}; let blocked = true;
  globalThis.localStorage = { getItem: k => kept[k] ?? null, setItem: (k, v) => { if (blocked) throw new Error('quota'); kept[k] = String(v); } };
  try {
    const free = freeBench();
    assert.equal(free.add('mirror'), true);
    free.load();
    assert.deepEqual(free.items().map(it => it.k), ['lamp', 'prism', 'receiver', 'receiver', 'mirror'], 'a layout that could not be saved stays for the session');
    blocked = false;
    free.dial(.5); // a write that holds
    kept[FREE_KEY] = JSON.stringify({ v: 1, items: [{ k: 'lamp', x: 44, y: 196, a: 0, band: -1 }] }); // another tab saves
    free.load();
    assert.deepEqual(free.items().map(it => it.k), ['lamp'], 'with storage working the saved layout is read on entering');
  } finally { delete globalThis.localStorage; }
}
// ---- cues (round two): the colour numbers and what is said about the receivers ----
{
  assert.deepEqual([[0], [5, 1], [0, 1], [2, 0, 1], [0, 1, 2, 3, 4, 5, 5], [0, 1, 2, 5]].map(numbers), ['1', '2,6', '1,2', '1–3', '1–6', '1–3,6']);
  assert.deepEqual(rayMarks([], 175), []);
  assert.deepEqual(rayMarks([{ angle: null, band: 1 }], 175), [], 'a ray that ends on the bench has no number');
  // Ends on both sides of the half circle where the angle jumps from pi to -pi are neighbours.
  assert.deepEqual(rayMarks([{ angle: Math.PI - .01, band: 0 }, { angle: -Math.PI + .01, band: 1 }], 175).flatMap(m => m.bands), [0, 1], 'and stand in order');
  // Every plate, over the whole dial: each ray's colour is in a label near its end, and no two labels overlap.
  const radius = 175;
  for (const level of LEVELS) for (let tick = 0; tick <= 1000; tick += 25) {
    const rays = trace(level, level.answer.map((v, i) => i ? v : tick / 1000)).rays.filter(ray => ray.angle !== null), marks = rayMarks(rays, radius);
    const apart = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) * radius, room = m => Math.max(9.5, m.text.length * 7);
    for (const ray of rays) assert.ok(marks.some(m => m.bands.includes(ray.band) && apart(m.angle, ray.angle) < 30), `plate ${level.id} at ${tick}: colour ${ray.band + 1} has its number`);
    marks.forEach((m, i) => { const next = marks[(i + 1) % marks.length]; if (next !== m) assert.ok(apart(m.angle, next.angle) >= (room(m) + room(next)) / 2 - 1e-6, `plate ${level.id} at ${tick}: ${m.text} and ${next.text} overlap`); });
  }
  const alone = LEVELS[1], fan = rayMarks(trace(alone, alone.answer).rays, radius);
  assert.equal(fan.map(m => m.text).join(' '), '1 2 3 4 5 6', 'on plate 2 at its answer the fan is read colour by colour');
}
{
  assert.deepEqual([[1, 1], [4, 0, 0], [0, 5], [-1, 2, -1, 2, 3]].map(bands => ordinals(bands.map(band => ({ band })))), [[1, 2], [0, 1, 2], [0, 0], [1, 1, 2, 2, 0]], 'receivers of one colour are numbered');
  const at = (...lit) => lit.map((on, i) => ({ band: i, lit: on, fed: on }));
  const said = []; let now = at(false, false), timer = null;
  const news = lightNews({ read: () => now, say: changed => said.push(changed.map(t => t.band + (t.lit ? '+' : '-')).join(' ')), later: run => { timer = run; return 1; }, drop: () => { timer = null; } });
  const rest = () => { const run = timer; timer = null; run?.(); };
  news.reset(now); rest(); assert.deepEqual(said, [], 'a plate that opens says nothing');
  now = at(true, false); news.moved(); now = at(false, false); news.moved(); rest(); assert.deepEqual(said, [], 'a sweep over a receiver says nothing');
  now = at(true, false); news.moved(); news.moved(); rest(); rest(); assert.deepEqual(said, ['0+'], 'light that stays is said once');
  now = at(true, true); rest(); assert.deepEqual(said, ['0+'], 'light that comes by itself is not said');
  now = at(false, true); news.moved(); rest(); assert.deepEqual(said, ['0+', '0- 1+']);
  now = null; news.moved(); rest(); now = at(true, true); news.moved(); rest(); assert.deepEqual(said, ['0+', '0- 1+', '0+'], 'what happened under a card is said with the next move');
  now = at(true, true, true); news.moved(); rest(); assert.deepEqual(said.slice(3), ['2+'], 'a receiver added in the light is said once');
  now[2] = { ...now[2], band: 4 }; news.moved(); rest(); news.moved(); rest(); assert.deepEqual(said.slice(4), ['4+'], 'and so is one given another colour'); said.length = 5;
  // The free bench: `of` names the receiver, so taking one away says nothing about those after it.
  const [a, b, c] = [{}, {}, {}], free = (...list) => list.map(([of, band, lit]) => ({ of, band, lit }));
  now = free([a, 0, true], [b, 1, false], [c, 1, true]); news.reset(now);
  now = free([a, 0, true], [c, 1, true]); news.moved(); rest(); assert.equal(said.length, 5, 'a receiver removed says nothing');
  now = free([a, 2, true], [c, 1, false]); news.moved(); rest(); assert.deepEqual(said.slice(5), ['2+ 1-']);
}
console.log('ok   splitlight logic: turns, film, daily run, free layout, cues');

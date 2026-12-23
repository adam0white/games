// node experiments/shadow/check.mjs : the gate. No browser.
import assert from 'node:assert/strict';
import { ask, version } from '../kit/people/hf.js';
import { briefing, situations, keyOf, pack, answer } from './people.js';
import { HF, TABLE } from './answers.js';
import { parse, start, step, run, solve, stars, happy, GO, WAIT, E, S, W } from './sim.js';
import { careful, blind, careless } from './bots.js';
import { CHAPTERS, DAILY, DAILY_STEPS, WALK } from './rooms.js';
import { dailyText } from './daily.js';
import { mulberry32 } from '../kit/seed.js';
import { ready, BUILD_CAP, isLost, wayOut, pushes, mayEnd, missed, foresee, walkPick, walkWon, cleanSave, mergeSave, SAMPLE, plotFrom, plotText, cells, paint, resize } from './play.js';
import { tables, lineFor } from './words.js';

// 1. Every answer in the table is what live Human Framework says now.
assert.equal(version, '4.17.0'); assert.equal(HF, version);
let asked = 0;
for (const s of situations()) { assert.equal(TABLE[keyOf(s)], pack(ask(briefing(s))), 'HF answer changed for ' + keyOf(s)); asked++; }
assert.equal(asked, Object.keys(TABLE).length);
// Trust and conviction each change her action on their own.
const fear = { bond: 2, pat: 4, plan: 'copy', copy: 1, glare: 1, wish: 0, shade: 0, lit: 0 };
assert.equal(answer(fear).action, 'stay'); assert.equal(answer({ ...fear, bond: 3 }).action, 'copy');
const b = briefing(fear); b.actor.conviction = 0; assert.equal(ask(b).action, 'copy');
assert.equal(answer({ ...fear, glare: 0, bond: 0 }).action, 'stay');     // sulking: will not copy at all
assert.equal(answer({ ...fear, glare: 0, pat: 0, wish: 1 }).action, 'wish'); // out of patience: her plan first

// 2. Hand-worked turns.
const hello = parse('SK#/*dD;b2');
let st = step(hello, start(hello), S);          // you step down; she is asked into lamp light
assert.equal(st.last.verdict, 'refused'); assert.equal(st.last.reason, 'norm:glare'); assert.equal(st.s, hello.shade); assert.equal(st.bond, 1);
st = step(hello, st, E); assert.equal(st.s, 1);  // she copies on dark floor
st = step(hello, st, S); assert.equal(st.out, 'won'); // you bump the edge, only she moves
const moth = parse('K..D/S.w*/...d;b2');
st = run(moth, [E, E]).st; assert.equal(st.done, 1); assert.equal(st.bond, 3);   // she reached her plan: trust up
assert.equal(step(moth, st, E).last.glare, true);                               // and now walks into light with you
st = run(moth, [GO]).st; assert.equal(st.last.action, 'wish'); assert.equal(st.s, moth.shade + 1);
const lamp = parse('KA./S.a/..d/..D;b2');
st = run(lamp, [E]).st; assert.equal(st.lamps & 1, 0);                           // your switch turned lamp A off
assert.throws(() => step(lamp, { ...st, out: 'won' }, WAIT)); assert.throws(() => step(lamp, st, 9));
const flip = parse('K../Sm./d.D;b2');
st = run(flip, [E, W]).st; assert.equal(st.mir, 1); assert.equal(st.s % 3, 2);   // on the mirror her left is your right
// A run is its list of moves: the same list gives the same end, twice.
assert.deepEqual(run(moth, [E, E, E, S, S, W]).st, run(moth, [E, E, E, S, S, W]).st);

// 3. The gate, on every room of the house.
const rooms = CHAPTERS.flat().map(t => parse(t));
let won = { careful: 0, blind: 0, careless: 0 }, tries = 0, order = [];
const thirds = [0, 0, 0], asks = [0, 0, 0];
CHAPTERS.forEach((list, c) => {
  let last = 0;
  list.forEach((text, i) => {
    const room = parse(text), a = careful(room), bl = blind(room);
    assert.ok(a.won, `careful cannot solve ${text}`);
    assert.equal(a.moves, room.par - 1, `best count is stale for ${text}`);
    assert.ok(room.limit > room.par);
    assert.ok(stars(room, a.st) >= 2);
    // The third star can be won inside the move limit, unless the room says it has none.
    if (room.hap !== 0) { const h = solve(room, start(room), step, 80000, s => happy(room, s)).path; assert.ok(h && h.length <= room.limit, `no happy ending in ${text}`); }
    won.careful += a.won; won.blind += bl.won;
    for (let seed = 1; seed <= 100; seed++) { won.careless += careless(room, seed).won; tries++; }
    // Does she still decide things in the middle and at the end of a room?
    const { trail } = run(room, a.path);
    trail.slice(1).forEach((s, k) => { const third = Math.min(2, k * 3 / a.path.length | 0); asks[third]++; if (s.last.verdict !== 'assented' || s.last.asked === 'wish' || s.last.glare) thirds[third]++; });
    // The hint must find a way from every step of the best path, and the "room is lost" warning must never fire on it.
    trail.slice(0, -1).forEach(s => {
      const from = { ...s, last: undefined }, budget = room.limit - s.t, hint = wayOut(room, s, budget, BUILD_CAP), full = solve(room, from, step, 60000);
      assert.ok(hint.path && hint.path.length === full.path.length && hint.path.length <= budget, `hint fails in ${text}`);
      assert.ok(!isLost(room, s, budget), `false "lost" warning in ${text}`);
    });
    order.push([c, i, a.moves]);
  });
});
const n = rooms.length, pct = x => Math.round(x * 100);
const gate = { rooms: n, careful: pct(won.careful / n), blind: pct(won.blind / n), careless: pct(won.careless / tries) };
console.log('Gate (wins per 100):', gate);
console.log('Her own decisions on the best path, by third of a room:', thirds.map((x, i) => `${pct(x / asks[i])}%`).join(' '));
assert.ok(gate.careful >= 70); assert.ok(gate.careless <= 30); assert.ok(gate.careful - gate.blind >= 20);
// From the Hallway on, treating her as a plain shadow must fail in most rooms.
const later = CHAPTERS.slice(1).flat().map(t => parse(t));
const laterBlind = later.filter(r => blind(r).won).length;
console.log('Blind wins after the Bedroom:', laterBlind, 'of', later.length);
assert.ok(laterBlind / later.length <= .2);

// 4. Lists players see: every daily and walk room has a way out; ids are unique.
const ids = new Set(CHAPTERS.flat());
assert.equal(ids.size, n);
for (const text of DAILY) { const room = parse(text), a = careful(room); assert.ok(a.won && a.moves < room.limit, 'daily ' + text); }
WALK.forEach((text, i) => { const room = parse(text); if (i % 5 === 0) assert.ok(solve(room).path, 'walk ' + text); });
assert.equal(DAILY_STEPS[0][0], ''); assert.equal(DAILY_STEPS.at(-1)[1], DAILY.length);
assert.equal(dailyText('2026-12-22'), DAILY[0]); assert.equal(dailyText('2026-12-25'), DAILY[3]); assert.equal(dailyText('2027-04-21'), DAILY[0]);
for (let d = 0; d < 400; d++) assert.ok(DAILY.includes(dailyText(new Date(Date.UTC(2026, 11, 20 + d)).toISOString().slice(0, 10))));

// 5. The "room is lost" warning speaks in every lost state, also in the big rooms. A search of 8,000 states with no bound on the
// moves was silent in three of them, so those get more runs, and silent counts the states it would miss.
let lostStates = 0, silent = 0;
CHAPTERS.forEach((list, c) => list.forEach((text, i) => {
  const room = parse(text), seeds = ['5/3', '5/4', '7/3'].includes(`${c}/${i}`) ? 4 : 1;
  for (let seed = 1; seed <= seeds; seed++) {
    const rand = mulberry32(seed);
    for (let s = start(room); !s.out; s = step(room, s, rand() * 6 | 0)) {
      const from = { ...s, last: undefined }, full = solve(room, from, step, 400000).path, lost = !full || full.length > room.limit - s.t;
      const says = isLost(room, s, room.limit - s.t);      // null, not sure, is fine for a room that is not lost
      assert.ok(lost ? says === true : !says, `"lost" is wrong in ${text}`);
      if (!lost) continue;
      lostStates++; if (solve(room, from, step, 8000).capped) silent++;
      break;                                    // a lost room stays lost
    }
  }
}));
assert.ok(silent > 0);

// 6. Night walk: with the shortest way out of every room, no walk stops for want of a room, and each won room is banked.
let walked = 0;
for (let seed = 1; seed <= 15; seed++) {
  const walk = { n: 0, candle: 12, bond: 2, rand: mulberry32(seed), used: new Set() }, data = cleanSave(null);
  for (let r = 0; r < 6; r++) {
    const next = walkPick(WALK, walk); assert.ok(next, 'the walk has no next room'); assert.ok(next.room.bond >= 1);
    walk.used.add(next.k); walk.candle += next.room.best; next.room.limit = 0;
    let s = start(next.room); for (const a of solve(next.room).path) s = step(next.room, s, a);
    assert.equal(s.out, 'won'); walkWon(data, walk, s); walked++;
    assert.equal(data.walk, r + 1); assert.equal(walk.candle, 12);
  }
}
const tired = { n: 0, candle: 12, bond: 0, rand: mulberry32(1), used: new Set() };
assert.equal(walkPick(['no', 'yes'], tired, (text, bond) => (text === 'yes' && bond === 1 ? { ok: 1 } : null)).k, 1);
assert.equal(walkPick(Array(200).fill('no').concat('yes'), tired, text => (text === 'yes' ? {} : null)).k, 200);   // far down the list
assert.equal(walkPick(['no'], tired, () => null), null);
{ const data = cleanSave({ v: 1, walk: 9 }); walkWon(data, { n: 1, candle: 5, bond: 1 }, { t: 2, bond: 0 }); assert.equal(data.walk, 9); }
// A dead end in the walk is told, and so is a way out that the candle cannot pay for.
{ const room = ready('K.D/S.d;b2', { bond: 2 }).room; assert.equal(isLost(room, start(room), 2), false); assert.equal(isLost(room, start(room), 1), true); }

// 7. The end card belongs to the last move that is still there.
{
  const room = parse(CHAPTERS[0][0]), g = { room, trail: run(room, careful(room).path).trail }, last = g.trail.at(-1);
  assert.ok(mayEnd(g, g, last)); assert.ok(!mayEnd({ ...g }, g, last)); assert.ok(!mayEnd(null, g, last));
  g.trail.pop(); assert.ok(!mayEnd(g, g, last)); assert.ok(!mayEnd(g, g, g.trail.at(-1))); assert.ok(mayEnd(g, g, g.trail.at(-1), true));
}
// A push that was undone does not count; "You pushed me" needs a push; "I trust you more" needs more trust.
{
  const { trail } = run(hello, [S]); assert.equal(pushes(trail), 1); trail.pop(); assert.equal(pushes(trail), 0);
  const own = { got: -1, asked: 'copy', verdict: 'deferred', action: 'wish', reason: 'x' }, at = (bond, pat = 3) => ({ bond, pat });
  for (const l of ['en', 'tr']) for (const [last, st] of [[own, at(0)], [{ ...own, action: 'stay' }, at(0)], [{ ...own, verdict: 'modified', action: 'stay' }, at(0)]])
    for (const line of tables[l][lineFor(last, st, st, false)]) assert.doesNotMatch(line, /pushed|zorladın/);
  assert.equal(lineFor(own, at(0), at(0), true), 'defer_pushed'); assert.equal(lineFor(own, at(1, 1), at(1, 1), true), 'defer_need');
  assert.equal(lineFor({ got: 0 }, at(3), at(3)), 'gotSame'); assert.equal(lineFor({ got: 0 }, at(2), at(3)), 'got');
  assert.equal(missed(hello, { done: 0, bond: 1 }), 'missTrust'); assert.equal(missed(moth, { done: 0, bond: 2 }), 'missPlan'); assert.equal(missed(moth, { done: 1, bond: 2 }), null);
  assert.equal(foresee(step(hello, start(hello), S).last)[2], 'seeStay'); assert.equal(foresee(step(moth, start(moth), GO).last)[2], 'seePlan'); assert.equal(foresee(step(hello, start(hello), WAIT).last)[0], '');
}

// 8. A big room is "not sure", never "no way out"; Test and the link use the cap that solves this one.
{
  const big = '...*ag./...2#1./.ag#..*/.S.p.3./*3.wK3./...*Ama/D...m../...d.#*;b2';
  assert.deepEqual(ready(big, { cap: 60000 }), { room: null, capped: true }); assert.equal(ready(big, { cap: BUILD_CAP }).room.best, 12);
  assert.deepEqual(ready('K#D/S#d;b2'), { room: null, capped: false });
}

// 9. Two tabs: nothing either one won is lost, and stars are worked out again from their parts.
{
  const tab = more => cleanSave({ v: 1, ...more }), r = (m, p, h, k) => ({ s: 1 + p + h, m, p: !!p, h: !!h, k: !!k });
  const a = tab({ rooms: { x: r(5, 1, 0, 0), y: r(4, 0, 0, 1) }, days: { d1: { s: 1, m: 12 } }, walk: 5, stickers: ['moth'], medals: ['first'], draft: 'A', later: 7 });
  const b = tab({ rooms: { x: r(7, 0, 1, 1), z: r(3, 1, 0, 1), two: r(3, 1, 0, 1) }, days: { d1: { s: 3, m: 8 }, d2: { s: 2, m: 9 } }, walk: 2, made: 1, stickers: ['lamp', 'moth'], draft: 'B' });
  const both = mergeSave(a, b, id => (id === 'two' ? 2 : 3));
  assert.deepEqual(both.rooms.x, { s: 3, m: 5, p: true, h: true, k: true }); assert.deepEqual(Object.keys(both.rooms).sort(), ['two', 'x', 'y', 'z']);
  assert.deepEqual(both.days, { d1: { s: 1, m: 12 }, d2: { s: 2, m: 9 } });     // the first win of a day counts
  assert.deepEqual([both.walk, both.made, both.stickers, both.medals, both.draft, both.later], [5, 1, ['moth', 'lamp'], ['first'], 'A', 7]);
  assert.equal(mergeSave(a, b, () => 3, true).draft, 'B');
  assert.equal(mergeSave(tab({ rooms: { two: { s: 2, m: 3, p: true, h: true, k: true } } }), tab({ rooms: { two: r(3, 1, 0, 1) } }), () => 2).rooms.two.s, 2);
  for (const bad of [null, 5, { v: 2 }, { v: 1, rooms: 3, stickers: {} }]) assert.deepEqual(cleanSave(bad), cleanSave(null));
}

// 10. The builder: a draft without a player or a door survives a reload; a smaller size gives its squares back.
{
  const plot = plotFrom(SAMPLE); assert.equal(plotText(plot), SAMPLE);
  paint(plot, 0, '#'); const draft = plotText(plot); assert.ok(!draft.includes('K')); assert.equal(plotText(plotFrom(draft)), draft);
  resize(plot, -1, 0); resize(plot, 0, -1); assert.deepEqual([plot.w, plot.h, cells(plot).length], [4, 4, 16]); assert.ok(!plotText(plot).includes('D'));
  resize(plot, 1, 0); resize(plot, 0, 1); assert.equal(plotText(plot), draft);
  for (let i = 0; i < 9; i++) resize(plot, 1, 1); assert.deepEqual([plot.w, plot.h], [7, 8]); for (let i = 0; i < 9; i++) resize(plot, -1, -1); assert.deepEqual([plot.w, plot.h], [3, 3]);
  paint(plot, 0, 'K'); paint(plot, 4, 'K'); assert.equal(cells(plot).filter(c => c === 'K').length, 1); paint(plot, 4, 'K'); assert.ok(!cells(plot).includes('K'));
  assert.equal(plotFrom('K..X'), null); assert.equal(plotFrom('........'), null);
}
console.log('Lost states the warning named:', lostStates, '(' + silent + ' past the old search). Walk rooms played on the shortest way:', walked);
console.log('ok:', asked, 'HF answers,', n, 'rooms,', DAILY.length, 'dailies,', WALK.length, 'walk rooms');

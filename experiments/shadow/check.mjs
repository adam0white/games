// node experiments/shadow/check.mjs : the gate. No browser.
import assert from 'node:assert/strict';
import { ask, version } from '../kit/people/hf.js';
import { briefing, situations, keyOf, pack, answer } from './people.js';
import { HF, TABLE } from './answers.js';
import { parse, start, step, run, solve, stars, happy, GO, WAIT, E, S, W } from './sim.js';
import { careful, blind, careless } from './bots.js';
import { CHAPTERS, DAILY, DAILY_STEPS, WALK } from './rooms.js';
import { dailyText } from './daily.js';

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
      const from = { ...s, last: undefined }, hint = solve(room, from, step, 60000), warn = solve(room, from, step, 8000);
      assert.ok(hint.path && hint.path.length <= room.limit - s.t, `hint fails in ${text}`);
      assert.ok(warn.capped || (warn.path && warn.path.length <= room.limit - s.t), `false "lost" warning in ${text}`);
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
console.log('ok:', asked, 'HF answers,', n, 'rooms,', DAILY.length, 'dailies,', WALK.length, 'walk rooms');

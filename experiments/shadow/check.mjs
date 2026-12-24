// node experiments/shadow/check.mjs : the gate. No browser.
import assert from 'node:assert/strict';
import { ask, version } from '../kit/people/hf.js';
import { briefing, situations, keyOf, pack, answer } from './people.js';
import { HF, TABLE } from './answers.js';
import { parse, start, step, run, solve, stars, happy, code, far, GO, WAIT, E, S, W } from './sim.js';
import { careful, blind, careless, walker, lightOnly, noTurn, newcomer, without, IDEAS, difficulty } from './bots.js';
import { RULES, newWalk, door, offer, enter, burn, settle, way, rescue, canUndo, canHint, canSit, sit, pays, choices, packWalk, openWalk } from './walk.js';
import { BEST } from './best.js';
import { CHAPTERS, DAILY, DAILY_STEPS, WALK } from './rooms.js';
import { dailyText, level } from './daily.js';
import { hasPage, pageFault, pageIn, shelf } from './diary.js';
import { PAGES } from './pages.js';
import { LOOKS, PIECE, apart } from './looks.js';
import { Vector3, Mesh, BoxGeometry } from '../kitchen/vendor/r187/three.module.js';
import { fnv1a } from '../kit/seed.js';
import { mulberry32 } from '../kit/seed.js';
import { ready, herWay, short, wants, BUILD_CAP, isLost, wayOut, hintWay, nextGoal, pushes, mayEnd, missed, foresee, hardness, cleanSave, mergeSave, SAMPLE, plotFrom, plotText, cells, paint, resize } from './play.js';
import { tables, lineFor } from './words.js';

// 1. Every answer in the table is what live Human Framework says now.
assert.equal(version, '4.17.0'); assert.equal(HF, version);
let asked = 0;
for (const s of situations()) { assert.equal(TABLE[keyOf(s)], pack(ask(briefing(s))), 'HF answer changed for ' + keyOf(s)); assert.equal(pack(answer(s)), TABLE[keyOf(s)]); asked++; }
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

// Does the first event of a way match the goal? Read from the states only, not from what nextGoal reads.
const EVENT = {
  moth: (room, a, b) => b.done !== a.done && room.g[b.s] === 'w' && b.s, gem: (room, a, b) => b.done !== a.done && room.g[b.s] === 'v' && b.s,
  lamp: (room, a, b) => b.lamps !== a.lamps && 'AB'.includes(room.g[b.k]) && b.k, gate: (room, a, b) => b.gate !== a.gate && room.g[b.s] === 'p' && b.s,
  mirror: (room, a, b) => b.mir !== a.mir && room.g[b.s] === 'm' && b.s, push: (room, a, b) => b.bond < a.bond + (b.done !== a.done ? 1 : 0) && a.s,
  own: (room, a, b, act) => act !== GO && b.last.action === 'wish' && b.s !== a.s && b.s, flee: (room, a, b) => b.last.action === 'shade' && b.s !== a.s && a.s,
};
function comes(room, from, path, goal) {
  let a = { ...from, last: undefined };
  for (const act of path) {
    const b = step({ ...room, limit: 0 }, a, act);
    for (const [kind, sees] of Object.entries(EVENT)) { const cell = sees(room, a, b, act); if (cell !== false) return goal.kind === kind && goal.cells.length === 1 && goal.cells[0] === cell && room.g[cell] !== '#'; }
    a = b;
  }
  return a.out === 'won' && goal.kind === 'doors' && goal.cells[0] === a.k && goal.cells[1] === a.s;
}

// The house as it was on 2026-12-22, room ids by chapter. Doors open and "next room" goes by the rooms solved in a chapter, so an old save
// keeps every open door as long as a room stays in its chapter. Lessons go by id, so a place inside the chapter is free.
const idOf = text => fnv1a(text).toString(36);
const FIRST = [
  '1rumhn6 1jkw1v2 1r66605 i8hnpv gocvrz pifo0p',
  'jhaodl 1ddjuej rbzg0c vl0e9m 7p10g5 1njz6zp',
  'emeusf iesbio dpc3qg e1t0qr 18ivrj7 h7mqmk',
  '7phsrk 188cnb0 1tfle3t 1xljkbi 1hgiynt f8etwb sjt3da 18jwwu2 ktpw82',
  '1s8t3z2 106snmk pzf7n x9y8k9 jgrv2m 1ce5l2z xww60z 17w9xas',
  '6rvx0e 1xgop6a 14i68z6 wm7ek ke1bf5',
  'ub1srb 1h27u73 esjlkm 1e7hf21 b1r22u',
  '11izk1x 1ykzhxg 4zgpyu qw30id',
].map(x => x.split(' '));
const byId = new Map(CHAPTERS.flat().map(t => [idOf(t), t])), old = (c, i) => byId.get(FIRST[c][i]);
const moved = house => FIRST.some((list, c) => { const now = house[c].map(idOf); return list.some(id => !now.includes(id)); });
assert.ok(!moved(CHAPTERS));
assert.ok(moved(CHAPTERS.map((l, c) => (c ? l : l.slice(0, -1))))); assert.ok(moved([CHAPTERS[1], CHAPTERS[0], ...CHAPTERS.slice(2)]));      // known bad

// The sixteen rooms added on 2026-12-23, by id: what the room cannot be won without. star: the moves star cannot.
// instead: the same room with one letter changed, which takes more than the best count for a star or has no way out.
const NEW = {
  '1f2v8ob': { gentle: 1, door: ['sheStops'] },      // a block stops her, you walk
  '1m4dfs1': { gentle: 1, star: ['no'] },      // her no holds her where you want her
  '1e2c03q': { gentle: 1, star: ['sulk'] },      // she sulks on her door and stays there
  '9z5j7b': { gentle: 1, door: ['turn', 'plan'] },      // Shade goes
  'c3t5rq': { gentle: 1, door: ['plan'], instead: ['Sv', 'S.'] },      // the gem is a plan too, and with it she trusts you enough for the light
  'e0eq3o': { gentle: 1, door: ['out'], instead: ['p1', 'p3'] },      // her patience runs out
  '4gb4mw': { gentle: 1, door: ['early'], instead: ['b1', 'b2'] },      // she starts stubborn
  '12anqo9': { door: ['no', 'plan'] },      // lose a heart on purpose, the moth gives it back
  'jwymmh': { door: ['own', 'plan'] },      // you walk one way while she goes hers
  '1ytduug': { door: ['own', 'plan', 'sheStops'] },      // you move her off, she comes back by herself while you walk on
  '1n52wjf': { door: ['lamp', 'flee'] },      // turn the lamp on over her and she jumps
  '65rxd1': { door: ['own', 'gate'] },      // let her wander over the plate to open your gate
  '1oe9fdd': { door: ['flee'] },      // the beam pushes her along
  '1pnca28': { door: ['mirror'] },      // trade places
  'yp8ljd': { door: ['lamp', 'flee', 'gate'] },      // her plate opens your gate, then your lamp makes her jump
  '4nr79p': { door: ['no', 'sulk', 'own', 'gate', 'lamp'] },      // make her sulk, then she does only what she wants, and that opens the gate
};
{
  const holds = (text, { door = [], star = [] }) => { const room = parse(text); return door.every(x => !without(room, x)) && star.every(x => { const n = without(room, x); return !n || n > room.par; }); };
  for (const [id, needs] of Object.entries(NEW)) {
    const text = byId.get(id); assert.ok(text, 'no room ' + id); assert.ok(holds(text, needs), 'the idea is not needed in ' + text);
    for (const x of [...needs.door || [], ...needs.star || []]) assert.ok(x in IDEAS);
    if (needs.instead) { const [a, b] = needs.instead, room = parse(text.replace(a, b)), { path } = solve(room); assert.ok(text.includes(a)); assert.ok(!path || path.length > room.par, 'it goes as well with ' + b); const own = careful(parse(text)); assert.ok(own.moves < room.par); }
    if (needs.gentle) assert.ok(!(id in PAGES), 'a room that teaches one thing has a paper too: ' + text);
    else { const room = parse(text); assert.ok(!blind(room).won, text); assert.ok(!lightOnly(room).won || needs.door.includes('mirror'), text); }
  }
  assert.ok(!holds(old(0, 4), { door: ['no'] })); assert.ok(!holds(old(6, 2), { door: ['mirror'] })); assert.ok(!holds(old(2, 2), { door: ['own'] }));      // known bad: rooms that have another way
  // Trade places: each of the two starts beside the other one's door.
  const swap = text => { const r = parse(text), near = (a, b) => Math.abs(a % r.w - b % r.w) + Math.abs((a / r.w | 0) - (b / r.w | 0)) === 1; return near(r.kid, r.sdoor) && near(r.shade, r.door); };
  assert.ok(swap(byId.get('1pnca28'))); assert.ok(!swap(old(6, 2)));
}

// The first eight rooms: a careful newcomer is out after at most one lost move in 6 of 10 plays. In the order before this the fifth was not.
{
  const quick = text => { const room = parse(text); let n = 0; for (let seed = 1; seed <= 100; seed++) n += newcomer(room, seed) < 2; return n; };
  const rows = CHAPTERS.slice(0, 2).map(list => list.map(quick));
  console.log('A careful newcomer loses the way at most once, per 100 plays, Bedroom:', rows[0].join(' '), 'Hallway:', rows[1].join(' '));
  const ladder = list => list.slice(0, 8).every(x => x >= 60); assert.ok(ladder(rows[0])); assert.ok(!ladder(FIRST[0].map((_, i) => quick(old(0, i)))));
  assert.ok(rows[1].slice(-3).every(x => x >= 90));      // the three before the Stairs are gentle
  // Each of them asks for at most one idea more than the rooms before it.
  const met = new Set(); for (const text of CHAPTERS[0].slice(0, 8)) { const room = parse(text), fresh = Object.keys(IDEAS).filter(x => { const n = without(room, x); return !met.has(x) && (!n || n > room.par); }); assert.ok(fresh.length <= 1, text + ' ' + fresh); fresh.forEach(x => met.add(x)); }
}

// Inside a chapter the rooms go from easy to hard. A room that shows a new thing goes before the rooms that ask for it, and the last three
// of the Hallway each show one new thing, so that chapter is sorted without them.
{
  const LEAD = ['7phsrk', '6rvx0e'], TAIL = ['c3t5rq', 'e0eq3o', '4gb4mw'], hard = new Map(CHAPTERS.flat().map(x => [idOf(x), difficulty(x)]));
  const sorted = house => house.slice(1).every(list => { const ids = list.map(idOf).filter(id => !LEAD.includes(id) && !TAIL.includes(id)); return ids.every((id, i) => !i || hard.get(ids[i - 1]) <= hard.get(id)); });
  assert.ok(sorted(CHAPTERS)); assert.ok(!sorted(FIRST.map(l => l.map(id => byId.get(id)))));      // known bad: the order before this
  for (const id of LEAD) assert.equal(CHAPTERS.flatMap(l => idOf(l[0])).filter(x => x === id).length, 1); assert.deepEqual(CHAPTERS[1].slice(-3).map(idOf), TAIL);
  // What an outside player found on 2026-12-23: the third Hallway room was easier than the first, the third Stairs room than the first, and the first Living room than the first Stairs room.
  assert.ok(hard.get('9z5j7b') < hard.get('jhaodl')); assert.ok(hard.get('jwymmh') < hard.get('emeusf')); assert.ok(hard.get('7phsrk') < hard.get('emeusf')); assert.ok(difficulty(CHAPTERS[2][0]) < difficulty(CHAPTERS[3][0]));
  const has = (id, c) => byId.get(id).split(';')[0].includes(c), met = new Set('w'); for (const id of [...CHAPTERS[1], ...CHAPTERS[2]].map(idOf)) if (has(id, 'v') && !met.has('v')) { assert.equal(id, 'c3t5rq'); met.add('v'); }      // the blue stone is met in its own room
  const first = room => { const st = start(room); return wants(room, st); }; assert.equal(first(parse(byId.get('emeusf'))), 'moth'); assert.equal(first(parse(byId.get('jwymmh'))), 'moth');      // what tipFirst and tipStairs say
}

// Her way to her door: around the light below trust 3, through it at trust 3, and none when light closes it. The beam closes nothing.
{
  const at = (x, more) => herWay(parse(x), { ...start(parse(x)), ...more }); assert.equal(at('KS*d/D...;b2'), 4); assert.equal(at('KS*d/D...;b3'), 2); assert.equal(at('KS*d/D##.;b2'), -1); assert.equal(at('KS1d/D##.;b2', { t: 0 }), 2); assert.equal(at('KSad/DA#.;b2', { lamps: 0 }), 2);
  const no = parse('KS*d/D##.;b2l9'); assert.equal(short(no, start(no)).who, 'Light'); assert.equal(short(parse('KS.d/D##.;b2l9'), start(parse('KS.d/D##.;b2l9'))).who, 'Her'); assert.notEqual(far(no)[1][no.shade], -1);      // known bad: walls only says 2
}
// One name for one thing: the blue stone. And the medal says what it counts.
for (const [k, v] of Object.entries(tables.en)) assert.ok(!/\bgems?\b/i.test([v].flat().join(' ')), k);
assert.match(tables.en.m_kind, /^A win without a push in 5/); assert.match(tables.tr.m_kind, /bir çıkış/);

// 3. The gate, on every room of the house.
const rooms = CHAPTERS.flat().map(t => parse(t));
let won = { careful: 0, blind: 0, careless: 0 }, tries = 0, order = [];
const goals = {}, firstGoal = [];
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
      const from = { ...s, last: undefined }, budget = room.limit - s.t, hint = hintWay(room, s, budget), full = solve(room, from, step, 60000);
      assert.ok(hint.path && hint.path.length === full.path.length && hint.path.length <= budget, `hint fails in ${text}`);
      assert.ok(!isLost(room, s, budget), `false "lost" warning in ${text}`);
      // The first press of Hint names something that really comes next, on the square it lights.
      const goal = nextGoal(room, hint.path, s);
      goals[goal.kind] = (goals[goal.kind] || 0) + 1; assert.ok(comes(room, s, hint.path, goal), `hint names the wrong thing in ${text}`);
      // Known bad: the same goal on a way that stops one move before it.
      assert.ok(!comes(room, s, hint.path.slice(0, goal.turns - 1), goal));
      if (!s.t && c > 1) firstGoal.push(goal.turns);
    });
    order.push([c, i, a.moves]);
  });
});
firstGoal.sort((a, b) => a - b);
const midGoal = firstGoal[firstGoal.length >> 1];
console.log('Hint, first press, on the best paths:', goals, 'Moves to it at the start, from the Stairs on, median:', midGoal, 'one move away in', firstGoal.filter(x => x < 2).length, 'of', firstGoal.length);
assert.ok(midGoal >= 2); assert.deepEqual(Object.keys(goals).sort(), [...Object.keys(EVENT), 'doors'].sort());      // every kind is met
// Of two ways just as short, Hint takes the one that keeps her happy.
{ const spared = CHAPTERS.flat().filter(text => { const room = parse(text), h = hintWay(room, start(room), room.limit).path; return h.length === room.par - 1 && happy(room, run(room, h).st) && !happy(room, careful(room).st); });
  console.log('Rooms where Hint takes an equal way that keeps her happy, and the plain search does not:', spared.length); assert.ok(spared.length > 0); }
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

// A player who knows only light ("she does not go into it"), not trust, her plan or patience. Reported, not asserted.
console.log('Knows only the light rules, rooms won by chapter:', CHAPTERS.map(list => `${list.filter(t => lightOnly(parse(t)).won).length}/${list.length}`).join(' '));
// "Shade goes" is the answer in some rooms: without it the moves star is lost, or there is no way out inside the limit.
{
  const need = list => { const out = { star: 0, door: 0 }; for (const text of list) { const room = parse(text), { path, capped } = noTurn(room); assert.ok(!capped, text);
    if (!path || path.length > room.par) out.star++; if (!path || path.length > room.limit) out.door++; } return out; };
  const added = [3, 4].map(c => [2, 4, 6].map(i => old(c, i))), all = [3, 4].map(c => need(CHAPTERS[c])), before = [3, 4].map((c, k) => need(CHAPTERS[c].filter(t => !added[k].includes(t))));
  const enough = ([living, kitchen]) => living.star >= 3 && living.door >= 2 && kitchen.star >= 3;
  console.log('Rooms that need "Shade goes" (for the star / to get out), Living room and Kitchen:', all.map(x => `${x.star}/${x.door}`).join(', '), 'before the six rooms:', before.map(x => `${x.star}/${x.door}`).join(', '));
  assert.ok(enough(all)); assert.ok(!enough(before));      // known bad: the house without them
  const lucky = room => { let n = 0; for (let seed = 1; seed <= 40; seed++) n += careless(room, seed).won; return n; };
  const other = text => { const room = parse(text); return run(room, careful(room).path).trail.filter(s => s.last && (s.last.verdict !== 'assented' || s.last.asked === 'wish' || s.last.glare)).length; };
  for (const text of added.flat()) { const room = parse(text), h = solve(room, start(room), step, 80000, s => happy(room, s)).path;
    assert.equal(need([text]).door, 1); assert.ok(other(text) >= 2); assert.ok(h.length <= room.par - 1 + 8); assert.ok(!blind(room).won); assert.ok(lucky(room) <= 2); }
  assert.ok(lucky(parse('KS/Dd;b2')) > 2);      // known bad: a room that luck wins
  assert.ok(other(CHAPTERS[0][0]) < 2);
}

// Shade's diary: where the papers lie, and the words on them.
{
  const house = new Map(CHAPTERS.flat().map(t => [idOf(t), t])), lists = CHAPTERS.map(l => l.map(t => ({ id: idOf(t) })));
  let runs = 0, luck = 0, worst = 0;
  const byLuck = (room, cell) => { let got = 0; for (let seed = 1; seed <= 200; seed++) { const rand = mulberry32(seed), t = [start(room)]; while (!t.at(-1).out) t.push(step(room, { ...t.at(-1), last: undefined }, rand() * 6 | 0)); got += t.at(-1).out === 'won' && hasPage(t, cell); } return got; };
  assert.ok(byLuck(parse('KS/Dd;b2l9'), 1) >= 2);      // known bad: a small room
  for (const [id, cell] of Object.entries(PAGES)) {
    const text = house.get(id); assert.ok(text, 'a paper in no room: ' + id); const room = parse(text);
    assert.equal(pageFault(room, cell), '', text);
    // Hint, asked again before each move, never picks it up.
    const trail = [start(room)]; while (!trail.at(-1).out) trail.push(step(room, { ...trail.at(-1), last: undefined }, hintWay(room, trail.at(-1), room.limit - trail.at(-1).t).path[0]));
    assert.equal(trail.at(-1).out, 'won'); assert.ok(!hasPage(trail, cell), 'Hint finds the paper in ' + text);
    assert.ok(hasPage(trail, room.sdoor));      // known bad: a square on Hint's way
    const got = byLuck(room, cell);
    assert.ok(got < 2, 'luck finds the paper in ' + text); runs += 200; luck += got; worst = Math.max(worst, got);
    // Known bad: under her own moth, on her starting square, on a block.
    for (const bad of [...room.wishes, room.shade, room.g.indexOf('#')]) if (bad >= 0) assert.notEqual(pageFault(room, bad), '');
  }
  // Known bad: a plain floor square that her best way crosses anyway.
  { let tried = 0; for (const text of house.values()) { const room = parse(text), h = solve(room, start(room), step, 80000, s => happy(room, s)).path; for (const { s } of h ? run(room, h).trail : []) if (room.g[s] === '.') { assert.equal(pageFault(room, s), 'on the way that keeps her happy'); tried++; break; } } assert.ok(tried > 20); }
  const count = shelf(lists, {}), sum = count.reduce((n, s) => n + s.all, 0);
  assert.equal(sum, Object.keys(PAGES).length); assert.ok(sum >= 46);
  for (const l of ['en', 'tr']) {
    const words = count.map((_, c) => tables[l]['page' + c]); assert.deepEqual(words.map(w => w.length), count.map(s => s.all), `words.js ${l}: page0 to page7 need ${count.map(x => x.all)} lines, one for each paper in pages.js, and have ${words.map(w => w.length)}`);
    const all = [...words.flat(), ...tables[l].pageEnd]; assert.equal(new Set(all).size, all.length); for (const w of all) assert.ok(w.length <= 135, w);
  }
  // A page never says a thing about its chapter's rooms that they deny. "No lamp" needs rooms without lamp light, a button or a light that is always on.
  const dark = /no lamp|without a lamp|lamba yok|lambası olmayan|lambasız/i, denies = (list, words) => words.some(w => dark.test(w)) && list.some(t => /[aAbB*]/.test(t.split(';')[0]));
  for (const l of ['en', 'tr']) { CHAPTERS.forEach((list, c) => assert.ok(!denies(list, tables[l]['page' + c]), 'page' + c)); assert.ok(!denies(CHAPTERS[7], [tables[l].page4.at(-1)])); }
  assert.ok(denies(CHAPTERS[7], ['No lamp up here. One window.'])); assert.ok(denies(CHAPTERS[7], ['Burada lamba yok.']));      // known bad: the words before this
  const first = lists[1].find(r => r.id in PAGES).id; assert.deepEqual([shelf(lists, { [first]: 1 })[1].got, pageIn(first, { [first]: 1 }), pageIn(first), pageIn('nowhere')], [1, -1, PAGES[first], -1]);
  console.log('Diary:', sum, 'papers, by chapter', count.map(s => s.all).join(' ') + '. Random play gets one out in', luck, 'of', runs, 'runs, at most', worst, 'of 200 in one room');
}

// The colour sets: floors and blocks keep away from every piece and from each other, and two chapters never share a floor.
{
  const fault = ({ floor, wall }) => floor.some(f => Object.values(PIECE).some(p => apart(f, p) < 30)) || wall.some(w => Object.values(PIECE).some(p => apart(w, p) < 27)) || floor.some(f => wall.some(w => apart(f, w) < 26));
  assert.equal(LOOKS.length, CHAPTERS.length); LOOKS.forEach((look, i) => assert.ok(!fault(look), 'colours of chapter ' + (i + 1)));
  LOOKS.forEach((a, i) => LOOKS.slice(i + 1).forEach(b => { for (const x of a.floor) for (const y of b.floor) assert.ok(apart(x, y) >= 21); }));
  assert.ok(fault({ floor: [0x3a4296, 0x4852ad], wall: [0xff7a6b, 0x4fd6c8, 0xffc857, 0xb58cff, 0x6fb7ff] }));      // known bad: the colours before this
}
// The word on the daily: each one is used for a fifth of the days or more, and a room added later goes by its shortest way.
{
  const n = { easy: 0, medium: 0, hard: 0 }; for (const text of DAILY) n[hardness(text)]++;
  console.log('Dailies by label:', n); for (const x of Object.values(n)) assert.ok(x >= DAILY.length / 5);
  assert.deepEqual([9, 10, 12, 13].map(best => level({ par: best + 1 })), ['easy', 'medium', 'medium', 'hard']);
}

// 4. Lists players see: every daily and walk room has a way out; ids are unique.
const ids = new Set(CHAPTERS.flat());
assert.equal(ids.size, n);
for (const text of DAILY) { const room = parse(text), a = careful(room); assert.ok(a.won && a.moves < room.limit, 'daily ' + text); }
assert.equal(DAILY_STEPS[0][0], ''); assert.equal(DAILY_STEPS.at(-1)[1], DAILY.length);
assert.equal(dailyText('2026-12-22'), DAILY[0]); assert.equal(dailyText('2026-12-25'), DAILY[3]); assert.equal(dailyText('2027-04-21'), DAILY[0]);
for (let d = 0; d < 400; d++) assert.ok(DAILY.includes(dailyText(new Date(Date.UTC(2026, 11, 20 + d)).toISOString().slice(0, 10))));

// 5. The "room is lost" warning speaks in every lost state, also in the big rooms. A search of 8,000 states with no bound on the
// moves was silent in three of them, so those get more runs, and silent counts the states it would miss.
let lostStates = 0, silent = 0;
CHAPTERS.forEach((list, c) => list.forEach((text, i) => {
  const room = parse(text), seeds = [old(5, 3), old(5, 4), old(7, 3)].includes(text) ? 4 : 1;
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

// 6. Night walk. The table of shortest counts first: 162 rooms at 4 trust levels, each worked out again.
{
  const shortest = (text, bond) => { const room = parse(text), out = solve(room, { ...start(room), bond }); assert.ok(!out.capped); return out.path?.length || 0; };
  assert.equal(BEST.length, WALK.length);
  WALK.forEach((text, k) => assert.deepEqual(BEST[k], [0, 1, 2, 3].map(bond => shortest(text, bond)), 'best.js is stale for walk room ' + k));
  assert.notEqual(shortest(WALK[1], 2), BEST[0][2]);      // known bad: a row that moved by one place
  assert.ok(BEST.every(row => row[RULES.base]));
}
// The candle, move by move.
{
  const text = 'K..D/S.w*/...d;b2', list = [text, text], best = [[0, 9, 6, 5], [0, 9, 6, 5]];
  const walk = newWalk(1); assert.equal(walk.candle, 18);
  const { room, add } = enter(walk, 0, list, best); assert.equal(add, 6); assert.equal(walk.candle, 24); assert.equal(room.limit, 0);
  const a = start(room), b = step(room, a, E), c = step(room, b, E);
  assert.equal(burn(walk, b), 0); assert.equal(walk.candle, 23); assert.equal(burn(walk, c), 4); assert.equal(walk.candle, 26);
  walk.candle -= RULES.undo; assert.equal(burn(walk, step(room, b, E)), 0); assert.equal(walk.candle, 24);      // the moth again after Undo: paid once
  // The last move of the candle: out, saved by a moth, or won.
  const dim = candle => ({ ...newWalk(1), candle }); let st = step(room, a, E); burn(dim(1), st); assert.equal(st.out, 'lost');
  st = step(room, b, E); let w = dim(1); burn(w, st); assert.equal(st.out, undefined); assert.equal(w.candle, 4);
  st = { ...step(room, a, E), out: 'won' }; w = dim(1); burn(w, st); assert.equal(st.out, 'won'); assert.equal(w.candle, 0);
  assert.deepEqual([canUndo(dim(1)), canUndo(dim(2)), canHint(dim(2)), canHint(dim(3))], [false, true, false, true]);      // neither puts the candle out
  // Each room brings less, never less than 1, and the same room brings the same at every trust.
  const at = (n, bond) => door({ ...newWalk(1), n, bond }, 0, list, best);
  assert.deepEqual([at(0, 2).add, at(10, 2).add, at(90, 2).add, at(0, 1).add, at(0, 3).add], [6, 4, 1, 6, 6]); assert.deepEqual([at(0, 1).best, at(0, 3).best], [9, 5]);
  // A sulk ends at the door; a rest costs candle and is offered only when her trust is low.
  const data = cleanSave({ v: 1, walk: 9 }), sad = newWalk(1); settle(data, sad, { bond: 0 }); assert.deepEqual([sad.bond, sad.calmed, sad.n, data.walk], [1, true, 1, 9]);
  assert.ok(canSit(sad)); assert.ok(sit(sad)); assert.deepEqual([sad.bond, sad.candle, sad.sits], [2, 16, 1]); assert.ok(!sit(sad)); assert.equal(sad.candle, 16);
  assert.ok(!canSit({ ...sad, bond: 1, candle: RULES.sit }));
  const best9 = cleanSave({ v: 1, walk: 1 }); for (let i = 0; i < 3; i++) settle(best9, sad, { bond: 2 }); assert.equal(best9.walk, 4);
}
// Doors: two, different, new to this walk, open at every trust from here up, the same for the same seed and choices.
{
  const tour = (seed, choose) => { const walk = newWalk(seed), seen = []; for (let i = 0; i < 90; i++) { const d = offer(walk); assert.equal(d.length, 2); assert.notEqual(d[0].k, d[1].k); assert.deepEqual(offer(walk), d);
    for (const { k } of d) { assert.ok(i > 60 || !walk.used.has(k)); for (let bond = walk.bond; bond < 4; bond++) assert.ok(BEST[k][bond]); }
    seen.push(d.map(x => x.k).join()); enter(walk, d[choose(i)].k); walk.n++; walk.bond = 1 + i % 3; } return seen; };
  for (let seed = 1; seed <= 20; seed++) assert.deepEqual(tour(seed, i => i % 2), tour(seed, i => i % 2));
  assert.notDeepEqual(tour(1, i => i % 2), tour(2, i => i % 2)); assert.notDeepEqual(tour(1, () => 0), tour(1, () => 1));
  const few = [[0, 0, 5, 5], [0, 4, 4, 4]], text = 'KS/Dd', pair = bond => offer({ ...newWalk(1), bond }, [text, text], few).map(d => d.k);
  assert.deepEqual([pair(2), pair(1), pair(0)], [[0, 1], [1], [1]]); assert.deepEqual(offer(newWalk(1), [text], [[0, 0, 0, 0]]), []);
}
// "No way out" in the walk counts the candle and the moths on the way. The reference tries every state with every candle count.
const plain = (room, st, candle, paid) => {
  const seen = new Set(), free = { ...room, limit: 0 }; let row = [[{ ...st, last: undefined }, candle, paid]];
  for (let n = 1; row.length; n++) { const next = []; for (const [s, c, p] of row) for (const act of [0, 1, 2, 3, 4, 5]) {
    const nx = step(free, s, act), i = nx.last.got, pay = i >= 0 && !(p >> i & 1), left = c - 1 + (pay ? RULES.moth : 0), key = code(room, nx) + '/' + left + '/' + (pay ? p | 1 << i : p);
    if (nx.out) return n; if (left > 0 && !seen.has(key)) { seen.add(key); next.push([nx, left, pay ? p | 1 << i : p]); } } row = next; }
  return 0;
};
{
  let asked = 0, none = 0, wrong = 0;
  for (let k = 0; k < WALK.length; k += 9) { const room = parse(WALK[k]), rand = mulberry32(k); room.bond = 2;
    for (let go = 0; go < 6; go++) { let s = start(room); for (let i = 0; i < go * 2 && !s.out; i++) s = step({ ...room, limit: 0 }, s, rand() * 6 | 0); if (s.out) continue;
      const walk = { ...newWalk(1), candle: 3 + (rand() * 20 | 0), paid: rand() * 4 & s.done }, real = plain(room, s, walk.candle, walk.paid), out = way(room, s, walk);
      assert.equal(out.path?.length || 0, real, 'way out is wrong in walk room ' + k); asked++; if (!real) none++; else if (isLost(room, s, walk.candle)) wrong++; } }
  console.log('Walk: way out checked in', asked, 'states,', none, 'with none. A search that forgets the moths is wrong in', wrong); assert.ok(none > 5 && wrong > 0);
  // Undo advice: the number of moves to take back, and 0 when the candle is too short for that too.
  const room = parse('K.D/S.d;b2'), trail = [start(room), step(room, start(room), WAIT)];
  assert.equal(rescue(room, trail, { ...newWalk(1), candle: 2 }), 0); assert.equal(rescue(room, trail, { ...newWalk(1), candle: 3 }), 1);
}
// A door is marked "too short" exactly when no play gets out of the room behind it. The reference tries every state with every candle count.
{
  let shut = 0, open = 0, naive = 0;
  for (let k = 3; k < WALK.length; k += 12) for (const candle of [1, 3, 5]) for (const bond of [1, 2]) {
    const walk = { ...newWalk(1), n: 9, candle, bond }; if (!BEST[k][bond]) continue;
    const then = { ...walk, used: new Set() }, { room } = enter(then, k), real = plain(room, start(room), then.candle, 0) > 0;
    assert.equal(pays(walk, k), real, 'the door is wrong for walk room ' + k); assert.equal(walk.candle, candle); assert.equal(walk.used.size, 0); real ? open++ : shut++; if ((BEST[k][bond] <= then.candle) !== real) naive++;
  }
  console.log('Walk doors:', open, 'the candle pays for,', shut, 'it does not. Without the moths it is wrong in', naive); assert.ok(open > 5 && shut > 5 && naive > 0);
  // "Sit together": the doors stay, the numbers are the ones that come, and it is not offered when no room could be paid for afterwards.
  let shown = 0, better = 0, trap = 0;
  for (let seed = 1; seed <= 60; seed++) for (const candle of [1, 3, 4, 9, 20]) {
    const walk = { ...newWalk(seed), n: 1 + seed % 12, candle, bond: 1 }, was = choices(walk); assert.equal(walk.candle, candle); assert.equal(walk.bond, 1);
    if (canSit(walk) && !was.sit) trap++; if (!was.sit) continue; shown++;
    assert.ok(sit(walk)); const now = choices(walk); assert.deepEqual(now.doors.map(d => d.k), was.doors.map(d => d.k)); assert.deepEqual(was.doors.map(d => d.after), now.doors.map(d => (d.pays ? d.best : 0))); assert.ok(now.doors.some(d => d.pays)); assert.equal(now.sit, false);
    if (was.doors.some(d => d.after && d.after < d.best)) better++;
  }
  assert.ok(shown > 20 && better > 5 && better < shown && trap > 0);
}
// A walk outlives the page: kept after every move, it goes on with the same candle, trail, trust and doors. Anything broken opens nothing.
{
  for (let seed = 1; seed <= 8; seed++) {
    const walk = newWalk(seed), rand = mulberry32(seed), json = x => JSON.parse(JSON.stringify(x)), data = cleanSave(null);
    for (let n = 0; n < 6; n++) {
      const k = offer(walk)[rand() * 2 | 0].k;
      if (n) { const back = openWalk(json(packWalk(walk))); assert.equal(back.k, -1); assert.deepEqual(choices(back.walk), choices(walk)); assert.deepEqual([...back.walk.used], [...walk.used]); }
      const { room } = enter(walk, k), trail = [start(room)]; walk.candle += 20;
      for (const a of way(room, trail[0], walk).path) {
        const back = openWalk(json(packWalk(walk, k, trail, { hinted: true, undos: 2 }))); assert.deepEqual(back.trail.map(s => code(back.room, s)), trail.map(s => code(room, s))); assert.deepEqual([back.walk.candle, back.walk.paid, back.walk.n, back.hinted, back.undos, back.room.best], [walk.candle, walk.paid, walk.n, true, 2, room.best]);
        trail.push(step(room, { ...trail.at(-1), last: undefined }, a)); burn(walk, trail.at(-1));
      }
      assert.equal(openWalk(json(packWalk(walk, k, trail))), null);      // a room that is over is not a place to go on from
      settle(data, walk, trail.at(-1));
    }
    const twin = openWalk(json((offer(walk), packWalk(walk)))).walk; for (const w of [walk, twin]) { enter(w, offer(w)[0].k); w.n++; } assert.deepEqual(offer(twin), offer(walk));      // also the doors after the next room
    const good = json((offer(walk), packWalk(walk))); assert.ok(openWalk(good));
    for (const bad of [{ v: 2 }, { seed: 'x' }, { n: 0 }, { n: -1 }, { candle: 1.5 }, { bond: 4 }, { bond: 0 }, { used: [WALK.length] }, { used: 5 }, { k: 999 }, { k: 3, acts: '9' }, { k: 3, acts: 5e9 }, { doors: [] }, { doors: [1, 2, 3] }, { doors: null }, { paid: 9 }, { k: 3, candle: 0 }]) assert.equal(openWalk({ ...good, ...bad }), null, JSON.stringify(bad));
  }
  for (const bad of [null, 5, [], {}]) assert.equal(openWalk(bad), null);
}
// Two doors are a choice: at most one pair in ten has a door that is both longer and poorer (43 in 100 before 2026-12-23).
{ let bad = 0, all = 0; const prize = d => d.has.filter(x => x === 'moth' || x === 'gem').length, worse = (x, y) => x.best > y.best && x.add - x.best < y.add - y.best && prize(x) <= prize(y);
  for (let s = 1; s <= 60; s++) for (const bond of [1, 2, 3]) for (const n of [0, 1, 3, 6, 10]) { const w = newWalk(s * 7919); w.bond = bond; w.n = n; const [a, b] = offer(w); if (b) { all++; bad += worse(a, b) || worse(b, a); } }
  console.log('Walk doors with no real choice:', bad, 'of', all); assert.ok(all > 800 && bad / all < .1); }
// Whole walks with real moves. 60 seeds each with CHECK_ALL=1.
{
  const many = process.env.CHECK_ALL === '1' ? 60 : 16, all = [];
  const play = (name, opts, seeds = many) => { const r = Array.from({ length: seeds }, (_, i) => walker(i + 1, opts)), n = r.map(x => x.n).sort((a, b) => a - b), at = p => n[Math.min(seeds - 1, p * seeds | 0)];
    if (!opts.rules) all.push(...r); return { name, low: at(.1), mid: at(.5), high: at(.9), most: n.at(-1), mean: +(n.reduce((a, b) => a + b) / seeds).toFixed(1), r }; };
  const rows = [play('perfect', {}), play('good (15% slips, plans)', { slip: .15 }), play('good, no moths', { slip: .15, moths: false }), play('good, any door', { slip: .15, doors: false }), play('good, no moths, any door', { slip: .15, moths: false, doors: false }), play('fair (30% slips, plans)', { slip: .3 }),
    play('shows the move every time', { hints: true }), play('plain shadow', { kind: 'blind' }), play('random buttons', { kind: 'random' })];
  console.log('Night walk, rooms cleared in', many, 'walks:'); for (const { name, low, mid, high, mean } of rows) console.log(`  ${name}: ${low} / ${mid} / ${high}, mean ${mean}`);
  const [perfect, good, noMoths, anyDoor, neither, , hints, shadow, random] = rows;
  const honest = r => r.every(x => (x.why === 'short' || (x.why === 'candle' && x.candle === 0)) && x.saved === x.n);      // every walk ends with the candle, burned down or too short for both doors, and every room is banked
  const ends = row => row.most < 40;
  assert.ok(honest(all)); assert.ok(ends(perfect)); assert.ok(hints.mid <= 3); 
  // Each of the two plans pays by itself, with the other held still. Door choice carries more than the moths.
  const gain = (a, b) => a.mean - b.mean; console.log('  gain from doors:', gain(good, anyDoor).toFixed(1), 'from moths:', gain(good, noMoths).toFixed(1), 'from moths with any door:', gain(anyDoor, neither).toFixed(1));
  assert.ok(gain(good, anyDoor) >= 3); assert.ok(gain(good, noMoths) >= 1.2);
  { const dull = { ...RULES, moth: 1 }, a = play('', { slip: .15, rules: dull }), b = play('', { slip: .15, moths: false, rules: dull }); console.log('  gain from moths that bring only 1:', gain(a, b).toFixed(1)); assert.ok(gain(a, b) < 1.2); }      // known bad: moths not worth a detour
  assert.equal(random.mid, 0); assert.equal(shadow.mid, 0);
  // Known bad: the rules before this. A sulk stays, each room brings what it costs, no moth candle.
  const old = play('old', { moths: false, doors: false, rests: false, most: 45, rules: { ...RULES, candle: 12, floor: 0, base: -1, shrink: 0, moth: 0 } }, 6); assert.ok(!honest(old.r)); assert.ok(!ends(old));
}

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
  const a = tab({ rooms: { x: r(5, 1, 0, 0), y: r(4, 0, 0, 1) }, days: { d1: { s: 1, m: 12 } }, pages: { x: 1 }, walk: 5, stickers: ['moth'], medals: ['first'], draft: 'A', later: 7 });
  const b = tab({ rooms: { x: r(7, 0, 1, 1), z: r(3, 1, 0, 1), two: r(3, 1, 0, 1) }, days: { d1: { s: 3, m: 8 }, d2: { s: 2, m: 9 } }, pages: { z: 1 }, walk: 2, made: 1, stickers: ['lamp', 'moth'], draft: 'B' });
  const both = mergeSave(a, b, id => (id === 'two' ? 2 : 3));
  assert.deepEqual(both.rooms.x, { s: 3, m: 5, p: true, h: true, k: true }); assert.deepEqual(Object.keys(both.rooms).sort(), ['two', 'x', 'y', 'z']);
  assert.deepEqual(both.days, { d1: { s: 1, m: 12 }, d2: { s: 2, m: 9 } });     // the first win of a day counts
  assert.deepEqual([both.walk, both.made, both.stickers, both.medals, both.draft, both.later], [5, 1, ['moth', 'lamp'], ['first'], 'A', 7]);
  assert.deepEqual(both.pages, { x: 1, z: 1 }); assert.deepEqual(cleanSave({ v: 1, rooms: {} }).pages, {});      // a paper found in either tab; an old save has none
  assert.equal(mergeSave(a, b, () => 3, true).draft, 'B');
  assert.equal(mergeSave(tab({ rooms: { two: { s: 2, m: 3, p: true, h: true, k: true } } }), tab({ rooms: { two: r(3, 1, 0, 1) } }), () => 2).rooms.two.s, 2);
  for (const bad of [null, 5, { v: 2 }, { v: 1, rooms: 3, stickers: {}, pages: [1] }]) assert.deepEqual(cleanSave(bad), cleanSave(null));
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
console.log('Lost states the warning named:', lostStates, '(' + silent + ' past the old search).');
console.log('ok:', asked, 'HF answers,', n, 'rooms,', DAILY.length, 'dailies,', WALK.length, 'walk rooms');
// ---- 12. the paper room (flat.js), for a browser without WebGL: it answers like view.js and shows the same things ----
{
  const { lit } = await import('./sim.js'), { stage: cuts } = await import('./flat.js?own'), { pen } = await import('./page-stub.mjs'), { readFileSync } = await import('node:fs');
  const view = cuts({ clientWidth: 340, clientHeight: 400 }, pen()), seen = kind => view.parts.seen.filter(x => x.kind === kind), where = kind => seen(kind).map(x => x.i), wait = (s, dt = .04) => { for (let t = 0; t < s; t += dt) view.frame(dt); };
  // main.js asks the picture for nothing the paper one lacks.
  const main = readFileSync(new URL('./main.js', import.meta.url), 'utf8'), asked = [...new Set([...main.matchAll(/(?<!\/)\bview\??\.(\w+)/g)].map(m => m[1]))]; assert.ok(asked.length > 8); assert.deepEqual(asked.filter(name => !(name in view)), []);
  const cells = (room, c) => [...room.g].flatMap((x, i) => (x === c ? [i] : [])), sorted = list => [...list].sort((a, b) => a - b);
  let rooms = 0;
  CHAPTERS.forEach((list, look) => list.forEach(text => {
    const room = parse(text), trail = run(room, careful(room).path).trail; view.load(room, { look, page: -1 });
    for (const [n, st] of trail.entries()) {
      view.show(st, !n); wait(.6);
      assert.deepEqual([where('child'), where('shade')], st.out === 'won' && view.parts.opened > .97 ? [[], []] : [[st.k], [st.s]], text);
      assert.deepEqual(sorted([...where('moth'), ...where('stone')]), sorted(room.wishes.filter((_, i) => !(st.done >> i & 1))), text);
      assert.deepEqual(sorted(seen('light').filter(x => x.on).map(x => x.i)), [...room.g].flatMap((c, i) => ('*ab123'.includes(c) && lit(room, i, st.lamps, st.t) ? [i] : [])), text);
      assert.deepEqual(sorted(seen('furniture').flatMap(f => (f.w > 1 ? [f.i, f.i + 1] : f.d > 1 ? [f.i, f.i - room.w] : [f.i]))), cells(room, '#'), text);
      for (const [kind, c] of [['mirror', 'm'], ['gate', 'g'], ['plate', 'p']]) assert.deepEqual(where(kind), cells(room, c), text);
      assert.deepEqual(where('button').length, cells(room, 'A').length + cells(room, 'B').length); assert.ok(seen('gate').every(x => x.open === !!st.gate));
      const [kid, hers] = [false, true].map(h => seen('door').find(x => x.hers === h)); assert.deepEqual([kid.i, hers.i, kid.ready, hers.ready], [room.door, room.sdoor, st.k === room.door, st.s === room.sdoor], text);
    }
    assert.equal(trail.at(-1).out, 'won'); wait(1.4); assert.equal(view.parts.opened, 1); assert.deepEqual([seen('child').length, seen('shade').length], [0, 0]); rooms++;
  }));
  assert.equal(rooms, CHAPTERS.flat().length);
  // A tap means the square under the finger: the middle of a square and its feet give that square, outside gives none.
  for (const text of CHAPTERS.flat()) { const room = parse(text); view.load(room, {}); const [a, b, c] = [view.spot(0), view.spot(1), view.spot(room.w)], u = b[0] - a[0], v = c[1] - a[1]; for (let i = 0; i < room.g.length; i++) { const [x, y] = view.spot(i); assert.equal(view.cellAt(x, y + .5 * u), i, text); assert.ok(x > 0 && x < 340 && y > 0 && y + u < 400, text); } assert.ok(u > 30 && v > 26); assert.equal(view.cellAt(a[0] - u, a[1]), -1); assert.equal(view.cellAt(1, 399), -1); }
  // Signs: what Hint marks, what she will refuse, that she stays, the page of the diary, and where a beam goes next.
  let room = parse(CHAPTERS[0][2]), st = start(room); view.load(room, { page: 0 }); view.show(st, true); view.mark([1, 2]); view.warn([3]); view.frame(.02);
  assert.deepEqual([where('mark'), where('warn'), where('paper')], [[1, 2], [3], [0]]); view.show(st, true, true); view.mark([]); view.warn(); view.frame(.02); assert.deepEqual([where('mark'), where('warn'), where('paper')], [[], [], []]);
  assert.equal(view.parts.stay, false); view.show({ ...st, bond: 0 }, true); view.frame(.02); assert.equal(view.parts.stay, true);
  for (const text of CHAPTERS.flat().filter(t => /[123]/.test(t.split(';')[0]))) { room = parse(text); st = start(room); view.load(room, {}); view.show(st, true); view.frame(.02); for (const c of '123') for (const i of cells(room, c)) { const now = lit(room, i, st.lamps, st.t), next = lit(room, i, st.lamps, st.t + 1); assert.equal(view.parts.dots[i], now === next ? undefined : now ? 'dark' : 'white', text); } }
  // Her trust is in her face, a no is a shake of the head, and the tie is slack when she trusts little.
  room = parse(CHAPTERS[0][2]); st = start(room); view.load(room, {}); const faces = [0, 1, 2, 3].map(bond => { view.show({ ...st, bond }, true); view.frame(.02); return { ...view.parts.shade, tie: view.parts.tie?.slack }; });
  assert.deepEqual(faces.map(f => f.mouth), [0, 1, 2, 3]); assert.ok(faces[0].lid > faces[1].lid && faces[1].lid > faces[2].lid && faces[2].lid > faces[3].lid); assert.ok(faces[0].tie > faces[3].tie);
  view.react('refuse', [1, 0]); view.frame(.3); assert.equal(view.parts.shade.mouth, 0); assert.ok(Math.abs(view.parts.shade.x) > .03); wait(1); assert.equal(view.parts.shade.x, 0);
  // Reduced motion: every move is one picture, a face stays until the next move, and leaving is done at once.
  view.still = true; const list = run(room, careful(room).path).trail; view.load(room, {}); view.show(list[0], true);
  for (const next of list.slice(1)) { view.show(next); view.frame(.016); assert.equal(Math.floor(view.parts.child.x) + Math.floor(view.parts.child.y) * room.w, next.k); const a = JSON.stringify([view.parts.shade, view.parts.child, view.parts.opened, view.parts.seen]); wait(2); assert.equal(JSON.stringify([view.parts.shade, view.parts.child, view.parts.opened, view.parts.seen]), a); } assert.equal(view.parts.opened, 1); view.still = false;
  // Known bad: with motion the same two seconds do change the picture.
  view.load(room, {}); view.show(list[0], true); view.show(list[1]); view.frame(.016); const before = view.parts.child.x + view.parts.child.y + view.parts.shade.x; wait(2); assert.notEqual(view.parts.child.x + view.parts.child.y + view.parts.shade.x, before);
  // Nothing hides the square behind it: the box round what is drawn, in squares, against the top of its own square (K high). Light and shadows do not count.
  const { furniture, layout, palette, child, shadow, door, gate, moth, stone, page: sheetOfPaper } = await import('./cut.js?own'), K = .86;
  const boxOf = draw => {
    const b = [9, 9, -9, -9], stack = []; let m = [1, 0, 0, 1, 0, 0], path = []; const mul = (a, c, d, e, f, g) => { const [p, q, r, s, t, u] = m; m = [p * a + r * c, q * a + s * c, p * d + r * e, q * d + s * e, p * f + r * g + t, q * f + s * g + u]; }, dot = (x, y) => path.push([m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]), paint = style => { if (typeof style !== 'string' || +(/,([\d.]+)\)$/.exec(style)?.[1] ?? 1) < .5) return; for (const [x, y] of path) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); } };
    let clipped = 0; const c = { save() { stack.push([m, clipped]); }, restore() { [m, clipped] = stack.pop(); }, translate(x, y) { mul(1, 0, 0, 1, x, y); }, scale(x, y) { mul(x, 0, 0, y, 0, 0); }, rotate(a) { mul(Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0); }, transform(...a) { mul(...a); }, beginPath() { path = []; }, closePath() {}, moveTo: dot, lineTo: dot, quadraticCurveTo(a, d, x, y) { dot(x, y); }, bezierCurveTo(a, d, e, f, x, y) { dot(x, y); }, arcTo(a, d) { dot(a, d); }, arc(x, y, r) { dot(x - r, y - r); dot(x + r, y + r); }, ellipse(x, y, r, s) { dot(x - r, y - s); dot(x + r, y + s); }, clip() { clipped = 1; }, fill() { if (!clipped) paint(c.fillStyle); }, stroke() { if (!clipped) paint(c.strokeStyle); }, createRadialGradient: () => ({ addColorStop() {} }) }; draw(c); return b;
  };
  const over = (foot, w, draw) => { const [l, t, r] = boxOf(draw), up = -t - foot; return up <= 0 ? 0 : up / K * (r - l) / w; };      // the part of the squares behind that is covered
  const most = [0, '']; const judge = (name, n) => { assert.ok(n <= .2, `${name} hides ${n}`); if (n > most[0]) { most[0] = n; most[1] = name; } };
  CHAPTERS.forEach((l, look) => l.forEach(text => { for (const f of layout(parse(text), look)) judge(f.name, over(.96 * K + (f.d - 1) * K, f.w, c => furniture(c, f, palette(LOOKS[look]), K))); }));
  for (const [name, foot, draw] of [['child', (.5 * K + .3), c => child(c)], ['Shade in her crown', .5 * K + .37, c => shadow(c, {}, 'crown')], ['door', .5 * K + .4, c => door(c, false, 0, false, 0)], ['her door', .5 * K + .4, c => door(c, true, 0, false, 0)], ['gate', .5 * K + .34, c => gate(c, 0)], ['moth', .5 * K, c => moth(c, 0)], ['stone', .5 * K, stone], ['paper', .5 * K, sheetOfPaper]]) judge(name, over(foot, 1, draw));
  assert.ok(over(.5 * K + .4, 1, c => { c.scale(1, 1.6); door(c, false, 0, false, 0); }) > .2);      // known bad: a door as tall as it was once
  console.log(`paper: the most that is hidden of a square is ${Math.round(most[0] * 100)}%, by ${most[1]}`);
  console.log(`paper: ${rooms} rooms played to the door on flat.js`);
}
await import('./page-check.mjs');

// 11. The squares Hint lights up, in the real scene with a renderer that draws nothing. After the page check, which puts its own stage in view.js.
{
  globalThis.fakeView = null;
  const { stage } = await import('./view.js'); let scene; const canvas = { clientWidth: 360, clientHeight: 360 };
  const view = stage(canvas, { setPixelRatio() {}, setSize() {}, render: x => { scene = x; } }), room = parse('K..D/S.w*/...d;b2');
  const rings = () => { view.frame(.016); const out = []; scene.traverse(o => { if (o.visible && o.material?.color?.getHex() === 0xff4df0) out.push([o.position.x + 1.5, o.position.z + 1]); }); return out; };
  view.mark([1]); view.load(room); view.show(start(room), true); assert.deepEqual(rings(), []);
  view.mark([room.door, room.sdoor]); assert.deepEqual(rings(), [[3, 0], [3, 2]]); view.mark([6]); assert.deepEqual(rings(), [[2, 1]]); view.mark([]); assert.deepEqual(rings(), []);
  // The paper: on top of what stands there, gone when she has it, beside the child (not over the square behind) when the child stands there.
  const paper = () => { view.frame(.016); const o = []; scene.traverse(m => { if (m.material?.color?.getHex() === PIECE.paper && m.parent.parent.visible) o.push({ y: m.parent.parent.position.y, x: m.parent.parent.position.x, over: !m.material.depthTest && m.renderOrder > 0 }); }); return o; };
  const wall = parse('K..S/..D./...d;b2'); view.load(wall, { look: 3, page: 2 }); view.show(start(wall), true); let o = paper();
  assert.deepEqual([o.length, o[0].over, o[0].x], [1, true, .5]); assert.ok(o[0].y < .4);
  view.show({ ...start(wall), k: 2 }, true); o = paper(); assert.ok(o[0].x > .7 && o[0].y < .4);
  view.show(start(wall), true, true); assert.equal(paper().length, 0); view.load(wall, { look: 3 }); view.show(start(wall), true); assert.equal(paper().length, 0);

  // The two doors are one shape. The rim of each shines when its own one stands on it, and only then.
  {
    const lum = d => { const c = d.userData.ring.material.color; return +(c.r + c.g + c.b).toFixed(3); }, both = (k, s) => { view.show({ ...start(wall), k, s }, true); for (let i = 0; i < 60; i++) view.frame(.05); const { kid, hers } = view.parts.doors; return [lum(kid), lum(hers), kid.userData.halo.visible, hers.userData.halo.visible]; };
    view.load(wall); const none = both(0, 3), mine = both(wall.door, 3), hers = both(0, wall.sdoor), wrong = both(wall.sdoor, wall.door);
    assert.deepEqual(none.slice(2), [false, false]); assert.deepEqual(mine.slice(2), [true, false]); assert.deepEqual(hers.slice(2), [false, true]); assert.deepEqual(wrong, none);
    assert.ok(mine[0] > none[0] + .3 && mine[1] === none[1] && hers[1] > none[1] + .3 && hers[0] === none[0]);
    const size = d => { const b = d.userData.ring.geometry; b.computeBoundingBox(); return b.boundingBox.max.toArray().concat(b.boundingBox.min.toArray()); };
    assert.deepEqual(size(view.parts.doors.kid), size(view.parts.doors.hers));
  }

  // The sign at her feet: she sulks, she waited, or she said no. Not at the start, not after a step together, not when the room is over.
  {
    const at = parse('K*./.S./D.d;b2'), sign = st => { view.show(st, true); view.frame(.016); return view.parts.stay.visible; }, first = start(at); view.load(at);
    const no = step(at, first, 0), yes = step(at, first, 1), wait = step(at, first, 4); assert.equal(no.last.verdict, 'refused'); assert.equal(yes.last.action, 'copy');
    assert.deepEqual([first, yes, wait, no, { ...first, bond: 0 }, { ...first, bond: 0, out: 'lost' }].map(sign), [false, false, true, true, true, false]);
  }

  // No moves left: she sinks down. And in stillness a no is one held picture: nothing of her moves from frame to frame.
  {
    const at = parse('K*./.S./D.d;b2'), first = start(at), no = step(at, first, 0), shape = () => { const out = []; view.parts.shade.traverse(m => out.push(...m.position.toArray(), ...m.scale.toArray(), m.rotation.x, m.rotation.y, m.rotation.z)); return out.map(x => x.toFixed(4)).join(); };
    const frames = still => { view.still = still; view.load(at); view.show(first, true); view.frame(.016); view.show(no); const seen = new Set(); for (let i = 0; i < 40; i++) { view.frame(.05); seen.add(shape()); } return seen.size; };
    view.still = true; view.load(at); view.show(first, true); view.frame(.016); view.react('refuse', [0, -1]); view.frame(.05); const held = shape(); assert.ok(view.parts.stay.visible); view.load(at); view.show(first, true); view.frame(.05); assert.notEqual(shape(), held); assert.ok(!view.parts.stay.visible);      // and the picture does show the no, at a press that only asked too
    assert.equal(frames(true), 1); assert.ok(frames(false) > 10);      // known bad: with motion on she does move
    view.still = true; view.load(at); view.show(first, true); view.frame(.016); const up = shape(); view.show({ ...first, out: 'lost' }); view.frame(.016); assert.notEqual(shape(), up); view.still = false;
  }

  // The dot of a beam: white on a square the beam comes to next, dark on a lit one it leaves, none on the third.
  {
    const beam = parse('K123/S..D/...d;b2'); view.load(beam);
    for (let t = 0; t < 6; t++) { view.show({ ...start(beam), t }, true); view.frame(.016); const seen = view.parts.dots.map(({ d }) => !d.visible ? 'none' : d.material.color.getHex() > 0x808080 ? 'white' : 'dark');
      const want = [0, 1, 2].map(n => (t + 1) % 3 === n ? 'white' : t % 3 === n ? 'dark' : 'none'); assert.deepEqual(seen, want); }
  }

  // The title picture is made once, however often the menu opens.
  { const made = new Set(); for (let i = 0; i < 4; i++) { view.title(); view.frame(.016); scene.traverse(m => m.geometry && made.add(m.geometry.uuid)); if (!i) made.first = made.size; view.load(wall); view.show(start(wall), true); view.frame(.016); } assert.ok(made.first > 5); assert.equal(made.size, made.first); }

  // Nothing hides what is on the square behind it. The camera never turns, so a box on the screen is enough. Each thing in a room is put
  // against each thing on a square of an earlier row: the most of its height that may be covered is a fifth of the bare square, an eighth of the rest.
  {
    const v = new Vector3(), box = (o, from = 0, to = Infinity) => { const r = [9, 9, -9, -9]; o.updateWorldMatrix(true, true); o.traverse(m => { const p = m.geometry?.attributes.position; if (!p || m.isPoints || m.material.map || !m.visible) return;
      for (let i = from / 3; i < Math.min(p.count, to / 3); i++) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).project(view.camera); r[0] = Math.min(r[0], v.x); r[1] = Math.min(r[1], v.y); r[2] = Math.max(r[2], v.x); r[3] = Math.max(r[3], v.y); } }); return r; };
    const covers = (a, b) => Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > .002 ? Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1])) / (b[3] - b[1]) : 0, worst = { square: [0], thing: [0] };
    const hidden = (text, look, extra) => {
      const room = parse(text), w = room.w, page = PAGES[idOf(text)] ?? -1; view.load(room, { look, page }); view.show({ ...start(room), bond: 3 }, true); for (let i = 0; i < 12; i++) view.frame(.05);
      const P = view.parts, things = [], cam = view.camera, put = (k, cells, r) => things.push({ k, cells, r }), sx = 2 / (cam.right - cam.left), flat = (i, h) => { const x = i % w - (w - 1) / 2, z = (i / w | 0) - (room.h - 1) / 2, a = v.set(x - h, 0, z + h).project(cam).toArray(), b = v.set(x + h, 0, z - h).project(cam).toArray(); return [a[0], a[1], b[0], b[1]]; };
      const sz = flat(0, .5), kid = box(P.kid), she = box(P.shade), moved = (r, a, b) => { const x = (b % w - a % w) * sx, y = ((a / w | 0) - (b / w | 0)) * (sz[3] - sz[1]); return [r[0] + x, r[1] + y, r[2] + x, r[3] + y]; }, of = c => [...room.g].flatMap((x, i) => x === c ? [i] : []);
      P.furniture.forEach(f => put('furniture', f.cells, box(P.solid, f.from, f.to))); P.wishes.forEach((m, n) => put('plan', [room.wishes[n]], box(m))); P.gates.forEach((m, n) => put('gate', [of('g')[n]], box(m)));
      put('door', [room.door], box(P.doors.kid)); put('dark door', [room.sdoor], box(P.doors.hers)); if (page >= 0) put('paper', [page], box(P.paper)); if (extra) put('extra', [room.door], box(extra(room)));
      for (let i = 0; i < room.g.length; i++) if (room.g[i] !== '#') { put('child', [i], moved(kid, room.kid, i)); put('Shade', [i], moved(she, room.shade, i)); put('square', [i], flat(i, .5)); }
      let bad = 0; const row = x => x.cells.at(-1) / w | 0;
      for (const a of things) if (a.k !== 'square') for (const b of things) if (row(a) > row(b) && a.cells.some(i => b.cells.some(j => i % w === j % w))) {
        const n = covers(a.r, b.r), k = b.k === 'square' ? 'square' : 'thing'; if (n > worst[k][0] && !extra) worst[k] = [n, a.k + ' over ' + b.k, text]; if (n > (k === 'square' ? .205 : .125)) bad++; }
      return bad;
    };
    view.hat = 'crown';      // the tallest she can be
    CHAPTERS.forEach((list, c) => list.forEach(text => assert.equal(hidden(text, c), 0, JSON.stringify(worst))));
    [...DAILY, ...WALK].forEach((d, i) => { const text = typeof d === 'string' ? d : d.text; assert.equal(hidden(text, i % LOOKS.length), 0, JSON.stringify(worst)); });
    console.log('The most that is covered of a square / of a thing on it:', Object.values(worst).map(([n, what, text]) => `${pct(n)}% ${what} in ${text}`).join(', '));
    // Known bad: the door as it stood before, one tall leaf at the back of its square.
    const leaf = room => { const m = new Mesh(new BoxGeometry(.84, 1, .1).translate(0, .5, 0)); m.position.set(room.door % room.w - (room.w - 1) / 2, 0, (room.door / room.w | 0) - (room.h - 1) / 2 - .34); return m; };
    assert.ok(hidden(CHAPTERS[0][5], 0, leaf) > 0);
  }
}

// The game gate. Run: node experiments/substitute/check.mjs
import assert from 'node:assert/strict';
import { start, play, save, replay, teams, setPiece, council, swap, orders, advance, canScore, theyScore,
  wanting, context, maxEnergy, season, scheme, covers, LANES, TOP, PLAYS, HALF, CLOCK, RULES_FROM } from './sim.js';
import { fnv1a } from '../kit/seed.js';
import { choose, usual, gone } from './bots.js';
import { briefing, fromKey, pack, askedLive, names, keyOf, memo } from './people.js';
import { table } from './answers.js';
import { ask } from '../kit/people/hf.js';
import { clockWarn } from './words.js';
import { load, canPlay, nextPlace, merge, bank, preset, keepCalls, heartChanges, flight, lastFlight, mayGo, oldDay, tipFor, backTip, backTipFor, dropLane, lists } from './club.js';

const say = (ctx, plan, change) => { const b = briefing(ctx, plan); change?.(b); return ask(b); };
const copy = x => JSON.parse(JSON.stringify(x));

// ----- Human Framework decides. Each control flips when the cause is removed. -----
const sore = { id:1, hearts:1, en:3, wanting:false, sore:0, options:['pass0','pass2','dribble','hold'], far:[] };
assert.deepEqual(pack(say(sore, 'pass0')), 'pass2|refused|norm:snub');
assert.equal(say(sore, 'pass0', b => { b.actor.conviction = 0; }).action, 'pass0');
assert.equal(say({ ...sore, sore:-1 }, 'pass0').action, 'pass0');
assert.equal(say({ ...sore, hearts:3 }, 'pass0').verdict, 'refused');            // a grudge does not bend to trust
const clean = { id:4, hearts:2, en:4, wanting:false, sore:-1, options:['run','drop','hold','foul'], far:[] };
assert.deepEqual(pack(say(clean, 'foul')), 'hold|refused|norm:foul');            // Ela stays on her feet
assert.equal(say({ ...clean, id:2 }, 'foul').action, 'foul');
const spent = { id:3, hearts:2, en:0, wanting:true, sore:-1, options:['run','drop','hold'], far:[] };
assert.deepEqual(pack(say(spent, 'run')), 'hold|refused|norm:spent');
assert.equal(say({ ...spent, en:2, wanting:false }, 'run').action, 'run');
const hungry = { id:0, hearts:1, en:3, wanting:true, sore:-1, options:['pass1','pass2','shoot','dribble','hold'], far:[] };
assert.deepEqual(pack(say(hungry, 'pass1')), 'shoot|deferred|need:esteem');
assert.equal(say({ ...hungry, hearts:3 }, 'pass1').action, 'pass1');             // full trust: he passes
assert.equal(say({ ...hungry, wanting:false }, 'pass1').action, 'pass1');
const wary = { id:2, hearts:1, en:3, wanting:true, sore:-1, options:['run','drop','hold'], far:['run'] };
assert.deepEqual(pack(say(wary, 'run')), 'hold|deferred|need:safety');
assert.equal(say({ ...wary, hearts:2, wanting:false, far:[] }, 'run').action, 'run');

// ----- answers.js is Human Framework's own answer for that moment -----
const building = process.env.SUBSTITUTE_LIVE === '1';      // build.mjs runs this file to meet every moment
const keys = building ? [] : Object.keys(table), every = process.env.CHECK_ALL === '1' ? 1 : Math.ceil(keys.length / 240);
const all = building || every === 1;      // build.mjs must meet every moment that CHECK_ALL=1 meets
let compared = 0;
for (const [i, key] of keys.entries()) if (i % every === 0) {
  const { ctx, plan } = fromKey(key);
  assert.equal(pack(ask(briefing(ctx, plan))), table[key], 'answers.js is stale at ' + key + ': run node build.mjs');
  compared++;
}

// ----- hand-worked rules -----
const open = start({ team:0, seed:4 });
assert.deepEqual([open.row, open.opp, open.side, open.lane, open.subs, open.limit], [[1,1,1], [2,2,2], 0, 1, 3, PLAYS]);
assert.deepEqual(open.on.map(i => names[i]), ['Efe','Nil','Umut']);
// The first play of the first match: the usual play asks Nil to pass to Efe. She refuses, and says who she passes to instead.
for (let seed = 1; seed <= 100; seed++) {
  const s = start({ team:0, seed }), plan = usual(s), said = council(s);
  assert.equal(plan[1], 'pass0');
  assert.deepEqual(said[1].pass0, { action:'pass2', verdict:'refused', reason:'norm:snub' });
}
// Marking: same row of a lane. Shots need range and no marker; a long shooter has one more row.
const pos = (row, opp, on = [0,1,2], extra = {}) => ({ ...open, row, opp, on, ...extra });
assert.equal(canScore(pos([1,2,1], [2,3,2]), 1), true);
assert.equal(canScore(pos([1,2,1], [2,2,2]), 1), false);
assert.equal(canScore(pos([1,1,1], [3,2,2]), 0), true);          // Efe, long
assert.equal(canScore(pos([1,1,1], [2,3,2]), 1), false);
assert.equal(theyScore(pos([1,1,1], [2,1,2]), 1), false);
assert.equal(theyScore(pos([1,2,1], [2,1,2]), 1), true);
// A call that was turned down costs a heart; the player does what they said they would.
const snubbed = play(open, { sub:null, calls:['run','pass0','hold'] });
assert.equal(snubbed.acts[1], 'pass2');
assert.equal(snubbed.hearts[1], 0);
assert.ok(snubbed.events.some(e => e[0] === 'unheard' && e[1] === 1));
// No dead end: at no hearts Nil is offered a breather. It costs a change, gives one heart back, and she plays again.
assert.ok(!orders(open, 1).includes('rest') && orders(snubbed, 1).includes('rest'));
assert.equal(council(snubbed)[1].dribble?.action ?? 'hold', 'hold');          // before: she will not move for you
const rested = play(snubbed, { sub:null, calls:['hold', 'rest', 'hold'] });
assert.deepEqual([rested.hearts[1], rested.subs, rested.acts[1]], [1, snubbed.subs - 1, 'rest']);
assert.ok(rested.events.some(e => e[0] === 'heard' && e[1] === 1) && !orders(rested, 1).includes('rest'));
assert.ok(!orders({ ...snubbed, subs:0 }, 1).includes('rest'));                // no changes left, no breather
// The Breather is an order like any other: Human Framework answers it, and a player who wants something else says so and does that.
const rest = (ctx, change) => say({ hearts:0, en:3, sore:-1, far:[], ...ctx, options:[...ctx.options, 'rest'] }, 'rest', change);
const efe = { id:0, wanting:true, options:['pass1','pass2','shoot','dribble','hold'] };
assert.deepEqual(pack(rest(efe)), 'shoot|deferred|need:esteem');
assert.equal(rest({ ...efe, wanting:false }).action, 'rest');
assert.equal(rest({ id:3, en:1, wanting:true, options:['run','drop','hold'] }).action, 'rest');
const eager = { ...snubbed, on:[0,1,2], lane:0, side:0, hearts:[0,1,1,1,1], since:[9,0,0,0,0], row:[2,1,1], opp:[1,2,2] };
assert.deepEqual(council(eager)[0].rest, { action:'shoot', verdict:'deferred', reason:'need:esteem' });
const askedRest = context(eager, 0);
assert.ok(memo.has(keyOf({ ...askedRest, options:[...askedRest.options, 'rest'] }, 'rest')), 'the Breather was not put to Human Framework');
const refused = advance(eager, ['rest','hold','hold'], council(eager));
assert.deepEqual([refused.acts[0], refused.subs, refused.hearts[0], refused.goals[0]], ['shoot', eager.subs, 0, 1]);      // no sub spent, no heart given
assert.ok(!refused.events.some(e => e[0] === 'heard'));
// A substitution: the bench comes on, a fresh player taken off loses a heart, the count drops.
const changed = swap(open, [0, 1]);
assert.deepEqual([changed.on, changed.bench, changed.subs, changed.hearts[0]], [[4,1,2], [3,0], 2, 0]);
// Legs: moving costs one, the bench gives one back, half-time gives one, nothing else does.
const ran = play(open, { sub:null, calls:['run','hold','hold'] });
assert.deepEqual(ran.en.slice(0, 3), [2,3,3]);
// A foul stops their shot, books the player, pushes the carrier back and leaves them the ball.
const danger = pos([2,2,2], [2,1,2], [0,2,1], { side:1, lane:1, intent:{ moves:[0,0,0], act:'shoot', to:-1 } });
assert.equal(theyScore(danger, 1), true);
assert.ok(orders(danger, 1).includes('foul'));
const fouled = advance(danger, ['hold','foul','hold'], council(danger));
assert.deepEqual([fouled.goals, fouled.side, fouled.opp[1], fouled.booked[2]], [[0,0], 1, 2, 1]);
assert.equal(advance(danger, ['hold','hold','hold'], council(danger)).goals[1], 1);
assert.throws(() => play(open, { sub:null, calls:['shoot','hold','hold'] }));
assert.throws(() => play(open, { sub:[0,5], calls:['run','hold','hold'] }));
assert.throws(() => replay({ v:2, team:0, seed:1, moves:[{ sub:null, calls:['foul','foul','foul'] }] }), /Invalid play/);
assert.throws(() => replay({ v:3, team:0, seed:1, moves:[] }), /Bad record/);
// The shot clock. Four plays that end with the ball and no goal: the fourth hands it over in the same lane; nobody moves, no heart is lost.
const stays = { sub:null, calls:['hold','hold','hold'] }, still = { moves:[0,0,0], act:null, to:-1 };
const ours = (poss, extra = {}) => pos([1,1,1], [2,2,2], [0,1,2], { poss, intent:still, ...extra });
const kept = advance(ours(2), stays.calls, council(ours(2))), late = advance(ours(3), stays.calls, council(ours(3)));
assert.deepEqual([kept.side, kept.poss, kept.events], [0, 3, []]);
assert.deepEqual([late.side, late.lane, late.poss, late.events, late.row, late.opp, late.hearts], [1, 1, 0, [['late', 1, 0]], [1,1,1], [2,2,2], open.hearts]);
const theirs = ours(3, { side:1, intent:{ ...still, act:'hold' } }), held = advance(theirs, stays.calls, council(theirs));
assert.deepEqual([held.side, held.poss, held.events], [0, 0, [['late', 1, 1]]]);
const snatched = pos([1,2,1], [2,2,2], [0,1,2], { side:1, poss:3, intent:{ ...still, act:'hold' } });
assert.deepEqual([advance(snatched, stays.calls, council(snatched)).side, advance(snatched, stays.calls, council(snatched)).poss], [0, 0]);   // a steal starts a new count, no whistle
const inTime = pos([1,2,1], [2,3,2], [0,1,2], { poss:3, intent:still });
assert.deepEqual([advance(inTime, ['hold','shoot','hold'], council(inTime)).goals, advance(inTime, ['hold','shoot','hold'], council(inTime)).poss], [[1,0], 0]);
assert.deepEqual(advance(ours(3, { turn:HALF - 1 }), stays.calls, council(ours(3))).events, [['half']]);
assert.equal(advance(ours(3, { puzzle:0 }), stays.calls, council(ours(3))).side, 0);                  // puzzles have no clock
assert.deepEqual([ours(3), ours(2), ours(3, { puzzle:0 }), theirs, { ...theirs, turn:HALF - 1 }, { ...theirs, turn:PLAYS - 1 }, ours(3, { turn:HALF - 1 }), { ...theirs, intent:{ ...still, act:'shoot' } }].map(clockWarn),
  ['clockShoot', '', '', 'clockHold', '', '', 'clockShoot', '']);      // the last: he shoots now, so waiting does not help
// The covering defender: only behind a player who can reach the last row in one play (row 2, or a sprinter with legs on row 1), with the
// ball or without, never in a puzzle; about half the time; its arrow is drawn beforehand.
let drops = 0, asks = 0, fast = 0;
for (let seed = 1; seed <= 400; seed++) {
  const s = pos([2,1,1], [2,2,2], [0,1,2], { team:5, seed, turn:1 });                                  // the Crown never slips
  asks++;
  drops += covers(s, 0);
  if (covers(s, 0)) assert.equal(scheme(s).moves[0], 1);
  assert.ok(!covers(s, 1) && !covers(s, 2) && covers({ ...s, lane:0 }, 0) === covers(s, 0) && !covers({ ...s, puzzle:0 }, 0) && !covers({ ...s, side:1 }, 0));
  // Kaan sprints from row 1 to the last row. Without two legs he cannot.
  const k = pos([1,1,1], [2,2,2], [3,1,2], { team:5, seed, turn:1 });
  fast += covers(k, 0);
  if (covers(k, 0)) assert.equal(scheme(k).moves[0], 1);
  assert.ok(!covers(k, 1) && !covers({ ...k, en:k.en.with(3, 1) }, 0) && !covers({ ...k, row:[0,1,1] }, 0));
}
assert.equal(fast, drops);
assert.ok(drops / asks > .4 && drops / asks < .6, 'covering share ' + drops / asks);
assert.throws(() => start({ team:9 }));
// Earned traits each change one thing.
const tr = t => start({ team:0, seed:4, traits:[t] });
assert.equal(maxEnergy(tr('wind'), 3), maxEnergy(open, 3) + 1);
assert.equal(tr('heart').hearts[4], open.hearts[4] + 1);
assert.equal(wanting(open, 2), true);
// Brave: he still has his fear, but only of their goal line. It must leave him a reason to say no.
const edge = t => context({ ...tr(t), row:[1,1,2], opp:[2,2,2] }, 2).far, middle = t => context(tr(t), 2).far;
assert.deepEqual([middle('wind'), middle('brave'), edge('brave')], [['run'], [], ['run']]);
assert.equal(council({ ...tr('brave'), row:[1,1,2] })[2].run.reason, 'need:safety');
assert.equal(wanting({ ...open, since:[4,0,0,0,0] }, 0), true);
assert.equal(wanting({ ...tr('cool'), since:[4,0,0,0,0] }, 0), false);

// ----- club.js: the save, crediting, and what the page works out around a play -----
// A match in progress keeps the place of its mode; the old single place moves into it.
const seasonRun = save(snubbed), dayRun = save(play(start({ day:'2027-01-02' }), { sub:null, calls:['hold','hold','hold'] }));
assert.deepEqual(load({ v:1, current:seasonRun }).open, { season:seasonRun, pieces:null, daily:null });
assert.deepEqual(load({ v:1, current:dayRun, open:{ season:seasonRun } }).open, { season:seasonRun, pieces:null, daily:dayRun });
assert.deepEqual(load(load({ v:1, current:seasonRun, wins:3, best:{ sunday:700 } })), load({ v:1, current:seasonRun, wins:3, best:{ sunday:700 } }));
assert.equal('current' in load({ v:1, current:seasonRun }), false);
// The season has its own order. The old count of beaten sides (in the order of `teams`) becomes their ids, once, and no side that was open locks again.
assert.deepEqual([...season].sort(), teams.map((_, i) => i));
for (let n = 0; n <= teams.length; n++) {
  const old = load({ v:1, unlocked:n }), openNow = season.filter((_, i) => canPlay(old, i));
  assert.deepEqual([old.beaten, 'unlocked' in old], [teams.slice(0, n).map(T => T.id), false]);
  assert.deepEqual(load(copy(old)), old);
  for (let i = 0; i <= Math.min(n, teams.length - 1); i++) assert.ok(openNow.includes(i), 'old count ' + n + ' locks ' + teams[i].id);
}
assert.deepEqual([nextPlace(load({})), nextPlace(load({ v:1, unlocked:3 })), nextPlace(load({ v:1, unlocked:6 }))], [0, 3, 6]);      // all six beaten: the second leg
assert.deepEqual(season.map((_, i) => canPlay(load({}), i)), [true, false, false, false, false, false]);
// A match from before the new rules stays as it was: it is played on, and credited, by the rules it began with.
const oldRun = save(play(start({ team:3, seed:5, v:1 }), { sub:null, calls:['hold','hold','hold'] })), oldPiece = { ...save(setPiece(3)), v:1 };
const oldOpen = { season:oldRun, daily:save(start({ day:'2026-12-22' })), pieces:oldPiece };
assert.deepEqual(load({ v:1, seed:4, open:oldOpen }).open, oldOpen);
assert.deepEqual(load({ v:1, seed:4, current:oldRun }).open.season, oldRun);
assert.deepEqual(Object.values(oldOpen).map(r => [r.v, replay(r).rules, save(replay(r)).v]), [[1,1,1], [1,1,1], [1,1,1]]);
// Rules 1 to their end. The hashes were taken from the published game of 2026-12-22 (commit 2d184613): players saw these days.
// Dailies change over on RULES_FROM and never before.
const oldEnd = cfg => { let s = start(cfg); while (!s.outcome) { assert.ok(!covers(s, 0) && !covers(s, 1) && !covers(s, 2) && !s.poss); s = play(s, { sub:null, calls:usual(s) }); } return fnv1a(JSON.stringify([s.goals, s.row, s.opp, s.hearts, s.en, s.sore, s.moves])); };
assert.deepEqual([...['2026-12-22','2026-12-23','2026-12-24','2026-12-25'].map(day => oldEnd({ day })), ...[0,1,2,3,4,5].map(team => oldEnd({ team, seed:7, traits:['brave'], v:1 }))], [183754686,3699584690,41154522,3775121551,1108073499,122669846,2525133990,1675681424,1930935843,3548225317]);
assert.deepEqual(['2026-12-22','2026-12-25','2026-12-26','2027-01-01'].map(day => [start({ day }).rules, start({ day, v:1 }).rules, start({ day, v:2 }).rules]), [[1,1,1], [1,1,1], [2,2,2], [2,2,2]]);
assert.equal(RULES_FROM, '2026-12-26');
// Two tabs: whoever writes last keeps what the other earned.
const tabA = load({ v:1, seed:4, wins:2, beaten:['sunday','bus'], cups:['cupClean'], best:{ sunday:500, bus:300 }, hearts:[2,2,2,2,2] });
const tabB = load({ v:1, seed:3, wins:1, unlocked:1, cups:['cupFour'], best:{ sunday:800 }, solved:[0], open:{ daily:dayRun } });
for (const both of [merge(tabA, tabB), merge(tabB, tabA)]) {
  assert.deepEqual([both.seed, both.wins, [...both.beaten].sort(), both.best, both.hearts, both.solved], [4, 2, ['bus','sunday'], { sunday:800, bus:300 }, [2,2,2,2,2], [0]]);
  assert.deepEqual([...both.cups].sort(), ['cupClean','cupFour']);
}
assert.deepEqual(merge(tabA, tabB).open.daily, dayRun);
assert.equal(merge(tabA, null), tabA);
assert.deepEqual(merge({ ...tabA, lineup:[4,1,2] }, tabA, true).lineup, [4,1,2]);       // the last write failed: this tab is the newer one
// A finished match is credited once, clears only its own place, and a second tab adds nothing.
let first = start({ team:0, seed:1 });
while (!first.outcome) first = play(first, choose(first));
const book = load({ v:1, open:{ season:save(first), daily:dayRun } }), got = bank(book, first);
assert.deepEqual([first.outcome, book.wins, book.beaten, book.seed, book.open.season, book.open.daily], ['won', 1, ['sunday'], 2, null, dayRun]);
assert.ok(got.cups.length && book.best.sunday > 0);
const once = copy(book);
assert.deepEqual(bank(book, first), { cups:[], traits:[], star:false });
assert.deepEqual(book, once);
// Hearts: one net number a player, counted from before the change on the bench.
assert.deepEqual(heartChanges(open, open, snubbed), [{ id:1, n:-1, why:'unheard' }]);
assert.deepEqual(heartChanges(open, changed, play(open, { sub:[0,1], calls:['hold','pass2','hold'] }))[0], { id:0, n:-1, why:'fresh' });
assert.deepEqual(heartChanges(snubbed, snubbed, rested), [{ id:1, n:1, why:'gain' }]);
// The last play of a finished match, for its end card: the same picture as when it was played.
const before = replay({ ...save(first), moves:first.moves.slice(0, -1) });
assert.deepEqual(lastFlight(save(first)), flight(swap(before, first.moves.at(-1).sub), first));
// After a change on the bench only one Breather can stand on one sub.
assert.deepEqual(keepCalls({ ...open, hearts:[0,0,1,1,1], subs:1 }, ['rest','rest','hold'], ['hold','hold','hold']), ['rest','hold','hold']);
assert.deepEqual([mayGo(399, 0), mayGo(400, 0), mayGo(1, 0, true)], [false, true, true]);
assert.deepEqual([oldDay('daily', '2027-01-01', '2027-01-02'), oldDay('daily', '2027-01-01', '2027-01-01'), oldDay('season', '', '2027-01-02')], [true, false, false]);
assert.deepEqual([tipFor(open, []), tipFor(open, ['tip']), tipFor({ ...open, side:1, intent:{ opts:[] } }, ['tip']), tipFor(open, ['tip','tipArrows']), tipFor({ ...open, poss:2 }, ['tip'])], ['tip','tipArrows','tipDefend','','tipClock']);
// The tip about the covering defender: only when he really gets behind his man, and then a pass to the man who holds arrives.
// Not with Nil on the ball: her passes are never cut out.
let told = 0;
for (const on of [[0,2,4], [3,4,2]]) for (let seed = 1; seed <= 200; seed++) for (const team of teams.keys()) {
  const s = play(start({ team, seed, on, sore:[-1,-1,-1,-1,-1] }), { sub:null, calls:['run','hold','run'] }), l = dropLane(s);
  if (l < 0) continue;
  told++;
  const next = advance(s, LANES.map(x => x === s.lane ? 'pass' + l : 'hold'), LANES.map(x => ({ [x === s.lane ? 'pass' + l : 'hold']:{ action:x === s.lane ? 'pass' + l : 'hold' } })));
  assert.ok(next.events.some(e => e[0] === 'pass' && e[2] === l) && next.side === 0, 'the tip loses the ball');
}
assert.ok(told > 100);
// "Win it back": where the usual way fails another tip comes, until a puzzle of that sort is solved. Puzzles 4, 10 and 11 are the first of each.
const sorts = lists.win.map(n => backTip(setPiece(n))), firstOf = kind => sorts.indexOf(kind) + 1;
assert.deepEqual(['tipBack','tipBackFar','tipBackLevel','tipBackShot'].map(firstOf), [1, 4, 10, 11]);
const tipAt = (n, solved) => backTipFor(load({ v:1, solved:lists.win.slice(0, solved) }), setPiece(lists.win[n - 1]));
assert.deepEqual([tipAt(1, 0), tipAt(3, 2), tipAt(4, 3), tipAt(5, 4), tipAt(4, 4), tipAt(10, 9), tipAt(11, 10), tipAt(12, 11)], ['tipBack','tipBack','tipBackFar','','','tipBackLevel','tipBackShot','']);
// And each says the truth: every first play that keeps the puzzle alive does what it says with the player in the carrier's lane.
for (const [n, act] of [[4, 'drop'], [10, 'drop'], [11, 'foul']]) {
  const s = setPiece(lists.win[n - 1]), alive = new Set(), run = s.intent.opts?.find(o => o.act === 'dribble');
  for (const sub of [null, ...LANES.flatMap(l => [[l, 0], [l, 1]])]) {
    const from = swap(s, sub), said = council(from), [A, B, C] = LANES.map(l => orders(from, l));
    for (const a of A) for (const b of B) for (const c of C) {
      const next = play(s, { sub, calls:[a, b, c] });
      if (next.outcome === 'won' || (!next.outcome && !gone(next))) {
        alive.add(said[s.lane][[a, b, c][s.lane]].action);
        // Where the words send him: the row where the dribble ends, or for the tackle one row behind the carrier.
        assert.equal(act === 'drop' ? next.row[s.lane] : from.row[s.lane], s.opp[s.lane] + (act === 'drop' ? run.step : 1));
      }
    }
  }
  assert.deepEqual([...alive], [act], 'win it back ' + n);
}
// The very first play teaches one refusal; without teaching nobody refuses what is chosen for them.
assert.deepEqual(preset(open, council(open), true), ['run','pass0','hold']);
assert.deepEqual(preset(open, council(open)), ['run','pass2','hold']);

// ----- the gate -----
// What each coach does. The first three say that a match cannot be won without thinking: they hardly defend, so they are
// not evidence about the players. `obeys` against `careful` is the evidence about the players: same search, one asks them first.
const N = 100, rows = [], does = {
  careless:'always the first order in the list',
  usual:'the regular plan, whatever the players answer',
  press:'only presses Play it on the orders the page has chosen',
  obeys:'looks one play ahead, pictures everyone doing as told',
  careful:'looks one play ahead, asks the players first',
  keep:'as careful until he leads; then keeps the ball, stays clear of their shot and does not score',
}, bots = Object.keys(does), label = { careless:'first order', usual:'ignores no', press:'only Play it', obeys:'assumes yes', careful:'asks first', keep:'sits on lead' };
const loud = ['goal','cut','tackle','block','foul','late'];
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
let replays = 0, drawn = 0;
function finish(s) {
  assert.deepEqual(replay(copy(save(s))), s);
  assert.throws(() => play(s, { sub:null, calls:['hold','hold','hold'] }));
  replays++;
  return s;
}
for (const [team, T] of teams.entries()) {
  const row = { id:T.id, mid:{ n:[0,0,0], differs:[0,0,0], no:[0,0,0], offered:[0,0,0], turned:[0,0,0] }, quiet:0, longest:0, gd:0, had:0, still:{ careful:0, keep:0 } };
  for (const bot of bots) {
    const r = row[bot] = { w:0, d:0, l:0 };
    for (let seed = 1; seed <= N; seed++) {
      let s = start({ team, seed }), run = 0, worst = 0, had = 0, nothing = 0, dull = 0;
      while (!s.outcome) {
        const move = bot === 'usual' ? { sub:null, calls:usual(s) }
          : bot === 'press' ? { sub:null, calls:preset(s, council(s), team === 0 && s.turn === 0) } : choose(s, bot);
        if (bot === 'careful') {
          // Same position, the coach who assumes obedience: is his play different, and would it be turned down?
          const o = choose(s, 'obeys'), told = council(swap(s, o.sub)), third = Math.min(2, Math.floor(s.turn * 3 / PLAYS));
          const no = LANES.some(l => told[l][o.calls[l]].action !== o.calls[l]);
          // What the page has chosen for you here: legal, and nobody says no to it.
          const heard = council(s), pre = preset(s, heard);
          assert.ok(LANES.every(l => orders(s, l).includes(pre[l]) && heard[l][pre[l]].action === pre[l]), r.id + ': a chosen order is refused');
          drawn++;
          row.mid.n[third]++;
          row.mid.differs[third] += !same(move, o);
          row.mid.no[third] += no;
          for (const answers of council(s)) for (const [order, reply] of Object.entries(answers)) {
            row.mid.offered[third]++;
            row.mid.turned[third] += reply.action !== order;
          }
          run = no ? 0 : run + 1;
          worst = Math.max(worst, run);
        }
        const side = s.side;
        s = play(s, move);
        // Counted from who has the ball, not from the clock itself: plays in a row that one side has kept it.
        had = s.side !== side || s.events.some(e => e[0] === 'goal' || e[0] === 'half') ? 0 : had + 1;
        row.had = Math.max(row.had, had);
        nothing = s.events.some(e => loud.includes(e[0])) ? 0 : nothing + 1;
        dull = Math.max(dull, nothing);
      }
      finish(s);
      if (bot in row.still) row.still[bot] += dull / N;
      r[s.outcome === 'won' ? 'w' : s.outcome === 'drew' ? 'd' : 'l']++;
      if (bot === 'careful') { row.gd += s.goals[0] - s.goals[1]; row.quiet += worst; row.longest = Math.max(row.longest, worst); }
    }
  }
  rows.push(row);
}
const pct = (a, b) => a.map((x, i) => Math.round(100 * x / b[i]));
console.log('wins/draws/losses in ' + N + ' seeds, same start for each coach');
for (const [bot, what] of Object.entries(does)) console.log('  ' + label[bot].padEnd(13) + what);
console.log('opponent  ' + bots.map(b => label[b].padEnd(12)).join(' ') + ' asks-assumes  goal diff when asking  plays with nothing in a row, mean longest: asks first, sits on lead');
for (const r of rows) {
  const f = b => (r[b].w + '/' + r[b].d + '/' + r[b].l).padEnd(12);
  console.log(r.id.padEnd(9), bots.map(f).join(' '), String(r.careful.w - r.obeys.w).padEnd(13), (r.gd / N).toFixed(2).padEnd(21), r.still.careful.toFixed(1) + ', ' + r.still.keep.toFixed(1));
}
console.log('\nin the careful coach\'s matches, by third of the match (plays 1-5, 6-10, 11-14)');
console.log('opponent  obeys play differs %  obeys play turned down %  orders on offer turned down %  quiet run mean/longest');
for (const r of rows) {
  const m = r.mid;
  console.log(r.id.padEnd(9), pct(m.differs, m.n).join(', ').padEnd(21), pct(m.no, m.n).join(', ').padEnd(25), pct(m.turned, m.offered).join(', ').padEnd(30), (r.quiet / N).toFixed(1) + ' / ' + r.longest);
}
for (const r of rows) {
  assert.ok(r.careless.l >= 70, r.id + ': the careless coach must lose at least 70 in 100');
  assert.ok(r.usual.l >= 70, r.id + ': the regular coach must lose at least 70 in 100');
  assert.ok(r.press.l >= 70, r.id + ': only pressing Play it must lose at least 70 in 100');
  assert.ok(r.had < CLOCK, r.id + ': a side kept the ball for ' + (r.had + 1) + ' plays');        // the fourth play hands it over
  assert.ok(r.still.careful <= 3.2, r.id + ': too many plays in a row with nothing happening');
  assert.ok(r.still.keep <= 4, r.id + ': a coach who sits on a lead sees nothing happen');
  assert.ok(r.careful.w >= 70, r.id + ': the careful coach must win at least 70 in 100');
  assert.ok(r.careful.w - r.obeys.w >= 20, r.id + ': assuming obedience must cost at least 20 points');
  const m = r.mid;
  for (const third of [0, 1, 2]) {
    assert.ok(m.no[third] / m.n[third] >= .25, r.id + ': third ' + (third + 1) + ' is quiet');
    assert.ok(m.turned[third] > 0);
  }
  assert.ok(r.quiet / N <= 7, r.id + ': long quiet stretches');
}
// Other line-ups: a player can start any three. Beating the page's own orders and asking first must hold for them too.
// Two things hold for the usual three only, and are printed here, not asserted (NOTES.md, weak points): the 20 points for asking,
// and 70 losses for only pressing Play it, where the rest are mostly draws. What is asserted instead: that never wins more than 20.
const others = all ? [[0,4,3], [3,4,0], [3,1,2], [3,4,2], [4,1,0], [0,3,4], [1,3,4]] : [[0,4,3], [3,1,2]], M = all ? 100 : 40;
console.log('\nother line-ups, ' + M + ' seeds, by season order: only Play it W/L, assumes yes W, asks first W');
for (const on of others) {
  const cells = season.map(team => {
    const c = { press:[0, 0], obeys:[0, 0], careful:[0, 0] };
    for (const bot in c) for (let seed = 1; seed <= M; seed++) {
      let s = start({ team, seed, on });
      while (!s.outcome) s = play(s, bot === 'press' ? { sub:null, calls:preset(s, council(s)) } : choose(s, bot));
      c[bot][0] += s.outcome === 'won';
      c[bot][1] += s.outcome === 'lost';
    }
    for (const bot in c) c[bot] = c[bot].map(n => Math.round(100 * n / M));
    const who = on.map(i => names[i]).join(', ') + ' against ' + teams[team].id;
    assert.ok(c.careful[0] >= 70, who + ': asking first must win at least 70 in 100');
    assert.ok(c.press[0] <= 20 && c.press[1] >= 45, who + ': only pressing Play it does too well, ' + c.press.join('/'));
    return c;
  });
  console.log('  ' + on.map(i => names[i]).join(', ').padEnd(18) + cells.map(c => c.press.join('/')).join(' ') + '   ' + cells.map(c => c.obeys[0]).join(' ') + '   ' + cells.map(c => c.careful[0]).join(' '));
}
// The season's order is the measured one. 100 seeds cannot tell neighbours apart (one standard error is 2 to 4 points), so this
// plays 500, and allows a rise of 2 points: Bus and Hounds are level for the careful coach.
const ladder = season.map(team => {
  let wins = rows[team].careful.w;
  for (let seed = N + 1; seed <= 500; seed++) { let s = start({ team, seed }); while (!s.outcome) s = play(s, choose(s)); wins += s.outcome === 'won'; }
  return wins / 5;
});
console.log('\nseason order, asks first, wins % in 500 seeds: ' + season.map((team, i) => teams[team].id + ' ' + ladder[i].toFixed(1)).join(', '));
for (let i = 1; i < season.length; i++) assert.ok(ladder[i] <= ladder[i - 1] + 2, 'season order: ' + teams[season[i - 1]].id + ' before ' + teams[season[i]].id);
assert.equal(season[0], 0);

// ----- no opening works without looking -----
// The one a tester found and the one a reviewer found with Kaan on the left, and then every script of three plays without a
// change that scores on seed 1, 2 or 3, called blind. With the usual three, and with others.
const opening = [['run','pass0','run'], ['run','run','pass0'], ['shoot','hold','hold']], sprint = [['sprint','pass0','run'], ['shoot','hold','hold']], known = [], quick = [], blind = [];
const scored = (team, seed, script, on) => {
  let s = start({ team, seed, on });
  for (const calls of script) {
    if (s.goals[0]) break;
    if (!LANES.every(l => orders(s, l).includes(calls[l]))) return 0;
    s = play(s, { sub:null, calls });
  }
  return Number(s.goals[0] > 0);
};
for (const team of teams.keys()) {
  const count = (script, on) => { let n = 0; for (let seed = 1; seed <= N; seed++) n += scored(team, seed, script, on); return n; };
  known.push(count(opening));
  quick.push(count(sprint, [3,1,2]));
}
// Which sides are searched: two for the usual three, one for Kaan in each lane and for a line-up without him; all six of each with CHECK_ALL=1.
const searched = [[[0,1,2], [0, 2]], [[3,1,2], [5]], [[0,3,4], [0]], [[0,4,3], [2]], [[4,1,0], [1]]];
for (const [on, sides] of searched) for (const team of all ? teams.keys() : sides) {
  const found = new Map();
  const grow = (s, script) => {
    if (s.goals[0]) return void found.set(JSON.stringify(script), { script, n:0 });
    if (script.length === 3 || s.goals[1]) return;
    const [A, B, C] = LANES.map(l => orders(s, l).filter(o => o !== 'rest'));
    for (const a of A) for (const b of B) for (const c of C) grow(play(s, { sub:null, calls:[a, b, c] }), [...script, [a, b, c]]);
  };
  for (const seed of [1, 2, 3]) grow(start({ team, seed, on }), []);
  let left = [...found.values()];
  // Weak ones leave early: 9 goals in 12 seeds, then 30 in 40, then all 100.
  for (const [from, to, least] of [[1, 12, 9], [13, 40, 30], [41, N, 0]]) {
    for (const x of left) for (let seed = from; seed <= to; seed++) x.n += scored(team, seed, x.script, on);
    left = left.filter(x => x.n >= least);
  }
  blind.push([on.map(i => names[i].slice(0, 2)).join('') + ' ' + teams[team].id, found.size, Math.max(0, ...left.map(x => x.n))]);
}
console.log('known opening, goals in 100 seeds: ' + teams.map((T, i) => T.id + ' ' + known[i]).join(', ') + '. With Kaan on the left: ' + quick.join(', ')
  + '.\nbest blind three-play script, goals in 100 seeds (0: none reached 75%): ' + blind.map(([id, n, best]) => id + ' ' + best + ' (' + n + ' tried)').join(', '));
assert.ok([...known, ...quick].every(n => n <= 85), 'the known opening still works without looking');
assert.ok(blind.every(([, , best]) => best <= 85), 'a script called blind still works');
assert.equal(teams[0].first, 0);     // you kick off the first match, so the first play is a call with the ball

await import('./pieces-check.mjs');

// ----- the daily fixture: one per UTC date, the same for everyone, fixed for past days -----
const days = ['2027-01-01','2027-01-02','2027-01-03','2027-01-04','2027-01-05','2027-01-06','2027-01-07'];
const fixtures = days.map(day => { const s = start({ day }); return [s.team, s.seed]; });
// Pinned: a change here means past days changed. Append to TEAM_STEPS in sim.js instead of reordering teams.
assert.deepEqual(fixtures, [[3,2308032517],[2,2257699660],[1,2274477279],[0,2224144422],[5,2240922041],[4,2190589184],[3,2207366803]]);
const daily = start({ day:'2027-01-01', team:5, seed:9, hearts:[3,3,3,3,3], traits:['wind'], on:[2,3,4] });
assert.deepEqual(daily, start({ day:'2027-01-01' }));
assert.deepEqual([daily.hearts, daily.traits, daily.on], [[1,1,1,1,1], [], [0,1,2]]);
assert.throws(() => start({ day:'tomorrow' }));
const dayRows = teams.map(() => ({ w:0, d:0, l:0 }));
for (let d = 0; d < 360; d++) {
  let s = start({ day:new Date(Date.UTC(2027, 0, 1 + d)).toISOString().slice(0, 10) });
  const team = s.team;
  while (!s.outcome) s = play(s, choose(s, 'careful'));
  dayRows[team][finish(s).outcome === 'won' ? 'w' : s.outcome === 'drew' ? 'd' : 'l']++;
}
const dayWins = dayRows.reduce((n, r) => n + r.w, 0);
assert.ok(dayRows.every(r => r.w + r.d + r.l >= 30));       // every opponent turns up
// A season match that starts from carried trust, a grudge, earned traits and a changed line-up replays too.
let carried = start({ team:3, seed:77, hearts:[2,1,2,1,2], sore:[1,-1,-1,-1,-1], traits:['wind','mend','brave'], on:[3,1,4] });
while (!carried.outcome) carried = play(carried, choose(carried, 'careful'));
finish(carried);
assert.equal(HALF * 2, PLAYS);
await import('./season-check.mjs');
if (!building) assert.equal(askedLive(), 0, 'answers.js is missing moments this check met: run node build.mjs');
console.log('\ndaily, 360 days of 2027, careful coach W/D/L by opponent: ' + dayRows.map((r, i) => teams[i].id + ' ' + r.w + '/' + r.d + '/' + r.l).join(', ')
  + '. total wins ' + dayWins + '.\nreplays exact: ' + replays + '. answers.js: ' + keys.length
  + ' moments, ' + compared + ' asked again live and equal' + (every === 1 ? '' : ' (CHECK_ALL=1 asks all)') + '.');
console.log('orders chosen for you: ' + drawn + ' plays, none refused.');
if (!building) await import('./page-check.mjs');
if (!building) await import('./coach-check.mjs');      // version 3's page
console.log('substitute check passed');

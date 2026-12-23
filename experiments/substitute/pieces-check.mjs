// The puzzles: "score" and "win it back". check.mjs runs it. Alone: node experiments/substitute/pieces-check.mjs
import assert from 'node:assert/strict';
import { start, play, save, replay, pieces, setPiece, council, swap, orders, advance, LANES, TOP } from './sim.js';
import { choose, usual, lines, solve, gone, ifObeyed } from './bots.js';
import { load, bank, preset, aimOf, lists, solvedIn, winOpen, canSolve, firstLeft, nextPiece } from './club.js';
import { fnv1a } from '../kit/seed.js';

const all = process.env.CHECK_ALL === '1', copy = x => JSON.parse(JSON.stringify(x));
const to = (s, pick) => { while (!s.outcome) s = play(s, pick(s)); return s; };
const chosen = s => ({ sub:null, calls:preset(s, council(s)) }), plain = s => ({ sub:null, calls:usual(s) });

// ----- the rows, by number: saves keep solved puzzles by it -----
// A change here means a row that players may have solved has moved or changed. Add at the end instead.
const mark = rows => fnv1a(JSON.stringify(rows));
assert.equal(mark(pieces.slice(0, 12)), 3965060893, 'the first twelve puzzles changed');
assert.equal(mark(pieces.slice(12, 24)), 3095781118, 'the twelve "win it back" puzzles changed');
assert.notEqual(mark(pieces.slice(0, 12).with(3, pieces[4]).with(4, pieces[3])), mark(pieces.slice(0, 12)));
assert.deepEqual(lists.score, [0,1,2,3,4,5,6,7,8,9,10,11]);
assert.deepEqual(lists.win, pieces.map((_, n) => n).slice(12));

// ----- how a "win it back" puzzle ends -----
const calm = { moves:[0,0,0], act:null, to:-1 }, stay = ['hold','hold','hold'];
const at = (row, opp, intent, extra = {}) => ({ ...setPiece(12), lane:1, row, opp, on:[0,1,2], hearts:[1,1,1,1,1], en:[3,3,3,3,5], since:[0,0,0,0,0], sore:[-1,-1,-1,-1,-1], intent:{ ...calm, ...intent }, ...extra });
const ends = s => { const n = advance(s, stay, council(s)); return [n.outcome, n.side, n.goals]; };
const passes = { opts:[{ act:'pass', to:0, step:0 }] };
assert.deepEqual(ends(at([2,2,1], [2,2,2], passes)), ['won', 0, [0,0]]);                         // covered, and marked where he stands
assert.deepEqual(ends(at([2,1,1], [2,2,2], passes)), ['', 1, [0,0]]);                            // covered, but he is free: he keeps it
assert.deepEqual(ends(at([1,2,1], [2,2,2], passes, { turn:1 })), ['lost', 1, [0,0]]);            // the plays run out
assert.deepEqual(ends(at([1,2,1], [2,1,2], { act:'shoot' })), ['lost', 0, [0,1]]);               // their goal gives us the kick-off, which is not winning the ball

// ----- what every puzzle must be -----
// Returns what is wrong with one row, given the share of first plays that work in the row before it.
function faults(def, before = 1) {
  const s = setPiece(0, def), out = [], aim = def[11] ?? 'score';
  if (s.side !== (aim === 'win' ? 1 : 0)) out.push('the wrong side has the ball');
  // `s.puzzle` is 0 here, so nothing below may go through start() or replay().
  if (to(s, plain).outcome === 'won') out.push('falls to the usual play');
  if (to(s, chosen).outcome === 'won') out.push('falls to the orders the page chose');
  if (to(s, x => choose(x, 'obeys')).outcome === 'won') out.push('falls to assumed obedience');
  const { wins, total, once } = lines(s), share = wins / total;
  if (!wins) out.push('cannot be solved');
  if (share > before) out.push('out of order');
  return { out, wins, total, once, share };
}
const board = def => JSON.stringify([...def.slice(3, 7), def[11]]);
assert.equal(new Set(pieces.map(board)).size, pieces.length, 'two puzzles share a board and line-up');
const facts = {};
for (const [aim, list] of Object.entries(lists)) {
  let before = 1;
  facts[aim] = list.map(n => {
    const f = faults(pieces[n], before), s = setPiece(n);
    assert.deepEqual(f.out, [], aim + ' ' + (list.indexOf(n) + 1));
    before = f.share;
    assert.deepEqual(start({ puzzle:n }), s);
    for (const done of [solve(s).reduce(play, s), to(s, plain)]) assert.deepEqual(replay(copy(save(done))), done);
    assert.equal(solve(s).reduce(play, s).outcome, 'won');
    return { n, ...f, bench:lines(s, false).wins === 0, no:ifObeyed(s), careful:to(s, x => choose(x)).outcome === 'won' };
  });
}
// The same test on rows that are known to be bad.
const row = pieces[12], bad = (i, v) => row.with(i, v);
assert.ok(faults(bad(11, 'score')).out.length);
// Without the ball, standing still won it in none of 479 match positions, so for "win it back" the first two tests only guard against a change of rules.
const open = faults(pieces[0].with(3, 1).with(4, [2,2,2]).with(5, [0,0,0]).with(8, [3,3,3,3,3])).out;      // a free shot
assert.ok(open.includes('falls to the usual play') && open.includes('falls to the orders the page chose'));
assert.ok(faults([0,102,2,1,[1,1,1],[3,2,2],[0,4,2],[3,3,3,2,5],[1,0,1,1,2],[4,0,2,0,1],[-1,-1,-1,-1,-1],'win']).out.includes('falls to assumed obedience'));
assert.ok(faults(bad(2, 1).with(4, [0,0,0])).out.includes('cannot be solved'));
assert.ok(faults(pieces[12], facts.win[1].share).out.includes('out of order'));

// "Win it back" has its own aims: a gentle start, some that need the bench, some where a "no" is what stands in the way.
assert.ok(lists.win.length >= 8 && lists.win.length <= 12);
assert.equal(new Set(lists.win.map(n => JSON.stringify(pieces[n].slice(3, 6)))).size, lists.win.length, 'the same rows twice');
for (const f of facts.win.slice(0, 3)) assert.ok(!f.bench && setPiece(f.n).on.every(id => setPiece(f.n).hearts[id] > 0), 'the first three need no change and no Breather');
assert.ok(facts.win.filter(f => f.bench).length >= 3, 'few need the bench');
assert.ok(facts.win.filter(f => f.no).length >= 3, 'few are stopped by a refusal');
for (const [aim, list] of Object.entries(facts)) {
  const which = key => list.flatMap((f, i) => f[key] ? [i + 1] : []).join(' ') || 'none';
  console.log((aim === 'win' ? 'win it back' : '\nscore').padEnd(12) + 'share of first plays that still work: ' + list.map(f => (100 * f.share).toFixed(1) + '%').join(' ')
    + '\n  need the bench: ' + which('bench') + '. solved by assuming yes if only everyone obeyed: ' + which('no') + '. solved by asking first, one play ahead: ' + which('careful'));
}

// ----- "This one is gone" is said exactly when nothing can save it; and what the page teaches about taking the ball is true -----
// Counted again through play(), with every order and every change, not through the search the page uses.
const every = s => [null, ...(s.subs ? LANES.flatMap(l => s.bench.map((_, b) => [l, b])) : [])].flatMap(sub => {
  const t = swap(s, sub), [A, B, C] = LANES.map(l => orders(t, l));
  return A.flatMap(a => B.flatMap(b => C.map(c => ({ sub, calls:[a, b, c] }))));
});
const taken = (from, acts) => {
  const { opts, moves, act } = from.intent, L = from.lane, end = l => Math.min(TOP, Math.max(0, from.opp[l] + moves[l]));
  const stands = LANES.map(l => Math.min(TOP, Math.max(0, from.row[l] + ({ run:1, drop:-1, sprint:-2 }[acts[l]] ?? 0))));
  return act !== 'shoot' && acts[L] !== 'foul' && stands[L] === from.opp[L] && opts.every(o => o.act === 'pass' ? stands[o.to] === end(o.to) : o.act !== 'dribble' || (o.step === -1 && from.row[L] < from.opp[L]));
};
// A carrier who is ready to shoot scores, unless he is tackled hard.
const shot = (from, next) => { if (from.intent.act === 'shoot') assert.equal(next.goals[1] === 0, next.acts[from.lane] === 'foul', 'only a hard tackle stops a shot'); };
let asked = 0, dead = 0, taught = 0, slowest = 0;
for (const n of pieces.keys()) {
  const s = setPiece(n);
  assert.equal(gone(s), false);
  for (const [i, move] of every(s).entries()) {
    const next = play(s, move);
    if (aimOf(n) === 'win') { assert.equal(next.outcome === 'won', taken(swap(s, move.sub), next.acts), 'how the ball is taken'); shot(s, next); taught++; }
    if (next.outcome) { assert.equal(gone(next), false); continue; }
    if (!all && i % 11) continue;
    const t0 = performance.now(), says = gone(next);
    slowest = Math.max(slowest, performance.now() - t0);
    let way = false;
    for (const second of every(next)) {
      const last = play(next, second);
      if (aimOf(n) === 'win') { assert.equal(last.outcome === 'won', taken(swap(next, second.sub), last.acts), 'how the ball is taken'); taught++; }
      if (last.outcome === 'won') { way = true; break; }
    }
    assert.equal(says, !way, 'puzzle ' + n + ' after ' + JSON.stringify(move));
    asked++; dead += says;
  }
}
assert.ok(dead > 20 && asked - dead > 20, 'both answers must come up');
assert.equal(gone(start({})), false);
console.log('"This one is gone": right in ' + asked + ' positions after a first play, ' + dead + ' of them lost; slowest search ' + slowest.toFixed(1) + ' ms in Node here.'
  + ' How the ball is taken, as the rules say it: true in ' + taught + ' plays.');

// ----- the lists in the club -----
const end = n => { const s = setPiece(n); return solve(s).reduce(play, s); };
{
  const club = load(null);
  assert.deepEqual([winOpen(club), canSolve(club, 12), canSolve(club, 0), canSolve(club, 1), nextPiece(club)], [false, false, true, false, 0]);
  // A daily or a solved puzzle does not open it: only a season match does.
  const other = load(null);
  bank(other, end(0));
  let day; for (let n = 1; ; n++) { day = to(start({ day:'2027-01-' + String(n).padStart(2, '0') }), x => choose(x)); if (day.outcome === 'won') break; }
  bank(other, day);
  assert.equal(winOpen(other), false);
  // The first season match opens the second list, won or lost. An old save has moved its seed on, so it is open there too.
  const lost = to(start({ team:0, seed:1 }), x => choose(x, 'careless'));
  assert.equal(lost.outcome, 'lost');
  bank(club, lost);
  assert.deepEqual([winOpen(club), canSolve(club, 12), canSolve(club, 13), firstLeft(club, 'win'), nextPiece(club)], [true, true, false, 12, 0]);
  assert.ok(winOpen(load({ v:1, seed:4 })) && winOpen(load({ v:1, wins:1 })));
  // Each list has its own trophy. The old one asks for the first twelve and nothing more.
  for (const n of lists.score.slice(0, -1)) assert.ok(!bank(club, end(n)).cups.includes('cupPieces'));
  assert.ok(bank(club, end(11)).cups.includes('cupPieces'));
  assert.deepEqual([club.cups.includes('cupBack'), solvedIn(club, 'win'), nextPiece(club)], [false, 0, 12]);
  for (const n of lists.win.slice(0, -1)) assert.ok(!bank(club, end(n)).cups.includes('cupBack'));
  assert.ok(bank(club, end(lists.win.at(-1))).cups.includes('cupBack'));
  const back = load(null);
  back.seed = 2;
  for (const n of lists.win) bank(back, end(n));
  assert.deepEqual([back.cups.includes('cupBack'), back.cups.includes('cupPieces')], [true, false]);
  const kept = load({ v:1, cups:['cupPieces'], solved:lists.score });
  assert.deepEqual([kept.cups, kept.solved, nextPiece(kept)], [['cupPieces'], lists.score, 0]);
}

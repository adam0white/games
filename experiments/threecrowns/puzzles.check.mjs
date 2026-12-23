// node puzzles.check.mjs [id]   Every puzzle: the stored solution wins, the obvious play loses, and the order is from easy to hard. Real HF answers.
// The search is exhaustive only over the line set in `all()` (the bots' lines plus more gates, starting points and lines to nobody), not over every line a player could draw.
// Difficulty in bits = -log2 of the chance that random play wins, when each turn picks a person and a reply evenly, then one of the lines that lead there.
// Obvious play = the cheapest line to the nearest crown with two guests or the nearest guest a crown or an open ribbon still needs; then a gift if one is offered, else their idea.
import assert from 'node:assert/strict';
import { replay, play, turn, ask, legal, route, reach, joined, guests, lostAlready, near, N, NEED } from './sim.js';
import { lines } from './bots.js';
import { puzzles } from './puzzles.js';

// first: the only first choices that win (person, then reply). way: one winning line of play. on: what the puzzle turns on.
const KEY = {
  tonight: { on: 'a ribbon due tonight before a crown', first: ['home2'],
    way: [{ line: [5, 6], reply: '' }, { line: [12], reply: '' }] },
  longway: { on: 'a longer line keeps enemies apart', first: ['home0'],
    way: [{ line: [51, 58, 57, 56, 49], reply: '' }, { line: [1], reply: '' }] },
  nextdoor: { on: 'two people change houses', first: ['home5:theirs'],
    way: [{ line: [54], reply: 'theirs' }, { line: [50], reply: 'theirs' }, { line: [50], reply: '' }] },
  family: { on: 'the crown sends for his cousin', first: ['hall2:theirs'],
    way: [{ line: [53, 52], reply: 'theirs' }, { line: [55], reply: '' }, { line: [52], reply: '' }] },
  rain: { on: 'a line to nobody rejoins a lost guest', first: ['home0:stop', 'nobody'],
    way: [{ line: [40], reply: '' }, { line: [11, 12], reply: 'theirs' }, { line: [12], reply: '' }] },
  back: { on: 'a scolding opens the way round', first: ['home6:theirs', 'keep7:theirs'],
    way: [{ line: [15], reply: 'theirs' }, { line: [21, 14], reply: 'mend' }, { line: [7, 8], reply: '' }] },
  bench: { on: 'the lent bench, then a gift', first: ['home1:theirs', 'nobody'],
    way: [{ line: [47, 54, 55], reply: 'theirs' }, { line: [55], reply: 'mend' }, { line: [53], reply: '' }] },
  two: { on: 'one ribbon whose friend serves the other crown', first: ['home4:promise'],
    way: [{ line: [52, 59, 58, 57], reply: 'promise' }, { line: [0, 7], reply: '' }, { line: [51], reply: '' }, { line: [3, 4, 5, 6], reply: 'theirs' }, { line: [6], reply: '' }] },
  purse: { on: 'a Ladderman moves out and leaves planks', first: ['home3:theirs'],
    way: [{ line: [28, 21], reply: 'theirs' }, { line: [2, 3], reply: 'mend' }, { line: [51, 50, 57, 56], reply: 'mend' }, { line: [58], reply: '' }] },
  thread: { on: 'a curtain before either crown', first: ['home2:theirs'],
    way: [{ line: [54, 55], reply: 'theirs' }, { line: [55], reply: '' }, { line: [19, 12], reply: '' }, { line: [51, 58], reply: 'theirs' }, { line: [58], reply: '' }] },
  both: { on: 'let one ribbon break to keep the other', first: ['home2'],
    way: [{ line: [15, 22], reply: '' }, { line: [2], reply: 'theirs' }, { line: [2], reply: 'mend' }, { line: [12], reply: '' }, { line: [1, 0], reply: '' }] },
  order: { on: 'which guest comes first, then a ribbon', first: ['home8'],
    way: [{ line: [50], reply: '' }, { line: [42], reply: 'promise' }, { line: [60, 61, 62], reply: '' }, { line: [12], reply: '' }, { line: [54], reply: '' }] },
};

function all(s) {
  const out = new Map(), add = l => { if (l && legal(s, l)) out.set(l.join(), l); }, j = joined(s);
  lines(s).forEach(add);
  const ends = [...s.hs.filter(h => !h.seat && !h.left), ...s.halls.filter(h => !h.seat)].map(h => h.c), from = [...j.keys()].filter(c => j[c] >= 0);
  for (let c = 0; c < N; c++) if (j[c] < 0 && !ends.includes(c)) add(route(s, c)); // lines that end at nobody, or rejoin a loose piece
  for (const e of ends) for (const g of near[e]) { // every gate of every house, from every cell of the table
    const avoid = new Uint8Array(N); for (const n of near[e]) if (n !== g) avoid[n] = 1;
    add(route(s, e, { avoid })); add(route(s, e, { avoid, through: true }));
    for (const f of from) { const one = new Uint8Array(N); one[f] = 1; add(route(s, e, { avoid, from: one })); }
  }
  return [...out.values()];
}
const key = s => JSON.stringify([s.turn, s.planks, s.out, s.table.slice().sort((a, b) => a - b), s.t.join(''), s.halls.map(h => [h.seat, h.used]), s.hs.map(h => [h.c, h.keep, h.busy, h.seat, h.sent, h.used, h.due, h.left, h.sorry]), s.gone, s.curt, s.led]);
const choice = (a, reply) => (a.w ? a.w.kind + a.w.i : 'nobody') + (reply && ':' + reply);
export function solve(s0) {
  const memo = new Map();
  const go = (s, k) => {
    if (s.out === 'won') return { p: 1, ways: 1 }; if (s.out || lostAlready(s)) return { p: 0, ways: 0 };
    if (memo.has(k)) return memo.get(k);
    const kids = new Map(), groups = {}; let ways = 0, wins = 0; const first = new Set();
    for (const line of all(s)) { const a = ask(s, line); for (const reply of a.replies) { const n = turn(s, { line, reply }, undefined, a), k = key(n); if (!kids.has(k)) kids.set(k, { n, c: choice(a, reply) }); } }
    for (const [k, m] of kids) { const v = go(m.n, k), g = groups[m.c] ||= [0, 0]; g[0] += v.p; g[1]++; ways += v.ways; if (v.ways) { wins++; first.add(m.c); } }
    const g = Object.values(groups), r = { p: g.reduce((x, [a, b]) => x + a / b, 0) / g.length, ways, wins, moves: kids.size, choices: g.length, first: [...first].sort() };
    memo.set(k, r); return r;
  };
  return go(s0, key(s0));
}
function obvious(s, gifts) {
  const F = reach(s), o = [];
  s.halls.forEach((h, p) => { if (!h.seat && guests(s, p) >= NEED) o.push([F(h.c), 0, h.c]); });
  s.hs.forEach((h, i) => { if (!h.seat && !h.left && (!s.halls[h.p].seat && guests(s, h.p) < NEED || s.hs.some(g => g.due && g.friend === i))) o.push([F(h.c), 1, h.c]); });
  o.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const line = o.length && o[0][0] <= s.planks ? route(s, o[0][2]) : []; if (!line.length) return { line, reply: '' };
  const a = ask(s, line); return { line, reply: ['', ...gifts, 'theirs', 'stop'].find(r => a.replies.includes(r)) };
}

assert.equal(puzzles.length, 12); assert.equal(new Set(puzzles.map(p => p.id)).size, 12);
let last = 0; const rows = [];
for (const p of puzzles) {
  if (process.argv[2] && process.argv[2] !== p.id) continue;
  const K = KEY[p.id], s = replay({ v: 1, setup: p.setup, moves: p.moves });
  assert.ok(!s.out && !lostAlready(s), p.id); assert.equal(p.turns, s.L.turns - s.turn + 1, p.id + ' turns'); assert.ok(p.turns >= 2 && p.turns <= 5, p.id);
  for (const t of [p.name, p.info, p.hint]) assert.ok(t && !/[\u2013\u2014]/.test(t), p.id + ' words');
  let w = s; for (const m of K.way) w = play(w, m); assert.equal(w.out, 'won', p.id + ' solution');
  for (const gifts of [['mend', 'promise'], ['promise', 'mend']]) {
    let g = s, m = obvious(g, gifts); assert.ok(!K.first.includes(choice(ask(g, m.line), m.reply)), p.id + ': the obvious first move wins');
    while (!g.out) g = play(g, obvious(g, gifts)); assert.equal(g.out, 'lost', p.id + ': the obvious play wins');
  }
  const r = solve(s), bits = -Math.log2(r.p); assert.deepEqual(r.first, K.first, p.id + ' first choices'); assert.ok(bits >= last, p.id + ' is easier than the one before'); last = bits;
  rows.push({ puzzle: p.name, level: p.setup.level + 1, turns: p.turns, bits: +bits.toFixed(1), 'winning first moves': `${r.wins} of ${r.moves}`, 'winning choices': `${r.first.length} of ${r.choices}`, 'winning sequences': r.ways, 'turns on': K.on });
}
console.table(rows); console.log('All puzzles hold.');

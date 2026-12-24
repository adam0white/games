import { mulberry32, fnv1a } from '../kit/seed.js';
import { answer, squad, cost, HEARTS } from './v3-people.js';
// The Substitute, version 3. Four columns, five rows. Row 0 is our goal line, row 4 theirs. One figure a square.
// A play: our runs and tackles, then our ball, then what their arrows show, unless somebody stands in the way. No dice anywhere after a kick-off.
// Three things stop an arrow: somebody stands on its square (event held), he was tackled this play, or a goal ended the play.
// PLAYS and DOWN: you come on for the last ten plays, a goal down. FAR: Umut needs this many hearts to go past halfway.
// NEAR: Ela keeps a team-mate within this many steps. A player stands on row RANGE or higher to shoot; Efe one row lower.
// RULES goes up with every change that can make a saved match go another way; every state carries it. 4: how the second and the fifth opponent restart.
// 5: kick-offs of the second to the fifth opponent, what the fourth and the fifth do, and nobody can shoot straight from a kick-off (all 2026-12-23).
// 6: stamina comes back on the bench only and there is less of it, everybody but the first opponent kicks off, each opponent has its own way with the ball,
// the last three shoot at once when the ball arrives in an open column, and every kick-off is fair (2026-12-24).
export const RULES = 6;
export const W = 4, H = 5, TOP = H - 1, SUBS = 3, PLAYS = 10, DOWN = 1, HALF = 2, FAR = 2, NEAR = 2, RANGE = 3;
export { squad, HEARTS };
export const IDS = squad.map((_, i) => i);
export const sq = (c, r) => r * W + c, col = p => p % W, row = p => Math.floor(p / W);
const DIRS = [[0,1], [-1,0], [1,0], [0,-1]];
export const dist = (a, b) => Math.abs(col(a) - col(b)) + Math.abs(row(a) - row(b));

// Each opponent has one job, printed on his shirt, and always does it the same way.
// press: goes to the ball: in front of it, or beside it when he gets no nearer in front. mark: gets between the nearest of ours and the goal.
// Three kinds of keeper, all on the last row. keep: the ball's column. mid: the middle column nearer the ball. guard: the column of our man furthest up without the ball.
// arrows: 2 means the man with the ball has a second arrow for when you stand on the first. shoots: the highest row they shoot from.
// wait: with our ball he goes to row 2 in the nearest column where none of ours stands behind him, and waits there for the ball.
// first: they have the ball at the kick-off of the match. likes: what he prefers with the ball: a pass, a run, or a square in a column with fewer of ours (away).
// far: his run with the ball may be two squares straight on. sprint: who presses goes two squares when he has no ball to take beside him.
// quick: a man who gets the ball where he can shoot shoots in the same play. Stopped when one of ours stood below in that column before the play and one of ours stands there after our orders.
// near: their kick-off starts one row nearer. kick: where ours stand at our kick-off, [column, row]; the first on row 2 has the ball.
// back: where ours stand when they kick off after our goal, whoever is on row 2 a row lower. No two of ours on one square.
// last: where both stand when they kick off and no kick-off from the shapes is fair (see LAST).
// Eight or more shapes each, every one with a fair kick-off whoever plays, so that no list of orders learned by heart scores first in more than about a third of the openings (v3.check.mjs measures it).
export const teams = [
  { id:'sunday',  jobs:['press','mid','press','press'],   arrows:1, shoots:1, near:true,
    kick:[[[1,1],[0,2],[2,1]], [[0,2],[1,3],[0,3]], [[2,1],[0,1],[1,2]], [[0,1],[0,2],[3,3]], [[0,2],[1,1],[0,1]], [[2,3],[1,2],[1,3]], [[1,1],[3,3],[0,2]], [[1,3],[0,1],[0,2]],
      [[0,3],[1,1],[0,2]], [[0,2],[0,1],[1,1]], [[2,1],[0,1],[0,2]], [[3,1],[0,2],[2,3]], [[0,2],[0,1],[3,3]], [[1,1],[2,1],[0,2]]],
    back:[[[1,1],[0,1],[2,1]], [[0,1],[1,3],[0,3]], [[1,3],[1,1],[2,1]], [[0,3],[0,1],[2,1]], [[1,1],[1,3],[0,1]], [[2,3],[1,1],[1,3]], [[0,1],[1,3],[1,0]], [[1,3],[0,1],[0,0]],
      [[0,3],[1,1],[0,1]], [[0,0],[0,1],[1,1]], [[2,1],[0,1],[0,0]], [[1,1],[3,1],[0,3]], [[2,1],[1,0],[3,1]]] },
  { id:'bus',     jobs:['mark','keep','press','press'],   arrows:2, shoots:2, first:1, likes:'pass',
    back:[[[1,0],[0,1],[2,1]], [[3,3],[1,1],[0,1]], [[0,1],[2,0],[1,1]], [[2,1],[0,1],[3,3]], [[1,1],[2,3],[0,1]], [[0,1],[3,1],[1,0]], [[0,3],[2,1],[1,1]], [[2,3],[0,1],[1,0]]],
    kick:[[[1,3],[3,3],[1,2]], [[1,3],[2,3],[1,2]], [[3,1],[2,2],[0,2]], [[0,2],[1,1],[3,2]], [[2,3],[0,2],[3,1]], [[1,3],[1,2],[2,1]], [[0,1],[0,2],[2,3]], [[0,3],[2,3],[3,2]], [[0,2],[0,1],[2,1]], [[2,2],[1,3],[2,1]]] },
  { id:'hounds',  jobs:['press','keep','press','press'],  arrows:2, shoots:2, first:1, likes:'dribble', far:1, sprint:1,
    back:[[[1,0],[0,1],[2,1]], [[3,3],[1,1],[0,1]], [[0,1],[2,0],[1,1]], [[2,1],[0,1],[3,3]], [[1,1],[2,3],[0,1]], [[0,1],[3,1],[1,0]], [[0,3],[2,1],[1,1]], [[2,3],[0,1],[1,0]]],
    kick:[[[0,2],[2,1],[1,1]], [[0,3],[1,3],[1,2]], [[1,3],[2,3],[1,2]], [[1,1],[3,1],[3,2]], [[0,2],[0,3],[1,1]], [[1,2],[1,3],[0,2]], [[1,1],[3,2],[3,3]], [[2,3],[2,2],[0,1]], [[2,2],[2,3],[1,2]], [[2,3],[3,2],[3,3]]] },
  { id:'foxes',   jobs:['press','mid','wait','press'],    arrows:2, shoots:3, first:1, quick:1,
    back:[[[1,0],[0,1],[2,1]], [[3,3],[1,1],[0,1]], [[0,1],[2,0],[1,1]], [[2,1],[0,1],[3,3]], [[1,1],[2,3],[0,1]], [[0,1],[3,1],[1,0]], [[0,3],[2,1],[1,1]], [[2,3],[0,1],[1,0]], [[1,0],[3,1],[0,2]], [[0,0],[2,1],[1,1]]],
    last:[[[4,5,6],[16,18,17,19]], [[0,1,2],[16,18,17,19]], [[1,6,7],[19,17,16,18]], [[1,2,4],[16,18,17,19]], [[3,5,6],[19,17,18,16]], [[0,1,6],[16,18,17,19]], [[2,3,5],[19,17,18,16]], [[2,4,5],[16,18,17,19]], [[1,3,6],[19,17,18,16]], [[1,2,7],[19,17,18,16]]],
    kick:[[[0,2],[2,3],[3,3]], [[0,2],[0,1],[1,3]], [[1,3],[3,3],[1,2]], [[1,2],[0,1],[2,3]], [[2,3],[0,2],[3,1]], [[3,1],[0,2],[1,2]], [[3,2],[0,2],[2,3]], [[3,2],[2,1],[3,3]], [[3,2],[3,3],[2,3]], [[0,2],[2,1],[1,2]]] },
  { id:'mirrors', jobs:['mark','guard','mark','press'],   arrows:2, shoots:2, first:1, likes:'away', quick:1,
    back:[[[1,0],[0,1],[2,1]], [[1,0],[2,1],[0,2]], [[0,1],[2,0],[1,1]], [[3,1],[0,1],[1,3]], [[1,1],[2,3],[0,1]], [[0,1],[3,1],[1,0]], [[2,3],[0,1],[1,0]], [[1,1],[3,1],[0,0]], [[0,2],[1,0],[2,1]], [[0,1],[1,1],[2,2]], [[1,2],[2,0],[2,1]]],
    kick:[[[1,2],[2,2],[3,3]], [[0,2],[2,3],[3,3]], [[1,2],[0,1],[3,3]], [[0,2],[0,1],[1,3]], [[0,2],[2,2],[2,3]], [[2,1],[2,3],[0,2]], [[2,3],[3,3],[1,2]], [[1,3],[0,2],[3,1]], [[3,1],[2,1],[2,2]], [[0,1],[2,1],[2,2]]] },
  { id:'crown',   jobs:['press','guard','press','press'], arrows:2, shoots:2, first:1, far:1, quick:1,
    back:[[[1,0],[0,1],[2,1]], [[3,3],[1,1],[0,1]], [[0,1],[2,0],[1,1]], [[2,1],[0,1],[3,3]], [[1,1],[2,3],[0,1]], [[0,1],[3,1],[1,0]], [[0,3],[2,1],[1,1]], [[2,3],[0,1],[1,0]]],
    kick:[[[3,1],[2,3],[1,2]], [[0,2],[3,2],[2,2]], [[3,3],[0,1],[1,2]], [[2,3],[0,1],[1,2]], [[0,2],[2,1],[3,3]], [[1,2],[3,3],[0,2]], [[1,1],[2,2],[1,3]], [[1,3],[0,2],[1,1]], [[3,2],[1,3],[0,3]], [[3,1],[0,3],[3,2]]] },
];
export const season = [0,1,2,3,4,5];
// How their man with the ball picks his arrow: forward, away from tackles, out of reach, and how many plays he looks ahead.
const FORWARD = 4, SAFE = 6, CLEAR = 5, DEPTH = 3, LIKE = 14, WAIT = 2;

// The squares strictly between two squares on one straight line, or null when they are not on one.
const LINE = [];
for (let a = 0; a < W * H; a++) for (let b = 0; b < W * H; b++) {
  const dc = col(b) - col(a), dr = row(b) - row(a), n = Math.max(Math.abs(dc), Math.abs(dr));
  LINE[a * 32 + b] = a !== b && (!dc || !dr || Math.abs(dc) === Math.abs(dr))
    ? Array.from({ length:n - 1 }, (_, i) => sq(col(a) + Math.sign(dc) * (i + 1), row(a) + Math.sign(dr) * (i + 1))) : null;
}
export const line = (a, b) => LINE[a * 32 + b];
const upFrom = p => { const out = []; for (let q = p + W; q < W * H; q += W) out.push(q); return out; };
const downFrom = p => { const out = []; for (let q = p - W; q >= 0; q -= W) out.push(q); return out; };
const AHEAD = Array.from({ length:W * H }, (_, p) => upFrom(p)), BACK = Array.from({ length:W * H }, (_, p) => downFrom(p));
const SLOTS = [[], [0], [0,1], [0,1,2]];
export const slots = s => SLOTS[s.on.length];
export const GIFTS = ['long','vision','shield','pace'];
export const gift = (s, k) => { const g = squad[s.on[k]].gift; return s.met.includes(g) ? g : ''; };
export const inRange = (s, k) => row(s.pos[k]) >= RANGE - (gift(s, k) === 'long' ? 1 : 0);
// A shot goes straight up the column and is faster than feet: only a man who already stands in the column stops it.
export const wallOf = (s, k) => AHEAD[s.pos[k]].find(q => s.opp.includes(q));
export const canScore = (s, k = s.k) => inRange(s, k) && wallOf(s, k) === undefined;
export const theyScore = (s, k = s.k) => openAt(s, s.opp[k]);
// From the front or the side. Our front is up, theirs is down.
export const facing = (from, man, mine) => mine ? row(from) >= row(man) : row(from) <= row(man);
const isKeep = job => job === 'keep' || job === 'mid' || job === 'guard';

// ----- a match, a position -----
// Kick-off: ours in one of the opponent's shapes, or its mirror. Theirs are dealt anew, one a column: the keeper on his line, the others on row 3
// (row 4 when one of ours stands there). A man who presses starts in front of our ball.
// A kick-off that is not fair is dealt again, up to DEALS times. When all three are out of stamina there may be none that is fair without a change: then one that is fair with a change.
const DEALS = 25, early = new Map();
// When none of them is fair either, one of LAST: there everybody stands still for two plays and nothing happens, and standing still nobody refuses, tired or not.
// Ours first (who has the ball at our kick-off stands first), then theirs. The first list is for our kick-off, the second for theirs; last: an opponent's own second list.
// v3.check.mjs proves each of them for each opponent, whoever plays, with and without changes left.
export const LAST = [
  [[[8,1,2],[17,19,16,14]], [[9,0,7],[18,19,12,17]], [[8,0,5],[17,19,16,14]], [[8,2,4],[14,17,16,19]], [[11,3,7],[19,18,16,17]]],
  [[[2,4,5],[16,19,18,13]], [[2,5,7],[15,16,14,17]], [[1,6,7],[14,16,17,15]], [[4,5,6],[13,19,12,18]], [[1,2,4],[17,19,18,12]], [[5,6,7],[15,16,14,17]], [[0,3,5],[16,18,17,19]], [[2,4,7],[19,17,18,16]], [[0,2,5],[12,19,18,13]], [[0,2,5],[12,19,13,18]]],
];
function kickoff(s, side) {
  for (const change of [false, true]) for (let n = 0; n < DEALS; n++) { deal(s, side, n); if (fair(s, side, change)) return; }
  const list = side && teams[s.team].last || LAST[side], [pos, opp] = list[fnv1a('last/' + s.seed + '/' + s.team + '/' + s.turn) % list.length];
  s.pos = pos.slice(0, s.on.length); s.opp = opp.slice(0, s.jobs.length); s.side = side; s.k = 0;
}
// Fair: no goal of ours in the next two plays, whatever we order or change, and none of theirs in them that we cannot keep out (change: a change may be needed for it).
// The first is asked for rested people with every heart, so the answer holds for all and is kept.
function fair(s, side, change) {
  const t = { ...s, puzzle:true, aim:'score', limit:99, goals:[0, 0] };      // as a position, so that a goal brings no kick-off
  t.intent = scheme(t);
  // The key holds everything soon() reads. What is left out here would let one match change the next (the number of changes was, until 2026-12-24).
  const key = [t.team, t.jobs, t.met, t.on, t.bench, t.subs, t.pos, t.opp, t.side, t.k].join('/'); let bad = early.get(key);
  if (bad === undefined) { if (early.size > 5000) early.clear(); early.set(key, bad = soon({ ...t, en:squad.map(p => p.max), hearts:t.hearts.map(() => HEARTS), ran:t.ran.map(() => 0), sore:t.sore.map(() => -1) })); }
  return !bad && (change ? benched(t) : [null]).some(sub => safe(swap(t, sub), 2));
}
function* plays(s, said, k = 0, calls = []) {
  if (k === said.length) { yield advance(s, calls, said); return; }
  for (const o in said[k]) if (!said[k][o].cause && (isNaN(o) || !calls.slice(0, k).includes(o))) { calls[k] = o; yield* plays(s, said, k + 1, calls); }
}
const benched = s => s.subs ? [null, ...slots(s).flatMap(k => s.bench.map((_, b) => [k, b]))] : [null];
// A goal in the second play is a shot by whoever has the ball after the first, or by Efe coming on for him.
function soon(s) {
  for (const sub of benched(s)) {
    const t = swap(s, sub), efe = t.subs && t.bench.includes(0) && s.met.includes('long');
    for (const n of plays(t, council(t))) if (n.goals[0] || (n.side === 0 && wallOf(n, n.k) === undefined && (inRange(n, n.k) || (efe && row(n.pos[n.k]) >= RANGE - 1)))) return true;
  }
  return false;
}
function safe(s, deep) {
  for (const n of plays(s, council(s))) if (!n.goals[1] && (deep < 2 || n.side === 0 || safe({ ...n, intent:scheme(n) }, deep - 1))) return true;
  return false;
}
function deal(s, side, more) {
  const h = fnv1a('kick/' + s.seed + '/' + s.team + '/' + s.turn + (more ? '/' + more : '')), rnd = mulberry32(h), n = s.on.length, m = s.jobs.length, turn = rnd() < .5, cols = [0,1,2,3];
  const list = teams[s.team][side ? 'back' : 'kick'];
  let shape = list[h % list.length].map(([c, r]) => [turn ? W - 1 - c : c, r]);
  const mine = Math.max(0, shape.findIndex(([, r]) => r === HALF));
  // With fewer than three of ours the man with the ball comes first and the places at the end stay empty.
  if (n < 3) shape = [shape[mine], ...shape.filter((_, i) => i !== mine)].slice(0, n);
  const k = n < 3 ? 0 : mine;
  for (let i = 3; i; i--) { const j = Math.floor(rnd() * (i + 1)); [cols[i], cols[j]] = [cols[j], cols[i]]; }
  const press = s.jobs.indexOf('press');
  if (side === 0 && press >= 0) { const c = shape[k][0], j = cols.indexOf(c); [cols[press], cols[j]] = [cols[j], cols[press]]; }
  s.pos = shape.map(([c, r]) => sq(c, side && r === HALF ? HALF - 1 : r));
  s.opp = s.jobs.map((job, i) => sq(cols[i], isKeep(job) || s.pos.includes(sq(cols[i], 3)) ? TOP : 3));
  s.side = side;
  s.k = side === 0 ? k : m > 1 && isKeep(s.jobs[0]) ? 1 : 0;
  // near: after our goal their man with the ball starts on row 2, where he can shoot, but in a column where one of ours stands: no shot before you gave an order.
  if (side && teams[s.team].near) {
    const deal = s.opp.slice(), up = p => p - W >= W && !s.pos.includes(p - W) ? p - W : p;
    const n = [...deal.keys()].filter(n => !isKeep(s.jobs[n])).find(n => !openAt(s, up(deal[n])));
    if (n !== undefined) { s.opp[n] = deal[s.k]; s.opp[s.k] = up(deal[n]); }
  }
  // Who can shoot from row 3 changes places with one who has a man of ours below him: again no shot before you gave an order.
  if (side && openAt(s, s.opp[s.k])) {
    const n = [...s.opp.keys()].find(n => !isKeep(s.jobs[n]) && !openAt(s, s.opp[n]));
    if (n !== undefined) [s.opp[n], s.opp[s.k]] = [s.opp[s.k], s.opp[n]];
  }
}
const five = (a, d) => a ? a.slice() : Array(5).fill(d);
const base = (d, down) => ({ v:3, rules:RULES, team:d.team ?? 0, seed:d.seed ?? 1, turn:0, limit:d.limit ?? PLAYS, goals:d.score ? d.score.slice() : [0, down],
  jobs:(d.jobs ?? teams[d.team ?? 0].jobs).slice(), met:(d.met ?? GIFTS).slice(), on:(d.on ?? [0,1,2]).slice(), bench:(d.bench ?? IDS.filter(i => !(d.on ?? [0,1,2]).includes(i))).slice(),
  hearts:five(d.hearts, 1), en:d.en ? d.en.slice() : squad.map(p => p.max), ran:five(d.ran, 0), sore:five(d.sore, -1), assist:-1, moves:[], events:[], acts:[], end:null, outcome:'' });
// A match. A fresh one starts with Nil sore at Efe. first: 1 when they kick off, 0 when we do; without it as the opponent does.
export function start(d = {}) {
  const s = { ...base({ ...d, sore:d.sore ?? [-1,0,-1,-1,-1] }, DOWN), puzzle:false, aim:'win' };
  s.subs = d.subs ?? (s.bench.length ? SUBS : 0);
  kickoff(s, d.first ?? teams[s.team].first ?? 0);
  s.intent = scheme(s);
  return s;
}
// A position with an aim: 'score', 'ball' (have it at the end of a play) or 'keep' (no goal against you until the plays are over).
export function setPuzzle(d) {
  const s = { ...base({ ...d, score:[0,0] }, 0), puzzle:true, aim:d.aim ?? 'score', subs:d.subs ?? 0, pos:d.pos.slice(), opp:d.opp.slice(), side:d.side, k:d.k };
  s.intent = scheme(s);
  return s;
}

// ----- their arrows -----
const steps = Array.from({ length:W * H }, (_, p) => DIRS.map(([c, r]) => [col(p) + c, row(p) + r])
  .filter(([c, r]) => c >= 0 && c < W && r >= 0 && r < H).map(([c, r]) => sq(c, r)));
export const near = p => steps[p];
// One step toward a square, by free squares only; along the longer way first, then up, left, right, down.
function toward(from, goal, taken) {
  let best = from, d = dist(from, goal) * 4;
  const wide = Math.abs(col(from) - col(goal)), tall = Math.abs(row(from) - row(goal));
  for (const q of steps[from]) if (!taken.has(q)) {
    const v = dist(q, goal) * 4 - ((row(q) === row(from)) === (wide > tall) ? 1 : 0);
    if (dist(q, goal) < dist(from, goal) && v < d) { best = q; d = v; }
  }
  return best;
}
// Can one step of ours stop this ball arrow? (tackle him, or stand on the arrow)
function stoppable(s, path) {
  const c = s.opp[s.k];
  return s.pos.some(p => (dist(p, c) === 1 && facing(p, c, false)) || path.some(q => dist(p, q) <= 1));
}
// What everybody of theirs does this play, given that we stand still.
// to[i]: the square man i goes to (his own when he stays). via[i]: the square in between when he goes two, else -1.
// acts: the arrows of the ball, the second for when somebody stands on the first. { act, at, mate, path }: path is every square on the way, at the end of it.
// then: null, or the squares below at when the shot comes in the same play, as soon as the ball is there. shut: which of ours (slot) stops that shot by staying where he is, else -1.
export function scheme(s) {
  const to = s.opp.slice(), via = to.map(() => -1), taken = new Set([...s.pos, ...s.opp]), team = teams[s.team];
  const go = (i, q) => { if (q !== to[i]) { taken.add(q); to[i] = q; } };
  if (s.side === 0) {
    const ball = s.pos[s.k];
    const left = slots(s).filter(k => k !== s.k);
    const order = [...s.opp.keys()].sort((a, b) => (s.jobs[a] === 'press' ? 0 : 1) - (s.jobs[b] === 'press' ? 0 : 1) || dist(s.opp[a], ball) - dist(s.opp[b], ball) || a - b);
    for (const i of order) {
      const o = s.opp[i];
      if (s.jobs[i] === 'press') {
        if (dist(o, ball) === 1 && facing(o, ball, true)) { if (!to.includes(ball)) to[i] = ball; }
        else {
          // In front of the ball if he can. When that brings him no nearer, he goes to a free square beside it: a team-mate in front, or a way from straight below, must not stop him for good.
          const to1 = g => toward(o, g, taken), front = row(ball) < TOP ? ball + W : ball, beside = steps[ball].filter(q => row(q) === row(ball) && !taken.has(q)).sort((a, b) => dist(a, o) - dist(b, o));
          const goal = to1(front) !== o ? front : beside.find(q => to1(q) !== o) ?? front, one = to1(goal), two = team.sprint && one !== o ? toward(one, goal, taken) : one;
          if (two !== one && two !== o) via[i] = one;
          go(i, via[i] < 0 ? one : two);
        }
      } else if (isKeep(s.jobs[i])) {
        if (dist(o, ball) === 1) { if (!to.includes(ball)) to[i] = ball; }
        else go(i, toward(o, sq(s.jobs[i] === 'guard' ? ahead(s) : s.jobs[i] === 'mid' ? Math.min(2, Math.max(1, col(ball))) : col(ball), TOP), taken));
      }
      else if (s.jobs[i] === 'wait') {
        const free = [0,1,2,3].filter(c => !s.pos.some(p => col(p) === c && row(p) < WAIT)), far = c => Math.abs(c - col(o));
        go(i, toward(o, sq(free.length ? free.sort((a, b) => far(a) - far(b) || a - b)[0] : col(o), WAIT), taken));
      }
      else if (s.jobs[i] === 'mark') {
        if (!left.length) continue;
        const k = left.sort((a, b) => dist(s.pos[a], o) - dist(s.pos[b], o) || a - b).shift(), p = s.pos[k];
        go(i, toward(o, row(p) < TOP ? p + W : p, taken));
      }
    }
    return { to, via, acts:[] };
  }
  // The ball. They picture you standing still and look a few plays ahead for the quickest shot; then they prefer an arrow
  // you cannot reach in one step and a square where nobody can tackle.
  if (theyScore(s)) return { to:runs(s, s.opp, s.k), via, acts:[{ act:'shoot', at:-1, mate:-1, path:BACK[s.opp[s.k]], then:null, shut:-1 }] };
  const opts = attack(s, s.opp, s.k, DEPTH, true);
  opts.sort((a, b) => b.v - a.v);
  // His second arrow is for when you stand on the first.
  const acts = opts.slice(0, 1);
  if (acts[0].act !== 'hold') for (const o of opts) if (acts.length < team.arrows && !acts.includes(o) && o.act !== 'hold') acts.push(o);
  return { to:runs(s, s.opp, s.k), via, acts:acts.map(({ act, at, mate = -1, path }) => {
    const then = team.quick && act !== 'hold' && row(at) <= team.shoots ? BACK[at] : null;
    return { act, at, mate, path, then, shut:then ? s.pos.findIndex(q => then.includes(q)) : -1 };
  }) };
}
// Where the men without the ball go: forward, by the emptiest column, in line with the ball. The keeper stays home.
// Our man furthest up without the ball; of two as far, the one nearer the keeper.
function ahead(s) {
  const o = s.opp[s.jobs.indexOf('guard')]; let best = s.pos[s.k], v = -1;
  for (const k of slots(s)) if (k !== s.k) { const p = s.pos[k], x = 10 * row(p) - Math.abs(col(p) - col(o)); if (x > v) { v = x; best = p; } }
  return col(best);
}
function runs(s, opp, k) {
  const c = opp[k], to = opp.slice(), taken = new Set([...s.pos, ...opp]);
  const go = (i, q) => { if (q !== to[i]) { taken.add(q); to[i] = q; } };
  for (const i of opp.keys()) if (i !== k) {
    const o = opp[i];
    if (isKeep(s.jobs[i])) { go(i, toward(o, sq(c % W, TOP), taken)); continue; }
    let best = o, v = -99;
    for (const q of [o, ...steps[o]]) if (q === o || !taken.has(q)) {
      const free = !BACK[q].some(x => s.pos.includes(x)), n = -3 * Math.max(1, row(q)) + (free ? 2 : 0) + (line(c, q)?.every(x => !s.pos.includes(x)) ? 2 : 0) - (opp.some((x, j) => j !== i && col(x) === col(q)) ? 1 : 0);
      if (n > v) { v = n; best = q; }
    }
    go(i, best);
  }
  return to;
}
const openAt = (s, p) => row(p) <= teams[s.team].shoots && !BACK[p].some(q => s.pos.includes(q));
function attack(s, opp, k, depth, first = false) {
  const c = opp[k], { likes, far } = teams[s.team];
  if (openAt(s, c)) return [{ act:'shoot', at:-1, path:[], v:40 + 10 * depth }];
  const to = runs(s, opp, k), full = q => s.pos.includes(q) || opp.includes(q) || to.includes(q);
  const opts = [{ act:'hold', at:c, path:[], v:-6 }];
  for (const q of steps[c]) if (!full(q)) opts.push({ act:'dribble', at:q, path:[q] });
  if (far) for (const [dc, dr] of DIRS) { const x = col(c) + 2 * dc, y = row(c) + 2 * dr, q = sq(x, y), mid = (c + q) / 2; if (x >= 0 && x < W && y >= 0 && y < H && !full(mid) && !full(q)) opts.push({ act:'dribble', at:q, path:[mid, q] }); }
  for (const i of opp.keys()) if (i !== k) { const l = line(c, to[i]); if (l && !l.some(q => s.pos.includes(q))) opts.push({ act:'pass', at:to[i], mate:i, path:[...l, to[i]] }); }
  for (const o of opts) {
    o.v = (o.v || 0) - (s.pos.some(p => dist(p, o.at) === 1 && facing(p, o.at, false)) ? CLEAR : 0) - (first && stoppable(s, o.path) ? SAFE : 0) - (o.mate !== undefined && isKeep(s.jobs[o.mate]) ? 6 : 0);
    if (first) o.v += o.act === likes ? LIKE : likes === 'away' ? -LIKE * s.pos.filter(p => col(p) === col(o.at)).length : 0;
    if (depth > 1) { const then = to.slice(); if (o.act === 'dribble') then[k] = o.at; o.v += Math.max(...attack(s, then, o.mate ?? k, depth - 1).map(x => x.v)) * .9; }
    else o.v += -FORWARD * row(o.at) + (openAt(s, o.at) ? 40 : 0);
  }
  return opts;
}

// ----- our orders -----
// 'hold', 'shoot', 'pass0'..'pass2' to a team-mate, or '' + square number: go there. The square of their man with the ball is a tackle.
const passTo = o => o.startsWith('pass') ? +o[4] : -1;
const steps1 = (s, k) => orders({ ...s, k:-1 }, k).filter(o => o !== 'hold').map(Number);
// Why an order is not on offer, or '' when it is.
// away: he does not have the ball. self. noline: no straight line to any place that team-mate can reach this play. cut: a man of theirs stands on every such line.
// range: too far from their goal. blocked: a man of theirs stands ahead in the column. off: not on the pitch. far: more steps than he can take.
// spent: not enough stamina for it. ours, theirs: somebody stands there. behind: a tackle from behind. between: somebody stands on the way of two steps.
export function why(s, k, o) {
  if (o === 'hold') return '';
  const ball = s.side === 0 && s.k === k, p = s.pos[k];
  if (o === 'shoot') return !ball ? 'away' : !inRange(s, k) ? 'range' : wallOf(s, k) !== undefined ? 'blocked' : '';
  if (o.startsWith('pass')) {
    const x = passTo(o);
    if (!ball) return 'away';
    if (x === k) return 'self';
    if (!(x < s.on.length)) return 'off';
    let seen = false;
    for (const q of [s.pos[x], ...steps1(s, x)]) { const l = line(p, q); if (!l) continue; seen = true; if (gift(s, k) === 'vision' || !l.some(z => s.opp.includes(z))) return ''; }
    return seen ? 'cut' : 'noline';
  }
  const q = +o, d = dist(p, q), two = gift(s, k) === 'pace' && d === 2 && (col(p) === col(q) || row(p) === row(q));
  if (!Number.isInteger(q) || q < 0 || q >= W * H) return 'off';
  if (d === 0) return 'self';
  if (d > 1 && !two) return 'far';
  if (s.en[s.on[k]] < d) return 'spent';
  if (s.side === 1 && q === s.opp[s.k] && d === 1) return facing(p, q, false) ? '' : 'behind';
  if (s.pos.includes(q)) return 'ours';
  if (s.opp.includes(q)) return 'theirs';
  if (two && (s.pos.includes((p + q) / 2) || s.opp.includes((p + q) / 2))) return 'between';
  return '';
}
export function orders(s, k) {
  const p = s.pos[k], out = ['hold'];
  if (s.side === 0 && s.k === k) for (const o of [...slots(s).map(x => 'pass' + x), 'shoot']) if (!why(s, k, o)) out.push(o);
  for (const [dc, dr] of DIRS) for (const n of [1, 2]) { const c = col(p) + dc * n, r = row(p) + dr * n; if (c >= 0 && c < W && r >= 0 && r < H && !why(s, k, String(sq(c, r)))) out.push(String(sq(c, r))); }
  return out;
}
// Orders he could be given if he had the stamina, and cannot be now: for the page to show as not possible. Empty for somebody with enough.
export const cannot = (s, k) => orders({ ...s, en:s.en.map(() => 9) }, k).filter(o => why(s, k, o) === 'spent');
export function kind(s, k, o) {
  if (isNaN(o)) return o;
  return dist(s.pos[k], +o) === 2 ? 'sprint' : s.side === 1 && +o === s.opp[s.k] ? 'tackle' : s.side === 0 && s.k === k ? 'dribble' : 'move';
}
// The reason that is his or hers alone, when this order goes against it. Everything it depends on can be seen before you ask.
export function broken(s, k, o) {
  const id = s.on[k], x = passTo(o), run = !isNaN(o);
  if (id === 0 && x >= 0 && inRange(s, k)) return 'greedy';                       // Efe does not pass where he can shoot from.
  if (id === 1 && x >= 0 && s.sore[1] === s.on[x]) return 'snub';                 // Nil does not pass to the one who did not pass to her.
  if (id === 2 && run && row(+o) >= HALF && row(+o) > row(s.pos[k]) && s.hearts[2] < FAR) return 'safety'; // Umut goes up to halfway or past it only with two hearts.
  if (id === 3 && o !== 'hold' && s.ran[3]) return 'again';                       // Kaan stands still for one play after a run.
  if (id === 4 && (run || x >= 0) && s.on.length > 1 && !slots(s).some(y => y !== k && (x < 0 || y === x) && dist(run ? +o : s.pos[k], s.pos[y]) <= NEAR)) return 'alone'; // Ela goes and passes only where a team-mate is within two steps.
  return '';
}
const ownRun = (s, k) => { const q = steps[s.pos[k]].find(q => !s.pos.includes(q) && !s.opp.includes(q)); return q === undefined ? '' : String(q); };
// What HF is asked: the plan and what else he could do. With the ball that is every pass, the shot and a step of his own; without it, standing still.
export function context(s, k, o) {
  const id = s.on[k], what = kind(s, k, o), ball = s.side === 0 && s.k === k, own = ball && what !== 'dribble' ? ownRun(s, k) : '', all = ball ? orders(s, k) : [];
  const real = ball ? [...all.filter(x => passTo(x) >= 0), ...(all.includes('shoot') ? ['shoot'] : []), ...(what === 'sprint' ? [o] : []), ...(what === 'dribble' ? [o] : own ? [own] : []), 'hold'] : what === 'hold' ? ['hold'] : [o, 'hold'];
  let n = 0;
  const options = real.map(x => passTo(x) >= 0 ? 'pass' + 'AB'[n++] : x === own && x !== o ? 'dribble' : kind(s, k, x)), no = real.map(x => broken(s, k, x)).map(x => x === 'safety' ? '' : x);
  return { real, ctx:{ id, hearts:s.hearts[id], en:s.en[id], wary:broken(s, k, o) === 'safety', no, options } };
}
// What the player does when you ask for this: { action, cause }. cause is '' when he does it, else his reason:
// trust (everyone) or greedy, snub, safety, again, alone (one player each). REMEDY says what ends it. Rows below are counted from 1, as people read them.
export function reply(s, k, o) {
  const { real, ctx } = context(s, k, o), r = answer(ctx, ctx.options[real.indexOf(o)]);
  return { action:real[ctx.options.indexOf(r.action)], cause:r.cause };
}
export const REMEDY = {
  spent:'bench',     // Not an answer any more: why() says it before anybody is asked. One play on the bench gives one stamina; standing on the pitch gives none.
  trust:'stand',     // Stand still when told to: one heart back.
  greedy:'shoot',    // "I do not pass from row 3 or higher. Let me shoot, or bring me back to row 2." From row 5 that is three steps. (Row 4 and row 3 where 'long' is not met.)
  snub:'receive',    // The one she is sore at passes the ball to her. Efe himself refuses that pass from row 3 or higher, so with him: go back to row 2, then pass to Nil. Or Nil sits out one play on the bench (a change, two when she comes back).
  safety:'hearts',   // Two hearts: a goal he scores or passes for gives one. Up to row 2 he goes with one.
  again:'wait',      // One play standing still.
  alone:'nearer',    // Bring a team-mate within two steps, or send her somewhere nearer.
};
export const council = s => slots(s).map(k => Object.fromEntries(orders(s, k).map(o => [o, reply(s, k, o)])));
export const obeys = s => slots(s).map(k => Object.fromEntries(orders(s, k).map(o => [o, { action:o, cause:'' }])));

export function swap(s, sub) {
  if (!sub) return s;
  const [k, b] = sub, out = s.on[k], on = s.on.slice(), bench = s.bench.slice();
  if (!s.subs || out === undefined || bench[b] === undefined) throw Error('Bad substitution');
  on[k] = bench[b]; bench[b] = out;
  return { ...s, on, bench, subs:s.subs - 1 };
}

// One play. replies is what each of the three answers to each order (council, or obeys for a coach who never asks).
export function advance(s0, calls, replies) {
  const s = { ...s0, pos:s0.pos.slice(), opp:s0.opp.slice(), goals:s0.goals.slice(), en:s0.en.slice(), hearts:s0.hearts.slice(),
    sore:s0.sore.slice(), ran:s0.ran.slice() };
  const L = slots(s0), acts = L.map(k => replies[k][calls[k]].action), kinds = L.map(k => kind(s0, k, acts[k])), ev = [], lost = [0,0,0], went = [0,0,0];
  const mine = s0.side === 0;
  let scored = -1, passer = -1, scorer = -1, shielded = -1;
  // 1. Our runs and tackles.
  const todo = [];
  for (const k of L) if (!isNaN(acts[k])) {
    const q = +acts[k];
    if (s.side === 1 && q === s.opp[s.k]) {
      const from = s.pos[k], man = s.k;
      s.pos[k] = q; s.opp[man] = from; s.side = 0; s.k = k; went[k] = 1;
      ev.push({ t:'tackle', k, i:man, from:s0.pos[k], at:q, back:from });
    } else todo.push(k);
  }
  for (let moved = true; moved;) {
    moved = false;
    for (const k of todo) if (!went[k]) { const q = +acts[k]; if (!s.pos.includes(q) && !s.opp.includes(q)) { ev.push({ t:'move', k, from:s.pos[k], at:q, ball:mine && k === s.k }); s.pos[k] = q; went[k] = 1; moved = true; } }
  }
  for (const k of todo) if (!went[k]) ev.push({ t:'stuck', k, from:s.pos[k], at:+acts[k] });
  // 2. Our ball.
  if (mine) {
    const a = acts[s.k], from = s.pos[s.k], me = s.k;
    if (a === 'shoot') {
      scored = 0; scorer = me; ev.push({ t:'shot', k:me, from, at:sq(col(from), TOP) });      // a covered shot is not on offer, so this is a goal
    } else if (a.startsWith('pass')) {
      const x = +a[4], l = line(from, s.pos[x]);
      if (!l) ev.push({ t:'noline', k:me, x, from, at:s.pos[x] });
      else {
        const hit = gift(s, me) === 'vision' ? null : cutter(s, s0.intent, l);
        if (hit) { take(s, hit); lost[me] = 1; ev.push({ t:'cut', k:me, x, i:s.k, from, at:hit.at, walked:hit.walked, to:s.pos[x] }); }
        else { s.k = x; ev.push({ t:'pass', k:me, x, from, at:s.pos[x], through:l.some(q => s.opp.includes(q)) }); if (calls[me] === a) passer = me; if (s.sore[s.on[x]] === s.on[me]) { s.sore[s.on[x]] = -1; ev.push({ t:'mend', k:x, x:me }); } }
      }
    }
  }
  // 3. What their arrows show, unless somebody stands in the way.
  // Of his arrows he takes the first that none of ours stands on; if all are covered he tries the first.
  const act = pickOf(s0.intent, s), plan = { to:s0.intent.to.slice(), ...act };
  if (scored < 0) {
    const theirs = s.side === 1, live = !mine && theirs && s.k === s0.k;     // their ball arrow still stands
    if (live && plan.act === 'shoot') {
      scored = 1; ev.push({ t:'theyshoot', i:s.k, from:s.opp[s.k], at:col(s.opp[s.k]) });
    } else if (live && plan.act === 'dribble' && plan.path.some(q => s.pos.includes(q))) { const i = s.k, at = plan.path.find(q => s.pos.includes(q)); s.side = 0; s.k = s.pos.indexOf(at); ev.push({ t:'stop', k:s.k, i, from:s.opp[i], at, act:'dribble' }); }
    if (live && plan.act === 'dribble' && s.side === 1) plan.to[s.k] = plan.at;
    if (scored < 0) {
      const gone = s.opp.map(() => 0);
      // A man we tackled this play has been moved: his arrow is void.
      for (const i of s.opp.keys()) if (plan.to[i] === s0.opp[i] || s.opp[i] !== s0.opp[i]) gone[i] = 1;
      for (let moved = true; moved;) {
        moved = false;
        for (const i of s.opp.keys()) if (!gone[i]) {
          const mid = s0.intent.via?.[i] ?? -1, q = s.pos.includes(mid) ? mid : plan.to[i];      // on his way over two squares he meets whoever of ours stands on the first
          if (s.opp.includes(q)) continue;
          const at = s.pos.indexOf(q);
          if (at < 0) { ev.push({ t:'run', i, from:s.opp[i], at:q, ball:s.side === 1 && s.k === i }); s.opp[i] = q; gone[i] = 1; moved = true; }
          else if (mine && s.side === 0 && s.k === at) {
            gone[i] = 1; moved = true;
            if (gift(s, at) === 'shield' && s.en[s.on[at]] > 0 && acts[at] === 'hold' && shielded < 0) { ev.push({ t:'shield', k:at, i, from:s.opp[i], at:q }); shielded = at; }
            else { s.pos[at] = s.opp[i]; s.opp[i] = q; s.side = 1; s.k = i; lost[at] = 1; ev.push({ t:'robbed', k:at, i, from:s.pos[at], at:q }); }
          }
        }
      }
      for (const i of s.opp.keys()) if (!gone[i]) ev.push({ t:'held', i, from:s.opp[i], at:plan.to[i] });
      if (live && s.side === 1 && plan.act === 'pass') {
        const l = [...line(s.opp[s.k], plan.at), plan.at], wall = l.find(q => s.pos.includes(q));
        if (wall !== undefined) { const i = s.k; s.side = 0; s.k = s.pos.indexOf(wall); ev.push({ t:'stop', k:s.k, i, from:s.opp[i], at:wall, act:'pass' }); }
        else if (s.opp[plan.mate] === plan.at) { ev.push({ t:'theypass', i:s.k, j:plan.mate, from:s.opp[s.k], at:plan.at }); s.k = plan.mate; }
      }
      // The ball has arrived in an open column: a shot in the same play. It is stopped when one of ours stood below it before the play and one of ours stands there after our orders, the same one or another, on whatever square. Whoever comes in this play into an empty column is too late.
      if (plan.then && live && s.side === 1 && s.opp[s.k] === plan.at && !(plan.then.some(q => s0.pos.includes(q)) && plan.then.some(q => s.pos.includes(q)))) { scored = 1; ev.push({ t:'theyshoot', i:s.k, from:plan.at, at:col(plan.at), quick:true }); }
    }
  }
  // 4. Legs, grudges and hearts. Legs come back on the bench only.
  for (const k of L) {
    const id = s.on[k], a = acts[k], what = kinds[k], same = a === calls[k];
    s.ran[id] = went[k];
    s.en[id] = k === shielded ? s.en[id] - 1 : went[k] ? Math.max(0, s.en[id] - cost[what]) : s.en[id];
    if (calls[k].startsWith('pass') && !same && !a.startsWith('pass')) {
      const x = s.on[+calls[k][4]];
      if (x === 1 && s.sore[x] !== id) { s.sore[x] = id; ev.push({ t:'snub', k:+calls[k][4], x:k }); }
    }
    if (!s0.hearts[id] && calls[k] === 'hold' && a === 'hold' && !lost[k]) { s.hearts[id] = 1; ev.push({ t:'heart', k, d:1, why:'calm' }); }
    if (lost[k] && same && s.hearts[id]) { s.hearts[id]--; ev.push({ t:'heart', k, d:-1, why:'lost' }); }
    if (!same && s.hearts[id] > 0) { s.hearts[id]--; ev.push({ t:'heart', k, d:-1, why:'unheard' }); }
    if (scored === 0 && same && (k === scorer || id === s0.assist)) { s.hearts[id] = Math.min(HEARTS, s.hearts[id] + 1); ev.push({ t:'heart', k, d:1, why:'goal' }); }
  }
  s.assist = passer < 0 ? -1 : s.on[passer];
  for (const id of s.bench) { s.en[id] = Math.min(squad[id].max, s.en[id] + 1); s.sore[id] = -1; s.ran[id] = 0; }
  s.turn++;
  s.end = { pos:s.pos.slice(), opp:s.opp.slice(), side:s.side, k:s.k };    // before any new kick-off, for the page
  if (scored >= 0) { s.goals[scored]++; ev.push({ t:'goal', side:scored, i:scored ? s.k : scorer }); }
  if (s.puzzle) {
    const done = s.goals[1] ? false : s.aim === 'ball' ? s.side === 0 : s.aim === 'keep' ? s.turn === s.limit : s.goals[0] > 0;
    s.outcome = done ? 'won' : s.goals[1] || s.turn === s.limit ? 'lost' : '';
  } else {
    if (scored >= 0) kickoff(s, 1 - scored);
    if (s.turn === s.limit) s.outcome = s.goals[0] > s.goals[1] ? 'won' : s.goals[0] < s.goals[1] ? 'lost' : 'drew';
  }
  s.events = ev; s.acts = acts;
  return s;
}
// Who of theirs gets a ball that goes over these squares: the first who stands there, or whose arrow ends there.
function cutter(s, intent, l) {
  const via = i => intent.via?.[i] ?? -1;      // whoever meets one of ours on the first of his two squares does not get to the second
  for (const at of l) { let i = s.opp.indexOf(at); if (i >= 0) return { i, at, walked:false }; if (s.pos.includes(at)) continue; i = intent.to.findIndex((q, j) => q === at && !s.pos.includes(via(j))); if (i < 0) i = s.opp.findIndex((_, j) => via(j) === at); if (i >= 0) return { i, at, walked:true }; }
  return null;
}
const take = (s, { i, at }) => { s.side = 1; s.k = i; s.opp[i] = at; };
const pickOf = (intent, s) => intent.acts.find(a => !a.path.some(q => s.pos.includes(q))) ?? intent.acts[0] ?? { act:'none', at:-1, mate:-1, path:[] };

// ----- what the page calls -----
export function next(s, calls, sub = null) {
  const t = swap(s, sub);
  if (calls.length !== t.on.length || !slots(t).every(k => orders(t, k).includes(calls[k]))) throw Error('Not an order here: ' + calls.join(' '));
  const n = advance(t, calls, council(t));
  n.moves = [...s.moves, { sub, calls:calls.slice() }];
  n.intent = n.outcome ? { to:n.opp.slice(), via:n.opp.map(() => -1), acts:[] } : scheme(n);
  return n;
}
export const play = (s, move) => next(s, move.calls, move.sub);
export const replay = (d, moves) => moves.reduce(play, d.pos ? setPuzzle(d) : start(d));
// The true result of this play. s is not changed.
export function forecast(s, calls, sub = null) {
  const t = swap(s, sub), n = next(s, calls, sub), of = (...k) => n.events.filter(e => k.includes(e.t)), cut = of('cut')[0], id = t.on;
  return { acts:n.acts, asked:slots(t).map(k => { const r = reply(t, k, calls[k]); return { id:id[k], does:r.action, cause:r.cause, remedy:REMEDY[r.cause] ?? '' }; }),
    events:n.events, end:n.end, ball:{ side:n.end.side, k:n.end.k, at:(n.end.side ? n.end.opp : n.end.pos)[n.end.k] },
    goal:n.goals[0] > s.goals[0] ? 0 : n.goals[1] > s.goals[1] ? 1 : -1, goals:n.goals,
    cut:cut ? { k:cut.k, i:cut.i, at:cut.at, walked:cut.walked } : null,
    tackles:[...of('tackle').map(e => ({ side:0, k:e.k, i:e.i, at:e.at })), ...of('robbed').map(e => ({ side:1, k:e.k, i:e.i, at:e.at }))],
    hearts:n.hearts.map((h, i) => h - s.hearts[i]), legs:n.en.map((h, i) => h - s.en[i]), outcome:n.outcome };
}
// One order with the others as they stand. tone: 'no' he refuses, 'good' a goal for us, or we have the ball after not having it, or a pass or step that
// leaves an open shot that he would take in the next play; 'bad' a goal against us, or the ball is lost, or they stand ready to shoot; else 'plain'. why says which.
export function effect(s, calls, k, order, sub = null) {
  const t = swap(s, sub), r = reply(t, k, order), all = calls.slice(); all[k] = order;
  if (r.cause) return { tone:'no', why:r.cause, does:r.action, remedy:REMEDY[r.cause] };
  const n = next(s, all, sub), out = (tone, why) => ({ tone, why, does:order, remedy:'' }), e = { ...n, ...n.end };
  if (n.goals[0] > s.goals[0]) return out('good', 'goal');
  if (n.goals[1] > s.goals[1]) return out('bad', 'goal');
  if (e.side === 1) return s.side === 0 ? out('bad', 'lost') : theyScore(e) ? out('bad', 'danger') : out('plain', '');
  if (s.side === 1) return out('good', 'won');
  // Open only counts when there is a play left and he would take the shot: Kaan does not, right after a step.
  return canScore(e) && !n.outcome && !reply(n, n.k, 'shoot').cause ? out('good', 'open') : out('plain', '');
}

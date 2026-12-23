// Proves the rules: node bots.mjs  (exits non-zero on any failure)
//  1. determinism: the same seed and the same inputs give the same run, event for event; ?lies=0 deals the same game;
//  2. the faces: in every chapter no single memory names anyone, and faces are as far apart as the chapter says;
//  3. the puzzles: exactly one picture of every puzzle lies about the answer; using only what a player knows, every
//     memory of every chapter can be decided in some order the island allows (a closure over all seeds and answers);
//     a puzzle made deliberately wrong is caught;
//  4. coverage: on many seeds, with every island order and every face forced as an answer, a careful bot names all
//     three selves with years to spare; again with a slow, hesitant "human" handicap; every ability is used on some
//     runs; every one of the 256 people and 16 roles turns up as an answer;
//  5. a bot that taps pictures at random, or always the first one, or pays every time, does clearly worse; a blind tap
//     when stuck does not beat paying;
//  6. a bot that opens every lock it meets dies or scores clearly worse than the careful bot;
//  7. a bot that names a face at once is right only at chance (1 in 6) in each chapter, whichever way it picks;
//  8. a bot that does nothing fades;
//  9. the price is felt: a slow first-timer who taps one true photo in every chapter finishes with a thin margin, never
//     loses before the old chapter, and the careful bot uses Rewind on a clear share of runs.
// It also reports spending and puzzle decisions a run, and run length in seconds.
// It drives the same newRun / walkTo / use / step / pickLie / showMe / later / guess / nextChapter the page ticks.
import {
  newRun, step, use, ready, guess, nextChapter, consistent, tileOf, route, hamming, ABILITIES, COST, LOCK_ABILITY,
  LIFE, BURN, SPEED, FACES, WRONG, PICK, SHOW, CHAPTERS, roleId, score, solvePuzzle, liarFor, fits, pickLie, showMe, later, rng,
  ISLANDS, NEAR, previewDims, years, showCost, SHOWS, kindsOf, seedWithRole, rolesOf, dailySeed,
} from './sim.js';
import { ticks, boulderNear, visitMemory } from './visit.js';
import { createHash } from 'node:crypto';
import { CASES, CURVE, planOf, caseSeed, starsOf, solvedRun, NEVER_FROM, PAR, starTargets, proofRoute, cleanRun, nextCase, bookState, referenceYears } from './cases.js';

const t0 = Date.now(), cpu0 = process.cpuUsage();
let failures = 0;
const fail = text => { failures++; console.log('FAIL ' + text); };
const check = (ok, text) => { if (!ok) fail(text); return ok; };
const MAX_TICKS = 60 * 60 * 15;
// Seconds a person is assumed to spend outside the island clock (it does not burn): each puzzle, and the face line-up.
// The "person" is the careful bot thinking 3 s before each choice; the slow bot walks at half speed and thinks 8 s.
const HUMAN = { person: { think: 3, puzzle: 8, lineup: 8 }, slow: { puzzle: 12, lineup: 10 } };

// ---------------------------------------------------------------- driving the sim
// opts.slow: walk at half speed (every other tick stands still); opts.think: seconds of standing still before each choice.
// opts.puzzle: how the bot answers a puzzle (see answer()). opts.want: the memory the bot set out for.
function think(s, opts) {
  if (!opts.think) return;
  const path = s.path; s.path = [];
  ticks(s, Math.round(opts.think * 60));
  s.path = path;
}
// The bot's answer to the open puzzle.
//  careful  tap the lie when what it knows settles it; otherwise pay to be shown, but only for the memory it came for
//           (a memory passed on the way is left for later);
//  guess    like careful, but when stuck it taps one of the pictures that could lie, at random;
//  random   taps a picture at random until it finds the lie;  first  taps the first picture, then the next;
//  buyer    always pays to be shown;  spender  taps the lie when it can, else pays.
function answer(s, opts) {
  const p = s.open, z = p.puzzle, n = z.frags.length, policy = opts.puzzle || 'careful';
  const st = opts.stats;
  if (st) { st.opened++; if (p === opts.want && solvePuzzle(s.faces, s.known, z, s.exposed) < 0) st.stuck++; }
  const r = opts.r || (opts.r = rng(s.seed ^ 0x51ed));
  // opts.blunder: a first-timer taps one true photo in the first puzzle of every chapter, then plays on.
  if (opts.blunder && st && !(st.blunders ??= new Set()).has(s.chapter)) {
    st.blunders.add(s.chapter);
    const t = z.frags.findIndex((_, i) => i !== z.liar && !z.tried[i]);
    if (t >= 0) pickLie(s, t);
    if (s.open !== p || s.status !== 'play') return;
  }
  const tap = order => { for (const i of order) { if (s.open !== p || s.status !== 'play') return; if (!z.tried[i]) pickLie(s, i); } };
  if (policy === 'buyer') { showMe(s); return; }
  if (policy === 'random') { const o = [...Array(n).keys()]; for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } tap(o); return; }
  if (policy === 'first') {
    tap(z.form === 'torn' ? [1, 0] : [0, 1]);
    return;
  }
  const l = solvePuzzle(s.faces, s.known, z, s.exposed);
  if (l >= 0) { pickLie(s, l); return; }
  if (policy === 'spender') { showMe(s); return; }
  if (p !== opts.want) { later(s); return; }
  if (policy === 'guess') {
    // the pictures some face still in the running says lie
    const could = [...new Set(consistent(s.faces, s.known).map(i => liarFor(s.faces[i], z.frags)).filter(i => i >= 0 && !z.tried[i]))];
    while (s.open === p && s.status === 'play') {
      const left = could.filter(i => !z.tried[i]);
      const i = left.length ? left[Math.floor(r() * left.length)] : z.frags.findIndex((_, k) => !z.tried[k]);
      pickLie(s, i);
    }
    return;
  }
  showMe(s);
}
function fetch(s, spot, opts, greedy = false) {
  const policy = { ...opts, want: spot };
  visitMemory(s, spot, { slow: opts.slow, onPuzzle: () => answer(s, policy), onApproach: greedy ? () => greedyUse(s) : undefined });
}
// Uses every ability that opens something the moment it is ready (it does not leap back from the island).
const greedyUse = s => {
  for (const a of ABILITIES) {
    if (s.status !== 'play' || s.open) return false;
    if (a.id === 'leap' && s.spots.find(p => p.lock === 'leap').taken) continue;
    if (a.id === 'leap' && tileOf(s).x === s.landing.x && tileOf(s).y === s.landing.y) continue;
    if (ready(s, a.id)) use(s, a.id);
  }
  return !!s.open;
};

// The careful bot's plan: the next memory to fetch, chosen to keep the expected years spent smallest, counting
// the ability's cost, the walk there and, for a puzzle it could not yet settle, the price of being shown. It knows only
// what a player sees: the faces, the clues won, the pictures of each puzzle it has seen and the kinds each memory shows.
// It names a face only when one face is left. opts.hasty: plans as if every puzzle could be settled.
function walkYears(s, spot) {
  const goal = spot.lock === 'leap' ? s.pad : spot;
  return (route(s, tileOf(s), goal).length + 2) / SPEED * BURN;
}
function plan(s, opts = {}) {
  const open = s.spots.filter(p => !p.taken && !(opts.noRewind && s.chapter === 2 && p.lock === 'rewind'));
  const costs = new Map(open.map(p => {
    const ability = LOCK_ABILITY[p.lock];
    const unlocked = p.lock === 'push' ? !boulderNear(s, p)
      : p.lock === 'leap' ? s.bridge : p.open;
    return [p, (ability && !unlocked ? COST[ability] : 0) + walkYears(s, p)];
  }));
  const memo = new Map();
  function expect(known, left, choices = left) {
    const C = consistent(s.faces, known);
    if (C.length <= 1) return { cost: 0, spot: null };
    const key = known.join(',') + '|' + left.map(p => p.lock).join(',');
    if (memo.has(key)) return memo.get(key);
    let best = { cost: Infinity, spot: null };
    for (const p of choices) {
      if (p.dims.every(d => known[d] !== null)) continue;
      const counts = new Map();
      for (const i of C) { const key = p.dims.map(d => s.faces[i][d]).join(); counts.set(key, (counts.get(key) || 0) + 1); }
      let cost = costs.get(p);
      if (p.puzzle && !opts.hasty && solvePuzzle(s.faces, known, p.puzzle, s.exposed) < 0) cost += showCost(s);
      for (const [key, n] of counts) {
        const k = [...known], vals = key.split(',').map(Number);
        p.dims.forEach((d, j) => { k[d] = vals[j]; });
        cost += n / C.length * expect(k, left.filter(q => q !== p)).cost;
      }
      if (cost < best.cost) best = { cost, spot: p };
    }
    // A case's "never" memories show one kind, so on some branch the faces still in the running may be ones no memory
    // left can tell apart; the planner scores that branch as a guess (its price) rather than an impasse.
    if (best.cost === Infinity && s.plan) best = { cost: WRONG, spot: null };
    if (choices === left) memo.set(key, best);
    return best;
  }
  if (opts.hasty || !s.lies) return expect([...s.known], open).spot;
  const solved = open.filter(p => solvePuzzle(s.faces, s.known, p.puzzle, s.exposed) >= 0);
  // Prefer a deduction first, while planning against all remaining memories.
  return expect([...s.known], open, solved).spot ?? expect([...s.known], open).spot;
}
// Plays every chapter with the same rule, chapter after chapter.
function chapters(s, one) {
  for (;;) {
    one(s);
    if (s.status !== 'named') return s;
    nextChapter(s);
  }
}
function careful(seed, opts = {}) {
  opts = { ...opts, stats: { opened: 0, stuck: 0 } };
  const s = chapters(newRun(seed, opts), s => {
    let guard = 0;
    while (s.status === 'play') {
      think(s, opts);
      const spot = plan(s, opts);
      if (!spot) break;
      fetch(s, spot, opts);
      if (++guard > 20) throw new Error('careful bot looped');
    }
    if (s.status === 'play') { think(s, opts); const C = consistent(s.faces, s.known); guess(s, C[0]); }
  });
  s.bot = opts.stats;
  return s;
}
// Like the careful bot, but names a face as soon as two are left: a coin flip against the cost of one more memory.
function gambler(seed, opts = {}) {
  return chapters(newRun(seed, opts), s => {
    let guard = 0;
    while (s.status === 'play' && consistent(s.faces, s.known).length > 2) {
      const spot = plan(s, opts);
      if (!spot) break;
      fetch(s, spot, opts);
      if (++guard > 20) throw new Error('gambler looped');
    }
    if (s.status === 'play') guess(s, consistent(s.faces, s.known)[0]);
  });
}
// Opens every lock it meets: fetches every memory, nearest first, and uses any ability the moment it is ready.
function spender(seed, opts = {}) {
  opts = { ...opts, puzzle: 'spender' };
  return chapters(newRun(seed, opts), s => {
    let guard = 0;
    while (s.status === 'play') {
      const left = s.spots.filter(p => !p.taken);
      if (!left.length) break;
      left.sort((a, b) => walkYears(s, a) - walkYears(s, b));
      fetch(s, left[0], opts, true);
      if (s.open) answer(s, opts);
      greedyUse(s);
      if (s.open) answer(s, opts);
      if (++guard > 40) throw new Error('spender looped');
    }
    if (s.status === 'play') guess(s, consistent(s.faces, s.known)[0]);
  });
}
// Guesses at once, by one of three rules that look only at the faces.
const typical = (faces, i) => faces.reduce((n, f, j) => n + (j === i ? 0 : 4 - hamming(f, faces[i])), 0);
const QUICK = {
  'first face': () => 0,
  'most typical face': faces => faces.map((_, i) => i).sort((a, b) => typical(faces, b) - typical(faces, a) || a - b)[0],
  'least typical face': faces => faces.map((_, i) => i).sort((a, b) => typical(faces, a) - typical(faces, b) || a - b)[0],
};
function quick(seed, rule) {
  // The same-deal check covers building without puzzles, which this bot never opens.
  return chapters(newRun(seed, { lies: false }), s => {
    s.lies = true;
    guess(s, QUICK[rule](s.faces));
    s.lies = false;
  });
}
// Takes the free memory by the start (when the chapter has one), then guesses among the faces that fit.
function peek(seed) {
  return chapters(newRun(seed), s => {
    const free = s.spots.find(p => p.lock === 'free');
    if (free) fetch(s, free, {});
    if (s.status === 'play') guess(s, consistent(s.faces, s.known)[0]);
  });
}
function idle(seed) { const s = newRun(seed); let n = 0; while (s.status === 'play' && n++ < MAX_TICKS * 2) step(s); return s; }

// ---------------------------------------------------------------- 0. the classic deal is frozen
// The classic life (Daily, ?seed=, a continued run) deals exactly what it dealt before the case book: islands, faces,
// answers and every photograph, for 300 seeds with and without lies. A case's own options draw from streams of their own.
function classicDeal(newRunFn, nextChapterFn) {
  const h = createHash('sha256');
  for (let seed = 1; seed <= 300; seed++) for (const lies of [true, false]) {
    const s = newRunFn(seed, { lies });
    for (let k = 0; k < CHAPTERS.length; k++) {
      if (k) { s.status = 'named'; nextChapterFn(s); }
      h.update(JSON.stringify([s.order, s.island, s.flip, s.faces, s.answer, s.grid, s.spots]));
    }
  }
  return h.digest('hex').slice(0, 16);
}
const CLASSIC_DEAL = '9306ec98fdbffaa8';
const dealt = classicDeal(newRun, nextChapter);
check(dealt === CLASSIC_DEAL, `the classic deal is unchanged (hash ${dealt}, frozen ${CLASSIC_DEAL})`);

// ---------------------------------------------------------------- 1. determinism
const snapshot = s => JSON.stringify({ ...s, dark: [...s.dark], lit: [...s.lit], bot: undefined });
// Every ordered choice of three different islands; the coverage runs walk through them so every island plays every chapter.
const ORDERS = [];
for (let a = 0; a < ISLANDS.length; a++) for (let b = 0; b < ISLANDS.length; b++) for (let c = 0; c < ISLANDS.length; c++) {
  if (a !== b && b !== c && a !== c) ORDERS.push([a, b, c]);
}
const orderFor = seed => ORDERS[(seed * 37) % ORDERS.length];
{
  const a = careful(4242), b = careful(4242);
  check(snapshot(a) === snapshot(b), 'careful bot run is deterministic (state and event log)');
  const c = spender(77), d = spender(77);
  check(snapshot(c) === snapshot(d), 'spender bot run is deterministic');
  check(snapshot(newRun(9)) === snapshot(newRun(9)), 'newRun is deterministic');
  check(snapshot(newRun(9)) !== snapshot(newRun(10)), 'different seeds differ');
  // ?lies=0: the same islands, faces, answers and locks as with lies, only the memories have no puzzles.
  let same = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const x = newRun(seed), y = newRun(seed, { lies: false });
    for (let k = 0; k < 3; k++) {
      if (k) { x.status = y.status = 'named'; nextChapter(x); nextChapter(y); }
      if (JSON.stringify([x.faces, x.answer, x.island, x.flip, x.spots.map(p => [p.x, p.y, p.lock])]) === JSON.stringify([y.faces, y.answer, y.island, y.flip, y.spots.map(p => [p.x, p.y, p.lock])])
        && y.spots.every(p => !p.puzzle)) same++;
    }
  }
  check(same === 900, `with and without lies a seed deals the same faces, answer and island (${same}/900 chapters)`);
}

// ---------------------------------------------------------------- 1b. the islands
// A proof for every island, both ways round, as each chapter deals it (the child has no mirror, the old one no free
// memory): on foot from the start you reach the free memory, the dark memory, the mirror, the shore stone and a tile
// beside the cracked rock, but not the memory behind the rock nor the one on the island. Breaking the rock opens the
// first; the island is closed water all round, reached by the leap stone, and the raised stones join it to the shore.
function islandProblems(rows) {
  const h = rows.length, w = rows[0].length, out = [];
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? '#' : rows[y][x]);
  const find = c => { const all = []; rows.forEach((r, y) => [...r].forEach((v, x) => { if (v === c) all.push({ x, y }); })); return all; };
  if (rows.some(r => r.length !== 7) || h !== 16) out.push('not 7 x 16');
  if (rows.some((r, y) => r[0] !== '#' || r[6] !== '#' || ((y === 0 || y === h - 1) && r !== '#######'))) out.push('no wall all round');
  const one = {};
  for (const c of 'SPBLj>D') { const f = find(c); if (f.length !== 1) out.push(`${f.length} of ${c}`); one[c] = f[0]; }
  for (const c of 'FM') { const f = find(c); if (f.length > 1) out.push(`${f.length} of ${c}`); one[c] = f[0]; }
  if (!find('=').length) out.push('no stones under water');
  if (out.length) return out;
  const walk = (from, open) => {
    const seen = new Set([from.x + ',' + from.y]), q = [from];
    for (let k = 0; k < q.length; k++) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = q[k].x + dx, y = q[k].y + dy, c = at(x, y), key = x + ',' + y;
      if (seen.has(key) || c === '#' || c === '~' || (c === 'B' && !open.rock) || (c === '=' && !open.stones)) continue;
      seen.add(key); q.push({ x, y });
    }
    return seen;
  };
  const has = (set, p) => p && set.has(p.x + ',' + p.y);
  const foot = walk(one.S, {}), rock = walk(one.S, { rock: true }), stones = walk(one.S, { stones: true }), isle = walk(one.j, {});
  for (const c of 'FDM>') if (one[c] && !has(foot, one[c])) out.push(`${c} not reached on foot`);
  for (const c of 'PLj') if (has(foot, one[c])) out.push(`${c} reached on foot`);
  if (Math.abs(one.B.x - one.P.x) + Math.abs(one.B.y - one.P.y) !== 1) out.push('the rock is not beside its memory');
  if (![...foot].some(k => { const [x, y] = k.split(',').map(Number); return Math.hypot(x - one.B.x, y - one.B.y) <= NEAR; })) out.push('no tile near the rock');
  if (!has(rock, one.P) || has(rock, one.L)) out.push('breaking the rock does not open just its memory');
  if (!has(isle, one.L) || [...isle].some(k => foot.has(k))) out.push('the island is not closed');
  if (!has(stones, one.L)) out.push('the raised stones do not reach the island');
  const dark = find(',');
  if (!dark.some(p => Math.max(Math.abs(p.x - one.D.x), Math.abs(p.y - one.D.y)) === 1)) out.push('the dark memory has no dark ground');
  return out;
}
{
  let proven = 0;
  const bad = [];
  ISLANDS.forEach((rows, i) => {
    for (const flip of [false, true]) for (const ch of CHAPTERS) {
      const dealt = rows.map(r => (flip ? [...r].reverse().join('') : r).replaceAll(ch.drop || '@', '.'));
      const problems = islandProblems(dealt);
      if (problems.length) bad.push(`island ${i + 1}${flip ? ' mirrored' : ''} ${ch.name}: ${problems.join('; ')}`);
      else proven++;
    }
  });
  check(bad.length === 0 && ISLANDS.length >= 6, `every island is proven as each chapter deals it, both ways round (${proven} of ${ISLANDS.length * 6}; ${bad.join(' | ') || 'none bad'})`);
  // The proof must catch a broken island: a gap in the rock pocket, a land bridge to the island.
  const broken = [ISLANDS[0].map((r, y) => y === 6 ? '#P...M#' : r), ISLANDS[0].map((r, y) => y === 1 ? '#Lj.,D#' : r)];
  check(broken.every(rows => islandProblems(rows).length > 0), 'the island proof catches a memory reached without its ability');
  // Two lives in a row: how often a chapter is dealt the very island (same shape, same way round) the last life had there,
  // and how often a life uses the same three shapes as the last one.
  let sameChapter = 0, sameSet = 0;
  const dealOf = seed => { const s = newRun(seed, { lies: false }), out = [];
    for (let k = 0; k < 3; k++) { if (k) { s.status = 'named'; nextChapter(s); } out.push(`${s.island}${s.flip}`); } return { out, set: [...s.order].sort().join() }; };
  let prev = dealOf(1);
  for (let seed = 2; seed <= 3001; seed++) {
    const next = dealOf(seed);
    sameChapter += next.out.filter((x, k) => x === prev.out[k]).length;
    if (next.set === prev.set) sameSet++;
    prev = next;
  }
  const chapterRate = sameChapter / 9000, setRate = sameSet / 3000;
  check(chapterRate < 0.1 && setRate < 0.1, `two lives in a row: a chapter on the same island ${(100 * chapterRate).toFixed(1)}% (under 10%), the same three islands ${(100 * setRate).toFixed(1)}% (under 10%)`);
  console.log(`islands: ${ISLANDS.length}; two lives in a row share a chapter's island ${(100 * chapterRate).toFixed(1)}% of chapters, all three shapes ${(100 * setRate).toFixed(1)}% of lives`);
}

// ---------------------------------------------------------------- 2. the faces
{
  let bad = 0;
  for (let seed = 1; seed <= 1000; seed++) {
    const s = newRun(seed);
    for (let k = 0; k < CHAPTERS.length; k++) {
      if (k) { s.status = 'named'; nextChapter(s); }
      const { faces } = s;
      for (let a = 0; a < FACES; a++) {
        for (let d = 0; d < 4; d++) if (faces.filter(f => f[d] === faces[a][d]).length < 2) bad++;
        for (let b = a + 1; b < FACES; b++) if (hamming(faces[a], faces[b]) < CHAPTERS[k].apart) bad++;
      }
      // every kind can be found
      const dims = new Set(s.spots.flatMap(p => p.dims));
      if (dims.size !== 4) bad++;
    }
  }
  check(bad === 0, `face rules hold in every chapter on 1000 seeds (${bad} breaks)`);
}

// Regression: a wrong name still leaves a reason to save years.
{
  for (const [lies, cost] of [[true, WRONG], [false, 15]]) {
    const one = newRun(7, { lies });
    guess(one, (one.answer + 1) % FACES);
    check(one.life === LIFE - cost, `a wrong name costs ${cost} years with puzzles ${lies ? 'on' : 'off'}`);
  }
  const s = newRun(7);
  guess(s, s.answer); nextChapter(s);
  guess(s, (s.answer + 1) % FACES); nextChapter(s);
  guess(s, s.answer);
  check(s.status === 'mistaken' && s.score > 200, 'two right names keep a share of the years bonus');
  const before = s.score;
  s.life -= 1;
  check(score(s) < before, 'saving a year increases score after a wrong name');
}
for (const legacy of [false, true]) {
  const s = newRun(7);
  if (legacy) delete s.last; // pre-case-book checkpoints
  for (let k = 0; k < CHAPTERS.length; k++) {
    s.known = [...s.faces[s.answer]];
    guess(s, s.answer);
    if (k < CHAPTERS.length - 1) {
      check(s.score === 100 * (k + 1), `chapter ${k + 1} keeps its earned score`);
      nextChapter(s);
    }
  }
  check(s.score === 1650 && starsOf(s) === 3, `a ${legacy ? 'legacy' : 'current'} run earns its final bonus and stars`);
}
{
  const s = newRun(7, { plan: planOf(1) });
  s.known = [...s.faces[s.answer]];
  guess(s, s.answer);
  for (const [life, stars] of [[20, 1], [20.01, 2], [21, 2], [33, 2], [33.75, 3], [34, 3]]) {
    s.life = life;
    check(starsOf(s) === stars, `case 1 awards ${stars} stars when the candle shows ${Math.ceil(life)} years`);
  }
}
// Regression: all four kinds have a route that does not require Rewind in the old chapter.
{
  let missing = 0;
  for (let seed = 1; seed <= 1000; seed++) {
    const s = newRun(seed); s.status = 'named'; nextChapter(s); s.status = 'named'; nextChapter(s);
    if (new Set(s.spots.filter(p => p.lock !== 'rewind').flatMap(p => p.dims)).size !== 4) missing++;
  }
  check(missing === 0, `old chapter covers all four kinds without Rewind (${missing} missing)`);
}

// ---------------------------------------------------------------- 3. the puzzles
// The closure: start from nothing known; settle every puzzle that what is known decides; learn its kinds; repeat. Every
// lock can be reached from the start with its ability, so any order is one the island allows. Knowledge only grows,
// so if the closure settles every memory, a careful player can settle each one in that order.
function closure(s) {
  const a = s.faces[s.answer], known = [null, null, null, null], left = new Set(s.spots);
  const exposed = [];
  let rounds = 0;
  while (left.size) {
    const now = [...left].filter(p => solvePuzzle(s.faces, known, p.puzzle, exposed) === p.puzzle.liar);
    if (!now.length) return { ok: false, rounds, left: [...left].map(p => p.lock) };
    rounds++;
    for (const p of now) {
      left.delete(p);
      for (const d of p.dims) known[d] = a[d];
      const seal = p.puzzle.frags[p.puzzle.liar].seal;
      if (seal !== undefined) exposed.push(seal);
    }
  }
  return { ok: consistent(s.faces, known).length === 1, rounds };
}
const FORM_NAMES = { lie: 'compare pictures', torn: 'match the tear', signed: 'compare seals' };
const puzzleRows = {}, chainRows = CHAPTERS.map(() => ({})), needsRows = CHAPTERS.map(() => ({ n: 0, some: 0 }));
{
  let liarBad = 0, stuck = 0, chapters = 0, wrongWay = 0, formBad = 0, repeatBad = 0;
  const chapterForms = [['lie'], ['lie', 'torn'], ['lie', 'torn', 'signed']];
  for (let seed = 1; seed <= 400; seed++) for (let ans = 0; ans < FACES; ans++) {
    const s = newRun(seed, { answers: [ans, (ans + 1) % FACES, (ans + 3) % FACES] });
    for (let k = 0; k < CHAPTERS.length; k++) {
      if (k) { s.status = 'named'; nextChapter(s); }
      chapters++;
      const a = s.faces[s.answer], none = [null, null, null, null];
      for (const p of s.spots) {
        const z = p.puzzle, lies = z.frags.map(f => !fits(a, f));
        if (lies.filter(Boolean).length !== 1 || !lies[z.liar]) liarBad++;
        // a settled puzzle is always settled the right way (solveLie never names a true picture)
        const l = solvePuzzle(s.faces, none, z);
        if (l >= 0 && l !== z.liar) wrongWay++;
        const row = puzzleRows[`${CHAPTERS[k].name} ${p.lock}`] ??= { form: z.form, pictures: z.frags.length, n: 0, cold: 0 };
        row.n++; if (l === z.liar) row.cold++;
      }
      const forms = new Set(s.spots.map(p => p.puzzle.form));
      if (forms.size !== chapterForms[k].length || !chapterForms[k].every(form => forms.has(form))) formBad++;

      const lock = id => s.spots.find(p => p.lock === id).puzzle;
      if (k > 0) {
        const entry = lock(k === 1 ? 'free' : 'push');
        const parent = lock(k === 1 ? 'push' : 'leap');
        const dependent = lock('dark');
        const from = (known, puzzle) => solvePuzzle(s.faces, known, puzzle);
        const k0 = none.map((v, d) => entry.dims.includes(d) ? a[d] : v);
        const k1 = k0.map((v, d) => parent.dims.includes(d) ? a[d] : v);
        needsRows[k].n++;
        if (from(none, entry) === entry.liar && from(k0, parent) === parent.liar
            && from(none, dependent) === -1 && from(k0, dependent) === -1
            && from(k1, dependent) === dependent.liar
            && dependent.dims.some(d => k1[d] === null)) needsRows[k].some++;
        if (k === 2) {
          const seal = parent.frags[parent.liar].seal;
          if (seal === undefined || dependent.frags[dependent.liar].seal !== seal
              || parent.frags[1 - parent.liar].seal === dependent.frags[1 - dependent.liar].seal
              || from(k0, dependent) !== -1 || solvePuzzle(s.faces, k0, dependent, [seal]) !== dependent.liar) repeatBad++;
        }
      }
      const c = closure(s);
      if (!c.ok) stuck++;
      chainRows[k][c.rounds] = (chainRows[k][c.rounds] || 0) + 1;
    }
  }
  check(liarBad === 0, `exactly one picture of every puzzle lies about the answer (${liarBad} breaks)`);
  check(wrongWay === 0, `a puzzle settled from the faces is settled the right way (${wrongWay} breaks)`);
  check(stuck === 0, `every memory of every chapter can be decided without paying, 400 seeds x 6 answers (${stuck}/${chapters} chapters stuck)`);
  check(formBad === 0, `one new form per chapter (${formBad} breaks)`);
  check(repeatBad === 0, `the same false seal decides the second signed puzzle (${repeatBad} breaks)`);
  check(needsRows.slice(1).every(row => row.n === 2400 && row.some === row.n), 'every later chapter has an entry → parent → dependent chain');
  // Mutation: make the lie of one puzzle fit a face still in the running alongside the answer's; the closure must notice.
  let caught = 0, tried = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const s = newRun(seed);
    const p = s.spots.find(q => q.lock === 'free');
    const z = p.puzzle, lie = z.frags[z.liar], other = s.faces.find((f, i) => i !== s.answer && !fits(f, lie) && f.some((v, d) => v !== s.faces[s.answer][d] && lie.dims.includes(d)));
    if (!other) continue;
    tried++;
    lie.vals = lie.dims.map(d => other[d]); // now the "lie" is a true picture of another face
    const c = closure(s);
    if (!c.ok || solvePuzzle(s.faces, [null, null, null, null], z) !== z.liar) caught++;
  }
  check(tried > 100 && caught === tried, `a free-memory lie that fits another face is caught (${caught}/${tried})`);
}

// The first memory of each chapter (free; Push for the old one) asks for one small deduction: every value its lie shows is
// on some face, only the pair is on none. It is still settled from the portraits alone, never names anyone by itself, and
// a bot that takes it and then guesses among the faces that fit is right less often chapter by chapter.
{
  const ramp = CHAPTERS.map(() => ({ n: 0, right: 0, deduce: 0, cold: 0, named: 0 }));
  for (let seed = 1; seed <= 3000; seed++) {
    const s = newRun(seed);
    for (let k = 0; k < CHAPTERS.length; k++) {
      if (k) { s.status = 'named'; nextChapter(s); }
      const z = s.spots.find(p => p.lock === (k === 2 ? 'push' : 'free')).puzzle, lie = z.frags[z.liar], a = s.faces[s.answer];
      const known = [null, null, null, null]; for (const d of z.dims) known[d] = a[d];
      const fit = consistent(s.faces, known), row = ramp[k];
      row.n++; row.right += 1 / fit.length; // a uniform guess among the faces that fit
      if (fit.length < 2) row.named++;
      if (solvePuzzle(s.faces, [null, null, null, null], z) === z.liar) row.cold++;
      if (lie.dims.every((d, i) => s.faces.some(f => f[d] === lie.vals[i]))) row.deduce++;
    }
  }
  const pct = (x, n) => (100 * x / n).toFixed(1);
  check(ramp.every(r => r.cold === r.n && r.named === 0), `the first memory is always settled from the portraits and never names anyone (${ramp.map(r => `${r.cold - r.named}/${r.n}`).join(', ')})`);
  check(ramp.every(r => r.deduce >= 0.88 * r.n), `the first memory's lie shows only values some face has, so finding it takes a deduction (${ramp.map(r => pct(r.deduce, r.n) + '%').join(', ')}; at least 88%)`);
  const rates = ramp.map(r => 100 * r.right / r.n);
  check(rates[0] > rates[1] + 1 && rates[1] > rates[2] + 1, `after the first memory a guess among the faces that fit gets harder chapter by chapter (${rates.map(x => x.toFixed(1) + '%').join(' > ')}, by more than 1 point each)`);
  console.log(`first memory: needs a deduction in ${ramp.map((r, k) => `${CHAPTERS[k].name} ${pct(r.deduce, r.n)}%`).join(', ')}; then a guess among the faces that fit is right ${ramp.map((r, k) => `${CHAPTERS[k].name} ${rates[k].toFixed(1)}%`).join(', ')}`);
}

// Exercise the actual walks and abilities in dependency order on every island order. Each
// chapter starts with a full candle here, so visiting every lock is independent of run budget.
let reached = 0, routeRuns = 0;
const routeOrders = ISLANDS.flatMap((_, t) => [0, 1, 2].map(k => { const o = [t, (t + 1) % ISLANDS.length, (t + 2) % ISLANDS.length]; [o[0], o[k]] = [o[k], o[0]]; return o; }));
for (const [i, order] of [...routeOrders, ...routeOrders].entries()) {
  routeRuns++;
  const s = newRun(i + 1, { order });
  const orders = [
    ['free', 'push', 'leap', 'dark'],
    ['free', 'push', 'dark', 'leap', 'rewind'],
    ['push', 'leap', 'dark', 'rewind'],
  ];
  for (const [k, locks] of orders.entries()) {
    for (const lock of locks) {
      const p = s.spots.find(spot => spot.lock === lock);
      fetch(s, p, {});
      if (p.taken) reached++;
    }
    check(s.puzzles.shown === 0 && s.puzzles.wrong === 0, `order ${order}, chapter ${k}: every reached memory solved by deduction`);
    guess(s, consistent(s.faces, s.known)[0]);
    s.life = LIFE;
    if (k < 2) nextChapter(s);
  }
}
check(reached === routeRuns * 13, `actual ability routes reach every memory, every island in every chapter, two seeds each (${reached} of ${routeRuns * 13})`);

// A life is three different people: a chapter's answer never has the role of an earlier chapter's answer while one of
// its faces has a new role. The answer stays a function of the seed alone, spread evenly over the six places.
let repeats = 0, couldDiffer = 0, keptByRole = 0, rolePicks = 0;
const place = [0, 0, 0, 0, 0, 0];
for (let seed = 1; seed <= 3000; seed++) {
  const s = newRun(seed), roles = [];
  for (let k = 0; k < CHAPTERS.length; k++) {
    const role = roleId(s.faces[s.answer]), fresh = s.faces.map((f, i) => i).filter(i => !roles.includes(roleId(s.faces[i])));
    if (fresh.length) { couldDiffer++; if (roles.includes(role)) repeats++; }
    if (k) { rolePicks++; if (fresh.length && fresh.length < FACES && fresh.includes(s.answer)) keptByRole += 1 / fresh.length; else keptByRole += 1 / FACES; }
    place[s.answer]++;
    roles.push(role);
    if (k < 2) { s.status = 'named'; nextChapter(s); }
  }
}
check(repeats === 0, `no chapter repeats an earlier answer's role when it can differ (${repeats} of ${couldDiffer})`);
check(place.every(n => Math.abs(n / 9000 - 1 / FACES) < 0.02), `answers spread over the six places (${place.join(', ')})`);
const roleGuess = keptByRole / rolePicks;
// The old chapter has no free memory, so its Leap and dark memories opened first can nearly never be settled: the page
// shows the missing-clue cue there (finding of the 2026-11-24 audit). Push, the entry lock, can always be settled.
let oldStuck = 0, oldOpened = 0, pushStuck = 0;
for (let seed = 1; seed <= 600; seed++) {
  const s = newRun(seed); for (let k = 0; k < 2; k++) { s.status = 'named'; nextChapter(s); }
  for (const lock of ['leap', 'dark']) { oldOpened++; if (solvePuzzle(s.faces, s.known, s.spots.find(p => p.lock === lock).puzzle, []) < 0) oldStuck++; }
  if (solvePuzzle(s.faces, s.known, s.spots.find(p => p.lock === 'push').puzzle, []) < 0) pushStuck++;
}
check(oldStuck > 0.9 * oldOpened && pushStuck === 0, `old chapter: Leap and dark opened first mostly cannot be settled (${oldStuck}/${oldOpened}), Push always can (${pushStuck} stuck)`);
console.log(`old chapter, opened before anything else: Leap or dark cannot be settled ${oldStuck}/${oldOpened}, Push ${pushStuck}/600`);

// ---------------------------------------------------------------- 4. coverage: every face as an answer, every order
const SEEDS = 180;
const stats = (list, f) => { const v = list.map(f); return { min: Math.min(...v), mean: v.reduce((a, b) => a + b, 0) / v.length, max: Math.max(...v) }; };
const runs = [], slow = [], spend = [], noRewind = [], person = [];
for (let seed = 1; seed <= SEEDS; seed++) {
  const order = orderFor(seed);
  for (let a = 0; a < FACES; a++) {
    const answers = [a, (a + 2) % FACES, (a + 4) % FACES];
    runs.push(careful(seed, { order, answers }));
    if (a % 2 === 0) noRewind.push(careful(seed, { order, answers, noRewind: true }));
    if (a % 2 === 1) slow.push(careful(seed, { order, answers, slow: true, think: 8 }));
    if (a === 3) person.push(careful(seed, { order, answers, think: HUMAN.person.think }));
  }
  spend.push(spender(seed, { order }));
}
check(noRewind.every(s => s.status === 'remembered'), `bot without old-chapter Rewind names all three selves (${noRewind.filter(s => s.status === 'remembered').length}/${noRewind.length})`);
const won = runs.filter(s => s.status === 'remembered').length, slowWon = slow.filter(s => s.status === 'remembered').length;
check(won === runs.length, `careful bot names all three selves on every run (${won}/${runs.length})`);
check(slowWon === slow.length, `slow, hesitant careful bot names all three selves on every run (${slowWon}/${slow.length})`);
const lieOf = (c, key) => (c.lies ? c.lies[key] : 0);
const rows = CHAPTERS.map((ch, k) => {
  const c = runs.map(s => s.chapters[k]), w = slow.map(s => s.chapters[k]), sp = spend.map(s => s.chapters[k]).filter(Boolean);
  const y = stats(c, x => x.yearsSpent);
  return {
    chapter: ch.name,
    'careful: years spent min/mean/max': `${y.min.toFixed(0)} / ${y.mean.toFixed(0)} / ${y.max.toFixed(0)}`,
    'careful: ability uses': stats(c, x => x.uses).mean.toFixed(2),
    'careful: puzzles won': stats(c, x => x.found).mean.toFixed(2),
    'careful: paid to be shown': stats(c, x => lieOf(x, 'shown')).mean.toFixed(2),
    'slow: seconds': stats(w, x => x.seconds).mean.toFixed(0),
    'spender: reached': `${(100 * sp.length / spend.length).toFixed(0)}%`,
    'spender: years spent': sp.length ? stats(sp, x => x.yearsSpent).mean.toFixed(0) : '-',
  };
});
const carefulMin = Math.min(...runs.map(s => s.life)), slowMin = Math.min(...slow.map(s => s.life));
check(carefulMin > 10, `careful bot always ends with more than 10 years (min ${carefulMin.toFixed(1)})`);
check(slowMin > 0, `slow careful bot always ends with some years (min ${slowMin.toFixed(1)})`);
// Run length in decisions: abilities used (spending), puzzles answered.
const uses = s => s.chapters.reduce((n, c) => n + c.uses, 0);
const puzzlesOf = s => s.puzzles.found + s.puzzles.shown;
const hist = {}, phist = {};
for (const s of runs) { hist[uses(s)] = (hist[uses(s)] || 0) + 1; phist[puzzlesOf(s)] = (phist[puzzlesOf(s)] || 0) + 1; }
const usesMean = stats(runs, uses).mean, puzzlesMean = stats(runs, puzzlesOf).mean;
check(usesMean >= 4 && usesMean <= 6, `careful bot makes 4 to 6 spending decisions a run on average (${usesMean.toFixed(2)})`);
check(puzzlesMean >= 5, `careful bot answers at least 5 puzzles a run on average (${puzzlesMean.toFixed(2)})`);
const shownShare = stats(runs, s => s.puzzles.shown).mean;
check(shownShare < 0.5, `careful bot pays to be shown less than once in two runs (${shownShare.toFixed(2)} a run)`);
check(runs.every(s => s.puzzles.wrong === 0), 'careful bot never taps a true picture');
// Seconds: the island clock, plus the assumed seconds a person spends on puzzles and line-ups (the clock stops there).
const human = (s, h) => s.t / 60 + puzzlesOf(s) * h.puzzle + s.chapters.length * h.lineup;
const slowSeconds = stats(slow, s => s.t / 60), slowHuman = stats(slow, s => human(s, HUMAN.slow)), carefulHuman = stats(person, s => human(s, HUMAN.person));
check(person.every(s => s.status === 'remembered'), `the careful "person" (3 s of thought before each choice) names all three on every run`);
// Target 2 to 4 minutes. The person estimate rests on assumed seconds, so the check brackets it: the careful person at
// about 2 minutes or more, the slow hesitant bot at 4 minutes or less.
check(carefulHuman.mean >= 100 && slowHuman.mean <= 240, `a careful person's run is about 2 to 4 minutes, slow bot ${slowHuman.mean.toFixed(0)} s (bot clock with ${HUMAN.person.think} s of thought a choice, + ${HUMAN.person.puzzle} s a puzzle + ${HUMAN.person.lineup} s a line-up: ${carefulHuman.mean.toFixed(0)} s)`);
check(slowSeconds.mean >= 90 && slowSeconds.mean <= 240, `slow careful run lasts 90 to 240 s of island clock on average (${slowSeconds.mean.toFixed(0)})`);
// Every ability is needed somewhere.
const usage = Object.fromEntries(ABILITIES.map(a => [a.id, runs.filter(s => s.used[a.id] > 0).length / runs.length]));
for (const a of ABILITIES) check(usage[a.id] > 0.05, `careful bot uses ${a.name} on more than 5% of runs (${(100 * usage[a.id]).toFixed(0)}%)`);
// How often the careful bot came to a memory it could not settle yet (it then pays, or leaves one it passed for later).
const stuckRate = stats(runs, s => s.bot.stuck).mean;
// Every person and role turns up as an answer in every chapter on unforced seeds.
for (let k = 0; k < CHAPTERS.length; k++) {
  const people = new Set(), roles = new Set();
  for (let seed = 1; seed <= 6000; seed++) {
    const s = newRun(seed, { lies: false });
    for (let j = 1; j <= k; j++) { s.status = 'named'; nextChapter(s); }
    const f = s.faces[s.answer]; people.add(f.join('')); roles.add(roleId(f));
  }
  check(people.size === 256 && roles.size === 16, `${CHAPTERS[k].name}: all 256 people and 16 roles are answers on seeds 1 to 6000 (${people.size}, ${roles.size})`);
}

// ---------------------------------------------------------------- 5. puzzle tappers
const carefulScore = stats(runs, s => s.score).mean;
const tapperRows = {};
const tappers = { random: 'taps at random', first: 'always taps the first picture', buyer: 'always pays to be shown' };
for (const [policy, label] of Object.entries(tappers)) {
  const list = [];
  for (let seed = 1; seed <= SEEDS; seed += 2) for (let a = 0; a < FACES; a += 2) list.push(careful(seed, { order: orderFor(seed), answers: [a, (a + 2) % FACES, (a + 4) % FACES], puzzle: policy }));
  const sc = stats(list, s => s.score).mean;
  tapperRows[label] = {
    score: sc.toFixed(0), 'careful score': carefulScore.toFixed(0),
    'remembered': `${(100 * list.filter(s => s.status === 'remembered').length / list.length).toFixed(0)}%`,
    'faded': `${(100 * list.filter(s => s.status === 'faded').length / list.length).toFixed(0)}%`,
    'wrong taps a run': stats(list, s => s.puzzles.wrong).mean.toFixed(2),
    'years on puzzles a run': stats(list, s => s.puzzles.years).mean.toFixed(0),
    'taps that hit the lie': policy === 'buyer' ? '-' : `${(100 * stats(list, s => s.puzzles.found / Math.max(1, s.puzzles.found + s.puzzles.wrong)).mean).toFixed(0)}%`,
  };
  check(sc < carefulScore * 0.8, `a bot that ${label} scores clearly worse (${sc.toFixed(0)} against ${carefulScore.toFixed(0)})`);
}
// Stuck at a memory it cannot settle yet: tap one of the pictures that could lie, or pay. A hasty bot (plans as if every
// puzzle could be settled) meets this often; paying must do at least as well as a blind tap.
const hasty = { buy: [], guess: [] };
for (let seed = 1; seed <= SEEDS; seed++) for (let a = 0; a < FACES; a += 2) {
  const o = { order: orderFor(seed), answers: [a, (a + 2) % FACES, (a + 4) % FACES], hasty: true };
  hasty.buy.push(careful(seed, { ...o, puzzle: 'careful' }));
  hasty.guess.push(careful(seed, { ...o, puzzle: 'guess' }));
}
const hb = stats(hasty.buy, s => s.life).mean, hg = stats(hasty.guess, s => s.life).mean;
const hbs = stats(hasty.buy, s => s.score).mean, hgs = stats(hasty.guess, s => s.score).mean;
check(hb >= hg, `when stuck, paying ${SHOW} leaves at least as many years as a blind tap (pay ${hb.toFixed(1)}, tap ${hg.toFixed(1)} years left)`);

// ---------------------------------------------------------------- 6. the spender
const spendScore = stats(spend, s => s.score).mean;
const spendFaded = spend.filter(s => s.status === 'faded').length / spend.length;
check(spendFaded > 0.5 || spendScore < carefulScore * 0.6, `the spender dies or scores clearly worse (faded ${(100 * spendFaded).toFixed(0)}%, score ${spendScore.toFixed(0)} against ${carefulScore.toFixed(0)})`);

// A wrong name costs years and the chapter; guessing between the last two must not beat paying for one more memory.
const gamble = [];
for (let seed = 1; seed <= SEEDS; seed++) for (let a = 0; a < FACES; a++) gamble.push(gambler(seed, { order: orderFor(seed), answers: [a, (a + 2) % FACES, (a + 4) % FACES] }));
const gambleScore = stats(gamble, s => s.score).mean;
const gambleAll = gamble.filter(s => s.status === 'remembered').length / gamble.length;
check(gambleScore < carefulScore * 0.8 && gambleAll < 0.5, `guessing between the last two scores worse than paying and names all three less than half the time (${gambleScore.toFixed(0)} against ${carefulScore.toFixed(0)}, ${(100 * gambleAll).toFixed(0)}%)`);

// ---------------------------------------------------------------- 7. guessing at once
const N = 4000, quickRows = {}, quickScore = {}, quickOutcome = {};
for (const rule of Object.keys(QUICK)) {
  let right = 0, named = 0, sc = 0;
  const out = {};
  for (let seed = 1; seed <= N; seed++) {
    const s = quick(seed, rule);
    for (const c of s.chapters) { named++; if (c.right) right++; }
    sc += s.score; out[s.status] = (out[s.status] || 0) + 1;
  }
  const p = right / named, se = Math.sqrt((1 / FACES) * (1 - 1 / FACES) / named);
  quickRows[rule] = p; quickScore[rule] = sc / N; quickOutcome[rule] = out;
  check(Math.abs(p - 1 / FACES) < 3 * se, `guess at once by "${rule}": ${(100 * p).toFixed(1)}% of names right, within 3 standard errors of ${(100 / FACES).toFixed(1)}%`);
}
let peekRight = 0, peekNamed = 0, peekScore = 0;
for (let seed = 1; seed <= 2000; seed++) { const s = peek(seed); peekScore += s.score; for (const c of s.chapters) { peekNamed++; if (c.right) peekRight++; } }

// ---------------------------------------------------------------- 9. the price is felt
// The game's idea is that every ability costs years of your life. The careful bots never err, so their margin says
// little about a person: in the second cold play a careful person ended with 51 and 55 of 150 years while the slow bot's
// median was 73. The first-timer is the slow bot plus one wrong photo tap in every chapter (36 years). It must nearly
// always finish (fair), must never fade in the first two chapters (the first chapter stays gentle), and its median must
// be thin (30 years or less), so that one needless ability can cost the life. Before this check: median 37 of 150.
const firstTimer = [];
for (let seed = 1; seed <= SEEDS; seed++) for (let a = 1; a < FACES; a += 2) {
  firstTimer.push(careful(seed, { order: orderFor(seed), answers: [a, (a + 2) % FACES, (a + 4) % FACES], slow: true, think: 8, blunder: true }));
}
const ftLeft = firstTimer.map(s => s.life).sort((a, b) => a - b), ftMedian = ftLeft[ftLeft.length >> 1];
const ftWon = firstTimer.filter(s => s.status === 'remembered').length;
const ftEarly = firstTimer.filter(s => s.status === 'faded' && s.chapter < 2).length;
check(ftWon >= 0.99 * firstTimer.length && ftEarly === 0, `a first-timer (slow, one wrong tap a chapter) names all three on at least 99% of runs and never fades before the old chapter (${ftWon}/${firstTimer.length}, ${ftEarly} early)`);
check(ftMedian <= 30, `a first-timer finishes with a thin margin: median years left at most 30 (${ftMedian.toFixed(1)})`);
// Rewind, the dearest ability, is a real choice: used on a clear share of careful runs, not forced (see "bot without
// old-chapter Rewind"). Before this check: 11%.
check(usage.rewind >= 0.25, `careful bot uses Rewind on at least 25% of runs (${(100 * usage.rewind).toFixed(0)}%)`);

// ---------------------------------------------------------------- 8. doing nothing
const still = idle(5);
check(still.status === 'faded', 'a bot that does nothing fades');


// ---------------------------------------------------------------- 10. the case book
// Every case deal is checked by a solver written apart from sim.js's own: it enumerates every face as "you" and keeps
// the faces for which every memory has exactly one photograph that does not fit (a torn photo is settled by its edge,
// a signed one may be settled by an exposed seal). Exactly one face may survive, and it is the answer. Then a player who
// knows only what is on screen settles the memories one by one, in some order, with no paid help; they must end
// with one face left. A deal mutated on purpose must be caught.
const own = {
  fits: (f, fr) => fr.never ? f[fr.dims[0]] !== fr.vals[0] : fr.dims.every((d, k) => f[d] === fr.vals[k]),
  misfits: (f, z) => z.frags.map((fr, i) => own.fits(f, fr) ? -1 : i).filter(i => i >= 0),
  // the photo a face says lies, or -1 when this face cannot be you
  says(f, z) { const m = own.misfits(f, z); return m.length === 1 ? m[0] : -1; },
  // a face is a world when every memory has exactly one misfit photo for it, and it agrees with what each memory shows
  // once won (for a plain photo that is the photo itself; a true "never" photo's memory shows what you had there)
  worlds: s => s.faces.map((f, i) => i).filter(i => s.spots.every(p => !p.puzzle ||
    (own.says(s.faces[i], p.puzzle) >= 0 && p.puzzle.dims.every(d => s.faces[i][d] === s.faces[s.answer][d])))),
  settle(s) {
    const known = [null, null, null, null], seals = [], left = s.spots.filter(p => p.puzzle).map(p => p.puzzle);
    const alive = () => s.faces.map((f, i) => i).filter(i => s.faces[i].every((v, d) => known[d] === null || known[d] === v));
    for (let moved = true; moved && left.length;) {
      moved = false;
      for (const z of [...left]) {
        let lie = -1;
        if (z.form === 'torn') lie = z.frags.findIndex(fr => fr.edge !== z.edge);
        else if (z.frags.some(fr => fr.seal !== undefined && seals.includes(fr.seal))) lie = z.frags.findIndex(fr => seals.includes(fr.seal));
        else {
          const says = [...new Set(alive().map(i => own.says(s.faces[i], z)).filter(l => l >= 0))];
          if (says.length === 1) lie = says[0];
        }
        if (lie < 0) continue;
        if (lie !== z.liar) return { ok: false, why: 'settled to the wrong photo' };
        z.dims.forEach(d => { known[d] = s.faces[s.answer][d]; });
        if (z.frags[lie].seal !== undefined) seals.push(z.frags[lie].seal);
        left.splice(left.indexOf(z), 1); moved = true;
      }
    }
    const a = alive();
    return { ok: !left.length && a.length === 1 && a[0] === s.answer, why: left.length ? `${left.length} memories never settle` : `${a.length} faces left` };
  },
  check(s) {
    const w = own.worlds(s);
    if (!(w.length === 1 && w[0] === s.answer)) return `${w.length} faces fit every memory`;
    const r = own.settle(s);
    return r.ok ? null : r.why;
  },
};
// Only the pre-entry picture is available to this observer. A single matching print gives away the pair.
const iconKey = dims => [...dims].sort().join(',');
let previews = 0, shownMatches = 0, hiddenMatches = 0;
function checkPreview(p) {
  if (!p.puzzle.frags.some(f => f.never)) return;
  previews++;
  const givesAway = dims => {
    const matches = p.puzzle.frags.map(f => iconKey(f.dims) === iconKey(dims));
    return matches.filter(Boolean).length === 1 && matches[1 - p.puzzle.liar];
  };
  if (givesAway(previewDims(p, 'shown'))) shownMatches++;
  const hidden = previewDims(p, 'hidden');
  if (givesAway(hidden)) hiddenMatches++;
  const other = p.puzzle.frags[p.puzzle.liar];
  check(hidden.length === 0 && previewDims({ ...p, dims: other.dims }, 'hidden').length === 0, 'swapping the true print cannot change a hidden preview');
  check(previewDims({ ...p, taken: true }, 'hidden') === p.dims, 'collecting the memory reveals the actual reward');
}
// The three cheapest sufficient sets of locks cost 10, 29 and 26 on this reported deal, before walking.
const fixture = newRun(caseSeed(7, 15), { plan: planOf(7) });
const oldTargets = s => PAR.map(f => Math.ceil(f * s.plan.life));
check(starTargets(fixture)[1] <= 61, `case 7 deal 15: its three-star goal ${starTargets(fixture)[1]} must fit inside 61 years before travel`);
// Replay the advertised proof on the playable simulator, paying each ability and Reveal and ticking travel.
let proofDeals = 0, originalMet = 0, adjusted = 0, minPar = Infinity, minMargin = Infinity;
for (let n = 1; n <= CASES; n++) for (let a = 0; a < 120; a++) {
  const run = newRun(caseSeed(n, a), { plan: planOf(n) });
  const before = starTargets(run), original = oldTargets(run);
  if (before[1] !== original[1]) adjusted++;
  replayProof(run);
  if (solvedRun(run) && years(run) >= original[1]) originalMet++;
  check(starsOf(run) === 3 && before[0] > 0 && before[0] < before[1], `case ${n} deal ${a}: proof route earns every advertised tier`);
  check(before[1] === Math.min(original[1], years(run)), 'a reachable original three-star target stays in force');
  minMargin = Math.min(minMargin, years(run) - before[1]);
  minPar = Math.min(minPar, before[1]);
  if (n === 7 && a === 15) {
    check(starTargets(JSON.parse(JSON.stringify(run))).join() === before.join(), 'a restored case keeps both original deal targets');
    console.log(`case 7 deal 15: proof finishes with ${years(run)} years, original goal ${original[1]}, deal goal ${before[1]}`);
  }
  proofDeals++;
}
const holdout = newRun(caseSeed(11, 103012), { plan: planOf(11, { pace: 'relaxed' }) });
replayProof(holdout);
check(starsOf(holdout) === 3, 'case 11 deal 103012: the relaxed pace route earns three stars including walking');
function replayProof(run) {
  do {
    for (const lock of proofRoute(run).locks) {
      const spot = run.spots.find(p => p.lock === lock);
      if (!spot.taken) fetch(run, spot, {});
    }
    const faces = consistent(run.faces, run.known);
    if (faces.length !== 1) break;
    guess(run, faces[0]);
  } while (nextChapter(run));
}
console.log(`case proof routes: ${originalMet}/${proofDeals} met the original goal; ${adjusted} goals adjusted, lowest ${minPar}, minimum margin ${minMargin} years`);
const deals = [];
let caseDeals = 0, caseBad = 0, neverSeen = 0, neverLies = 0;
for (let n = 1; n <= CASES + 2; n++) for (let attempt = 0; attempt < 120; attempt++) {
  const s = newRun(caseSeed(n, attempt), { plan: planOf(n) });
  for (;;) {
    caseDeals++;
    if (n <= CASES) s.spots.forEach(checkPreview);
    const bad = own.check(s);
    if (bad && caseBad++ < 3) fail(`case ${n} attempt ${attempt} chapter ${s.chapter}: ${bad}`);
    for (const p of s.spots) for (const fr of p.puzzle.frags) if (fr.never) { neverSeen++; if (fr === p.puzzle.frags[p.puzzle.liar]) neverLies++; }
    if (n === NEVER_FROM && attempt < 40) deals.push(s);
    if (s.chapter >= s.last) break;
    s.status = 'named'; nextChapter(s);
  }
}
console.log(`"never" pairs identifiable by preview: shown ${shownMatches}/${previews}, hidden ${hiddenMatches}/${previews}`);
check(previews === 6840 && shownMatches === 6793 && hiddenMatches === 0, 'hidden preview never identifies the true print; shown keeps the original preview');
check(caseBad === 0, `every case deal has exactly one answer and settles with no paid help (${caseBad} of ${caseDeals} did not)`);
check(neverSeen > 0 && neverLies > 0 && neverLies < neverSeen, `"never" photos are dealt, as lies and as true photos (${neverSeen}, ${neverLies} lies)`);
check(planOf(1).never === 0 && planOf(NEVER_FROM - 1).never === 0 && planOf(NEVER_FROM).never > 0, '"never" photos join at case ' + NEVER_FROM);
// The measurement can fail: swap the lie and a true photo, or make the true photo lie too.
{
  const s = newRun(caseSeed(NEVER_FROM, 3), { plan: planOf(NEVER_FROM) });
  const z = s.spots.find(p => p.puzzle.form === 'lie').puzzle;
  const swapped = { ...s, spots: s.spots.map(p => p.puzzle === z ? { ...p, puzzle: { ...z, liar: 1 - z.liar } } : p) };
  check(own.check(swapped) !== null, 'the case solver catches a deal whose lie is the other photo');
  const good = z.frags[1 - z.liar];
  const twice = { ...s, spots: s.spots.map(p => p.puzzle === z ? { ...p, puzzle: { ...z, frags: z.frags.map(fr => fr === good ? { ...fr, never: !fr.never } : fr) } } : p) };
  check(own.check(twice) !== null, 'the case solver catches a deal with two lies in one memory');
}
check(CURVE.problems([0, 1, 2, 3, 4, 6, 8, 11, 20, 50]).length === 0, 'the case gradient hardens, fastest first, and keeps nearing its limits: ' + CURVE.problems([0, 1, 2, 3, 4, 6, 8, 11, 20, 50]).join('; '));
check(planOf(200).life >= 30 && planOf(200).burn <= 1.5, 'far past the last case the candle and burn stay inside their floors');

// Bots on every case: careful (names only when one face is left), slow first-timer (half speed, one wrong photo a
// chapter), gambler (names with two left), guess at once, idle, and the buyer (always pays to be shown).
const caseRows = [];
const CASE_SEEDS = 40;
for (let n = 1; n <= CASES; n++) {
  const plan = planOf(n), opts = k => ({ plan, order: undefined, k });
  const runsN = [], slowN = [], gambleN = [], quickN = [], buyN = [];
  for (let a = 0; a < CASE_SEEDS; a++) {
    const seed = caseSeed(n, a);
    runsN.push(careful(seed, { plan }));
    slowN.push(careful(seed, { plan, slow: true, think: 8, blunder: true }));
    gambleN.push(gambler(seed, { plan }));
    buyN.push(careful(seed, { plan, puzzle: 'buyer' }));
    const q = newRun(seed, { plan });
    for (;;) { guess(q, a % 6); if (q.status !== 'named') break; nextChapter(q); }
    quickN.push(q);
  }
  const idleRun = newRun(caseSeed(n, 0), { plan });
  for (let i = 0; i < MAX_TICKS * 2 && idleRun.status === 'play'; i++) step(idleRun);
  const share = list => list.filter(solvedRun).length / list.length;
  const st = list => (list.map(starsOf).reduce((a, b) => a + b, 0) / list.length).toFixed(2);
  const left = list => Math.min(...list.map(s => s.life));
  caseRows.push({
    case: n, chapters: plan.chapters, candle: plan.life, burn: plan.burn.toFixed(2), never: plan.never.toFixed(2),
    careful: `${(100 * share(runsN)).toFixed(0)}% ${st(runsN)}*`, 'careful min left': left(runsN).toFixed(0),
    firstTimer: `${(100 * share(slowN)).toFixed(0)}% ${st(slowN)}*`, buyer: `${(100 * share(buyN)).toFixed(0)}% ${st(buyN)}*`,
    gambler: `${(100 * share(gambleN)).toFixed(0)}%`, 'gambler right': `${(100 * gambleN.filter(s => s.status === 'remembered').length / CASE_SEEDS).toFixed(0)}%`,
    guess: `${(100 * share(quickN)).toFixed(0)}%`, idle: idleRun.status,
  });
  const miss = runsN.filter(s => !solvedRun(s));
  check(share(runsN) === 1, `case ${n}: the careful bot solves every deal` + (miss.length ? ` (${miss.length} not: ${JSON.stringify(miss.slice(0, 2).map(s => ({ status: s.status, life: Math.round(s.life), ch: s.chapters.map(c => [c.right, c.proven]) })))})` : ''));
  // The gambler names with two faces left; it solves only when its last memory happened to leave one face.
  const lucky = gambleN.flatMap(s => s.chapters).filter(c => c.right && !c.proven).length;
  check(share(quickN) === 0 && share(gambleN) <= 0.1 && gambleN.every(s => !solvedRun(s) || s.chapters.every(c => c.proven)),
    `case ${n}: a name made while two or more faces fit never solves a case (guess at once ${share(quickN)}, gambler ${share(gambleN)}, ${lucky} lucky right names)`);
  check(idleRun.status === 'faded' && starsOf(idleRun) === 0, `case ${n}: doing nothing fades with no stars`);
  if (n <= 3) check(share(slowN) >= 0.9, `case ${n}: a slow first-timer solves at least 9 in 10 (${share(slowN)})`);
  if (n >= 3) check(+st(runsN) > +st(buyN), `case ${n}: paying for every photo earns fewer stars than deducing`);
}
// Pace 'relaxed' (a setting) halves the burn: the slow first-timer on the last case.
{
  const relaxed = planOf(CASES, { pace: 'relaxed' }), normal = planOf(CASES);
  const solve = plan => Array.from({ length: CASE_SEEDS }, (_, a) => careful(caseSeed(CASES, a), { plan, slow: true, think: 8, blunder: true })).filter(solvedRun).length / CASE_SEEDS;
  const r = solve(relaxed), q = solve(normal);
  check(r > q, `relaxed pace helps a slow first-timer on case ${CASES} (${r} against ${q})`);
  console.log(`slow first-timer on case ${CASES}: solves ${(100 * q).toFixed(0)}% at normal pace, ${(100 * r).toFixed(0)}% at relaxed pace`);
}
console.log('the case book (' + CASE_SEEDS + ' deals a case; solved share, mean stars; * = stars out of 3):');
console.table(caseRows);

// ---------------------------------------------------------------- report
console.table(rows);
console.log('puzzles (400 seeds x 6 answers): the form of each memory, and how often it is settled without a prior clue');
console.table(Object.fromEntries(Object.entries(puzzleRows).map(([k, r]) => [k, { form: `${r.form} (${FORM_NAMES[r.form]})`, pictures: r.pictures, 'settled without prior clues': `${(100 * r.cold / r.n).toFixed(0)}%` }])));
console.log(`chapters with a clue that needs another clue first (not only the entry memory): ${CHAPTERS.slice(1).map((c, i) => `${c.name} ${needsRows[i + 1].some}/${needsRows[i + 1].n}`).join(', ')}`);
console.log(`rounds of the closure (memories settled in waves; more rounds = longer chains): ${CHAPTERS.map((c, k) => `${c.name} ${Object.entries(chainRows[k]).map(([r, n]) => `${r}: ${n}`).join(', ')}`).join('; ')}`);
console.table(tapperRows);
console.log(`hasty bot stuck at a memory: pays ${SHOW} -> ${hb.toFixed(1)} years left, score ${hbs.toFixed(0)}; taps a picture that could lie -> ${hg.toFixed(1)} years left, score ${hgs.toFixed(0)}`);
console.log(`bot without old-chapter Rewind: ${noRewind.filter(s => s.status === 'remembered').length}/${noRewind.length} remembered, minimum ${Math.min(...noRewind.map(s => s.life)).toFixed(1)} years left`);
console.log(`abilities: Light ${COST.glow}, Push ${COST.push}, Leap ${COST.leap}, Rewind ${COST.rewind} years; a wrong tap ${PICK}; Show me ${SHOW}; a wrong name ${WRONG}; candle ${LIFE} years, burning ${BURN} a second while you look (x${CHAPTERS[2].burn} when old), walk ${SPEED} tiles a second`);
console.log(`careful bot: ${runs.length} runs (every island order, every face forced), all three named on every run, years left min ${carefulMin.toFixed(1)}, mean ${stats(runs, s => s.life).mean.toFixed(1)}, score ${carefulScore.toFixed(0)}`);
console.log(`careful bot spending decisions a run: mean ${usesMean.toFixed(2)}; ${Object.entries(hist).map(([k, v]) => `${k}: ${(100 * v / runs.length).toFixed(0)}%`).join(', ')}`);
console.log(`careful bot puzzles a run: mean ${puzzlesMean.toFixed(2)}; ${Object.entries(phist).map(([k, v]) => `${k}: ${(100 * v / runs.length).toFixed(0)}%`).join(', ')}; came to a memory it could not settle yet ${stuckRate.toFixed(2)} times a run, paid to be shown ${shownShare.toFixed(2)} times a run, never tapped wrong`);
console.log(`careful bot: ${stats(runs, s => s.t / 60).mean.toFixed(0)} s of island clock (it never stops to think). Careful person (the bot thinking ${HUMAN.person.think} s before each choice): ${stats(person, s => s.t / 60).mean.toFixed(0)} s of island clock, years left min ${Math.min(...person.map(s => s.life)).toFixed(1)}; with ${HUMAN.person.puzzle} s a puzzle and ${HUMAN.person.lineup} s a line-up, a run is about ${carefulHuman.mean.toFixed(0)} s (min ${carefulHuman.min.toFixed(0)}, max ${carefulHuman.max.toFixed(0)})`);
console.log(`slow careful bot (half speed, 8 s still before every choice): ${slow.length} runs, all named, years left min ${slowMin.toFixed(1)}, mean ${stats(slow, s => s.life).mean.toFixed(1)}; ${slowSeconds.mean.toFixed(0)} s of island clock a run (min ${slowSeconds.min.toFixed(0)}, max ${slowSeconds.max.toFixed(0)}); with ${HUMAN.slow.puzzle} s a puzzle and ${HUMAN.slow.lineup} s a line-up, ${slowHuman.mean.toFixed(0)} s (max ${slowHuman.max.toFixed(0)})`);
console.log(`careful bot uses: ${ABILITIES.map(a => `${a.name} ${(100 * usage[a.id]).toFixed(0)}%`).join(', ')} of runs`);
console.log(`spender (opens every lock, taps the lie when it can, else pays): ${spend.length} runs, faded ${(100 * spendFaded).toFixed(0)}%, score ${spendScore.toFixed(0)} (careful ${carefulScore.toFixed(0)}), paid to be shown ${stats(spend, s => s.puzzles.shown).mean.toFixed(2)} times a run`);
console.log(`gambler (names a face when two are left): score ${gambleScore.toFixed(0)}, ${(100 * gamble.filter(s => s.status === 'remembered').length / gamble.length).toFixed(0)}% name all three, faded ${(100 * gamble.filter(s => s.status === 'faded').length / gamble.length).toFixed(0)}%`);
console.log(`guess at once: ${Object.entries(quickRows).map(([k, v]) => `${k} ${(100 * v).toFixed(1)}% right, score ${quickScore[k].toFixed(0)}, ${JSON.stringify(quickOutcome[k])}`).join('; ')} (chance ${(100 / FACES).toFixed(1)}%)`);
console.log(`free memory (if any), then guess among the faces that fit: right ${(100 * peekRight / peekNamed).toFixed(1)}% of names, score ${(peekScore / 2000).toFixed(0)}`);
console.log(`a guess at once that skips the faces of earlier roles (chapters 2 and 3): right ${(100 * roleGuess).toFixed(1)}% (chance ${(100 / FACES).toFixed(1)}%)`);
console.log(`first-timer (slow careful bot, one wrong photo tap a chapter): ${ftWon}/${firstTimer.length} name all three, years left min ${ftLeft[0].toFixed(1)}, 10th percentile ${ftLeft[Math.floor(ftLeft.length / 10)].toFixed(1)}, median ${ftMedian.toFixed(1)}; spent in the first chapter ${stats(firstTimer, s => s.chapters[0].yearsSpent).mean.toFixed(0)} years on average`);
console.log(`do-nothing bot: ${still.status} after ${(still.t / 60).toFixed(0)} s`);

// ---------------------------------------------------------------- 11. the polish round of 2026-12-22
// (a) The Reveal price as a setting (5, 8 or 10; the default stays 5 and the Daily always charges 5). Three players on
// the same deals, each thinking 3 s before a choice: deduce first (the careful bot, which never pays), buy when stuck
// (plans as if every pair could be settled, pays Reveal when it cannot), tap when stuck (the same, but taps a photo).
// The default's row is the record of the owner's open question and asserts nothing. At 10 the buyer must be behind.
{
  const mean = list => list.reduce((a, b) => a + b, 0) / list.length;
  const left = list => mean(list.map(s => Math.max(0, s.life)));
  const stars = list => mean(list.map(starsOf));
  const classicSeeds = Array.from({ length: 300 }, (_, i) => 1000 + i);
  const priceRows = [], taps = {}; // the tapper never pays Reveal and plans without its price: one run serves every price
  for (const show of SHOWS) {
    if (show === 8 && !process.argv.includes('--full')) continue; // the middle price only in the long run: CPU budget
    const sets = [['classic', seed => ({ think: 3, show }), classicSeeds], ...[4, 8, 12].map(n => [`case ${n}`, () => ({ think: 3, show, plan: planOf(n) }), Array.from({ length: 60 }, (_, a) => caseSeed(n, a))])];
    for (const [name, opts, seeds] of sets) {
      const deduce = seeds.map(seed => careful(seed, opts(seed)));
      const buy = seeds.map(seed => careful(seed, { ...opts(seed), hasty: true }));
      const tapper = taps[name] ??= seeds.map(seed => careful(seed, { ...opts(seed), hasty: true, puzzle: 'guess' }));
      check(deduce.every(s => showCost(s) === show) && buy.every(s => s.puzzles.years === s.puzzles.shown * show + s.puzzles.wrong * PICK), `Reveal ${show}, ${name}: every Reveal charged ${show}`);
      priceRows.push({ Reveal: show, deals: name, 'deduce first: years left': left(deduce).toFixed(1), 'buy when stuck': left(buy).toFixed(1), 'tap when stuck': left(tapper).toFixed(1),
        'buy wins': `${(100 * buy.filter((s, i) => s.life > deduce[i].life).length / seeds.length).toFixed(0)}%`,
        ...(name === 'classic' ? {} : { 'stars: deduce / buy / tap': `${stars(deduce).toFixed(2)} / ${stars(buy).toFixed(2)} / ${stars(tapper).toFixed(2)}` }),
        'Reveals a life (buyer)': mean(buy.map(s => s.puzzles.shown)).toFixed(1) });
      if (show === 10) check(left(buy) < left(deduce), `Reveal 10, ${name}: buying when stuck leaves fewer years than deducing first (${left(buy).toFixed(1)} against ${left(deduce).toFixed(1)})`);
    }
  }
  console.log('Reveal price as a setting (300 classic lives, 60 deals a case; 3 s of thought per choice; the row for 8 with --full):');
  console.table(priceRows);
  console.log(`a blind tap on a pair that cannot be settled costs ${PICK / 2} years on average at every Reveal price (half the time ${PICK}); Reveal at 8 or 10 costs more than that tap`);
  // The old chapter's dark memory and its mirror hold the same two kinds: Light plus Reveal against Rewind.
  console.log(`old chapter, the two kinds the entry lacks: Light + Reveal ${SHOWS.map(v => `${COST.glow + v} at ${v}`).join(', ')}; Rewind ${COST.rewind}`);
  // (c) At 8 and at 10 the three-star goal of every case deal is reached by the replayed reference route, restored
  // runs included: the goal is made from the deal and the run's own price. (Section 10 above does the same at 5.)
  // 60 deals a case here (1,440 replays); `node bots.mjs --full` walks the same 120 deals a case as section 10.
  let goalDeals = 0, moved = 0;
  for (let n = 1; n <= CASES; n++) for (let a = 0; a < (process.argv.includes('--full') ? 120 : 60); a++) {
    const base = starTargets(newRun(caseSeed(n, a), { plan: planOf(n) }));
    for (const show of SHOWS.filter(v => v !== SHOW)) {
      const run = newRun(caseSeed(n, a), { plan: planOf(n), show }), goal = starTargets(run);
      if (goal[1] !== base[1]) moved++;
      if (a % 40 === 0) check(starTargets(JSON.parse(JSON.stringify(run))).join() === goal.join(), `case ${n} deal ${a} at Reveal ${show}: a restored run keeps its goals`);
      replayProof(run);
      check(starsOf(run) === 3 && goal[0] > 0 && goal[0] < goal[1], `case ${n} deal ${a} at Reveal ${show}: the reference route earns three stars (${years(run)} years, goal ${goal[1]})`);
      check(goal[1] <= base[1], `case ${n} deal ${a}: a dearer Reveal never raises a goal`);
      goalDeals++;
    }
  }
  console.log(`star goals at Reveal 8 and 10: ${goalDeals} deals reach three stars by the reference route; ${moved} goals are lower than at 5`);
  const plain = newRun(77), priced = newRun(77, { show: 10 }), same = newRun(77, { show: SHOW }), odd = newRun(77, { show: 3 });
  check(!('show' in plain) && !('show' in same) && !('show' in odd) && priced.show === 10, 'a run carries a Reveal price only when it is 8 or 10');
}
// (b) The clean proof seal: a case solved with no Reveal and no wrong photo tap.
{
  const sealRows = [];
  for (let n = 1; n <= CASES; n++) {
    const plan = planOf(n), seeds = Array.from({ length: CASE_SEEDS }, (_, a) => caseSeed(n, a));
    const deduce = seeds.map(seed => careful(seed, { plan })), buy = seeds.map(seed => careful(seed, { plan, puzzle: 'buyer' }));
    const slowOne = seeds.map(seed => careful(seed, { plan, slow: true, think: 8, blunder: true }));
    sealRows.push(`${n}: ${deduce.filter(cleanRun).length}/${buy.filter(cleanRun).length}/${slowOne.filter(cleanRun).length}`);
    check(deduce.every(cleanRun), `case ${n}: deducing first earns the clean proof seal on every deal (${deduce.filter(cleanRun).length}/${CASE_SEEDS})`);
    check(!buy.some(cleanRun) && !slowOne.some(cleanRun), `case ${n}: a Reveal or a wrong tap never earns the seal`);
  }
  for (const lies of [false, true]) { // named with every kind known: solved either way, a seal only with the puzzles (?lies=0 has none)
    const s = newRun(caseSeed(1), { plan: planOf(1), lies }); s.known = [...s.faces[s.answer]]; guess(s, s.answer);
    check(solvedRun(s) && cleanRun(s) === lies, `case 1 solved with the puzzles ${lies ? 'on' : 'off'}: ${lies ? 'a' : 'no'} seal`);
  }
  console.log(`clean proof seals of ${CASE_SEEDS} deals (deduce first / always pays / one wrong tap a chapter): ${sealRows.join(', ')}`);
  const three = Object.fromEntries(Array.from({ length: CASES }, (_, i) => [i + 1, 3])), seals = n => Object.fromEntries(Array.from({ length: n }, (_, i) => [i + 1, 1]));
  check(nextCase({ stars: three }) === 1 && nextCase({ stars: three, clean: seals(4) }) === 5 && nextCase({ stars: three, clean: seals(CASES) }) === CASES, 'with three stars everywhere Play deals the lowest case without a seal, then the last');
  check(nextCase({ stars: { ...three, 6: 2 }, clean: {} }) === 6 && nextCase({ stars: { 1: 3, 2: 1 }, clean: {} }) === 3, 'seals change no order before every case has three stars');
  check(bookState({ stars: three }) === 'seals' && bookState({ stars: three, clean: seals(CASES) }) === 'done' && bookState({ stars: { 1: 3 } }) === 'cases' && bookState(undefined) === 'cases', 'the book reads cases, then seals, then done');
}
// (d) A memory that holds one kind twice (lab-57c F15): the deal keeps it, the drawing shows it once (kindsOf).
{
  let twice = 0, chaptersSeen = 0, drawnTwice = 0;
  const count = s => { for (let k = 0; k <= s.last; k++) { if (k) { s.status = 'named'; nextChapter(s); } chaptersSeen++; for (const p of s.spots) { if (new Set(p.dims).size < p.dims.length) twice++; for (const dims of [p.dims, ...p.puzzle.frags.map(f => f.dims)]) if (new Set(kindsOf(dims)).size !== kindsOf(dims).length) drawnTwice++; } } };
  for (let seed = 1; seed <= 3000; seed++) count(newRun(seed));
  // A photograph draws a doubled kind from its first copy: both copies must hold one value, in the lie too.
  let split = 0, doubled = 0;
  const same = s => { for (let k = 0; k <= s.last; k++) { if (k) { s.status = 'named'; nextChapter(s); } for (const p of s.spots) for (const f of p.puzzle.frags) for (const d of kindsOf(f.dims)) { const vs = f.vals.filter((_, i) => f.dims[i] === d); if (vs.length > 1) { doubled++; if (new Set(vs).size > 1) split++; } } } };
  for (let seed = 1; seed <= 3000; seed++) same(newRun(seed));
  for (let n = 1; n <= CASES; n++) for (let a = 0; a < 40; a++) same(newRun(caseSeed(n, a), { plan: planOf(n) }));
  check(doubled > 0 && split === 0, `photographs that hold a kind twice: ${doubled}, with two different values: ${split}`);
  const nine = newRun(9).spots.find(p => p.lock === 'dark');
  check(nine.dims.length === 2 && nine.dims[0] === nine.dims[1] && kindsOf(nine.dims).length === 1, 'classic seed 9: the child\'s dark memory holds one kind twice and is drawn once');
  check(twice > 0 && drawnTwice === 0, `memories that hold a kind twice: ${twice} in ${chaptersSeen} classic chapters, ${drawnTwice} still drawn twice`);
  console.log(`memories that hold one kind twice: ${twice} in ${chaptersSeen} classic chapters; drawn twice through kindsOf: ${drawnTwice}`);
}
// (e) Look for a lost self: a classic life whose three answers include a role the gallery lacks. It sets no Best.
{
  let worst = 0;
  for (let role = 0; role < 16; role++) for (let k = 0; k < 20; k++) {
    const from = 1 + k * 7919 + role * 31;
    let tries = 0, seed = null;
    for (; tries < 200 && seed === null; tries++) if (rolesOf(from + tries).includes(role)) seed = from + tries;
    check(seed !== null && seedWithRole(role, from) === seed, `a life with role ${role} is found within 200 seeds from ${from}`);
    worst = Math.max(worst, tries);
  }
  const fill = (trial, seek) => {
    const have = new Set(); let lives = 0, at = 1 + trial * 104729;
    while (have.size < 16 && lives < 200) {
      const missing = [...Array(16).keys()].filter(r => !have.has(r));
      const seed = seek ? seedWithRole(missing[(trial + lives) % missing.length], at, 200, missing) : at;
      for (const r of rolesOf(seed)) have.add(r);
      at = seed + 1; lives++;
    }
    return lives;
  };
  const median = list => [...list].sort((a, b) => a - b)[list.length >> 1];
  const plainLives = median(Array.from({ length: 60 }, (_, i) => fill(i, false))), seekLives = median(Array.from({ length: 60 }, (_, i) => fill(i, true)));
  check(seekLives <= 8 && seekLives < plainLives, `asking for a missing role fills the gallery in a median of at most 8 lives (${seekLives}; plain lives ${plainLives})`);
  console.log(`look for a lost self: found within ${worst} seeds at worst; lives to fill the gallery when every self is named right: median ${seekLives} asking for a missing role, ${plainLives} without`);
  check(classicDeal(newRun, nextChapter) === CLASSIC_DEAL, 'the classic deal is still unchanged after the polish round');
}
// (f) "Today's sure route" on the Daily end card: the replayed reference route at the Daily's own price of 5.
{
  const route = Object.fromEntries(['2026-12-22', '2026-12-26', '2026-12-28'].map(d => { const [y, m, dd] = d.split('-').map(Number); return [d, referenceYears(newRun(dailySeed(y, m, dd)))]; }));
  check(route['2026-12-22'] === 90 && route['2026-12-26'] === 94 && route['2026-12-28'] === 91, `the Daily's sure route on three pinned dates: ${JSON.stringify(route)}`);
  console.log(`the Daily's sure route (years kept by the reference route): ${JSON.stringify(route)}`);
}
const cpu = process.cpuUsage(cpu0);
const cpuSeconds = (cpu.user + cpu.system) / 1e6;
check(cpuSeconds < 30 || process.argv.includes('--full'), 'bots use less than 30 seconds of CPU time');
console.log(`${failures ? 'FAILED' : 'all checks passed'} in ${((Date.now() - t0) / 1000).toFixed(1)} s wall, ${cpuSeconds.toFixed(1)} s CPU`);
process.exit(failures ? 1 : 0);

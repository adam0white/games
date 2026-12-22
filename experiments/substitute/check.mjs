// The game gate. Run: node experiments/substitute/check.mjs
import assert from 'node:assert/strict';
import { start, play, save, replay, teams, pieces, setPiece, council, swap, orders, advance, canScore, theyScore,
  wanting, maxEnergy, LANES, PLAYS, HALF } from './sim.js';
import { choose, usual, lines, solve } from './bots.js';
import { briefing, fromKey, pack, askedLive, names } from './people.js';
import { table } from './answers.js';
import { ask } from '../kit/people/hf.js';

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
assert.throws(() => replay({ v:1, team:0, seed:1, moves:[{ sub:null, calls:['foul','foul','foul'] }] }));
assert.throws(() => start({ team:9 }));
// Earned traits each change one thing.
const tr = t => start({ team:0, seed:4, traits:[t] });
assert.equal(maxEnergy(tr('wind'), 3), maxEnergy(open, 3) + 1);
assert.equal(tr('heart').hearts[4], open.hearts[4] + 1);
assert.equal(wanting(open, 2), true);
assert.equal(wanting(tr('brave'), 2), false);
assert.equal(wanting({ ...open, since:[4,0,0,0,0] }, 0), true);
assert.equal(wanting({ ...tr('cool'), since:[4,0,0,0,0] }, 0), false);

// ----- the gate -----
const N = 100, bots = ['careless', 'usual', 'obeys', 'careful'], rows = [];   // usual: press Play on the pre-drawn play
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
let replays = 0;
function finish(s) {
  assert.deepEqual(replay(copy(save(s))), s);
  assert.throws(() => play(s, { sub:null, calls:['hold','hold','hold'] }));
  replays++;
  return s;
}
for (const [team, T] of teams.entries()) {
  const row = { id:T.id, mid:{ n:[0,0,0], differs:[0,0,0], no:[0,0,0], offered:[0,0,0], turned:[0,0,0] }, quiet:0, longest:0, gd:0 };
  for (const bot of bots) {
    const r = row[bot] = { w:0, d:0, l:0 };
    for (let seed = 1; seed <= N; seed++) {
      let s = start({ team, seed }), run = 0, worst = 0;
      while (!s.outcome) {
        const move = bot === 'usual' ? { sub:null, calls:usual(s) } : choose(s, bot);
        if (bot === 'careful') {
          // Same position, the coach who assumes obedience: is his play different, and would it be turned down?
          const o = choose(s, 'obeys'), told = council(swap(s, o.sub)), third = Math.min(2, Math.floor(s.turn * 3 / PLAYS));
          const no = LANES.some(l => told[l][o.calls[l]].action !== o.calls[l]);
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
        s = play(s, move);
      }
      finish(s);
      r[s.outcome === 'won' ? 'w' : s.outcome === 'drew' ? 'd' : 'l']++;
      if (bot === 'careful') { row.gd += s.goals[0] - s.goals[1]; row.quiet += worst; row.longest = Math.max(row.longest, worst); }
    }
  }
  rows.push(row);
}
const pct = (a, b) => a.map((x, i) => Math.round(100 * x / b[i]));
console.log('wins/draws/losses in ' + N + ' seeds, same start for each coach');
console.log('opponent  careless     pre-drawn    obeys-assumed  careful      gap  careful goal diff');
for (const r of rows) {
  const f = b => (r[b].w + '/' + r[b].d + '/' + r[b].l).padEnd(13);
  console.log(r.id.padEnd(9), f('careless'), f('usual'), f('obeys') + ' ', f('careful'), String(r.careful.w - r.obeys.w).padEnd(4), (r.gd / N).toFixed(2));
}
console.log('\nin the careful coach\'s matches, by third of the match (plays 1-5, 6-10, 11-14)');
console.log('opponent  obeys play differs %  obeys play turned down %  orders on offer turned down %  quiet run mean/longest');
for (const r of rows) {
  const m = r.mid;
  console.log(r.id.padEnd(9), pct(m.differs, m.n).join(', ').padEnd(21), pct(m.no, m.n).join(', ').padEnd(25), pct(m.turned, m.offered).join(', ').padEnd(30), (r.quiet / N).toFixed(1) + ' / ' + r.longest);
}
for (const r of rows) {
  assert.ok(r.careless.l >= 70, r.id + ': the careless coach must lose at least 70 in 100');
  assert.ok(r.usual.l >= 70, r.id + ': pressing Play on the pre-drawn play must lose at least 70 in 100');
  assert.ok(r.careful.w >= 70, r.id + ': the careful coach must win at least 70 in 100');
  assert.ok(r.careful.w - r.obeys.w >= 20, r.id + ': assuming obedience must cost at least 20 points');
  const m = r.mid;
  for (const third of [0, 1, 2]) {
    assert.ok(m.no[third] / m.n[third] >= .25, r.id + ': third ' + (third + 1) + ' is quiet');
    assert.ok(m.turned[third] > 0);
  }
  assert.ok(r.quiet / N <= 7, r.id + ': long quiet stretches');
}
// The ladder is in measured order: the careful coach wins fewer from one opponent to the next.
for (let i = 1; i < rows.length; i++) assert.ok(rows[i].careful.w <= rows[i - 1].careful.w, 'ladder order: ' + rows[i - 1].id + ' before ' + rows[i].id);
assert.equal(teams[0].first, 0);     // you kick off the first match, so the first play is a call with the ball

// ----- set pieces: solvable, not by the usual play or by assuming obedience, and ordered -----
assert.ok(pieces.length >= 12);
const fails = (s, pick) => { while (!s.outcome) s = play(s, pick(s)); return s.outcome !== 'won'; };
const shares = [];
for (const n of pieces.keys()) {
  const s = setPiece(n);
  assert.deepEqual(start({ puzzle:n }), s);
  assert.equal(s.side, 0);
  assert.ok(fails(s, x => ({ sub:null, calls:usual(x) })), 'set piece ' + n + ' falls to the usual play');
  assert.ok(fails(s, x => choose(x, 'obeys')), 'set piece ' + n + ' falls to assumed obedience');
  const { wins, total } = lines(s);
  assert.ok(wins > 0, 'set piece ' + n + ' cannot be solved');
  shares.push(wins / total);
  const done = solve(s).reduce(play, s);
  assert.equal(done.outcome, 'won');
  finish(done);
  let lost = s;
  while (!lost.outcome) lost = play(lost, { sub:null, calls:usual(lost) });
  finish(lost);
}
for (let i = 1; i < shares.length; i++) assert.ok(shares[i] <= shares[i - 1], 'set pieces out of order at ' + i);
console.log('\nset pieces, share of first plays that still score: ' + shares.map(x => Math.round(100 * x) + '%').join(' '));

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
assert.equal(new Set(pieces.map(p => JSON.stringify(p.slice(3, 7)))).size, pieces.length);   // no two set pieces share a board and line-up
// A season match that starts from carried trust, a grudge, earned traits and a changed line-up replays too.
let carried = start({ team:3, seed:77, hearts:[2,1,2,1,2], sore:[1,-1,-1,-1,-1], traits:['wind','mend','brave'], on:[3,1,4] });
while (!carried.outcome) carried = play(carried, choose(carried, 'careful'));
finish(carried);
assert.equal(HALF * 2, PLAYS);
if (!building) assert.equal(askedLive(), 0, 'answers.js is missing moments this check met: run node build.mjs');
console.log('\ndaily, 360 days of 2027, careful coach W/D/L by opponent: ' + dayRows.map((r, i) => teams[i].id + ' ' + r.w + '/' + r.d + '/' + r.l).join(', ')
  + '. total wins ' + dayWins + '.\nreplays exact: ' + replays + '. answers.js: ' + keys.length
  + ' moments, ' + compared + ' asked again live and equal' + (every === 1 ? '' : ' (CHECK_ALL=1 asks all)') + '.');
console.log('substitute check passed');

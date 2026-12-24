// The gate for rules version 3. Run: node experiments/substitute/v3.check.mjs     CHECK_ALL=1 for every answer and six times the matches (about five minutes);
// CHECK_ALL=1 TEAM=3 does the matches against one opponent only, for a shared machine.
// node v3.check.mjs --write makes v3-answers.js again after a change in v3-people.js.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import * as G from './v3.js';
import { questions, live, letter, answer, table, REASONS } from './v3-people.js';
import { TABLE } from './v3-answers.js';
import { choose, look } from './v3-bots.js';
import { least, solution, matters } from './v3-solve.js';
import { say, parse } from './v3-play.mjs';
import { STEPS } from './path.js';

const ALL = process.env.CHECK_ALL === '1', copy = x => JSON.parse(JSON.stringify(x)), pc = (a, b) => Math.round(100 * a / Math.max(1, b));
if (process.argv.includes('--write')) {
  let out = '';
  for (const { ctx, plan } of questions()) { const r = live(ctx, plan); out += letter(r.action, plan, r.reason); }
  writeFileSync(new URL('./v3-answers.js', import.meta.url), `// Human Framework's answer to every question version 3 can ask, one letter each, in the order of questions() in v3-people.js.\n// Made from live() by v3.check.mjs --write; v3.check.mjs asks them all again and compares.\nexport const TABLE = ${JSON.stringify(out)};\n`);
  console.log(out.length + ' answers written'); process.exit();
}

// The page is written against these names.
assert.equal(Object.keys(G).sort().join(), 'DOWN,FAR,GIFTS,H,HALF,HEARTS,IDS,NEAR,PLAYS,RANGE,REMEDY,RULES,SUBS,TOP,W,advance,broken,canScore,cannot,col,context,council,dist,effect,facing,forecast,gift,inRange,kind,line,near,next,obeys,orders,play,replay,reply,row,scheme,season,setPuzzle,slots,sq,squad,start,swap,teams,theyScore,wallOf,why');
// ----- Human Framework decides. Every answer in the table is its own, and no refusal is without a reason. -----
const clock = n => console.log(`${n} ${(process.cpuUsage().user / 1e6).toFixed(1)} s`);
let asked = 0;
for (const { ctx, plan } of questions()) {
  if (!ALL && asked++ % 5) continue;      // one in five; CHECK_ALL=1 asks them all
  if (ALL) asked++;
  const r = live(ctx, plan), broke = ctx.no[ctx.options.indexOf(plan)];
  assert.equal(TABLE[asked - 1], letter(r.action, plan, r.reason), JSON.stringify([ctx, plan]));      // letter throws on a reason it does not know
  if (!broke && !ctx.wary && ctx.hearts && ctx.en === Math.max(...ctx.options.map(o => ({ sprint:2, move:1, dribble:1, tackle:1 })[o] ?? 0))) assert.equal(r.action, plan);
  if (broke) assert.notEqual(r.action, plan);
}
assert.equal(asked, TABLE.length); assert.equal(table.size, asked);

clock('answers');
// ----- the five reasons, each with the same moment without its cause -----
const at = (c, r) => G.sq(c, r), far = [at(0,4), at(1,4), at(2,4), at(3,4)];
const place = d => G.setPuzzle({ on:[0,1,2], pos:[at(1,1), at(0,1), at(3,1)], opp:far, side:0, k:0, hearts:[2,2,2,2,2], limit:9, ...d });
const cause = (d, k, o) => G.reply(place(d), k, o).cause, up = (c, r) => [at(c, r), at(0,1), at(3,1)];
assert.equal(cause({ pos:up(1,2), opp:[at(1,4), at(0,4), at(2,4), at(3,4)] }, 0, 'pass1'), 'greedy'); assert.equal(cause({}, 0, 'pass1'), '');
assert.equal(cause({ on:[1,0,2], sore:[-1,0,-1,-1,-1] }, 0, 'pass1'), 'snub'); assert.equal(cause({ on:[1,0,2] }, 0, 'pass1'), '');
assert.equal(cause({ on:[2,0,1], hearts:[1,1,1,1,1] }, 0, String(at(1,2))), 'safety'); assert.equal(cause({ on:[2,0,1] }, 0, String(at(1,2))), '');
assert.equal(cause({ on:[3,0,1], ran:[0,0,0,1,0] }, 0, String(at(1,2))), 'again'); assert.equal(cause({ on:[3,0,1] }, 0, String(at(1,2))), '');
assert.equal(cause({ on:[4,0,1], pos:[at(1,1), at(0,0), at(3,0)] }, 0, String(at(1,2))), 'alone'); assert.equal(cause({ on:[4,0,1] }, 0, String(at(1,2))), '');
assert.equal(cause({ hearts:[0,1,1,1,1] }, 1, 'hold'), ''); assert.equal(cause({ hearts:[1,0,1,1,1] }, 1, String(at(0,2))), 'trust');
// Out of stamina: nobody is asked. The order is not on offer, cannot() names it for the page, and both say so for the second of two squares, too.
{ const s = place({ en:[2,0,2,2,4] }), half = place({ on:[3,1,2], en:[2,2,2,1,4] }); assert.equal(G.why(s, 1, String(at(0,2))), 'spent'); assert.ok(!G.orders(s, 1).includes(String(at(0,2))) && G.cannot(s, 1).includes(String(at(0,2)))); assert.throws(() => G.next(s, ['hold', String(at(0,2)), 'hold']));
  assert.deepEqual(G.cannot(s, 0), []); assert.equal(G.why(half, 0, String(at(1,2))), ''); assert.ok(G.cannot(half, 0).includes(String(at(1,3)))); assert.ok(G.orders(s, 1).every(o => isNaN(o))); }
// No hearts: standing still when told to gives one back, on the pitch only.
assert.equal(G.next(place({ hearts:[2,0,2,0,2] }), ['hold','hold','hold']).hearts.join(), '2,1,2,0,2');

// Stamina comes back on the bench and nowhere else: one a play, up to what he or she can have.
{ let s = place({ bench:[3,4], subs:1, en:[1,0,1,0,3] }); s = G.next(s, ['hold','hold','hold']); assert.deepEqual(s.en, [1,0,1,1,4]); s = G.next(s, ['hold','hold','hold']); assert.deepEqual(s.en, [1,0,1,2,4]); s = G.next(s, ['hold','hold','hold']); assert.deepEqual(s.en, [1,0,1,2,4]); }

// ----- the rules, sentence by sentence -----
const one = d => ({ on:[0], bench:[], hearts:[2,2,2,2,2], limit:9, side:0, k:0, ...d }), run = (d, calls) => G.next(G.setPuzzle(d), calls), kinds = s => s.events.map(e => e.t);
// 1. One step; onto the man with the ball from the front or the side, never from behind.
const his = one({ on:[0,1], pos:[at(1,1), at(1,3)], opp:[at(1,2)], jobs:['press'], side:1 });
assert.equal(G.why(G.setPuzzle(his), 0, String(at(1,2))), ''); assert.equal(G.why(G.setPuzzle(his), 1, String(at(1,2))), 'behind');
assert.deepEqual(run(his, [String(at(1,2)), 'hold']).events[0], { t:'tackle', k:0, i:0, from:at(1,1), at:at(1,2), back:at(1,1) });
// 2. A pass goes in a straight line, diagonal too.
const two = one({ on:[0,2], pos:[at(0,0), at(2,2)], opp:[at(3,4)], jobs:['keep'] });
assert.ok(kinds(run(two, ['pass1','hold'])).includes('pass')); assert.equal(G.why(G.setPuzzle({ ...two, pos:[at(0,0), at(2,1)], opp:[at(3,4), at(2,2), at(2,0), at(3,1), at(1,1)], jobs:Array(5).fill('mark') }), 0, 'pass1'), 'noline');
// 3. Who stands in the line or walks into it takes the ball. Nil passes through.
{ // every place of two of ours and one of theirs
  let cut = 0, came = 0, through = 0;
  for (let q = 0; q < 8000; q++) {
    const p = [q % 20, Math.floor(q / 20) % 20, Math.floor(q / 400)]; if (new Set(p).size < 3) continue;
    for (const id of [2, 1]) { const s = G.setPuzzle(one({ on:[id, 0], pos:p.slice(0, 2), opp:[p[2]], jobs:['press'] })), l = G.line(p[0], p[1]); if (!l?.length) continue;
      if (id === 2 && l.includes(p[2])) { assert.equal(G.why(s, 0, 'pass1'), 'cut'); cut++; continue; }      // he stands in it: not on offer
      const on = l.includes(s.intent.to[0]) || l.includes(p[2]), e = G.next(s, ['pass1','hold']).events[0];
      assert.equal(e.t, on && id === 2 ? 'cut' : 'pass'); if (e.t === 'cut') { assert.ok(e.walked); came++; } if (e.through) through++; }
  }
  assert.ok(cut && came && through);
}
// 4. A shot goes straight up and only a man who already stands in the column stops it. The same for theirs.
const shot = one({ pos:[at(1,3)], opp:[at(0,4)], jobs:['keep'] });
assert.equal(G.setPuzzle(shot).intent.to[0], at(1,4)); assert.equal(run(shot, ['shoot']).outcome, 'won');
assert.equal(G.why(G.setPuzzle({ ...shot, opp:[at(1,4)] }), 0, 'shoot'), 'blocked'); assert.equal(G.why(G.setPuzzle({ ...shot, pos:[at(1,1)] }), 0, 'shoot'), 'range');
// 5. Umut keeps the ball only while he stands still, once a play, a leg each time.
const wall = one({ on:[2], pos:[at(1,2)], opp:[at(1,3)], jobs:['press'] }), kept = run(wall, ['hold']);
assert.deepEqual([kept.side, kept.en[2]], [0, 1]); assert.equal(run({ ...wall, en:[2,2,0,2,4] }, ['hold']).side, 1); assert.equal(run({ ...wall, met:[] }, ['hold']).side, 1);
{ const s = run({ ...wall, opp:[at(1,3), at(0,2)], jobs:['press','press'] }, ['hold']); assert.deepEqual([s.side, s.en[2]], [0, 1]); }

// 6. Rules 6: who gets the ball where he can shoot shoots in the same play (foxes, mirrors, crown). Who stood in the column before the play and still does stops it; who comes in that play is too late.
{ const d = { team:3, on:[0,2], bench:[], pos:[at(0,2), at(1,0)], opp:[at(2,4), at(0,4)], jobs:['press','mid'], side:1, k:0, hearts:[2,2,2,2,2], aim:'keep', limit:3 }, s = G.setPuzzle(d), a = s.intent.acts[0];
  assert.equal(G.row(a.at), 3); assert.deepEqual(a.then, [at(2,2), at(2,1), at(2,0)].map(q => q + G.col(a.at) - 2)); assert.equal(a.shut, -1);
  const n = G.next(s, ['hold','hold']); assert.deepEqual(n.events.at(-2), { t:'theyshoot', i:0, from:a.at, at:G.col(a.at), quick:true }); assert.equal(n.goals[1], 1);
  const late = G.setPuzzle({ ...d, pos:[at(0,2), at(1,1)] }), into = String(a.at - 8); if (G.orders(late, 1).includes(into)) assert.equal(G.next(late, ['hold', into]).goals[1], 1, 'came too late');
  const f = G.setPuzzle({ ...d, team:1 }); assert.ok(f.intent.acts.every(x => x.then === null)); assert.equal(G.next(f, ['hold','hold']).goals[1], 0);
  let shut = 0, open = 0, left = 0;      // over many positions: the field shut is the player who stops it by staying, and leaving opens the column
  for (let q = 0; q < 1500; q++) { const team = 3 + q % 3; let z = G.start({ team, seed:q }); for (let i = 0; i < 3 && !z.outcome; i++) z = G.next(z, look(z).calls);
    if (z.outcome || !z.side || !z.intent.acts[0]?.then) continue; const x = z.intent.acts[0], hold = G.next(z, ['hold','hold','hold']), quick = hold.events.some(e => e.quick); assert.equal(quick, x.shut < 0 && !hold.events.some(e => e.t === 'stop'), 'the arrow says it'); if (x.shut < 0) { open++; continue; } shut++;
    if (G.slots(z).filter(k => x.then.includes(z.pos[k])).length > 1) continue;      // one alone holds the column: when he steps out of it and the ball still arrives, they score
    for (const o of G.orders(z, x.shut)) if (!isNaN(o) && G.col(+o) !== G.col(x.at) && !G.reply(z, x.shut, o).cause) { const m = G.next(z, z.on.map((_, k) => k === x.shut ? o : 'hold')); if (m.events.some(e => (e.t === 'theypass' || e.t === 'run' && e.ball) && e.at === x.at)) { assert.ok(m.events.some(e => e.quick), 'he left and nobody shot'); left++; } } }
  assert.ok(shut > 50 && open > 50 && left > 10, [shut, open, left].join()); }
// 7. Each opponent has its own way: who kicks off, who runs two squares, who shoots on arrival. What people are told about them is said here once.
assert.deepEqual(G.teams.map(t => [t.first ?? 0, t.quick ?? 0, t.far ?? 0, t.sprint ?? 0, t.likes ?? ''].join(' ')), ['0 0 0 0 ', '1 0 0 0 pass', '1 0 1 1 dribble', '1 1 0 0 ', '1 1 0 0 away', '1 1 1 0 ']);
for (const t of G.season) for (let q = 0; q < 40; q++) { const s = G.start({ team:t, seed:q }); assert.equal(s.side, t ? 1 : 0); }
{ let two = 0, runs = 0, ball2 = 0; for (const t of [1,2,5]) for (let q = 0; q < 120; q++) { let s = G.start({ team:t, seed:q }); while (!s.outcome) { s = G.next(s, look(s).calls); for (const [i, v] of (s.intent.via ?? []).entries()) if (v >= 0) { assert.equal(t, 2); assert.equal(G.dist(s.opp[i], s.intent.to[i]), 2); assert.equal(G.dist(v, s.opp[i]), 1); two++; } for (const a of s.intent.acts) if (a.act === 'dribble') { runs++; if (a.path.length === 2) { assert.notEqual(t, 1); ball2++; } } } }
  assert.ok(two > 100 && ball2 > 50 && ball2 < runs); }

clock('rules');
// ----- forecast is the play, for any orders, and nothing changes the position it was given -----
const EVENTS = { tackle:'k,i,from,at,back', move:'k,from,at,ball', stuck:'k,from,at', shot:'k,from,at', noline:'k,x,from,at', cut:'k,x,i,from,at,walked,to', pass:'k,x,from,at,through', mend:'k,x', theyshoot:'i,from,at',
  stop:'k,i,from,at,act', run:'i,from,at,ball', shield:'k,i,from,at', robbed:'k,i,from,at', held:'i,from,at', theypass:'i,j,from,at', snub:'k,x', heart:'k,d,why', goal:'side,i' };
const seen = {}, causes = {}, tones = {};
const freeze = o => { if (o && typeof o === 'object') { Object.values(o).forEach(freeze); Object.freeze(o); } return o; };
let r = 1; const roll = n => { r = Math.imul(r, 1103515245) + 12345 >>> 0; return (r >>> 8) % n; };
function probe(s) {
  freeze(s);
  const n = s.on.length, sub = s.subs && s.bench.length && !roll(12) ? [roll(n), roll(s.bench.length)] : null, t = G.swap(s, sub), calls = G.slots(t).map(k => { const l = G.orders(t, k); return l[roll(l.length)]; });
  const f = G.forecast(s, calls, sub), m = G.next(s, calls, sub);
  assert.deepEqual([f.events, f.acts, f.goals, f.outcome, f.end], [m.events, m.acts, m.goals, m.outcome, m.end]);
  assert.deepEqual([f.ball.side, f.ball.k], [m.end.side, m.end.k]);
  assert.deepEqual(m, G.next(s, calls, sub));
  assert.ok(f.goal < 0 ? m.goals.join() === s.goals.join() : m.goals[f.goal] === s.goals[f.goal] + 1);
  for (const [p, o] of [[m.pos, m.opp], [m.end.pos, m.end.opp]]) assert.equal(new Set([...p, ...o]).size, p.length + o.length, 'two on one square');
  for (const e of m.events) { const { t:name, quick, ...rest } = e; assert.ok(quick === undefined || (name === 'theyshoot' && quick === true)); assert.equal(Object.keys(rest).sort().join(), EVENTS[name].split(',').sort().join(), name); assert.ok(typeof say(t, e) === 'string'); seen[name] = (seen[name] ?? 0) + 1; }
  // Follow the events with the squares alone: they must lead to the end position.
  const ours = t.pos.slice(), them = t.opp.slice(); let side = t.side, k = t.k;
  for (const e of m.events) {
    if (e.t === 'tackle') { ours[e.k] = e.at; them[e.i] = e.back; side = 0; k = e.k; } else if (e.t === 'move') ours[e.k] = e.at; else if (e.t === 'run') them[e.i] = e.at;
    else if (e.t === 'pass') k = e.x; else if (e.t === 'cut') { them[e.i] = e.at; side = 1; k = e.i; } else if (e.t === 'robbed') { ours[e.k] = e.from; them[e.i] = e.at; side = 1; k = e.i; } else if (e.t === 'stop') { side = 0; k = e.k; } else if (e.t === 'theypass') k = e.j;
  }
  assert.deepEqual({ pos:ours, opp:them, side, k }, m.end);
  for (const a of f.asked) if (a.cause) { causes[a.cause] = (causes[a.cause] ?? 0) + 1; assert.ok(G.REMEDY[a.cause] && a.remedy); }
  const k0 = roll(n);
  assert.ok(G.cannot(t, k0).every(o => !G.orders(t, k0).includes(o) && G.why(t, k0, o) === 'spent'));
  for (const o of G.orders(t, k0)) { const e = G.effect(s, calls, k0, o, sub); tones[e.tone + ' ' + e.why] = (tones[e.tone + ' ' + e.why] ?? 0) + 1; assert.ok(['no','good','bad','plain'].includes(e.tone)); assert.equal(G.why(t, k0, o), '');
    if (e.why === 'open') { const m = G.next(s, calls.map((c, k) => k === k0 ? o : c), sub); assert.ok(!m.outcome && m.side === 0 && !G.reply(m, m.k, 'shoot').cause, 'called open, and nobody can or will shoot'); } }
  for (let q = 0; q < 20; q++) assert.equal(G.why(t, k0, String(q)) === '', G.orders(t, k0).includes(String(q)));
  return m;
}
const matches = ALL ? 600 : 120;
for (let q = 0; q < matches; q++) { const d = { team:q % 6, seed:q, on:G.IDS.filter(i => i !== q % 5 && i !== (q + 1 + (q >> 2) % 4) % 5).slice(0, 3) }; let s = G.start(d); while (!s.outcome) s = probe(s); assert.equal(s.turn, G.PLAYS); assert.deepEqual(G.replay(d, copy(s.moves)), s); }
// Every number of ours and theirs, with and without a bench, gifts met or not.
let small = 0;
for (let q = 0; q < (ALL ? 4000 : 700); q++) {
  const n = 1 + q % 3, m = 1 + (q >> 2) % 4, ids = [0,1,2,3,4].sort(() => roll(3) - 1), all = [...Array(20).keys()]; for (let i = 19; i; i--) { const j = roll(i + 1); [all[i], all[j]] = [all[j], all[i]]; }
  const side = roll(2), d = { on:ids.slice(0, n), bench:roll(2) ? [] : ids.slice(n), pos:all.slice(0, n), opp:all.slice(n, n + m), side, k:roll(side ? m : n), jobs:['press','mark','keep','mid','guard'].sort(() => roll(3) - 1).slice(0, m), team:roll(6), limit:4,
    aim:['score','ball','keep'][roll(3)], met:G.GIFTS.filter(() => roll(2)), hearts:Array.from({ length:5 }, () => roll(4)), en:G.squad.map(p => roll(p.max + 1)), ran:Array.from({ length:5 }, () => roll(2)), subs:1 };
  let s = G.setPuzzle(d); const moves = [];
  while (!s.outcome) { if (q % 4 === 0) for (const b of ['new','usual']) choose(s, b); s = probe(s); small++; }
  assert.deepEqual(G.replay(d, s.moves), s);
  const w = { team:q % 6, seed:q, on:d.on, bench:d.bench, jobs:d.jobs, limit:4, score:[1,1], met:d.met }; let z = G.start(w); assert.deepEqual(z.goals, [1,1]); assert.equal(z.subs, d.bench.length ? G.SUBS : 0); while (!z.outcome) z = probe(z);
}
for (const e of Object.keys(EVENTS)) assert.ok(seen[e], 'never seen: ' + e);
assert.deepEqual(Object.keys(causes).sort(), REASONS.filter(x => x && x !== 'spent').sort());
assert.equal(table.misses, 0, 'a question the table does not have');
// Their kick-off never brings a shot you could not answer.
for (let team = 0; team < 6; team++) for (let q = 0; q < 60; q++) { const s = { ...G.start({ team, seed:q, on:[0,1,2] }), side:0, k:0, pos:[at(1,4), 0, 3], opp:[4,5,6,7] }; s.intent = G.scheme(s); const m = G.next(s, ['shoot','hold','hold']); assert.equal(m.goals[0], 1); assert.notEqual(m.intent.acts[0].act, 'shoot'); }
assert.throws(() => G.next(G.start({}), ['pass9','hold','hold'])); assert.throws(() => parse(G.start({}), 'Efe a1'));
// The solver finds a two-play goal and shows it.
{ const s = place({ pos:[at(1,1), at(0,3), at(3,1)], opp:[at(1,4), at(2,4), at(3,4)], jobs:['mark','mark','keep'], hearts:[2,2,2,2,2] }), n = least(s, 3); assert.equal(n, 2); let t = s; for (const c of solution(s, n)) t = G.next(t, c); assert.equal(t.outcome, 'won'); }

// The hint names orders that are on offer, are not refused in vain, and in a puzzle keep the goal within reach.
for (let q = 0; q < 12; q++) { let s = G.start({ team:q % 6, seed:q }); for (let n = 0; n < 6 && !s.outcome; n++) {
  const m = matters(freeze(s)), t = G.swap(s, m.sub); assert.ok(m.keys.length <= 2);
  for (const { k, order, id, loss } of m.keys) { assert.equal(m.calls[k], order); assert.ok(G.orders(t, k).includes(order) && order !== 'hold'); assert.equal(t.on[k], id); assert.ok(loss >= 10); }
  s = G.next(s, m.calls, m.sub); } }
{ const s = place({ pos:[at(1,1), at(0,3), at(3,1)], opp:[at(1,4), at(2,4), at(3,4)], jobs:['mark','mark','keep'], hearts:[2,2,2,2,2] }); let m = matters(s); assert.equal(m.n, 2); assert.ok(m.keys.length);
  const less = m.calls.slice(); less[m.keys[0].k] = 'hold'; if (m.keys[0].loss >= 1000) assert.notEqual(least(G.next(s, less), 1), 1);
  m = matters(G.next(s, m.calls)); assert.equal(m.n, 1); assert.equal(m.keys.map(x => x.order).join(), 'shoot'); }

clock('probes');
// ----- no list of orders learned by heart -----
// The share of an opponent's openings where one fixed list of up to five plays scores first. The list is in steps from where each player stands,
// turned over with the kick-off, and an order that is not on offer becomes standing still. Lists: what the careful coach plays in some of the openings.
const MANY = 1 / 3;
function byHeart(team, on, tries) {
  const L = new Map(), flip = s => G.col(s.pos[s.k]) > 1, turn = (f, x) => f ? -x : x;
  for (let q = 0; q < 400; q++) { const s = G.start({ team, seed:300000 + q, on }), f = flip(s), c = p => (f ? 3 - G.col(p) : G.col(p)) + ':' + G.row(p), id = [...s.pos, ...s.opp].map(c).join(); if (L.has(id)) L.get(id).n++; else L.set(id, { s, f, n:1 }); }
  const all = [...L.values()], lists = new Map();
  for (let q = 0; q < Math.min(tries, all.length); q++) {
    const { s:from, f } = all[q]; let s = from; const l = [];
    while (s.turn < 5 && s.goals.join() === '0,1') { const m = choose(s), t = G.swap(s, m.sub); l.push([m.sub, m.calls.map((o, k) => isNaN(o) ? o : [turn(f, G.col(+o) - G.col(t.pos[k])), G.row(+o) - G.row(t.pos[k])])]); s = G.next(s, m.calls, m.sub); }
    if (s.goals[0]) lists.set(JSON.stringify(l), l);
  }
  const scores = (s, f, l) => { for (const [sub, w] of l) {
    const t = G.swap(s, sub), n = G.next(s, w.map((o, k) => { if (typeof o !== 'string') { const c = G.col(t.pos[k]) + turn(f, o[0]), r = G.row(t.pos[k]) + o[1]; o = c < 0 || c > 3 || r < 0 || r > 4 ? 'hold' : String(at(c, r)); } return G.orders(t, k).includes(o) ? o : 'hold'; }), sub);
    if (n.goals.join() !== '0,1') return n.goals[0] > 0; s = n; } return false; };
  return { openings:all.length, best:Math.max(0, ...[...lists.values()].map(l => all.reduce((a, x) => a + x.n * scores(x.s, x.f, l), 0) / 400)) };
}
const HEART = ALL ? [[0,1,2],[0,2,4],[1,3,4],[2,3,4]] : [[0,1,2]];
for (const team of G.season) for (const on of HEART) { const b = byHeart(team, on, ALL ? 24 : 12); console.log(`${G.teams[team].id.padEnd(8)} ${on.join('')} ${b.openings} openings, the best fixed list scores first in ${pc(b.best, 1)}%`); assert.ok(b.openings >= 40); assert.ok(b.best <= MANY, 'a fixed list works too often'); }
{ // A known bad case: with three shapes only, as before, a list works too often.
  const t = G.teams[0], kick = t.kick; t.kick = [[[0,2],[1,1],[2,1]], [[0,2],[2,1],[3,3]], [[0,2],[2,1],[3,1]]];
  assert.ok(byHeart(0, [0,1,2], 18).best > MANY); t.kick = kick; }

clock('openings');
// ----- after our goal -----
// How often the new-player bot has the ball back one play after they kick off, and how many different kick-offs of that kind there are (squares of ours and their ball, a mirror counts as the same).
// Each opponent gets 250 restarts or more: against one who concedes little, a fixed number of matches holds too few to count the kinds.
// The first opponent hands the ball over on purpose; the second and the fifth did so too, until 2026-12-23.
function restarts(team, n = ALL ? 400 : 150) {
  let all = 0, back = 0; const seen = new Set(), look1 = (s, f) => s.pos.map(f).sort((a, b) => a - b).join() + '/' + f(s.opp[s.k]);
  for (let q = 0; q < n || all < 250 && q < 8 * n; q++) { let s = G.start({ team, seed:7000 + q }), was = false; while (!s.outcome) { const b = s; if (was) { all++; seen.add([look1(s, p => p), look1(s, p => at(3 - G.col(p), G.row(p)))].sort()[0]); } s = G.next(s, look(s).calls); if (was) back += s.end.side === 0; was = s.goals[0] > b.goals[0]; } }
  return { share:back / all, kinds:seen.size, all };
}
for (const t of G.season) { const r = restarts(t); console.log(`${G.teams[t].id.padEnd(8)} after our goal: ball back at once in ${pc(r.share, 1)}% of ${r.all}, ${r.kinds} different kick-offs`); if (t) assert.ok(r.share < .4, G.teams[t].id + ': the ball comes back at once'); assert.ok(r.kinds >= (t < 3 ? 25 : 15)); }      // from the Foxes on fewer places are fair, see V3.md
{ // The second opponent as it was before, with its kick-off shapes of that time.
  const t = G.teams[1], { back, kick } = t; delete t.back; t.near = true; delete t.likes; t.kick = [[[0,2],[1,2],[2,1]], [[3,3],[1,2],[2,2]], [[0,3],[2,1],[1,2]], [[0,2],[2,2],[1,1]], [[0,2],[1,1],[3,1]], [[1,2],[2,2],[0,2]], [[1,2],[3,2],[2,3]], [[1,3],[0,2],[3,2]]];
  const r = restarts(1); assert.ok(r.share > .7 && r.kinds < 20, 'the known bad case'); t.back = back; t.kick = kick; delete t.near; }
// ----- the season -----
const trios = [[0,1,2],[0,1,3],[0,1,4],[0,2,3],[0,2,4],[0,3,4],[1,2,3],[1,2,4],[1,3,4],[2,3,4]], FROM = ALL ? 2000 : 500, SEEDS = ALL ? 24 : 4, ONLY = process.env.TEAM;
let hash;
const zero = () => ({ n:0, won:0, lost:0, conc:0, goals:0, recipe:0, kaan:0, plays:0, dull:0, off:0, offdull:0 });
// Every opponent as on the path: the plays and the score of his match (path.js).
const AS = G.season.map(t => { const { limit, score } = STEPS.find(s => s.id === 'm' + (t + 1)).at; return { limit, score }; });
function match(team, on, seed, bot, m) {
  let s = G.start({ team, on, seed, ...AS[team] }), prev = null;
  while (!s.outcome) {
    const l = bot === 'new' ? look(s) : null, move = l ? { sub:null, calls:l.calls } : choose(s, bot);
    if (l) { m.plays++; m.off += s.side; m.dull += l.dull; m.offdull += s.side && l.dull; }
    if (bot === 'careful' && seed < FROM + 2) { const d = look(move.sub ? G.swap(s, move.sub) : s).dull; m.plays++; m.off += s.side; m.dull += d; m.offdull += s.side && d; }
    if (!s.turn && move.sub) m.kaan += s.bench[move.sub[1]] === 3;
    const n = G.play(s, move);
    if (n.goals[0] > s.goals[0]) { m.goals++; m.recipe += Boolean(prev && !prev.side && G.col(prev.pos[prev.k]) !== G.col(s.pos[s.k])); }
    prev = s; s = n;
  }
  m.n++; m.won += s.outcome === 'won'; m.lost += s.outcome === 'lost'; m.conc += s.goals[1] > 1;
  hash.update(JSON.stringify([s.goals, s.pos, s.opp, s.moves]));
  return s.outcome === 'won';
}
const C = [], O = [], N = [], W = [], B = [], gaps = [], easy = { careless:zero(), preset:zero(), hold:zero() };
const prints = [];
for (const team of G.season) {
  hash = createHash('sha256');
  C.push(zero()); O.push(zero()); N.push(zero()); W.push(zero()); B.push(zero()); let wide = 0; const low = [];
  if (ONLY !== undefined && +ONLY !== team) { gaps.push(0); prints.push(''); continue; }
  for (const on of trios) for (let q = 0; q < SEEDS; q++) { match(team, on, FROM + q, 'walk', W[team]); match(team, on, FROM + q, 'nobench', B[team]); }
  for (const on of trios) { let a = 0, b = 0; for (let q = 0; q < SEEDS; q++) { a += match(team, on, FROM + q, 'careful', C[team]); b += match(team, on, FROM + q, 'obeys', O[team]); } if (a - b >= .2 * SEEDS) wide++; else low.push(on.join('') + ' ' + pc(a - b, SEEDS)); }
  for (let q = 1; q <= 40; q++) match(team, [0,1,2], q, 'new', N[team]);
  for (const b in easy) for (let q = 1; q <= 60; q += 5) for (const on of trios) match(team, on, q, b, easy[b]);
  gaps.push(wide); prints.push(hash.digest('hex').slice(0, 12));
  console.log(`${G.teams[team].id.padEnd(8)} careful ${pc(C[team].won, C[team].n)}% (concedes ${pc(C[team].conc, C[team].n)}%, column change before ${pc(C[team].recipe, C[team].goals)}% of goals, Kaan first ${pc(C[team].kaan, C[team].n)}%)  assumes yes ${pc(O[team].won, O[team].n)}%, 20 points less for ${wide} of 10 trios ${low.join(', ')}  new player bot ${pc(N[team].won, N[team].n)}%, nothing worth calling ${pc(N[team].dull, N[team].plays)}%, without the ball ${pc(N[team].offdull, N[team].off)}%  one player walking alone ${pc(W[team].won, W[team].n)}%  no change ${pc(B[team].won, B[team].n)}%`);
}
const sum = (L, f) => L.reduce((a, m) => a + m[f], 0), share = (L, a, b) => sum(L, a) / sum(L, b);
console.log(`careful: nothing worth calling ${pc(sum(C, 'dull'), sum(C, 'plays'))}%, without the ball ${pc(sum(C, 'offdull'), sum(C, 'off'))}%. new player bot: nothing worth calling ${pc(sum(N, 'dull'), sum(N, 'plays'))}%, without the ball ${pc(sum(N, 'offdull'), sum(N, 'off'))}%. Lose: ${Object.entries(easy).map(([b, m]) => `${b} ${pc(m.lost, m.n)}%`).join(', ')}. column change before ${pc(sum(C, 'recipe'), sum(C, 'goals'))}% of goals`);
// The rules are locked: these change when any result of any of these matches does.
const LOCK = { quick:["5d278e3fb556","83b1ab6ee06f","c5f5ac5a0306","73bc78e20424","0ea0946d98c9","86b4f986a3b7"],
  all:["0f2a0408d0d4","810b328799df","42c695f82174","cb784781228c","0944c703a3d2","2819ab7d9157"] }[ALL ? 'all' : 'quick'];
console.log('prints', JSON.stringify(prints));
if (ONLY === undefined) {
assert.ok(share(C, 'won', 'n') >= .7); assert.ok(share(C, 'won', 'n') - share(O, 'won', 'n') >= .2);
for (const b in easy) assert.ok(easy[b].lost >= .7 * easy[b].n, b + ' loses too little');
// Nothing worth calling: up to version 5 this was asked of the new-player bot (25 and 30%). He never uses the bench, and stamina comes back only there, so his men end up standing still.
// Now it is asked along the matches of the careful coach, on the board after his change. The measure sees this play only, so a play that prepares the next one counts too.
assert.ok(share(C, 'dull', 'plays') <= .3); assert.ok(share(C, 'offdull', 'off') <= .45);
assert.ok(share(N, 'dull', 'plays') > .3, 'the known bad case: nobody ever changed');
// Today's weaknesses, as limits: from the third opponent on one player walking alone wins under 15% (20 with four kick-offs for each three), and from the fourth on the bench is worth 20 points.
const some = (L, from) => L.slice(from).reduce((a, m) => a + m.won, 0) / L.slice(from).reduce((a, m) => a + m.n, 0);
assert.ok(some(W, 2) <= (ALL ? .15 : .2), 'the lone walker is back: ' + some(W, 2)); assert.ok(some(C, 3) - some(B, 3) >= .2, 'the bench is worth nothing: ' + (some(C, 3) - some(B, 3)));
assert.ok(N[0].won <= .65 * 40); assert.ok(N[5].won <= N[0].won);
}
// Two opponents have a limit of their own. Sunday: his match on the path has one fixed three, and over all ten threes 19 points lie between. The Crown: over all ten threes the careful coach wins 63%, with the three the page puts up 72%.
for (const t of G.season) if (C[t].n) { const c = C[t].won / C[t].n; assert.ok(c - O[t].won / O[t].n >= (t ? .2 : .15), G.teams[t].id); if (ALL) { assert.ok(c >= (t === 5 ? .6 : .65) && c <= .97, G.teams[t].id + ' ' + c); assert.ok(gaps[t] >= (t ? 7 : 6), G.teams[t].id + ' gaps'); } }
// A known bad case fails: with the coach who assumes yes in the careful coach's place the line is not met.
assert.ok(sum(O, 'won') < .7 * sum(O, 'n'));
for (const t of G.season) if (prints[t] && LOCK[t]) assert.equal(prints[t], LOCK[t], 'the rules changed: ' + G.teams[t].id);
assert.equal(table.misses, 0);
// ----- the old version is untouched: its modules. (index.html, style.css and the tools may change with the page.) -----
const OLD = {
  'answers.js':'cb33254e2b089fbe',
  'bots.js':'055de2efe2e4055b',
  'club.js':'3effca8d69e6ccbd',
  'main.js':'dd44bded49229e83',
  'people.js':'004d266ff1e53807',
  'pieces.js':'e1ab1fe7f897d706',
  'pitch.js':'f3996500b4f7ef19',
  'sim.js':'e38d9ba0b8ed8c96',
  'sound.js':'97f28438ebf8fc07',
  'words.js':'e2c67a59a585c4c2',
};
for (const [f, h] of Object.entries(OLD)) assert.equal(createHash('sha256').update(readFileSync(new URL('./' + f, import.meta.url))).digest('hex').slice(0, 16), h, f + ' changed');
console.log('events', JSON.stringify(seen), 'refusals', JSON.stringify(causes), 'tones', JSON.stringify(tones));
console.log(`v3 check passed: ${asked} answers, ${matches} matches and ${small} small positions probed, ${(process.cpuUsage().user / 1e6).toFixed(0)} s`);

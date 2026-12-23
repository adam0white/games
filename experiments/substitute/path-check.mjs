// The gate for the path. Run: node experiments/substitute/path-check.mjs     CHECK_ALL=1 for enough matches to hold each one to its aim (some minutes: on a hosted runner).
// Every puzzle is searched in full: it can be solved, not in fewer plays, not without its idea, and a known share of first plays keeps it open.
// Bots say how hard a match is for them. They say nothing about fun.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as G from './v3.js';
import * as P from './path.js';
import { choose, look } from './v3-bots.js';
import { least } from './v3-solve.js';
import { parse } from './v3-play.mjs';
import { stateOf } from './save.js';

const ALL = process.env.CHECK_ALL === '1', copy = x => JSON.parse(JSON.stringify(x)), clock = n => console.log(`${n} ${(process.cpuUsage().user / 1e6).toFixed(1)} s`);
const { STEPS, CHAPTERS } = P, step = id => STEPS.find(s => s.id === id), puzzles = STEPS.filter(s => s.kind === 'puzzle'), matches = STEPS.filter(s => s.kind === 'match');

// ----- full search: every order, every change, any aim -----
const key = (s, n) => [n, s.side, s.k, s.subs, s.pos, s.opp, s.on, s.bench, s.on.concat(s.bench).map(i => s.en[i] + '' + s.hearts[i] + s.sore[i] + s.ran[i])].join('|');
function* plays(s, ask) {
  const subs = [null];
  if (s.subs) for (const k of G.slots(s)) for (const b of s.bench.keys()) subs.push([k, b]);
  for (const sub of subs) {
    const t = G.swap(s, sub), said = ask(t), lists = said.map(Object.keys), all = [];
    (function go(k, calls) { if (k === lists.length) return all.push(calls); for (const o of lists[k]) if (isNaN(o) || !calls.includes(o)) go(k + 1, [...calls, o]); })(0, []);
    for (const calls of all) yield { sub, calls, t, n:G.advance(t, calls, said) };
  }
}
// ban({ s, n, sub }): this play is not allowed.
function solver({ ask = G.council, ban = () => false } = {}) {
  const memo = new Map(), ready = s => { if (s.late) { s.intent = G.scheme(s); s.late = false; } return s; };
  const win = s => {
    if (s.outcome) return s.outcome === 'won';
    const n = s.limit - s.turn, score = s.aim === 'score';
    if (score && n === 1 && !(s.side === 0 && (G.canScore(s) || s.subs))) return false;
    const at = key(s, n); if (memo.has(at)) return memo.get(at);
    ready(s); const later = new Map(); let r = false;
    for (const { t, n:m, sub } of plays(s, ask)) {
      if (m.outcome === 'lost' || ban({ s:t, n:m, sub })) continue;
      if (m.outcome === 'won') { r = true; break; }
      m.late = true; later.set(key(m, n - 1), m);
    }
    if (!r) for (const m of later.values()) if (win(m)) { r = true; break; }
    memo.set(at, r); return r;
  };
  const firsts = s => { const seen = new Map(); for (const p of plays(s, ask)) { const at = p.n.outcome + key(p.n, 0); if (!seen.has(at)) { p.n.late = true; seen.set(at, { ...p, ok:win(p.n) }); } } return [...seen.values()]; };
  return { win, firsts };
}
const make = (at, limit = at.limit) => G.setPuzzle({ ...at, limit });
const shortest = (at, o) => { for (let n = 1; n <= 4; n++) if (solver(o).win(make(at, n))) return n; return 0; };

const R = G.row, C = G.col, has = (n, f) => n.events.some(f), ran = (s, n, f) => G.slots(s).some(k => !isNaN(n.acts[k]) && f(k, +n.acts[k]));
const idea = {
  shot:({ n }) => n.acts.includes('shoot'),
  aside:({ s, n }) => has(n, e => e.t === 'move' && e.ball && R(e.from) === R(e.at)),
  pass:({ n }) => has(n, e => e.t === 'pass'),
  tackleSide:({ n }) => has(n, e => e.t === 'tackle' && R(e.from) === R(e.at)),
  tackle:({ n }) => has(n, e => e.t === 'tackle'),
  diagonal:({ n }) => has(n, e => e.t === 'pass' && C(e.from) !== C(e.at) && R(e.from) !== R(e.at)),
  two:({ s, n }) => ran(s, n, (k, q) => G.dist(s.pos[k], q) === 2),
  efeBack:({ s, n }) => ran(s, n, (k, q) => s.on[k] === 0 && R(q) < R(s.pos[k])),
  through:({ n }) => has(n, e => e.t === 'pass' && e.through),
  mend:({ n }) => has(n, e => e.t === 'mend'),
  stays:({ n }) => has(n, e => e.t === 'shield'),
  arrow:({ n }) => has(n, e => e.t === 'stop'),
  change:({ sub }) => Boolean(sub),
  sideways:({ s, n }) => ran(s, n, (k, q) => R(q) === R(s.pos[k])),
  nilPass:({ s, n }) => has(n, e => e.t === 'pass' && s.on[e.k] === 1),
};
// needs: without these it cannot be solved. line: my own hand-played solution, one text a play, nobody refuses in it. no: a coach who takes every yes for granted thinks it is quicker.
const proof = {
  '1.1':{ needs:['shot'], line:['Efe shoot'] }, '1.2':{ needs:['aside','shot'], line:['Efe b3','Efe shoot'] }, '1.3':{ needs:['pass'], line:['Ela pass Efe','Efe shoot'] }, '1.4':{ needs:['tackleSide'], line:['Umut c3'] },
  '2.1':{ needs:['diagonal'], line:['Ela pass Efe','Efe shoot'] }, '2.2':{ needs:['two','pass'], line:['Kaan a4','Umut pass Kaan','Kaan shoot'], no:true }, '2.3':{ needs:['efeBack','pass'], line:['Efe a2, Umut b4','Efe pass Umut, Umut c4','Umut shoot'], no:true },
  '3.1':{ needs:['through'], line:['Nil pass Efe','Efe shoot'] }, '3.2':{ needs:['shot'], line:['Efe c3','Efe shoot'] }, '3.3':{ needs:['mend','nilPass'], line:['Efe pass Nil','Nil pass Efe, Efe d3','Efe shoot'] },
  '4.1':{ needs:['stays'], line:['Nil b3','Nil b4, Umut pass Nil','Nil shoot'] }, '4.2':{ needs:['arrow','sideways'], line:['Efe c3, Umut b3'] }, '4.3':{ needs:['change','through'], line:['Nil pass Ela; sub Efe>Nil','Ela shoot'] },
  '5.1':{ needs:['efeBack','pass'], line:['Efe c3, Ela c2','Efe b3, Ela pass Efe','Efe shoot'], no:true }, '5.2':{ needs:['sideways'], line:['Kaan c2','Ela b2',''] }, '5.3':{ needs:['aside','pass'], line:['Umut c3, Ela b3','Umut pass Ela, Ela b4','Ela shoot'] },
  '6.1':{ needs:['tackle','pass'], line:['Umut b2','Umut pass Efe','Efe shoot'] }, '6.2':{ needs:['change'], line:['Umut a4; sub Efe>Umut','Umut b4, Ela c3','Umut shoot'] }, '6.3':{ needs:['two','pass'], line:['Kaan c4','Umut pass Kaan','Kaan shoot'], no:true },
  r1:{ needs:['tackle','pass'], line:['Efe c2, Umut a4','Efe pass Umut','Umut shoot'] }, r2:{ needs:['two','aside','diagonal'], line:['Umut d2, Kaan a5','Umut pass Kaan','Kaan shoot'] }, r3:{ needs:['nilPass','pass'], line:['Efe c3, Nil pass Umut','Umut pass Efe','Efe shoot'], no:true },
  r4:{ needs:['stays'], line:['Nil b3','Nil b4, Umut pass Nil','Nil shoot'] }, r5:{ needs:['arrow'], line:['Nil c3, Umut a4','Nil c4, Umut b4','Nil shoot'] }, r6:{ needs:['arrow','aside'], line:['Nil d3','Nil d4, Umut c4','Umut b4','Umut shoot'] },
};
assert.deepEqual(Object.keys(proof), puzzles.map(s => s.id));
// The share of different first plays that keep the aim open. 1.1 is one order on an empty pitch, shown by the guide: no floor there.
const band = s => s.id === '1.1' ? [0,1] : s.chapter === 1 ? [.2,.6] : s.chapter <= 3 ? [.08,.3] : s.chapter <= 6 ? [.025,.17] : [.01,.08];
for (const st of puzzles) {
  const s = make(st.at), p = proof[st.id], w = solver(), f = w.firsts(s), good = f.filter(x => x.ok), share = good.length / f.length, [lo, hi] = band(st), n = shortest(st.at);
  assert(good.length, st.id + ' cannot be solved');
  if (st.at.aim === 'score') assert.equal(n, st.at.limit, st.id + ' has a play to spare');
  assert(share >= lo && share <= hi, `${st.id}: ${good.length} of ${f.length} first plays keep it open`);
  for (const x of p.needs) assert(!solver({ ban:idea[x] }).win(make(st.at)), `${st.id} can be solved without ${x}`);
  if (p.no) assert(shortest(st.at, { ask:G.obeys }) < n, st.id + ': nobody says no');
  if (st.at.aim === 'score' && !st.at.subs) assert.equal(least(make(st.at), 4), n, st.id + ': the other search disagrees');
  let q = P.setup(P.fresh(), st.id);
  for (const text of p.line) { const m = parse(q, text), t = G.swap(q, m.sub); for (const k of G.slots(t)) assert.equal(G.reply(t, k, m.calls[k]).cause, '', `${st.id}: ${text}`); q = G.play(q, m); }
  assert.equal(q.outcome, 'won', st.id + ': the hand-played line');
  assert(st.at.on.length <= 3 && st.at.opp.length <= 4);
  assert.equal(st.hints.length, 2); assert(st.hints[0].text && G.slots(s).includes(st.hints[0].k));
  const h = st.hints[1]; if (h.order) assert(good.some(x => !x.sub && x.calls[h.k] === h.order && !G.reply(s, h.k, h.order).cause), st.id + ': the hint does not lead there'); else assert(st.at.subs && h.text);
  if (st.guide) for (const o of st.guide.orders) assert(good.some(x => x.calls[st.guide.k] === o), st.id + ': the guide does not lead there');
  console.log(st.id.padEnd(4), st.at.aim.padEnd(5), st.at.limit, 'plays, first plays', `${good.length}/${f.length}`.padEnd(6), 'needs', p.needs.join(' '));
}
assert.equal(new Set(puzzles.map(s => JSON.stringify([s.at.pos, s.at.opp]))).size, puzzles.length);
for (const id of ['1.1','1.2']) assert.equal(step(id).at.aim, 'score');
assert(['score','ball','keep'].every(a => puzzles.some(s => s.at.aim === a)));
// What a puzzle says has to be so: the pass that looks open in 3.2 is walked into, and in 5.2 one play later is too late.
const at32 = make(step('3.2').at), cut = G.forecast(at32, ['pass1','hold']).cut; assert(cut?.walked); assert.equal(cut.i, 0);
const at52 = make(step('5.2').at); let late = G.next(at52, ['hold','hold']); assert(G.theyScore(late)); late = G.next(late, ['6','hold']); assert.equal(late.goals[1], 1);
// Known bad cases the search has to refuse.
assert(!solver().win(make(step('1.2').at, 1))); assert(solver().win(make({ ...step('3.1').at, opp:[14,15] }))); assert(!solver({ ban:idea.through }).win(make(step('3.1').at)));
assert(solver({ ban:idea.through }).win(make({ ...step('3.1').at, opp:[14,15] })), 'without a man between them any pass does');
clock('puzzles');

// ----- texts -----
const texts = [...STEPS.flatMap(s => [s.title, s.goal, s.line, s.win, s.guide?.text, ...s.hints.map(h => h.text)]), ...CHAPTERS.flatMap(c => [c.name, c.about]), P.daily('2026-12-27').title].filter(Boolean);
for (const x of texts) {
  assert.deepEqual(Object.keys(x), ['en','tr']);
  for (const t of [x.en, x.tr]) assert(t.trim() === t && t && !/[—–]|\u0307|  /.test(t) && t.length <= 120, t);
  assert(!/(Efe|Nil|Umut|Kaan|Ela)['’]/.test(x.tr), 'a suffix on a name: ' + x.tr);
}
for (const s of STEPS) { assert(s.title.en.length <= 30 && s.title.tr.length <= 30, s.id); assert(s.line.en.length <= 100 && s.line.tr.length <= 100, s.id); }
assert.equal(new Set(STEPS.map(s => s.title.en)).size, STEPS.length); assert.equal(new Set(STEPS.map(s => s.title.tr)).size, STEPS.length);

// ----- the path -----
assert.deepEqual(CHAPTERS.flatMap(c => c.steps), STEPS.map(s => s.id)); assert.deepEqual(CHAPTERS.slice(0, 6).map(c => c.steps.at(-1)), ['m1','m2','m3','m4','m5','m6']);
CHAPTERS.slice(0, 6).forEach((c, i) => { assert.equal(c.team, i); for (const id of c.steps) assert.equal(step(id).at.team, i); });
assert.deepEqual(STEPS.filter(s => s.joins !== null).map(s => s.joins), [0,4,2,3,1]);
const wonState = id => ({ ...P.setup(P.fresh(), id), outcome:'won' }), lostState = id => ({ ...P.setup(P.fresh(), id), outcome:'lost' });
{
  let p = P.fresh();
  for (const [i, s] of STEPS.entries()) {
    assert.equal(P.nextStep(p), s.id); if (STEPS[i + 1]) assert(!P.isOpen(p, STEPS[i + 1].id));
    const here = P.people(p), met = P.gifts(p);
    assert(s.at.on.every(k => here.includes(k)) && (s.at.bench ?? []).every(k => here.includes(k)) && s.must.every(k => here.includes(k)), s.id + ': somebody is not here yet');
    assert.deepEqual([...s.at.met].sort(), [...met].sort(), s.id + ': the gifts taught so far');
    const lost = P.finish(p, s.id, lostState(s.id)); assert.equal(P.failed(lost.p, s.id), 1); assert.deepEqual({ ...lost.p, tries:p.tries }, p);
    const r = P.finish(p, s.id, wonState(s.id)); assert.deepEqual(P.finish(r.p, s.id, wonState(s.id)), { p:r.p, news:[] });
    const next = STEPS[i + 1]; assert.deepEqual(r.news.filter(n => n.t === 'joins').map(n => n.id), next && next.joins !== null ? [next.joins] : []); assert.deepEqual(r.news.filter(n => n.t === 'gift').map(n => n.gift), s.teaches ? [s.teaches] : []);
    p = r.p;
  }
  assert.equal(P.nextStep(p), null); assert.equal(p.wins, 12);
}
{ // Left open after three failed tries: the path and the person still come, and a later win moves nothing twice.
  let p = P.fresh(); for (const id of ['1.1','1.2']) p = P.finish(p, id, wonState(id)).p;
  assert.deepEqual(P.pass(p, '1.3').p, p); for (let i = 0; i < 3; i++) p = P.finish(p, '1.3', lostState('1.3')).p;
  const r = P.pass(p, '1.3'); assert.equal(P.nextStep(r.p), '1.4'); assert(P.people(r.p).includes(4) && P.people(r.p).includes(2)); assert.deepEqual(P.finish(r.p, '1.3', wonState('1.3')).news, []);
  p = r.p; p = P.finish(p, '1.4', wonState('1.4')).p; for (let i = 0; i < 5; i++) p = P.finish(p, 'm1', lostState('m1')).p; assert.deepEqual(P.pass(p, 'm1').p, p, 'a match has to be won');
}
const upTo = (id, more = {}) => ({ ...P.fresh(), done:STEPS.slice(0, STEPS.findIndex(s => s.id === id)).map(s => s.id), ...more });
{ // Hearts, grudges, talks, the heart of a moment.
  const p = upTo('m4', { hearts:[1,2,1,2,1] }), s = { ...P.setup(p, 'm4', { on:[4,0,2], seed:9 }), outcome:'won', hearts:[0,3,2,1,2], sore:[-1,-1,-1,-1,-1] };
  assert.deepEqual(s.on, [0,2,4]); assert.deepEqual(s.bench, [1,3]);
  const w = P.finish(p, 'm4', s).p; assert.deepEqual(w.hearts, [1,2,2,1,2]); assert(w.talk);
  assert.deepEqual(P.talks({ ...w, sore:[-1,0,-1,-1,-1] }), [{ t:'listen', id:0, other:-1 }, { t:'listen', id:3, other:-1 }, { t:'settle', id:1, other:0 }]);
  const t = P.talk(w, P.talks(w)[0]); assert.equal(t.hearts[0], 2); assert.deepEqual(P.talks(t), []); assert.deepEqual(P.talk(t, { t:'listen', id:3 }), t);
  const e = P.easeWith(p, 'm4', 2); assert.equal(e.hearts[2], 2); assert.deepEqual(P.easeWith(e, 'm4', 2), e); assert.deepEqual(P.easeWith(w, 'm4', 2), w);
  assert.deepEqual(P.setup(p, 'm2', { on:[0,1,2] }).on, [0,1,3], 'who has to start starts'); assert.deepEqual(P.setup(p, 'm1', { on:[1,3,4] }).on, [0,2,4]); assert.deepEqual(P.setup(p, 'm1').bench, []);
  for (const s of matches) assert(P.setup(P.fresh(), s.id, { seed:1 }).on.length === 3);      // the squad page asks before anybody is there
}
{ // Whatever is in the storage, clean() makes a path of it; two copies join in either order.
  let seed = 7; const rnd = n => (seed = (seed * 48271) % 2147483647) % n, junk = () => [null, 1, 'm1', NaN, [], {}, -4, 'x', 2.5, true, [9], '__proto__'][rnd(12)];
  for (const x of [undefined, null, 5, 'a', [], {}, { v:2 }]) assert.deepEqual(P.clean(x), P.fresh());
  const some = () => { let p = P.fresh(); for (const s of STEPS.slice(0, rnd(STEPS.length + 1))) { if (rnd(4) === 0 && s.kind === 'puzzle') { p.tries[s.id] = 3; p = P.pass(p, s.id).p; } else p = P.finish(p, s.id, { ...wonState(s.id), hearts:[0,0,0,0,0].map(() => rnd(4)) }).p; if (p.talk && rnd(2)) p = P.talk(p, P.talks(p)[0]); } const n = P.nextStep(p); return n?.[0] === 'm' && rnd(2) ? P.easeWith(p, n, 0) : p; };
  for (let i = 0; i < 1500; i++) {
    const x = { v:1, done:[junk(), junk()], passed:junk(), tries:rnd(2) ? { '1.1':junk(), zz:3 } : junk(), eased:[junk()], wins:junk(), hearts:[junk(), junk()], sore:junk(), talk:junk() }, c = P.clean(x);
    assert.deepEqual(P.clean(copy(c)), c); P.nextStep(c); P.people(c); P.talks(c); P.setup(c, 'm3', { seed:2 });
  }
  for (let i = 0; i < 300; i++) { const a = some(), b = some(), c = some(); assert.deepEqual(P.clean(copy(a)), a); assert.deepEqual(P.merge(a, a), a); assert.deepEqual(P.merge(a, b), P.merge(b, a)); assert.deepEqual(P.merge(P.merge(a, b), c), P.merge(a, P.merge(b, c))); assert(a.done.every(id => P.merge(a, b).done.includes(id))); }
}
clock('path');

// ----- today's match -----
assert.equal(P.daily('2026-12-26'), null); assert.equal(P.daily('x'), null); assert.equal(P.daily('2027-02-31x'), null); assert.equal(P.daily('2026-12-27').args.team, 1);
const days = Array.from({ length:60 }, (_, i) => new Date(Date.parse('2026-12-27') + i * 864e5).toISOString().slice(0, 10)), hash = x => createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0, 16);
assert.equal(new Set(days.map(d => P.daily(d).args.team + '/' + P.daily(d).args.on)).size, 42, 'every opponent with every three before anything comes back');
// The second print was made again on 2026-12-23, before the first day anybody could play (2026-12-27): v3.js got eight kick-off shapes for each opponent
// instead of three, so the same days start from other squares. From 2026-12-27 on neither print may change.
assert.equal(hash(days.map(P.daily)), '88a4db4058f577de', 'a day that people can already have played has changed');
assert.equal(hash(days.slice(0, 14).map(d => { const s = G.start(P.daily(d).args); return [s.pos, s.opp, s.side, s.k, s.intent.to]; })), '39d5b1c6fa453132', 'the kick-off of a day has changed');

// ----- matches by bots -----
const newBot = s => ({ calls:look(s).calls, sub:null }), move = (s, bot) => bot === 'new' ? newBot(s) : choose(s, bot);
const playOut = (s, bot) => { while (!s.outcome) { const m = move(s, bot); s = G.play(s, m); } return s; };
function rate(first, bot, n) { let w = 0; for (let i = 0; i < n; i++) w += playOut(first(5000 + i), bot).outcome === 'won'; return Math.round(100 * w / n); }
const TRIOS = [[0,1,2],[0,1,3],[0,1,4],[0,2,3],[0,2,4],[0,3,4],[1,2,3],[1,2,4],[1,3,4],[2,3,4]];
{ // The three that are measured are the three the page puts up for a player who changes nobody: who must start, then the last three (coach.js), then the step's own.
  let kept = [];
  for (const st of matches) {
    const on = st.choose ? [...new Set([...st.must, ...kept, ...st.at.on])].slice(0, 3).sort((a, b) => a - b) : st.at.on;
    assert.deepEqual(on, st.at.on, st.id + ': another three starts for a player who changes nobody'); if (st.choose) kept = on;
  }
}
// What a new player should win, from the first match to the sixth. Within 8 points with CHECK_ALL=1; the quick run has too few matches for that: it only finds a match that has become very different.
const AIM = { m1:50, m2:45, m3:38, m4:32, m5:27, m6:22 }, nNew = ALL ? 1000 : 60, nDeep = ALL ? 200 : 12, near = ALL ? 8 : 16, won = {};
for (const st of matches) {
  const p = upTo(st.id), first = seed => P.setup(p, st.id, { seed }), a = won[st.id] = rate(first, 'new', nNew), b = rate(first, 'careful', nDeep), c = rate(first, 'obeys', nDeep), early = st.id in AIM;
  console.log(`${st.id} ${G.teams[st.at.team].id.padEnd(7)} ${st.goal.en.padEnd(34)} ${st.at.on.join('')} new ${a} careful ${b} assumes-yes ${c}`);
  assert(st.at.score[0] === 0 && st.at.score[1] <= 1, 'never a goal up');
  if (early) assert(Math.abs(a - AIM[st.id]) <= near, `${st.id}: a new player wins ${a}%, not about ${AIM[st.id]}`);
  assert(b >= (!ALL ? 45 : early ? 75 : 60), `${st.id}: careful ${b}`);      // 12 matches of a coach who wins 80% can come out near 50
  if (st.id !== 'm1') assert(b - c >= 20, `${st.id}: people make no difference, ${b} against ${c}`);
  if (!early && ALL) assert(a > 10 && a < won['m' + st.id[1]], `${st.id}: new ${a}, at the first meeting ${won['m' + st.id[1]]}`);
}
if (ALL) for (const id of ['m2','m3']) for (const on of TRIOS) {      // the first two matches with a choice: no three that a player can pick is a wall
  const st = step(id), p = upTo(id); if (!on.every(i => P.people(p).includes(i)) || !st.must.every(i => on.includes(i))) continue;
  const a = rate(seed => P.setup(p, id, { on, seed }), 'new', 300); console.log(`${id} with ${on.join('')}: new ${a}`); assert(a >= 15, `${id} with ${on.join('')} is a wall`);
}
{ // Known bad cases: the first match as it was before (8 plays, a goal down), and with Ela, Kaan and Umut.
  const old = rate(seed => G.start({ ...step('m1').at, limit:8, score:[0,1], seed }), 'new', 200), bad = rate(seed => G.start({ ...step('m1').at, on:[2,3,4], seed }), 'new', 60);
  console.log(`m1 a goal down in 8 plays: new ${old}; with Ela, Kaan and Umut: new ${bad}`); assert(old < AIM.m1 - 16 && bad < AIM.m1 - 16);
}
clock('matches');

// ----- your moment -----
{
  const MOST = { score:.3, keep:.7 }, SLICE = 400;      // sets of three orders one slice may try; three players with everything on offer have fewer
  let asked = 0, against = 0, offered = 0, keeps = 0, slow = 0, slice = 0, most = 0, lines = new Set();
  for (const { id } of matches) for (let i = 0; i < (ALL ? 40 : 4); i++) {
    const s = playOut(P.setup(upTo(id), id, { seed:900 + i }), 'new'); if (s.outcome === 'won') { assert.equal(P.moment(s), null); continue; }
    asked++; against += s.goals[1] > step(id).at.score[1];
    const t0 = performance.now(), m = P.moment(copy(s)); slow = Math.max(slow, performance.now() - t0);
    const g = P.searchMoment(copy(s)); let r; for (;;) { const t1 = performance.now(); r = g.next(); slice = Math.max(slice, performance.now() - t1); if (r.done) break; most = Math.max(most, r.value); }
    assert.deepEqual(r.value, m); if (!m) continue;
    offered++; lines.add(m.plays);
    const q = copy(m.state), f = solver().firsts(q), share = f.filter(x => x.ok).length / f.length;
    assert(share > 0 && share <= MOST[m.aim], `${id}/${i}: ${share}`); assert(q.puzzle && q.limit - q.turn === m.plays && m.turn === q.turn + 1 && q.subs === 0);
    // What the player really did from there does not meet the aim; "stop it" is said only where they really scored, in the last of these plays.
    let x = q, z = G.start(s.args); for (const mv of s.moves.slice(q.turn, q.turn + m.plays)) { if (mv.sub || x.outcome) break; x = G.play(x, mv); } assert.notEqual(x.outcome, 'won');
    if (m.aim === 'keep') { keeps++; for (const mv of s.moves.slice(0, q.limit - 1)) z = G.play(z, mv); assert.equal(G.play(z, s.moves[q.limit - 1]).goals[1], z.goals[1] + 1); }
    assert.deepEqual(stateOf({ from:q, moves:[] }), q);
  }
  console.log(`moment: ${offered} of ${asked} matches not won, ${keeps} to stop a goal (they scored in ${against}), plays ${[...lines]}; slowest search ${slow.toFixed(0)} ms, slowest slice ${slice.toFixed(1)} ms, most plays tried in a slice ${most}`);
  assert(offered >= asked * (ALL ? .7 : .6)); if (ALL) assert(keeps >= against * .5); assert(keeps > 0 && offered > keeps); assert(most > 0 && most <= SLICE);
  assert.equal(P.moment(null), null); assert.equal(P.moment(G.start()), null); assert.deepEqual(P.searchMoment(null).next(), { value:null, done:true });
}
clock('all good');

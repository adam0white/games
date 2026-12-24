// The gate for the path. Run: node experiments/substitute/path.check.mjs     CHECK_ALL=1 for enough matches to hold each one to its aim (some minutes: on a hosted runner).
// Every puzzle is searched in full: it can be solved, not in fewer plays, not without its idea, and a known share of first plays keeps it open.
// Bots say how hard a match is for them. They say nothing about fun.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import * as G from './v3.js';
import * as P from './path.js';
import { choose, look, every, worth } from './v3-bots.js';
import { least } from './v3-solve.js';
import { parse } from './v3-play.mjs';
import { stateOf } from './save.js';

const ALL = process.env.CHECK_ALL === '1', copy = x => JSON.parse(JSON.stringify(x)), clock = n => console.log(`${n} ${(process.cpuUsage().user / 1e6).toFixed(1)} s`);
// The parts of the work are dealt out to several processes, one for each processor and at most four. PARTS=1 does it all in one. Every part is done by exactly one of them, and one fault fails the run.
const [PART, OF] = (process.env.PART ?? '').split('/').map(Number); let dealt = 0; const turn = () => !OF || dealt++ % OF === PART;
if (!OF) {
  const n = Math.max(1, Number(process.env.PARTS) || Math.min(4, availableParallelism())), codes = n < 2 ? [] : await Promise.all(Array.from({ length:n }, (_, i) => new Promise(done => spawn(process.execPath, [...process.execArgv, process.argv[1]], { env:{ ...process.env, PART:i + '/' + n }, stdio:['ignore', 'inherit', 'inherit'] }).on('exit', (code, signal) => done(code ?? signal)))));
  if (codes.length) { console.log(codes.every(c => c === 0) ? 'all parts good' : 'a part failed: ' + codes); process.exit(codes.every(c => c === 0) ? 0 : 1); }
}
const { STEPS, CHAPTERS } = P, step = id => STEPS.find(s => s.id === id), puzzles = STEPS.filter(s => s.kind === 'puzzle'), matches = STEPS.filter(s => s.kind === 'match');

// The new-player bot takes the first of the plays it finds equally good, so one kick-off is one match. With a source of chance it takes any of them: a first match has only twelve kick-offs.
const chance = a => n => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return Math.floor(((t ^ t >>> 14) >>> 0) / 4294967296 * n); };
const newBot = (s, pick) => ({ calls:look(s, pick).calls, sub:null });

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
  passToRun:({ s, n }) => has(n, e => e.t === 'pass' && has(n, m => m.t === 'move' && m.at === e.at)),
  inTheWay:({ s, n }) => has(n, e => e.t === 'held'),
  early:({ s, n }) => { if (s.turn || n.side !== 1 || n.outcome) return false; return G.scheme(n).acts.some(a => a.then && a.shut >= 0 && n.pos[a.shut] !== s.pos[a.shut]); },      // in the first play somebody goes to a column where the ball comes down one play later with a shot at once
  // One of ours without the ball draws the keeper: had he stayed where he was, the keeper would now go to another column.
  keeperLed:({ s, n }) => { const i = n.jobs.indexOf('guard'); if (n.outcome || i < 0) return false; const to = C(G.scheme(n).to[i]);
    return G.slots(n).some(k => { if (k === n.k && n.side === 0 || n.pos[k] === s.pos[k]) return false; const pos = n.pos.slice(); pos[k] = s.pos[k]; return new Set([...pos, ...n.opp]).size === pos.length + n.opp.length && C(G.scheme({ ...n, pos }).to[i]) !== to; }); },
  nilPass:({ s, n }) => has(n, e => e.t === 'pass' && s.on[e.k] === 1),
};
// needs: without these it cannot be solved. line: my own hand-played solution, one text a play, nobody refuses in it. no: a coach who takes every yes for granted thinks it is quicker.
const proof = {
  '1.1':{ needs:['shot'], line:['Efe shoot'] }, '1.2':{ needs:['aside','shot'], line:['Efe b3','Efe shoot'] }, '1.3':{ needs:['pass','passToRun'], line:['Efe b3, Ela pass Efe','Efe shoot'] }, '1.4':{ needs:['tackleSide'], line:['Umut c3'] },
  '1.5':{ needs:['pass','passToRun','inTheWay'], line:['Efe d3, Umut pass Efe, Ela b3','Efe shoot'] }, '1.6':{ needs:['tackle','pass'], line:['Umut c2','Umut pass Efe','Efe shoot'] },
  '2.2':{ needs:['two','pass'], line:['Kaan a4','Umut pass Kaan','Kaan shoot'], no:true }, '2.3':{ needs:['efeBack','pass'], line:['Efe a2, Umut b4','Efe pass Umut, Umut c4','Umut shoot'], no:true },
  '3.1':{ needs:['through','passToRun'], line:['Efe a4, Nil pass Efe','Efe shoot'] }, '3.2':{ needs:['shot'], line:['Efe a3','Efe shoot'] }, '3.3':{ needs:['mend','nilPass'], line:['Efe pass Nil','Nil pass Efe, Efe a3','Efe shoot'] }, '5.3':{ needs:['aside','pass'], line:['Ela c2','Efe b3, Ela pass Efe','Efe shoot'] },
  '4.1':{ needs:['stays'], line:['Nil b3','Nil b4, Umut pass Nil','Nil shoot'] }, '4.2':{ needs:['arrow','sideways'], line:['Efe c3, Umut b3'] }, '4.3':{ needs:['change','pass','passToRun'], line:['Umut b4, Ela pass Umut; sub Efe>Umut','Umut shoot'] },
  '5.1':{ needs:['efeBack','keeperLed'], line:['Efe d2, Ela c4','Efe d3','Efe shoot'] }, '5.2':{ needs:['early'], line:['Umut a2',''] },
  '6.1':{ needs:['tackle','pass'], line:['Umut b2','Umut pass Efe','Efe shoot'] }, '6.2':{ needs:['change'], line:['Umut c4; sub Efe>Umut','Umut d4','Umut shoot'] },
  '6.4':{ needs:['pass','passToRun','keeperLed'], line:['Efe b3, Umut c2, Nil pass Efe','Efe b4','Efe shoot'] },
  r1:{ needs:['tackle','pass'], line:['Efe c2, Umut a4','Efe pass Umut','Umut shoot'] }, r2:{ needs:['two','aside','diagonal'], line:['Umut d2, Kaan a5','Umut pass Kaan','Kaan shoot'] }, r3:{ needs:['nilPass','pass'], line:['Efe a3, Nil pass Umut','Efe b3, Umut pass Efe','Efe shoot'], no:true },
  r4:{ needs:['stays'], line:['Nil b3','Nil b4, Umut pass Nil','Nil shoot'] }, r5:{ needs:['arrow'], line:['Nil c3','Nil c4, Umut b4','Nil shoot'] }, r6:{ needs:['arrow'], line:['Nil b4, Umut c3','Nil a4, Umut c2','Umut pass Nil','Nil shoot'] },
};
assert.deepEqual(Object.keys(proof).sort(), puzzles.map(s => s.id).sort());
// The share of different first plays that keep the aim open. 1.1 is one order on an empty pitch, shown by the guide: no floor there.
// 1.3 and 1.5 have one plan: a lead shows the orders of it, one after the other.
const band = s => s.id === '1.1' ? [0,1] : s.lead ? [.02,.2] : s.chapter === 1 ? [.2,.6] : s.chapter <= 3 ? [.08,.3] : s.chapter <= 6 ? [.025,.17] : [.01,.08];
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
const at32 = make(step('3.2').at), cut = G.forecast(at32, ['pass1','hold']).cut; assert(cut?.walked); assert.equal(cut.i, 1, 'number 2, as the win and the hint say');
{ // 5.2: the shot comes in the play in which the ball arrives, and from row 4, where only the Foxes shoot. Whoever goes into the column in that play is too late; whoever was there one play before stops it.
  const s = make(step('5.2').at), idle = G.next(s, ['hold','hold']), a = idle.intent.acts[0]; assert(a.then && a.shut < 0); assert.equal(R(a.at), 3); assert.equal(C(a.at), 0, 'column K, as the hint says'); assert.equal(s.intent.acts[0].at, G.sq(0, 4), 'K5, as the hint says');
  const all = G.orders(idle, 1).filter(o => !isNaN(o) && C(+o) === 0 && +o < a.at); assert(all.length); for (const o of all) assert.equal(G.next(idle, ['hold', o]).goals[1], 1, 'too late');
  const n = G.next(s, ['hold','4']); assert(n.intent.acts.some(x => x.then && x.shut === 1)); assert.equal(G.next(n, ['hold','hold']).goals[1], 0);
}
// 1.3: without the run the pass does not help. 1.5: all three act, and without Ela in the way number 2 takes the pass. 6.4: all three act, and the one who leads the keeper away never has the ball. 5.3: when the ball changes column the keeper is one play behind it.
{
  const s = make(step('1.5').at), f = solver().firsts(s).filter(x => x.ok); assert(f.every(x => !x.calls.includes('hold')), '1.5: somebody can stand around');
  const go = c => { const n = G.next(s, c); return n.k >= 0 && n.side === 0 ? n.on[n.k] : null; }; assert.equal(go(['11','pass0','9']), 0); assert.equal(go(['11','pass0','hold']), null); assert.equal(G.forecast(s, ['11','pass0','hold']).cut?.i, 1, 'number 2 is the one the lead names');
  const x3 = solver().firsts(make(step('1.3').at)).filter(x => x.ok); assert(x3.length && x3.every(x => x.calls[0] === '9' && x.calls[1] === 'pass0'));
  const x6 = solver().firsts(make(step('6.4').at)).filter(x => x.ok); assert(x6.length && x6.every(x => !x.calls.includes('hold')), '6.4: somebody can stand around');
  let u = make(step('6.4').at); for (const c of [['9','pass0','6'],['13','hold','hold'],['shoot','hold','hold']]) { assert.notEqual(u.on[u.k], 2); u = G.next(u, c); } assert.equal(u.outcome, 'won');
  const k = G.next(make(step('5.3').at), ['hold','6']), n = G.next(k, ['9','pass0']); assert.equal(C(k.intent.to[0]), C(k.pos[k.k])); assert.equal(C(n.opp[0]), C(k.pos[k.k])); assert(G.canScore(n));
  for (const st of puzzles) { const n = make(st.at).intent.acts.filter(a => a.act !== 'hold').length; if (n < 2) for (const x of [st.line, st.guide, ...[st.lead ?? []].flat(), ...st.hints].flatMap(y => [y?.en ?? y?.text?.en, y?.tr ?? y?.text?.tr])) assert(!/\barrows? [AB]\b|\bon [AB]\b|\b[AB] oku/.test(x ?? ''), st.id + ': the pitch shows no letter, ' + x); }      // letters stand on the pitch only when he has two arrows
  for (const st of STEPS) if (st.lead) { const x = solver().firsts(make(st.at)); assert(st.kind === 'puzzle' && !st.guide && x.some(y => y.ok && [st.lead].flat().every(l => !l.order || y.calls[l.k] === l.order)), st.id + ': the lead does not lead there'); }
}
// Known bad cases the search has to refuse.
assert(!solver().win(make(step('1.2').at, 1))); assert(!solver({ ban:idea.through }).win(make(step('3.1').at)));
assert(solver({ ban:idea.through }).win(make({ ...step('3.1').at, opp:[19,14,4] })), 'without a man between them any pass does');
{ // 3.1 before 2026-12-23: Nil passes, Efe shoots, nothing to find. Now a pass to where he stands is not on offer, and one run of the four is right.
  const old = make({ ...step('3.1').at, pos:[8,11], opp:[9,15], jobs:['mark','mark'] }); assert(solver({ ban:idea.passToRun }).win(old), 'the known bad case');
  const s = make(step('3.1').at), ok = solver().firsts(s).filter(x => x.ok); assert.notEqual(G.next(s, ['hold','pass0']).side === 0 && G.next(s, ['hold','pass0']).k, 0, 'a pass to where he stands does not get there'); assert.deepEqual([...new Set(ok.map(x => x.calls[0]))], ['12']); }
clock('puzzles');

// ----- texts -----
const texts = [...STEPS.flatMap(s => [s.title, s.goal, s.line, s.win, s.guide?.text, ...[s.lead ?? []].flat().map(l => l.text), ...s.hints.map(h => h.text)]), ...P.SAYS.flat().map(x => x[1]), ...P.PEACE.filter(Boolean).flat(), ...CHAPTERS.flatMap(c => [c.name, c.about]), P.daily('2026-12-30').title].filter(Boolean);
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
if (turn()) {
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
if (turn()) { // Left open after three failed tries: the path and the person still come, and a later win moves nothing twice.
  let p = P.fresh(); for (const id of ['1.1','1.2']) p = P.finish(p, id, wonState(id)).p;
  assert.deepEqual(P.pass(p, '1.3').p, p); for (let i = 0; i < 3; i++) p = P.finish(p, '1.3', lostState('1.3')).p;
  const r = P.pass(p, '1.3'); assert.equal(P.nextStep(r.p), '1.4'); assert(P.people(r.p).includes(4) && P.people(r.p).includes(2)); assert.deepEqual(P.finish(r.p, '1.3', wonState('1.3')).news, []);
  p = r.p; p = P.finish(p, '1.4', wonState('1.4')).p; for (let i = 0; i < 5; i++) p = P.finish(p, 'm1', lostState('m1')).p; assert.deepEqual(P.pass(p, 'm1').p, p, 'a match has to be won');
}
const upTo = (id, more = {}) => ({ ...P.fresh(), done:STEPS.slice(0, STEPS.findIndex(s => s.id === id)).map(s => s.id), ...more });
// As a player comes to a match with nobody talked to. 3.3 mends what Nil holds against Efe. After it she is sore only when a pass to her was refused in the match before.
const PEACEFUL = [-1,-1,-1,-1,-1], arrive = id => STEPS.findIndex(s => s.id === id) > STEPS.findIndex(s => s.id === '3.3') ? upTo(id, { sore:PEACEFUL }) : upTo(id);
if (turn()) { // A grudge: 3.3 ends it and the end is carried on; goals of Efe make none; a refused pass in a match does.
  const mended = P.finish(upTo('3.3'), '3.3', { ...wonState('3.3'), sore:PEACEFUL }).p; assert.equal(mended.sore[1], -1); assert.equal(P.setup(mended, 'm3').sore[1], -1);
  // The refused pass itself: Efe on row 3 keeps the ball, and Nil is sore at him. A match won in that state carries it on. (A refused pass costs the ball, so the bots do not win after one. The page plays no refused order either.)
  const refused = G.next(G.setPuzzle({ team:2, met:['long'], on:[0,1], pos:[8,6], opp:[19], jobs:['keep'], side:0, k:0, limit:3, sore:PEACEFUL }), ['pass1','hold']); assert(refused.events.some(e => e.t === 'snub')); assert.equal(refused.sore[1], 0);
  let efe = 0, snub = 0;
  for (const id of ['m3','m4','m6']) for (let i = 0; i < 60; i++) { let z = P.setup(upTo(id, { sore:PEACEFUL }), id, { seed:i }), last = 0; const pick = chance(i); while (!z.outcome) { z = G.play(z, (i % 3 === 1 ? newBot(z, pick) : choose(z, 'careful'))); for (const e of z.events) last = e.t === 'snub' ? 1 : e.t === 'mend' ? 0 : last; if (z.bench.includes(1)) last = 0; }      // a play on the bench ends it, too
    if (z.outcome !== 'won') continue; const w = P.finish(upTo(id, { sore:PEACEFUL }), id, z).p; assert.equal(w.sore[1] >= 0, Boolean(last)); snub += P.finish(upTo(id, { sore:PEACEFUL }), id, { ...z, sore:refused.sore }).p.sore[1] === 0; efe += z.sore[1] < 0 && w.last.did[0].includes('goals'); }
  assert(snub > 5, 'a grudge from a refused pass is not carried on'); assert(efe > 5, 'matches in which Efe scored more than once and nobody is sore'); console.log(`a grudge from a refused pass is carried on after all ${snub} wins; ${efe} wins with two or more goals by Efe and none`);
}
if (turn()) { // Hearts, grudges, talks, the heart of a moment.
  const p = upTo('m4', { hearts:[1,2,1,2,1] }), s = { ...P.setup(p, 'm4', { on:[4,0,2], seed:9 }), outcome:'won', hearts:[0,3,2,1,2], sore:[-1,-1,-1,-1,-1] };
  assert.deepEqual(s.on, [0,2,4]); assert.deepEqual(s.bench, [1,3]);
  const w = P.finish(p, 'm4', s).p; assert.deepEqual(w.hearts, [1,2,2,1,2]); assert(w.talk);
  assert.deepEqual(P.talks({ ...w, sore:[-1,0,-1,-1,-1] }).map(({ t, id, other, who, gives }) => ({ t, id, other, who, gives })), [{ t:'listen', id:0, other:-1, who:0, gives:{ heart:1 } }, { t:'listen', id:3, other:-1, who:3, gives:{ heart:1 } }, { t:'settle', id:1, other:0, who:1, gives:{ peace:0 } }]);
  const t = P.talk(w, P.talks(w)[0]); assert.equal(t.hearts[0], 2); assert.deepEqual(P.talks(t), []); assert.deepEqual(P.talk(t, { t:'listen', id:3 }), t);
  const e = P.easeWith(p, 'm4', 2); assert.equal(e.hearts[2], 2); assert.deepEqual(P.easeWith(e, 'm4', 2), e); assert.deepEqual(P.easeWith(w, 'm4', 2), w);
  assert.deepEqual(P.setup(p, 'm2', { on:[0,1,2] }).on, [0,1,3], 'who has to start starts'); assert.deepEqual(P.setup(p, 'm1', { on:[1,3,4] }).on, [0,2,4]); assert.deepEqual(P.setup(p, 'm1').bench, []);
  for (const s of matches) assert(P.setup(P.fresh(), s.id, { seed:1 }).on.length === 3);      // the squad page asks before anybody is there
}
if (turn()) { // Whatever is in the storage, clean() makes a path of it; two copies join in either order.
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
const DAYS = ['beb7954fbf11617d','c65a41d316e674d7','36fad77a599aed52'];
assert.equal(P.daily('2026-12-29'), null); assert.equal(P.daily('x'), null); assert.equal(P.daily('2027-02-31x'), null); assert.equal(P.daily('2026-12-30').args.team, 1);
const days = Array.from({ length:60 }, (_, i) => new Date(Date.parse('2026-12-30') + i * 864e5).toISOString().slice(0, 10)), hash = x => createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0, 16);
assert.equal(new Set(days.map(d => P.daily(d).args.team + '/' + P.daily(d).args.on)).size, 42, 'every opponent with every three before anything comes back');
// Made again on 2026-12-24, before the first day anybody could play: the seeds now come from a list, and the opponents are those of rules 6. The first day is 2026-12-30 (it was 2026-12-27; the table moved with it, so the prints stayed). From 2026-12-30 on no print may change.
const long = Array.from({ length:42 * 14 }, (_, i) => new Date(Date.parse('2026-12-30') + i * 864e5).toISOString().slice(0, 10)), prints = [hash(long.map(P.daily)),
  hash(days.slice(0, 14).map(d => { const s = G.start(P.daily(d).args); return [s.pos, s.opp, s.side, s.k, s.intent.to]; })),
  hash(days.slice(0, 14).map(d => { const { args } = P.daily(d); return Array.from({ length:args.limit - 1 }, (_, t) => P.picture(args, args.seed, t + 1)); }))];
console.log('daily', JSON.stringify(prints));
assert.deepEqual(prints, DAYS, 'a day that people can already have played has changed');
{ // Names in the daily behave as on the path: the same jobs, the same row they shoot from, the same arrows.
  for (const c of CHAPTERS.slice(0, 6)) for (const id of [c.steps.at(-1), 'n' + (c.team + 1)]) { const a = step(id).at; assert.equal(a.team, c.team); assert.equal(a.jobs, undefined, id + ': another ' + c.id + ' than in the daily'); }
  const n = new Set(long.slice(0, 42 * 12).map(d => { const { args } = P.daily(d); return [args.team, args.on, args.seed].join('/'); })).size; console.log(`daily: ${n} different matches in the first ${42 * 12} days`); assert(n >= 42 * 8);
}

// ----- matches by bots -----
const playOut = (s, bot, pick) => { while (!s.outcome) s = G.play(s, bot === 'new' ? newBot(s, pick) : choose(s, bot)); return s; };
function rate(first, bot, n) { let w = 0; for (let i = 0; i < n; i++) w += playOut(first(5000 + i), bot, chance(i * 7919 + 17)).outcome === 'won'; return Math.round(100 * w / n); }
const TRIOS = [[0,1,2],[0,1,3],[0,1,4],[0,2,3],[0,2,4],[0,3,4],[1,2,3],[1,2,4],[1,3,4],[2,3,4]];
if (turn()) { // The three that are measured are the three the page puts up for a player who changes nobody: who must start, then the last three (coach.js), then the step's own.
  let kept = [];
  for (const st of matches) {
    const on = st.choose ? [...new Set([...st.must, ...kept, ...st.at.on])].slice(0, 3).sort((a, b) => a - b) : st.at.on;
    assert.deepEqual(on, st.at.on, st.id + ': another three starts for a player who changes nobody'); if (st.choose) kept = on;
  }
}
// Three questions about every match, on kick-offs out of a list (5000 and up), not on the chosen ones: can a careful coach win it, does it need people, and is it more than one player walking alone.
// new: takes the best play of the next one and changes nobody. one: sees one play ahead, changes too. nobench: careful, without changes. walk: one player with the ball goes forward, the others stand still.
// With 100 matches a share can be 9 points off, with 24 of them 20: hence the wider limits of the short run.
const nDeep = ALL ? 100 : 24, argsOf = st => P.setup(arrive(st.id), st.id, { seed:1 }).args, any = st => { const args = argsOf(st); return seed => G.start({ ...args, seed }); }, slack = ALL ? 0 : 12, drift = {};
const TODAY = (id, x, slack = ALL ? 0 : 12) => { const late = !['m1','m2'].includes(id), bad = [];      // the limits, as a function so that a match that breaks them can be shown to fail
  if (x.careful < 65 - slack) bad.push('too hard'); if (x.careful - x.obeys < 20) bad.push('people make no difference'); if (x.hold > 5) bad.push('standing still wins'); if (x.careless > 30) bad.push('carelessness wins');
  if (x.walk > (late ? 15 : 22) + slack) bad.push('the lone walker'); if (late && x.careful - x.nobench < 20) bad.push('the bench is worth nothing'); if (late && x.one > 55 + slack) bad.push('one play ahead is enough'); return bad; };
const LAZY = ['guard','mark','mark','mark'];      // nobody of them comes for the ball
const measure = (first, n) => Object.fromEntries(['careful','nobench','one','walk','obeys','hold','careless'].map(b => [b, rate(first, b, n)]));
for (const st of matches) { if (!turn()) continue;
  const early = st.id[0] === 'm', x = early ? measure(any(st), nDeep) : { careful:rate(any(st), 'careful', nDeep), obeys:rate(any(st), 'obeys', nDeep), walk:rate(any(st), 'walk', nDeep) }; drift[st.id] = x;
  console.log(`${st.id} ${G.teams[st.at.team].id.padEnd(7)} ${st.goal.en.padEnd(34)} ${st.at.on.join('')} ${Object.entries(x).map(([b, v]) => b + ' ' + v).join('  ')}`);
  assert(st.at.score[0] === 0 && st.at.score[1] <= 1, 'never a goal up');
  if (early) assert.deepEqual(TODAY(st.id, x), [], st.id); else { assert(x.careful >= 50 - slack, st.id + ': careful ' + x.careful); assert(x.walk <= 30, st.id + ': walk ' + x.walk); }
}
if (turn()) { // The chosen kick-offs, all of them: the first try is won by careful play and never by one player alone or by standing still; a coach who sees one play ahead wins half of them,
  // and clearly more of the kinder ones, where standing still still wins nothing. In the first two matches somebody new wins at least eight of the twelve kinder ones.
  const p = id => arrive(id), out = (args, bot) => playOut(G.start(args), bot).outcome === 'won';
  for (const st of matches.filter(s => s.opens)) {
    const base = P.setup(p(st.id), st.id, { seed:1 }).args, soft = P.setup({ ...p(st.id), tries:{ [st.id]:1 } }, st.id, { seed:1 }).args, kind = st.kinder.opens ?? st.opens;
    const n = bot => st.opens.filter(seed => out({ ...base, seed }, bot)).length, k = bot => kind.filter(seed => out({ ...soft, seed }, bot)).length;
    const x = { careful:n('careful'), one:n('one'), walk:n('walk'), hold:n('hold') }, y = { one:k('one'), new:k('new'), hold:k('hold') };
    console.log(`${st.id} first try, ${st.opens.length} kick-offs: ${Object.entries(x).map(([b, v]) => b + ' ' + v).join('  ')}; the kinder try, ${kind.length}: ${Object.entries(y).map(([b, v]) => b + ' ' + v).join('  ')}`);
    assert.deepEqual([x.careful, x.walk, x.hold, y.hold], [st.opens.length, 0, 0, 0], st.id); assert(x.one >= st.opens.length * .4 && x.one <= st.opens.length * .6, st.id + ': one ' + x.one); assert(y.one / kind.length >= x.one / st.opens.length + .15, st.id + ': the kinder try is not kinder');
    if (st.kinder.opens) assert(y.new >= kind.length * 2 / 3, st.id + ': the kinder try is not kinder for somebody new: ' + y.new);
  }
}
if (ALL) for (const id of ['m2','m3']) for (const on of TRIOS) {      // the first two matches with a choice: how the careful coach does with every three that a player can pick
  if (!turn()) continue; const st = step(id), p = arrive(id); if (!on.every(i => P.people(p).includes(i)) || !st.must.every(i => on.includes(i))) continue;
  const { args } = P.setup(p, id, { on, seed:1 }), a = rate(seed => G.start({ ...args, seed }), 'careful', 60); console.log(`${id} with ${on.join('')}: careful ${a}`); assert(a >= 45, `${id} with ${on.join('')} is a wall`);
}
if (turn()) { // Known bad cases: the matches of rules 5 (0-0 in six plays, everybody rested with three stamina, a play of standing still gives one back) are in V3.md with their figures. What can be shown with today's rules:
  // the Mirrors a goal down with eight plays (n5 before 2026-12-24), the third with six plays from 0-0, the fourth and the third with stamina that never ends, and the second with nobody who presses: there one player walks alone.
  const st = step('m3'), was = measure(seed => G.start({ ...argsOf(st), limit:6, score:[0,0], seed }), nDeep), old = rate(seed => G.start({ ...argsOf(step('n5')), score:[0,1], seed }), 'careful', nDeep);
  const free = measure(seed => G.start({ ...argsOf(step('m2')), jobs:LAZY, seed }), nDeep), max = G.squad.map(x => x.max); G.squad.forEach(x => { x.max = 99; }); const rested = measure(seed => G.start({ ...argsOf(step('m4')), en:[99,99,99,99,99], seed }), nDeep), alone = measure(seed => G.start({ ...argsOf(st), en:[99,99,99,99,99], seed }), nDeep); G.squad.forEach((x, i) => { x.max = max[i]; });
  console.log(`known bad cases: the Mirrors a goal down with eight plays, careful ${old}; m3 as six plays from 0-0 ${JSON.stringify(was)}: ${TODAY('m3', was)}; m4 with stamina that never ends ${JSON.stringify(rested)}: ${TODAY('m4', rested)}; m3 the same ${JSON.stringify(alone)}: ${TODAY('m3', alone)}; m2 with nobody who presses ${JSON.stringify(free)}: ${TODAY('m2', free)}`);
  assert.deepEqual([argsOf(st).team, argsOf(step('m4')).team, argsOf(step('n5')).team], [2,3,4], 'the cases are about other matches');
  // Shown without slack, so that no case hangs on one match of 24.
  assert(old < 50, 'not hard any more: ' + old); assert(TODAY('m3', was).includes('one play ahead is enough')); for (const [id, x, why] of [['m4', rested, 'the bench is worth nothing'], ['m3', alone, 'the bench is worth nothing'], ['m2', free, 'the lone walker']]) assert(TODAY(id, x).includes(why), id + ': ' + why);
}
if (turn()) { // The threat. At a goal down nobody who plays badly wins, so wins say nothing about it. What says it: goals let in by standing still, and matches lost by carelessness, from the Bus on.
  const threat = (id, more) => { const n = 100, args = { ...argsOf(step(id)), ...more }; let goals = 0, lost = 0; for (let i = 0; i < n; i++) { goals += playOut(G.start({ ...args, seed:5000 + i }), 'hold').goals[1] - args.score[1]; lost += playOut(G.start({ ...args, seed:5000 + i }), 'careless').outcome === 'lost'; } return { goals:goals / n, lost:100 * lost / n }; };
  const weak = x => x.goals < .8 || x.lost < 70, ids = ['m2','m3','m4','m5','m6'], now = ids.map(id => threat(id));
  // Known bad case: we always kick off, as in rules 5, and nobody of theirs comes for the ball. Without the second half it is not bad any more: since a presser goes beside the ball, standing still loses it.
  const first = G.teams.map(x => x.first); G.teams.forEach(x => { x.first = 0; }); const before = ids.slice(0, 2).map(id => threat(id, { jobs:LAZY })); G.teams.forEach((x, i) => { x.first = first[i]; });
  const say = l => l.map((x, i) => `${ids[i]} ${x.goals.toFixed(2)} and ${x.lost}%`).join(', '); console.log(`threat, goals let in by standing still and matches lost by carelessness: ${say(now)}; the known bad case, we always kick off and nobody presses: ${say(before)}`);
  now.forEach((x, i) => assert(!weak(x), ids[i] + ': no threat')); before.forEach((x, i) => assert(weak(x), ids[i] + ': the known bad case'));
}
// ----- traits, restarts, the talk after a match -----
if (turn()) { // What about[] says of each opponent is what its jobs do.
  const jobs = id => G.teams[step(id).at.team].jobs, n = (id, j) => jobs(id).filter(x => x === j).length;
  assert(jobs('m1').includes('mid')); assert(jobs('m2').includes('keep')); assert.equal(n('m3', 'press'), 3); assert.deepEqual(G.teams.map(t => t.shoots === 3), [false,false,false,true,false,false], 'only the Foxes shoot from row 4'); assert(jobs('m5').includes('guard')); assert.equal(n('m5', 'mark'), 2); assert.equal(n('m6', 'press'), 3); assert(jobs('m6').includes('guard'));
  for (const i of [3,4,6]) assert.deepEqual(step('m' + i).at.score, [0,1]); for (const i of [1,2,5]) assert.deepEqual(step('m' + i).at.score, [0,0]);
  // Only one of the six has that keeper, or that many who run to the ball or stay with a man, except the last one, who joins two of the others.
  assert.deepEqual([1,2,3,4,5,6].map(i => jobs('m' + i).find(x => ['keep','mid','guard'].includes(x))), ['mid','keep','keep','mid','guard','guard']);
  for (const i of [1,2,3,4,5]) { const a = step('m' + i), b = step('n' + i); assert.notDeepEqual([a.at.limit, a.at.score, a.at.en], [b.at.limit, b.at.score, b.at.en]); }
}
if (turn()) { // m1: what its line says is so in every play with our ball: the keeper's arrow ends in a middle column. Not when he takes a ball next to him, and not when somebody stands in his way.
  const line = step('m1').line.en; assert(/keeper wants to be in the middle/.test(line)); let n = 0, reach = 0, edge = 0, goals = 0;
  for (let i = 0; i < (ALL ? 300 : 60); i++) { let z = P.setup(arrive('m1'), 'm1', { seed:i }); const pick = chance(i); while (!z.outcome) { const b = z, g = z.jobs.indexOf('mid');
    if (z.side === 0) { n++; const o = z.opp[g], q = o + (C(o) ? -1 : 1), busy = [...z.pos, ...z.opp, ...z.intent.to.filter((_, k) => k !== g)].includes(q); if (![1,2].includes(C(z.intent.to[g]))) { reach++; assert(G.dist(o, z.pos[z.k]) === 1 || busy && z.intent.to[g] === o, 'the keeper leaves the middle'); } }
    z = G.play(z, i % 2 ? newBot(z, pick) : choose(z, 'careful')); if (z.goals[0] > b.goals[0]) { goals++; edge += [0,3].includes(C(b.pos[b.k])); } } }
  console.log(`m1: the keeper goes to a middle column in ${n - reach} of ${n} plays with our ball, in ${reach} he takes a ball next to him or somebody is in his way; ${edge} of ${goals} goals at the edge`); assert(reach < n * .1); assert(edge > goals * .5);      // each of them has its reason, asked for above; 23 of 304 with the kick-offs of rules 6
}
// ----- no goal before the third play -----
// Every set of orders, with and without every change: can a goal of ours fall in play 1 or 2?
const takes = s => s.side === 0 && G.canScore(s) && !G.reply(s, s.k, 'shoot').cause, now = s => takes(s) || s.side === 0 && s.subs > 0 && s.bench.some((_, b) => takes(G.swap(s, [s.k, b])));
function soon(s) {
  if (now(s)) return true;
  const subs = [null]; if (s.subs) for (const k of G.slots(s)) for (const b of s.bench.keys()) subs.push([k, b]);
  for (const sub of subs) { const t = G.swap(s, sub); for (const [, n] of every(t, G.council(t))) if (n.goals[1] === s.goals[1] && now(n)) return true; }
  return false;
}
{ // The kick-offs of each match are dealt out one list at a time, and the days in four lots: with CHECK_ALL=1 this is most of the work.
  const threes = st => { const here = P.people(arrive(st.id)); return st.choose ? TRIOS.filter(t => t.every(i => here.includes(i)) && st.must.every(i => t.includes(i))) : [st.at.on]; };
  // Can it be won? The careful bot does it, or a search that keeps the 60 best positions after each play finds a way. Both play it out, so a yes is a proof.
  let searched = 0;
  const found = s0 => { searched++; let layer = [s0]; while (layer.length) { const next = new Map(); for (const s of layer) { const subs = [null]; if (s.subs) for (const k of G.slots(s)) for (const b of s.bench.keys()) subs.push([k, b]);
    for (const sub of subs) { const t = G.swap(s, sub); for (const [, n] of every(t, G.council(t))) { if (n.outcome === 'won') return true; if (!n.outcome) next.set(n.turn + n.goals.join() + n.assist + '|' + key(n, 0), n); } } }
    layer = [...next.values()].map(n => [worth(n), n]).sort((a, b) => b[0] - a[0]).slice(0, 60).map(x => x[1]); for (const n of layer) { n.intent = G.scheme(n); n.moves = []; } } return false; };
  const wins = s => playOut(s, 'careful').outcome === 'won' || found({ ...s, moves:[] }), even = h => ({ hearts:[h,h,h,h,h], sore:PEACEFUL });
  // As setup() makes it, with this seed: s.opens and s.again are asked for themselves.
  const at = (st, on, h, seed, late) => { const p = late ? { ...arrive(st.id), done:STEPS.map(s => s.id), ...even(h) } : { ...arrive(st.id), ...even(h) }; return G.start({ ...P.setup(p, st.id, { on }).args, seed }); };
  let tried = 0, old = 0; const at3 = c => G.sq(c, 2);
  for (const st of matches) for (const [name, seeds] of [['opens', st.opens], ['again', st.again]]) {
    if (!seeds) { assert(name === 'opens' && st.id[0] === 'n'); continue; }
    if (!turn()) continue;
    assert.equal(new Set(seeds).size, seeds.length); assert(seeds.length >= 12, st.id);
    for (const [i, seed] of seeds.entries()) { const late = name === 'again' && st.id[0] === 'm'; assert(P.twins({ ...st.at, on:st.at.on }, seed) <= (st.id === 'm1' ? 1 : 0), `${st.id}/${seed}: two restarts look alike`);
      if (!ALL && (i + matches.indexOf(st)) % 9) continue;
      for (const on of late ? (st.choose ? TRIOS.filter(t => st.must.every(i => t.includes(i))) : [st.at.on]) : threes(st)) { for (const h of [1,2,3]) { tried++; assert(!soon(at(st, on, h, seed, late)), `${st.id}/${seed} with ${on}: a goal before play 3`); } if (ALL || name === 'opens') assert(wins(at(st, on, 1, seed, late)), `${st.id}/${seed} with ${on}: nobody wins`); } }
    if (st.id === 'm1') for (const seed of seeds) assert([1,2].includes(C(at(st, st.at.on, 1, seed).opp[G.teams[0].jobs.indexOf('mid')])), 'm1: the keeper stands in a middle column at kick-off');
  }
  for (let lot = 0; lot < 4; lot++) if (turn()) for (const [i, d] of (ALL ? long.slice(0, 42 * 12) : days.slice(0, 14)).entries()) { if (i % 4 !== lot) continue; const { args } = P.daily(d); tried++; assert(!soon(G.start(args)), d + ': a goal before play 3'); assert(wins(G.start(args)), d); assert.equal(P.twins(args, args.seed), 0, d); }
  // The known bad case: kick-offs as they fall when nobody asks whether they are fair, the ball on row 3 with us. Ours at the start is only m1, so the restarts of a match are put there.
  // Theirs stand on row 4, the keeper on row 5, in columns drawn by chance instead of one a column.
  const dealt = (q, z) => { const c = chance(q), used = []; return z.jobs.map(j => { let o; do o = G.sq(c(4), j === 'mid' ? 4 : 3); while (used.includes(o)); used.push(o); return o; }); };
  const spoiled = turn(); if (spoiled) for (let q = 0; q < 36; q++) { const z = at(step('m1'), step('m1').at.on, 1, q); const w = { ...z, pos:[at3(0), at3(1), at3(3)], k:0, opp:dealt(q, z), side:0 }; w.intent = G.scheme(w); old += soon(w); }
  console.log(`no goal before play 3: ${tried} kick-offs with every order and every change; ${searched} of them the careful bot does not win and the search does` + (spoiled ? `; of 36 dealt without asking, ${old} allow one` : '')); if (spoiled) assert(old > 2);
}
if (turn()) { // The kick-offs of a first win: what sets the opponent apart is there on the way to the careful coach's first goal.
  const keep = z => z.jobs.findIndex(j => ['keep','mid','guard'].includes(j)), kc = z => C(z.opp[keep(z)]);
  const goal = s => { const h = [s]; while (!s.outcome && h.length < 9) { const b = s; s = G.play(s, choose(s, 'careful')); h.push(s); if (s.goals[0] > b.goals[0]) return { h, n:h.length - 1, col:C(b.pos[b.k]) }; if (s.goals[1] > b.goals[1]) return null; } return null; };
  const led = f => f.h.slice(1, f.n).some((x, j) => kc(x) !== kc(f.h[j])) && kc(f.h[f.n - 1]) !== f.col, crossed = f => new Set(f.h.slice(0, f.n).filter(x => x.side === 0).map(x => C(x.pos[x.k]))).size > 1;
  const near = z => z.side === 0 ? z.jobs.filter((j, i) => j === 'press' && G.dist(z.intent.to[i], z.pos[z.k]) < G.dist(z.opp[i], z.pos[z.k])).length : 0;
  // m4: in the first plays an arrow of theirs goes on to a shot from row 4: the ball arrives and he shoots at once.
  const far = s => { for (let j = 0; j < 5 && !s.outcome; j++) { if (s.side === 1 && s.intent.acts.some(a => a.then && R(a.at) === 3)) return true; s = G.play(s, choose(s, 'careful')); } return false; };
  const shows = { m1:(s, f) => [0,3].includes(f.col), m2:(s, f) => crossed(f), m3:(s, f) => crossed(f) && f.h.slice(0, f.n).some(z => near(z) > 1), m4:s => far(s),
    m5:(s, f) => led(f) && f.h.slice(1, f.n).some(x => x.events.some(e => e.t === 'move' && !e.ball)), m6:(s, f) => led(f) && f.h.slice(1, f.n).some(x => x.events.some(e => e.t === 'pass')) };
  const share = (id, seeds) => seeds.filter(seed => { const s = G.start({ ...P.setup(arrive(id), id).args, seed, hearts:[1,1,1,1,1], sore:PEACEFUL }), f = goal(s); return (f || id === 'm4') && shows[id](s, f); }).length / seeds.length, out = [];
  for (const { id, opens } of matches) { if (!opens) continue;
    assert.equal(share(id, opens), 1, id + ': a kick-off that does not show it');
    const any = share(id, Array.from({ length:ALL ? 60 : 24 }, (_, i) => 5000 + i)); out.push(`${id} ${Math.round(any * 100)}%`); }
  console.log(`kick-offs that show what sets the opponent apart: all of the chosen ones, of any others ${out.join(', ')}`); assert(out.filter(x => +x.match(/ (\d+)/)[1] < 85).length >= 5, 'the test lets everything through');
}
if (turn()) { // Which kick-off comes: those of the first win until it is won, then the others; another one after a match not won. The restarts are those worked out before.
  for (const { id, opens, again } of matches) { const p = arrive(id), all = (q, n) => [...new Set(Array.from({ length:n }, (_, seed) => P.setup(q, id, { seed }).args.seed))].sort((a, b) => a - b), sorted = x => x.slice().sort((a, b) => a - b);
    assert.deepEqual(all(p, 60), sorted(opens ?? again)); assert.deepEqual(all({ ...p, done:[...p.done, id] }, 60), sorted(again));
    // After a match not won: the kinder list or a goal better, and the goal says the score. Until it is won, not after.
    const q = { ...p, tries:{ [id]:1 } }, easy = P.easier(q, id), st = step(id); assert.equal(P.easier(p, id), null); assert(easy.line.en && easy.line.tr); assert.equal(P.easier({ ...q, done:[...q.done, id] }, id), null); const { args } = P.setup(q, id, { seed:3 });
    if (easy.opens) { assert.deepEqual(all(q, 60), sorted(easy.opens)); assert(!easy.opens.some(x => opens.includes(x))); assert.deepEqual(args.score, st.at.score); }
    else { assert.deepEqual(args.score, easy.score); assert.equal(easy.score[0] - easy.score[1], st.at.score[0] - st.at.score[1] + 1); assert.notDeepEqual(P.goalOf(q, id), st.goal); assert.notEqual(args.seed, P.setup(p, id, { seed:3 }).args.seed); }
    assert.deepEqual(P.goalOf(p, id), st.goal); assert.deepEqual(stateOf({ from:P.setup(q, id, { seed:3 }), moves:[] }).goals, args.score); }
  // Since rules 6 a restart is also asked whether the people as they are now, with the stamina they have left, can keep their shots out. So the restarts worked out before are those of rested people:
  // most come like that, others are dealt again. What a player sees is asked for itself: in the matches of the chosen kick-offs a second restart hardly ever looks like an earlier one.
  let real = 0, same = 0, second = 0, alike = 0; for (const { id, opens, again } of matches) for (const bot of ['obeys','careful']) for (const seed of opens ?? again) { const { args } = P.setup(arrive(id), id, { seed:1 }), seen = []; let z = G.start({ ...args, seed });
    while (!z.outcome) { const was = z.goals[0]; z = G.play(z, choose(z, bot)); if (z.goals[0] === was || z.outcome || z.on.length < 3) continue;
      const x = P.pictureOf(z); real++; same += x === P.picture(args, seed, z.turn); if (seen.length) { second++; alike += seen.includes(x); } seen.push(x); } }
  console.log(`${same} of ${real} restarts in real matches are those that were worked out before; ${second} were the second or third of their match and ${alike} looked like an earlier one`); assert(real > 100 && same > real * .6 && second > 20 && alike <= second * .05);
}
if (turn()) { // A match played again: everybody can do what he or she has learned since. The first time it has the gifts taught so far.
  const end = { ...P.fresh(), done:STEPS.map(s => s.id) };
  for (const { id, at } of matches) { assert.deepEqual([...P.setup(arrive(id), id).met].sort(), [...at.met].sort(), id); assert.deepEqual([...P.setup(end, id).met].sort(), ['long','pace','shield','vision'], id + ' played again: a gift is missing'); }
  assert.deepEqual(P.setup(upTo('5.1'), 'm2').met, P.setup(end, 'm2').met); assert(step('m2').at.met.length < 4, 'the scene tells nothing');
}
if (turn()) { // Every line of a talk is true of the match that was played.
  let seen = new Set();
  for (let i = 0; i < (ALL ? 200 : 80); i++) { const id = ['m3','m4','m6'][(i >> 2) % 3], p = upTo(id);   // m6 too: at m3 and m4 one of ours hardly ever scores twice
    const s = playOut(P.setup(p, id, { seed:300 + i }), ['obeys','careful','nobench','one'][i % 4]); if (s.outcome !== 'won') continue;
    const w = P.finish(p, id, s).p, did = w.last.did, goals = [0,0,0,0,0], on = [0,0,0,0,0], got = [0,0,0,0,0], setup = [0,0,0,0,0]; let z = G.start(s.args), from = -1;
    for (const m of s.moves) { const t = G.swap(z, m.sub); t.on.forEach(id => on[id]++); z = G.play(z, m); for (const e of z.events) { if (e.t === 'goal' && !e.side) { goals[t.on[e.i]]++; if (from >= 0) setup[from]++; } if (e.t === 'pass') got[t.on[e.x]]++; } from = z.events.some(e => e.t === 'pass') ? t.on[z.events.find(e => e.t === 'pass').k] : -1; }
    assert.deepEqual(z.goals, s.goals); assert.equal(goals.reduce((a, b) => a + b), s.goals[0]);
    did.forEach((d, who) => { assert.equal(d.includes('goal'), goals[who] === 1); assert.equal(d.includes('goals'), goals[who] > 1); assert.equal(d.includes('bench'), !on[who]); assert.equal(d.includes('got'), got[who] > 0); assert.equal(d.includes('setup'), setup[who] > 0); if (d.includes('ignored')) assert(!got[who] && on[who] === s.moves.length); d.forEach(x => seen.add(x)); });
    assert.deepEqual(P.clean(copy(w)), w);
    for (const t of P.talks(w)) { assert(P.people(w).includes(t.who) && t.who === t.id); if (t.t === 'listen') { assert(t.lines.length >= 2 && t.lines.length <= 3); assert.equal(new Set(t.lines).size, t.lines.length); for (const l of t.lines) { const row = P.SAYS[t.id].find(x => x[1] === l); assert(!row[0] || did[t.id].includes(row[0])); } } assert.equal(t.says, t.lines[0]); }
  }
  console.log('said after a match:', [...seen].join(' ')); assert(seen.size >= 7);
}
if (turn()) { // A talk is a choice: two people or more after every win. And the words change: the path played three times by bots, once with the first to ask, once with the last, once by chance.
  let talked = 0; const twice = [0,0,0], heardAll = [0,0,0], first = []; const S = P.SAYS;
  for (const l of S) { const by = {}; for (const [w, , i] of l) (by[w] ??= new Set()).add(i) && (by['#' + w] = (by['#' + w] ?? 0) + 1); for (const w of new Set(l.map(x => x[0]))) assert(by['#' + w] >= (w ? 2 : 4), 'only one sentence for ' + w); }
  assert(P.PEACE.every((x, i) => i === 1 ? !x : x.length >= 2 && x[0].en !== x[1].en)); assert.equal(new Set([...S.flat().map(x => x[1]), ...P.PEACE.filter(Boolean).flat()].flatMap(x => [x.en, x.tr])).size, 2 * (S.flat().length + P.PEACE.filter(Boolean).flat().length), 'the same sentence twice');
  for (let run = 0; run < (ALL ? 30 : 6); run++) { const pick = chance(run + 40), heard = new Map(), begin = talked; let p = P.fresh();
    for (const st of STEPS) {
      if (st.kind === 'puzzle') { p = P.finish(p, st.id, { ...wonState(st.id), sore:PEACEFUL }).p; continue; }
      let s; for (let i = 0; i < 40; i++) { s = playOut(P.setup(p, st.id, { seed:run * 7 + i }), run % 2 ? 'careful' : 'new', pick); if (s.outcome === 'won') break; } if (s.outcome !== 'won') s = playOut(P.setup(p, st.id), 'careful');
      p = P.finish(p, st.id, s).p; if (!p.talk) continue; const t = P.talks(p); assert(t.length >= 2, st.id + ': one button only'); assert(t.every(x => x.gives.heart === 1 || x.gives.peace >= 0));
      const x = t[run % 3 === 0 ? 0 : run % 3 === 1 ? t.length - 1 : pick(t.length)], was = copy(p); talked++; p = P.talk(p, x); assert.deepEqual(P.talks(was), t, 'talks() writes'); assert(x.t === 'listen' ? p.hearts[x.id] === was.hearts[x.id] + 1 : p.sore[x.id] < 0, 'a button that does nothing');
      for (const l of x.lines) { heardAll[run % 3]++; if (heard.has(l.en)) { twice[run % 3]++; first[run] ??= talked - begin; } heard.set(l.en, 1); } } }
  console.log(`talks: ${talked}, always two people or more to choose from; sentences that came back on one path: ${twice.map((n, i) => `${n} of ${heardAll[i]} ${['always the first person','always the last','anybody'][i]}`).join(', ')}; the first in talk ${first.map(x => x ?? '-').join(' ')}`); assert(twice[2] <= heardAll[2] * .12 && first.every(x => !x || x > 4), 'the same words come back');
}
if (turn()) { // 3.3 leaves Nil at peace; lost or left open it does not. A new step never pulls an old save back.
  const p = upTo('3.3'), done = P.finish(p, '3.3', { ...wonState('3.3'), sore:[-1,-1,-1,-1,-1] }).p, sore = P.finish(p, '3.3', { ...lostState('3.3') }).p; assert.equal(done.sore[1], -1); assert.equal(sore.sore[1], 0); assert.equal(P.setup(done, 'm3').sore[1], -1);
  const peace = [-1,-1,-1,-1,-1]; assert.equal(P.finish(p, '3.3', { ...lostState('3.3'), sore:peace }).p.sore[1], 0, 'made up, but the drill was lost');
  const again = { ...done, sore:[-1,0,-1,-1,-1] }; assert.deepEqual(P.finish(again, '3.3', { ...wonState('3.3'), sore:peace }).p, again, 'playing the drill again is no way round a talk');
  const old = upTo('m2'); old.done = old.done.filter(id => !['1.5','1.6'].includes(id)); assert.equal(P.nextStep(P.clean(old)), 'm2'); assert(P.isOpen(P.clean(old), '1.5'));
}
clock('matches');

// ----- your moment -----
// An order that is refused cannot be played, so it is no first play, neither a right one nor a wrong one.
const willing = s => G.council(s).map(x => Object.fromEntries(Object.entries(x).filter(([, r]) => !r.cause)));
if (turn()) {
  const MOST = { score:.3, keep:.7 }, SLICE = 400;      // sets of three orders one slice may try; three players with everything on offer have fewer
  let asked = 0, wins = 0, after = 0, against = 0, offered = 0, keeps = 0, slow = 0, slice = 0, most = 0, lines = new Set();
  for (const { id } of matches) for (let i = 0; i < (ALL ? 40 : 4); i++) {
    const s = playOut(P.setup(arrive(id), id, { seed:900 + i }), i % 4 ? 'new' : 'careful', chance(i + 3)), won = s.outcome === 'won';
    if (won) wins++; else asked++; against += !won && s.goals[1] > step(id).at.score[1];
    const t0 = performance.now(), m = P.moment(copy(s)); slow = Math.max(slow, performance.now() - t0);
    const g = P.searchMoment(copy(s)); let r; for (;;) { const t1 = performance.now(); r = g.next(); slice = Math.max(slice, performance.now() - t1); if (r.done) break; most = Math.max(most, r.value); }
    assert.deepEqual(r.value, m); if (!m) continue;
    if (won) after++; else offered++; lines.add(m.plays);
    const q = copy(m.state), f = solver({ ask:willing }).firsts(q), share = f.filter(x => x.ok).length / f.length;
    assert(share > 0 && share <= MOST[m.aim], `${id}/${i}: ${share}`); assert(q.puzzle && q.limit - q.turn === m.plays && m.turn === q.turn + 1 && q.subs === 0);
    // What the player really did from there does not meet the aim; "stop it" is said only where they really scored, in the last of these plays.
    let x = q, z = G.start(s.args); for (const mv of s.moves.slice(q.turn, q.turn + m.plays)) { if (mv.sub || x.outcome) break; x = G.play(x, mv); } assert.notEqual(x.outcome, 'won');
    if (m.aim === 'keep') { keeps += !won; for (const mv of s.moves.slice(0, q.limit - 1)) z = G.play(z, mv); assert.equal(G.play(z, s.moves[q.limit - 1]).goals[1], z.goals[1] + 1); }
    assert.deepEqual(stateOf({ from:q, moves:[] }), q);
  }
  console.log(`moment: ${offered} of ${asked} matches not won and after ${after} of ${wins} wins, ${keeps} to stop a goal (they scored in ${against}), plays ${[...lines]}; slowest search ${slow.toFixed(0)} ms, slowest slice ${slice.toFixed(1)} ms, most plays tried in a slice ${most}`);
  assert(after > 0); if (ALL) assert(after >= wins * .1);      // 17 of 143 under rules 6; with 13 wins in the short run the share says nothing
  assert(offered >= asked * (ALL ? .7 : .6)); if (ALL) assert(keeps >= against * .5); assert(keeps > 0 && offered > keeps); assert(most > 0 && most <= SLICE);
  assert.equal(P.moment(null), null); assert.equal(P.moment(G.start()), null); assert.deepEqual(P.searchMoment(null).next(), { value:null, done:true });
}
// ----- is it decided? -----
if (turn()) {
  const settle = s => { const g = P.settled(s); let r = g.next(), slice = 0; while (!r.done) { const t = performance.now(); r = g.next(); slice = Math.max(slice, performance.now() - t); } return { value:r.value, slice }; };
  // Every order and every change played out with next(), nothing kept and nothing left out: { won, not } says which ends can be reached. Small enough for the last play, and for the last two without a bench.
  const ends = (s, out = { won:false, not:false }) => {
    if (s.outcome) { if (s.outcome === 'won') out.won = true; else out.not = true; return out; }
    const subs = [null]; if (s.subs) for (const k of G.slots(s)) for (const b of s.bench.keys()) subs.push([k, b]);
    for (const sub of subs) { const t = G.swap(s, sub), go = calls => { if (out.won && out.not) return; if (calls.length === t.on.length) return void ends(G.next(s, calls, sub), out); for (const o of G.orders(t, calls.length)) if (isNaN(o) || !calls.includes(o)) go([...calls, o]); }; go([]); }
    return out;
  };
  const count = {}; let slow = 0, slice = 0, tried = 0;
  for (const { id } of matches) for (let i = 0; i < (ALL ? 24 : 4); i++) {
    const pick = chance(i * 31 + 5); let s = P.setup(arrive(id), id, { seed:300 + i });
    if (i % 2) s = { ...s, bench:[], subs:0 };
    while (!s.outcome) {
      const n = s.limit - s.turn;
      if (n <= 4) {
        const t0 = performance.now(), r = settle(copy(s)); slow = Math.max(slow, performance.now() - t0); slice = Math.max(slice, r.slice); const c = count[n] ??= { open:0, won:0, lost:0 }; c[r.value ?? 'open']++;
        if (n === 1 || n === 2 && !s.subs) { tried++; const e = ends(s); assert.equal(r.value, !e.won ? 'lost' : !e.not ? 'won' : null, `${id}/${i}: ${n} plays left`); }
        else if (r.value) for (let j = 0; j < 12; j++) { let z = s; while (!z.outcome) { const calls = []; for (const k of G.slots(z)) { const all = G.orders(z, k).filter(o => isNaN(o) || !calls.includes(o)); calls.push(all[pick(all.length)]); } z = G.play(z, j === 0 ? choose(z, 'careful') : j === 1 ? newBot(z, pick) : { sub:null, calls }); } assert.equal(z.outcome === 'won', r.value === 'won', `${id}/${i}: said ${r.value}`); }
      }
      s = G.play(s, i % 4 < 2 ? choose(s, 'careful') : newBot(s, pick));
    }
    assert.equal(settle(s).value, null, 'a match that is over');
  }
  console.log(`decided, by plays left: ${JSON.stringify(count)}; ${tried} against every line played out; slowest ${slow.toFixed(0)} ms, slowest slice ${slice.toFixed(1)} ms`);
  assert(tried > 30 && Object.values(count).some(c => c.won) && Object.values(count).some(c => c.lost) && Object.values(count).some(c => c.open));
  // Known cases: a goal up in the last play. He stands before an open goal and one of ours can still take the ball: not decided. Ours only behind him: lost. He is far from the goal: won.
  const last = (pos, opp) => { const s = { ...G.start({ team:2, limit:10, score:[1,0], on:[0,2,4], bench:[], jobs:['press','press'], seed:1 }), turn:9, side:1, k:0, pos, opp, subs:0 }; s.intent = G.scheme(s); return s; };
  assert.equal(settle(last([5,3,2], [4,19])).value, null); assert.equal(settle(last([8,3,2], [4,18])).value, 'lost'); assert.equal(settle(last([8,3,2], [17,19])).value, 'won');
  assert.equal(settle({ ...last([8,3,2], [4,19]), goals:[0,3] }).value, 'lost'); assert.equal(P.settled(null).next().value, null);
}
// ----- the second review of rules 6 (V3.md) -----
if (turn()) {
  let s = P.setup(P.fresh(), 'm2', { seed:6 }); for (const c of ['8 6 0','9 hold 1','hold 5 2','hold hold hold','hold hold 5','hold hold hold','hold hold hold']) s = G.play(s, { calls:c.split(' '), sub:null });
  assert.equal(s.outcome, 'lost'); const at2 = P.moment(s); assert(at2); const f = solver({ ask:willing }).firsts(copy(at2.state)); assert(f.filter(x => x.ok).length <= .7 * f.length, `${f.filter(x => x.ok).length} of ${f.length} first plays keep them out`);
}
if (turn()) { // The day of a link is a day of the calendar.
  for (const d of ['2027-02-29','2027-02-31','2027-04-31','2027-13-01','2027-00-10','2027-01-00','2027-1-01']) assert.equal(P.daily(d), null, d); for (const d of ['2027-02-28','2028-02-29','2027-12-31']) assert(P.daily(d), d);
}
if (turn()) { // n1 has one play more than m1, and says so.
  const [m1, n1] = ['m1','n1'].map(step); assert.equal(n1.at.limit, m1.at.limit + 1); assert.match(n1.line.en, /one more than in the first match/); assert.match(n1.line.tr, /ilk maçtan bir tur fazla/); assert.equal(step('n5').at.limit, step('m5').at.limit - 2);
}
// What stands on the card after a puzzle is true for every way to solve it. A new sentence needs a new line here.
if (turn()) {
  // Every way: { b (the position), sub, c (the orders), e (what happened), on } for each play of it.
  const ways = id => { const out = []; let level = [{ s:P.setup(P.fresh(), id), h:[] }]; while (level.length) { const later = new Map(); for (const { s, h } of level) { if (s.aim === 'score' && s.limit - s.turn === 1 && s.side === 1 && !s.subs) continue;
    for (const { t, sub, calls } of plays(s, willing)) { if (s.aim === 'score' && s.limit - s.turn === 1 && !(t.side === 0 && G.canScore(t))) continue; const n = G.next(s, calls, sub), way = [...h, { b:t, sub, c:n.acts, e:n.events, end:n.end.pos, on:t.on }]; if (n.outcome === 'won') out.push(way); else if (!n.outcome) later.set(JSON.stringify(way.map(x => [x.e, x.sub])) + key(n, 0), { s:n, h:way }); } } level = [...later.values()]; } return out; };
  const all = (h, t) => h.flatMap((w, n) => w.e.filter(x => x.t === t).map(x => ({ ...x, n, w, p:w.on[x.k] ?? -1, to:w.on[x.x] ?? -1 }))), goal = h => { const g = all(h, 'goal')[0]; return { ...g, p:g.w.on[g.i], col:G.col(g.w.b.pos[g.i]) }; }, runs = (h, i) => all(h, 'run').filter(x => x.i === i), always = () => true;
  const TRUE = {
    'That is all a goal needs.':always, 'A whole attack, and you planned it. Remember: from row 3 on Efe shoots, but does not pass.':h => !all(h, 'pass').some(x => x.p === 0 && G.row(x.w.b.pos[x.k]) >= 2), 'Four plays and not one too many.':h => h.length === 4, 'Two plays, and no goal for the Foxes.':h => h.length === 2,
    'Number 1 came for the ball. The ball had left.':h => runs(h, 0).some(x => x.at === x.w.b.pos[x.w.b.k]), 'He ran, and the ball was there.':h => all(h, 'pass').some(x => x.to === 0 && x.w.e.some(m => m.t === 'move' && x.w.on[m.k] === 0)),
    'Clean. Number 2 is still looking for the ball.':h => all(h, 'tackle').length > 0, 'One ran, one passed, one stood in the way. Nobody was standing around.':h => ['move','pass','held'].every(t => all(h, t).length),
    'One step back and he passed. Do not mention it to him.':h => { const m = all(h, 'move').find(x => x.p === 0 && G.row(x.at) < G.row(x.w.b.pos[x.k])), p = all(h, 'pass').find(x => x.p === 0); return m && p && p.n >= m.n; },
    'He ran, he rested, he scored.':h => { const g = goal(h), m = all(h, 'move').find(x => x.p === 3); return m && g.p === 3 && h.some((w, n) => n > m.n && n < g.n && w.c[w.on.indexOf(3)] === 'hold'); },
    'He stood where the ball had been.':h => { const g = goal(h), was = h[g.n - 1].b; return G.col(g.w.b.opp[0]) === G.col(was.pos[was.k]); }, 'He had two ideas. You had two players.':h => all(h, 'stop').length > 0, 'Efe saw the goal from the best seat.':h => !goal(h).w.on.includes(0),
    'Number 2 ran to stop a pass that never came.':h => runs(h, 1).length > 0 && !all(h, 'pass').length, 'It went past number 1 and he did nothing about it.':h => all(h, 'pass').some(x => x.through),
    'He passed, she passed back. That was all it took.':h => all(h, 'pass').map(x => x.p + '>' + x.to).join() === '0>1,1>0', 'Number 1 came for the ball and did not get it.':h => all(h, 'shield').length > 0 && !all(h, 'robbed').length,
    'Their keeper left column N, and you scored there.':h => goal(h).col === 3 && runs(h, 0).some(x => G.col(x.at) !== 3) && G.col(goal(h).w.b.opp[0]) !== 3, 'They were about to shoot. Then you did.':h => G.theyScore(h[0].b) && Boolean(goal(h)),
    'Umut came on, and the ball changed sides.':h => h.some(w => w.sub && w.on.includes(2)) && all(h, 'tackle').length + all(h, 'stop').length > 0, 'Umut never touched the ball. The keeper went with him all the same.':h => goal(h).p !== 2 && !all(h, 'pass').some(x => x.p === 2 || x.to === 2),
    'Taken on one side, scored on the other.':h => { const x = all(h, 'tackle')[0] ?? all(h, 'stop')[0]; return (G.col(x.w.end[x.k]) < 2) !== (goal(h).col < 2); }, 'From one end to the other.':h => all(h, 'pass').some(x => G.row(x.at) === 4 && G.row(x.w.b.pos[x.k]) < 2),
    'Nil, Umut, Efe, goal. Nobody had to say sorry.':h => all(h, 'pass').map(x => x.p + '>' + x.to).join() === '1>2,2>0' && goal(h).p === 0, 'Umut waited. Nil did not.':h => h[0].c[h[0].on.indexOf(2)] === 'hold' && h[0].c[h[0].on.indexOf(1)] !== 'hold', 'He passed and Nil was standing there. Very kind of him.':h => all(h, 'stop').some(x => x.act === 'pass' && x.p === 1),
  };
  let n = 0; for (const st of puzzles) { const is = TRUE[st.win.en]; assert(is, st.id + ': nobody has said when this is true: ' + st.win.en); const list = st.id === 'r6' ? [] : ways(st.id); assert(list.length || st.id === 'r6', st.id); n += list.length; for (const h of list) assert(is(h), `${st.id}: "${st.win.en}" is not true after ${JSON.stringify(h.map(w => [w.sub, w.c]))}`); }
  assert(ways('5.1').some(h => goal(h).p === 4), 'the known bad case: Ela, whom the keeper followed, can score herself'); console.log(`${n} ways to solve the puzzles, and what the card says is true after each`);
}
clock('all good');

// node check.mjs [first seed] [last seed] [quick]   (CAREFUL=1 adds the five-turn planner, slow.) Rules checks, the bot table, then the pass lines one by one.
// Fixed before tuning: reference = 'short' (2 turns ahead). Cause of a no = the reason voiced (lead). A turn "meets a no" when the
// first answer is not a yes, whatever reply follows; the denominator is turns really played. Map-only player in line d = the best
// fixed habit of that level. Broken-promise games in line g = every such game of every bot in the table, plus `breaker`.
import assert from 'node:assert/strict';
import { start, play, save, replay, ask, legal, reach, lead, lostAlready, joined, near, WELL, LEVELS, preview, friendFar, route } from './sim.js';
import { opening, forecast, noneKeeps, winKnown, cutOff, approaches, worth } from './ways.js';
import * as bots from './bots.js';
import { BOTS, HABITS, run, stats, choose, lines } from './bots.js';
import { answer, trust, version } from './people.js';
const A = +process.argv[2] || 5001, Z = +process.argv[3] || A + 29, quick = process.argv[4] === 'quick', over = process.env.OVER ? JSON.parse(process.env.OVER) : undefined, n = Z - A + 1, pc = x => Math.round(x / n * 100);
const FLOOR = [90, 85, 75, 60, 45, 20]; // set 2026-12-23 before the first run on fresh seeds; the last level is judged by the five-turn planner too
let bad = 0; const report = [], gate = (ok, text) => { report.push((ok ? 'PASS  ' : 'FAIL  ') + text); if (!ok) bad++; };

// 1. What HF answers. A new HF version that moves any of these changes the game.
assert.equal(version, '4.18.0');
const hf = (want, why, offer, led = [], own = true) => answer({ p: 0, want }, why, offer, led, own).verdict;
for (const why of ['busy', 'tiff', 'elbow', 'draught', 'first', 'proud']) for (const [want, right, wrong] of [['chair', 'promise', 'mend'], ['roof', 'mend', 'promise']]) {
  assert.equal(hf(want, [why], ''), 'deferred'); assert.equal(hf(want, [why], right), 'assented'); assert.equal(hf(want, [why], wrong), 'deferred');
  assert.equal(hf(want, [why], right, ['b']), 'deferred', 'lost trust stops the right gift'); assert.equal(answer({ p: 1, want }, [why], '', [], false).action, 'home');
  assert.equal(hf(want, [why], right, [], false), 'assented');
}
assert.equal(hf('chair', ['busy'], 'mend', [], false), 'assented', 'with no idea of their own left, a chair house takes either gift');
for (const o of ['promise', 'mend']) for (const want of ['chair', 'roof']) assert.equal(hf(want, ['busy', 'elbow'], o), 'deferred', 'two soft reasons cannot be bought');
for (const why of ['keep', 'feud', 'word', 'alone']) for (const o of ['', 'promise', 'mend']) assert.equal(hf('roof', [why], o), 'refused');
assert.equal(hf('chair', [], ''), 'assented');
console.log('HF', version, 'trust: even', trust(0, []), 'kept', trust(0, ['k:sit']).toFixed(3), 'broken', trust(0, ['b']).toFixed(3));

// 2. Boards.
for (let level = 0; level < LEVELS.length; level++) { const c = {}; let any = 0; for (let seed = 1; seed <= 200; seed++) {
  const s = start({ level, seed }), F = reach(s); let no = 0, met = 0;
  s.hs.forEach(h => { assert.ok(1 + (h.busy > 0) + (h.foe >= 0) + (h.keep >= 0) <= 3, 'more than three marks'); if (F(h.c) <= s.planks) { met++; const w = h.busy > 1 ? 'busy' : ['yes', 'draught', 'first'][h.p]; c[w] = (c[w] || 0) + 1; if (w !== 'yes') no++; } });
  assert.ok(met); any += no > 0; } if (!quick) console.log(`L${level + 1} turn 1, homes in reach on 200 boards: ${JSON.stringify(c)}; somebody would refuse on ${any}`); }

// 2b. The faults of the first round, each on a board built for it.
{ const s = start({ level: 1, seed: 1 }); s.hs.forEach((h, i) => Object.assign(h, { c: 54 + i, keep: -1, foe: -1, busy: 0 })); // homes parked out of the way
  s.t.fill(1); s.halls[0].c = 3; s.halls[1].c = 0; s.halls[2].c = 6; s.table = [WELL, 10]; const own = s.hs.filter(h => h.p === 0); own[0].c = 10; own[1].c = 11; s.table.push(11); own[0].seat = own[1].seat = 1;
  assert.ok(joined(s)[10] < 0, 'guests are cut off'); s.planks = 8; const line = [24, 17, 16, 9, 2, 3]; assert.ok(legal(s, line)); assert.deepEqual(ask(s, line).why, [], 'a crown counts guests the same line rejoins');
  s.hs[1].keep = 24; assert.equal(ask(s, [24]).why[0], 'keep'); s.hs[1].seat = 1; assert.equal(ask(s, [24]).w, null, 'a seated guest takes the kept thing in'); }
// Over random games: a gift is offered only after "not now", their idea only when it can be done, and nobody sits without a yes from HF.
let audit = 0; for (let seed = 1; seed <= 60; seed++) run({ level: seed % 3, seed }, 'careless', { see: g => { const l = g.last; if (!l.who) return; audit++; if (l.ev.includes('sit') && l.reply === '') assert.equal(l.verdict, 'assented');
  if (['promise', 'mend'].includes(l.reply)) assert.equal(l.verdict, 'deferred'); if (l.reply === 'theirs') assert.ok(l.own && l.why.includes(l.own)); } });
console.log(`Audit of ${audit} asks in random games: replies follow HF's answer.`);

// Every move the bots consider in some games of each level: a lent bench is all new table and exactly what turn() lays, and a ribbon is always for a friend who is far.
{ let benches = 0, ribbons = 0; for (let level = 0; level < LEVELS.length; level++) for (let seed = 1; seed <= 12; seed++) for (let s = start({ level, seed }); !s.out; s = play(s, choose(s, seed % 2 ? 'short' : 'careless'))) for (const line of lines(s)) {
    const a = ask(s, line); if (a.replies.includes('promise')) { ribbons++; const d = friendFar(s, line, s.hs[s.hs[a.w.i].friend]); assert.ok(d >= s.L.far && d < 99, 'the friend is near, or cannot be reached'); }
    if (a.own !== 'draught' || !a.replies.includes('theirs')) continue; benches++; const c = preview(s, line, a).cells, was = new Set([...s.table, ...line.slice(0, -1)]); assert.ok(c.length && c.every(x => !was.has(x)), 'the bench lies on table');
    const n = play(s, { line, reply: 'theirs' }); if (n.last.ev.length === 1) assert.deepEqual([...n.table].sort(), [...was, ...c].sort(), 'the bench is not what was shown'); }
  console.log(`${benches} offers of a bench: all new table. ${ribbons} offers of a ribbon: every friend at least 4 planks away.`); }

// 2c. What the page opens on and warns of (ways.js), on boards from play.
const LAST = [{ line: [32], reply: 'theirs' }, { line: [32, 33, 26, 19, 12, 5], reply: '' }, { line: [38, 39], reply: 'promise' }, { line: [46, 53, 54], reply: 'mend' }, { line: [30, 29, 22, 15], reply: '' }, { line: [61, 62], reply: 'promise' },
  { line: [52, 51, 58, 57], reply: '' }, { line: [8, 1], reply: '' }, { line: [13], reply: '' }, { line: [], reply: '' }, { line: [], reply: '' }]; // level 3, seed 3, up to the last turn: only the dearer way to the third crown wins
{ const s = replay({ v: 1, setup: { level: 2, seed: 3 }, moves: LAST }), to = s.halls[2].c, cheap = route(s, to), way = opening(s, to), out = l => ask(s, l).replies.map(reply => play(s, { line: l, reply }).out);
  assert.equal(s.turn, s.L.turns); assert.deepEqual([cheap, out(cheap)], [[60], ['lost']], 'the cheapest way loses here');
  assert.ok(out(way).includes('won'), 'a tapped name opens on a way that loses, and another way wins');
  assert.ok(noneKeeps(s, cheap, ask(s, cheap).replies) && !noneKeeps(s, way, ask(s, way).replies), 'none of the replies keeps a win: true of the cheap way only'); assert.ok(winKnown(s, bots), 'the page would say that no other win was found'); }
{ let asks = 0, moved = 0; for (let level = 0; level < LEVELS.length; level++) for (let seed = 1; seed <= 4; seed++) for (let s = start({ level, seed }); !s.out; s = play(s, choose(s, 'short'))) for (const h of [...s.hs, ...s.halls]) {
    const cheap = !h.seat && !h.left && route(s, h.c); if (!cheap || !legal(s, cheap)) continue; asks++; const way = opening(s, h.c), v = worth(s, way);
    assert.ok(legal(s, way)); assert.ok(approaches(s, h.c).every(l => worth(s, l) <= v), 'a better way is not opened'); if (way.join() !== cheap.join()) { moved++; assert.ok(v > worth(s, cheap), 'a dearer way is opened for nothing'); } }
  console.log(`${asks} names in reach: ${moved} open on a dearer way, each because it brings a yes or a win that the cheapest does not.`); }
for (const [seed, p, line, reply, was, moves] of [ // a crown already in the chair, and one who sits down on the very turn of the rain
  [4, 2, [11], 'theirs', 1, [{ line: [32, 33], reply: 'theirs' }, { line: [17, 16, 9, 2], reply: 'theirs' }, { line: [30, 29], reply: 'theirs' }, { line: [29], reply: '' }, { line: [36, 35], reply: 'mend' }, { line: [39], reply: 'mend' }, { line: [43, 50], reply: '' }]],
  [1, 1, [19, 12, 13], '', 0, [{ line: [32, 25], reply: 'promise' }, { line: [30, 29], reply: 'theirs' }, { line: [37, 44, 51, 58, 59], reply: '' }, { line: [50], reply: 'promise' }, { line: [26, 27, 34], reply: 'mend' }, { line: [29, 28, 21], reply: '' }, { line: [41, 48], reply: '' }]]]) {
  const s = replay({ v: 1, setup: { level: 3, seed }, moves }), { next } = forecast(s, line, reply), c = s.halls[p].c;
  assert.equal(+s.halls[p].seat > 0, !!was); assert.ok(next.halls[p].seat && joined(next)[c] < 0, 'the crown stays in the chair and loses the well');
  assert.deepEqual(cutOff(s, next).crowns, [p], 'the rain warning leaves out a seated crown'); assert.deepEqual(cutOff(s, next).cut, []); }

// 3. The table.
const swapped = ['careless', ...Object.keys(HABITS)], names = Object.keys(BOTS).filter(b => (quick ? !['careful', 'breaker', 'map: idea only', 'map: promise,mend', 'map: mend,promise'].includes(b) : b !== 'careful' || process.env.CAREFUL)), all = [];
console.log(`\nWins of ${n}, seeds ${A}-${Z}`); let flagged = 0;
for (let level = 0; level < LEVELS.length; level++) {
  const w = {}, sw = {}, brk = { games: 0, won: 0 }, by = {}, m = { t: Array(14).fill(0), no: Array(14).fill(0), lead: {}, late: {}, any: {}, idea: {}, reply: {}, noes: 0, two: 0, later: 0, laterNo: 0, win: 0, lateNo: {} };
  for (const b of names) { w[b] = 0; for (let seed = A; seed <= Z; seed++) {
    const at = {}; let warned = 0;
    const s = run({ level, seed }, b, { over, see: g => {
      if (!g.out && lostAlready(g)) warned = 1;
      if (b !== 'short') return; if (g.turn === 4 || g.turn === 7) at[g.turn] = g;
      const t = g.moves.length, l = g.last; if (l.who?.kind === 'hall' && !l.why.includes('alone') && (l.why.includes('proud') || g.halls.filter(h => h.seat).length > 1)) { m.later++; if (l.why.length) m.laterNo++; } m.t[t]++; if (!l.who || l.verdict === 'assented') return;
      m.no[t]++; m.noes++; if (l.why.length > 1) m.two++; const k = lead(l.why); m.lead[k] = (m.lead[k] || 0) + 1; if (t > 7) m.late[k] = (m.late[k] || 0) + 1; for (const x of l.why) m.any[x] = (m.any[x] || 0) + 1; m.reply[l.reply] = (m.reply[l.reply] || 0) + 1;
    } });
    if (seed < A + 3) assert.equal(JSON.stringify(replay(JSON.parse(JSON.stringify(save(s))))), JSON.stringify(s), 'replay differs');
    if (s.out === 'won') { w[b]++; if (warned) flagged++; } if (s.tally.broke) { brk.games++; brk.won += s.out === 'won'; const q = by[b] ||= [0, 0]; q[0]++; q[1] += s.out === 'won'; }
    if (b === 'short') { if (s.out === 'won') m.win += s.turn - 1; for (const k in s.tally.idea) m.idea[k] = (m.idea[k] || 0) + 1;
      for (const k of [4, 7]) for (const then of swapped) { const key = then + '@' + k; sw[key] = (sw[key] || 0) + (at[k] ? run(null, then, { from: at[k] }).out === 'won' : s.out === 'won'); } }
  } }
  const share = (o, d) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${Math.round(v / d * 100)}%`).join(', '), sum = (a, i) => a.slice(i).reduce((x, y) => x + y, 0);
  all[level] = { w, sw, m, brk };
  console.log(`L${level + 1} ${LEVELS[level].name}\n   ` + names.map(b => b + ' ' + w[b]).join(' | ') + '\n   short, then: ' + Object.entries(sw).map(e => e.join(' ')).join(' | '));
  console.log(`   short: wins on turn ${(m.win / w.short).toFixed(1)}; share of turns with a no, turns 1-12: ${m.t.slice(1).map((t, i) => Math.round(m.no[i + 1] / t * 100)).join(' ')}; turns 8-12 pooled ${Math.round(sum(m.no, 8) / sum(m.t, 8) * 100)}%; ${(m.noes / n).toFixed(1)} noes a game`);
  console.log(`   noes by voiced cause: ${share(m.lead, m.noes)}\n   the same, turns 8-12: ${share(m.late, sum(m.no, 8))}\n   noes in which the cause is present: ${share(m.any, m.noes)}; two reasons at once ${Math.round(m.two / m.noes * 100)}%`);
  console.log(`   replies: ${share(m.reply, m.noes)}\n   games using each idea: ${share(m.idea, n)}\n   asks of a second or third crown met with pride: ${m.laterNo} of ${m.later}\n   broken promises: ${brk.won} won of ${brk.games} games (${Object.entries(by).map(([b, v]) => `${b} ${v[1]}/${v[0]}`).join(', ')})`);
}
console.log(`   guess of the answer and the panel from the map alone: right ${stats.right} of ${stats.asks}. "Lost" shown in ${flagged} games that were then won.\n`);

// 4. The pass lines.
all.forEach(({ w, sw, m, brk }, i) => {
  const L = `L${i + 1} `, ref = pc(w.short), hab = names.filter(b => HABITS[b]), top = (list, o) => list.reduce((b, k) => o[k] > o[b] ? k : b), sum = a => a.slice(8).reduce((x, y) => x + y, 0);
  gate(pc(w.careless) <= 10, `a ${L}careless ${pc(w.careless)}% (at most 10)`);
  gate(ref >= FLOOR[i], `b ${L}reference ${ref}% (at least ${FLOOR[i]})`);
  const h = top(hab, w); if (i > 1) gate(ref - pc(w[h]) >= (i === 5 ? 15 : 30), `c ${L}best fixed habit "${h}" ${pc(w[h])}%, ${ref - pc(w[h])} under (at least ${i === 5 ? 15 : 30}); map with the house sign ${pc(w['map: sign'])}%`);
  if (i > 1) gate(Math.max(pc(sw['careless@4']), pc(sw['careless@7'])) <= 10, `d ${L}then careless: from turn 4 ${pc(sw['careless@4'])}%, from 7 ${pc(sw['careless@7'])}% (at most 10)`);
  if (i > 1) { const k = top(hab.map(b => b + '@7'), sw); gate(ref - pc(sw[k]) >= (i === 5 ? 10 : 20), `d ${L}then map-only from turn 7, best "${k}" ${pc(sw[k])}%, ${ref - pc(sw[k])} under (at least ${i === 5 ? 10 : 20})`); }
  const e = Math.round(sum(m.no) / sum(m.t) * 100), c = top(Object.keys(m.lead), m.lead), cs = Math.round(m.lead[c] / m.noes * 100);
  if (i > 1) console.log(`${L}no on ${e}% of turns 8-12 (a target of 50 was dropped: it was only ever reached by a toll)`); gate(cs <= 45, `e ${L}largest cause ${c} ${cs}% (at most 45)`);
  if (i > 1) gate(brk.games > 0 && brk.won / brk.games < w.short / n, `g ${L}games with a broken promise won ${brk.won} of ${brk.games}, reference ${ref}%`);
  console.log(`${L}gap between the reference and sign>door: ${ref - pc(w['sign>door'])} points`);
});
const id = {}; for (const { m } of all.slice(2)) for (const k in m.idea) { const e = k === 'tiff' || k === 'feud' ? 'curtain' : k; id[e] = (id[e] || 0) + m.idea[k]; }
const used = Object.entries(id).map(([k, v]) => [k, Math.round(v / n / 4 * 100)]).sort((a, b) => b[1] - a[1]);
gate(used.filter(u => u[1] >= 10).length >= 5, `f L3 to L6 games using each idea: ${used.map(u => u.join(' ') + '%').join(', ')} (five at 10% or more)`);
gate(flagged === 0, 'the "lost" notice never fired in a game that was then won');
// A world where nobody objects: the map-only bot must win there, or line c proves nothing.
let mut = 0; for (let seed = A; seed <= Z; seed++) mut += run({ level: 1, seed }, 'map: mend', { over, judge: () => ({ verdict: 'assented', action: 'sit' }) }).out === 'won';
gate(pc(mut) >= 60, `if everybody said yes, the map-only bot would win ${pc(mut)}% of L2`);
console.log(report.sort((a, b) => a[6] < b[6] ? -1 : a[6] > b[6] ? 1 : 0).join('\n')); console.log(bad ? bad + ' lines fail' : 'all lines pass');
if (bad) process.exitCode = 1; // the nightly reads the exit code, not the text

// Node checks for Know Each Other: node experiments/pair/check.mjs [--mutate=NAME]
// The pass lines from DESIGN.md that can be checked without a browser. Each "known bad" line runs a broken rule beside the
// real one and must see the line break. With --mutate=NAME the whole check runs against that broken rule and must exit 1.
// NAME: alwayshit oneside nomix noadapt leak unversioned unversionedpairs nomigrate nocolour peek nosalt trideas giftword
//       hideleak onestop batchpeek labname noextra trkey pusherwins promoflat followshift clubopen twomains passself
//       stalerematch lowcontrast hubrows nomerge manyagain solostart statefirst socialover pausehold
// The two-phone browser check (two pages, the real table code) is link-check.mjs; layout and the lab wire are in NOTES.md.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as real from './sim.js';
import * as realSaves from './saves.js';
import * as net from './net.js';
import { tables, BANK as REAL_BANK, OPTION, OLD, DETAIL, CUE, FILLED, GENDERED, FUN, ANIMALS, source } from './words.js';
import { ICONS } from './art.js';
import { pairPlay, CODE } from './bots.mjs';
import * as realExtra from './extra.js';
import { staticViews, judge, kindOf, LIMITS } from './screen-rule.js';

export const MUTATIONS = ['alwayshit', 'oneside', 'nomix', 'noadapt', 'leak', 'unversioned', 'unversionedpairs', 'nomigrate', 'nocolour', 'peek', 'nosalt', 'trideas', 'giftword', 'aboutlab', 'gendermute', 'hideleak', 'onestop', 'batchpeek', 'labname', 'noextra', 'trkey', 'pusherwins', 'promoflat', 'followshift', 'clubopen', 'twomains', 'passself', 'stalerematch', 'lowcontrast', 'hubrows', 'nomerge', 'manyagain', 'solostart', 'statefirst', 'socialover', 'pausehold'];
const mutate = (process.argv.find(a => a.startsWith('--mutate=')) ?? '').split('=')[1] ?? '';
if (mutate && !MUTATIONS.includes(mutate)) { console.log(`unknown mutation ${mutate}`); process.exit(2); }
let failed = 0, passed = 0;
async function line(name, fn) {
  try { await fn(); passed++; console.log(`ok   ${name}`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.message.split('\n')[0]}`); }
}
const file = p => readFileSync(new URL(p, import.meta.url), 'utf8');
const Q = new Map(REAL_BANK.map(q => [q.id, q]));
const kind = id => Q.get(id).kind;

// ---------------------------------------------------------------- broken rules
const BAD = {
  // every guess counts as a match
  alwayshit: { ...real, hits: (g, i) => (g.picks[i][0] && g.picks[i][1] ? [true, true] : [false, false]), result: (g, o) => { const r = real.result(g, o); return { ...r, score: r.of, each: [r.of / 2, r.of / 2] }; } },
  // only one player answers each question (the old game: one asked, one guesses)
  oneside: { ...real, act: (g, a, b) => { if (a.t === 'submit' && g.phase === 'answer' && g.flow === 'turns' && g.step === 0) { real.pick(g, real.turn(g), g.i, a.self, a.guess); g.phase = 'reveal'; return true; } return real.act(g, a, b); } },
  // questions drawn from the whole bank with no mix
  nomix: { ...real, newGame: (bank, o = {}) => { const g = real.newGame(bank, o), r = real.rng(o.seed ?? 1); const all = bank.map(q => q.id); g.qs = [...Array(real.N)].map(() => all.splice(Math.floor(r() * all.length), 1)[0]); return g; } },
  // the draw ignores the players' details
  noadapt: { ...real, newGame: (bank, o = {}) => ({ ...real.newGame(bank, { ...o, details: [null, null] }), details: (o.details ?? [null, null]).map(real.cleanDetails) }) },
  // the lab summary carries the answers
  leak: { ...real, labSummary: g => ({ ...real.labSummary(g), picks: g.picks.map(p => p.map(x => x?.self)) }) },
  // notes with no version, or another version, still load
  unversioned: { ...real, readNotes: raw => (raw && Array.isArray(raw.sheets) ? { v: 1, sheets: raw.sheets } : { v: 1, sheets: [] }) },
  // both players may hold the same colour
  nocolour: { ...real, colours: (a, b) => [a, b] },
  // the partner's phone shows the cheat sheet although the code's maker kept it to themself
  hideleak: { ...real, guideShown: () => true },
  // one player's "stop" ends the game
  onestop: { ...real, act: (g, a, b) => { if (a.t === 'stop' && !g.stopped && [0, 1].includes(a.seat)) { g.stop = [1, 1]; real.applyStop(g); return true; } return real.act(g, a, b); } },
  // all in one go: the second player's screen shows how the first one answered (dots, or the rows preset)
  batchpeek: { ...real, dotsFor: g => g.qs.map((_, i) => (real.both(g, i) || g.picks[i][0] || g.picks[i][1] ? (real.hits(g, i)[0] ? 'hit' : 'miss') : '')), askView: g => ({ ...real.askView(g), self: g.picks[g.i][1 - real.turn(g)]?.guess ?? null }) },
  // the lab hears the names
  // the lab hears the About you form again
  aboutlab: { ...real, labStart: (g, o) => ({ ...real.labStart(g, o), about: g.details }) },
  // gender changes nothing on the sheet (the rule until 2026-12-24)
  gendermute: { ...real, sheetFor: (g, v, o, f, c) => real.sheetFor({ ...g, details: g.details.map(d => d && { ...d, gender: 'n' }) }, v, o, f && { ...f, gender: 'n' }, c) },
  labname: { ...real, labEnd: (g, seats) => ({ ...real.labEnd(g, seats), names: g.names }) },
  // the hand-over card never says "keep the phone": it tells the holder to hand the phone to themself
  passself: { ...real, keeps: () => false },
  // Play again draws with no memory of the game before it
  stalerematch: { ...real, newGame: (bank, o = {}) => real.newGame(bank, { ...o, skip: [] }) },
  // every question these two have played before comes back at once (no "at most one or two")
  manyagain: { ...real, newGame: (bank, o = {}) => { const g = real.newGame(bank, o), known = (o.known ?? []).filter(id => bank.some(q => q.id === id)); known.slice(0, 5).forEach((id, k) => { if (!g.qs.includes(id)) g.qs[k] = id; }); g.again = known.filter(id => g.qs.includes(id)); return g; } },
  // how the two played together overrides a play style the picks already gave
  socialover: { ...real, cues: (g, s) => { const c = real.cues(g, s); return g.social?.[s]?.gave ? { ...c, style: 'peacemaker' } : c; } },
  // argue it out: the loudest one wins (no reversal)
  pusherwins: { ...real, argueResult: ts => { const r = real.argueResult(ts); if (!r || r.loud === null) return r; const win = [false, false]; win[r.loud] = true; return { ...r, win, kind: 'one' }; } },
};
// Other games: the pointer never grows (always the big pick), or the follow list was reordered.
const EXTRA_BAD = {
  promoflat: { ...realExtra, promoStep: () => 'pick' },
  followshift: { ...realExtra, FOLLOW: [...realExtra.FOLLOW.slice(1), realExtra.FOLLOW[0]] },
};
const X = EXTRA_BAD[mutate] ?? realExtra;
// The wire under a broken rule: the club code goes over the table in the clear.
const NET_CLUB = mutate === 'clubopen' ? { ...net, clubMove: (key, t, seat, code) => [net.CLUB, 0, ...[...code].map(c => c.charCodeAt(0)).slice(0, 6)] } : net;
const G = BAD[mutate] ?? real;
const SAVES = {
  unversionedpairs: { ...realSaves, readPairs: raw => realSaves.readPairs(raw && Array.isArray(raw.pairs) ? { ...raw, v: 1 } : raw) },
  nomigrate: { ...realSaves, readLocal: raw => realSaves.readLocal(raw, null), readMe: (raw, prefs, fresh) => realSaves.readMe(raw, null, fresh) },
  // the two names of this phone's player are never merged: the one-phone name is dropped
  nomerge: { ...realSaves, mergeWho: (raw, me, local) => { local.names[0] = me.name; local.colours[0] = me.colour; return { who: { v: 1, merged: true, was: {} }, changed: true }; } },
};
const S = SAVES[mutate] ?? realSaves;
// The phone's wire under a broken rule: it opens before the other has locked, or its lock secret is guessable.
const FNS = { peek: { mayOpen: () => true }, nosalt: { lockSecret: () => new Uint8Array(11) } };
// The wire under a broken rule: one seat's stop vote counts as both.
// Round 6: one "I'm in" starts an argue round on its own; or "what I am doing" is sent ahead of an answer.
const NET = mutate === 'onestop' ? { ...net, readLog: (...a) => { const v = net.readLog(...a); if (v.stopK === null && (v.votes[0].stop || v.votes[1].stop)) { let k = 0; while (v.locks[k]?.[0] && v.locks[k]?.[1]) k++; v.stopK = k; } return v; } }
  : mutate === 'solostart' ? { ...net, readLog: (...a) => { const v = net.readLog(...a); for (const x of Object.values(v.args)) if (x.start === null && !x.cancelled && (x.open[0] || x.open[1])) x.start = 0; return v; } }
  : mutate === 'statefirst' ? { ...net, nextMove: (view, me, f) => (me.key && Number.isInteger(me.state) && me.state !== view.states[me.seat] ? [net.STATE, me.state] : net.nextMove(view, me, f)) } : net;
const fns = FNS[mutate] ?? {};
const BANK = mutate === 'trideas'
  ? REAL_BANK.map((q, n) => (n ? q : { ...q, opts: q.opts.map((o, k) => (k ? o : { ...o, ideas: { en: o.ideas.en, tr: o.ideas.tr.slice(1) } })) }))
  : mutate === 'noextra' ? REAL_BANK.map(q => ({ ...q, opts: q.opts.filter(o => !real.isExtra(o.id)) })) : REAL_BANK;
const words = mutate === 'giftword' ? { ...tables, en: { ...tables.en, tagline: 'A game with a secret gift helper' } }
  : mutate === 'trkey' ? { ...tables, tr: Object.fromEntries(Object.entries(tables.tr).filter(([k]) => k !== 'stopTitle')) } : tables;

// A scripted one-phone game: each player picks option `self(p, i)` for themself; `hit(p, i)` says whether p guesses the
// other right. Both rows go in with one Submit. `flow`: 'turns' or 'batch'. `sets`: how many sets to play (keep going).
// `onStep(g)` sees the game before every step (what the screen is about to show).
function scripted(M, { first = 0, seed = 3, hit = () => true, self = (p, i) => (i + p) % 4, details, flow = 'turns', sets = 1, onStep = () => {} } = {}) {
  const g = M.newGame(BANK, { seed, first, names: ['A', 'B'], details, flow });
  const phases = [], turns = [];
  let steps = 0;
  while (!M.done(g) && steps++ < 2000) {
    onStep(g);
    const q = Q.get(g.qs[g.i]), p = M.turn(g), o = 1 - p;
    if (g.i === 0) phases.push(g.phase);
    if (g.phase === 'pass') M.act(g, { t: 'ready' }, BANK);
    else if (g.phase === 'answer') { turns.push([g.i, p]); const k = hit(p, g.i) ? self(o, g.i) : (self(o, g.i) + 1) % 4; M.act(g, { t: 'submit', self: q.opts[self(p, g.i)].id, guess: q.opts[k].id }, BANK); }
    else if (g.phase === 'reveal') M.act(g, { t: 'next' }, BANK);
    else if (g.phase === 'more') M.act(g, { t: g.sets < sets ? 'more' : 'finish' }, BANK);
    else break;
  }
  return { g, phases, turns };
}

// ---------------------------------------------------------------- 1. both sides, every question
const sidesProblems = M => {
  const out = [];
  for (const first of [0, 1]) {
    const { g, phases, turns } = scripted(M, { first });
    if (!M.done(g)) out.push(`first ${first}: did not finish`);
    if (g.qs.length !== real.N || new Set(g.qs).size !== real.N) out.push(`first ${first}: not ${real.N} different questions`);
    g.picks.forEach((p, i) => { for (const s of [0, 1]) if (!p[s]?.self || !p[s]?.guess) out.push(`q${i}: player ${s} did not answer both sides`); });
    if (phases.join() !== 'pass,answer,pass,answer,reveal') out.push(`phases ${phases}`);
    const firstOf = i => turns.find(t => t[0] === i)?.[1];
    if (firstOf(0) !== first || firstOf(1) !== 1 - first) out.push(`first ${first}: who starts does not alternate (${firstOf(0)}, ${firstOf(1)})`);
  }
  return out;
};
await line(`1. a one-phone game of ${real.N} completes with either player first; on every question both answer for themself and guess the other, on one screen`, () => { const p = sidesProblems(G); assert.deepEqual(p, [], p.slice(0, 3).join('; ')); });
await line('1. known bad: only one player answering each question is caught', () => assert.ok(sidesProblems(BAD.oneside).length > 0));

// ---------------------------------------------------------------- 1b. all in one go, keep going, stop early
// What the screens of an all-in-one-go game show while the second player answers: nothing of the first player's answers.
const batchProblems = M => {
  const out = [];
  for (const first of [0, 1]) {
    let passes = 0, last = '';
    const { g, turns } = scripted(M, { first, flow: 'batch', onStep: g => {
      if (g.phase === 'pass' && last !== 'pass') passes++;
      last = g.phase;
      if (g.phase !== 'answer' && g.phase !== 'pass') return;
      const dots = M.dotsFor(g), view = M.askView(g);
      if (dots.some((d, i) => i >= g.rev && d && d !== 'now')) out.push(`first ${first}: a dot shows an answer before its reveal (${dots})`);
      if (view.self || view.guess) out.push(`first ${first}: the ask screen starts with a pick in it`);
    } });
    if (!M.done(g) || g.picks.some(p => !p[0] || !p[1])) out.push(`first ${first}: did not finish with both answers`);
    if (passes !== 2) out.push(`first ${first}: the phone changed hands ${passes} times, want 2`);
    const order = turns.map(t => t[1]).join('');
    if (order !== String(first).repeat(real.N) + String(1 - first).repeat(real.N)) out.push(`first ${first}: answer order ${order}`);
  }
  return out;
};
await line('1b. all in one go: one player answers every question, one hand-over, the other answers; no screen shows the first player\'s answers early', () => { const p = batchProblems(G); assert.deepEqual(p, [], p.slice(0, 3).join('; ')); });
await line('1b. known bad: a screen that shows the first player\'s answers to the second is caught', () => assert.ok(batchProblems(BAD.batchpeek).length > 0));
await line('1b. Less passing keeps every submitted answer and reveals each question once, even halfway through a hand-over', () => {
  for (const first of [0, 1]) for (const step of [0, 1]) for (const at of [0, 1, 2, real.N - 2, real.N]) {
    const reveals = [];
    const { g, turns } = scripted(G, { first, sets: 2, onStep(g) {
      if (g.phase === 'pass' && g.flow === 'turns' && g.i === at && g.step === step) {
        const player = G.turn(g), keep = G.keeps(g);
        assert.ok(G.act(g, { t: 'batch' }));
        assert.equal(G.turn(g), player);
        assert.equal(G.keeps(g), keep);
        assert.equal(G.canBatch(g), false);
      }
      if (g.phase === 'reveal') reveals.push(g.i);
    } });
    assert.equal(g.flow, 'batch');
    assert.deepEqual(reveals, g.qs.map((_, i) => i));
    assert.equal(G.scoreOf(g), 2 * g.qs.length);
    const end = at < real.N ? real.N : g.qs.length, player = (first + at + step) % 2;
    assert.deepEqual(turns.slice(2 * at + step, 2 * end), [
      ...Array.from({ length: end - at }, (_, i) => [at + i, player]),
      ...Array.from({ length: end - at - step }, (_, i) => [at + step + i, 1 - player]),
    ]);
  }
});
await line('1b. room temperature and spice keep their order, other choices shuffle with None last', () => {
  const order = id => {
    let rank = 1;
    return G.answerOrder(Q.get(id), () => rank -= 0.1).map(({ o }) => o.id);
  };
  for (const id of ['temp', 'spicy']) assert.deepEqual(order(id), Q.get(id).opts.map(o => o.id));
  const dinner = order('dinner');
  assert.equal(dinner.at(-1), 'dinner.none');
  assert.notDeepEqual(dinner, Q.get('dinner').opts.map(o => o.id));
});
await line(`1b. keep going: after ${real.N} questions the game offers ${real.EXTRA} more, all different, same mix rules, until the bank or ${real.MAX_SETS} sets run out`, () => {
  for (const flow of ['turns', 'batch']) {
    const { g } = scripted(G, { flow, sets: 3 });
    assert.equal(g.qs.length, real.N + 2 * real.EXTRA, flow); assert.equal(new Set(g.qs).size, g.qs.length, `${flow}: a question repeats`);
    assert.equal(G.result(g).of, 2 * g.qs.length);
    const extra = g.qs.slice(real.N).map(kind); assert.ok(extra.filter(k => k === 'l').length === 2, `${flow}: ${extra.join('')}`);
  }
  const g = real.newGame(BANK, { seed: 4 }); g.sets = real.MAX_SETS; assert.ok(!real.canMore(BANK, g), 'no cap on sets');
});
const stopProblems = M => {
  const out = [];
  for (const flow of ['turns', 'batch']) {
    const g = M.newGame(BANK, { seed: 9, flow });
    let steps = 0;
    while (!M.done(g) && steps++ < 200) {
      if (g.phase === 'reveal' && g.i === 2 && !g.stop[0]) {
        M.act(g, { t: 'stop', seat: 0 });
        if (g.stopped || M.done(g)) out.push(`${flow}: one player's stop ended the game`);
        M.act(g, { t: 'unstop', seat: 0 }); M.act(g, { t: 'stop', seat: 1 });
        if (g.stopped) out.push(`${flow}: a stop taken back still counted`);
        M.act(g, { t: 'stop', seat: 0 });
        if (!g.stopped) out.push(`${flow}: both agreed and the game went on`);
      }
      const q = Q.get(g.qs[g.i]);
      if (g.phase === 'pass') M.act(g, { t: 'ready' }, BANK);
      else if (g.phase === 'answer') M.act(g, { t: 'submit', self: q.opts[0].id, guess: q.opts[1].id }, BANK);
      else if (g.phase === 'reveal') M.act(g, { t: 'next' }, BANK);
      else break;
    }
    const want = flow === 'turns' ? 3 : real.N;
    if (!M.done(g) || g.qs.length !== want || g.picks.some(p => !p[0] || !p[1])) out.push(`${flow}: after the stop ${g.qs.length} questions (want ${want}), phase ${g.phase}`);
    if (M.result(g).of !== 2 * want) out.push(`${flow}: scored out of ${M.result(g).of}`);
  }
  return out;
};
await line('1b. stop early: one player asking does nothing until the other agrees; then the game keeps what both answered, reveals it, and ends', () => { const p = stopProblems(G); assert.deepEqual(p, [], p.slice(0, 3).join('; ')); });
await line('1b. known bad: one player\'s stop ending the game is caught', () => assert.ok(stopProblems(BAD.onestop).length > 0));

const scoreProblems = M => {
  const out = [], n = real.N;
  for (const [name, hit, want, best] of [['all', () => true, 2 * n, n], ['none', () => false, 0, 0], ['only 0 right', p => p === 0, n, 0], ['evens', (p, i) => i % 2 === 0, n, 1]]) {
    for (const first of [0, 1]) {
      const { g } = scripted(M, { first, hit });
      const r = M.result(g, id => OPTION.get(id));
      if (r.score !== want) out.push(`${name}: score ${r.score}, want ${want}`);
      if (r.of !== 2 * n) out.push(`${name}: out of ${r.of}`);
      if (r.best !== best) out.push(`${name}: best streak ${r.best}, want ${best}`);
      if (r.each[0] + r.each[1] !== r.score) out.push(`${name}: each ${r.each} does not add to ${r.score}`);
    }
  }
  return out;
};
await line('2. the score counts right guesses both ways; streaks (both right) and per-player counts agree', () => { const p = scoreProblems(G); assert.deepEqual(p, [], p.join('; ')); });
await line('2. known bad: counting every guess as a match is caught', () => assert.ok(scoreProblems(BAD.alwayshit).length > 0));
await line('2. playful titles cover every score', () => { for (let s = 0; s <= 2 * real.N; s++) assert.ok(tables.en[real.titleFor(s, 2 * real.N)], `no title for ${s}`); });

// ---------------------------------------------------------------- 3. the mix, toward gifts
const mixProblems = (M, seeds = 2000) => {
  const out = [];
  for (let seed = 1; seed <= seeds && out.length < 3; seed++) {
    const g = M.newGame(BANK, { seed });
    const k = g.qs.map(kind), light = k.flatMap((x, i) => (x === 'l' ? [i] : []));
    const n = x => k.filter(y => y === x).length;
    if (n('l') !== real.LIGHT || n('w') !== real.WISH || n('g') !== real.N - real.LIGHT - real.WISH) out.push(`seed ${seed}: ${k.join('')}`);
    if (light.some((i, j) => j && i - light[j - 1] < 2)) out.push(`seed ${seed}: light questions side by side`);
  }
  return out;
};
await line(`3. over 2000 draws each game has ${real.LIGHT} light, ${real.WISH} wish and ${real.N - real.LIGHT - real.WISH} taste questions, light ones never side by side`, () => { const p = mixProblems(G); assert.deepEqual(p, [], p.join('; ')); });
await line('3. known bad: a draw from the whole bank is caught', () => assert.ok(mixProblems(BAD.nomix).length > 0));
await line('3. every game gives each player a sheet of at least five ideas about the other (200 games)', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const { g } = scripted(G, { seed, first: seed % 2, hit: (p, i) => (i + p + seed) % 3 === 0 });
    for (const v of [0, 1]) { const n = G.sheetFor(g, v, source).length; assert.ok(n >= 5, `seed ${seed}: viewer ${v} got ${n}`); }
  }
});
await line('3. the sheet is about the OTHER player, surprises first', () => {
  const { g } = scripted(real, { first: 0, hit: (p, i) => i % 2 === 0 });
  const sheet = real.sheetFor(g, 0, id => OPTION.get(id));
  const theirs = g.picks.map(p => p[1].self), missed = g.picks.flatMap(p => (p[0].guess !== p[1].self && OPTION.get(p[1].self).ideas.en.length ? [p[1].self] : []));
  assert.ok(sheet.every(id => theirs.includes(id)), 'a pick of the viewer is on their own sheet');
  assert.deepEqual(sheet.slice(0, missed.length), missed);
});

// ---------------------------------------------------------------- 4. the questions follow the details
const adaptProblems = M => {
  const out = [], seen = (details, id, seeds = 400) => { let n = 0; for (let s = 1; s <= seeds; s++) if (M.newGame(BANK, { seed: s, details }).qs.includes(id)) n++; return n; };
  const P = t => ({ age: '35', gender: 'n', tags: [t] });
  if (seen([P('parent'), P('parent')], 'kidsasleep') < 60) out.push('both parents: the kids question rarely comes');
  if (seen([P('parent'), null], 'kidsasleep') || seen([null, null], 'kidsasleep')) out.push('the kids question came for a pair that is not both parents');
  if (seen([{ age: 'u18', gender: 'n', tags: [] }, null], 'afterwork')) out.push('a grown-up question came with an under-18 player');
  const cooks = seen([P('cooks'), null], 'kitchenwish'), none = seen([null, null], 'kitchenwish');
  if (!(cooks > none * 1.6)) out.push(`a cook does not see the kitchen wish more often (${cooks} vs ${none})`);
  return out;
};
await line('4. the questions follow the details: shared-tag questions only for both, more of a ticked hobby, none grown-up for under-18', () => { const p = adaptProblems(G); assert.deepEqual(p, [], p.join('; ')); });
await line('4. known bad: a draw that ignores the details is caught', () => assert.ok(adaptProblems(BAD.noadapt).length > 0));
await line('4. details add one idea line each to the other player\'s sheet; EN and TR have the same count', () => {
  const { g } = scripted(real, { details: [null, { age: '25', gender: 'n', tags: ['pets', 'cooks'] }] });
  const sheet = real.sheetFor(g, 0, id => OPTION.get(id) ?? DETAIL.get(id));
  assert.deepEqual(sheet.filter(id => id.startsWith('d.')).sort(), ['d.cooks', 'd.pets']);
  for (const d of DETAIL.values()) assert.equal(d.ideas.en.length, d.ideas.tr.length, d.id);
  assert.deepEqual([...DETAIL.keys()].map(k => k.slice(2)).sort(), [...real.TAGS].sort());
});

// ---------------------------------------------------------------- 5. no gift on the way in
const GIFT = /gift|hediye/i;
const giftProblems = w => {
  const out = [];
  for (const l of ['en', 'tr']) for (const [k, v] of Object.entries(w[l])) if (!/^(sheet|notes)_/.test(k) && GIFT.test(v)) out.push(`${l}.${k}`);
  for (const q of BANK) { if (GIFT.test(q.en + q.tr)) out.push(`question ${q.id}`); for (const o of q.opts) if (GIFT.test(o.en + o.tr)) out.push(`option ${o.id}`); }
  if (GIFT.test(file('./index.html'))) out.push('index.html');
  const games = JSON.parse(file('../kit/games.json')).games.find(x => x.slug === 'pair');
  if (!games || GIFT.test(JSON.stringify(games))) out.push('games.json');
  const cat = file('../experiments/catalog.js').split('\n').find(l => l.includes("'/pair/'"));
  if (cat && GIFT.test(cat)) out.push('catalog.js');
  return out;
};
await line('5. "gift" and "hediye" appear in no word used before the end, nor in index.html, games.json or the catalog', () => { const p = giftProblems(words); assert.deepEqual(p, [], p.join(', ')); });
await line('5. known bad: a tagline that names a gift is caught', () => assert.ok(giftProblems({ ...tables, en: { ...tables.en, tagline: 'gift helper' } }).length > 0));
await line('5. the page reads sheet_ words only in the end section', () => {
  const main = file('./main.js');
  const before = main.slice(0, main.indexOf('// ---------------------------------------------------------------- the end, and the cheat sheet'));
  assert.ok(before.length < main.length, 'the end section marker is missing');
  assert.ok(!/sheet_|notes_/.test(before), 'a sheet_ or notes_ word is used before the end section');
});

// ---------------------------------------------------------------- 6. notes (unchanged key and shape)
const notesProblems = M => {
  const out = [], known = id => !!(OPTION.get(id) ?? DETAIL.get(id));
  const { g } = scripted(real, { first: 1 });
  const picks = real.sheetFor(g, 0, id => OPTION.get(id));
  let n = M.readNotes(null, known);
  n = M.keepSheet(n, { id: 'a', at: 5, about: 'B', picks });
  n = M.keepSheet(n, { id: 'b', at: 6, about: '', picks: picks.slice(0, 1) });
  const back = M.readNotes(JSON.parse(JSON.stringify(n)), known);
  if (back.sheets.length !== 2 || back.sheets[1].picks.join() !== picks.join()) out.push('round trip lost a sheet');
  if (M.readNotes({ ...n, v: 2 }, known).sheets.length) out.push('another version loaded');
  const { v, ...unversioned } = n; if (M.readNotes(unversioned, known).sheets.length) out.push('an unversioned save loaded');
  if (M.readNotes('nonsense', known).sheets.length) out.push('nonsense loaded');
  if (M.dropSheet(back, 'a').sheets.map(s => s.id).join() !== 'b') out.push('delete');
  if (M.readNotes({ v: 1, sheets: [{ id: 'x', at: 1, about: 'C', picks: ['gone.option', picks[0]] }] }, known).sheets[0].picks.length !== 1) out.push('unknown option kept');
  if (real.NOTES_KEY !== 'pair:notes:v1') out.push('key');
  return out;
};
await line('6. notes: same versioned key, round trip, delete; another version, no version and nonsense are refused', () => { const p = notesProblems(G); assert.deepEqual(p, [], p.join('; ')); });
await line('6. known bad: notes that load without a version are caught', () => assert.ok(notesProblems(BAD.unversioned).length > 0));
await line('6. notes kept before this version still read: every old option id is still in the bank', () => {
  const old = 'dinner:ramen,tacos,pizza,fresh weekend:cabin,city,beach,home drink:coffee,tea,cocoa,water scent:forest,citrus,vanilla,flowers colour:warm,blue,earth,mono treat:choc,pastry,fruit,salty hobby:pottery,climb,paint,dance drive:singalong,podcast,calm,quiet saturday:sleep,outside,friends,project luxury:socks,massage,bouquet,pen book:mystery,scifi,true,comics movie:comedy,thriller,animated,docu kitchen:bake,spicy,soup,order plants:jungle,cactus,herbs,dried comfy:hoodie,pjs,blanket,dressed sport:football,racket,yoga,sofa trip:mountains,foodtrip,oldtown,road morning:coffeefirst,run,slow,read gamenight:board,cards,video,puzzle selfcare:bath,walk,skin,nap dessert:icecream,cake,baklava,berries cafe:cosy,bookcafe,garden,busy learn:language,instrument,cuisine,knit animal:cat,dog,bird,fish season:spring,summer,autumn,winter photos:framed,onphone,camera,live';
  const ids = old.split(' ').flatMap(s => { const [q, os] = s.split(':'); return os.split(',').map(o => `${q}.${o}`); });
  const gone = ids.filter(id => !OPTION.get(id)?.ideas.en.length);
  assert.deepEqual(gone, []);
});
await line('6. full notes: only the selected sheet is replaced and a missing selection changes nothing', () => {
  let notes = real.readNotes(null);
  for (let i = 0; i < real.NOTES_CAP; i++) notes = real.keepSheet(notes, { id: 's' + i, at: i, about: '', picks: ['x'] });
  const sheet = { id: 'new', at: 99, about: '', picks: ['x'] };
  assert.ok(real.full(notes) && !real.full(real.dropSheet(notes, 's3')), 'full at the cap only');
  assert.equal(real.keepSheet(notes, sheet), null, 'no replacement was selected');
  assert.equal(real.keepSheet(notes, sheet, 'gone'), null, 'another tab already replaced the selection');
  for (const target of notes.sheets) {
    assert.deepEqual(real.keepSheet(notes, sheet, target.id).sheets, [sheet, ...notes.sheets.filter(s => s !== target)]);
  }
  const withRoom = real.dropSheet(notes, 's3');
  assert.deepEqual(real.keepSheet(withRoom, sheet, 's2').sheets, [sheet, ...withRoom.sheets], 'room since selection: keep both');
});
await line('6. a kept sheet with no name is headed by the right player: the id ends in the viewer\'s seat', () => {
  assert.equal(real.aboutSeat('m1-3-0'), 1); assert.equal(real.aboutSeat('m1-3-1'), 0); assert.equal(real.aboutSeat('old'), null);
  const main = file('./main.js');
  assert.match(main, /id: `\$\{Date\.now\(\)\.toString\(36\)\}-\$\{gameNo\}-\$\{viewer\}`/, 'the id still ends in the viewer');
  assert.match(main, /aboutSeat\(s\.id\) === 0 \? 'p1' : 'p2'/, 'the heading reads the seat');
});

// ---------------------------------------------------------------- 7. remembered pairs and the other saves
const savesProblems = M => {
  const out = [];
  // a phone from before this version: only pair:prefs, with the two names
  const prefs = { v: 1, sound: true, games: 3, names: ['Ada', 'Bo'] };
  const local = M.readLocal(null, prefs), me = M.readMe(null, prefs, () => 'ab'.repeat(16));
  if (local.names.join() !== 'Ada,Bo' || local.colours.join() !== 'coral,teal') out.push(`old names not carried over: ${local.names}`);
  if (me.name !== 'Ada' || me.salt !== 'ab'.repeat(16)) out.push('this phone\'s player not made from the old save');
  if (M.readMe(JSON.parse(JSON.stringify(me)), null, () => 'cd'.repeat(16)).salt !== me.salt) out.push('the salt changed on reload');
  // pairs survive a reload (JSON round trip), keep their fields, and refuse what is not theirs
  const key = 'f'.repeat(64);
  let all = M.readPairs(null);
  all = M.rememberPair(all, { id: '0123456789abcdef', key, name: 'Bo', colour: 'violet', details: { age: '25', gender: 'n', tags: ['pets'] }, code: 'ABCD', at: 1 });
  all = M.rememberPair(all, { id: '1123456789abcdef', key, name: 'Cem', colour: 'gold', at: 2 });
  all = M.rememberPair(all, { id: '0123456789abcdef', games: 2 });
  const back = M.readPairs(JSON.parse(JSON.stringify(all)));
  const bo = back.pairs.find(p => p.name === 'Bo');
  if (back.pairs.length !== 2 || back.pairs[0].name !== 'Bo') out.push(`pairs after reload: ${back.pairs.map(p => p.name)}`);
  if (!bo || bo.key !== key || bo.colour !== 'violet' || bo.games !== 2 || bo.code !== 'ABCD' || bo.details?.tags.join() !== 'pets') out.push('a pair lost a field');
  if (M.forgetPair(back, '0123456789abcdef').pairs.map(p => p.name).join() !== 'Cem') out.push('forget');
  if (M.readPairs({ pairs: back.pairs }).pairs.length || M.readPairs({ v: 2, pairs: back.pairs }).pairs.length) out.push('pairs with no or another version loaded');
  if (M.readPairs({ v: 1, pairs: [{ id: 'x', key: 'y' }] }).pairs.length) out.push('a broken pair loaded');
  let many = M.readPairs(null); for (let i = 0; i < 20; i++) many = M.rememberPair(many, { id: i.toString(16).padStart(16, '0'), key, at: i });
  if (many.pairs.length !== realSaves.PAIRS_CAP) out.push('no cap');
  const keys = M.readKeys({ v: 1, keys: { ABCD: { jwk: {}, at: 1000 }, WXYZ: { jwk: {}, at: 0 } } }, 1000 + 3600e3);
  if (!keys.keys.ABCD) out.push('a fresh pairing key lost');
  if (M.readKeys({ v: 1, keys: { ABCD: { jwk: {}, at: 0 } } }, 2 * 864e5).keys.ABCD) out.push('an old pairing key kept');
  return out;
};
await line('7. saves: an old phone keeps its names; remembered pairs survive a reload with every field; unversioned, other-version and broken saves read as empty', () => { const p = savesProblems(S); assert.deepEqual(p, [], p.join('; ')); });
await line('7. known bad: pairs that load without a version are caught', () => assert.ok(savesProblems(SAVES.unversionedpairs).length > 0));
await line('7. known bad: a phone that drops the old names is caught', () => assert.ok(savesProblems(SAVES.nomigrate).length > 0));
await line('7. the old keys keep their shapes: pair:prefs and pair:notes:v1 are read as before, the new keys are versioned', () => {
  assert.equal(realSaves.PREFS, 'pair:prefs');
  for (const k of [realSaves.ME, realSaves.LOCAL, realSaves.PAIRS, realSaves.KEYS, realSaves.HIDE, realSaves.FILLED, realSaves.EXTRAS_KEY]) assert.match(k, /^pair:[a-z]+:v1$/);
  const x = realSaves.readExtra({ v: 1, argues: 3, clubs: { '0123456789abcdef': 'ABCD2345', '0123456789abcdee': 'bad', nothex: 'ABCD2345' } });
  assert.deepEqual([x.argues, Object.keys(x.clubs)], [3, ['0123456789abcdef']]); assert.deepEqual(realSaves.readExtra({ argues: 9 }), { v: 1, argues: 0, clubs: {} });
  const h = realSaves.readHide(JSON.parse(JSON.stringify({ v: 1, seen: true, pairs: ['0123456789abcdef', 'bad'] })));
  assert.deepEqual([h.seen, h.pairs], [true, ['0123456789abcdef']]); assert.equal(realSaves.readHide({ seen: true }).seen, false, 'an unversioned hide save loaded');
  const f = realSaves.readFilled({ v: 1, local: [true], pairs: { '0123456789abcdef': { age: '25', gender: 'n', tags: ['pets'] } } });
  assert.deepEqual([f.local, f.pairs['0123456789abcdef'].tags], [[true, false], ['pets']]); assert.equal(Object.keys(realSaves.readFilled({ local: [true] }).pairs).length, 0);
  const main = file('./main.js');
  assert.match(main, /prefs\.games\+\+; storePrefs\(\)/, 'pair:prefs.games still counts finished games');
});

// ---------------------------------------------------------------- 8. colours
const colourProblems = M => {
  const out = [];
  for (const a of real.COLOURS) for (const b of real.COLOURS) {
    const [x, y] = M.colours(a, b);
    if (x === y) out.push(`${a}/${b} gave both ${x}`);
    if (x !== a || (a !== b && y !== b)) out.push(`${a}/${b} changed a free pick: ${x}/${y}`);
  }
  return out;
};
await line('8. colours: when both pick the same, the second player gets the next free one; free picks are kept', () => { const p = colourProblems(G); assert.deepEqual(p, [], p.slice(0, 2).join('; ')); });
await line('8. known bad: two players holding one colour is caught', () => assert.ok(colourProblems(BAD.nocolour).length > 0));
await line('8. the page names whose turn it is beside the colour (not colour alone), and swatches say their colour', () => {
  const main = file('./main.js'), html = file('./index.html');
  assert.match(main, /\$\('whoseName'\)\.textContent = nameOf\(p\)/); assert.match(html, /id="whoseName"/);
  assert.match(main, /aria-label', t\('colourAria'/);
  for (const c of real.COLOURS) for (const l of ['en', 'tr']) assert.ok(tables[l]['c_' + c], `${l}.c_${c}`);
});
await line('8. colour contrast: the white tick on every swatch, and the band text on paper, are at least 3:1 and 4.5:1', () => {
  const main = file('./main.js'), hex = Object.fromEntries([...main.matchAll(/(\w+): '#([0-9a-f]{6})'/g)].map(m => [m[1], m[2]]));
  const lum = h => { const c = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  for (const c of real.COLOURS) { assert.ok(hex[c], `no hex for ${c}`); assert.ok(ratio(hex[c], 'ffffff') >= 3, `${c} tick ${ratio(hex[c], 'ffffff').toFixed(2)}`); }
  assert.ok(ratio('4a2338', 'fffaf3') >= 4.5);
});

// ---------------------------------------------------------------- 9. two phones: the real table rules, the real wire
const P = [{ name: 'Ada', colour: 'teal', details: { age: '25', gender: 'n', tags: ['cooks', 'parent'] } }, { name: 'Bo', colour: 'teal', details: { age: '35', gender: 'n', tags: ['parent', 'pets'] } }];
// The second player is slow (answers on every fifth step), so one phone has locked long before the other.
const slow = (seat, i, q, step) => (seat === 1 && step % 5 ? null : answer(seat, i, q));
const answer = (seat, i, q) => { const n = q?.opts.length ?? 5; return { self: (i + seat) % n, guess: (i + 2 * seat + (i % 3 === 0 ? 1 : 0)) % n }; }; // the last one is "None of these" (not on the fixed questions)
// What a phone could learn early: before seat s has locked question r, can the list it holds tell it the other's answers?
function peekProbe(found) {
  return ({ bots, table, seat, view, t }) => {
    const other = 1 - seat, bot = bots[seat];
    if (!bot.game) return;
    for (let r = 0; r < bot.game.qs.length; r++) {
      if (view.locks[r]?.[seat]) continue; // only what it holds before its own lock counts
      if (view.opens[r]?.[other]) found.push(`seat ${seat} read q${r} before locking`);
      if (table.log.some(m => m[0] === other && m[1] === net.OPEN && m[2] === r)) found.push(`seat ${other} opened q${r} before seat ${seat} locked`);
      // brute force: the 64 answer pairs against the lock, with secrets a cheat could try (no salt, the pair key)
      const lock = view.locks[r]?.[other];
      if (lock) for (const secret of [new Uint8Array(11), bot.key ? net.hmac(bot.key, 'x').slice(0, 11) : new Uint8Array(11)])
        for (let k = 0; k < 64; k++) if (net.toHex(net.lockOf(t, other, r, k >> 3, k & 7, secret)) === net.toHex(lock)) found.push(`seat ${seat} opened q${r}'s lock by trying`);
    }
  };
}
const two = await pairPlay({ seed: 7, players: P, answer, fns, M: NET });
const twoProblems = run => {
  const out = [], [a, b] = run.games;
  if (!a || !b) return ['a phone never started the game'];
  if (run.keys[0] !== run.keys[1] || !run.keys[0]) out.push('the two phones hold different pair keys');
  if (a.qs.join() !== b.qs.join()) out.push('the two phones drew different questions');
  if (JSON.stringify(a.picks) !== JSON.stringify(b.picks)) out.push('the two phones see different answers');
  a.picks.forEach((p, i) => { for (const s of [0, 1]) { const q = Q.get(a.qs[i]), want = answer(s, i, q); if (!p[s] || p[s].self !== q.opts[want.self].id || p[s].guess !== q.opts[want.guess].id) out.push(`q${i} seat ${s}`); } });
  if (a.colours.join() !== b.colours.join() || a.colours[0] === a.colours[1]) out.push(`colours ${a.colours} / ${b.colours}`);
  if (a.names.join() !== 'Ada,Bo' || b.names.join() !== 'Ada,Bo') out.push('names');
  const drawn = details => real.newGame(BANK, { seed: run.table.seed, details }).qs.join();
  if (a.qs.join() !== drawn(P.map(p => p.details)) || a.qs.join() === drawn([null, null])) out.push('the details did not reach the draw');
  if (a.qs.length !== real.N || a.stopped) out.push(`the game has ${a.qs.length} questions, stopped ${a.stopped}`);
  return out;
};
await line(`9. two bot phones through the table rules: same key, same ${real.N} questions, both sides answered on each, same answers, colours synced and distinct (${two.table.log.length} moves)`, () => { const p = twoProblems(two); assert.deepEqual(p, [], p.slice(0, 3).join('; ')); });
await line('9. peek: before a phone locks a question, the list it holds shows nothing of the other\'s answers (opens, or the lock by trying)', async () => {
  const found = [];
  await pairPlay({ seed: 11, players: P, answer: slow, fns, probe: peekProbe(found) });
  assert.deepEqual(found.slice(0, 3), []);
});
await line('9. known bad: a phone that opens before the other has locked is caught', async () => {
  const found = []; await pairPlay({ seed: 11, players: P, answer: slow, fns: FNS.peek, probe: peekProbe(found) }); assert.ok(found.length > 0);
});
await line('9. known bad: a lock with a guessable secret is caught', async () => {
  const found = []; await pairPlay({ seed: 11, players: P, answer: slow, fns: FNS.nosalt, probe: peekProbe(found) }); assert.ok(found.length > 0);
});
await line('9. the server holds no names, colours, details or answers: a phone with another key reads nothing, and the move list has no name bytes', () => {
  const t = { code: CODE, game: two.table.game, seed: two.table.seed };
  const stranger = net.readLog(two.table.log, t, new Uint8Array(32).fill(9));
  assert.ok(!stranger.profiles[0] && !stranger.profiles[1], 'a stranger read a profile');
  assert.deepEqual(Object.values(stranger.opens).filter(o => o[0] || o[1]), [], 'a stranger read an answer');
  const bytes = net.fromInts(two.table.log.flatMap(m => m.slice(3)), 2 * two.table.log.length * 6);
  const text = new TextDecoder('latin1').decode(bytes);
  for (const w of ['Ada', 'teal', 'cooks']) assert.ok(!text.includes(w), `"${w}" in the clear`);
  for (const s of two.table.seats) assert.equal(s.n, 'Friend');
});
await line('9. a reload mid-game: each phone finds its own locked answers again from the list and its salt', () => {
  const t = { code: CODE, game: two.table.game, seed: two.table.seed };
  for (const seat of [0, 1]) {
    const got = net.ownPicks(two.views[seat], { seat, salt: two.bots[seat].salt, t });
    for (let i = 0; i < real.N; i++) assert.deepEqual(got[i], answer(seat, i, Q.get(two.bots[seat].game.qs[i])), `seat ${seat} q${i}`);
  }
});
// The hidden cheat sheet: the code's maker (seat 0 here) ticks "keep the gift ideas for me". The flag travels inside the
// sealed profile; the partner's phone reads it and never builds or shows a sheet; the maker's phone still does.
const hideProblems = async M => {
  const out = [], run = await pairPlay({ seed: 21, players: [{ ...P[0], hide: true }, P[1]], answer, fns, M: NET });
  const prof = run.views.map(v => v.profiles.map(net.fromWire));
  if (!prof[1][0]?.hide || prof[1][1]?.hide) out.push('the flag did not reach the partner\'s phone as sent');
  const shown = seat => M.guideShown(prof[seat][seat]?.hide, prof[seat][1 - seat]?.hide);
  if (shown(1)) out.push('the partner\'s phone may show a sheet');
  if (!shown(0)) out.push('the maker\'s phone lost its sheet');
  if (!M.guideShown(false, false) || !M.guideShown(true, true)) out.push('a pair with no hiding lost the sheet');
  const t = { code: CODE, game: run.table.game, seed: run.table.seed };
  if (net.readLog(run.table.log, t, new Uint8Array(32).fill(3)).profiles[0]) out.push('the flag is readable without the pair key');
  return out;
};
await line('9b. hidden sheet: the partner\'s phone gets the flag sealed and shows no sheet; the maker\'s phone keeps it; a stranger cannot read the flag', async () => { const p = await hideProblems(G); assert.deepEqual(p, [], p.join('; ')); });
await line('9b. known bad: a partner\'s phone that shows the sheet anyway is caught', async () => assert.ok((await hideProblems(BAD.hideleak)).length > 0));
await line('9b. the page builds a sheet only through mayShowSheet(), which checks guideShown() first', () => {
  const main = file('./main.js');
  const calls = [...main.matchAll(/sheetFor\(/g)].length, gate = /function mayShowSheet\(\)\s*\{[^}]*guideShown\(/.test(main);
  assert.ok(gate, 'no mayShowSheet() gate on guideShown()');
  assert.equal(calls, 1, `sheetFor( is called ${calls} times; the one call must sit behind the gate`);
  assert.match(main, /if \(!mayShowSheet\(\)\) return \[\];[^\n]*\n?[^\n]*sheetFor\(/, 'the one sheetFor call is not right after the gate');
});
// Stop early on two phones: a VOTE from one phone does not stop; both do. Votes go after the third question.
const wireStop = async (M, who) => {
  let started = false;
  return pairPlay({ seed: 31, players: P, answer: (seat, i, q) => (i < 3 || started ? answer(seat, i, q) : null), fns, M,
    more: (seat, bot) => { if (bot.game && Object.keys(bot.picks).length >= 3 && bot.view?.opens[2]?.[0] && bot.view?.opens[2]?.[1]) started = true; return started ? { votes: { stop: who.includes(seat) ? 1 : 0, more: 0, finish: 0 } } : {}; } });
};
const wireStopProblems = async M => {
  const out = [];
  const one = await wireStop(M, [0]);
  if (one.games.some(g => g.stopped)) out.push('one phone\'s stop vote stopped the game');
  const both = await wireStop(M, [0, 1]);
  if (!both.games.every(g => g.stopped)) out.push('both voted and the game went on');
  if (both.games[0].qs.join() !== both.games[1].qs.join() || both.games[0].qs.length < 3) out.push(`the phones kept different questions (${both.games.map(g => g.qs.length)})`);
  return out;
};
await line('9c. stop early on two phones: one vote does nothing, both votes end the game on both phones with the same questions', async () => { const p = await wireStopProblems(NET); assert.deepEqual(p, [], p.join('; ')); });
await line('9c. known bad: one phone\'s vote stopping the game is caught', async () => {
  const bad = { ...net, readLog: (...a) => { const v = net.readLog(...a); if (v.stopK === null && (v.votes[0].stop || v.votes[1].stop)) { let k = 0; while (v.locks[k]?.[0] && v.locks[k]?.[1]) k++; v.stopK = k; } return v; } };
  assert.ok((await wireStopProblems(bad)).length > 0);
});
await line('9c. keep going on two phones: both ask for more, both phones draw the same extra questions', async () => {
  const run = await pairPlay({ seed: 41, players: P, answer, fns, M: NET, more: () => ({ votes: { stop: 0, more: 2, finish: 0 } }) });
  const [a, b] = run.games;
  assert.equal(a.qs.length, real.N + real.EXTRA); assert.equal(a.qs.join(), b.qs.join()); assert.equal(JSON.stringify(a.picks), JSON.stringify(b.picks));
  const solo = await pairPlay({ seed: 41, players: P, answer, fns, M: NET, more: seat => ({ votes: { stop: 0, more: seat ? 2 : 0, finish: 0 } }) });
  assert.equal(solo.games[0].qs.length, real.N, 'one phone asking for more added questions');
});
await line('9c. nudges and emojis cross the wire, capped; details filled in for the other player never do (retired move 8 is ignored)', async () => {
  const run = await pairPlay({ seed: 51, players: P, answer, fns, M: NET, more: seat => (seat === 0 ? { nudges: 99, emojis: [0, 5, 2, 9], fill: { gen: 0, details: { age: '35', gender: 'f', tags: ['pets'] } } } : {}) });
  const v = run.views[1];
  assert.equal(v.nudges[0], net.NUDGE_CAP, 'nudges not capped');
  assert.equal(v.emojis[0], 3, 'an emoji outside the list was counted');
  const t = { code: CODE, game: run.table.game, seed: run.table.seed };
  assert.ok(!run.table.log.some(row => row[1] === 8), 'a filled-in details move reached the table');
  assert.ok(!('FILL' in net) && ![net.KEY, net.PROFILE, net.LOCK, net.OPEN, net.VOTE, net.NUDGE, net.EMOJI, net.ARGUE, net.GO, net.CLUB, net.STATE, net.PAST, net.ARG].includes(8), 'move 8 is used again');
  // An older page may still send one: the list reads the same with it as without it.
  const plain = net.readLog(run.table.log, t, run.bots?.[0]?.key ?? null), old = net.readLog([...run.table.log, [0, 8, 0, 1, 2, 3, 4, 5, 6]], t, run.bots?.[0]?.key ?? null);
  assert.deepEqual(old, plain);
});

// ---------------------------------------------------------------- 10. the lab: more data, still no names and nothing typed
// What may go to the lab: ids from fixed lists (questions, options, play styles, modes), numbers, true/false.
const LAB_IDS = new Set([...FUN.map(q => q.id), ...FUN.flatMap(q => q.opts.map(o => o.id)), ...real.CLUES, ...Q.keys(), ...OPTION.keys(), ...real.STYLES, 'one', 'two', 'turns', 'batch', '', ...real.ARGUES, 'both', 'none', ...realExtra.PROMO_STEPS, 'end', 'follow', ...realExtra.FOLLOW.map(f => f.slug)]);
const labValues = (x, out = []) => { if (Array.isArray(x)) x.forEach(v => labValues(v, out)); else if (x && typeof x === 'object') Object.values(x).forEach(v => labValues(v, out)); else out.push(x); return out; };
const labProblems = M => {
  const out = [];
  const { g } = scripted(M, { first: 0, seed: 987654321, details: [{ age: '25', gender: 'f', tags: ['pets'] }, null], hit: (p, i) => i % 3 === 0 });
  g.names = ['Ada Lovelace', 'Bo']; g.colours = ['violet', 'gold'];
  const sent = [M.labStart(g, { mode: 'one' }), ...g.qs.flatMap((_, i) => [0, 1].map(s => M.labRound(g, i, s, 'one'))), M.labEnd(g)];
  const text = JSON.stringify(sent);
  for (const w of ['Ada', 'Bo"', 'violet', 'gold', String(g.seed)]) if (text.includes(w)) out.push(`"${w}" in the lab data`);
  for (const v of labValues(sent)) if (typeof v === 'string' && !LAB_IDS.has(v)) out.push(`"${v}" is not an id from a fixed list`);
  for (const v of labValues(sent)) if (!['string', 'number', 'boolean'].includes(typeof v) && v !== null) out.push(`a ${typeof v} value`);
  const r = M.labRound(g, 0, 1, 'one');
  for (const k of ['q', 's', 'g', 'hit', 'mirror', 'ms', 'ch', 'them']) if (!(k in (r ?? {}))) out.push(`a round lacks ${k}`);
  if (Object.keys(M.labSummary(g)).sort().join() !== 'best,of,score' || g.picks.some(p => JSON.stringify(M.labSummary(g)).includes(p[0].self))) out.push('the old summary changed or carries answers');
  const e = M.labEnd(g);
  if (!e.cues?.length || !real.STYLES.includes(e.cues[0].style) || !('sets' in e) || !('stopped' in e)) out.push('the end lacks cues, sets or stopped');
  const ts = [{ push: 31, give: 0 }, { push: 4, give: 2500 }], more = [M.argueLab('tug', ts), M.argueLab('right', ts, [1]), realExtra.promoLab('card', ['lantern', 'pitch']), realExtra.promoLab('end', [], 'duel')];
  for (const v of labValues(more)) if ((typeof v === 'string' && !LAB_IDS.has(v)) || !['string', 'number', 'boolean'].includes(typeof v) && v !== null) out.push(`argue or promo lab value ${v}`);
  if (M.argueLab('right', ts, [1]).seats.length !== 1) out.push('two phones: the argue record tells about the other seat');
  // Round 6: a just-for-fun pick and the small cues, as ids and numbers only.
  const fun = [M.funLab(FUN[0].id, FUN[0].opts[1].id, 1, 1234.6, true), M.cuesLab(g, 0, { [g.qs[0]]: g.picks[0][0].self }), M.cuesLab(g, 1)];
  for (const v of labValues(fun)) if ((typeof v === 'string' && !LAB_IDS.has(v)) || !['string', 'number', 'boolean'].includes(typeof v)) out.push(`fun or cues lab value ${v}`);
  if (fun[0].ms !== 1235 || fun[0].ch !== true || !fun[1].clues.includes('again')) out.push('the fun or cues record lost a field');
  // The About you form (owner, 2026-12-24): nothing of it in any record, whoever filled it in.
  const keysOf = x => (x && typeof x === 'object' ? [...(Array.isArray(x) ? [] : Object.keys(x)), ...Object.values(x).flatMap(keysOf)] : []);
  for (const k of keysOf([...sent, ...more, ...fun])) if (['about', 'age', 'gender', 'tags', 'details'].includes(k)) out.push(`the About you form is in the lab data (${k})`);
  return out;
};
await line('10. the lab hears more (each answer by id, right or not, time, changes, which row first; play styles; sets and stops) but no name, colour, seed or typed word, and nothing from the About you form', () => { const p = labProblems(G); assert.deepEqual(p, [], p.slice(0, 3).join('; ')); });
await line('10. known bad: lab data that carries the names is caught', () => assert.ok(labProblems(BAD.labname).length > 0));
await line('10. known bad: a record that carries the About you form is caught', () => assert.ok(labProblems(BAD.aboutlab).length > 0));
await line('10. known bad: the old answer leak in the summary is caught', () => { const g = scripted(G, {}).g; const sum = JSON.stringify(BAD.leak.labSummary(g)); assert.ok(g.picks.some(p => sum.includes(p[0].self))); });
await line('10. main.js sends the lab only these: rec.event with a listed type and a sim lab payload; start and end with no names, colours, codes or seeds', () => {
  const main = file('./main.js');
  // Every lab event goes through event(type, data), which sends only while a run is open; nothing else calls rec.event.
  assert.deepEqual([...main.matchAll(/(?:rec|labRec)\.event\(([^;)]*)\)/g)].map(m => m[1]), ['type, data'], 'rec.event only in the event() wrapper');
  const calls = [...main.matchAll(/(?<![\w.])event\(('[^;]*)\);/g)];
  assert.ok(calls.length >= 4, 'event() calls found');
  for (const m of calls) assert.match(m[1], /^'(round|more|stop|poke|argue|promo|club|fun|cues)', (labRound\(|argueLab\(|promoLab\(|funLab\(|cuesLab\(|\{ (sets|k|kind|n): [\w.]+ \})/, `event(${m[1]})`);
  for (const m of main.matchAll(/(?:rec\.|endRun\()(start|end|'finished'|'left')[(,]([^;]*)\);/g)) assert.ok(!/answers|guesses|details|filled|about|names|nameOf|picks|colour|code|seed|pair\.id/.test(m[2]), `rec.${m[1]}(${m[2]})`);
});

// ---------------------------------------------------------------- 11. time
await line('11. a whole game takes 5 to 8 minutes on one phone, less on two (estimate from taps and reading time)', () => {
  // seconds per question, one phone: hand over and Ready 3, both rows and Submit 10, the same for the other, reveal 8
  const one = ((3 + 10) * 2 + 8) * real.N + 20 /* menu */ + 25 /* score */ + 30 /* found out */ + 30 /* about you, once */ + 60 /* two sheets */;
  // two phones: both answer at once; both rows 10, wait for the other ~4, reveal 8; pairing 40 the first time
  const two = (10 + 4 + 8) * real.N + 40 + 25 + 30 + 20 + 30;
  console.log(`     one phone about ${(one / 60).toFixed(1)} min, two phones about ${(two / 60).toFixed(1)} min (estimate, not measured with players)`);
  assert.ok(one / 60 >= 5 && one / 60 <= 8 && two < one);
});

// ---------------------------------------------------------------- 12. the bank and the words
const extraProblems = bank => {
  const out = [], both = bank.filter(q => q.opts.some(o => o.id === q.id + '.none'));
  if (both.length < 0.9 * bank.length) out.push(`only ${both.length} of ${bank.length} questions offer "None of these"`);
  for (const q of bank) { if (q.opts.length !== (q.fixed ? 5 : 6)) out.push(`${q.id}: ${q.opts.length} options`); if (q.opts.some(o => o.id === q.id + '.other')) out.push(`${q.id}: "something else" is offered again`); }
  return out;
};
await line('12. one "None of these" on most questions (all but the fixed ones), as a fixed id, never typed text; "something else" is gone', () => { const p = extraProblems(BANK); assert.deepEqual(p, [], p.slice(0, 3).join('; ')); assert.ok(!/<input[^>]*id="other/i.test(file('./index.html')), 'a text box for "something else"'); });
await line('12. known bad: a bank with no "None of these" is caught', () => assert.ok(extraProblems(REAL_BANK.map(q => ({ ...q, opts: q.opts.filter(o => !real.isExtra(o.id)) }))).length > 0));
await line('12. bank: at least 100 questions, five real answers each (plus "None of these"), ids unique, every icon drawn, every answer a trait', () => {
  assert.ok(BANK.length >= 100, `${BANK.length}`);
  const ids = BANK.flatMap(q => [q.id, ...q.opts.map(o => o.id)]); assert.equal(new Set(ids).size, ids.length, 'an id repeats');
  for (const q of BANK) { assert.equal(q.opts.filter(o => !real.isExtra(o.id)).length, 5, q.id); for (const o of q.opts) { assert.ok(ICONS.includes(o.icon), `${o.id}: no icon ${o.icon}`); assert.ok(o.trait || real.isExtra(o.id), `${o.id}: no trait`); } }
  for (const q of FUN) { assert.equal(q.opts.length, 5, q.id); for (const o of q.opts) assert.ok(ICONS.includes(o.icon), `${o.id}: no icon ${o.icon}`); }
  for (const d of [...CUE.values(), ...FILLED.values()]) assert.ok(ICONS.includes(d.icon), `${d.id}: no icon`);
  assert.ok(FUN.length >= 12 && ANIMALS.length >= 20, `fun ${FUN.length}, animals ${ANIMALS.length}`);
  assert.deepEqual([...CUE.keys()].map(k => k.slice(2)).sort(), [...real.STYLES].sort());
  for (const d of DETAIL.values()) assert.ok(ICONS.includes(d.icon), `${d.id}: no icon`);
  const n = k => BANK.filter(q => q.kind === k).length; assert.ok(n('g') >= 50 && n('w') >= 16 && n('l') >= 24, `g ${n('g')} w ${n('w')} l ${n('l')}`);
});
// Round 6 rubric (NOTES.md "The question rubric"): what a check can hold of it.
const bankProblems = (bank, fun) => {
  const out = [], LIM = { q: 44, en: 22, tr: 26 };
  for (const q of [...bank, ...fun]) {
    const realOpts = q.opts.filter(o => !real.isExtra(o.id));
    if (realOpts.length < 5) out.push(`${q.id}: ${realOpts.length} real options`);
    for (const l of ['en', 'tr']) {
      if (!q[l]?.trim()) out.push(`${q.id}: no ${l}`);
      if ([...(q[l] ?? '')].length > LIM.q) out.push(`${q.id}: ${l} question is ${[...q[l]].length} long`);
      const seen = new Set();
      for (const o of q.opts) {
        const text = (o[l] ?? '').trim().toLocaleLowerCase(l);
        if (!text) out.push(`${o.id}: no ${l}`);
        if (seen.has(text)) out.push(`${o.id}: "${o[l]}" twice in one question`);
        seen.add(text);
        if ([...text].length > LIM[l]) out.push(`${o.id}: ${l} option is ${[...text].length} long`);
      }
    }
  }
  return out;
};
await line('12. question quality: at least five real options (no exceptions), no option text twice in a question, both languages, lengths that fit 320 px; the just-for-fun questions too', () => { const p = bankProblems(BANK, FUN); assert.deepEqual(p, [], p.slice(0, 4).join('; ')); });
await line('12. known bad: a four-option question, a doubled option, a missing Turkish line and an overlong option are each caught', () => {
  const [a, b, c, d, ...rest] = REAL_BANK, cut = { ...a, opts: a.opts.slice(1) }, twice = { ...b, opts: b.opts.map((o, k) => (k === 1 ? { ...o, en: b.opts[0].en } : o)) };
  const mute = { ...c, opts: c.opts.map((o, k) => (k === 2 ? { ...o, tr: ' ' } : o)) }, long = { ...d, opts: d.opts.map((o, k) => (k === 0 ? { ...o, en: 'A very long answer that cannot fit' } : o)) };
  for (const [bad, word] of [[cut, 'real options'], [twice, 'twice'], [mute, 'no tr'], [long, 'long']]) assert.ok(bankProblems([bad, ...rest], []).some(x => x.includes(word)), word);
});
await line('12. retired questions and the old "something else" ids still resolve (a kept note or an old record never points at nothing), and none is offered', () => {
  for (const q of OLD) { assert.ok(!BANK.some(b => b.id === q.id), q.id); for (const o of q.opts) assert.equal(OPTION.get(o.id).q.id, q.id); }
  for (const q of BANK.filter(b => !b.fixed)) { assert.ok(OPTION.get(`${q.id}.other`), q.id); assert.ok(!q.opts.some(o => o.id.endsWith('.other')), q.id); }
  assert.ok(BANK.length <= 160, 'the "asked before" list (net.js PAST) holds 160 questions');
});
await line('12. Turkish is complete: same keys, none empty, same placeholders; every question, option and idea in both, same number of ideas', () => {
  const en = Object.keys(words.en).sort(), tr = Object.keys(words.tr).sort();
  assert.deepEqual(tr, en);
  for (const l of ['en', 'tr']) for (const [k, v] of Object.entries(words[l])) assert.ok(String(v).trim(), `${l}.${k} is empty`);
  for (const x of [...FUN, ...FUN.flatMap(q => q.opts), ...ANIMALS]) assert.ok(x.en.trim() && x.tr.trim(), x.id);
  for (const d of [...CUE.values(), ...FILLED.values()]) assert.equal(d.ideas.en.length, d.ideas.tr.length, d.id);
  for (const q of BANK) {
    assert.ok(q.en.trim() && q.tr.trim(), q.id);
    for (const o of q.opts) {
      assert.ok(o.en.trim() && o.tr.trim(), o.id);
      assert.equal(o.ideas.en.length, o.ideas.tr.length, `${o.id}: ${o.ideas.en.length} English ideas, ${o.ideas.tr.length} Turkish`);
      if (!real.isExtra(o.id)) assert.equal(o.ideas.en.length > 0, q.kind !== 'l', `${o.id}: ideas only on taste and wish questions`);
    }
  }
  for (const k of Object.keys(tables.en)) for (const v of (tables.en[k].match(/\{\w+\}/g) ?? [])) assert.ok(tables.tr[k].includes(v), `tr.${k} lacks ${v}`);
});
await line('12. every word the page asks for exists in both languages', () => {
  const src = file('./main.js') + file('./index.html') + file('./extra.js');
  const keys = new Set([...src.matchAll(/\bt\('([a-zA-Z_0-9]+)'/g)].map(m => m[1]).concat([...src.matchAll(/data-i18n(?:-aria)?="([^"]+)"/g)].map(m => m[1])));
  const missing = [...keys].filter(k => !k.endsWith('_')).flatMap(k => ['en', 'tr'].filter(l => !(k in tables[l])).map(l => `${l}.${k}`));
  for (const [pre, list] of [['c_', real.COLOURS], ['age_', real.AGES], ['g_', real.GENDERS], ['tag_', real.TAGS], ['pp_', ['cosy', 'bold', 'foodie', 'social', 'maker', 'calm', 'playful', 'curious']], ['pr_', ['cosy', 'bold', 'foodie', 'social', 'maker', 'calm', 'playful', 'curious']], ['st_', real.STYLES], ['stl_', real.STYLES], ['rec_', ['cosy', 'bold', 'foodie', 'social', 'maker', 'calm', 'playful', 'curious']], ['argueTitle_', real.ARGUES], ['push_', real.ARGUES], ['give_', real.ARGUES], ['argueReal_', real.ARGUES]])
    for (const v of list) for (const l of ['en', 'tr']) if (!(pre + v in tables[l])) missing.push(`${l}.${pre}${v}`);
  assert.deepEqual(missing, []);
});
await line('12. respectful: no alcohol, no adult words, no gendered words in the questions, options and ideas', () => {
  const text = BANK.flatMap(q => [q.en, ...q.opts.flatMap(o => [o.en, ...o.ideas.en])]).join(' | ');
  for (const w of ['wine', 'beer', 'cocktail', 'vodka', 'whisky', 'drunk', 'sexy', 'lingerie', 'husband', 'wife', 'boyfriend', 'girlfriend', ' his ', ' her ', ' he ', ' she ']) assert.ok(!text.toLowerCase().includes(w), `"${w.trim()}"`);
});
// Gender picks the gift (owner, 2026-12-24; until then it steered nothing). It still never gates a question.
const genderProblems = M => {
  const out = [], of = (gender, tags) => ({ age: '25', gender, tags });
  const ids = (d, filled = null) => { const { g } = scripted(real, { details: [null, d] }); return M.sheetFor(g, 0, source, filled).filter(id => /^[df]\./.test(id)); };
  const words = list => list.map(id => source(id).ideas.en[0]).join(' | ');
  for (const tags of [[], ...real.TAGS.map(t => [t]), ['cooks', 'pets']]) {
    const [f, m, x, n] = ['f', 'm', 'x', 'n'].map(k => ids(of(k, tags)));
    if (words(f) === words(m) || words(f) === words(n) || words(m) === words(n)) out.push(`${tags}: gender does not change the idea`);
    if (x.join() !== n.join() || n.join() !== tags.map(t => 'd.' + t).join()) out.push(`${tags}: "another" or "prefer not to say" changed the plain lines`);
    if (f.length !== Math.max(1, tags.length) || m.length !== f.length) out.push(`${tags}: ${f.length} lines`);
  }
  if (ids(null, of('m', ['cooks'])).join() !== 'f.m.cooks' || ids(null, of('f', [])).join() !== 'f.f') out.push('what the viewer filled in does not pick by gender');
  if (ids(of('n', []), of('f', ['cooks'])).length) out.push('a guess replaced what the player said themself');
  return out;
};
await line('12. gender picks the gift idea for a woman and a man, on this phone; "another" and "prefer not to say" keep the plain ideas', () => { const p = genderProblems(G); assert.deepEqual(p, [], p.join('; ')); });
await line('12. known bad: a sheet that ignores gender is caught', () => assert.ok(genderProblems(BAD.gendermute).length > 0));
await line('12. the gendered ideas: every tag and a general one for both, in both languages, with an icon, and no relationship words', () => {
  assert.deepEqual([...GENDERED.keys()].sort(), ['d', 'f'].flatMap(k => ['f', 'm'].flatMap(s => ['', ...real.TAGS.map(t => '.' + t)].map(t => `${k}.${s}${t}`))).sort());
  for (const d of GENDERED.values()) {
    assert.ok(ICONS.includes(d.icon), `${d.id}: no icon`); assert.equal(d.ideas.en.length, 1); assert.equal(d.ideas.tr.length, 1);
    for (const w of ['wine', 'perfume', 'sexy', 'lingerie', 'husband', 'wife', 'boyfriend', 'girlfriend', ' his ', ' her ', ' he ', ' she ']) assert.ok(!` ${d.ideas.en[0]} `.includes(w), `${d.id}: "${w.trim()}"`);
  }
});
await line('12. gender never gates a question', () => {
  for (const q of BANK) assert.ok(!('gender' in q) && q.need !== 'f' && q.boost !== 'm', q.id);
  assert.ok(!/gender/.test(file('./sim.js').split('export function eligible')[1].split('export function draw')[0]));
});


// ---------------------------------------------------------------- 13. argue it out, other games, follow, club (owner asks 2026-12-03)
const argueProblems = M => {
  const out = [], r = (a, b) => M.argueResult([a, b]);
  let seed = 7; const rand = n => { seed = (seed * 1103515245 + 12345) >>> 0; return seed % n; };
  for (let k = 0; k < 2000; k++) {
    const ts = [0, 1].map(() => ({ push: rand(60), give: rand(3) ? 0 : 1 + rand(7999) }));
    const x = M.argueResult(ts);
    for (const s of [0, 1]) if (x.win[s] && !ts[s].give) out.push(`seat ${s} won without giving way (${JSON.stringify(ts)})`);
    if (x.loud !== null && !ts[x.loud].give && x.win[x.loud]) out.push('the loudest one, who never gave way, won');
    if (ts[0].give && ts[1].give && !(x.win[0] && x.win[1])) out.push('both gave way but not both won');
    if (!ts[0].give && !ts[1].give && (x.win[0] || x.win[1])) out.push('nobody gave way but someone won');
    if (out.length) break;
  }
  const one = r({ push: 40, give: 0 }, { push: 1, give: 900 });
  if (one.loud !== 0 || one.win[0] || !one.win[1]) out.push('the classic case: the pusher looks like the winner, the one who let go wins');
  return out;
};
await line('13. argue it out: the bar follows the pushes, but only a player who gave way wins; both gave way, both win; nobody did, nobody wins (2000 random tallies)', () => { const p = argueProblems(G); assert.deepEqual(p, [], p[0]); });
await line('13. known bad: the loudest one winning is caught', () => assert.ok(argueProblems(BAD.pusherwins).length > 0));
await line('13. argue on two phones: each phone sends one tally per try, both read the same result, a second tally for the same try does not count', async () => {
  const tallies = [{ v: 0, push: 37, give: 0 }, { v: 0, push: 3, give: 4100 }];
  const run = await pairPlay({ seed: 61, players: P, answer, fns, M: net, more: seat => ({ argues: { 0: tallies[seat], 1: { v: 2, push: seat, give: seat ? 0 : 50 } } }) });
  const [a, b] = run.views;
  for (const v of [a, b]) for (const s of [0, 1]) assert.deepEqual(v.argues[0][s], tallies[s]);
  assert.deepEqual(real.argueResult(a.argues[0]), real.argueResult(b.argues[0]));
  assert.deepEqual(real.argueResult(a.argues[0]).win, [false, true]);
  const t = { code: CODE, game: run.table.game, seed: run.table.seed };
  const log = [...run.table.log, [0, net.ARGUE, 0, 0, 99, 99]];
  assert.deepEqual(net.readLog(log, t, run.bots[0].key).argues[0][0], tallies[0], 'a second tally replaced the first');
});
await line('13. other games: the pointer grows each set, none, one line, a card, then a pick, and stays there; the page draws it once per set', () => {
  const steps = [0, 1, 2, 3, 4, 9].map(X.promoStep);
  assert.deepEqual(steps, ['none', 'line', 'card', 'pick', 'pick', 'pick']);
  const main = file('./main.js');
  assert.match(main, /if \(promoDrawn === key \+ lang\(\)\) return;/, 'drawn once per set');
  assert.match(main, /if \(first && promoShown\.length\) event\('promo', promoLab\(step, promoShown\)\);/, 'told to the lab once per set');
  assert.match(main, /k = g\.sets \+ Math\.min\(2, prefs\.games\)/, 'grows with sets and games');
});
await line('13. follow: the game list keeps its order (the index goes over the table), every game is in the site catalogs with the same address, a room code round-trips, an unknown game is ignored', async () => {
  const want = ['lantern', 'haul', 'cinderhill', 'pitch', 'fixit', 'duel', 'crumbwar', 'exile'];
  assert.ok(X.FOLLOW.length <= net.GO_GAMES, 'a follow index is outside the table range');
  assert.deepEqual(X.FOLLOW.slice(0, want.length).map(f => f.slug), want, 'FOLLOW was reordered');
  const two = await realExtra.gamesForTwo();
  for (const g of two) assert.ok(X.FOLLOW.some(f => f.slug === g.slug && f.href === g.href), `${g.slug} ${g.href} is not in FOLLOW`);
  for (const c of ['AAAA', 'ZZZZ', 'KQWX']) assert.equal(net.intToRoom(net.roomToInt(c)), c);
  assert.equal(net.roomToInt('AIOA'), 0); assert.equal(net.intToRoom(0), '');
  for (const f of X.FOLLOW) assert.equal(f.room === true, f.slug === 'pitch', `${f.slug}: rooms only where link-check landed two phones at one table`);
  const run = await pairPlay({ seed: 71, players: P, answer, fns, M: net, more: seat => (seat ? { go: { game: 3, room: 'KQWX' } } : { go: { game: 1, room: '' } }) });
  assert.deepEqual([run.views[0].go[1].game, run.views[0].go[1].room, run.views[1].go[0].game, run.views[1].go[0].room], [3, 'KQWX', 1, '']);
  const t = { code: CODE, game: run.table.game, seed: run.table.seed };
  const exile = net.readLog([...run.table.log, [0, net.GO, X.followIndex('exile'), 0]], t, run.bots[1].key).go[0];
  assert.deepEqual([exile.game, exile.room], [7, '']);
  const landing = new URL(X.followHref(exile.game, 'KQWX'), 'https://example.test/');
  assert.equal(landing.pathname, '/exile/');
  assert.equal(landing.searchParams.get('src'), 'friend');
  assert.ok(!landing.searchParams.has('room') && !landing.hash, 'Exile creates its own private world invitations');
  assert.equal(net.readLog([...run.table.log, [0, net.GO, 99, 0]], t, run.bots[0].key).go[0].game, 1, 'an unknown game index was taken');
});
await line('13. club: offered from the second game together until the pair has one; its code crosses the table sealed (a stranger reads nothing, the table holds no code)', async () => {
  assert.deepEqual([X.clubOffer(1, false), X.clubOffer(2, false), X.clubOffer(5, true)], [false, true, false]);
  const code = 'ABCD2345';
  const sent = [false, false];
  const NC = mutate === 'clubopen' ? { ...net, nextMove: (view, me, f) => { if (me.club && me.key && !sent[me.seat]) { sent[me.seat] = true; return NET_CLUB.clubMove(me.key, me.t, me.seat, me.club); } return net.nextMove(view, { ...me, club: null }, f); } } : net;
  const run = await pairPlay({ seed: 81, players: P, answer, fns, M: NC, more: seat => (seat ? {} : { club: code }) });
  const t = { code: CODE, game: run.table.game, seed: run.table.seed };
  assert.equal(net.readLog(run.table.log, t, run.bots[1].key).club[0], code, 'the partner did not read the club code');
  assert.equal(net.readLog(run.table.log, t, new Uint8Array(32).fill(5)).club[0], null, 'a stranger read the club code');
  assert.ok(!run.table.log.some(m => m[1] === net.CLUB && m.slice(3).join() === [...code].map(c => c.charCodeAt(0)).slice(0, 6).join()), 'the club code sits in the table in the clear');
});
await line('13. the page: argue, follow and club go only through these paths (one tally per try, a follow only after the move is on the table, no club code in the address or the lab)', () => {
  const main = file('./main.js');
  assert.match(main, /link\.argue\(a\.n, ARGUES\.indexOf\(a\.v\), cleanTally\(a\.tallies\[seat\]\)\)/);
  assert.match(main, /link\.go\(f, room\); href = followHref\(f, room\);\n\s*await until\(\(\) => link\.state\.view\.go\[seat\]\?\.game === f, \d+\);/);
  assert.ok(!/event\([^;]*club\.code|event\([^;]*code\b/.test(main), 'a code goes to the lab');
});

// ---------------------------------------------------------------- 14. the screen rule (owner, 2026-12-03: less to take in, clear what is next)
// screen-rule.js holds the rule and what is not counted. Here: every view index.html can show. The browser checks
// (page-check.mjs, entry-check.mjs, link-check.mjs) run the same rule on the live page, with the buttons made at run time.
const TWO_MAINS = html => html.replace('<button id="two" ', '<button id="two" class="main" ');
const screenProblems = html => staticViews(html).filter(v => v.why).map(v => `${v.screen}${v.step ? '/' + v.step : ''}: ${v.why}`);
await line(`14. every view of every screen: at most ${LIMITS.main} main action, ${LIMITS.actions} actions, ${LIMITS.quiet} quiet controls`, () => {
  const html = mutate === 'twomains' ? TWO_MAINS(file('./index.html')) : file('./index.html');
  const views = staticViews(html), p = screenProblems(html);
  assert.ok(views.length >= 18 && ['menu', 'link', 'wait', 'more', 'end'].every(s => views.some(v => v.screen === s)), `only ${views.length} views read`);
  assert.deepEqual(p, [], p.join(' | '));
});
await line('14. known bad: a second main button on the menu, a fourth action, and a fourth quiet link are each caught', () => {
  assert.ok(screenProblems(TWO_MAINS(file('./index.html'))).some(x => x.startsWith('menu')), 'two mains passed');
  const b = (cls, id) => ({ el: { tag: 'button', id, cls }, up: [] });
  assert.ok(judge([b(['main'], 'a'), b([], 'b'), b([], 'c'), b([], 'd')]).why, 'four actions passed');
  assert.ok(judge([b(['link'], 'a'), b(['quiet'], 'b'), b(['link'], 'c'), b(['link'], 'd')]).why, 'four quiet controls passed');
  assert.equal(judge([b(['main'], 'a'), b([], 'b'), b([], 'c'), b(['link'], 'd'), b(['choice'], 'e')]).why, '');
  assert.equal(kindOf({ tag: 'button', id: '', cls: ['main'] }, [{ tag: 'div', id: '', cls: ['more'] }]), null, 'a button in the folded area counted');
});

// ---------------------------------------------------------------- 15. round 5: the hand-over, a fresh rematch, contrast, names of answers
// The browser side of these (a write the phone refuses, the lab's input trace, the radios' names, "Another idea") is
// page-check.mjs.
// One phone, a whole game with every hand-over card: who held the phone last, who answers next, and what keeps() says.
function handovers(sim, flow) {
  const out = [];
  for (let seed = 1; seed <= 12; seed++) {
    const g = sim.newGame(REAL_BANK, { seed, first: seed % 2, flow });
    let holder = null, guard = 0;
    while (!sim.done(g) && guard++ < 400) {
      if (g.phase === 'pass') { out.push({ same: holder === sim.turn(g), keeps: sim.keeps(g), at: `${flow} seed ${seed} q${g.i} step ${g.step}` }); sim.act(g, { t: 'ready' }); }
      else if (g.phase === 'answer') { const q = Q.get(g.qs[g.i]); holder = sim.turn(g); sim.act(g, { t: 'submit', self: q.opts[0].id, guess: q.opts[1].id }, REAL_BANK); }
      else if (g.phase === 'reveal') sim.act(g, { t: 'next' }, REAL_BANK);
      else if (g.phase === 'more') sim.act(g, { t: g.sets < 2 ? 'more' : 'finish' }, REAL_BANK);
    }
  }
  return out;
}
const handoverProblems = sim => ['turns', 'batch'].flatMap(f => handovers(sim, f)).filter(x => x.same !== x.keeps).map(x => `${x.at}: the holder ${x.same ? 'stays' : 'changes'}, the card says ${x.keeps ? 'keep' : 'hand over'}`);
await line('15. hand-over: the card says "keep the phone" exactly when the next to answer is the one who just answered (taking turns: every question after the first)', () => {
  const p = handoverProblems(G), all = ['turns', 'batch'].flatMap(f => handovers(G, f));
  assert.deepEqual(p, [], p.slice(0, 2).join('; '));
  assert.ok(all.filter(x => x.same).length >= 100 && all.filter(x => !x.same).length >= 100, 'both kinds of hand-over were not seen');
  assert.match(file('./main.js'), /const stay = keeps\(g\);[\s\S]{0,200}t\(stay \? 'passKeep' : 'passTo'/);
  for (const l of ['en', 'tr']) assert.ok(tables[l].passKeep.includes('{name}') && tables[l].passKeepSub.includes('{other}'), `${l} keep-the-phone words`);
});
await line('15. known bad: a card that tells the holder to hand the phone to themself is caught', () => assert.ok(handoverProblems(BAD.passself).length > 0));
// Play again on one phone: the game after shares no question with the game before it, while the bank can fill one.
function rematchProblems(sim) {
  const out = [];
  for (let seed = 1; seed <= 60; seed++) {
    const a = sim.newGame(REAL_BANK, { seed }), b = sim.newGame(REAL_BANK, { seed: seed * 7919 + 1, skip: a.qs });
    const again = b.qs.filter(id => a.qs.includes(id));
    if (again.length) out.push(`seed ${seed}: ${again.join(', ')} asked again`);
    if (b.qs.length !== real.N || new Set(b.qs).size !== real.N) out.push(`seed ${seed}: ${b.qs.length} questions`);
    const mix = qs => qs.map(kind).sort().join('');
    if (mix(b.qs) !== mix(a.qs)) out.push(`seed ${seed}: the mix changed (${mix(a.qs)} to ${mix(b.qs)})`);
  }
  return out;
}
await line('15. a fresh rematch on one phone: Play again shares no question with the game before it and keeps the mix; with nothing left to draw it falls back to the plain draw; two phones never skip (both phones, and an older cached page, draw from the seed alone)', () => {
  const p = rematchProblems(G); assert.deepEqual(p, [], p.slice(0, 2).join('; '));
  const all = REAL_BANK.map(q => q.id), g = G.newGame(REAL_BANK, { seed: 5, skip: all });
  assert.equal(g.qs.length, real.N, 'no game when everything was asked before');
  assert.deepEqual(G.newGame(REAL_BANK, { seed: 5 }).qs, real.draw(REAL_BANK, real.mixSeed(5, [null, null]), [null, null], real.N), 'the draw with no skip changed (two phones would disagree with a cached page)');
  const main = file('./main.js');
  assert.match(main, /flow, skip: lastOne\?\.qs \?\? \[\], known: /);
  const two = main.match(/g = newGame\(BANK, \{ seed: s\.game\.seed[^\n]*/)?.[0] ?? '';
  assert.ok(two && !two.includes('skip'), 'the two-phone game skips questions');
});
await line('15. known bad: a rematch that draws with no memory repeats a question and is caught', () => assert.ok(rematchProblems(BAD.stalerematch).length > 0));
// Contrast (lab-ecc1): words on a coral fill, and the focus and chosen rings, at 4.5:1 or more.
const LOW_CONTRAST = css => css.replace('\nbutton.main { background: var(--coral); color: var(--ink);', '\nbutton.main { background: var(--coral); color: #fff;').replaceAll('solid var(--coralDark)', 'solid var(--coral)');
function contrastProblems(css) {
  const vars = Object.fromEntries([...css.matchAll(/--(\w+): (#[0-9a-f]{6})/g)].map(m => [m[1], m[2]]));
  const hex = v => { v = (v ?? '').trim(); const m = v.match(/^var\(--(\w+)\)$/); if (m) return vars[m[1]]; if (/^#[0-9a-f]{3}$/.test(v)) return '#' + [...v.slice(1)].map(c => c + c).join(''); return /^#[0-9a-f]{6}$/.test(v) ? v : null; };
  const lum = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  const out = [], rules = [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(m => [m[1].trim(), m[2]]);
  let fills = 0, rings = 0, main = false;
  for (const [sel, body] of rules) {
    const prop = name => body.match(new RegExp(`(?:^|;|\\s)${name}:\\s*([^;]+)`))?.[1];
    if (/^var\(--coral\)/.test((prop('background') ?? '').trim()) && prop('color')) {
      fills++; if (/(^|\n)button\.main$/.test(sel)) main = true;
      const c = hex(prop('color')), r = c ? ratio(c, vars.coral) : 0;
      if (r < 4.5) out.push(`${sel}: words ${prop('color').trim()} on coral ${r.toFixed(2)}:1`);
    }
    if (/:focus-visible/.test(sel) && prop('outline')) {
      rings++;
      const c = hex(prop('outline').trim().split(/\s+/).pop()), r = c ? ratio(c, vars.paper) : 0;
      if (r < 4.5) out.push(`${sel}: focus ring ${r.toFixed(2)}:1 on the paper`);
    }
    if (sel === '.choice.chosen') { const c = hex(body.match(/0 0 0 4px (var\(--\w+\)|#[0-9a-f]{3,6})/)?.[1]), r = c ? ratio(c, vars.paper) : 0; if (r < 4.5) out.push(`.choice.chosen: ring ${r.toFixed(2)}:1`); }
  }
  if (!main || fills < 4) out.push(`only ${fills} coral fills read${main ? '' : ', and no main button'}`);
  if (rings < 2 || !rules.some(([sel, body]) => /(^|,\s*)button:focus-visible/.test(sel) && /outline/.test(body))) out.push('no focus ring on buttons');
  return out;
}
await line('15. contrast: words on a coral fill (the main button, a chosen chip, setting or stop vote) and the focus and chosen rings are at least 4.5:1', () => {
  const css = file('./style.css'), p = contrastProblems(mutate === 'lowcontrast' ? LOW_CONTRAST(css) : css);
  assert.deepEqual(p, [], p.join(' | '));
});
await line('15. known bad: white words on the coral main button (2.73:1) and a coral focus ring (2.63:1) are each caught', () => {
  const p = contrastProblems(LOW_CONTRAST(file('./style.css')));
  assert.ok(p.some(x => x.includes('button.main')) && p.some(x => x.includes('focus ring')), p.join(' | '));
});
await line('15. the page: an answer card is named by its own words, not "Answer n"; no input trace; a kept note offers the second idea; Keep and Delete write first', () => {
  const main = file('./main.js');
  assert.match(main, /c\.setAttribute\('aria-labelledby', words\.id\)/); assert.doesNotMatch(main, /\bt\(['"]option['"]/, '"Answer n" is back');
  assert.match(main, /lab\('pair', \{ lang, trace: false \}\)/);
  assert.match(main, /ideaItems\(s\.picks, true\)/);
  assert.ok([...OPTION.keys()].filter(id => (source(id)?.ideas?.en?.length ?? 0) > 1).length >= 43, 'the second ideas are gone');
  assert.match(main, /const storeNotes = next => \{ if \(!writeJson\(NOTES_KEY, next\)\) return false; notes = next; return true; \};/);
  assert.match(main, /const current = latestNotes\(\)[\s\S]*?const next = keepSheet\(current,[\s\S]*?if \(!storeNotes\(next\)\)/);
  assert.match(main, /if \(!storeNotes\(dropSheet\(latestNotes\(\), s\.id\)\)\) return notesFail\(\)/);
  for (const l of ['en', 'tr']) for (const k of ['sheet_failed', 'notes_failed', 'notes_another']) assert.ok(tables[l][k], `${l}.${k}`);
});

// ---------------------------------------------------------------- 16. round 6 (owner, 2026-12-04, after real play on two phones)
// The end hub's list rows (screen-rule.js rule 4): not actions, at most LIMITS.rows, the one marked main is the main.
const HUB_ROWS = html => html.replace('<button id="fillRow" class="hubRow" hidden></button>', '<button id="fillRow" class="hubRow" hidden></button><button class="hubRow"></button><button class="hubRow"></button>');
await line(`16. the end hub: its list rows are counted as rows (at most ${LIMITS.rows}), not as actions; one of them at a time is the main button`, () => {
  const html = mutate === 'hubrows' ? HUB_ROWS(file('./index.html')) : file('./index.html');
  const hub = staticViews(html).find(v => v.screen === 'end' && v.step === 'hub');
  assert.ok(hub, 'no end hub view');
  assert.equal(hub.why, '', hub.why);
  assert.ok(hub.rows >= 4 && hub.rows <= LIMITS.rows, `${hub.rows} rows`);
  assert.equal(kindOf({ tag: 'button', id: '', cls: ['hubRow'] }, []), 'row');
  assert.equal(kindOf({ tag: 'button', id: '', cls: ['hubRow', 'main'] }, []), 'main');
  const main = file('./main.js');
  assert.match(main, /b\.classList\.toggle\('main', id === next\);/);
  assert.match(main, /\$\('again'\)\.classList\.toggle\('main', !next\);/);
  for (const id of ['learnedNext', 'sheetNext', 'argueBack']) assert.ok(new RegExp(`\\$\\('${id}'\\)`).test(main), id);
  assert.ok(!/toEnd\(|teaser/.test(main.replace(/\/\/[^\n]*/g, '')), 'an end screen other than the hub is left');
});
await line('16. known bad: a hub with seven rows is caught', () => {
  assert.ok(staticViews(HUB_ROWS(file('./index.html'))).find(v => v.screen === 'end' && v.step === 'hub').why, 'seven rows passed');
  const row = id => ({ el: { tag: 'button', id, cls: ['hubRow'] }, up: [] });
  assert.ok(judge([1, 2, 3, 4, 5, 6].map(n => row('r' + n))).why); assert.equal(judge([1, 2, 3, 4, 5].map(n => row('r' + n))).why, '');
});
// One name and colour for this phone's player (pair:who:v1 marks the one-time merge of pair:me:v1 and pair:local:v1).
const whoProblems = M => {
  const out = [], mk = (meName, localName) => ({ me: { v: 1, name: meName, colour: 'violet', details: null, salt: 'aa' }, local: { v: 1, names: [localName, 'Bo'], colours: ['gold', 'violet'], details: [{ age: '25', gender: 'n', tags: ['pets'] }, null] } });
  let x = mk('', 'Zed'), r = M.mergeWho(null, x.me, x.local);
  if (x.me.name !== 'Zed' || x.me.colour !== 'gold') out.push(`a one-phone name was lost (${x.me.name}, ${x.me.colour})`);
  if (!x.me.details) out.push('the one-phone details did not come along');
  if (x.local.names[1] !== 'Bo') out.push('player 2 changed');
  if (!r.changed || r.who.v !== 1 || !r.who.merged) out.push('the merge is not marked');
  x = mk('Ada', 'Zed'); r = M.mergeWho(null, x.me, x.local);
  if (x.me.name !== 'Ada' || x.local.names[0] !== 'Ada') out.push('the two-phone name does not lead');
  if (r.who.was?.local?.name !== 'Zed' || r.who.was?.me?.name !== 'Ada') out.push('the name that lost was not kept');
  if (x.local.colours[0] !== 'violet' || x.local.colours[1] === 'violet') out.push('the two players share a colour after the merge');
  const again = M.mergeWho(r.who, x.me, x.local);
  if (again.changed && mutate !== 'nomerge') out.push('the merge ran twice');
  if (M.secondName({ names: ['', ''] }, { pairs: [{ name: 'Cy' }] }) !== 'Cy' || M.secondName({ names: ['', 'Bo'] }, { pairs: [{ name: 'Cy' }] }) !== 'Bo' || M.secondName({ names: ['', ''] }, { pairs: [] }) !== '') out.push('player 2: typed name, else the saved partner, else none');
  return out;
};
await line('16. one name for this phone: the one-phone and two-phone names merge once with nothing lost (the loser is kept), then both ways to play read the same one; player 2 is the typed name, else the saved partner', () => {
  const p = whoProblems(S); assert.deepEqual(p, [], p.join('; '));
  const main = file('./main.js');
  assert.match(main, /names: \[me\.name, secondName\(local, pairs\(\)\)\], animals, details: local\.details, colours: colours\(me\.colour, local\.colours\[1\]\)/, 'one phone does not use this phone\'s name and colour');
  assert.match(main, /me: \(\) => \(\{ name: me\.name, colour: me\.colour,/, 'two phones do not use this phone\'s name and colour');
  assert.match(main, /const setMyName = v => \{ me\.name = String\(v \?\? ''\)\.slice\(0, 14\); local\.names\[0\] = me\.name; storeMe\(\); storeLocal\(\); \};/);
  assert.deepEqual([realSaves.ME, realSaves.LOCAL, realSaves.WHO, realSaves.PAST], ['pair:me:v1', 'pair:local:v1', 'pair:who:v1', 'pair:past:v1'], 'a storage key changed');
});
await line('16. known bad: a merge that drops the one-phone name is caught', () => assert.ok(whoProblems(SAVES.nomerge).length > 0));
// A question comes back: at most one (two once sixteen were played together), marked, and never without both phones.
const againProblems = M => {
  const out = [], ids = REAL_BANK.map(q => q.id);
  for (let seed = 1; seed <= 150; seed++) {
    for (const k of [0, 3, 15, 16, 40]) {
      const known = ids.filter((_, n) => (n * 7 + seed) % 5 === 0).slice(0, k), g = M.newGame(REAL_BANK, { seed, known });
      const back = g.qs.filter(id => known.includes(id));
      if (g.qs.length !== real.N || new Set(g.qs).size !== real.N) out.push(`seed ${seed}, ${k} known: not ${real.N} different questions`);
      if (back.length > (k >= real.AGAIN_FROM ? 2 : 1)) out.push(`seed ${seed}, ${k} known: ${back.length} came back`);
      if (back.join() !== (g.again ?? []).filter(id => g.qs.includes(id)).join() && back.slice().sort().join() !== (g.again ?? []).slice().sort().join()) out.push(`seed ${seed}: g.again does not name what came back`);
      if (!k && JSON.stringify(g.qs) !== JSON.stringify(real.newGame(REAL_BANK, { seed }).qs)) out.push('no history, another draw');
    }
  }
  const some = [1, 2, 3, 4, 5, 6].map(seed => M.newGame(REAL_BANK, { seed, known: ids.slice(0, 30) }).again?.length ?? 0);
  if (!some.some(n => n > 0)) out.push('nothing ever comes back');
  return out.slice(0, 5);
};
await line('16. again: a question the two have played before comes back at most once per game (twice once sixteen were played), named in g.again; with no history the draw is unchanged', () => { const p = againProblems(G); assert.deepEqual(p, [], p.join('; ')); });
await line('16. known bad: every played question coming back at once is caught', () => assert.ok(againProblems(BAD.manyagain).length > 0));
await line('16. again on two phones: only questions BOTH phones remember can come back, both phones draw the same game, the history crosses sealed (a stranger reads nothing); the lab hears "again" and whether the guess was right last time', async () => {
  const ids = REAL_BANK.map(q => q.id), A = ids.slice(0, 40), B = ids.slice(20, 60), shared = ids.slice(20, 40);
  const run = await pairPlay({ seed: 91, players: P, answer, fns, M: NET, past: [A, B] });
  assert.deepEqual(run.games[0].qs, run.games[1].qs, 'the two phones drew different questions');
  assert.deepEqual(run.games[0].again, run.games[1].again);
  assert.deepEqual(net.knownBoth(REAL_BANK, run.views[0]).sort(), shared.slice().sort(), 'not the questions both remember');
  for (const id of run.games[0].qs) assert.ok(!A.includes(id) && !B.includes(id) || shared.includes(id) || !run.games[0].again.includes(id), id);
  for (const id of run.games[0].again) assert.ok(shared.includes(id), `${id} came back though one phone never saw it`);
  const one = await pairPlay({ seed: 91, players: P, answer, fns, M: NET, past: [A, []] });
  assert.deepEqual(one.games[0].again, [], 'a question came back though the other phone has no history');
  const t = { code: CODE, game: run.table.game, seed: run.table.seed };
  assert.deepEqual(net.readLog(run.table.log, t, new Uint8Array(32).fill(5)).pasts, [null, null], 'a stranger read the history');
  assert.ok(!run.table.log.some(m => m[1] === net.PAST && m.slice(3).join() === net.toInts(net.pastBits(REAL_BANK, A)).slice(0, 6).join()), 'the history sits in the table in the clear');
  const g = G.newGame(REAL_BANK, { seed: 4, known: ids.slice(0, 30) }), i = g.qs.findIndex(id => g.again.includes(id));
  if (i >= 0) { const q = Q.get(g.qs[i]); real.pick(g, 0, i, q.opts[0].id, q.opts[1].id); real.pick(g, 1, i, q.opts[1].id, q.opts[0].id); const r = real.labRound(g, i, 0, 'one', false); assert.equal(r.again, true); assert.equal(r.was, false); }
  // What this phone keeps (pair:past:v1): versioned, ids only, the newest kept when full, nothing else read.
  let past = realSaves.readPast(null);
  for (let k = 0; k < realSaves.PAST_CAP + 20; k++) past = realSaves.rememberPast(past, 'local', 'q' + k, { self: 'q.a', hit: true }, { self: 'q.b', hit: false });
  assert.equal(Object.keys(past.local).length, realSaves.PAST_CAP); assert.ok(past.local['q' + (realSaves.PAST_CAP + 19)] && !past.local.q0, 'the oldest was not the one dropped');
  assert.deepEqual(realSaves.readPast({ v: 2, local: { a: ['x.y', 'x.z', 1, 0] } }), { v: 1, local: {}, pairs: {} }, 'another version was read');
  assert.deepEqual(realSaves.readPast({ v: 1, local: { a: ['<b>', 'x.z', 1, 0], ok: ['x.y', 'x.z', 5, 0] }, pairs: { nothex: {} } }), { v: 1, local: { ok: ['x.y', 'x.z', 1, 0] }, pairs: {} });
});
// What the other player is doing (net.js STATE) rides last; argue it out starts only when both said "I'm in" (ARG).
await line('16. the status strip\'s move: "what I am doing" is sent after everything the other phone waits for (never ahead of a lock or an open), both phones read it, and it is capped', async () => {
  const run = await pairPlay({ seed: 95, players: P, answer, fns, M: NET, more: seat => ({ state: seat ? 3 : 1 }) });
  for (const s of [0, 1]) {
    const first = run.sent.findIndex(m => m[0] === s && m[1] === net.STATE), lock = run.sent.findIndex(m => m[0] === s && m[1] === net.LOCK);
    assert.ok(first > lock && lock >= 0, `seat ${s} said what it was doing (move ${first}) before it locked an answer (move ${lock})`);
  }
  assert.deepEqual(run.views[0].states, [1, 3]); assert.deepEqual(run.views[1].states, [1, 3]);
  const t = { code: CODE, game: run.table.game, seed: run.table.seed }, bot = run.bots[0];
  const me = { seat: 0, key: bot.key, salt: bot.salt, t, profile: net.toWire(P[0]), past: net.pastBits(REAL_BANK, []), gen: 1, picks: bot.picks };
  const full = net.readLog([...run.table.log, ...Array.from({ length: net.STATE_CAP }, (_, k) => [0, net.STATE, k % 2])], t, bot.key);
  assert.equal(net.nextMove(full, { ...me, state: 5 }), null, 'a phone past the cap still sends');
  assert.equal(net.readLog([...run.table.log, [0, net.STATE, 99]], t, bot.key).states[0], 1, 'an unknown state was taken');
  assert.equal(net.STATES.indexOf('paused'), 4); assert.deepEqual(net.STATES.slice(0, 9), ['answer', 'wait', 'fun', 'reveal', 'paused', 'argue', 'about', 'more', 'end'], 'the list is sent as an index: it only grows at the end');
});
const argProblems = async M => {
  const out = [], run = await pairPlay({ seed: 96, players: P, answer, fns: {}, M: net });
  const t = { code: CODE, game: run.table.game, seed: run.table.seed }, key = run.bots[0].key, rd = extra => M.readLog([...run.table.log, ...extra], t, key);
  const IN = (s, n = 0) => [s, net.ARG, n, net.ARG_OPEN, 0], OUT = (s, n = 0) => [s, net.ARG, n, net.ARG_CANCEL, 0], PUSH = (s, c, n = 0) => [s, net.ARG, n, net.ARG_PUSH, c];
  if (rd([IN(0)]).args[0]?.start !== null) out.push('one phone alone started a round');
  if (rd([IN(0), IN(0), PUSH(0, 9)]).args[0]?.push[0] !== 0 && rd([IN(0), IN(0)]).args[0]?.start === null) out.push('pushes counted before the round started');
  const both = rd([IN(0), IN(1), PUSH(0, 9), PUSH(0, 4), PUSH(1, 999)]).args[0];
  if (both.start === null || both.push[0] !== 9 || both.push[1] !== 400) out.push(`both in: ${JSON.stringify(both)}`);
  const off = rd([IN(0), OUT(0), IN(1), IN(0)]).args[0];
  if (!off.cancelled || off.start !== null) out.push('a try that was called off started after all');
  if (M.argTry(rd([IN(0), OUT(0)])) !== 1 || M.argTry(rd([IN(0), IN(1)])) !== 1 || M.argTry(rd([IN(0)])) !== 0) out.push('the try both phones are on is not the first unused one');
  const me = { seat: 1, key: run.bots[1].key, salt: run.bots[1].salt, t, profile: net.toWire(P[1]), past: net.pastBits(REAL_BANK, []), gen: 1, picks: run.bots[1].picks };
  const mv = (extra, arg) => M.nextMove(M.readLog([...run.table.log, ...extra], t, me.key), { ...me, arg });
  if (JSON.stringify(mv([IN(0)], { n: 0, cancel: false, push: 0 })) !== JSON.stringify([net.ARG, 0, net.ARG_OPEN, 0])) out.push('"I\'m in" is not sent');
  if (mv([IN(0), IN(1)], { n: 0, cancel: false, push: 0 }) !== null) out.push('"I\'m in" is sent twice');
  if (JSON.stringify(mv([IN(0), IN(1)], { n: 0, cancel: false, push: 7 })) !== JSON.stringify([net.ARG, 0, net.ARG_PUSH, 7])) out.push('the push count is not sent while the round runs');
  if (JSON.stringify(mv([IN(1)], { n: 0, cancel: true, push: 0 })) !== JSON.stringify([net.ARG, 0, net.ARG_CANCEL, 0])) out.push('"never mind" is not sent');
  if (mv([IN(0), IN(1)], { n: 0, cancel: true, push: 0 }) !== null) out.push('"never mind" is sent after the start');
  if (rd([IN(0), IN(1)]).args[0].start !== run.table.log.length + 1) out.push('the start is not the move that completed the pair of "I\'m in"');
  if (M.readLog([...run.table.log, IN(0), IN(1)], t, null).args[0]) out.push('a round started before the two were paired');
  return out;
};
await line('16. argue it out in step: a round starts only when BOTH phones said "I\'m in" (at one move both phones see), "never mind" ends a try unplayed, pushes count only once it runs, the next try is the first unused one', async () => { const p = await argProblems(NET); assert.deepEqual(p, [], p.join('; ')); });
await line('16. known bad: one "I\'m in" starting a round on its own is caught', async () => {
  const solo = { ...net, readLog: (...a) => { const v = net.readLog(...a); for (const x of Object.values(v.args)) if (x.start === null && !x.cancelled && (x.open[0] || x.open[1])) x.start = 0; return v; } };
  assert.ok((await argProblems(solo)).length > 0);
});
await line('16. the page: argue starts from the table\'s move on both phones, a held button pushes, a pause never holds an answer back on two phones, and link.js never looks at the pause', () => {
  const main = file('./main.js'), link = file('./link.js');
  assert.match(main, /else if \(kind === 'argueStart'\) argueGo\(n\);/);
  assert.match(link, /if \(a && a\.start !== null && was === null\) onPoke\('argueStart', ints\[1\]\);/, 'the start is not told to both phones from the one move');
  assert.match(main, /if \(a\.down\[s\] && now - a\.heldAt\[s\] >= HOLD_MS\) \{ a\.heldAt\[s\] = now; arguePush\(s\); \}/);
  const hold = mutate === 'pausehold' ? 'if (paused) { held = commit; return; }' : "if (paused && mode !== 'two') { held = commit; return; }";
  assert.ok(main.includes("if (paused && mode !== 'two') { held = commit; return; }") && hold.includes("mode !== 'two'"), 'a pause holds an answer back on two phones');
  assert.ok(!/paused/.test(link), 'link.js reads the pause');
  assert.equal(file('./link.js').match(/export const WIRE = (\d+)/)?.[1], '3'); assert.match(file('./bots.mjs'), /v: 3 \}/);
});
// Play styles from how the two played together: only where the picks alone say "steady", and kind words only.
const socialProblems = M => {
  const out = [];
  // Player 1's picks: `mirror` rounds guessing their own answer, `right` rounds guessed right.
  const mk = (mirror, right) => { const g = real.newGame(REAL_BANK, { seed: 21 }); g.qs.forEach((id, i) => { const o = Q.get(id).opts, guess = o[i < mirror ? 0 : 1].id; real.pick(g, 0, i, o[0].id, guess); real.pick(g, 1, i, i < right ? guess : o[2].id, o[3].id); }); return g; };
  const steady = [mk(2, 3), 0], other = [mk(2, real.N), 0, 'reader'];
  if (real.cues(steady[0], 0).style !== 'steady' || real.cues(other[0], 0).style !== 'reader') return [`the made-up games read ${real.cues(steady[0], 0).style} and ${real.cues(other[0], 0).style}`];
  const [g, s] = steady, set = so => { g.social = [so, so]; return M.cues(g, s).style; };
  if (set({ gave: 1, cheers: 9, early: 1 }) !== 'peacemaker') out.push('gave way: not the peacemaker');
  if (set({ gave: 0, cheers: 3, early: 1 }) !== 'cheerer') out.push('cheered: not the cheerer');
  if (set({ gave: 0, cheers: 0, early: 0.8 }) !== 'eager') out.push('locked first: not quick off the mark');
  if (set({ gave: 0, cheers: 1, early: 0.5 }) !== 'steady') out.push('nothing much: not steady');
  const [g2, s2, st2] = other; g2.social = [{ gave: 3, cheers: 9, early: 1 }, { gave: 3, cheers: 9, early: 1 }];
  if (M.cues(g2, s2).style !== st2) out.push(`how they played together replaced "${st2}"`);
  return out;
};
await line('16. small cues: giving way, cheering and locking first name a play style only where the picks alone say "steady"; every style has kind words and one idea in both languages; a clue is an id, never a number', () => {
  const p = socialProblems(G); assert.deepEqual(p, [], p.join('; '));
  assert.deepEqual(real.STYLES.slice(0, 5), ['free', 'mirror', 'reader', 'explorer', 'steady'], 'the style ids moved');
  for (const st of real.STYLES) { for (const l of ['en', 'tr']) { assert.ok(tables[l]['st_' + st] && tables[l]['stl_' + st], `${l}: st_${st}`); assert.ok(source('c.' + st)?.ideas[l]?.length, `${l}: no idea for ${st}`); } }
  const g = scripted(real, { seed: 12 }).g; g.picks.forEach((p, i) => { p[1].ms = i === 2 ? 900 : 6000; p[1].ch = 0; });
  const clues = real.cluesFor(g, 1, { [g.qs[0]]: g.picks[0][1].self });
  assert.equal(clues[g.picks[0][1].self], 'again'); if (!real.isExtra(g.picks[2][1].self)) assert.equal(clues[g.picks[2][1].self], 'sure');
  for (const v of Object.values(clues)) assert.ok(real.CLUES.includes(v));
  for (const l of ['en', 'tr']) for (const c of real.CLUES) { assert.ok(tables[l]['sheet_clue_' + c]); assert.doesNotMatch(tables[l]['sheet_clue_' + c], /\d|\{/, 'a clue line carries a number'); }
  const first = real.sheetFor(g, 0, source, null, clues)[0]; assert.ok(clues[first] || !Object.keys(clues).some(id => source(id)?.ideas?.en?.length), 'a clued pick is not first on the sheet');
});
await line('16. known bad: how the two played together overriding a style the picks gave is caught', () => assert.ok(socialProblems(BAD.socialover).length > 0));

console.log(`\n${passed} passed, ${failed} failed${mutate ? ` (mutation: ${mutate})` : ''}`);
process.exit(failed ? 1 : 0);

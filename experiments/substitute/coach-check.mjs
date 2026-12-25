// Runs version 3's page (coach.js, save.js, coach-words.js with the real path.js and v3.js) in Node, scene by scene, on a
// stand-in browser and a stand-in pitch (coach-stub.mjs). No layout and no touches on the pitch: touch.js is not checked here.
// Alone: node experiments/substitute/coach-check.mjs      The first season's page: page-check.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { coach, KEY } from './coach-stub.mjs';
import * as v3 from './v3.js';
const { council, play, swap } = v3, RULES = v3.RULES ?? 3;
import { choose, every } from './v3-bots.js';
import { solution } from './v3-solve.js';
import * as path from './path.js';
import { tables } from './coach-words.js';
import { tables as oldTables } from './words.js';

let dice = 7; Math.random = () => (dice = (dice * 16807) % 2147483647) / 2147483647;      // the same matches every time
const failed = [], from = process.hrtime.bigint();
let ran = 0;
const only = process.env.SCENE && new RegExp(process.env.SCENE);      // SCENE='F2|F10' runs those scenes alone
const scene = async (name, run) => { if (only && !only.test(name)) return; ran++; try { await run(); } catch (e) { failed.push(name + ': ' + String(e.stack).split('\n').slice(0, 9).join('\n   ')); } };
const { STEPS, CHAPTERS } = path, first = STEPS[0].id, matches = STEPS.filter(s => s.kind === 'match').map(s => s.id), m1 = matches[0], m2 = matches[1];
const before = id => STEPS.slice(0, STEPS.findIndex(s => s.id === id)).map(s => s.id);
const store = (extra = {}, p = {}) => new Map([[KEY, JSON.stringify({ v:1, p:{ ...path.fresh(), ...p }, ...extra })]]);
const at = (id, extra) => store(extra, { done:before(id) });
const recorded = storage => storage.set('hf-lab-send-localhost', '1');
const plain = s => JSON.stringify(s);
// Plays that finish a puzzle whose aim is not a goal: taking the ball, or letting none in.
function search(s) {
  for (const [calls] of every(s, council(s))) { const n = play(s, { calls, sub:null }); if (n.outcome === 'won') return [calls]; if (!n.outcome) { const more = search(n); if (more) return [calls, ...more]; } }
  return null;
}
// Every play of a puzzle's solution. When the three on the pitch cannot do it, one change first.
function answer(s) {
  const left = s.limit - s.turn, find = x => (x.aim === 'score' ? solution(x, left) : search(x))?.map(calls => ({ calls, sub:null }));
  const now = find(s); if (now) return now;
  for (let k = 0; k < s.on.length; k++) for (let b = 0; b < s.bench.length; b++) { const sub = [k, b], plays = find(swap(s, sub)); if (plays) return [{ ...plays[0], sub }, ...plays.slice(1)]; }
  throw Error('no solution found');
}
// Plays to the end: a puzzle by its solution, a match by the careful coach. `stop`: plays to leave.
function win(p, stop = 0) {
  const s = p.pitch().state;
  if (s.puzzle) for (const m of answer(s)) p.pitch().move(m);
  else while (p.pitch().state.limit - p.pitch().state.turn > stop) p.pitch().move(choose(p.pitch().state));
  return p.pitch().state;
}
function lose(p) { while (!p.pitch().state.outcome) p.pitch().play(p.pitch().state.on.map(() => 'hold')); assert.notEqual(p.pitch().state.outcome, 'won'); return p.pitch().state; }
// From a button on to the pitch: past somebody new, a talk not wanted and the choice of who starts.
function through(p) { for (let i = 0; i < 6 && p.screen() !== 'play'; i++) { const b = { meet:'meetGo', talk:'talkSkip', before:'kick' }[p.screen()]; if (!b) break; p.click(b); } }
const through1 = p => { const b = { meet:'meetGo', talk:'talkSkip' }[p.screen()]; if (b) p.click(b); };
function enter(p, id = 'go') { p.click(id); through(p); assert.equal(p.screen(), 'play'); }
// Everybody and every chapter already met, for scenes about something else.
const MET = [...CHAPTERS.map(c => c.id), 'p0','p1','p2','p3','p4'];
function winMatch(p) { for (let i = 0; i < 25; i++) { win(p); if (p.pitch().state.outcome === 'won') return; for (const b of ['second','next']) if (!p.$(b).shut && p.text(b) === tables.en.playAgain) { p.click(b); break; } through(p); } throw Error('no win in 25 matches'); }
const read = p => p.sent.map(o => gunzipSync(Buffer.from(o.body)).toString()).join('\n');
async function sent(p, want) { for (let i = 0; i < 300 && !want.test(read(p)); i++) await new Promise(r => setTimeout(r, 10)); return read(p); }

await scene('a new player is on the first puzzle after one press', async () => {
  const p = await coach();
  assert.equal(p.screen(), 'path'); assert.equal(p.text('goWord'), 'Start');
  p.click('go');
  assert.equal(p.screen(), 'play'); assert.equal(p.pitch().view.kind, 'puzzle');
  assert.ok(p.pitch().view.title && p.pitch().view.goal);
});
await scene('winning puzzle after puzzle leads to the first match, and the save remembers it', async () => {
  const p = await coach();
  p.click('go');
  for (const id of before(m1)) { win(p); assert.equal(p.screen(), 'end', id); assert.equal(p.text('outcome'), 'Solved'); assert.ok(p.save().p.done.includes(id)); p.click('next'); }
  through(p);
  assert.equal(p.pitch().view.kind, 'match');
  winMatch(p);
  assert.equal(p.text('outcome'), 'You won'); assert.match(p.text('next'), /^Next/);
  const q = await coach({ storage:p.storage });
  assert.match(q.text('goWhere'), /^Chapter 2/); assert.equal(q.text('goWord'), 'Continue');
});
await scene('somebody who joins is named before and after', async () => {
  const st = STEPS.find((s, i) => i && s.joins !== null && s.joins !== undefined), name = ['Efe','Nil','Umut','Kaan','Ela'][st.joins], prev = before(st.id).at(-1);
  const p = await coach({ storage:at(prev) });
  enter(p); STEPS.find(s => s.id === prev).kind === 'match' ? winMatch(p) : win(p);
  assert.match(p.text('news'), new RegExp(name + ' joins the team'));
});
await scene('a match goes on after a reload, exactly, and ends the same', async () => {
  const p = await coach({ storage:at(m1) });
  enter(p); win(p, 2);
  const was = plain(p.pitch().state), q = await coach({ storage:p.storage });
  assert.equal(q.text('goWord'), 'In play. Continue');
  q.click('go');
  assert.equal(plain(q.pitch().state), was);
  const end = plain([0,1].reduce(s => play(s, choose(s)), JSON.parse(was)));
  win(q); assert.equal(plain(q.pitch().state), end);
  assert.deepEqual(q.save().open, {});
});
await scene('a reload during the last film keeps the result and does not count it twice', async () => {
  const p = await coach({ storage:store() });
  p.click('go'); p.pitch().film = false; win(p);
  const q = await coach({ storage:p.storage });
  assert.ok(q.save().p.done.includes(first)); assert.equal(q.text('goWord'), 'Continue');
});
await scene('two tabs in the same match: the one behind takes over what the other played', async () => {
  const a = await coach({ storage:at(m1) }); enter(a); const A = a.pitch();
  A.move(choose(A.state));
  const b = await coach({ storage:a.storage }); b.click('go'); const B = b.pitch();
  B.move(choose(B.state)); B.move(choose(B.state));
  const ahead = plain(B.state), turns = B.state.turn;
  // The first tab never heard of it (no storage event) and plays on from the older position.
  globalThis.document = a.doc; A.move(choose(A.state));
  assert.equal(JSON.parse(a.storage.get(KEY)).open['step:' + m1].moves.length, turns, 'the longer match is kept');
  assert.equal(plain(A.state), ahead, 'and the first tab now shows it');
});
await scene('two tabs that both kick off the same match: the second one takes over the first', async () => {
  const storage = at(m2), b = await coach({ storage }), B = b.pitch; b.click('go'); b.click('meetGo'); assert.equal(b.screen(), 'before');
  const a = await coach({ storage }); enter(a); const A = a.pitch(); A.move(choose(A.state)); const was = plain(A.state);
  globalThis.document = b.doc; b.click('kick'); assert.equal(plain(B().state), was);
  // Both kicked off before either of them saved.
  const two = at(m2), c = await coach({ storage:two }); enter(c); const C = c.pitch(), d = await coach({ storage:two }); enter(d); const D = d.pitch(); D.move(choose(D.state));
  globalThis.document = c.doc; C.play(C.state.on.map(() => 'hold')); assert.equal(plain(C.state), plain(D.state)); assert.equal(JSON.parse(two.get(KEY)).open['step:' + m2].moves.length, 1);
});
await scene('a tab that is told of a change shows it at once', async () => {
  const p = await coach({ storage:at(m1) }); enter(p); p.pitch().move(choose(p.pitch().state));
  const d = p.save(), r = d.open['step:' + m1], next = play(p.pitch().state, choose(p.pitch().state)); { const { moves, args, ...now } = next; r.moves = moves; r.now = now; } r.rev = 'other.1';
  p.storage.set(KEY, JSON.stringify(d)); p.win.dispatch('storage', { key:KEY }); assert.equal(plain(p.pitch().state), plain(next));
  delete d.open['step:' + m1]; d.over.push(r.uid); p.storage.set(KEY, JSON.stringify(d)); p.win.dispatch('storage', { key:KEY }); assert.equal(p.screen(), 'path');
});
await scene('two tabs on different steps lose nothing', async () => {
  const storage = at(m2), a = await coach({ storage }); enter(a); const A = a.pitch(); A.move(choose(A.state));
  const b = await coach({ storage }); b.click('chapter-' + CHAPTERS[0].id); b.click('step-' + first); win(b);
  A.move(choose(A.state));
  const d = JSON.parse(storage.get(KEY));
  assert.equal(d.open['step:' + m2].moves.length, 2); assert.ok(d.p.done.includes(first));
});
await scene('a match finished in another tab does not come back', async () => {
  const storage = at(m1), a = await coach({ storage }); enter(a); const A = a.pitch(); A.move(choose(A.state));
  const b = await coach({ storage }); b.click('go'); win(b); const done = storage.get(KEY);
  globalThis.document = a.doc; A.move(choose(A.state));
  assert.equal(a.screen(), 'path'); assert.deepEqual(JSON.parse(storage.get(KEY)).open, JSON.parse(done).open);
});
await scene('a lost puzzle: back one play, hints after two, go on without it after three', async () => {
  const storage = store(); recorded(storage); const p = await coach({ storage });
  p.click('go'); const was = p.pitch().state; lose(p);
  assert.equal(was.limit, 1); assert.equal(p.text('next'), 'Try again', 'one play back would be the same'); assert.ok(!p.seen('second')); assert.ok(!p.seen('third'));
  p.click('next'); assert.equal(p.screen(), 'play'); assert.equal(p.pitch().state.turn, 0);
  lose(p); assert.equal(path.failed(p.save().p, first), 2); assert.equal(p.text('third'), 'Show a hint');
  p.click('next'); assert.ok(p.pitch().hints.includes(1)); lose(p);
  assert.equal(p.text('third'), 'Go on without it'); p.click('third');
  assert.equal(p.screen(), 'path'); assert.ok(p.save().p.passed.includes(first)); assert.equal(p.text('goWhere').includes('2 of'), true);
  const text = await sent(p, /"skipped"/); for (const want of [/"hint"/, /"level":1/, /"skipped"/]) assert.match(text, want);
  // A longer one: back and again are two things, and both are there.
  const id = STEPS.find(s => s.kind === 'puzzle' && s.at.limit > 1 && (() => { const s0 = path.setup({ ...path.fresh(), done:before(s.id) }, s.id, { seed:1 }), s1 = play(s0, { calls:s0.on.map(() => 'hold'), sub:null }); return !s1.outcome; })()).id;
  const own = at(id, { met:MET }); recorded(own); const q = await coach({ storage:own }); enter(q); lose(q); const n = q.pitch().state.turn;
  assert.equal(q.text('next'), 'Back one play'); assert.equal(q.text('second'), 'Try again'); q.click('next'); assert.equal(q.pitch().state.turn, n - 1); assert.equal(q.save().open['step:' + id].moves.length, n - 1);
  lose(q); q.click('second'); assert.equal(q.pitch().state.turn, 0); assert.match(await sent(q, /"back":true/), /"back":true/);
});
await scene('a match not won offers one position; solving it gives one heart, once', async () => {
  const own = at(m1); recorded(own); const p = await coach({ storage:own }); let offered = false;
  enter(p);
  for (let i = 0; i < 12 && !offered; i++) { lose(p); offered = p.seen('moment'); if (!offered) { p.click('next'); through(p); } }
  assert.ok(offered, 'twelve matches of only Hold gave no moment');
  assert.match(await sent(p, /"offered":true/), /"offered":true/); assert.match(p.text('momentText'), /^(You could have scored|They scored) from play \d+\. .* \d plays?\. Solve it/); assert.equal(p.text('next'), 'Play your moment');
  recorded(p.storage); const q = await coach({ storage:p.storage }); assert.ok(q.seen('momentGo'), 'it waits on the path');
  q.click('momentGo'); assert.equal(q.pitch().view.title, 'Your moment'); assert.match(q.pitch().view.goal, / \d plays?$/); win(q);
  assert.equal(q.pitch().state.outcome, 'won'); assert.ok(q.seen('gift'));
  const who = path.people(q.save().p)[0], hearts = () => path.setup(q.save().p, m1, { seed:1 }).hearts[who], was = hearts();
  q.click('gift-' + who); assert.equal(hearts(), was + 1); assert.equal(q.save().moment, null); assert.ok(q.save().cups.includes('moment'));
  assert.ok(!q.seen('gift'));
  const text = await sent(q, /"given"/); for (const want of [/"mode":"moment"/, /"solved":true/, new RegExp(`"given":${who}`)]) assert.match(text, want);
});
await scene('before a match: who starts, who has to, and a full team says so', async () => {
  const st = STEPS.find(s => s.choose > 0 && path.people({ ...path.fresh(), done:before(s.id) }).length > 3);
  const p = await coach({ storage:at(st.id) });
  p.click('go'); while (p.screen() === 'meet') p.click('meetGo'); assert.equal(p.screen(), 'before'); assert.ok(p.seen('who'));
  const here = path.people(p.save()?.p ?? { ...path.fresh(), done:before(st.id) }), on = here.filter(i => p.$('pick-' + i).getAttribute('aria-pressed') === 'true'), out = here.find(i => !on.includes(i));
  assert.equal(on.length, 3);
  for (const m of st.must ?? []) { assert.ok(on.includes(m)); p.click('pick-' + m); assert.match(p.text('whoHelp'), /has to start/); }
  p.click('pick-' + out); assert.match(p.text('whoHelp'), /Choose someone to bench/); assert.equal(p.text('whoCount'), '3 of 3 starters'); assert.match(p.text('kickFacts'), /^\d+ plays · .*Win to go on$/);
  for (const m of st.must ?? []) assert.match(p.text('pick-' + m), /Has to start/);
  const free = on.find(i => !(st.must ?? []).includes(i));
  p.click('pick-' + free); assert.ok(p.$('kick').disabled); p.click('pick-' + out); p.click('kick');
  const want = [...on.filter(i => i !== free), out].sort((a, b) => a - b);
  assert.deepEqual(p.pitch().state.on, want); assert.deepEqual(p.save().lineup, want);
});
await scene('one talk after a win', async () => {
  // With two hearts each and no grudge there is nothing to talk about, so play until a win leaves something.
  let p, list = [];
  for (let i = 0; i < 12 && !list.length; i++) { const own = at(m1); recorded(own); p = await coach({ storage:own }); enter(p); winMatch(p); list = path.talks(p.save().p); }
  assert.ok(list.length, 'no talk after twelve won matches');
  // On to the next match by the button on top.
  for (let i = 0; i < 12 && p.screen() !== 'talk'; i++) { if (p.screen() === 'end') p.click('next'); else if (p.screen() === 'meet') p.click('meetGo'); else win(p); }
  assert.equal(p.screen(), 'talk'); const k = path.talks(p.save().p)[0], was = p.save().p.hearts[k.who];
  assert.equal(p.text('talkSay'), (k.lines?.[0] ?? k.says).en); assert.ok(p.text('talkGives'));
  // Going back does not use it up. Without a talk the match opens too, and the talk is still there afterwards.
  p.$('talk').querySelector('.back').click(); assert.equal(p.screen(), 'path'); assert.ok(path.talks(p.save().p).length); p.click('go'); assert.equal(p.screen(), 'talk');
  p.click('talkGo'); assert.equal(path.talks(p.save().p).length, 0, 'the answer is the talk');
  if (k.gives.heart) { assert.equal(p.save().p.hearts[k.who], was + 1); assert.match(p.text('talkGives'), new RegExp(`has ${was + 1} of 3 hearts`)); if (k.lines.length > 1) assert.equal(p.text('talkSay'), k.lines[1].en); }
  for (let i = 0; i < 4 && p.screen() === 'talk'; i++) p.click('talkGo');
  assert.equal(p.screen(), 'before'); assert.match(await sent(p, /"talk"/), /"talk"/);
});
await scene('the end of a grudge: both on the page, and it is over after it', async () => {
  const p = await coach({ storage:store({ met:MET }, { done:before(matches[2]), hearts:[2,2,2,2,2], sore:[-1,0,-1,-1,-1], talk:true, wins:2 }) }); p.click('go');
  assert.equal(p.screen(), 'talk'); assert.equal(p.$('talkCast').children.length, 2); assert.match(p.text('talkGives'), /Nil passes to Efe again/);
  p.click('talkGo'); assert.equal(p.save().p.sore[1], -1); p.click('talkGo'); assert.equal(p.screen(), 'before'); assert.ok(!/Angry with/.test(p.text('five')));
});
await scene('a grudge that starts or ends in a match is told on its card, as the next page shows it', async () => {
  let told = 0; const name = ['Efe','Nil','Umut','Kaan','Ela'];
  for (let i = 0; i < 12 && told < 2; i++) {
    const was = i % 2 ? [-1,0,-1,-1,-1] : [-1,-1,-1,-1,-1], p = await coach({ storage:store({ met:MET, lineup:[0,1,4] }, { done:before(matches[2]), sore:was }) }); enter(p); winMatch(p); const now = p.save().p.sore, news = p.text('news');
    now.forEach((n, k) => { const line = n === was[k] ? '' : n >= 0 ? `${name[k]} is angry with ${name[n]}` : `${name[k]} is no longer angry with ${name[was[k]]}`; if (line) { told++; assert.ok(news.includes(line), news); } else assert.ok(!news.includes(name[k] + ' is angry') && !news.includes(name[k] + ' is no longer'), news); });
    p.click('toPath'); p.click('squadGo'); assert.equal(/Angry with/.test(p.text('people')), now.some(n => n >= 0));
  }
  assert.ok(told, 'no grudge changed in twelve matches');
});
await scene('a reload before the first play shows the same position, also after another choice of who starts', async () => {
  const storage = at(m1, { met:MET }), kick = async () => { const p = await coach({ storage }); enter(p); return plain(p.pitch().state); }, a = await kick();
  for (let i = 0; i < 4; i++) assert.equal(await kick(), a);
  const two = at(m2, { met:MET }), p = await coach({ storage:two }); enter(p); const { seed } = p.pitch().state.args, was = p.pitch().state.on; const q = await coach({ storage:two }); q.click('go'); const [out] = [0,1,2,3,4].filter(i => q.$('pick-' + i)?.getAttribute('aria-pressed') === 'false'), drop = [0,1,2,4].find(i => q.$('pick-' + i)?.getAttribute('aria-pressed') === 'true'); q.click('pick-' + drop); q.click('pick-' + out); q.click('kick');
  assert.notDeepEqual(q.pitch().state.on, was); assert.equal(q.pitch().state.args.seed, seed);
  // A match that is over deals a new one.
  const many = new Set([a]); for (let i = 0; i < 4; i++) { const x = await coach({ storage }); enter(x); many.add(plain(x.pitch().state)); lose(x); } assert.ok(many.size > 2);
});
await scene('somebody new: a chapter and a player each get a card once', async () => {
  const c = await coach({ storage:at(CHAPTERS[2].steps[0], { met:MET.filter(k => k !== 'hounds') }) }); c.click('go');
  assert.equal(c.screen(), 'meet'); assert.match(c.text('meetTitle'), /Hounds/); assert.equal(c.text('meetSay'), tables.en.cap_hounds); c.click('meetGo'); assert.equal(c.screen(), 'play');
  const p = await coach({ storage:at(STEPS.find(s => s.joins === 1).id, { met:MET.filter(k => k !== 'p1') }) }); p.click('go');
  assert.equal(p.screen(), 'meet'); assert.match(p.text('meetTitle'), /Nil joins the team/); assert.doesNotMatch(p.text('meetSay'), /not talking/); assert.ok(STEPS.findIndex(s => s.at.sore) > STEPS.findIndex(s => s.joins === 1)); assert.match(STEPS.find(s => s.at.sore).line.en, /angry with Efe/, 'said where it begins'); p.click('meetGo'); assert.equal(p.screen(), 'play');
  const q = await coach({ storage:p.storage }); q.click('go'); assert.equal(q.screen(), 'play');
  // Who joins after a puzzle stands on the card of that puzzle and is not shown again.
  const id = STEPS.find(s => s.joins === 4).id, e = await coach({ storage:at(before(id).at(-1), { met:MET.filter(k => k !== 'p4') }) }); enter(e); win(e);
  assert.ok(e.seen('endSay')); assert.match(e.text('endSay'), /I am Ela/); assert.equal(e.$('endCast').children.length, 1); e.click('next'); assert.equal(e.screen(), 'play');
  // An older save has no list: everybody it already knows counts as met.
  const o = await coach({ storage:at(m2) }); o.click('go'); assert.notEqual(o.screen(), 'play'); assert.ok(!/joins the team/.test(o.text('meetTitle')));
});
await scene('the moment comes later than the card, and never moves another button', async () => {
  // A clock that runs makes the search stop after each slice.
  let now = 0; const real = performance.now; const storage = at(m1, { met:MET }); let p, seen = 0, none = 0, late = 0;
  p = await coach({ storage }); enter(p);
  performance.now = () => now += 9;
  try {
    for (let i = 0; i < 20 && !(seen && none); i++) {
      lose(p);
      assert.equal(p.screen(), 'end'); assert.ok(p.text('report'));
      if (p.$('next').disabled) { late++; assert.equal(p.text('next'), tables.en.looking); assert.equal(p.text('second'), 'Play again'); assert.ok(!p.seen('moment')); }
      const report = p.text('report'); for (let n = 0; n < 5000 && p.$('next').disabled; n++) await p.frames(1);
      assert.ok(!p.$('next').disabled); assert.equal(p.text('report'), report);
      if (p.seen('moment')) { seen++; assert.equal(p.text('second'), 'Play again'); assert.equal(p.save().moment.step, m1); } else { none++; assert.equal(p.text('next'), 'Play again'); }
      p.click(p.seen('moment') ? 'second' : 'next'); through(p);
    }
    assert.ok(seen, 'no match gave a moment'); assert.ok(late, 'every search was over in the first slice');
    // The card is left before the search ends: the moment waits on the path.
    let waited = false;
    for (let i = 0; i < 12 && !waited; i++) {
      const q = await coach({ storage:at(m1, { met:MET }) }); performance.now = () => now += 9; enter(q); lose(q); if (!q.$('next').disabled) continue;
      q.click('toPath'); assert.ok(!q.seen('momentGo')); for (let n = 0; n < 400 && !q.seen('momentGo'); n++) await q.frames(1);
      if (q.save().moment) { waited = true; assert.ok(q.seen('momentGo')); }
    }
    assert.ok(waited, 'a moment found after the card was left never reached the path');
  } finally { performance.now = real; }
});
await scene('a match not won names a play, and the play is the right one', async () => {
  let against = 0, without = 0;
  for (let i = 0; i < 14 && !(against && without); i++) {
    const p = await coach({ query:'?daily', day:`2027-01-0${1 + i % 5}T10:00:00Z` }); p.click('daily'); const from = p.pitch().state;
    if (i % 2) lose(p); else while (!p.pitch().state.outcome) p.pitch().move(choose(p.pitch().state));
    const s = p.pitch().state; if (s.outcome === 'won') { assert.match(p.text('report'), /^Play \d+ decided it: /); continue; }
    const text = p.text('report'), goals = []; let was = from; for (const [n, m] of s.moves.entries()) { const x = play(was, m); if (x.goals[1] > was.goals[1]) goals.push({ n:n + 1, had:was.side }); was = x; }
    if (goals.length) { against++; const g = goals.at(-1); assert.ok(text.includes(`They scored in play ${g.n}.`) || text.includes(`Play ${g.n}: They score`), text); } else { without++; const open = /^Play (\d+): \w+ could shoot/.exec(text); if (open) { let b = from; for (const m of s.moves.slice(0, open[1] - 1)) b = play(b, m); const m = s.moves[open[1] - 1], x = m.sub ? swap(b, m.sub) : b; assert.ok(play(x, { calls:m.calls.map((c, k) => k === x.k ? 'shoot' : c), sub:null }).goals[0] > b.goals[0], 'the shot was a goal'); } assert.ok(/could shoot|was never open|not open again|No play was left|had just run/.test(text), text); }
    const lostAt = /^Play (\d+):.*They scored in play (\d+)\./.exec(text); if (lostAt) { const all = [from]; for (const m of s.moves) all.push(play(all.at(-1), m)); const [, a, b] = lostAt.map(Number); assert.equal(all[a - 1].side, 0, 'we had the ball before play ' + a); for (let k = a; k < b; k++) assert.equal(all[k].side, 1, 'and they had it from then to the goal'); }
    assert.ok(text.endsWith(tables.en.turnTip));
  }
  assert.ok(against, 'no goal against in any of them');
});
await scene('the daily: shut with its date until December 29, open from December 30, the same for everyone', async () => {
  const ready = () => at(CHAPTERS[4].steps[0]);
  const p = await coach({ storage:ready(), day:'2026-12-29T23:00:00Z' }); p.$('daily').click(); assert.equal(p.went(), ''); assert.equal(p.screen(), 'path'); assert.equal(p.text('dailyFrom'), 'Starts on December 30'); assert.equal(p.$('daily').getAttribute('aria-disabled'), 'true');
  const l = await coach({ query:'?daily&lang=tr', day:'2026-12-26T12:00:00Z' }); l.$('daily').click(); assert.equal(l.went(), ''); assert.equal(l.screen(), 'path'); assert.match(l.text('dailyFrom'), /30 Aralık/); assert.ok(!l.$('daily').classList.contains('call'));
  const a = await coach({ storage:ready(), day:'2026-12-30T00:01:00Z' }); a.click('daily'); assert.equal(a.screen(), 'play'); const s = plain(a.pitch().state);
  const b = await coach({ query:'?daily&src=friend', day:'2026-12-30T20:00:00Z' }); assert.equal(b.screen(), 'path', 'the notice is seen first'); b.click('daily'); assert.equal(plain(b.pitch().state), s);
  win(b); assert.equal(b.screen(), 'end'); assert.ok(b.seen('share')); assert.ok(b.$('tomorrow').children.length);
  const d = b.save().days['2026-12-30'], goals = plain(d.goals);
  let shared = ''; navigator.clipboard = { writeText:async x => { shared = x; } }; b.click('share'); await new Promise(r => setTimeout(r, 5));
  assert.match(shared, /Dec 30/); assert.ok(shared.includes(d.goals.join('-'))); assert.match(shared, /\/substitute\/\?daily=2026-12-30&src=friend$/); assert.ok(!/Efe|Nil|Umut|Kaan|Ela/.test(shared));
  b.click('next'); lose(b); assert.equal(plain(b.save().days['2026-12-30'].goals), goals, 'the first result stays');
  const c = await coach({ storage:store(), day:'2026-12-30T00:01:00Z' }); c.click('daily'); assert.equal(c.screen(), 'path'); assert.match(c.text('dailyNote'), /opens after/); assert.equal(c.text('dailyFrom'), 'After ' + CHAPTERS[3].name.en);
});
await scene('a daily begun before midnight belongs to its day', async () => {
  const own = new Map(); recorded(own); const p = await coach({ query:'?daily', storage:own, day:'2026-12-31T23:59:00Z' }); p.click('daily'); p.clock.date += 120000; win(p);
  assert.ok(p.save().days['2026-12-31']); assert.equal(p.save().days['2027-01-01'], undefined);
  const text = await sent(p, /"outcome"/); assert.match(text, /"mode":"daily"/); assert.match(text, /"step":"2026-12-31"/);
});
await scene('the first season: its save is read and never written', async () => {
  const text = JSON.stringify({ v:1, beaten:['sunday','bus'], stars:['bus'], cups:['cupClean'], solved:[1], open:{ season:{ moves:[[]] } } }), storage = new Map([['substitute:club', text]]);
  const p = await coach({ storage }); assert.ok(!/first season/i.test(p.$('path').textContent)); p.click('squadGo'); assert.ok(p.seen('classic')); assert.match(p.text('oldRoom'), /earlier version of the game\. It has its own progress/);
  assert.match(p.text('oldBeaten'), new RegExp(CHAPTERS.find(c => c.team === 'bus' || c.id === 'bus' || c.team === 1)?.name.en ?? 'Bus')); assert.equal(p.text('oldCups'), tables.en.cupClean);
  assert.equal(p.text('classic'), tables.en.classicOpen); assert.match(p.$('classic').attrs.href ?? p.$('classic').href, /classic\.html/);
  p.$('squad').querySelector('.back').click(); p.click('go'); win(p); assert.equal(storage.get('substitute:club'), text);
  const q = await coach(); q.click('squadGo'); assert.ok(!q.seen('oldRoom')); assert.ok(!q.seen('classic'));
});
await scene('a full disk says so, the page plays on, and a later write brings everything back', async () => {
  const storage = store(), p = await coach({ storage }); storage.full = true; p.click('go'); win(p);
  assert.ok(p.seen('warning')); assert.equal(p.screen(), 'end'); storage.full = false; p.click('next'); p.pitch().play(p.pitch().state.on.map(() => 'hold'));
  assert.ok(p.save().p.done.includes(first));
});
await scene('a damaged save opens the page', async () => {
  for (const x of ['{', '7', '{"v":1}', '{"v":1,"p":5,"open":{"a":{"uid":"x","slot":"step:1","kind":"step","moves":[{}],"from":{"v":3,"pos":[]}}},"days":7,"over":null}']) { const p = await coach({ storage:new Map([[KEY, x]]) }); p.click('go'); assert.ok(['play','path'].includes(p.screen()), x); }
});
await scene('pause: hint only when there is one, a match asks before it is thrown away, leaving keeps it', async () => {
  const p = await coach({ storage:at(m1) }); enter(p); p.pitch().move(choose(p.pitch().state)); p.pitch().opts.onMenu();
  assert.equal(p.screen(), 'pause'); assert.ok(!p.seen('hint')); assert.ok(!p.seen('skip'));
  const uid = p.save().open['step:' + m1].uid; p.click('restart'); assert.equal(p.screen(), 'pause'); assert.equal(p.save().open['step:' + m1].uid, uid);
  p.click('howPause'); p.$('how').querySelector('.back').click(); assert.equal(p.screen(), 'pause');
  p.click('leave'); assert.equal(p.screen(), 'path'); assert.equal(p.text('goWord'), 'In play. Continue');
  p.click('go'); p.pitch().opts.onMenu(); p.click('restart'); p.click('restart'); through(p);
  assert.equal(p.screen(), 'play'); assert.equal(p.pitch().state.turn, 0);
});
await scene('the record: step, try, asked and done, refused touches, holds; nothing when switched off', async () => {
  const send = () => store().set('hf-lab-send-localhost', '1'), p = await coach({ storage:send() }); p.click('go');
  p.pitch().opts.onEvent('refused', { k:0, order:'3', code:'far' }); p.pitch().opts.onEvent('read', { order:'3' }); win(p);
  const text = await sent(p, /"outcome"/);
  for (const want of [new RegExp(`"step":"${first}"`), /"try":1/, /"calls":\[/, /"acts":\[/, /"code":"far"/, /"read"/, /"outcome":"won"/, new RegExp(`"rules":${RULES}`)]) assert.match(text, want);
  const storage = send(); storage.set('hf-lab-recording-off', '1'); const q = await coach({ storage }); q.click('go'); win(q); await new Promise(r => setTimeout(r, 100)); assert.equal(q.sent.length, 0);
});
await scene('every page in both languages has all its words', async () => {
  for (const l of ['en','tr']) {
    const storage = at(m2); storage.set('substitute:club', JSON.stringify({ v:1, beaten:['sunday'], cups:['cupBack'] }));
    const p = await coach({ query:'?lang=' + l, storage }), bad = where => { const text = p.$(where).textContent; for (const k of Object.keys(tables.en)) if (/[A-Z_\d]/.test(k)) assert.ok(!text.includes(k), `${l} ${where}: ${k}`); assert.ok(!/undefined|NaN|\{\w+\}|\[object/.test(text), `${l} ${where}: ${text}`); };
    bad('path'); p.click('momentsGo'); bad('moments'); p.$('moments').querySelector('.back').click(); p.click('squadGo'); bad('squad'); p.$('squad').querySelector('.back').click(); p.click('howGo'); bad('how'); for (const n of [5, 4, 4]) { assert.equal(p.$('rules').children.length, n); bad('how'); p.click('howMore'); } p.$('how').querySelector('.back').click(); p.click('options'); bad('settings'); p.$('settings').querySelector('.back').click();
    for (const c of CHAPTERS.slice(0, 6)) { p.click('chapter-' + c.id); bad('chapter'); p.$('chapter').querySelector('.back').click(); }
    p.click('go'); if (p.screen() === 'before') { bad('before'); p.click('kick'); } p.pitch().opts.onMenu(); bad('pause'); p.click('resume'); lose(p); bad('end');
  }
});
await scene('the six chapters from the first press to the last, only by the button on top', async () => {
  const p = await coach(), last = CHAPTERS[5].steps.at(-1), seen = [];
  p.click('go');
  for (let i = 0; i < 40 && !p.save()?.p.done.includes(last); i++) {
    through(p);
    seen.push(p.pitch().view.title);
    p.pitch().state.puzzle ? win(p) : winMatch(p);
    if (p.save().p.done.includes(last)) assert.match(p.text('news'), /Once more is open/);
    p.click('next');
  }
  assert.ok(p.save().p.done.includes(last), 'stopped after ' + seen.at(-1)); assert.equal(seen.length, new Set(before(CHAPTERS[6].steps[0])).size);
  assert.deepEqual([...path.people(p.save().p)].sort(), [0,1,2,3,4]);
  const q = await coach({ storage:p.storage }); assert.ok(q.seen('chapters')); q.click('chapter-again'); assert.equal(q.$('steps').children.length, CHAPTERS[6].steps.length); enter(q, 'step-' + CHAPTERS[6].steps[0]);
});
await scene('a finished path: the button still leads somewhere, every trophy page reads', async () => {
  const p = await coach({ storage:store({}, { done:STEPS.map(s => s.id) }) }); assert.equal(p.text('goTitle'), tables.en.allDone); p.click('go'); assert.equal(p.screen(), 'chapter'); p.click('step-' + matches.at(-1)); through(p); assert.equal(p.screen(), 'play');
});
await scene('the words: both languages, no long dash, the old trophies word for word', () => {
  for (const [k, en] of Object.entries(tables.en)) { const tr = tables.tr[k]; assert.ok(en && tr, k); assert.ok(!/[\u2014\u2013]/.test(en + tr), k); assert.deepEqual([...en.matchAll(/\{\w+\}/g)].map(String).sort(), [...tr.matchAll(/\{\w+\}/g)].map(String).sort(), k); if (/^cup[A-Z]/.test(k)) { assert.equal(en, oldTables.en[k]); assert.equal(tr, oldTables.tr[k]); } }
  for (const [k, [en, tr]] of Object.entries(tables.en).map(([k, x]) => [k, [x, tables.tr[k]]])) if (!/^cup[A-Z]/.test(k)) assert.ok(!/\blegs?\b/i.test(en) && !/bacak/i.test(tr), k + ' uses another word for stamina');
  const html = fs.readFileSync(new URL('index.html', import.meta.url), 'utf8');
  for (const [, k] of html.matchAll(/data-i18n(?:-aria)?="(\w+)"/g)) assert.ok(tables.en[k], 'index.html asks for ' + k);
});

// ----- round 2: the save, the record, days, rules, a certain result -----
const pause = ms => new Promise(r => setTimeout(r, ms)), slotOf = id => 'step:' + id;
// A storage that counts the writes of the save and keeps every version of it.
function counting(from) { const m = new Map(from), set = m.set.bind(m); m.log = []; m.set = (k, v) => { if (k === KEY) m.log.push(v); return set(k, v); }; return m; }
// One storage as a second process sees it: `stale` answers a read once, as if the other tab had written in between.
function second(shared) { const m = { stale:null, has:k => shared.has(k), get:k => { if (k === KEY && m.stale) { const x = m.stale; m.stale = null; return x; } return shared.get(k); }, set:(k, v) => shared.set(k, v), delete:k => shared.delete(k) }; return m; }
const doc = storage => JSON.parse(storage.get(KEY)), holds = s => s.on.map(() => 'hold');

await scene('S1: a play made with recording off keeps its whole run unsent, also after a reload with recording on', async () => {
  const storage = at(m1, { met:MET }); recorded(storage); const p = await coach({ storage }); enter(p); p.pitch().move(choose(p.pitch().state));
  storage.set('hf-lab-recording-off', '1'); p.win.dispatch('storage', { key:'hf-lab-recording-off' }); p.pitch().move(choose(p.pitch().state));
  storage.delete('hf-lab-recording-off'); const q = await coach({ storage }); q.click('go'); lose(q); await q.frames(3); await pause(150);
  assert.ok(!/"calls"|"moves"|"outcome":"(lost|drew)"|"offered"/.test(read(q)), 'something of the run was sent: ' + read(q).slice(0, 300));
  // The same without switching off is sent, with the plays from before the reload.
  const two = at(m1, { met:MET }); recorded(two); const a = await coach({ storage:two }); enter(a); a.pitch().move(choose(a.pitch().state)); const b = await coach({ storage:two }); b.click('go'); lose(b); assert.match(await sent(b, /"outcome":"(lost|drew)"/), /"moves":\[/);
  // A run saved without the mark (before this version) is not sent either.
  const three = at(m1, { met:MET }); recorded(three); const c = await coach({ storage:three }); enter(c); c.pitch().move(choose(c.pitch().state)); const d = doc(three); delete d.open[slotOf(m1)].send; three.set(KEY, JSON.stringify(d)); const e = await coach({ storage:three }); e.click('go'); lose(e); await pause(150); assert.ok(!/"calls"/.test(read(e)));
});
await scene('S2: the last play, the end of the run and what it brings are one write', async () => {
  for (const [id, end] of [[first, win], [m1, winMatch], [m1, lose]]) {
    const storage = counting(at(id, { met:[...MET, 'less-long', 'less-pace', 'less-vision', 'less-shield'] })), p = await coach({ storage }); enter(p); if (end === winMatch) { win(p, 1); if (p.pitch().state.outcome) continue; }
    const s = p.pitch().state; if (s.puzzle || end === winMatch) storage.log.length = 0;
    if (end === win) for (const m of answer(s)) p.pitch().move(m); else if (end === winMatch) p.pitch().move(choose(s)); else while (!p.pitch().state.outcome) { storage.log.length = 0; p.pitch().play(holds(p.pitch().state)); }
    const plays = end === win ? p.pitch().state.moves.length : 1; assert.ok(storage.log.length === plays || !s.puzzle && storage.log.length === plays + 1 && !p.save().look, id);      // the end of the search for a moment is a write of its own
    const d = JSON.parse(storage.log[plays - 1]); assert.equal(d.open[slotOf(id)], undefined); assert.equal(d.p.done.includes(id) || d.p.tries[id] === 1, true, 'the write with the end has the credit');
  }
  // A save of the earlier version that stopped between its two writes: the run is there with its last play and was never counted.
  const storage = at(first), p = await coach({ storage }); p.click('go'); const from = p.pitch().state, moves = answer(from);
  storage.set(KEY, JSON.stringify({ ...doc(storage) ?? {}, v:1, p:path.fresh(), over:[], open:{ [slotOf(first)]:{ uid:'old', slot:slotOf(first), kind:'step', step:first, tries:1, from, moves, rev:1, at:1 } } }));
  const q = await coach({ storage }); q.click('go'); assert.equal(q.screen(), 'end'); assert.equal(q.text('outcome'), 'Solved'); assert.ok(q.save().p.done.includes(first));
});
for (const locked of [false, true]) await scene(`S3: two tabs that read the same save and write one after the other lose nothing (${locked ? 'with' : 'without'} locks)`, async () => {
  let asked = 0; if (locked) Object.defineProperty(Object.prototype, 'locks', { configurable:true, get() { return { request:(_, go) => { asked++; return Promise.resolve().then(go); } }; }, set(v) { Object.defineProperty(this, 'locks', { value:v, configurable:true, writable:true }); } });
  try {
    const shared = at(m2, { met:MET }), a = await coach({ storage:shared }), other = second(shared), b = await coach({ storage:other });
    globalThis.document = a.doc; enter(a); const A = a.pitch;
    globalThis.document = b.doc; b.click('chapter-' + CHAPTERS[0].id); b.click('step-' + STEPS[1].id); const old = shared.get(KEY);
    globalThis.document = a.doc; const P = globalThis.pitchStub; void A; void P;
    // Tab b wins a puzzle again and gets there with a read from before tab a began its match.
    const before = JSON.parse(old); delete before.open[slotOf(m2)]; delete before.by; before.seeds = {}; other.stale = JSON.stringify(before);
    globalThis.document = b.doc; win(b); assert.equal(doc(shared).open[slotOf(m2)], undefined, 'the second write has gone over the first');
    await pause(900); assert.ok(doc(shared).over.length, 'the end of the puzzle is kept'); assert.ok(doc(shared).seeds[m2], 'and the first tab has put its change back');
    if (locked) assert.ok(asked > 0, 'the look was made under the lock'); else assert.equal(asked, 0);
  } finally { delete Object.prototype.locks; }
});
await scene('S3: a play of one tab written over by another comes back, and both runs are whole', async () => {
  const shared = at(m2, { met:MET }), a = await coach({ storage:shared }); enter(a); const A = a.pitch(), was = shared.get(KEY); A.move(choose(A.state));
  const other = second(shared), b = await coach({ storage:other }); b.click('chapter-' + CHAPTERS[0].id); b.click('step-' + first); other.stale = was; win(b);
  assert.equal(doc(shared).open[slotOf(m2)], undefined); await pause(900); const d = doc(shared); assert.equal(d.open[slotOf(m2)].moves.length, 1); assert.equal(d.over.length, 1); assert.equal(Object.keys(d.by).length, 2);
});
await scene('S4: a tab behind the other cannot restart, skip or go back over what the other has played', async () => {
  for (const by of ['menu','restart','settings','resume']) {
    const storage = at(m1, { met:MET }), a = await coach({ storage }); enter(a); const A = a.pitch(); A.move(choose(A.state)); if (by !== 'menu') A.opts.onMenu(); if (by === 'settings') a.click('optionsPause'); if (by === 'restart') a.click('restart');
    const b = await coach({ storage }); b.click('go'); const B = b.pitch(); B.move(choose(B.state)); const ahead = plain(B.state), uid = doc(storage).open[slotOf(m1)].uid;
    globalThis.document = a.doc; if (by === 'menu') A.opts.onMenu(); else if (by === 'settings') a.$('settings').querySelector('.back').click(); else a.click(by);
    assert.equal(a.screen(), 'play', by); assert.equal(plain(A.state), ahead, by); assert.equal(doc(storage).open[slotOf(m1)].uid, uid, by); assert.match(a.text('warning'), /another tab/);
  }
});
await scene('S4: nor pass over a puzzle the other tab is playing', async () => {
  const id = STEPS[1].id, storage = store({ met:MET }, { done:before(id), tries:{ [id]:3 } }), a = await coach({ storage }); a.click('go'); const A = a.pitch(); A.opts.onMenu(); assert.ok(a.seen('skip'));
  const b = await coach({ storage }); b.click('go'); b.pitch().move(answer(b.pitch().state)[0]); const was = plain(b.save().p); globalThis.document = a.doc; a.click('skip'); assert.equal(plain(a.save().p), was); assert.deepEqual(a.save().p.passed ?? [], []);
});
await scene('S6: the notice counts as shown only once it has been in view', async () => {
  const eyes = [], proto = Object.getPrototypeOf(document.createElement('i')); globalThis.IntersectionObserver = class { constructor(f) { this.f = f; eyes.push(this); } observe() {} disconnect() { this.off = true; } };
  proto.checkVisibility = function () { for (let n = this; n; n = n.parent) if (n.hidden || (n.id === 'notice' && !n.classList.contains('seen'))) return false; return true; };      // the rule of coach.css, as a browser applies it
  try {
    const one = store(); recorded(one); const p = await coach({ storage:one }); eyes.at(-1).f([{ intersectionRatio:.4 }]); await p.frames(2); p.click('go'); win(p); await pause(150); assert.equal(p.sent.length, 0, 'partly in view is not seen');
    const two = store(); recorded(two); const q = await coach({ storage:two }); eyes.at(-1).f([{ intersectionRatio:1 }]); await q.frames(2); assert.ok(eyes.at(-1).off); q.click('go'); win(q); assert.match(await sent(q, /"outcome"/), /"outcome":"won"/);
  } finally { delete globalThis.IntersectionObserver; delete proto.checkVisibility; }
});
await scene('S7: what a tab did while it could not save is added to what the other tab did', async () => {
  const id = matches[2], moment = { uid:'mo', step:id, solved:true, plays:2, aim:'score', turn:3, state:path.setup({ ...path.fresh(), done:before(id) }, id, { seed:1 }) }, start = { done:before(id), hearts:[1,1,1,1,1], sore:[-1,-1,-1,-1,-1], talk:true, wins:2 };
  const shared = store({ met:MET, moment }, start), mine = { full:false, has:k => shared.has(k), get:k => shared.get(k), set:(k, v) => { if (mine.full) throw Error('full'); shared.set(k, v); }, delete:k => shared.delete(k) };
  const a = await coach({ storage:mine }); mine.full = true; a.click('go'); assert.equal(a.screen(), 'talk'); const who = path.talks(doc(shared).p)[0].who; a.click('talkGo'); assert.ok(a.seen('warning'));
  const b = await coach({ storage:shared }); b.click('giftGo'); const to = [0,1,2,3,4].find(i => i !== who); b.click('gift-' + to); assert.equal(doc(shared).p.hearts[to], 2); assert.equal(doc(shared).p.hearts[who], 1);
  globalThis.document = a.doc; mine.full = false; a.$('talk').querySelector('.back').click(); a.click('squadGo'); await pause(900);
  assert.equal(doc(shared).p.hearts[to], 2, 'the heart of the other tab'); assert.equal(doc(shared).p.hearts[who], 2, 'and the one of this tab'); assert.equal(doc(shared).p.talk, false); assert.ok(!a.seen('warning'), 'the warning goes when it is saved');
});
await scene('S8: a solved moment asks for its heart after a reload too', async () => {
  let p; const storage = at(m1, { met:MET }); for (let i = 0; i < 20 && !p?.seen('moment'); i++) { p = await coach({ storage }); enter(p); lose(p); }
  p.click('next'); win(p); assert.ok(p.seen('gift')); assert.equal(p.save().owed.length, 1);
  const q = await coach({ storage }); assert.match(q.text('giftGo'), /Choose who gets/); q.click('giftGo'); assert.ok(q.seen('gift')); const who = path.people(q.save().p)[0], was = q.save().p.hearts[who]; q.click('gift-' + who); assert.equal(q.save().p.hearts[who], was + 1); assert.deepEqual(q.save().owed ?? [], []);
  const r = await coach({ storage }); assert.ok(!r.seen('momentGo')); assert.ok(!r.seen('giftGo'));
});
await scene('S9: the unfinished match of yesterday can be finished today, and a link leads to its own day', async () => {
  const game = s => [s.team, s.seed, [...s.args?.on ?? s.on].sort().join()], of = day => { const { args } = path.daily(day); return [args.team, args.seed, args.on.slice().sort().join()]; }; assert.equal(new Set(['2026-12-30','2026-12-31','2027-01-01'].map(d => of(d).join())).size, 3);
  const storage = at(CHAPTERS[4].steps[0], { met:MET }), p = await coach({ storage, day:'2026-12-31T20:00:00Z' }); p.click('daily'); p.pitch().move(choose(p.pitch().state)); const was = plain(p.pitch().state);
  const q = await coach({ storage, day:'2027-01-01T09:00:00Z' }); assert.ok(q.seen('dailyOld')); assert.match(q.text('dailyOld'), /Finish the match of Dec 31/); q.click('dailyOld'); assert.equal(plain(q.pitch().state), was); lose(q);
  assert.ok(q.save().days['2026-12-31']); assert.equal(q.save().days['2027-01-01'], undefined); q.click('next'); assert.deepEqual(game(q.pitch().state), of('2026-12-31'), 'played again it is the same day');
  q.pitch().opts.onMenu(); q.click('leave'); const n = await coach({ storage:store(), query:'?daily=2026-12-30', day:'2027-01-01T09:00:00Z' }); assert.match(n.text('dailyOld'), /Play the match of Dec 30/); n.click('dailyOld'); assert.deepEqual(game(n.pitch().state), of('2026-12-30'));
  for (const bad of ['2027-01-02','2026-12-23','x','']) { const x = await coach({ query:'?daily=' + bad, day:'2027-01-01T09:00:00Z' }); assert.ok(!x.seen('dailyOld'), bad); x.click('daily'); assert.deepEqual(game(x.pitch().state), of('2027-01-01'), bad); }
});
await scene('S10: a run of other rules begins again with a word about it and costs nothing, also when the position is the same', async () => {
  const make = async change => { const storage = at(m1, { met:MET }), p = await coach({ storage }); enter(p); p.pitch().move(choose(p.pitch().state)); p.pitch().move(choose(p.pitch().state)); const was = plain(p.pitch().state), d = doc(storage); change(d.open[slotOf(m1)]); storage.set(KEY, JSON.stringify(d)); const q = await coach({ storage }); q.click('go'); return { q, was }; };
  for (const change of [r => { r.from.rules = 1; r.now.pos = r.now.pos.map(x => (x + 1) % 20); }, r => { r.now.goals = [3, 0]; }, r => { delete r.now; r.from.rules = 1; }, r => { r.moves[1] = { calls:null }; }, r => { r.from.rules = r.now.rules = 4; }, r => { delete r.from.rules; delete r.now.rules; }]) {
    const { q } = await make(change); assert.equal(q.screen(), 'play'); assert.equal(q.pitch().state.turn, 0); assert.match(q.text('warning'), /The rules changed/); assert.equal(path.failed(q.save().p, m1), 0); assert.equal(q.save().open[slotOf(m1)], undefined);
  }
  const { q, was } = await make(r => { r.now.rules = 1; }); assert.equal(plain(q.pitch().state), was); assert.ok(!q.seen('warning'));
  // The daily and a moment too.
  const storage = at(CHAPTERS[4].steps[0], { met:MET }), a = await coach({ storage }); a.click('daily'); a.pitch().move(choose(a.pitch().state)); const d = doc(storage); Object.values(d.open)[0].now.goals = [9, 9]; storage.set(KEY, JSON.stringify(d)); const b = await coach({ storage }); b.click('daily'); assert.equal(b.pitch().state.turn, 0); assert.match(b.text('warning'), /The rules changed/);
  const state = { ...path.setup({ ...path.fresh(), done:before(m1) }, m1, { seed:1 }), rules:1 }, e = await coach({ storage:at(m1, { met:MET, moment:{ uid:'m', step:m1, state, plays:2, aim:'score', turn:1 } }) }); assert.equal(e.screen(), 'path'); assert.ok(!e.seen('momentGo'), 'a moment of other rules is offered'); assert.equal(e.save().moment, null);
});
await scene('S13: Back one play works after a reload, one play after the other', async () => {
  const two = id => { let s = path.setup({ ...path.fresh(), done:before(id) }, id, { seed:1 }); for (let i = 0; i < 2 && !s.outcome; i++) s = play(s, { calls:holds(s), sub:null }); return !s.outcome; };
  const id = STEPS.find(s => s.kind === 'puzzle' && s.at.limit > 2 && two(s.id))?.id; assert.ok(id, 'no puzzle outlasts two plays'); const storage = at(id, { met:MET }), p = await coach({ storage }), all = []; enter(p);
  for (let i = 0; i < 2; i++) { all.push(plain(p.pitch().state)); p.pitch().play(holds(p.pitch().state)); }
  const q = await coach({ storage }); q.click('go'); assert.deepEqual(q.pitch().past.map(plain), all); lose(q); const turn = q.pitch().state.turn; q.click('next'); assert.equal(q.pitch().state.turn, turn - 1); assert.equal(doc(storage).open[slotOf(id)].moves.length, turn - 1);
});
await scene('the pitch draws only while its page shows', async () => {
  const p = await coach({ storage:at(m1, { met:MET }) }), right = () => assert.equal(p.pitch().drawing, p.screen() === 'play', p.screen()); enter(p); right(); p.pitch().opts.onMenu(); right(); p.click('howPause'); right(); p.$('how').querySelector('.back').click(); right(); p.click('resume'); right(); lose(p); assert.equal(p.screen(), 'end'); right(); p.click('toPath'); right(); enter(p); right();
});
// A match that settled() has decided, found by playing: { from, moves, value }. want: 'lost' or 'won'.
const decided = s => { const g = path.settled(s); let x = g.next(); while (!x.done) x = g.next(); return x.value; };
function certain(id, want) {
  for (let seed = 1; seed < 40; seed++) { const from = path.setup({ ...path.fresh(), done:before(id) }, id, { seed }); let s = from; for (let n = 0; n < 40 && !s.outcome; n++) { s = play(s, want === 'lost' ? { calls:holds(s), sub:null } : choose(s)); if (!s.outcome && s.limit - s.turn === 2 && decided(s) === want && (want !== 'lost' || path.moment({ ...s, outcome:s.goals[0] < s.goals[1] ? 'lost' : 'drew' }))) {      // a lost one with a moment to put right, because the page is to offer it
      const { moves, args, ...now } = s; return { uid:'c' + seed, slot:slotOf(id), kind:'step', step:id, tries:1, from, moves, now, rev:'z.1', at:Date.UTC(2027, 0, 2) }; } } }
  return null;
}
if (path.settled) await scene('a match that can no longer be won goes on, and the line on the pitch says it once: play on, or try again', async () => {
  const run = certain(m1, 'lost'); assert.ok(run, 'no such match found'); const ready = async () => { const p = await coach({ storage:at(m1, { met:MET, open:{ [run.slot]:run } }) }); p.click('go'); for (let i = 0; i < 3000 && !p.pitch().news; i++) await p.frames(1); assert.equal(p.screen(), 'play', 'the match is not stopped'); assert.ok(p.pitch().news); return p; };
  const p = await ready(); assert.match(p.pitch().news.text, /^You need (one goal|\d goals)( and have 2 plays left\. That is not enough\.|, and no orders win it in 2 plays\.)/); assert.equal(p.pitch().news.label, tables.en.tryAgain); p.pitch().news = null; assert.equal(p.pitch().state.turn, run.moves.length); assert.ok(p.save().open[run.slot]);
  p.pitch().opts.onMenu(); assert.ok(p.seen('finish')); p.click('resume'); await p.frames(20); assert.equal(p.pitch().news, null, 'it is said once'); p.pitch().play(holds(p.pitch().state)); await p.frames(20); assert.equal(p.screen(), 'play'); assert.equal(p.pitch().news, null, 'it is said once'); p.pitch().play(holds(p.pitch().state)); assert.equal(p.screen(), 'end'); assert.ok(!p.text('report').includes('You ended it')); assert.equal(path.failed(p.save().p, m1), 1);
  const q = await ready(); q.pitch().news.on(); through(q); assert.equal(q.screen(), 'play'); assert.equal(q.pitch().state.turn, 0); assert.equal(path.failed(q.save().p, m1), 1);
  const r = await ready(); while (!r.pitch().state.outcome) r.pitch().play(holds(r.pitch().state)); for (let i = 0; i < 3000 && !r.save().moment; i++) await r.frames(1); assert.ok(r.save().moment, 'the end card has the moment'); assert.equal(path.failed(r.save().p, m1), 1);
  // The page opened anew says it again, with the button. Not during a film.
  const w = await coach({ storage:at(m1, { met:MET, open:{ [run.slot]:run } }) }); w.click('go'); w.pitch().busy = true; await w.frames(400); assert.equal(w.pitch().news, undefined); w.pitch().busy = false; await w.frames(5); assert.ok(w.pitch().news.text);
});
if (path.settled) await scene('a match that is safely won can be finished at once, with everything a win brings', async () => {
  const run = certain(m1, 'won'); assert.ok(run, 'no such match found'); const p = await coach({ storage:at(m1, { met:MET, open:{ [run.slot]:run } }) }); p.click('go'); for (let i = 0; i < 6000 && p.screen() !== 'early'; i++) await p.frames(1);
  assert.equal(p.text('earlyTitle'), tables.en.earlyWon); p.click('earlyFinish'); assert.equal(p.screen(), 'end'); assert.equal(p.text('outcome'), 'You won'); assert.match(p.text('report'), /^You ended it with 2 plays left\./); assert.ok(p.save().p.done.includes(m1)); assert.equal(p.save().p.wins, 1); assert.deepEqual(p.save().open, {});
});
await scene('your moment after a win: no button moves, and a heart is only promised when it can be given', async () => {
  // Wins in which a goal was missed: the twelve kick-offs of the match, each with other plays in which everybody stands still, until one has a position to offer. The page then plays only its last play.
  let p = null; for (let seed = 1; seed < 400 && !p; seed++) {
    const from = path.setup({ ...path.fresh(), done:before(m1) }, m1, { seed }); let s = from, last = null, move; while (!s.outcome) { last = s; move = Math.floor(seed / 12) >> s.turn & 1 ? { calls:holds(s), sub:null } : choose(s); s = play(s, move); }
    if (s.outcome !== 'won') continue; const g = path.searchMoment(s); let x = g.next(); while (!x.done) x = g.next(); if (x.value?.aim !== 'score') continue;
    const { moves, args, ...now } = last, run = { uid:'w' + seed, slot:slotOf(m1), kind:'step', step:m1, tries:1, from, moves, now, rev:'z.1', at:Date.UTC(2027, 0, 2) };
    p = await coach({ storage:at(m1, { met:MET, open:{ [run.slot]:run } }) }); p.click('go'); p.pitch().move(move); assert.equal(p.text('outcome'), 'You won'); for (let n = 0; n < 4000 && p.$('third').disabled; n++) await p.frames(1);
  }
  assert.ok(p?.seen('third') && !p.$('third').disabled, 'no won match offered a moment');
  const m = p.save().moment, d = p.save().p, pays = path.people(d).some(i => path.easeWith(d, m.step, i).hearts[i] > d.hearts[i]); assert.match(p.text('next'), /^Next/); assert.match(p.text('third'), /^Your moment.*(scored from play \d)/); assert.equal(/♥/.test(p.text('third')), pays); assert.ok(!p.seen('moment'));
  p.click('third'); assert.equal(p.pitch().view.title, 'Your moment'); win(p); assert.equal(p.seen('gift'), pays); if (!pays) { assert.equal(p.save().moment, null); assert.ok(p.seen('next')); }
});
await scene('a talk says what is different now', async () => {
  const p = await coach({ storage:store({ met:MET }, { done:before(matches[2]), hearts:[2,2,1,2,2], sore:[-1,-1,-1,-1,-1], talk:true, wins:2 }) }); p.click('go'); assert.equal(p.screen(), 'talk'); p.click('talkGo'); assert.match(p.text('talkGives'), /Umut goes to row 3 and higher now/);
  const q = await coach({ storage:store({ met:MET }, { done:before(matches[2]), hearts:[1,2,2,2,2], sore:[-1,-1,-1,-1,-1], talk:true, wins:2 }) }); q.click('go'); q.click('talkGo'); assert.match(q.text('talkGives'), /After losing the ball once, Efe still runs for you/);
  // A third heart is worth a second lost ball, and is gone after the match: nobody below two, so everybody is asked.
  const r = await coach({ storage:store({ met:MET }, { done:before(matches[2]), hearts:[2,2,2,2,2], sore:[-1,-1,-1,-1,-1], talk:true, wins:2 }) }); r.click('go'); assert.equal(r.screen(), 'talk'); r.click('talkGo'); assert.match(r.text('talkGives'), /3 of 3 hearts.*After losing the ball twice.*lasts for one match/);
});
await scene('the path says what a chapter is made of and which ones are closed', async () => {
  const p = await coach(), c = CHAPTERS[0], n = c.steps.filter(id => STEPS.find(s => s.id === id).kind === 'puzzle').length; assert.match(p.text('chapter-' + c.id), new RegExp(`${n} drills · 1 match`)); assert.match(p.$('chapter-' + CHAPTERS[2].id).getAttribute('aria-label'), /not open yet/); assert.ok(p.$('chapter-' + CHAPTERS[2].id).querySelector('.closed'));
});
// ----- round 3 -----
// A match step opened with every play but the last already made; then the page makes the last one.
async function ending(id, from, moves, extra = {}, p0 = {}) {
  let s = from; for (const m of moves.slice(0, -1)) s = play(s, m);
  const { moves:made, args, ...now } = s, run = { uid:'e1', slot:slotOf(id), kind:'step', step:id, tries:1, from, moves:made, now, rev:'z.1', at:Date.UTC(2027, 0, 2) };
  const p = await coach({ storage:store({ met:MET, open:{ [run.slot]:run }, ...extra }, { done:before(id), ...p0 }) }); p.click('go'); p.pitch().move(moves.at(-1)); return p;
}
const orderly = (s, m) => m.sub ? holds(s) : m.calls.map(c => c === 'shoot' ? 'hold' : c);
const walk = (from, moves) => { const out = [from]; for (const m of moves) out.push(play(out.at(-1), m)); return out; };
await scene('F2: after a match not won the card never denies an open shot that was there', async () => {
  // Matches that end one or two plays after the goal that made them level, and matches in which nobody shot. The careful coach plays; the limit is cut to the end wanted.
  let after = 0, none = 0;
  for (let seed = 1; seed < 200 && !(after >= 4 && none >= 1); seed++) {
    const idle = seed % 4 === 0, id = matches[idle ? seed % 3 : 3 + seed % 3], from = path.setup({ ...path.fresh(), done:before(id) }, id, { seed }), moves = []; if (idle ? none >= 1 : after >= 4) continue;
    from.limit = idle ? 4 : 9; let s = from, goal = 0;
    while (!s.outcome) {
      let m = choose(s); if ((idle || goal) && s.side === 0) m = { sub:null, calls:orderly(s, m) }; const n = play(s, m); moves.push(m);
      if (!goal && n.goals[0] > s.goals[0]) { goal = moves.length; from.limit = goal + 1 + seed % 2; const at = walk(from, moves).at(-1); s = at; } else s = n;
    }
    if (s.outcome === 'won' || s.goals[1] > from.goals[1] || !idle && !goal) continue;
    const all = walk(from, moves), open = moves.map((m, i) => { const b = m.sub ? swap(all[i], m.sub) : all[i]; return b.side === 0 && v3.canScore(b) ? i + 1 : 0; }).filter(Boolean); if (goal && open.some(n => n > goal)) continue;      // then the card names that shot
    const p = await ending(id, from, moves), text = p.text('report');
    if (/never/.test(text)) assert.deepEqual(open, [], text + ' but the way was open in play ' + open);
    if (!goal) { none++; continue; }
    const again = /You scored in play (\d+)\. After that you had the ball in (\d+) of (\d+)/.exec(text); assert.ok(again, text); after++;
    assert.equal(+again[1], goal); assert.equal(+again[2], all.slice(goal, -1).filter(x => x.side === 0).length); assert.equal(+again[3], moves.length - goal);
  }
  assert.ok(after >= 4 && none >= 1, `too few such matches: ${after}, ${none}`);
});
await scene('F2: a pass instead of a shot is not called a mistake when the same attack scores', async () => {
  // Two plays: Ela could shoot, passes to Efe instead, and he scores; then nothing more until they have scored nothing and the match is a draw.
  const from = { ...v3.setPuzzle({ team:0, on:[4,0,2], bench:[], pos:[v3.sq(0, 3), v3.sq(1, 3), v3.sq(0, 0)], opp:[v3.sq(3, 4), v3.sq(3, 2), v3.sq(3, 1), v3.sq(3, 3)], side:0, k:0, limit:3 }), puzzle:false, goals:[0,1] };
  assert.ok(v3.canScore(from)); const moves = [['pass1','hold','hold'], ['hold','shoot','hold'], ['hold','hold','hold']].map(calls => ({ sub:null, calls })), all = walk(from, moves);
  assert.deepEqual(all.map(s => s.goals.join()), ['0,1','0,1','1,1','1,1']); const p = await ending(m1, from, moves), text = p.text('report'); assert.ok(!/could shoot/.test(text), text); assert.match(text, /You scored in play 2/);
});
await scene('F2: only Kaan ever refuses an open shot, and the card says why', () => {
  // turning() names one reason for it, so it has to be the only one.
  for (let id = 0; id < 5; id++) for (let hearts = 0; hearts < 4; hearts++) for (let en = 0; en < 4; en++) for (const ran of [0, 1]) {
    const s = v3.setPuzzle({ team:0, on:[id, ...[0,1,2,3,4].filter(i => i !== id).slice(0, 2)], pos:[v3.sq(0, 4), v3.sq(1, 1), v3.sq(2, 1)], opp:[v3.sq(3, 4), v3.sq(3, 2), v3.sq(2, 3), v3.sq(3, 3)], side:0, k:0, limit:2, hearts:[0,1,2,3,4].map(i => i === id ? hearts : 1), en:[0,1,2,3,4].map(i => i === id ? en : 3), ran:[0,1,2,3,4].map(i => i === id ? ran : 0) });
    assert.equal(v3.reply(s, 0, 'shoot').cause, id === 3 && ran ? 'again' : '', `${id} ${hearts} ${en} ${ran}`);
  }
});
await scene('F3: no text of the page speaks of insisting; a heart is worth what the rules make it worth', () => {
  for (const k of Object.keys(tables.en)) { assert.ok(!/insist/i.test(tables.en[k]), k); assert.ok(!/ısrar/i.test(tables.tr[k]), k); }
  // "After losing the ball once, X still runs": with two hearts yes, with one no.
  for (const hearts of [1, 2]) {
    const s = v3.setPuzzle({ team:0, on:[0,1,2], pos:[v3.sq(0, 1), v3.sq(3, 0), v3.sq(3, 1)], opp:[v3.sq(1, 4), v3.sq(0, 2), v3.sq(1, 2), v3.sq(2, 3)], jobs:['mid','press','press','press'], side:0, k:0, limit:4, hearts:[hearts,1,1,1,1] });
    const n = play(s, { calls:['hold','hold','hold'], sub:null }); assert.equal(n.side, 1, 'he lost the ball'); assert.equal(n.hearts[0], hearts - 1);
    const go = v3.orders(n, 0).filter(o => !isNaN(o)); assert.ok(go.length); assert.equal(go.every(o => v3.reply(n, 0, o).cause === 'trust'), hearts === 1);
  }
});
await scene('F10: an unfinished moment does not come back in place of the next one', async () => {
  const state = seed => path.setup({ ...path.fresh(), done:before(m1) }, m1, { seed }), puzzle = seed => { const { args, step, ...s } = state(seed); return { ...s, puzzle:true, aim:'score', limit:3, goals:[0,0], subs:0, moves:[], events:[], acts:[], outcome:'' }; };
  const A = puzzle(1), B = [2,3,4,5,6,7].map(puzzle).find(x => plain(x.pos) !== plain(A.pos)), storage = at(m1, { met:MET, moment:{ uid:'A', step:m1, state:A, plays:3, aim:'score', turn:1 } });
  const p = await coach({ storage }); p.click('momentGo'); p.pitch().play(holds(p.pitch().state)); p.pitch().opts.onMenu(); p.click('leave'); assert.ok(p.save().open.moment, 'the moment is under way');
  p.click('go'); through(p); winMatch(p); assert.equal(p.save().open.moment, undefined, 'the match is won: that moment is over');
  // A save that still holds such a run, from before this was put right: another match has its own moment by now.
  const old = doc(storage), run = { uid:'x', slot:'moment', kind:'moment', step:m1, aim:'score', turn:1, tries:1, from:A, moves:[], rev:'z.1', at:1 }; old.open.moment = run; old.moment = { uid:'B', step:m2, state:B, plays:3, aim:'score', turn:1 }; storage.set(KEY, JSON.stringify(old));
  const q = await coach({ storage }); q.click('momentGo'); assert.equal(plain(q.pitch().state.pos), plain(B.pos), 'the moment that waits is the one that opens'); assert.equal(q.save().open.moment?.uid === 'x', false);
});
await scene('F10: a moment left after a play goes on where it was', async () => {
  const { args, step, ...s } = path.setup({ ...path.fresh(), done:before(m1) }, m1, { seed:1 }), state = { ...s, puzzle:true, aim:'score', limit:3, goals:[0,0], subs:0, moves:[], events:[], acts:[], outcome:'' };
  const storage = at(m1, { met:MET, moment:{ uid:'A', step:m1, state, plays:3, aim:'score', turn:1 } }), p = await coach({ storage }); p.click('momentGo'); p.pitch().play(holds(p.pitch().state)); const was = plain(p.pitch().state);
  const q = await coach({ storage }); q.click('momentGo'); assert.equal(plain(q.pitch().state), was);
  const d = doc(storage); delete d.open.moment.of; storage.set(KEY, JSON.stringify(d)); const r = await coach({ storage }); r.click('momentGo'); assert.equal(plain(r.pitch().state), was, 'also one saved before runs carried the number of their moment');
});
await scene('F11: a daily won at the second try counts for the trophy, and the first result stays', async () => {
  const days = { '2026-12-30':{ goals:[2,1], outcome:'won', marks:[] }, '2026-12-31':{ goals:[2,1], outcome:'won', marks:[] } }; let p, first = null;
  for (const day of ['2027-01-01','2027-01-02','2027-01-03']) {
    const storage = at(CHAPTERS[4].steps[0], { met:MET, days }); p = await coach({ storage, day:day + 'T10:00:00Z' }); p.click('daily'); lose(p); first = plain(p.save().days[day].goals); assert.ok(!p.save().cups.includes('days')); p.click('next'); win(p);
    if (p.pitch().state.outcome !== 'won') { p = null; continue; }
    assert.equal(plain(p.save().days[day].goals), first); assert.notEqual(p.save().days[day].outcome, 'won'); assert.ok(p.save().cups.includes('days'), 'three days won'); assert.match(p.text('news'), /troph/); break;
  }
  assert.ok(p, 'the careful coach won none of three days');
});
await scene('a match won names the play that decided it, and what it says is so', async () => {
  const kinds = new Set(), name = ['Efe','Nil','Umut','Kaan','Ela'];
  for (let seed = 1; seed < (+process.env.KINDS || 80) && kinds.size < (process.env.KINDS ? 9 : 6); seed++) {
    const id = matches[seed % 6], from = path.setup({ ...path.fresh(), done:before(id) }, id, { seed }); let s = from; while (!s.outcome) s = play(s, choose(s)); if (s.outcome !== 'won') continue;
    const all = walk(from, s.moves); let g = 0; all.forEach((x, i) => { if (i && x.goals[0] > x.goals[1] && all[i - 1].goals[0] <= all[i - 1].goals[1]) g = i; });
    const p = await ending(id, from, s.moves), text = p.text('report'), m = /^Play (\d+) decided it: (.*?[.])( |$)/.exec(text); assert.ok(m, text); assert.equal(+m[1], g);
    const move = s.moves[g - 1], b = move.sub ? swap(all[g - 1], move.sub) : all[g - 1], who = name[b.on[b.k]], prior = all[g - 1].events; assert.ok(text.includes(who), text);
    const say = /came on/.test(text) ? 'fresh' : /passed past/.test(text) ? 'through' : /had passed to/.test(text) ? 'pass' : /Both arrows/.test(text) ? 'both' : /in the way of/.test(text) ? 'stop' : /taken the ball/.test(text) ? 'tackle' : /gone to column/.test(text) ? 'side' : /gone up/.test(text) ? 'up' : 'open'; kinds.add(say);
    const had = t => prior.some(e => e.t === t);
    assert.ok({ fresh:move.sub && b.on[b.k] !== all[g - 1].on[b.k], through:had('pass'), pass:had('pass'), both:had('stop') && all[g - 2].intent.acts.length === 2, stop:had('stop'), tackle:had('tackle'), side:had('move'), up:had('move'), open:true }[say], text);
    const by = { through:['pass','x'], pass:['pass','x'], both:['stop','k'], stop:['stop','k'], tackle:['tackle','k'], side:['move','k'], up:['move','k'] }[say];      // the player named is the one who did it, or who got the pass
    if (by) { const e = prior.filter(e => e.t === by[0] && (e.t !== 'move' || e.ball)).at(-1); assert.equal(name[all[g - 1].on[e[by[1]]]], who, text); if (e.t === 'pass') assert.ok(text.includes(name[all[g - 1].on[e.k]] + ' had passed'), text); if (say === 'up') assert.ok(v3.row(e.at) > v3.row(e.from) && text.includes('row ' + (v3.row(e.at) + 1)), text); }
    if (say === 'side') assert.ok(text.includes('column ' + 'KLMN'[v3.col(b.pos[b.k])]), text);
  }
  assert.ok(kinds.size >= 3, 'only ' + [...kinds]); if (process.env.KINDS) console.log([...kinds].join(' '));      // KINDS=600 looks for all nine
});
await scene('a match won: every sentence about the deciding play can come, and is right', async () => {
  // Positions of two plays, drawn at random until each kind has come: the first play opens the way, the second is the goal. The sentence is read against the events of the first.
  let d = 11; const any = n => (d = (d * 16807) % 2147483647) % n, name = ['Efe','Nil','Umut','Kaan','Ela'], want = { through:/had passed past their men/, both:/Both arrows/, stop:/stood in the way of the ball/, up:/had gone up to row/, open:/had nobody ahead, and shot/ }, seen = {};
  for (let n = 0; n < 60000 && Object.keys(seen).length < 5; n++) {
    const where = []; while (where.length < 7) { const q = any(20); if (!where.includes(q)) where.push(q); }
    const ours = any(2), on = any(2) ? [0,1,2] : [1,2,4], from = { ...v3.setPuzzle({ team:any(6), on, pos:where.slice(0, 3), opp:where.slice(3), side:ours ? 0 : 1, k:any(3), limit:2 }), puzzle:false };
    const shoot = s => ({ sub:null, calls:s.on.map((_, k) => k === s.k ? 'shoot' : 'hold') }), first = from.on.map((_, k) => { const o = v3.orders(from, k); return o[any(o.length)]; }); let moves, s;
    if (ours && v3.canScore(from) && v3.orders(from, from.k).includes('shoot')) { moves = [shoot(from), { sub:null, calls:['hold','hold','hold'] }]; s = play(play(from, moves[0]), moves[1]); if (s.outcome !== 'won' || seen.open) continue; }
    else { const a = play(from, { sub:null, calls:first }); if (a.outcome || a.side !== 0 || a.goals[0] || a.goals[1] || !v3.orders(a, a.k).includes('shoot')) continue; moves = [{ sub:null, calls:first }, shoot(a)]; s = play(a, moves[1]); if (s.outcome !== 'won') continue; }
    const a = play(from, moves[0]), pass = a.events.find(e => e.t === 'pass'), stop = a.events.find(e => e.t === 'stop'), step = a.events.find(e => e.t === 'move' && e.ball);
    const kind = a.goals[0] ? 'open' : pass ? (pass.through ? 'through' : '') : stop ? (from.intent.acts.length > 1 ? 'both' : 'stop') : a.events.some(e => e.t === 'tackle') ? '' : step && v3.col(step.from) === v3.col(step.at) ? 'up' : ''; if (!kind || seen[kind]) continue;
    const p = await ending(m1, from, moves), text = p.text('report'), who = name[a.goals[0] ? from.on[from.k] : a.on[a.k]]; assert.match(text, want[kind], kind); assert.ok(text.includes(who), text); if (kind === 'through') assert.ok(text.includes(name[from.on[pass.k]] + ' had passed'), text); if (kind === 'up') assert.ok(text.includes('row ' + (v3.row(a.pos[a.k]) + 1)), text); seen[kind] = text;
  }
  assert.deepEqual(Object.keys(seen).sort(), ['both','open','stop','through','up'], JSON.stringify(seen));
});
await scene('a solved moment says so once, and asks for the heart in other words', async () => {
  for (const lang of ['en','tr']) {
    let p; for (let i = 0; i < 20 && !p?.seen('moment'); i++) { p = await coach({ storage:at(m1, { met:MET }), query:'?lang=' + lang }); enter(p); lose(p); }
    p.click('next'); win(p); assert.ok(p.seen('gift')); const word = tables[lang].solved, all = p.$('outcome').textContent + ' ' + p.$('gift').textContent + ' ' + p.text('report') + ' ' + p.text('news'); assert.equal(all.split(word).length - 1, 1, all);
  }
});
await scene('the first match too shows its plays and its score before the kick-off, with nothing to choose', async () => {
  for (const id of STEPS.filter(s => s.kind === 'match' && !s.choose).map(s => s.id)) {
    const st = STEPS.find(s => s.id === id), p = await coach({ storage:at(id, { met:MET, lineup:[4,3,2] }) }); p.click('go'); if (p.screen() === 'talk') p.click('talkSkip'); assert.equal(p.screen(), 'before', id); assert.match(p.text('kickFacts'), new RegExp(`^${st.at.limit} plays`)); assert.ok(!p.seen('who')); assert.ok(!p.$('kick').disabled);
    p.click('kick'); assert.equal(p.screen(), 'play'); assert.deepEqual(p.pitch().state.on, st.at.on, 'the last line-up of another match does not count here'); assert.deepEqual(p.save()?.lineup ?? [4,3,2], [4,3,2]);
  }
});
await scene("F7: before a match each player's line says what he can do in that match", async () => {
  // As the match has it: `met` of the state it opens.
  for (const id of matches.slice(1, 6)) for (const done of [before(id), STEPS.map(s => s.id)]) {
    const p = await coach({ storage:store({ met:MET }, { done, talk:false }) }); if (done.length === STEPS.length) { p.click('chapter-' + CHAPTERS.find(c => c.steps.includes(id)).id); p.click('step-' + id); } else p.click('go');
    assert.equal(p.screen(), 'before', id); const met = path.setup(p.save()?.p ?? { ...path.fresh(), done }, id, { seed:1 }).met, line = i => p.$('pick-' + i)?.textContent ?? '';
    if (line(1)) assert.equal(/past their men/.test(line(1)), met.includes('vision'), id + ' ' + line(1)); if (line(0)) assert.equal(/from row 3/.test(line(0)) && /Shoots/.test(line(0)), met.includes('long'), id + ' ' + line(0)); if (line(3)) assert.equal(/two squares/.test(line(3)), met.includes('pace'), id + ' ' + line(3));
  }
});
await scene('the daily opens after chapter 4; who comes by a link or from the first season may play and is offered the lessons', async () => {
  const day = '2026-12-31T10:00:00Z', shut = await coach({ storage:at(CHAPTERS[3].steps.at(-1), { met:MET }), day }); shut.click('daily'); assert.equal(shut.screen(), 'path'); assert.match(shut.text('dailyNote'), new RegExp('after you beat ' + CHAPTERS[3].name.en));
  const ready = await coach({ storage:at(CHAPTERS[4].steps[0], { met:MET }), day }); assert.equal(ready.text('dailyNote'), ''); ready.click('daily'); assert.equal(ready.screen(), 'play');
  const club = new Map([['substitute:club', JSON.stringify({ v:1, beaten:['sunday'] })]]);
  for (const options of [{ query:'?daily', day }, { storage:club, day }]) {
    const p = await coach(options); assert.match(p.text('dailyNote'), /The yellow button starts the drills/); p.click('daily'); assert.equal(p.screen(), 'play'); lose(p); assert.equal(p.text('second'), tables.en.toLessons); p.click('second'); through(p); assert.equal(p.pitch().view.kind, 'puzzle'); assert.equal(p.pitch().view.title, STEPS[0].title.en);
  }
});

// The moments of moments.js.
const { MOMENTS, openMoment } = await import('./moments.js'), teamOf = m => typeof m.team === 'string' ? CHAPTERS.find(c => c.id === m.team).team : m.team, sundays = MOMENTS.filter(m => teamOf(m) === 0), buses = MOMENTS.filter(m => teamOf(m) === 1);
await scene('moments: shut until the match is won, then the next one, its mark, and the way on', async () => {
  const p = await coach({ storage:at(m1, { met:MET }) }); assert.match(p.text('momentsCount'), /^After /); p.click('momentsGo'); assert.equal(p.screen(), 'moments'); assert.equal(p.$('findList').children.length, 0); assert.match(p.text('findNote'), /open when you have beaten Sunday Legs/); assert.ok(!p.seen('findGo'));
  const storage = at(CHAPTERS[1].steps[0], { met:MET }); recorded(storage); const q = await coach({ storage }); assert.equal(q.text('momentsCount'), `0 of ${sundays.length}`); q.click('momentsGo'); assert.equal(q.$('findList').children.length, sundays.length);
  for (const m of sundays) assert.ok(q.$('find-' + m.id).textContent.includes(`play ${m.was.play}, ${m.was.goals.join(' : ')}`), 'where it comes from');
  q.click('findTeam-bus'); assert.equal(q.$('findList').children.length, 0); q.click('findTeam-sunday'); q.click('findGo'); assert.equal(q.screen(), 'play'); assert.equal(q.pitch().view.title, sundays[0].title.en); win(q);
  assert.equal(q.text('outcome'), 'Solved'); assert.deepEqual(q.save().found, [sundays[0].id]); assert.ok(!q.seen('gift')); assert.ok(!q.save().cups.includes('moment'), 'another trophy'); assert.equal(q.save().moment, null); assert.match(q.text('news'), new RegExp(`Moments solved: 1 of ${sundays.length}`));
  assert.equal(q.text('next'), 'Next: ' + sundays[1].title.en); q.click('third'); assert.equal(q.screen(), 'moments'); assert.match(q.$('find-' + sundays[0].id).textContent, /✓/); assert.ok(!/✓/.test(q.$('find-' + sundays[1].id).textContent)); assert.match(await sent(q, /"mode":"find"/), new RegExp(`"step":"${sundays[0].id}"`));
  q.$('moments').querySelector('.back').click(); q.click('chapter-sunday'); assert.match(q.text('chapterMoments'), /1 of/); q.click('chapterMoments'); assert.equal(q.screen(), 'moments');
});
await scene('moments: not solved gives back one play, again and the list; a reload goes on; all of one team give a trophy', async () => {
  const long = sundays.find(m => m.plays > 1) ?? sundays[0], storage = at(CHAPTERS[1].steps[0], { met:MET }), p = await coach({ storage }); p.click('momentsGo'); p.click('find-' + long.id); const start = plain(p.pitch().state);
  if (long.plays > 1) { p.pitch().play(holds(p.pitch().state)); const was = plain(p.pitch().state), q = await coach({ storage }); q.click('momentsGo'); assert.match(q.$('find-' + long.id).textContent, /In play/); q.click('find-' + long.id); assert.equal(plain(q.pitch().state), was); if (!q.pitch().state.outcome) lose(q); assert.equal(q.text('next'), 'Back one play'); assert.equal(q.text('third'), 'All moments'); assert.deepEqual(q.save().found, []); q.click('second'); assert.equal(plain(q.pitch().state), start); }
  const all = await coach({ storage:at(CHAPTERS[1].steps[0], { met:MET, found:sundays.slice(1).map(m => m.id) }) }); all.click('momentsGo'); all.click('findGo'); assert.equal(all.pitch().view.title, sundays[0].title.en); win(all); assert.ok(all.save().cups.includes('six')); assert.ok(!all.save().cups.includes('every')); assert.equal(all.text('next'), 'All moments');
  const last = await coach({ storage:store({ met:MET, found:MOMENTS.slice(1).map(m => m.id), cups:['six'] }, { done:STEPS.map(s => s.id) }) }); last.click('momentsGo'); last.click('findGo'); win(last); assert.ok(last.save().cups.includes('every'));
});
await scene('moments: an old save opens, an unknown id stays, two tabs add up, also when one wrote over the other', async () => {
  const none = await coach({ storage:at(CHAPTERS[2].steps[0], { met:MET }) }); none.click('momentsGo'); assert.equal(none.screen(), 'moments'); assert.deepEqual(none.save()?.found ?? [], []);
  const shared = at(CHAPTERS[2].steps[0], { met:MET, found:['of-a-newer-version', 5, null, 'of-a-newer-version'] }), a = await coach({ storage:shared }), was = shared.get(KEY); a.click('momentsGo'); a.click('find-' + sundays[0].id); win(a); assert.deepEqual(doc(shared).found, ['of-a-newer-version', sundays[0].id]);
  const other = second(shared), b = await coach({ storage:other }); b.click('momentsGo'); b.click('findTeam-bus'); b.click('find-' + buses[0].id); other.stale = was; win(b); assert.ok(!doc(shared).found.includes(sundays[0].id), 'the second write has gone over the first');
  await pause(900); assert.deepEqual([...doc(shared).found].sort(), ['of-a-newer-version', sundays[0].id, buses[0].id].sort());
});
await scene('moments: every one opens, a hint comes after two failed tries, and the card of a solved one has its own sentence', async () => {
  for (const m of MOMENTS) { const p = await coach({ storage:store({ met:MET }, { done:STEPS.map(s => s.id) }) }); p.click('momentsGo'); p.click('findTeam-' + CHAPTERS[teamOf(m)].id); p.click('find-' + m.id); assert.equal(p.screen(), 'play', m.id); assert.equal(plain(p.pitch().state.pos), plain(openMoment(m.id).pos)); assert.ok(p.pitch().view.goal.includes({ score:'Find the goal', ball:'Take the ball', keep:'goal' }[m.aim]), m.id + ' ' + p.pitch().view.goal); assert.ok(p.pitch().view.hints.every(h => !h.text || typeof h.text === 'string')); }
  const p = await coach({ storage:at(CHAPTERS[1].steps[0], { met:MET }) }), m = sundays[0]; p.click('momentsGo'); p.click('find-' + m.id); lose(p); assert.equal(p.text('third'), 'All moments'); p.click('second'); lose(p); assert.equal(p.text('third'), 'Show a hint'); p.click('third'); assert.equal(p.screen(), 'play'); assert.ok(p.pitch().hints.includes(1)); win(p); assert.ok(p.text('report').includes(m.win.en), p.text('report'));
  const q = await coach({ storage:at(CHAPTERS[1].steps[0], { met:MET }) }); q.click('momentsGo'); q.click('find-' + m.id); lose(q); q.click('next'); lose(q); assert.equal(q.text('third'), 'Show a hint', 'a step back and another failure count too');
});
await scene('moments: without the file the page works and does not speak of them', async () => {
  globalThis.noMoments = true; const quiet = console.error; console.error = () => {};
  try { const p = await coach({ storage:at(CHAPTERS[1].steps[0], { met:MET }) }); assert.ok(!p.seen('momentsGo')); p.click('chapter-sunday'); assert.ok(!p.seen('chapterMoments')); p.$('chapter').querySelector('.back').click(); enter(p); assert.equal(p.screen(), 'play'); } finally { delete globalThis.noMoments; console.error = quiet; }
});
await scene('?auto=1 ends won, and saves and sends nothing', async () => {
  const p = await coach({ query:'?auto=1' }); for (let i = 0; i < 400 && !p.doc.body.dataset.auto; i++) await p.frames();
  assert.equal(p.doc.body.dataset.auto, 'won'); assert.equal(p.storage.get(KEY), undefined); assert.equal(p.sent.length, 0);
});
await scene('R4: the trophy for a match without a refusal is lost by one refused order, also after a reload', async () => {
  const tries = async no => { for (let n = 0; n < 40; n++) {
    const storage = at(m1, { met:MET }); let p = await coach({ storage }); enter(p); p.pitch().move(choose(p.pitch().state));
    if (no) { p.pitch().opts.onEvent('order', { k:0, id:0, order:'pass1', cause:'greedy' }); p = await coach({ storage }); p.click('go'); assert.deepEqual(doc(storage).open[slotOf(m1)].no, ['0.greedy']); }
    p.pitch().opts.onEvent('order', { k:1, id:1, order:'hold', cause:'' }); win(p); if (p.pitch().state.outcome === 'won') return p; } throw Error('no win'); };
  // The usual case: refused at the kick-off, before any play, and no reload.
  for (let n = 0; ; n++) { assert.ok(n < 40, 'no win'); const storage = at(m1, { met:MET }), k = await coach({ storage }); enter(k); k.pitch().opts.onEvent('order', { k:0, id:0, order:'pass1', cause:'greedy' }); k.pitch().move(choose(k.pitch().state)); assert.deepEqual(doc(storage).open[slotOf(m1)].no, ['0.greedy']); win(k); if (k.pitch().state.outcome !== 'won') continue; assert.ok(!k.save().cups.includes('agree')); break; }
  assert.ok((await tries(false)).save().cups.includes('agree')); const p = await tries(true); assert.ok(!p.save().cups.includes('agree'));
  assert.ok(p.save().p.last.did[0].includes('greedy'), 'the talk knows it'); const says = path.SAYS[0].filter(x => x[0] === 'greedy').map(x => x[1].en); assert.ok(path.talks({ ...p.save().p, hearts:[1,1,1,1,1], talk:true }).find(x => x.who === 0).lines.some(l => says.includes(l.en)));
  const had = at(m1, { met:MET, cups:['agree'] }), q = await coach({ storage:had }); enter(q); q.pitch().opts.onEvent('order', { k:0, id:0, order:'pass1', cause:'greedy' }); lose(q); assert.ok(q.save().cups.includes('agree'), 'a trophy stays');
});
await scene('R4: no text says that a refused order starts a grudge', async () => {
  for (const lang of ['en','tr']) assert.equal(tables[lang].soreNow, undefined);
  const drill = say => STEPS.find(s => s.at.sore && s.kind === 'puzzle').line[say]; assert.doesNotMatch(drill('en'), /told him to/); assert.doesNotMatch(drill('tr'), /vermedi/);
  for (const [, l] of path.SAYS.flat()) { assert.doesNotMatch(l.en, /I remember it|I hear it|and I stayed|and I did not\./); }
});
await scene('R4: a goal of theirs is explained by the one who came below the ball in the same play, or by nobody', async () => {
  const { story, tell } = await import('./touch.js?real'), { words } = await import('./touch-words.js'), name = i => 'P' + i, T = words('en'), TR = words('tr'); let late = 0, none = 0, runs = 0;
  for (const id of matches) for (let seed = 1; seed < 25; seed++) { let s = path.setup({ ...path.fresh(), done:before(id) }, id, { seed });
    while (!s.outcome) { const all = [...every(s, council(s))].map(x => x[0]), calls = all[(seed * 7 + s.turn * 3) % all.length], n = play(s, { calls, sub:null }), r = { ...story(s, n), then:'' };
      if (r.key === 'theirs') { const g = n.events.find(e => e.t === 'goal'), from = n.end.opp[g.i], below = q => q % 4 === from % 4 && q < from, k = n.end.pos.findIndex(below);
        assert.ok(!s.pos.some(below) || s.opp[s.k] !== from, 'he shot past somebody who had been there');
        if (k < 0) { none++; assert.equal(r.why, 'nobody'); assert.equal(tell(T, r), 'They score.'); }
        else { late++; assert.equal(r.why, 'late'); assert.match(tell(T, r), /^They score\. He shoots before .+ gets there\.$/); assert.match(tell(TR, r), /varmadan/); assert.equal(tell(T, r, true), 'They scored.'); assert.match(T.why[r.why](name(r.p)), /^He shot before .+ got there\.$/); } }
      if (r.key === 'therun' && r.arrow) { runs++; assert.match(tell(T, r), /runs along arrow [AB]/); }
      s = n; } }
  assert.ok(late > 5 && none > 5 && runs > 5, [late, none, runs].join());
});
await scene('R4: what a won match says is true for every way to win it', async () => {
  for (const id of matches) { const w = STEPS.find(s => s.id === id).win; for (const l of ['en','tr']) assert.doesNotMatch(w[l], /ran all day|somewhere else|copied|not seen the ball|You came closer|You did not|first win|koştular|taklit|göremediler|yaklaştın|galibiyet/); }
  // Where a sentence counts goals or names the start, the match has them.
  for (const id of matches) { const { win } = STEPS.find(s => s.id === id), [us, them] = path.setup({ ...path.fresh(), done:before(id) }, id, { seed:1 }).goals; if (/ahead at the start|A goal down/.test(win.en)) assert.ok(them > us, id); }
});
await scene('R4: the talk shows who starts the next match for certain, and the hearts everybody has', async () => {
  for (const [id, names] of [['m3','Nil and Ela'], ['m5','Ela'], ['n6','Efe, Nil, and Umut']]) for (const lang of ['en','tr']) {
    const done = before(id), p = await coach({ query:'?lang=' + lang, storage:store({ met:MET }, { done, hearts:[2,1,1,2,1], sore:[-1,0,-1,-1,-1], talk:true, wins:2 }) }); if (p.click('go'), p.screen() !== 'talk') throw Error('no talk before ' + id);
    if (lang === 'en') assert.equal(p.text('talkMust'), names + ' will start the next match.'); else for (const n of names.match(/Efe|Nil|Umut|Ela/g)) assert.ok(p.text('talkMust').includes(n));
    const faces = [...p.$('talkFaces').children]; assert.ok(faces.length > 1);
    for (const b of faces) { const who = ['Efe','Nil','Umut','Kaan','Ela'].findIndex(n => b.textContent.startsWith(n)), n = [2,1,1,2,1][who]; assert.ok(b.textContent.includes('♥'.repeat(n) + '♡'.repeat(3 - n)), b.textContent); assert.match(b.getAttribute('aria-label'), new RegExp(lang === 'en' ? n + ' of 3 hearts' : '3 kalpten ' + n)); }
  }
});
await scene('who has to make room for those who start for certain is named', async () => {
  for (const lang of ['en','tr']) { const done = before('m5'), p = await coach({ query:'?lang=' + lang, storage:store({ met:MET, lineup:[0,1,3] }, { done, hearts:[2,1,1,2,1], sore:[-1,-1,-1,-1,-1], talk:true, wins:2 }) }); p.click('go'); assert.equal(p.screen(), 'talk');
    assert.match(p.text('talkMust'), /Ela.*Kaan/); p.click('talkSkip'); assert.equal(p.screen(), 'before'); const on = [0,1,2,3,4].filter(i => p.$('pick-' + i)?.getAttribute('aria-pressed') === 'true'); assert.deepEqual(on, [0,1,4], 'and it is he who sits there'); }
  // After a real win the match before is known. Whoever is named is one of those who played it and is not on the page now.
  for (const [was, next] of [['m1','m2'], ['m2','m3']]) { const s = path.setup({ ...path.fresh(), done:before(was) }, was, { seed:1 }), p = await coach({ storage:store({ met:MET, lineup:was === 'm1' ? [] : s.on.slice() }, { done:[...before(next)], sore:[-1,-1,-1,-1,-1], talk:true, wins:1, last:{ id:was, did:[[],[],[],[],[]] } }) }); p.click('go'); assert.equal(p.screen(), 'talk'); const text = p.text('talkMust'), names = ['Efe','Nil','Umut','Kaan','Ela'], on = STEPS.find(x => x.id === next).at.on, out = s.on.filter(i => !on.includes(i)); assert.ok(out.length); const [first, second] = text.split(' next match. '); assert.ok(second, text); for (const i of out) assert.ok(second.includes(names[i]), text); for (const i of on) assert.ok(!second.includes(names[i]), text); }
});
await scene('a sentence that a card has gained is announced once, in one line', async () => {
  for (const lang of ['en','tr']) { const Y = tables[lang], id = 'm3', skip = before('m4').filter(x => x !== '4.1'), want = Y.cardNew.replace('{name}', 'Umut').replace('{text}', Y.cardShield), help = p => { p.click('go'); for (const b of ['talkSkip','meetGo']) if (p.screen() !== 'before' && p.seen(b)) p.click(b); assert.equal(p.screen(), 'before'); return p.text('whoHelp'); };
    const can = p => p.$('pick-2').textContent, open = (storage, d) => coach({ query:'?lang=' + lang, storage }), sum = { hearts:[1,1,1,1,1], sore:[-1,-1,-1,-1,-1] };
    const p = await open(store({ met:MET }, { ...sum, done:before(id) })); assert.ok(!help(p).includes(Y.cardShield)); const old = can(p); assert.ok(p.save().met.includes('less-shield'));
    const late = { ...sum, done:skip, passed:['4.1'] }, q = await open(store({ met:p.save().met }, late)); assert.equal(help(q), want); assert.notEqual(can(q), old); { const x = [0,1,2,3,4].find(i => q.$('pick-' + i)?.getAttribute('aria-pressed') === 'true' && !STEPS.find(s => s.id === 'm4').must?.includes(i)); q.click('pick-' + x); q.click('pick-' + x); } if ([0,1,2,3,4].filter(i => q.$('pick-' + i)?.getAttribute('aria-pressed') === 'true').length === 3) assert.equal(q.text('whoHelp'), want, 'also after a choice');
    const r = await open(store({ met:q.save().met }, late)); assert.ok(!help(r).includes(Y.cardShield), 'once'); const n = await open(store({ met:MET }, late)); assert.ok(!help(n).includes(Y.cardShield), 'a save that never saw the other card'); const done = before('m4'), l = await open(store({ met:p.save().met }, { ...sum, done })); assert.ok(STEPS.some(s => s.teaches === 'shield' && done.includes(s.id))); assert.ok(!help(l).includes(Y.cardShield), 'the lesson has told it'); const far = await open(store({ met:p.save().met }, { ...sum, hearts:[1,1,2,1,1], done })); assert.equal(help(far), Y.cardNew.replace('{name}', 'Umut').replace('{text}', Y.cardFar), 'the second heart'); }
});
await scene('a complaint about a match names the match, so that it is not said of the drill just played', async () => {
  let n = 0; for (const [i, list] of path.SAYS.entries()) for (const x of list) if (['ignored','bench'].includes(x[0])) { n++; assert.match(x[1].en, /match we won/, i + ' ' + x[1].en); assert.match(x[1].tr, /[Kk]azandığımız maç/, i + ' ' + x[1].tr); assert.ok(x[1].en.length <= 120 && x[1].tr.length <= 120); } assert.equal(n, 20);
});
await scene('from which row each of them shoots, and that Efe does not pass up there, is said before the first match', async () => {
  const st = STEPS.find(s => s.id === '1.6'); assert.ok(STEPS.indexOf(st) < STEPS.findIndex(s => s.id === m1)); assert.match(st.line.en, /Efe shoots from row 3, the others only from row 4/); assert.match(st.line.tr, /Efe 3\. sıradan.*ötekiler ancak 4\. sıradan/); assert.match(st.win.en, /from row 3 on Efe shoots, but does not pass/); assert.match(st.win.tr, /Efe 3\. sırada ve ileride şut çeker, pas vermez/);
  assert.match(tables.en.hi4, /pass only where a team-mate is within two steps/); assert.match(tables.en.can4, /passes only/);
});
await scene('R4: a moment from a won match is an extra below the way on; from a match not won it comes first', async () => {
  for (const won of [false, true]) {
    const state = path.setup({ ...path.fresh(), done:before(m1) }, m1, { seed:1 }), p = await coach({ storage:store({ met:MET, moment:{ uid:'m', step:m1, state, plays:2, aim:'score', turn:1 } }, { done:won ? [...before(m1), m1] : before(m1) }) });
    assert.ok(p.seen('momentGo')); assert.equal([...p.$('waiting').children].includes(p.$('momentGo')), !won); assert.equal([...p.$('extra').children].includes(p.$('momentGo')), won); assert.equal(p.$('momentGo').classList.contains('moment'), !won); assert.equal(/put right/.test(p.text('momentGo')), !won);
  }
});
await scene('R4: a solved moment says what is different now and leads on', async () => {
  let after = 0;
  for (const lang of ['en','tr']) for (const done of [false, true]) {
    let p; for (let i = 0; i < 20 && !p?.seen('moment'); i++) { p = await coach({ storage:at(m1, { met:MET }), query:'?lang=' + lang }); enter(p); lose(p); }
    const { step } = p.save().moment; if (done) { const d = doc(p.storage); d.p.done.push(step); d.p.hearts = [2,2,2,2,2]; p.storage.set(KEY, JSON.stringify(d)); p = await coach({ storage:p.storage, query:'?lang=' + lang }); p.click('momentGo'); } else p.click('next');
    win(p); assert.match(p.text('report'), lang === 'en' ? /^In the match .* This time/ : /^Maçta .* Bu sefer/); if (p.seen('gift')) p.click('gift-' + path.people(p.save().p)[0]);
    if (done) { after++; assert.ok(p.text('next').startsWith(lang === 'en' ? 'Next: ' : 'Sıradaki: '), p.text('next')); assert.ok(p.seen('toPath')); p.click('next'); assert.notEqual(p.screen(), 'path'); }
    else { assert.equal(p.text('next'), tables[lang].playAgain); p.click('next'); through(p); assert.equal(p.pitch().view.kind, 'match'); }
  }
  assert.equal(after, 2);
});
await scene('R4: a moment without a change says so when the match had a bench', async () => {
  const id = matches.find(m => STEPS.find(s => s.id === m).at.bench?.length !== 0 && path.setup({ ...path.fresh(), done:before(m) }, m, { seed:1 }).bench.length), full = path.setup({ ...path.fresh(), done:before(id) }, id, { seed:1 });
  for (const bench of [full.bench, []]) { const state = { ...full, puzzle:true, aim:'score', limit:2, subs:0, bench }, p = await coach({ storage:at(id, { met:MET, moment:{ uid:'m', step:id, state, plays:2, aim:'score', turn:1 } }) }); p.click('momentGo'); assert.equal(p.pitch().view.line, bench.length ? tables.en.momentNoBench : ''); }
});
await scene('R4: the positions of The Bus that need a change open after the drill that teaches it', async () => {
  // Since rules 6 the drill comes before the match with The Bus, and that match opens its positions. Whoever has beaten The Bus before that finds the drill left open behind him, and his positions stay open.
  const n = id => STEPS.findIndex(s => s.id === id), need = MOMENTS.filter(m => m.line.some(x => x.sub)), bus = need.filter(m => m.id.startsWith('bus')).map(m => m.id); assert.deepEqual(bus, ['bus-g','bus-d','bus-f']); assert.ok(n('4.3') < n('m2'));
  assert.ok(!need.some(m => m.id.startsWith('sunday')), 'a position before the drill needs a change');
  const all = STEPS.slice(0, n('m2') + 1).map(s => s.id); for (const done of [all, all.filter(id => id !== '4.3')]) { const p = await coach({ storage:store({ met:MET, found:[] }, { done }) }); p.click('momentsGo'); p.click('findTeam-bus'); for (const id of bus) assert.ok(!p.$('find-' + id).disabled, id); p.click('find-bus-d'); assert.equal(p.screen(), 'play'); }
  const early = await coach({ storage:store({ met:MET, found:[] }, { done:before('m2') }) }); early.click('momentsGo'); early.click('findTeam-bus'); assert.ok(!early.$('find-bus-d') || early.$('find-bus-d').disabled, 'The Bus is open before it is beaten');
});
await scene('R4: Next is one of three buttons on every solved card', async () => {
  const p = await coach({ storage:at('m2', { met:MET }) }); p.click('momentsGo'); p.click('find-sunday-a'); win(p); assert.match(p.text('next'), /^Next/); assert.equal(['next','second','third','toPath'].filter(id => p.seen(id)).length, 3);
});
await scene('R4: a match is offered to be finished when standing still wins it, and the result is that of playing on', async () => {
  const still = s => { let x = s; while (!x.outcome) x = play(x, { calls:holds(x), sub:null }); return x; }, pure = p => { const d = p.save(); return plain([d.p, d.cups, d.days]); }; let conceded = 0, clean = 0, unproven = 0;
  const cases = []; for (const id of [m1, 'm3', 'm5', 'n3']) { let some = 0, let_in = 0; for (let seed = 1; seed < 25 && (some < 3 || !let_in); seed++) { let had = false; let s = path.setup({ ...path.fresh(), done:before(id) }, id, { seed }); const from = s;
    while (!s.outcome && s.limit - s.turn > 1) { s = play(s, choose(s)); if (s.limit - s.turn > 1 && s.goals[0] > s.goals[1] && still(s).outcome === 'won') { const against = still(s).goals[1] > s.goals[1]; if (against ? let_in++ : had || some++ >= 3) { if (against) break; continue; } had = true; const { moves, args, ...now } = s; cases.push({ uid:'e' + seed, slot:'step:' + id, kind:'step', step:id, tries:1, from, moves, now, rev:'a.1', at:1, id, end:still(s) }); if (against) break; } } } }
  assert.ok(cases.length > 6, String(cases.length));
  for (const { id, end, ...run } of cases) {
    const make = async () => { const p = await coach({ storage:at(id, { met:MET, open:{ [run.slot]:run } }) }); p.click('go'); return p; }, a = await make(); for (let i = 0; i < 6000 && a.screen() !== 'early'; i++) await a.frames(1);
    assert.equal(a.screen(), 'early', id); const says = a.text('earlyText').replaceAll('\u00a0', ' '); assert.ok(says.includes(end.goals.join(' : ')), says); if (a.text('earlyTitle') === tables.en.earlyStill) { unproven++; assert.match(says, /If everybody stands still, you win/); } a.click('earlyFinish');
    const b = await make(); while (!b.pitch().state.outcome) b.pitch().play(holds(b.pitch().state));
    assert.equal(a.text('score'), end.goals.join(' : ')); assert.equal(a.text('score'), b.text('score')); assert.equal(a.text('outcome'), b.text('outcome')); assert.equal(pure(a), pure(b)); if (end.goals[1] > run.now.goals[1]) conceded++; if (a.save().cups.includes('clean')) clean++;
  }
  assert.ok(unproven > 2 && clean > 0 && conceded > 0, [unproven, clean, conceded].join());
});
await scene('R4: the pause card offers to finish only while standing still wins', async () => {
  let seen = [0, 0]; for (let seed = 1; seed < 30; seed++) { const p = await coach({ storage:at('m3', { met:MET, seeds:{ m3:seed } }) }); enter(p);
    for (let i = 0; !p.pitch().state.outcome; i++) { const s = p.pitch().state; if (i && s.limit - s.turn > 1) { let x = s; while (!x.outcome) x = play(x, { calls:holds(x), sub:null }); p.pitch().opts.onMenu(); const on = x.outcome === 'won'; if (on) assert.ok(p.seen('finish')); seen[+on]++; if (!on && s.goals[0] > s.goals[1]) assert.ok(!p.seen('finish')); p.click('resume'); if (p.screen() === 'early') p.click('earlyOn'); } p.pitch().move(choose(p.pitch().state)); } }
  assert.ok(seen[0] && seen[1], seen.join());
});
await scene('R4: after "You can finish now" and Play on, a match that is then certainly lost still says so', async () => {
  // A short match begun two goals ahead. Standing still wins with seven plays left; then the orders of somebody careless, until two are left and the match is certainly lost.
  let hit, tried = 0; const verdictOf = s => { const g = path.settled(s); let x = g.next(); while (!x.done) x = g.next(); return x.value; }, still = s => { while (!s.outcome) s = play(s, { calls:holds(s), sub:null }); return s.outcome; };
  for (const id of ['m3']) for (let seed = 1; seed < 200 && !hit; seed++) { const from = { ...path.setup({ ...path.fresh(), done:before(id) }, id, { seed }), limit:8, goals:[2,0] }, s = play(from, choose(from));
    if (s.outcome || s.goals[0] <= s.goals[1] || still(s) !== 'won') continue;
    for (let n = 1; n < 300 && !hit; n++) { let x = s, r = n * 7919; const list = []; while (!x.outcome && x.limit - x.turn > 2) { const all = [...every(x, council(x))], [calls] = all[(r = r * 16807 % 2147483647) % all.length]; list.push(calls); x = play(x, { calls, sub:null }); }
      if (!x.outcome && x.goals[0] <= x.goals[1] && tried++ < 1500 && verdictOf(x) === 'lost') hit = { id, from, s, list }; } }
  assert.ok(hit, 'no such match, tried ' + tried);
  const { moves, args, ...now } = hit.s, run = { uid:'t', slot:'step:' + hit.id, kind:'step', step:hit.id, tries:1, from:hit.from, moves, now, rev:'a.1', at:1 }, p = await coach({ storage:at(hit.id, { met:MET, open:{ [run.slot]:run } }) }); p.click('go');
  const wait = async () => { for (let i = 0; i < 6000 && p.screen() !== 'early'; i++) await p.frames(1); return p.screen(); }; assert.equal(await wait(), 'early'); assert.equal(p.text('earlyTitle'), tables.en.earlyStill); p.click('earlyOn'); assert.equal(p.screen(), 'play'); for (const calls of hit.list) { p.pitch().play(calls); await p.frames(400); } for (let i = 0; i < 6000 && !p.pitch().news; i++) await p.frames(1); assert.equal(p.screen(), 'play'); assert.match(p.pitch().news.text, /no orders win it in|That is not enough\./);
});
// ----- rules 6 on the page -----
await scene('rules 6: what changed is told once to somebody who has played before, never to somebody new, and nothing is lost', async () => {
  const old = at('m4', { met:MET }), a = await coach({ storage:old }), done = plain(a.save()?.p?.done ?? before('m4')); assert.ok(a.seen('changed')); assert.equal(a.text('changedText'), tables.en.rulesNewText); a.click('changedOk'); assert.ok(!a.seen('changed'));
  const b = await coach({ storage:old }); assert.ok(!b.seen('changed'), 'once'); assert.equal(plain(b.save().p.done), done); b.click('go'); assert.notEqual(b.screen(), 'path');
  const ignored = at('m4', { met:MET }), c = await coach({ storage:ignored }); c.click('squadGo'); c.$('squad').querySelector('.back').click(); assert.ok(!c.seen('changed'), 'gone after another page');
  assert.ok((await coach({ storage:at('m4', { met:MET, found:['bus-a','bus-b'] }) })).text('changedText').includes(tables.en.rulesNewFinds), 'a moment that is gone is told');
  const fresh = new Map(), n = await coach({ storage:fresh }); assert.ok(!n.seen('changed')); n.click('go'); win(n); n.click('toPath'); assert.ok(!n.seen('changed'), 'somebody new never reads it'); assert.ok(!(await coach({ storage:fresh })).seen('changed'));
});
await scene('rules 6: before a match stand its real plays and score, and the kinder try says what is kinder', async () => {
  let kinder = 0; for (const l of ['en', 'tr']) for (const { id } of STEPS.filter(s => s.kind === 'match')) for (const tries of [{}, { [id]:1 }]) {
    const p = await coach({ query:'?lang=' + l, storage:store({ met:[...MET, 'rules6'] }, { done:before(id), tries }) }); p.click('go'); const easy = path.easier(p.save().p, id), had = p.screen() === 'before';
    if (had) { assert.equal(p.seen('kinder'), Boolean(easy), id); if (easy) { kinder++; assert.equal(p.text('kinder'), easy.line[l]); } }
    const facts = had ? p.text('kickFacts') : ''; if (had) p.click('kick'); const s = p.pitch().state; if (had) assert.ok(facts.includes(String(s.limit)) && facts.includes(s.goals[1] > s.goals[0] ? tables[l].startDown.replace('{n}', s.goals[1] - s.goals[0]) : s.goals.join(' : ')), `${id}: ${facts}, begins ${s.goals}`);
    p.pitch().opts.onMenu(); assert.ok(p.text('pauseGoal').includes(s.goals.join('-')) && p.text('pauseGoal').includes(String(s.limit)), `${id}: ${p.text('pauseGoal')}`);
  }
  assert.ok(kinder > 5, String(kinder));
});
await scene('rules 6: after a lost match, Play again leads to the kinder try, told before the kick-off and on the pitch', async () => {
  for (const l of ['en', 'tr']) for (const id of STEPS.filter(s => s.kind === 'match').map(s => s.id)) {
    const p = await coach({ query:'?lang=' + l, storage:store({ met:[...MET, 'rules6'] }, { done:before(id) }) }); enter(p); const first = p.pitch(), was = plain([first.state.goals, first.state.limit]); assert.notEqual(first.view.line, STEPS.find(s => s.id === id).kinder.line[l]); lose(p);
    const b = ['next','second','third'].find(x => p.seen(x) && p.text(x) === tables[l].playAgain); assert.ok(b, id); p.click(b); if (p.screen() === 'before') assert.equal(p.text('kinder'), STEPS.find(s => s.id === id).kinder.line[l]); through(p); assert.equal(p.screen(), 'play');
    const s = p.pitch().state, k = STEPS.find(s => s.id === id).kinder; assert.equal(p.pitch().view.line, k.line[l], id); if (k.score) assert.equal(plain([s.goals, s.limit]), plain([k.score, JSON.parse(was)[1]]));
  }
});
// ----- after the review of rules 6 -----
await scene('R6 A8: a match begins with the score and the kick-off its page showed, also when another tab won it meanwhile', async () => {
  for (const id of STEPS.filter(s => s.kind === 'match').map(s => s.id)) {
    const storage = store({ met:[...MET, 'rules6'] }, { done:before(id), tries:{ [id]:1 } }), a = await coach({ storage }); a.click('go'); for (let i = 0; i < 4 && a.screen() !== 'before'; i++) through1(a); assert.equal(a.screen(), 'before'); const facts = a.text('kickFacts'), kind = path.STEPS.find(s => s.id === id).kinder;
    const d = JSON.parse(storage.get(KEY)); d.p.done.push(id); storage.set(KEY, JSON.stringify(d));      // the other tab
    a.click('kick'); const s = a.pitch().state; assert.equal(a.screen(), 'play'); if (kind.score) assert.deepEqual(s.goals, kind.score, id + ': ' + facts); else assert.ok(kind.opens.includes(s.args.seed), id); assert.equal(a.pitch().view.line, kind.line.en);
  }
});
await scene('R6 A9 A10: no sentence before or after a match tells a score it did not have, and 5.2 says nothing about one way to do it', async () => {
  const score = /goal down|goal ahead|goal behind|turned it around|bir gol geri|bir gol önde|geriden|çevirdin/i, goal = /still score|scored|gol atıyorsun|gol attın/i;
  for (const st of STEPS.filter(s => s.kind === 'match')) for (const l of ['en','tr']) { for (const x of [st.line[l], st.win[l]]) assert.ok(!score.test(x), st.id + ': ' + x); if (st.at.score[0] || st.kinder.score?.[0]) assert.ok(!goal.test(st.win[l]), st.id + ': can be won without a goal, ' + st.win[l]); }
  // Every way to solve 5.2: the ball never comes down the left while somebody of ours stands there.
  const s = path.setup(path.fresh(), '5.2'), yes = x => council(x).map(o => Object.fromEntries(Object.entries(o).filter(([, r]) => !r.cause))), after = x => every(x, yes(x)).map(([calls]) => play(x, { calls:calls.slice(), sub:null }));
  const ways = [...after(s)].filter(n => !n.outcome).flatMap(n => [...after(n)]).filter(n => n.outcome === 'won'); assert.ok(ways.length > 1); assert.ok(ways.some(n => n.opp[n.k] % 4 !== 0));
  for (const l of ['en','tr']) assert.ok(!/left|soldan|Umut/i.test(STEPS.find(s => s.id === '5.2').win[l]), 'the card says where the ball came down');
});
await scene('R6 A11: a moment saved under other rules is not offered, and a heart already earned stays', async () => {
  const from = path.setup({ ...path.fresh(), done:before('m4') }, 'm4', { seed:1 }), state = { ...from, rules:RULES - 1 }, m = { uid:'mold', step:'m4', aim:'score', turn:0, plays:3, state };
  const p = await coach({ storage:store({ met:[...MET, 'rules6'], moment:m }, { done:before('m4'), tries:{ m4:1 } }) }); assert.equal(p.screen(), 'path'); assert.ok(!p.seen('momentGo'), 'offered: ' + p.text('momentGo')); assert.ok(!p.save()?.moment);
  const q = await coach({ storage:store({ met:[...MET, 'rules6'], moment:{ ...m, state:from } }, { done:before('m4'), tries:{ m4:1 } }) }); assert.ok(q.seen('momentGo'), 'one of these rules is offered');
  const o = await coach({ storage:store({ met:[...MET, 'rules6'], owed:[m] }, { done:before('m4'), tries:{ m4:1 } }) }); assert.ok(o.seen('giftGo'), 'the heart of a solved one stays');
});
await scene('R6: a match started again while behind counts as a try not won, one that is level does not', async () => {
  for (const [id, more] of [['m1', 0], ['m3', 1]]) {
    const storage = store({ met:[...MET, 'rules6'] }, { done:before(id) }), p = await coach({ storage }); enter(p); p.pitch().play(p.pitch().state.on.map(() => 'hold')); const s = p.pitch().state, behind = s.goals[0] < s.goals[1]; assert.equal(behind, Boolean(more), id);
    p.pitch().opts.onMenu(); p.click('restart'); p.click('restart'); assert.equal(p.save().p.tries[id] ?? 0, more, id); if (more) { assert.equal(p.screen(), 'before'); assert.ok(p.seen('kinder')); }
  }
});
await scene('R6: the notice names the two new lessons and leads to each that is open', async () => {
  for (const l of ['en','tr']) { const p = await coach({ query:'?lang=' + l, storage:at('n4', { met:MET }) }); assert.ok(p.seen('changed')); for (const id of ['4.3','5.2']) assert.ok(p.text('changedText').includes(path.STEPS.find(s => s.id === id).title[l]), id);
    assert.equal(p.$('changedTo').children.length, 2); p.$('changedTo').children[1].click(); through(p); assert.equal(p.screen(), 'play'); assert.equal(p.pitch().state.step, '5.2'); }
  const early = await coach({ storage:at('2.2', { met:MET }) }); assert.equal(early.$('changedTo').children.length, 0, 'on the path they come by themselves');
});
await scene("rules 6: today's match shows its own title and score", async () => {
  for (const [l, day] of [['en', '2026-12-30'], ['tr', '2026-12-31']]) { const own = path.daily(day), p = await coach({ query:'?lang=' + l, storage:store({ met:[...MET, 'rules6'] }, { done:[...before('m4'), 'm4'] }), day:day + 'T10:00:00Z' });
    assert.ok(p.text('dailyFrom').endsWith(' · ' + own.title[l]), p.text('dailyFrom')); p.click('daily'); const s = p.pitch().state; assert.ok(own.title[l].includes(s.goals.join('-')), own.title[l] + ' ' + s.goals); p.pitch().opts.onMenu(); assert.equal(p.text('pauseGoal'), own.title[l]); }
});
// ----- round 5: what a reload, a second tab or an event that comes late can break -----
// A solved moment of a match, saved the way this version keeps it. `old`: the way it was kept before `owed`.
const solvedMoment = (id, uid = 'mo') => ({ uid, step:id, solved:true, plays:2, aim:'score', turn:3, state:path.setup({ ...path.fresh(), done:before(id) }, id, { seed:1 }) });
// The button on the path that asks who gets a heart: it had no button of its own before.
const giftId = p => p.$('giftGo') ? 'giftGo' : 'momentGo', asks = p => p.seen(giftId(p)) && /Choose who gets|gitsin/.test(p.text(giftId(p)));
// A match of `id` lost by standing still, until it offers a moment. Every kick-off may be another one.
async function lostWith(storage) { for (let i = 0; i < 30; i++) { const p = await coach({ storage }); enter(p); lose(p); for (let n = 0; n < 4000 && p.text('next') === tables.en.looking; n++) await p.frames(1); if (p.seen('moment')) return p; } throw Error('no moment in 30 matches'); }
await scene('R5 S1: a puzzle solved in one tab stays solved when the other tab writes over the last write', async () => {
  const id = STEPS.find(s => s.kind === 'puzzle' && answer(path.setup({ ...path.fresh(), done:before(s.id) }, s.id, { seed:1 })).length > 1).id;
  for (const more of [false, true]) {
    const shared = at(id, { met:MET }), a = await coach({ storage:shared }); enter(a); const A = a.pitch(), plays = answer(A.state); for (const m of plays.slice(0, -1)) A.move(m);
    const other = second(shared), b = await coach({ storage:other }); b.click('go'); const B = b.pitch(), was = shared.get(KEY);
    globalThis.document = a.doc; A.move(plays.at(-1)); assert.equal(a.text('outcome'), 'Solved');
    globalThis.document = b.doc; other.stale = was; if (more) B.opts.onEvent('order', { k:0, id:0, order:'hold', cause:'greedy' }); else B.play(holds(B.state)); assert.ok(!doc(shared).p.done.includes(id), 'the second write has gone over the first');
    await pause(900); assert.ok(doc(shared).p.done.includes(id), 'solved, as the first tab says'); assert.equal(doc(shared).open[slotOf(id)], undefined);
    const c = await coach({ storage:shared }); assert.ok(c.save().p.done.includes(id));
  }
});
await scene('R5 S1: two tabs that end the same try count it once', async () => {
  const shared = at(m1, { met:MET }), a = await coach({ storage:shared }); enter(a); const A = a.pitch(); while (A.state.limit - A.state.turn > 1) A.play(holds(A.state));
  const other = second(shared), b = await coach({ storage:other }); b.click('go'); const B = b.pitch(), was = shared.get(KEY);
  globalThis.document = a.doc; A.play(holds(A.state)); globalThis.document = b.doc; other.stale = was; B.play(holds(B.state));
  await pause(900); assert.equal(doc(shared).p.tries[m1], 1);
});
await scene('R5 A8 S7: what is refused in one tab counts in the match the other tab wins', async () => {
  let won = 0; for (let i = 0; i < 40 && won < 2; i++) for (const last of [false, true]) {      // last: refused while only the last play was left
    const shared = at(m1, { met:MET }), a = await coach({ storage:shared }); enter(a); const A = a.pitch(); A.move(choose(A.state)); if (last) while (A.state.limit - A.state.turn > 1) A.move(choose(A.state));
    const b = await coach({ storage:shared }); b.click('go'); const B = b.pitch();
    globalThis.document = a.doc; A.opts.onEvent('order', { k:0, id:0, order:'pass1', cause:'greedy' });
    globalThis.document = b.doc; while (!B.state.outcome) B.move(choose(B.state)); assert.ok(!doc(shared).cups.includes('agree')); if (B.state.outcome === 'won') { won++; assert.ok(doc(shared).p.last.did[0].includes('greedy')); }
  }
  assert.ok(won);
});
await scene('R5: a refusal before the first play is kept over a reload, until that match is over', async () => {
  let seen = 0; for (let i = 0; i < 25 && !seen; i++) {
    const storage = at(m1, { met:MET }), a = await coach({ storage }); enter(a); a.pitch().opts.onEvent('order', { k:0, id:0, order:'pass1', cause:'greedy' });
    assert.equal(a.save().open[slotOf(m1)], undefined, 'nothing has been played, so no match is in progress');
    const b = await coach({ storage }); assert.equal(b.text('goWord'), 'Continue'); enter(b); win(b); if (b.pitch().state.outcome !== 'won') continue;
    seen++; assert.ok(!b.save().cups.includes('agree'), 'he said no'); assert.ok(b.save().p.last.did[0].includes('greedy')); assert.deepEqual(b.save().no, {});
  }
  assert.ok(seen); const day = '2027-01-02', storage = at(CHAPTERS[4].steps[0], { met:MET }), p = await coach({ storage }); p.click('daily'); p.pitch().opts.onEvent('order', { k:0, id:0, order:'pass1', cause:'greedy' });
  const q = await coach({ storage }); q.click('daily'); q.pitch().move(choose(q.pitch().state)); assert.deepEqual(q.save().open['daily:' + day].no, ['0.greedy']);
});
await scene('R5 A1: a heart nobody got yet survives a reload and a later match, and the next match has its own moment', async () => {
  const [, , m3] = matches, storage = at(m1, { met:MET }), p = await lostWith(storage); p.click('next'); win(p); assert.ok(p.seen('gift'));
  const a = await coach({ storage }); assert.ok(asks(a)); 
  for (let i = 0; i < 30 && !doc(storage).p.done.includes(m1); i++) { const b = await coach({ storage }); enter(b); win(b); }
  assert.ok(doc(storage).p.done.includes(m1)); const c = await coach({ storage }); assert.ok(asks(c), 'still there after the match was won');
  const d = doc(storage); d.p = { ...d.p, done:before(m2), talk:false }; d.moment = null; d.open = {}; storage.set(KEY, JSON.stringify(d));
  const e = await lostWith(storage); assert.equal(e.save().moment.step, m2); assert.equal(e.save().owed.length, 1);
  const f = await coach({ storage }); assert.ok(asks(f)); assert.ok(f.seen('momentGo')); const was = f.save().p.hearts[0]; f.click(giftId(f)); f.click('gift-0'); assert.equal(f.save().p.hearts[0], was + 1); assert.deepEqual(f.save().owed, []); assert.equal(f.save().moment.step, m2);
  const g = await coach({ storage }); assert.ok(!asks(g)); assert.ok(g.seen('momentGo')); void m3;
});
await scene('R5 A1: a save that was already stuck gives its heart and offers moments again', async () => {
  const storage = store({ met:MET, moment:solvedMoment(m1) }, { done:before(m2), hearts:[1,1,1,1,1], wins:1 }), p = await coach({ storage }); assert.ok(asks(p));
  p.click(giftId(p)); p.click('gift-0'); assert.equal(p.save().p.hearts[0], 2); assert.deepEqual(p.save().p.eased, [m1]);
  const q = await lostWith(storage); assert.equal(q.save().moment.step, m2);
});
await scene('R5 A5 S5: who has three hearts cannot be picked; when all have three the page says so and closes it', async () => {
  for (const lang of ['en','tr']) {
    const storage = store({ met:MET, moment:solvedMoment(m1) }, { done:before(matches[4]), hearts:[3,1,1,1,1], wins:1 }), p = await coach({ storage, query:'?lang=' + lang }); p.click(giftId(p)); assert.ok(p.$('gift-0').disabled); assert.ok(!p.$('gift-1').disabled); assert.match(p.$('gift-0').attrs['aria-label'], /3/);
    // Another tab gives the second one hearts while this card is open: the reward is not used up.
    const d = doc(storage); d.p.hearts[1] = 3; storage.set(KEY, JSON.stringify(d)); p.click('gift-1'); assert.ok(p.seen('gift')); assert.ok(p.$('gift-1').disabled); assert.equal(p.save().owed.length, 1);
    p.click('gift-2'); assert.equal(p.save().p.hearts[2], 2); assert.deepEqual(p.save().owed, []);
    const full = store({ met:MET, moment:solvedMoment(m1) }, { done:before(matches[4]), hearts:[3,3,3,3,3], wins:1 }), q = await coach({ storage:full, query:'?lang=' + lang }); q.click(giftId(q)); assert.ok(!q.seen('gift')); assert.equal(q.text('report'), tables[lang].momentFull); assert.ok(q.seen('next')); assert.deepEqual(q.save().owed, []);
  }
});
await scene('R5 A6 S4: the third won day brings its trophy however long ago the first two were, and an old first result stays', async () => {
  const all = Array.from({ length:62 }, (_, i) => new Date(Date.UTC(2026, 11, 30) + i * 864e5).toISOString().slice(0, 10)), marks = Array(8).fill('miss');
  const lost = { goals:[0,1], outcome:'lost', marks }, days = {}; let storage = at(CHAPTERS[4].steps[0], { met:MET });
  // Two won days by hand, then results day after day as the page writes them.
  const d0 = doc(storage); for (const day of all.slice(0, 60)) days[day] = { ...lost }; days[all[0]] = { goals:[2,1], outcome:'won', marks }; days[all[1]] = { goals:[1,0], outcome:'won', marks }; d0.days = days; storage.set(KEY, JSON.stringify(d0));
  let p; for (const day of all.slice(60)) { p = await coach({ storage, day:day + 'T12:00:00Z' }); p.click('daily'); if (day !== all.at(-1)) lose(p); }
  for (let i = 0; i < 30 && p.pitch().state.outcome !== 'won'; i++) { if (p.pitch().state.outcome) { p.click('next'); } while (!p.pitch().state.outcome) p.pitch().move(i ? randomly(p.pitch().state) : choose(p.pitch().state)); }
  assert.equal(p.pitch().state.outcome, 'won'); assert.ok(p.save().cups.includes('days')); assert.deepEqual(Object.keys(p.save().days), all); assert.deepEqual(p.save().days[all[0]].goals, [2,1]);
  const q = await coach({ storage, query:'?daily=' + all[0], day:all.at(-1) + 'T12:00:00Z' }); q.click('dailyOld'); lose(q); assert.deepEqual(q.save().days[all[0]].goals, [2,1], 'played again it is not replaced');
});
await scene('R5 A7 S6: a daily link opens the match of its day for everybody, played before or not', async () => {
  const link = { query:'?daily=2026-12-30', day:'2027-01-01T09:00:00Z' }, game = p => plain([p.pitch().state.team, p.pitch().state.seed]), fresh = await coach({ ...link, storage:store() }); fresh.click('dailyOld'); const want = game(fresh);
  const storage = store(); let p = await coach({ ...link, storage }); p.click('dailyOld'); lose(p); const first = plain(p.save().days['2026-12-30']); p.click('toPath'); assert.ok(!p.seen('dailyOld'), 'played on this visit: the link has done its work');
  p = await coach({ ...link, storage }); assert.ok(p.seen('dailyOld')); assert.ok(p.$('dailyOld').classList.contains('call')); p.click('dailyOld'); assert.equal(game(p), want); while (!p.pitch().state.outcome) p.pitch().move(choose(p.pitch().state));
  const now = p.save().days['2026-12-30']; assert.equal(plain({ goals:now.goals, outcome:now.outcome, marks:now.marks }), first, 'the first result stays');
});
await scene('R5 S3: a reload during the last film does not lose the moment', async () => {
  let same = 0; for (let i = 0; i < 30 && same < 2; i++) {
    const storage = at(m1, { met:MET, seeds:{ [m1]:i + 1 } }), copy = new Map(storage), a = await coach({ storage:copy }); enter(a); lose(a); for (let n = 0; n < 4000 && a.text('next') === tables.en.looking; n++) await a.frames(1); const want = a.save().moment;
    const b = await coach({ storage }); enter(b); b.pitch().film = false; lose(b); 
    const c = await coach({ storage }); for (let n = 0; n < 4000 && c.save().look; n++) await c.frames(1); assert.ok(!c.save().look); assert.equal(plain(c.save().moment?.state), plain(want?.state)); assert.equal(c.seen('momentGo'), Boolean(want)); if (want) same++;
  }
  assert.equal(same, 2);
});
await scene('R5 A9 S9: the first season, saved before it had an order of its own, shows the teams it beat', async () => {
  const { teams } = await import('./sim.js'), { load } = await import('./club.js');
  for (const unlocked of [1, 3, 4, 6]) { const old = { v:1, unlocked, seed:8 }, p = await coach({ storage:new Map([['substitute:club', JSON.stringify(old)]]) }); p.click('squadGo'); const want = load(old).beaten; assert.deepEqual(want, teams.slice(0, unlocked).map(T => T.id)); assert.equal(p.text('oldBeaten').split(',').length, want.length); for (const id of want) assert.ok(p.text('oldBeaten').includes(CHAPTERS.find(c => c.id === id)?.name.en ?? '?'), id); }
});
await scene('R5: a heart given while a match is open is not taken back by that match', async () => {
  const storage = store({ met:MET, moment:solvedMoment(m1) }, { done:before(m2), hearts:[1,1,1,1,1], wins:1 }); let a = null;
  for (let i = 0; i < 40; i++) {
    const copy = new Map(storage); a = await coach({ storage:copy }); enter(a); let s = a.pitch().state; const all = []; while (!s.outcome) { const m = choose(s); all.push(m); s = play(s, m); } if (s.outcome !== 'won') { const d = doc(storage); d.p.tries = { ...d.p.tries, [m2]:i + 1 }; storage.set(KEY, JSON.stringify(d)); continue; }
    const low = path.people(a.save().p).find(x => s.hearts[x] < 2); if (low === undefined) continue; a.pitch().move(all[0]);
    const b = await coach({ storage:copy }); b.click(giftId(b)); b.click('gift-' + low); const c = await coach({ storage:copy }); c.click('go'); for (const m of all.slice(1)) c.pitch().move(m); assert.ok(c.save().p.done.includes(m2)); assert.equal(c.save().p.hearts[low], Math.max(1, Math.min(2, s.hearts[low] + 1))); return;
  }
});

await scene('R5 A4: two who make up while a match is open stay friends when that match is won', async () => {
  const drill = STEPS.find(s => s.kind === 'puzzle' && s.at.sore), next = matches.find(id => before(id).includes(drill.id)); let won = 0;
  for (let i = 0; i < 40 && !won; i++) {
    const done = before(next).filter(id => id !== drill.id), storage = store({ met:MET, seeds:{ [next]:i + 1 } }, { done, passed:[drill.id], tries:{ [drill.id]:3 }, sore:[-1,0,-1,-1,-1] });
    const a = await coach({ storage }); enter(a); const from = a.pitch().state; let s = from; while (!s.outcome) s = play(s, choose(s)); if (s.outcome !== 'won' || s.sore[1] !== 0) continue;
    a.pitch().move(choose(from)); const b = await coach({ storage }); b.click('chapter-' + CHAPTERS.find(c => c.steps.includes(drill.id)).id); b.click('step-' + drill.id); win(b); assert.equal(b.save().p.sore[1], -1);
    const c = await coach({ storage }); c.click('go'); win(c); assert.equal(c.pitch().state.outcome, 'won'); won++; assert.equal(c.save().p.sore[1], -1, 'Nil has forgiven Efe'); assert.ok(!/Efe$/.test(c.text('news')));
  }
  assert.ok(won);
});

await scene('R5 A12 S11: a moment solved another way does not tell of a way nobody played', async () => {
  // Every way to solve the moments with a change of two plays or fewer; the sentence with names only comes with the way it tells.
  const open1 = async (x, lang) => { const p = await coach({ storage:store({ met:MET }, { done:STEPS.map(s => s.id) }), query:'?lang=' + lang }); p.click('momentsGo'); p.click('findTeam-' + CHAPTERS[teamOf(x)].id); p.click('find-' + x.id); return p; };
  for (const x of MOMENTS) for (const lang of ['en','tr']) { const p = await open1(x, lang); for (const l of x.line) p.pitch().move({ calls:l.calls.slice(), sub:l.sub }); assert.equal(p.text('outcome'), tables[lang].solved, x.id); assert.ok(p.text('report').includes(x.win[lang]), x.id); }
  let tried = 0; for (const x of MOMENTS.filter(x => x.plays <= 2)) {
    const s0 = openMoment(x.id), all = []; for (const [calls] of every(s0, council(s0))) { const n = play(s0, { calls, sub:null }); if (n.outcome === 'won') all.push([calls]); else if (!n.outcome) for (const [c2] of every(n, council(n))) if (play(n, { calls:c2, sub:null }).outcome === 'won') { all.push([calls.slice(), c2.slice()]); break; } if (all.length > 12) break; }
    const way = all.find(w => String(w) !== String(x.line.map(l => l.calls))); if (!way) continue; tried++;
    for (const lang of ['en','tr']) { const p = await open1(x, lang); for (const calls of way) p.pitch().play(calls); assert.equal(p.text('outcome'), tables[lang].solved, x.id); assert.ok(!p.text('report').includes(x.win[lang]), x.id + ' ' + p.text('report')); assert.ok([tables[lang].foundGoal, tables[lang].foundBall, tables[lang].foundStop].some(w => p.text('report').includes(w))); }
  }
  assert.ok(tried > 5, String(tried));
  // The case of the reviews: its own way ends with Ela, who came on for Kaan. Here Kaan wins the ball and Umut comes on and shoots. Ela stays on the bench.
  const p = await open1(MOMENTS.find(x => x.id === 'crown-f'), 'en'); for (const calls of [['6','8','hold'], ['2','9','13']]) p.pitch().play(calls); p.pitch().play(['hold','hold','shoot'], [2, 0]);
  assert.equal(p.text('outcome'), 'Solved'); assert.ok(!/Ela/.test(p.text('report')), p.text('report')); assert.match(p.text('scorers') + p.text('report'), /found the goal/);
});

await scene('R5: the recording tells the speed of a play as it was: Quick at the start, and a change from the pause of a match', async () => {
  const one = at(m1, { met:MET }); recorded(one); one.set('substitute:set:pace', 'quick'); const p = await coach({ storage:one }); enter(p); const A = p.pitch(); assert.equal(A.opts.setting('pace'), 'quick'); A.move(choose(A.state));
  A.opts.onMenu(); p.click('optionsPause'); p.$('prefs').querySelectorAll('button').find(b => b.dataset.value === 'calm').click(); assert.equal(A.opts.setting('pace'), 'calm', 'the next play has the new speed'); p.click('resume'); lose(p);
  const all = await sent(p, /"to":"calm"/); assert.match(all, /"pace":"quick"/); assert.match(all, /"name":"pace"[^}]*"from":"quick"[^}]*"to":"calm"/);
});

// ----- the second review of rules 6 (V3.md) -----
await scene('R7 B1: a tab that gives up its old moment leaves the newer one of another tab alone, and its plays too', async () => {
  const puzzle = seed => ({ ...path.setup({ ...path.fresh(), done:before(m1) }, m1, { seed }), puzzle:true, aim:'score', limit:3, subs:0, goals:[0,0] }), A = puzzle(1), B = [2,3,4,5,6,7].map(puzzle).find(x => plain(x.pos) !== plain(A.pos));
  const moment = (uid, state) => ({ uid, step:m1, state, plays:3, aim:'score', turn:1 }), hold = p => p.pitch().play(p.pitch().state.on.map(() => 'hold')), storage = at(m1, { met:MET, moment:moment('A', A) });
  const a = await coach({ storage }); a.click('momentGo'); while (!a.pitch().state.outcome) hold(a); assert.equal(a.screen(), 'end'); assert.equal(a.text('third'), tables.en.momentSkip);
  const d = JSON.parse(storage.get(KEY)); d.moment = moment('B', B); d.over = [...d.over ?? [], 'A']; d.open = {}; storage.set(KEY, JSON.stringify(d));
  const b = await coach({ storage }); b.click('momentGo'); assert.equal(plain(b.pitch().state.pos), plain(B.pos)); hold(b); assert.equal(b.save().open.moment.moves.length, 1);
  globalThis.document = a.doc; a.win.dispatch('storage', { key:KEY }); a.click('third'); const left = JSON.parse(storage.get(KEY)); assert.equal(left.moment?.uid, 'B', 'the moment of the other tab'); assert.equal(left.open.moment?.moves.length, 1, 'and its play');
  // Known good: with nothing newer the old one goes.
  const alone = at(m1, { met:MET, moment:moment('A', A) }), c = await coach({ storage:alone }); c.click('momentGo'); while (!c.pitch().state.outcome) hold(c); c.click('third'); assert.equal(JSON.parse(alone.get(KEY)).moment, null);
});
await scene('R7 B8: a portrait touched after another tab had the talk leads on, and nothing breaks', async () => {
  const storage = store({ met:MET }, { done:before(m2), hearts:[1,1,1,1,1], talk:true, wins:1 }), a = await coach({ storage }); a.click('go'); assert.equal(a.screen(), 'talk'); assert.ok(a.$('talk-1'), 'two to choose from');
  const b = await coach({ storage }); b.click('go'); b.click('talkGo'); assert.equal(b.save().p.talk, false); globalThis.document = a.doc; a.win.dispatch('storage', { key:KEY });
  a.click('talk-1'); assert.notEqual(a.screen(), 'talk'); assert.ok(['before','play'].includes(a.screen()), a.screen());
});
await scene('R7 B9: the button of today starts the match it names, also after midnight', async () => {
  for (const query of ['', '?daily=2027-01-02']) {
    const storage = store({ met:MET }, { done:STEPS.map(s => s.id) }), p = await coach({ storage, query, day:'2027-01-02T23:59:00Z' }), named = p.text('dailyFrom'); assert.ok(named.includes(path.daily('2027-01-02').title.en), named);
    p.clock.date += 120000; p.click('daily'); assert.equal(p.screen(), 'play'); const want = path.daily('2027-01-02').args; assert.equal(p.pitch().state.team, want.team); assert.deepEqual(p.pitch().state.goals, want.score);
    p.pitch().play(p.pitch().state.on.map(() => 'hold')); assert.ok(p.save().open['daily:2027-01-02'], Object.keys(p.save().open).join());
  }
});
await scene('R7 B2: a link to a day that is not in the calendar opens nothing, and three such wins are no trophy', async () => {
  for (const [day, bad] of [['2027-03-04','2027-02-29'], ['2027-03-01','2027-02-31'], ['2027-05-02','2027-04-31']]) {
    const storage = store({ met:MET }, { done:STEPS.map(s => s.id) }), p = await coach({ storage, query:'?daily=' + bad, day:day + 'T10:00:00Z' }); assert.ok(!p.seen('dailyOld'), p.text('dailyOld')); p.click('daily'); assert.deepEqual(p.pitch().state.pos, v3.start(path.daily(day).args).pos);
  }
  const r = { goals:[1,0], outcome:'won' }, p = await coach({ storage:store({ met:MET, days:{ '2027-02-29':r, '2027-03-01':r } }, { done:STEPS.map(s => s.id) }), day:'2027-03-02T10:00:00Z' }); p.click('daily'); p.pitch().play(p.pitch().state.on.map(() => 'hold')); assert.deepEqual(Object.keys(p.save().days), ['2027-03-01'], 'a win on a day that never was does not count');
});
await scene('a daily in progress whose day is no day is dropped, and its win reaches no prototype; one with a day goes on', async () => {
  const day = '2027-01-02', open = storage => coach({ storage, day:day + 'T10:00:00Z' }), begun = async () => { const storage = at(CHAPTERS[4].steps[0], { met:MET }), p = await open(storage); p.click('daily'); p.pitch().move(choose(p.pitch().state)); return [storage, p]; };
  const good = await begun(), was = plain(good[1].pitch().state), q = await open(good[0]); q.click('daily'); assert.equal(plain(q.pitch().state), was, 'the match goes on where it was');
  for (const bad of ['__proto__','constructor','2027-02-31','2027-01-01','x',7,null,undefined,{ toString:null }]) {      // 2027-01-01 is a day, but not the one this run was begun for
    const what = JSON.stringify(bad);
    const [storage] = await begun(), d = JSON.parse(storage.get(KEY)); d.open['daily:' + day].day = bad; storage.set(KEY, JSON.stringify(d));
    try {
      const p = await open(storage); p.click('daily'); const turn = p.pitch().state.turn;
      for (let i = 0; i < 25 && win(p).outcome !== 'won'; i++) p.click('next');
      assert.equal(p.pitch().state.outcome, 'won'); for (const o of [Object.prototype, Object]) assert.ok(!Object.hasOwn(o, 'won'), `${what}: written on ${o === Object ? 'Object' : 'Object.prototype'}`);
      assert.equal(turn, 0, `${what}: a new match`); assert.deepEqual(Object.keys(p.save().days), [day]); assert.deepEqual(p.save().won, [day]);
    } finally { delete Object.prototype.won; delete Object.won; }
  }
});
await scene('the notice of the new rules calls no lesson new that the old rules had, and says why fewer moments count as solved', async () => {
  for (const l of ['en','tr']) { const p = await coach({ query:'?lang=' + l, storage:at('n4', { met:MET, found:['bus-a','bus-b','foxes-a'] }) }), said = p.text('changedText'), new_ = { en:/lessons are new|some moments are new/i, tr:/ders yeni:|anlar yeni/i }[l];
    assert.ok(!new_.test(said), said); assert.match(said, { en:/Ten moments were replaced.*trophies stay/, tr:/On an değişti.*Kupaların duruyor/ }[l]); }
});
await scene('three lines of news leave room for every button of the end card on a small phone', async () => {
  // Measured in a browser at 320x640 and 360x640. Here only that the rules for it stand.
  const css = fs.readFileSync(new URL('./coach.css', import.meta.url), 'utf8').match(/@media \(max-height:700px\)\{#endScene.*/)[0]; assert.match(css, /#news:has\(li:nth-child\(3\)\) li\{padding-block:4px/); assert.match(css, /:has\(~#news li:nth-child\(3\)\):has\(~#endButtons>\.over:not\(\[hidden\]\)\)\{min-height:72px/);
});

if (failed.length) { console.error(`coach: ${failed.length} of ${ran} scenes failed\n` + failed.join('\n')); process.exitCode = 1; }
else console.log(`coach: ${ran} scenes passed in ${(Number(process.hrtime.bigint() - from) / 1e9).toFixed(1)} s`);
// The same page with the real touch.js. A process of its own, because the stand-in for touch.js is chosen when it loads.
const { spawnSync } = await import('node:child_process'), { fileURLToPath } = await import('node:url');
if (!only && spawnSync(process.execPath, [fileURLToPath(new URL('joined-check.mjs', import.meta.url))], { stdio:'inherit' }).status) process.exitCode = 1;

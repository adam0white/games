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
const scene = async (name, run) => { ran++; try { await run(); } catch (e) { failed.push(name + ': ' + String(e.stack).split('\n').slice(0, 9).join('\n   ')); } };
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
  p.click('go'); const before = p.pitch().state; lose(p);
  assert.equal(p.text('next'), 'Back one play'); assert.ok(!p.seen('third'));
  p.click('next'); assert.equal(p.screen(), 'play'); assert.equal(p.pitch().state.turn, before.limit - 1);
  assert.equal(p.save().open['step:' + first].moves.length, before.limit - 1);
  lose(p); assert.equal(path.failed(p.save().p, first), 2); assert.equal(p.text('third'), 'Show a hint');
  p.click('second'); assert.ok(p.pitch().hints.includes(1)); lose(p);
  assert.equal(p.text('third'), 'Go on without it'); p.click('third');
  assert.equal(p.screen(), 'path'); assert.ok(p.save().p.passed.includes(first)); assert.equal(p.text('goWhere').includes('2 of'), true);
  const text = await sent(p, /"skipped"/); for (const want of [/"hint"/, /"level":1/, /"skipped"/, /"back":true/]) assert.match(text, want);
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
  p.click('talkGo'); assert.equal(p.save().p.sore[1], -1); p.click('talkGo'); assert.equal(p.screen(), 'before'); assert.ok(!/ngry/.test(p.text('five')));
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
  assert.equal(p.screen(), 'meet'); assert.match(p.text('meetTitle'), /Nil joins the team/); assert.match(p.text('meetSay'), /Efe and I are not talking/); p.click('meetGo'); assert.equal(p.screen(), 'play');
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
    const p = await coach({ query:'?daily', day:`2026-12-${27 + i % 5}T10:00:00Z` }); p.click('daily'); const from = p.pitch().state;
    if (i % 2) lose(p); else while (!p.pitch().state.outcome) p.pitch().move(choose(p.pitch().state));
    const s = p.pitch().state; if (s.outcome === 'won') { assert.ok(!/^Play/.test(p.text('report'))); continue; }
    const text = p.text('report'), goals = []; let was = from; for (const [n, m] of s.moves.entries()) { const x = play(was, m); if (x.goals[1] > was.goals[1]) goals.push({ n:n + 1, had:was.side }); was = x; }
    if (goals.length) { against++; const g = goals.at(-1); assert.ok(text.includes(`They scored in play ${g.n}.`) || text.includes(`Play ${g.n}: They score`), text); } else { without++; const open = /^Play (\d+): \w+ could shoot/.exec(text); if (open) { let b = from; for (const m of s.moves.slice(0, open[1] - 1)) b = play(b, m); const m = s.moves[open[1] - 1], x = m.sub ? swap(b, m.sub) : b; assert.ok(play(x, { calls:m.calls.map((c, k) => k === x.k ? 'shoot' : c), sub:null }).goals[0] > b.goals[0], 'the shot was a goal'); } assert.ok(/could shoot|never an open shot/.test(text), text); }
    const lostAt = /^Play (\d+):.*They scored in play (\d+)\./.exec(text); if (lostAt) { const all = [from]; for (const m of s.moves) all.push(play(all.at(-1), m)); const [, a, b] = lostAt.map(Number); assert.equal(all[a - 1].side, 0, 'we had the ball before play ' + a); for (let k = a; k < b; k++) assert.equal(all[k].side, 1, 'and they had it from then to the goal'); }
    assert.ok(text.endsWith(tables.en.turnTip));
  }
  assert.ok(against, 'no goal against in any of them');
});
await scene('the daily: shut with its date until December 26, open from December 27, the same for everyone', async () => {
  const ready = () => at(CHAPTERS[2].steps[0]);
  const p = await coach({ storage:ready(), day:'2026-12-26T23:00:00Z' }); p.$('daily').click(); assert.equal(p.went(), ''); assert.equal(p.screen(), 'path'); assert.equal(p.text('dailyFrom'), 'Starts on December 27'); assert.equal(p.$('daily').getAttribute('aria-disabled'), 'true');
  const l = await coach({ query:'?daily&lang=tr', day:'2026-12-23T12:00:00Z' }); l.$('daily').click(); assert.equal(l.went(), ''); assert.equal(l.screen(), 'path'); assert.match(l.text('dailyFrom'), /27 Aralık/); assert.ok(!l.$('daily').classList.contains('call'));
  const a = await coach({ storage:ready(), day:'2026-12-27T00:01:00Z' }); a.click('daily'); assert.equal(a.screen(), 'play'); const s = plain(a.pitch().state);
  const b = await coach({ query:'?daily&src=friend', day:'2026-12-27T20:00:00Z' }); assert.equal(b.screen(), 'path', 'the notice is seen first'); b.click('daily'); assert.equal(plain(b.pitch().state), s);
  win(b); assert.equal(b.screen(), 'end'); assert.ok(b.seen('share')); assert.ok(b.$('tomorrow').children.length);
  const d = b.save().days['2026-12-27'], goals = plain(d.goals);
  let shared = ''; navigator.clipboard = { writeText:async x => { shared = x; } }; b.click('share'); await new Promise(r => setTimeout(r, 5));
  assert.match(shared, /Dec 27/); assert.ok(shared.includes(d.goals.join('-'))); assert.match(shared, /\/substitute\/\?daily=2026-12-27&src=friend$/); assert.ok(!/Efe|Nil|Umut|Kaan|Ela/.test(shared));
  b.click('next'); lose(b); assert.equal(plain(b.save().days['2026-12-27'].goals), goals, 'the first result stays');
  const c = await coach({ storage:store(), day:'2026-12-27T00:01:00Z' }); c.click('daily'); assert.equal(c.screen(), 'path'); assert.match(c.text('dailyNote'), /opens after/); assert.equal(c.text('dailyFrom'), 'After ' + CHAPTERS[1].name.en);
});
await scene('a daily begun before midnight belongs to its day', async () => {
  const own = new Map(); recorded(own); const p = await coach({ query:'?daily', storage:own, day:'2026-12-28T23:59:00Z' }); p.click('daily'); p.clock.date += 120000; win(p);
  assert.ok(p.save().days['2026-12-28']); assert.equal(p.save().days['2026-12-29'], undefined);
  const text = await sent(p, /"outcome"/); assert.match(text, /"mode":"daily"/); assert.match(text, /"step":"2026-12-28"/);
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
    bad('path'); p.click('squadGo'); bad('squad'); p.$('squad').querySelector('.back').click(); p.click('howGo'); bad('how'); assert.equal(p.$('rules').children.length, 6); p.$('how').querySelector('.back').click(); p.click('options'); bad('settings'); p.$('settings').querySelector('.back').click();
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
    const storage = counting(at(id, { met:MET })), p = await coach({ storage }); enter(p); if (end === winMatch) { win(p, 1); if (p.pitch().state.outcome) continue; }
    const s = p.pitch().state; if (s.puzzle || end === winMatch) storage.log.length = 0;
    if (end === win) for (const m of answer(s)) p.pitch().move(m); else if (end === winMatch) p.pitch().move(choose(s)); else while (!p.pitch().state.outcome) { storage.log.length = 0; p.pitch().play(holds(p.pitch().state)); }
    const plays = end === win ? p.pitch().state.moves.length : 1; assert.equal(storage.log.length, plays + (storage.log.length > plays && p.save().moment ? 1 : 0), id);      // a moment found at once is a write of its own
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
  const b = await coach({ storage:shared }); b.click('momentGo'); const to = [0,1,2,3,4].find(i => i !== who); b.click('gift-' + to); assert.equal(doc(shared).p.hearts[to], 2); assert.equal(doc(shared).p.hearts[who], 1);
  globalThis.document = a.doc; mine.full = false; a.$('talk').querySelector('.back').click(); a.click('squadGo'); await pause(900);
  assert.equal(doc(shared).p.hearts[to], 2, 'the heart of the other tab'); assert.equal(doc(shared).p.hearts[who], 2, 'and the one of this tab'); assert.equal(doc(shared).p.talk, false); assert.ok(!a.seen('warning'), 'the warning goes when it is saved');
});
await scene('S8: a solved moment asks for its heart after a reload too', async () => {
  let p; const storage = at(m1, { met:MET }); for (let i = 0; i < 20 && !p?.seen('moment'); i++) { p = await coach({ storage }); enter(p); lose(p); }
  p.click('next'); win(p); assert.ok(p.seen('gift')); assert.equal(p.save().moment.solved, true);
  const q = await coach({ storage }); assert.match(q.text('momentGo'), /Choose who gets/); q.click('momentGo'); assert.ok(q.seen('gift')); const who = path.people(q.save().p)[0], was = q.save().p.hearts[who]; q.click('gift-' + who); assert.equal(q.save().p.hearts[who], was + 1); assert.equal(q.save().moment, null);
  const r = await coach({ storage }); assert.ok(!r.seen('momentGo'));
});
await scene('S9: the unfinished match of yesterday can be finished today, and a link leads to its own day', async () => {
  const storage = at(CHAPTERS[2].steps[0], { met:MET }), p = await coach({ storage, day:'2026-12-28T20:00:00Z' }); p.click('daily'); p.pitch().move(choose(p.pitch().state)); const was = plain(p.pitch().state);
  const q = await coach({ storage, day:'2026-12-29T09:00:00Z' }); assert.ok(q.seen('dailyOld')); assert.match(q.text('dailyOld'), /Finish the match of Dec 28/); q.click('dailyOld'); assert.equal(plain(q.pitch().state), was); lose(q);
  assert.ok(q.save().days['2026-12-28']); assert.equal(q.save().days['2026-12-29'], undefined); q.click('next'); assert.equal(q.pitch().state.seed, 20261228, 'played again it is the same day');
  q.pitch().opts.onMenu(); q.click('leave'); const n = await coach({ storage:store(), query:'?daily=2026-12-27', day:'2026-12-29T09:00:00Z' }); assert.match(n.text('dailyOld'), /Play the match of Dec 27/); n.click('dailyOld'); assert.equal(n.pitch().state.seed, 20261227);
  for (const bad of ['2026-12-30','2026-12-20','x','']) { const x = await coach({ query:'?daily=' + bad, day:'2026-12-29T09:00:00Z' }); assert.ok(!x.seen('dailyOld'), bad); x.click('daily'); assert.equal(x.pitch().state.seed, 20261229, bad); }
});
await scene('S10: a run of other rules begins again with a word about it and costs nothing; the same position goes on', async () => {
  const make = async change => { const storage = at(m1, { met:MET }), p = await coach({ storage }); enter(p); p.pitch().move(choose(p.pitch().state)); p.pitch().move(choose(p.pitch().state)); const was = plain(p.pitch().state), d = doc(storage); change(d.open[slotOf(m1)]); storage.set(KEY, JSON.stringify(d)); const q = await coach({ storage }); q.click('go'); return { q, was }; };
  for (const change of [r => { r.from.rules = 1; r.now.pos = r.now.pos.map(x => (x + 1) % 20); }, r => { r.now.goals = [3, 0]; }, r => { delete r.now; r.from.rules = 1; }, r => { r.moves[1] = { calls:null }; }]) {
    const { q } = await make(change); assert.equal(q.screen(), 'play'); assert.equal(q.pitch().state.turn, 0); assert.match(q.text('warning'), /The rules changed/); assert.equal(path.failed(q.save().p, m1), 0); assert.equal(q.save().open[slotOf(m1)], undefined);
  }
  const { q, was } = await make(r => { r.now.rules = 1; }); assert.equal(plain(q.pitch().state), was); assert.ok(!q.seen('warning'));
  // The daily and a moment too.
  const storage = at(CHAPTERS[2].steps[0], { met:MET }), a = await coach({ storage }); a.click('daily'); a.pitch().move(choose(a.pitch().state)); const d = doc(storage); Object.values(d.open)[0].now.goals = [9, 9]; storage.set(KEY, JSON.stringify(d)); const b = await coach({ storage }); b.click('daily'); assert.equal(b.pitch().state.turn, 0); assert.match(b.text('warning'), /The rules changed/);
  const state = { ...path.setup({ ...path.fresh(), done:before(m1) }, m1, { seed:1 }), rules:1 }, e = await coach({ storage:at(m1, { met:MET, moment:{ uid:'m', step:m1, state, plays:2, aim:'score', turn:1 } }) }); e.click('momentGo'); assert.equal(e.screen(), 'path'); assert.match(e.text('dailyNote'), /no longer works/); assert.equal(e.save().moment, null);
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
  for (let seed = 1; seed < 40; seed++) { const from = path.setup({ ...path.fresh(), done:before(id) }, id, { seed }); let s = from; for (let n = 0; n < 40 && !s.outcome; n++) { s = play(s, want === 'lost' ? { calls:holds(s), sub:null } : choose(s)); if (!s.outcome && s.limit - s.turn === 2 && decided(s) === want) { const { moves, args, ...now } = s; return { uid:'c' + seed, slot:slotOf(id), kind:'step', step:id, tries:1, from, moves, now, rev:'z.1', at:Date.UTC(2027, 0, 2) }; } } }
  return null;
}
if (path.settled) await scene('a match that can no longer be won says so once: play on, try again, or stop with its moment', async () => {
  const run = certain(m1, 'lost'); assert.ok(run, 'no such match found'); const ready = async () => { const p = await coach({ storage:at(m1, { met:MET, open:{ [run.slot]:run } }) }); p.click('go'); for (let i = 0; i < 3000 && p.screen() !== 'early'; i++) await p.frames(1); assert.equal(p.screen(), 'early'); return p; };
  const p = await ready(); assert.equal(p.text('earlyTitle'), 'You can no longer win'); assert.match(p.text('earlyText'), /^2 plays left/); p.click('earlyOn'); assert.equal(p.screen(), 'play'); assert.equal(p.pitch().state.turn, run.moves.length); assert.ok(p.save().open[run.slot]);
  p.pitch().opts.onMenu(); assert.ok(p.seen('finish')); p.click('resume'); await p.frames(20); assert.equal(p.screen(), 'play', 'it is said once'); p.pitch().play(holds(p.pitch().state)); await p.frames(20); assert.equal(p.screen(), 'play', 'it is said once'); p.pitch().play(holds(p.pitch().state)); assert.equal(p.screen(), 'end');
  const q = await ready(); q.click('earlyAgain'); through(q); assert.equal(q.screen(), 'play'); assert.equal(q.pitch().state.turn, 0); assert.equal(path.failed(q.save().p, m1), 1);
  const r = await ready(); for (let i = 0; i < 3000 && !r.$('earlyMoment').shut && r.$('earlyMoment').disabled; i++) await r.frames(1); assert.ok(r.seen('earlyMoment'), 'no moment offered'); { r.click('earlyMoment'); assert.equal(r.screen(), 'play'); assert.equal(r.pitch().view.title, 'Your moment'); assert.equal(path.failed(r.save().p, m1), 1); assert.equal(r.save().open[run.slot], undefined); }
  // Not over a player who is giving orders, and not during a film.
  const w = await coach({ storage:at(m1, { met:MET, open:{ [run.slot]:run } }) }); w.click('go'); w.pitch().busy = true; await w.frames(400); assert.equal(w.screen(), 'play'); w.pitch().sel = 0; w.pitch().busy = false; await w.frames(5); assert.equal(w.screen(), 'play');
});
if (path.settled) await scene('a match that is safely won can be finished at once, with everything a win brings', async () => {
  const run = certain(m1, 'won'); assert.ok(run, 'no such match found'); const p = await coach({ storage:at(m1, { met:MET, open:{ [run.slot]:run } }) }); p.click('go'); for (let i = 0; i < 6000 && p.screen() !== 'early'; i++) await p.frames(1);
  assert.equal(p.text('earlyTitle'), tables.en.earlyWon); assert.ok(!p.seen('earlyAgain')); assert.ok(!p.seen('earlyMoment')); p.click('earlyFinish'); assert.equal(p.screen(), 'end'); assert.equal(p.text('outcome'), 'You won'); assert.match(p.text('report'), /^You ended it with 2 plays left\./); assert.ok(p.save().p.done.includes(m1)); assert.equal(p.save().p.wins, 1); assert.ok(!p.save().cups.includes('clean'), 'they could still have scored'); assert.deepEqual(p.save().open, {});
});
await scene('your moment after a win: no button moves, and a heart is only promised when it can be given', async () => {
  // Wins with a goal against, by seed, until one has a position to offer; the page then plays only its last play.
  let p = null; for (let seed = 1; seed < 400 && !p; seed++) {
    const from = path.setup({ ...path.fresh(), done:before(m1) }, m1, { seed }); let s = from, last = null, move; while (!s.outcome) { last = s; move = seed % 2 && s.turn < 2 ? { calls:holds(s), sub:null } : choose(s); s = play(s, move); }
    if (s.outcome !== 'won') continue; const g = path.searchMoment(s); let x = g.next(); while (!x.done) x = g.next(); if (!x.value) continue;
    const { moves, args, ...now } = last, run = { uid:'w' + seed, slot:slotOf(m1), kind:'step', step:m1, tries:1, from, moves, now, rev:'z.1', at:Date.UTC(2027, 0, 2) };
    p = await coach({ storage:at(m1, { met:MET, open:{ [run.slot]:run } }) }); p.click('go'); p.pitch().move(move); assert.equal(p.text('outcome'), 'You won'); for (let n = 0; n < 4000 && p.$('third').disabled; n++) await p.frames(1);
  }
  assert.ok(p?.seen('third') && !p.$('third').disabled, 'no won match offered a moment');
  const m = p.save().moment, d = p.save().p, pays = path.people(d).some(i => path.easeWith(d, m.step, i).hearts[i] > d.hearts[i]); assert.match(p.text('next'), /^Next/); assert.match(p.text('third'), /^Your moment.*(scored from play \d)/); assert.equal(/♥/.test(p.text('third')), pays); assert.ok(!p.seen('moment'));
  p.click('third'); assert.equal(p.pitch().view.title, 'Your moment'); win(p); assert.equal(p.seen('gift'), pays); if (!pays) { assert.equal(p.save().moment, null); assert.ok(p.seen('next')); }
});
await scene('a talk says what is different now', async () => {
  const p = await coach({ storage:store({ met:MET }, { done:before(matches[2]), hearts:[2,2,1,2,2], sore:[-1,-1,-1,-1,-1], talk:true, wins:2 }) }); p.click('go'); assert.equal(p.screen(), 'talk'); p.click('talkGo'); assert.match(p.text('talkGives'), /Umut will go past halfway now/);
  const q = await coach({ storage:store({ met:MET }, { done:before(matches[2]), hearts:[1,2,2,2,2], sore:[-1,-1,-1,-1,-1], talk:true, wins:2 }) }); q.click('go'); q.click('talkGo'); assert.match(q.text('talkGives'), /insist one more time when Efe says no/);
});
await scene('the path says what a chapter is made of and which ones are closed', async () => {
  const p = await coach(), c = CHAPTERS[0], n = c.steps.filter(id => STEPS.find(s => s.id === id).kind === 'puzzle').length; assert.match(p.text('chapter-' + c.id), new RegExp(`${n} drills · 1 match`)); assert.match(p.$('chapter-' + CHAPTERS[2].id).getAttribute('aria-label'), /not open yet/); assert.ok(p.$('chapter-' + CHAPTERS[2].id).querySelector('.closed'));
});
await scene('?auto=1 ends won, and saves and sends nothing', async () => {
  const p = await coach({ query:'?auto=1' }); for (let i = 0; i < 400 && !p.doc.body.dataset.auto; i++) await p.frames();
  assert.equal(p.doc.body.dataset.auto, 'won'); assert.equal(p.storage.get(KEY), undefined); assert.equal(p.sent.length, 0);
});
if (failed.length) { console.error(`coach: ${failed.length} of ${ran} scenes failed\n` + failed.join('\n')); process.exitCode = 1; }
else console.log(`coach: ${ran} scenes passed in ${(Number(process.hrtime.bigint() - from) / 1e9).toFixed(1)} s`);
// The same page with the real touch.js. A process of its own, because the stand-in for touch.js is chosen when it loads.
const { spawnSync } = await import('node:child_process'), { fileURLToPath } = await import('node:url');
if (spawnSync(process.execPath, [fileURLToPath(new URL('joined-check.mjs', import.meta.url))], { stdio:'inherit' }).status) process.exitCode = 1;

// Runs version 3's page (coach.js, save.js, coach-words.js with the real path.js and v3.js) in Node, scene by scene, on a
// stand-in browser and a stand-in pitch (coach-stub.mjs). No layout and no touches on the pitch: touch.js is not checked here.
// Alone: node experiments/substitute/coach-check.mjs      The first season's page: page-check.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { coach, KEY } from './coach-stub.mjs';
import { council, play, swap } from './v3.js';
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
function enter(p, id = 'go') { p.click(id); if (p.screen() === 'before') p.click('kick'); assert.equal(p.screen(), 'play'); }
function winMatch(p) { for (let i = 0; i < 25; i++) { win(p); if (p.pitch().state.outcome === 'won') return; for (const b of ['second','next']) if (!p.$(b).shut && p.text(b) === tables.en.playAgain) { p.click(b); break; } if (p.screen() === 'before') p.click('kick'); } throw Error('no win in 25 matches'); }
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
  if (p.screen() === 'before') p.click('kick');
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
  const storage = at(m2), b = await coach({ storage }), B = b.pitch; b.click('go'); assert.equal(b.screen(), 'before');
  const a = await coach({ storage }); enter(a); const A = a.pitch(); A.move(choose(A.state)); const was = plain(A.state);
  globalThis.document = b.doc; b.click('kick'); assert.equal(plain(B().state), was);
  // Both kicked off before either of them saved.
  const two = at(m2), c = await coach({ storage:two }); enter(c); const C = c.pitch(), d = await coach({ storage:two }); enter(d); const D = d.pitch(); D.move(choose(D.state));
  globalThis.document = c.doc; C.play(C.state.on.map(() => 'hold')); assert.equal(plain(C.state), plain(D.state)); assert.equal(JSON.parse(two.get(KEY)).open['step:' + m2].moves.length, 1);
});
await scene('a tab that is told of a change shows it at once', async () => {
  const p = await coach({ storage:at(m1) }); enter(p); p.pitch().move(choose(p.pitch().state));
  const d = p.save(), r = d.open['step:' + m1], next = play(p.pitch().state, choose(p.pitch().state)); r.moves = next.moves; r.rev++;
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
  for (let i = 0; i < 12 && !offered; i++) { lose(p); offered = p.seen('moment'); if (!offered) { p.click('next'); if (p.screen() === 'before') p.click('kick'); } }
  assert.ok(offered, 'twelve matches of only Hold gave no moment');
  assert.match(await sent(p, /"offered":true/), /"offered":true/); assert.match(p.text('momentText'), /^Play \d+\./); assert.equal(p.text('next'), 'Solve it');
  recorded(p.storage); const q = await coach({ storage:p.storage }); assert.ok(q.seen('momentGo'), 'it waits on the path');
  q.click('momentGo'); assert.equal(q.pitch().view.title, 'Your moment'); win(q);
  assert.equal(q.pitch().state.outcome, 'won'); assert.ok(q.seen('gift'));
  const who = path.people(q.save().p)[0], hearts = () => path.setup(q.save().p, m1, { seed:1 }).hearts[who], was = hearts();
  q.click('gift-' + who); assert.equal(hearts(), was + 1); assert.equal(q.save().moment, null); assert.ok(q.save().cups.includes('moment'));
  assert.ok(!q.seen('gift'));
  const text = await sent(q, /"given"/); for (const want of [/"mode":"moment"/, /"solved":true/, new RegExp(`"given":${who}`)]) assert.match(text, want);
});
await scene('before a match: who starts, who has to, and a full team says so', async () => {
  const st = STEPS.find(s => s.choose > 0 && path.people({ ...path.fresh(), done:before(s.id) }).length > 3);
  const p = await coach({ storage:at(st.id) });
  p.click('go'); assert.equal(p.screen(), 'before'); assert.ok(p.seen('who'));
  const here = path.people(p.save()?.p ?? { ...path.fresh(), done:before(st.id) }), on = here.filter(i => p.$('pick-' + i).getAttribute('aria-pressed') === 'true'), out = here.find(i => !on.includes(i));
  assert.equal(on.length, 3);
  for (const m of st.must ?? []) { assert.ok(on.includes(m)); p.click('pick-' + m); assert.match(p.text('whoHelp'), /has to start/); }
  p.click('pick-' + out); assert.match(p.text('whoHelp'), /Three are in/);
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
  let q = p; while (STEPS.find(s => s.id === q.save().p.done.at(-1)).id !== before(m2).at(-1)) { q.click('next'); if (q.screen() === 'before') break; win(q); }
  if (q.screen() !== 'before') q.click('next');
  assert.equal(q.screen(), 'before'); assert.ok(q.seen('talk'));
  q.click('talk-0'); assert.match(q.text('talkHelp'), /You talked to/); assert.equal((path.talks(q.save().p) ?? []).length, 0); assert.match(await sent(p, /"talk"/), /"talk"/);
});
await scene('the daily: the first season until December 26, version 3 from December 27, the same for everyone', async () => {
  const ready = () => at(CHAPTERS[2].steps[0]);
  const p = await coach({ storage:ready(), day:'2026-12-26T23:00:00Z' }); p.click('daily'); assert.match(p.went(), /classic\.html/); assert.equal(p.screen(), 'path');
  const a = await coach({ storage:ready(), day:'2026-12-27T00:01:00Z' }); a.click('daily'); assert.equal(a.screen(), 'play'); const s = plain(a.pitch().state);
  const b = await coach({ query:'?daily&src=friend', day:'2026-12-27T20:00:00Z' }); assert.equal(b.screen(), 'path', 'the notice is seen first'); b.click('daily'); assert.equal(plain(b.pitch().state), s);
  win(b); assert.equal(b.screen(), 'end'); assert.ok(b.seen('share')); assert.ok(b.$('tomorrow').children.length);
  const d = b.save().days['2026-12-27'], goals = plain(d.goals);
  let shared = ''; navigator.clipboard = { writeText:async x => { shared = x; } }; b.click('share'); await new Promise(r => setTimeout(r, 5));
  assert.match(shared, /Dec 27/); assert.ok(shared.includes(d.goals.join('-'))); assert.match(shared, /\/substitute\/\?daily&src=friend$/); assert.ok(!/Efe|Nil|Umut|Kaan|Ela/.test(shared));
  b.click('next'); lose(b); assert.equal(plain(b.save().days['2026-12-27'].goals), goals, 'the first result stays');
  const c = await coach({ storage:store(), day:'2026-12-27T00:01:00Z' }); c.click('daily'); assert.equal(c.screen(), 'path'); assert.match(c.text('dailyNote'), /opens after/);
});
await scene('a daily begun before midnight belongs to its day', async () => {
  const own = new Map(); recorded(own); const p = await coach({ query:'?daily', storage:own, day:'2026-12-28T23:59:00Z' }); p.click('daily'); p.clock.date += 120000; win(p);
  assert.ok(p.save().days['2026-12-28']); assert.equal(p.save().days['2026-12-29'], undefined);
  const text = await sent(p, /"outcome"/); assert.match(text, /"mode":"daily"/); assert.match(text, /"step":"2026-12-28"/);
});
await scene('the first season: its save is read and never written', async () => {
  const text = JSON.stringify({ v:1, beaten:['sunday','bus'], stars:['bus'], cups:['cupClean'], solved:[1], open:{ season:{ moves:[[]] } } }), storage = new Map([['substitute:club', text]]);
  const p = await coach({ storage }); assert.ok(p.seen('oldOpen')); p.click('squadGo');
  assert.match(p.text('oldBeaten'), new RegExp(CHAPTERS.find(c => c.team === 'bus' || c.id === 'bus' || c.team === 1)?.name.en ?? 'Bus')); assert.equal(p.text('oldCups'), tables.en.cupClean);
  p.click('oldOpen'); assert.match(p.went(), /classic\.html/);
  p.$('squad').querySelector('.back').click(); p.click('go'); win(p); assert.equal(storage.get('substitute:club'), text);
  const q = await coach(); assert.ok(!q.seen('oldOpen')); q.click('squadGo'); assert.ok(!q.seen('oldRoom')); assert.match(q.$('classic').attrs.href ?? q.$('classic').href, /classic\.html/);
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
  p.click('go'); p.pitch().opts.onMenu(); p.click('restart'); p.click('restart'); if (p.screen() === 'before') p.click('kick');
  assert.equal(p.screen(), 'play'); assert.equal(p.pitch().state.turn, 0);
});
await scene('the record: step, try, asked and done, refused touches, holds; nothing when switched off', async () => {
  const send = () => store().set('hf-lab-send-localhost', '1'), p = await coach({ storage:send() }); p.click('go');
  p.pitch().opts.onEvent('refused', { k:0, order:'3', code:'far' }); p.pitch().opts.onEvent('read', { order:'3' }); win(p);
  const text = await sent(p, /"outcome"/);
  for (const want of [new RegExp(`"step":"${first}"`), /"try":1/, /"calls":\[/, /"acts":\[/, /"code":"far"/, /"read"/, /"outcome":"won"/, /"rules":3/]) assert.match(text, want);
  const storage = send(); storage.set('hf-lab-recording-off', '1'); const q = await coach({ storage }); q.click('go'); win(q); await new Promise(r => setTimeout(r, 100)); assert.equal(q.sent.length, 0);
});
await scene('every page in both languages has all its words', async () => {
  for (const l of ['en','tr']) {
    const storage = at(m2); storage.set('substitute:club', JSON.stringify({ v:1, beaten:['sunday'], cups:['cupBack'] }));
    const p = await coach({ query:'?lang=' + l, storage }), bad = where => { const text = p.$(where).textContent; for (const k of Object.keys(tables.en)) if (/[A-Z_\d]/.test(k)) assert.ok(!text.includes(k), `${l} ${where}: ${k}`); assert.ok(!/undefined|NaN|\{\w+\}|\[object/.test(text), `${l} ${where}: ${text}`); };
    bad('path'); p.click('squadGo'); bad('squad'); p.$('squad').querySelector('.back').click(); p.click('howGo'); bad('how'); assert.equal(p.$('rules').children.length, 5); p.$('how').querySelector('.back').click(); p.click('options'); bad('settings'); p.$('settings').querySelector('.back').click();
    for (const c of CHAPTERS.slice(0, 6)) { p.click('chapter-' + c.id); bad('chapter'); p.$('chapter').querySelector('.back').click(); }
    p.click('go'); if (p.screen() === 'before') { bad('before'); p.click('kick'); } p.pitch().opts.onMenu(); bad('pause'); p.click('resume'); lose(p); bad('end');
  }
});
await scene('the six chapters from the first press to the last, only by the button on top', async () => {
  const p = await coach(), last = CHAPTERS[5].steps.at(-1), seen = [];
  p.click('go');
  for (let i = 0; i < 30 && !p.save()?.p.done.includes(last); i++) {
    if (p.screen() === 'before') p.click('kick');
    seen.push(p.pitch().view.title);
    p.pitch().state.puzzle ? win(p) : winMatch(p);
    if (p.save().p.done.includes(last)) assert.match(p.text('news'), /Once more is open/);
    p.click('next');
  }
  assert.ok(p.save().p.done.includes(last), 'stopped after ' + seen.at(-1)); assert.equal(seen.length, new Set(before(CHAPTERS[6].steps[0])).size);
  assert.deepEqual([...path.people(p.save().p)].sort(), [0,1,2,3,4]);
  const q = await coach({ storage:p.storage }); assert.ok(q.seen('chapters')); q.click('chapter-again'); assert.equal(q.$('steps').children.length, 12); q.click('step-' + CHAPTERS[6].steps[0]); assert.equal(q.screen(), 'play');
});
await scene('a finished path: the button still leads somewhere, every trophy page reads', async () => {
  const p = await coach({ storage:store({}, { done:STEPS.map(s => s.id) }) }); assert.equal(p.text('goTitle'), tables.en.allDone); p.click('go'); assert.equal(p.screen(), 'chapter'); p.click('step-' + matches.at(-1)); if (p.screen() === 'before') p.click('kick'); assert.equal(p.screen(), 'play');
});
await scene('the words: both languages, no long dash, the old trophies word for word', () => {
  for (const [k, en] of Object.entries(tables.en)) { const tr = tables.tr[k]; assert.ok(en && tr, k); assert.ok(!/[\u2014\u2013]/.test(en + tr), k); assert.deepEqual([...en.matchAll(/\{\w+\}/g)].map(String).sort(), [...tr.matchAll(/\{\w+\}/g)].map(String).sort(), k); if (/^cup[A-Z]/.test(k)) { assert.equal(en, oldTables.en[k]); assert.equal(tr, oldTables.tr[k]); } }
  assert.match(tables.en.rule5, /unless somebody stands in the way\. The one with the ball does A\. If you stand on A, he does B\.$/);
  const html = fs.readFileSync(new URL('index.html', import.meta.url), 'utf8');
  for (const [, k] of html.matchAll(/data-i18n(?:-aria)?="(\w+)"/g)) assert.ok(tables.en[k], 'index.html asks for ' + k);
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

// Runs the real page in Node on a stand-in browser (page-stub.mjs). No layout, no WebGL: how things look is not checked here.
// check.mjs runs it at the end. Alone: node experiments/shadow/page-check.mjs
import assert from 'node:assert/strict';
import { open } from './page-stub.mjs';
import { solve, step } from './sim.js';
import { CHAPTERS } from './rooms.js';
import { pagePath } from './diary.js';
import { PAGES } from './pages.js';
import { tables } from './words.js';
import { fnv1a } from '../kit/seed.js';
import { RULES } from './walk.js';
import { mulberry32 } from '../kit/seed.js';

const failed = [], random = Math.random;
let ran = 0;
async function scene(name, run) {
  ran++; Math.random = mulberry32(ran);      // the walk takes its seed from here
  try { await run(); } catch (error) { failed.push(name + ': ' + error.stack.split('\n').slice(0, 9).join(' ')); }
}
const beat = () => new Promise(r => setTimeout(r, 5));      // the "no way out" search waits for the page to draw
const press = (p, act) => { const b = p.doc.querySelector(`[data-act="${act}"]`); b.focus(); b.click(); };
const path = p => solve(p.room, { ...p.st, last: undefined }).path;
const win = p => { for (const act of path(p)) press(p, act); assert.equal(p.st.out, 'won'); p.win.dispatch('pagehide'); };      // pagehide: the end without the second of waiting
const candle = p => +/\d+/.exec(p.$('movesLeft').textContent)[0];
const onLanding = p => +/\d+/.exec(p.$('landState').textContent)[0];
const litUp = p => p.doc.querySelectorAll('[data-act]').filter(b => b.classList.contains('lit')).map(b => +b.dataset.act);
const kept = (extra = {}) => new Map([['shadow:save', JSON.stringify({ v: 1, ...extra })]]);

for (const lang of ['en', 'tr']) await scene('?auto=1 wins, ' + lang, async () => { const p = await open({ query: '?auto=1&lang=' + lang }); for (let i = 0; i < 2000 && !p.doc.body.dataset.auto; i++) await beat(); assert.equal(p.doc.body.dataset.auto, 'won'); assert.equal(p.save(), null); });

await scene('hint: the first press says where and is free, the second shows the button and costs the star', async () => {
  let p = await open(); p.click('play');
  assert.match(p.$('hint').textContent, /^Hint.*free/);
  p.click('hint');
  assert.ok(p.marked.length && !litUp(p).length); assert.match(p.$('where').textContent, /glowing square/); assert.match(p.$('hint').textContent, /^Show the move.*star/);
  win(p); assert.equal(Object.values(p.save().rooms)[0].p, true);
  p = await open(); p.click('play'); p.click('hint'); p.click('hint');
  assert.deepEqual(litUp(p), [path(p)[0]]); assert.match(p.$('say').textContent, /Shade points/);
  p.click('leave'); p.doc.querySelector('#options .backBtn').click(); assert.equal(litUp(p).length, 1);      // still there after Options
  win(p); assert.equal(Object.values(p.save().rooms)[0].p, false);
});
await scene('hint: a move, Undo and Restart clear it, and the next press says where again', async () => {
  const p = await open(); p.click('play');
  for (const leave of [() => press(p, 4), () => p.click('undo'), () => { press(p, 4); p.click('hint'); p.click('restart'); }]) {
    p.click('hint'); assert.ok(p.marked.length); const said = p.$('say').textContent;
    leave(); assert.deepEqual([p.marked, litUp(p)], [[], []]); assert.notEqual(p.$('say').textContent, said); assert.match(p.$('hint').textContent, /^Hint/);
  }
});
await scene('walk: a cleared room is saved before a door is chosen, and the door brings what it says', async () => {
  const old = { rooms: { x: { s: 2, m: 5, p: true, h: false, k: true } }, days: { '2026-12-22': { s: 1, m: 9 } }, walk: 0, made: 1, stickers: ['moth', 'build'], medals: ['first', 'maker'], draft: 'K..', later: 7 };
  const p = await open({ storage: kept(old) }); p.click('toWalk');
  assert.equal(candle(p), RULES.candle + p.room.best);
  const before = candle(p); press(p, 4); assert.equal(candle(p), before - 1);
  p.click('undo'); assert.equal(candle(p), before - 2); assert.equal(p.st.t, 0);
  win(p); assert.equal(p.screen(), 'landing');
  const { walk, medals, stickers, ...rest } = p.save(); assert.equal(walk, 1); const { walk: _, medals: m, stickers: s, ...was } = old; assert.deepEqual(rest, { v: 1, pages: {}, ...was });      // nothing lost; the diary starts empty
  for (const x of m) assert.ok(medals.includes(x)); for (const x of s) assert.ok(stickers.includes(x));
  const doors = p.$('doorList').children, left = onLanding(p); assert.equal(doors.length, 2);
  const add = +/\+(\d+) candle/.exec(doors[1].textContent)[1], best = +/Shortest way: (\d+)/.exec(doors[1].textContent)[1];
  doors[1].click(); assert.equal(p.screen(), 'game'); assert.equal(candle(p), left + add); assert.equal(path(p).length, best);
});
await scene('walk: the end card tells how far, and whether it is the best', async () => {
  const p = await open({ storage: kept() }); p.click('toWalk'); win(p); p.click('landEnd');
  assert.equal(p.screen(), 'end'); assert.match(p.$('outcome').textContent, /over\. 1 room\./); assert.equal(p.$('report').textContent, 'Your best walk!'); assert.equal(p.$('again').textContent, 'Walk again');
  p.click('again'); assert.equal(p.screen(), 'game');
  for (let i = 0; i < 80 && !p.st.out; i++) press(p, 4);      // the candle burns down
  assert.equal(p.st.out, 'lost'); assert.equal(candle(p), 0); assert.equal(p.$('undo').getAttribute('aria-disabled'), 'true'); p.click('undo'); assert.equal(p.st.out, 'lost');
  p.click('leave'); assert.match(p.$('outcome').textContent, /candle is out\. 0 rooms/); assert.equal(p.$('report').textContent, 'Best walk: 1 room'); assert.equal(p.save().walk, 1);
  p.click('again'); win(p); p.click('landEnd'); assert.equal(p.$('report').textContent, 'Best walk: 1 room');      // as far as before is no new best
});
await scene('walk: a hint burns candle at each step, once', async () => {
  const p = await open(); p.click('toWalk'); const c = candle(p);
  p.click('hint'); assert.equal(candle(p), c - 2); p.click('hint'); assert.equal(candle(p), c - 4); assert.equal(litUp(p).length, 1); p.click('hint'); assert.equal(candle(p), c - 4);
});
await scene('walk: a candle too short is told, and End walk appears', async () => {
  const p = await open(); p.click('toWalk'); assert.ok(p.$('restart').classList.contains('gone'));
  let poor = false;
  for (let i = 0; i < 60 && p.$('restart').classList.contains('gone'); i++) {
    press(p, 4); await beat();
    if (candle(p) === p.room.best && p.$('restart').classList.contains('gone')) { p.click('hint'); poor ||= /We need it/.test(p.$('say').textContent) && candle(p) === p.room.best; }
  }
  assert.ok(poor, 'a hint that leaves too little was not refused'); assert.match(p.$('say').textContent, /too short|No way out/); assert.ok(!p.st.out);
  p.click('restart'); assert.equal(p.screen(), 'end');
});
await scene('walk: Sit together shows at low trust only, costs candle, and shuts no door', async () => {
  for (let go = 0; go < 40; go++) {
    const p = await open(); p.click('toWalk'); win(p); const low = Math.max(1, p.st.bond) < 2;
    assert.equal(p.$('sit').hidden, !low); if (!low) continue;
    const c = onLanding(p), names = () => p.$('doorList').children.map(b => /Door \d+/.exec(b.textContent)[0]), was = names();
    p.click('sit'); assert.equal(onLanding(p), c - RULES.sit); assert.equal(p.$('sit').hidden, true); assert.deepEqual(names(), was); assert.equal(p.doc.activeElement.id, 'landTitle');
    p.$('doorList').children[0].click(); assert.equal(p.st.bond, 2); return;
  }
  assert.fail('no walk came to low trust');
});

// ---- her diary, the new rooms, the label ----
const idOf = text => fnv1a(text).toString(36), solved = { s: 3, m: 9, p: true, h: true, k: true };
const all = () => Object.fromEntries(CHAPTERS.flat().map(t => [idOf(t), solved]));      // the whole house is open
const enter = (p, c, i) => { p.click('toRooms'); p.$('chapters').querySelectorAll('.doors')[c].children[i].click(); };
const withPage = p => { for (const act of pagePath(p.room, p.page)) press(p, act); };
const where = c => CHAPTERS[c].map((t, i) => [idOf(t), i]).filter(([id]) => id in PAGES);
for (const lang of ['en', 'tr']) await scene('diary: she picks a paper up, Undo puts it back, the end card and the diary show it, ' + lang, async () => {
  const words = tables[lang], [[id, i], [, second]] = where(1), p = await open({ query: '?lang=' + lang, storage: kept({ rooms: all() }) });
  enter(p, 1, i); assert.equal(p.page, PAGES[id]); assert.equal(p.$('page').hidden, false); assert.equal(p.$('page').className, '');
  assert.ok(p.$('roomText').textContent.includes(words.pageHere)); p.click('page'); assert.equal(p.$('say').textContent, words.tipPage);
  for (const act of pagePath(p.room, p.page)) { press(p, act); if (p.held) break; }
  assert.equal(p.$('page').className, 'held'); assert.ok(!p.$('roomText').textContent.includes(words.pageHere)); p.click('undo'); assert.ok(!p.held); assert.equal(p.$('page').className, '');
  p.click('restart'); withPage(p); assert.equal(p.st.out, 'won'); assert.equal(p.save()?.pages?.[id], undefined); p.win.dispatch('pagehide');
  assert.deepEqual(p.save().pages, { [id]: 1 }); assert.equal(p.$('pageCard').hidden, false); assert.equal(p.$('pageText').textContent, words.page1[0]); assert.match(p.$('pageTitle').textContent, /1\/3/);
  p.click('pageCard'); assert.equal(p.screen(), 'diary'); assert.deepEqual(p.$('spread').children.map(x => x.textContent), [words.page1[0]]); assert.equal(p.$('spreadRooms').children.length, 2); assert.equal(p.$('spreadArt').textContent, '');
  p.doc.querySelector('#diary .backBtn').click(); assert.equal(p.screen(), 'end');
  p.click('again'); assert.equal(p.page, -1); assert.equal(p.$('page').hidden, true); assert.notEqual(p.$('say').textContent, words.tipPage);      // found once, gone
  win(p); assert.equal(p.$('pageCard').hidden, true); assert.ok(!p.$('starList').textContent.includes(words.pageLeft));
  // The second one found is the second page, whichever room it was in.
  p.click('endMenu'); enter(p, 1, second); withPage(p); p.win.dispatch('pagehide'); assert.equal(p.$('pageText').textContent, words.page1[1]);
});
await scene('diary: a way out without the paper, or lost with it, keeps nothing', async () => {
  const [[id, i]] = where(2), p = await open({ storage: kept({ rooms: all() }) }); enter(p, 2, i); win(p);
  assert.deepEqual(p.save().pages, {}); assert.equal(p.$('pageCard').hidden, true); assert.match(p.$('starList').textContent, /still in this room/);
  p.click('again'); for (const act of pagePath(p.room, PAGES[id])) { press(p, act); if (p.held) break; }
  assert.ok(p.held); while (!p.st.out) press(p, 4);
  p.win.dispatch('pagehide'); if (p.st.out === 'lost') { assert.deepEqual(p.save().pages, {}); assert.equal(p.$('pageCard').hidden, true); }
});
await scene('diary: spreads, rooms to look in, and the last page only when all are found', async () => {
  const ids = Object.keys(PAGES), some = Object.fromEntries(ids.slice(0, -1).map(x => [x, 1]));
  let p = await open({ storage: kept({ rooms: all(), pages: some }) }); p.click('toBook'); assert.match(p.$('toDiary').textContent, /43\/44/);
  p.click('toDiary'); assert.match(p.$('spreadName').textContent, /Attic · 3\/4/); assert.equal(p.$('spreadRooms').children.length, 1);
  p.click('spreadNext'); assert.match(p.$('spreadSay').textContent, /1 more page /); assert.equal(p.$('spread').children.length, 0); p.click('spreadNext');
  assert.equal(p.$('spreadName').textContent, 'The last page');
  p.click('spreadBack'); p.$('spreadRooms').children[0].click(); assert.equal(p.screen(), 'game'); withPage(p); p.win.dispatch('pagehide');
  assert.match(p.$('pageText').textContent, /That was all of them/); assert.ok(p.save().medals.includes('diary')); p.click('pageCard'); assert.equal(p.$('spread').children.length, tables.en.pageEnd.length); assert.equal(p.$('spreadArt').textContent, '🌌');
  for (let c = 7; c >= 0; c--) { p.click('spreadBack'); assert.ok(p.$('spreadArt').textContent); assert.equal(p.$('spread').children.length, tables.en['page' + c].length); }
  p = await open(); p.click('toBook'); p.click('toDiary'); p.click('spreadNext'); assert.equal(p.$('spreadRooms').children.length, 0); assert.match(p.$('spreadSay').textContent, /still shut/);      // a new player
  p.doc.querySelector('#diary .backBtn').click(); assert.equal(p.screen(), 'book');
});
await scene('diary: Shade explains the paper until one is found', async () => {
  const p = await open({ storage: kept({ rooms: all() }) }), [, i] = where(2).find(([, i]) => i > 1); enter(p, 2, i); assert.equal(p.$('say').textContent, tables.en.tipPage);
  const q = await open({ storage: kept({ rooms: all(), pages: { x: 1 } }) }); enter(q, 2, i); assert.notEqual(q.$('say').textContent, tables.en.tipPage); assert.equal(q.$('page').hidden, false);
});
await scene('diary: the child on the paper is told that only she can take it, also in the second room of the game', async () => {
  const p = await open({ storage: kept({ rooms: all() }) }); enter(p, 0, 1); assert.equal(p.$('say').textContent, tables.en.tip1); assert.ok(p.page >= 0);
  const q = [[p.st, []]], done = new Set(); let way;
  while (!way) { const [s, path] = q.shift(); for (let a = 0; a < 4; a++) { const n = step({ ...p.room, limit: 0 }, { ...s, last: undefined }, a), k = n.k + '/' + n.s; if (n.out || n.s === p.page || done.has(k)) continue; done.add(k); if (n.k === p.page) way = [...path, a]; q.push([n, [...path, a]]); } }
  for (const a of way) press(p, a);
  assert.equal(p.st.k, p.page); assert.ok(p.$('say').textContent.endsWith(tables.en.tipPage)); press(p, 4); assert.ok(!p.$('say').textContent.includes(tables.en.tipPage));
});
await scene('Your turn: the first new room has the tip, and she says you waited, the first time only', async () => {
  const rooms = all(); for (const i of [2, 4, 6]) delete rooms[idOf(CHAPTERS[3][i])];
  const p = await open({ storage: kept({ rooms }) }); enter(p, 3, 2); assert.equal(p.$('say').textContent, tables.en.tipTurn); assert.equal(p.look, 3);
  for (const act of path(p)) press(p, act); assert.equal(p.$('say').textContent, tables.en.wonTurn); p.win.dispatch('pagehide');
  p.click('again'); for (const act of path(p)) press(p, act); assert.notEqual(p.$('say').textContent, tables.en.wonTurn);
});
await scene('daily: a word for how hard, on the menu and in the room, and no paper there', async () => {
  for (const [lang, word] of [['en', /· (easy|medium|hard)/], ['tr', /· (kolay|orta|zor)/]]) {
    const p = await open({ query: '?lang=' + lang }); assert.match(p.$('toDaily').textContent, word); p.click('toDaily');
    assert.match(p.$('eyebrow').textContent, word); assert.equal(p.page, -1); assert.equal(p.$('page').hidden, true); assert.ok(p.$('board').style['--skyA']);
  }
});

Math.random = random;
assert.deepEqual(failed, []);
console.log('page: ' + ran + ' scenes passed');

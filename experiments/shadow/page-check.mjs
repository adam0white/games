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
import { RULES, way } from './walk.js';
import { WALK } from './rooms.js';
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
  const { walk, medals, stickers, ...rest } = p.save(); assert.equal(walk, 1); const { walk: _, medals: m, stickers: s, ...was } = old; assert.deepEqual(rest, { v: 1, pages: {}, told: 0, ...was });      // nothing lost; the diary starts empty
  for (const x of m) assert.ok(medals.includes(x)); for (const x of s) assert.ok(stickers.includes(x));
  const doors = p.$('doorList').children, left = onLanding(p); assert.equal(doors.length, 2);
  const add = +/🕯️ \+(\d+)/.exec(doors[1].textContent)[1], best = +/Shortest way: (\d+)/.exec(doors[1].textContent)[1];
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
    if (candle(p) === p.room.best && p.$('restart').classList.contains('gone')) { p.click('hint'); poor ||= /We need that/.test(p.$('say').textContent) && candle(p) === p.room.best; }
  }
  assert.ok(poor, 'a hint that leaves too little was not refused'); assert.match(p.$('say').textContent, /too short|No way out/); assert.ok(!p.st.out);
  p.click('restart'); assert.equal(p.screen(), 'end');
});
// A walk set down between two rooms, so a scene can start with the candle, the trust and the doors it needs.
const run = p => JSON.parse(p.storage.get('shadow:run') || 'null');
const at = more => { const storage = kept({ walk: 3 }); storage.set('shadow:run', JSON.stringify({ v: 1, seed: 5, n: 2, candle: 12, bond: 2, record: 1, sits: 0, used: [0, 1], paid: 0, doors: [4, 6], k: -1, acts: '', hinted: false, undos: 0, ...more })); return storage; };
await scene('walk: Sit together shows what it changes before it is paid, at low trust only, and shuts no door', async () => {
  for (const lang of ['en', 'tr']) {
    const w = tables[lang], p = await open({ query: '?lang=' + lang, storage: at({ bond: 1, doors: [5, 60] }) }); p.click('toWalk'); assert.equal(p.screen(), 'landing'); assert.equal(p.$('sit').hidden, false);
    const doors = () => p.$('doorList').children.map(b => b.textContent), say = (key, n) => w[key].replace('{n}', n), was = doors();      // rooms 6 and 61: 11 then 8, 16 then 12
    assert.ok(was[0].includes(say('doorBest', 11)) && was[0].includes(say('doorSat', 8))); assert.ok(was[1].includes(say('doorBest', 16)) && was[1].includes(say('doorSat', 12)));
    p.click('sit'); assert.equal(onLanding(p), 12 - RULES.sit); assert.equal(p.$('sit').hidden, true); assert.equal(p.doc.activeElement.id, 'landTitle'); assert.equal(p.$('landState').getAttribute('aria-live'), 'polite');
    assert.ok(doors()[0].includes(say('doorBest', 8)) && !doors()[0].includes(w.doorSat.split('{')[0]) && doors()[1].includes(say('doorBest', 12)));
    p.$('doorList').children[0].click(); assert.equal(p.st.bond, 2); assert.equal(path(p).length, 8);
  }
  const p = await open({ storage: at({}) }); p.click('toWalk'); assert.equal(p.$('sit').hidden, true); assert.ok(!p.$('doorList').textContent.includes('sitting'));
});
await scene('walk: a door the candle cannot pay for says so and stays shut; with two of them the walk ends', async () => {
  // Room 5 (8 moves and a moth) and room 121 (17 moves, no moth), far into the walk, so a room brings little.
  let p = await open({ storage: at({ n: 15, candle: 6, doors: [4, 120] }) }); p.click('toWalk');
  let [near, far] = p.$('doorList').children; assert.ok(!near.textContent.includes('too short')); assert.match(far.textContent, /too short/); assert.equal(far.getAttribute('aria-disabled'), 'true');
  far.click(); assert.equal(p.screen(), 'landing'); near.click(); assert.equal(p.screen(), 'game'); await beat(); assert.ok(p.$('restart').classList.contains('gone'));
  p = await open({ storage: at({ n: 15, candle: 2, doors: [159, 120] }) }); p.click('toWalk'); assert.match(p.$('landSay').textContent, /walk ends here/); assert.ok(p.$('landEnd').classList.contains('primary')); assert.equal(p.$('landPick').hidden, true); assert.equal(p.$('landKeep').hidden, true);
  for (const b of p.$('doorList').children) b.click(); assert.equal(p.screen(), 'landing'); p.click('landEnd'); assert.match(p.$('outcome').textContent, /over\. 15 rooms/); assert.equal(run(p), null);
});
await scene('walk: whole walks on the shortest way never enter a room that is lost', async () => {
  let rooms = 0, ends = 0;
  for (let go = 0; go < 3; go++) {
    const p = await open(); p.click('toWalk');
    for (let n = 0; n < 60 && p.screen() !== 'end'; n++) {
      await beat(); assert.ok(p.$('restart').classList.contains('gone'), 'lost on entry'); rooms++;
      const out = way(p.room, p.st, { rules: RULES, candle: candle(p), paid: 0 }).path; assert.ok(out); for (const a of out) press(p, a); p.win.dispatch('pagehide');
      const door = p.$('doorList').children.find(b => b.getAttribute('aria-disabled') !== 'true');
      if (door) door.click(); else if (!p.$('sit').hidden) { p.click('sit'); p.$('doorList').children.find(b => b.getAttribute('aria-disabled') !== 'true').click(); } else { ends++; assert.match(p.$('landSay').textContent, /walk ends here/); p.click('landEnd'); }
    }
  }
  assert.equal(ends, 3); assert.ok(rooms > 20);
});
await scene('walk: closing the page keeps it, in a room and between two rooms, and End walk clears it', async () => {
  const storage = kept(); let p = await open({ storage }); assert.equal(p.$('toWalk').textContent, 'Night walk'); p.click('toWalk');
  const first = p.room.text; press(p, 4); press(p, 4); p.click('undo'); p.click('hint'); const left = candle(p), here = p.st;
  p = await open({ storage }); assert.equal(p.$('toWalk').textContent, 'Night walk · room 1'); p.click('toWalk');
  assert.deepEqual([p.screen(), p.room.text, candle(p), p.st.t, p.st.k, p.st.s], ['game', first, left, here.t, here.k, here.s]); assert.match(p.$('say').textContent, /Each move burns/);
  p.click('undo'); assert.equal(p.st.t, 0); win(p); const doors = p.$('doorList').textContent, state = p.$('landState').textContent;
  p = await open({ storage }); assert.equal(p.$('toWalk').textContent, 'Night walk · room 2'); p.click('toWalk'); assert.deepEqual([p.screen(), p.$('doorList').textContent, p.$('landState').textContent], ['landing', doors, state]);
  p.click('landKeep'); assert.equal(p.screen(), 'menu'); p.click('toWalk'); assert.equal(p.$('landState').textContent, state);
  p.$('doorList').children[0].click(); press(p, 4); const c = candle(p); p.click('leave'); assert.equal(p.$('keepWalk').hidden, false); p.click('keepWalk'); assert.equal(p.screen(), 'menu');
  p.click('toWalk'); assert.equal(candle(p), c); p.click('leave'); p.click('quit'); assert.equal(p.screen(), 'end'); assert.equal(run(p), null); assert.match(p.$('outcome').textContent, /1 room/); p.click('forward'); assert.equal(p.$('toWalk').textContent, 'Night walk');
  p.click('play'); p.click('leave'); assert.equal(p.$('keepWalk').hidden, true);      // only a walk is kept
  p = await open({ storage: at({}) }); p.click('toWalk'); p.click('landEnd'); assert.match(p.$('outcome').textContent, /over\. 2 rooms/); assert.equal(p.$('report').textContent, 'Best walk: 3 rooms');      // ended right after coming back
  p = await open({ storage: at({ used: 'x' }) }); assert.equal(p.$('toWalk').textContent, 'Night walk'); p.click('toWalk'); assert.equal(p.screen(), 'game');      // a broken one: a new walk
});
await scene('walk: the candle burns out, and nothing is left to go on with', async () => {
  const p = await open({ storage: kept() }); p.click('toWalk'); while (!p.st.out) press(p, 4); p.win.dispatch('pagehide'); assert.equal(p.screen(), 'end'); assert.equal(run(p), null);
});
await scene('walk: one unit for the candle, the picture and a number, and words for a screen reader', async () => {
  for (const lang of ['en', 'tr']) {
    const p = await open({ query: '?lang=' + lang, storage: kept() }); p.click('toWalk'); assert.match(p.$('movesLeft').textContent, /^🕯️ \d+$/); assert.match(p.$('say').textContent, /🕯️ 1.*🕯️ 4.*🕯️ 1/); assert.ok(p.$('where').textContent.includes(tables[lang].srCandle.replace('{n}', candle(p))));
    for (const id of ['undoCost', 'hintCost']) assert.match(p.$(id).textContent, /^🕯️ −\d$/);
  }
});
await scene('hint: it costs the star only when there is a star to lose', async () => {
  const id = fnv1a(CHAPTERS[0][1]).toString(36), room = p => p.click('toRooms') || p.$('chapters').querySelectorAll('.doors')[0].children[1].click(), cost = p => p.$('hintCost').textContent;
  let p = await open({ storage: kept({ rooms: { [id]: { s: 2, m: 9, p: false, h: true, k: true } } }) }); room(p); p.click('hint'); assert.equal(cost(p), 'costs the moves star');
  p.click('restart'); for (let i = 0; i < 2; i++) press(p, 4); p.click('hint'); assert.equal(cost(p), '');      // out of reach already
  p = await open({ storage: kept({ rooms: { [id]: { s: 2, m: 2, p: true, h: false, k: true } } }) }); room(p); p.click('hint'); assert.equal(cost(p), ''); p.click('hint'); win(p);
  assert.equal(p.save().rooms[id].p, true); assert.ok(!p.$('starList').textContent.includes('without being shown'));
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
await scene('diary: Shade explains the paper once, then every room has its own words again', async () => {
  const p = await open({ storage: kept({ rooms: all() }) }), [, i] = where(2).find(([, i]) => i > 1); enter(p, 2, i); assert.equal(p.$('say').textContent, tables.en.tipPage);
  const q = await open({ storage: kept({ rooms: all(), pages: { x: 1 } }) }); enter(q, 2, i); assert.notEqual(q.$('say').textContent, tables.en.tipPage); assert.equal(q.$('page').hidden, false);
  assert.equal(p.save().told, 1);      // told once, and kept: a room with its own tip shows that tip, a room without one shows its goal, and the paper still answers
  const again = await open({ storage: kept({ rooms: all(), told: 1 }) }), own = where(4).find(([, i]) => i === 0);
  enter(again, 2, i); assert.notEqual(again.$('say').textContent, tables.en.tipPage); again.click('page'); assert.equal(again.$('say').textContent, tables.en.tipPage);
  if (own) { const r = await open({ storage: kept({ rooms: all(), told: 1 }) }); enter(r, 4, 0); assert.equal(r.$('say').textContent, tables.en.tipGate); }
});
await scene('diary: the child on the paper is told that only she can take it, also in the second room of the game', async () => {
  const rooms = all(); delete rooms[idOf(CHAPTERS[0][1])]; const p = await open({ storage: kept({ rooms }) }); enter(p, 0, 1); assert.equal(p.$('say').textContent, tables.en.tip1); assert.ok(p.page >= 0);
  const q = [[p.st, []]], done = new Set(); let way;
  while (!way) { const [s, path] = q.shift(); for (let a = 0; a < 4; a++) { const n = step({ ...p.room, limit: 0 }, { ...s, last: undefined }, a), k = n.k + '/' + n.s; if (n.out || n.s === p.page || done.has(k)) continue; done.add(k); if (n.k === p.page) way = [...path, a]; q.push([n, [...path, a]]); } }
  for (const a of way) press(p, a);
  assert.equal(p.st.k, p.page); assert.ok(p.$('say').textContent.endsWith(tables.en.tipPage)); press(p, 4); assert.ok(!p.$('say').textContent.includes(tables.en.tipPage));
});
await scene('diary: the end card names a page left behind only when the player knows what a page is', async () => {
  const left = p => p.$('starList').textContent.includes(tables.en.pageLeft), solvedFirst = { [idOf(CHAPTERS[0][0])]: solved };
  let p = await open({ storage: kept({ rooms: solvedFirst }) }); enter(p, 0, 1); assert.ok(p.page >= 0); assert.equal(p.$('say').textContent, tables.en.tip1); win(p); assert.equal(left(p), false);
  p.click('again'); assert.equal(p.$('say').textContent, tables.en.tipPage); win(p); assert.equal(left(p), true);      // back in a room she knows: now Shade explains it
  p = await open({ storage: kept({ rooms: solvedFirst }) }); enter(p, 0, 1); p.click('page'); win(p); assert.equal(left(p), true);      // the player asked
});
await scene('diary: no two buttons share a name', async () => {
  for (const lang of ['en', 'tr']) { const p = await open({ query: '?lang=' + lang, storage: kept({ rooms: all() }) }); p.click('toBook'); p.click('toDiary'); p.click('spreadNext');
    const names = p.$('diary').querySelectorAll('button').map(b => b.getAttribute('aria-label') || b.textContent); assert.equal(new Set(names).size, names.length, names.join()); }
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

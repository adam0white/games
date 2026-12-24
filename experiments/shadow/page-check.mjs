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
  await new Promise(r => setTimeout(r, 5));      // timers the last scene left
  try { await run(); } catch (error) { failed.push(name + ': ' + error.stack.split('\n').slice(0, 9).join(' ')); }
}
const beat = () => new Promise(r => setTimeout(r, 5));      // the "no way out" search waits for the page to draw
const button = (p, act) => p.doc.querySelector(`[data-act="${act}"]`);
const tap = (p, act) => { const b = button(p, act); b.focus(); b.click(); };
const asked = (p, act) => button(p, act).classList.contains('asked');
// A move that is meant: when the page asks first, wait and press again.
const press = (p, act) => { tap(p, act); if (asked(p, act)) { p.clock.now += 600; tap(p, act); } };
// End walk asks once while there are rooms ahead: the first press only asks.
const end = (p, id = 'landEnd') => { const was = p.screen(); p.click(id); if (p.screen() === was) { assert.equal(p.$(id).textContent, tables[p.doc.documentElement.lang === 'tr' ? 'tr' : 'en'].endSure); p.clock.now += 600; p.click(id); } };
const named = (p, id) => p.$(id).children[0].textContent;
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
  const p = await open({ storage: kept() }); p.click('toWalk'); win(p); end(p);
  assert.equal(p.screen(), 'end'); assert.match(p.$('outcome').textContent, /over\. 1 room\./); assert.equal(p.$('report').textContent, 'Your best walk!'); assert.equal(p.$('forward').textContent, 'Walk again');
  p.click('forward'); assert.equal(p.screen(), 'game');
  for (let i = 0; i < 80 && !p.st.out; i++) press(p, 4);      // the candle burns down
  assert.equal(p.st.out, 'lost'); assert.equal(candle(p), 0); assert.equal(p.$('undo').getAttribute('aria-disabled'), 'true'); p.click('undo'); assert.equal(p.st.out, 'lost');
  p.click('leave'); assert.match(p.$('outcome').textContent, /candle is out\. 0 rooms/); assert.equal(p.$('report').textContent, 'Best walk: 1 room'); assert.equal(p.save().walk, 1);
  p.click('forward'); win(p); end(p); assert.equal(p.$('report').textContent, 'Best walk: 1 room');      // as far as before is no new best
});
await scene('walk: a hint burns candle at each step, once', async () => {
  const p = await open(); p.click('toWalk'); const c = candle(p);
  p.click('hint'); assert.equal(candle(p), c - 2); p.click('hint'); assert.equal(candle(p), c - 4); assert.equal(litUp(p).length, 1); p.click('hint'); assert.equal(candle(p), c - 4);
});
await scene('walk: a candle too short is told, and End walk appears', async () => {
  const p = await open(); p.click('toWalk'); assert.ok(p.$('lost').hidden);
  let poor = false;
  for (let i = 0; i < 60 && p.$('lost').hidden; i++) {
    press(p, 4); await beat();
    if (candle(p) === p.room.best && p.$('lost').hidden) { p.click('hint'); poor ||= /We need that/.test(p.$('say').textContent) && candle(p) === p.room.best; }
  }
  assert.ok(poor, 'a hint that leaves too little was not refused'); assert.match(p.$('say').textContent, /too short|No way out/); assert.ok(!p.st.out);
  p.clock.now += 400; end(p, 'lostEnd'); assert.equal(p.screen(), 'end');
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
  far.click(); assert.equal(p.screen(), 'landing'); near.click(); assert.equal(p.screen(), 'game'); await beat(); assert.ok(p.$('lost').hidden);
  p = await open({ storage: at({ n: 15, candle: 2, doors: [159, 120] }) }); p.click('toWalk'); assert.match(p.$('landSay').textContent, /walk ends here/); assert.ok(p.$('landEnd').classList.contains('primary')); assert.equal(p.$('landPick').hidden, true); assert.equal(p.$('landKeep').hidden, true);
  for (const b of p.$('doorList').children) b.click(); assert.equal(p.screen(), 'landing'); p.click('landEnd'); assert.match(p.$('outcome').textContent, /over\. 15 rooms/); assert.equal(run(p), null);
});
await scene('walk: whole walks on the shortest way never enter a room that is lost', async () => {
  let rooms = 0, ends = 0;
  for (let go = 0; go < 3; go++) {
    const p = await open(); p.click('toWalk');
    for (let n = 0; n < 60 && p.screen() !== 'end'; n++) {
      await beat(); assert.ok(p.$('lost').hidden, 'lost on entry'); rooms++;
      const out = way(p.room, p.st, { rules: RULES, candle: candle(p), paid: 0 }).path; assert.ok(out); for (const a of out) press(p, a); p.win.dispatch('pagehide');
      const door = p.$('doorList').children.find(b => b.getAttribute('aria-disabled') !== 'true');
      if (door) door.click(); else if (!p.$('sit').hidden) { p.click('sit'); p.$('doorList').children.find(b => b.getAttribute('aria-disabled') !== 'true').click(); } else { ends++; assert.match(p.$('landSay').textContent, /walk ends here/); p.click('landEnd'); }
    }
  }
  assert.equal(ends, 3); assert.ok(rooms > 20);
});
await scene('walk: closing the page keeps it, in a room and between two rooms, and End walk clears it', async () => {
  const storage = kept(); let p = await open({ storage }); assert.equal(named(p, 'toWalk'), 'Night walk'); p.click('toWalk');
  const first = p.room.text; press(p, 4); press(p, 4); p.click('undo'); p.click('hint'); const left = candle(p), here = p.st;
  p = await open({ storage }); assert.equal(named(p, 'toWalk'), 'Night walk · room 1'); p.click('toWalk');
  assert.deepEqual([p.screen(), p.room.text, candle(p), p.st.t, p.st.k, p.st.s], ['game', first, left, here.t, here.k, here.s]); assert.match(p.$('say').textContent, /Each move burns/);
  p.click('undo'); assert.equal(p.st.t, 0); win(p); const doors = p.$('doorList').textContent, state = p.$('landState').textContent;
  p = await open({ storage }); assert.equal(named(p, 'toWalk'), 'Night walk · room 2'); p.click('toWalk'); assert.deepEqual([p.screen(), p.$('doorList').textContent, p.$('landState').textContent], ['landing', doors, state]);
  p.click('landKeep'); assert.equal(p.screen(), 'menu'); p.click('toWalk'); assert.equal(p.$('landState').textContent, state);
  p.$('doorList').children[0].click(); press(p, 4); const c = candle(p); p.click('leave'); assert.equal(p.$('keepWalk').hidden, false); p.click('keepWalk'); assert.equal(p.screen(), 'menu');
  p.click('toWalk'); assert.equal(candle(p), c); p.click('leave'); end(p, 'quit'); assert.equal(p.screen(), 'end'); assert.equal(run(p), null); assert.match(p.$('outcome').textContent, /1 room/); p.click('endMenu'); assert.equal(named(p, 'toWalk'), 'Night walk');
  p.click('play'); p.click('leave'); assert.equal(p.$('keepWalk').hidden, true);      // only a walk is kept
  p = await open({ storage: at({}) }); p.click('toWalk'); p.click('landEnd'); p.click('landEnd'); assert.equal(p.screen(), 'landing'); p.clock.now += 600; p.click('landEnd'); assert.match(p.$('outcome').textContent, /over\. 2 rooms/); assert.equal(p.$('report').textContent, 'Best walk: 3 rooms');      // ended right after coming back
  p = await open({ storage: at({ used: 'x' }) }); assert.equal(named(p, 'toWalk'), 'Night walk'); p.click('toWalk'); assert.equal(p.screen(), 'game');      // a broken one: a new walk
});
await scene('walk: the candle burns out, and nothing is left to go on with', async () => {
  const p = await open({ storage: kept() }); p.click('toWalk'); while (!p.st.out) press(p, 4); p.win.dispatch('pagehide'); assert.equal(p.screen(), 'end'); assert.equal(run(p), null);
});
await scene('walk: one unit for the candle, the picture and a number, and words for a screen reader', async () => {
  for (const lang of ['en', 'tr']) {
    const p = await open({ query: '?lang=' + lang, storage: kept() }); p.click('toWalk'); assert.match(p.$('movesLeft').textContent, /^🕯️ \d+$/); assert.match(p.$('say').textContent, /🕯️ 1/); assert.ok(p.$('where').textContent.includes(tables[lang].srCandle.replace('{n}', candle(p))));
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
// By id: a room may change its place, its lessons go with it.
const enterId = (p, id) => { const c = CHAPTERS.findIndex(l => l.some(x => idOf(x) === id)); enter(p, c, CHAPTERS[c].findIndex(x => idOf(x) === id)); };
const where = c => CHAPTERS[c].map((t, i) => [idOf(t), i]).filter(([id]) => id in PAGES);
for (const lang of ['en', 'tr']) await scene('diary: she picks a paper up, Undo puts it back, the end card and the diary show it, ' + lang, async () => {
  const words = tables[lang], [[id, i], [, second]] = where(1), p = await open({ query: '?lang=' + lang, storage: kept({ rooms: all() }) });
  enter(p, 1, i); assert.equal(p.page, PAGES[id]); assert.equal(p.$('page').hidden, false); assert.equal(p.$('page').className, '');
  assert.ok(p.$('roomText').textContent.includes(words.pageHere)); p.click('page'); assert.equal(p.$('say').textContent, words.tipPage);
  for (const act of pagePath(p.room, p.page)) { press(p, act); if (p.held) break; }
  assert.equal(p.$('page').className, 'held'); assert.ok(!p.$('roomText').textContent.includes(words.pageHere)); p.click('undo'); assert.ok(!p.held); assert.equal(p.$('page').className, '');
  p.click('restart'); withPage(p); assert.equal(p.st.out, 'won'); assert.equal(p.save()?.pages?.[id], undefined); p.win.dispatch('pagehide');
  assert.deepEqual(p.save().pages, { [id]: 1 }); assert.equal(p.$('pageCard').hidden, false); assert.equal(p.$('pageText').textContent, words.page1[0]); assert.match(p.$('pageTitle').textContent, /1\/4/);
  p.click('pageCard'); assert.equal(p.screen(), 'diary'); assert.deepEqual(p.$('spread').children.map(x => x.textContent), [words.page1[0]]); assert.equal(p.$('spreadRooms').children.length, 3); assert.equal(p.$('spreadArt').textContent, '');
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
  let p = await open({ storage: kept({ rooms: all(), pages: some }) }); p.click('toBook'); assert.match(p.$('toDiary').textContent, /51\/52/);
  p.click('toDiary'); assert.match(p.$('spreadName').textContent, /Attic · 5\/6/); assert.equal(p.$('spreadRooms').children.length, 1);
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
  const rooms = all(); for (const id of ['1tfle3t', '1hgiynt', 'sjt3da']) delete rooms[id];
  const p = await open({ storage: kept({ rooms }) }); enterId(p, '1tfle3t'); assert.equal(p.$('say').textContent, tables.en.tipTurn); assert.equal(p.look, 3);
  for (const act of path(p)) press(p, act); assert.equal(p.$('say').textContent, tables.en.wonTurn); p.win.dispatch('pagehide');
  p.click('again'); for (const act of path(p)) press(p, act); assert.notEqual(p.$('say').textContent, tables.en.wonTurn);
});
await scene('the three rooms before the Stairs each open with their one idea', async () => {
  for (const lang of ['en', 'tr']) for (const [id, tip] of [['c3t5rq', 'tipGem'], ['e0eq3o', 'tipOut'], ['4gb4mw', 'tipStubborn']]) {
    const p = await open({ query: '?lang=' + lang, storage: kept({ rooms: all() }) }); enter(p, 1, CHAPTERS[1].findIndex(x => idOf(x) === id));
    assert.equal(p.$('say').textContent, tables[lang][tip]);
  }
});
await scene('daily: a word for how hard, on the menu and in the room, and no paper there', async () => {
  for (const [lang, word] of [['en', /· (easy|medium|hard)/], ['tr', /· (kolay|orta|zor)/]]) {
    const p = await open({ query: '?lang=' + lang }); assert.match(p.$('toDaily').textContent, word); p.click('toDaily');
    const { hardness } = await import('./play.js'), unmet = /[1-9Aagpmwv]/.test(p.room.text.split(';')[0]);
    assert.ok(p.$('eyebrow').textContent.endsWith(tables[lang][hardness(p.room.text, unmet)]), p.$('eyebrow').textContent);
    assert.match(p.$('eyebrow').textContent, word); assert.equal(p.page, -1); assert.equal(p.$('page').hidden, true); assert.ok(p.$('board').style['--skyA']);
  }
});

// ---- a move that costs trust, a lost room, the menu ----
await scene('ask: a move that costs trust looks different, asks first, and pays only when it is pressed again after half a second', async () => {
  for (const lang of ['en', 'tr']) {
    const w = tables[lang], p = await open({ query: '?lang=' + lang, storage: kept({ rooms: { [idOf(CHAPTERS[0][0])]: solved } }) }); enter(p, 0, 1);      // up: she would step into light
    assert.ok(button(p, 0).classList.contains('cost')); assert.match(button(p, 0).textContent, /−♥/); assert.equal(button(p, 0).querySelector('small').textContent, w.markStay); assert.equal(p.crosses.length, 0); assert.ok(button(p, 0).getAttribute('aria-label').includes(w.seeCost)); assert.ok(!button(p, 1).classList.contains('cost'));
    tap(p, 0); assert.deepEqual([p.st.t, p.st.bond, asked(p, 0)], [0, 2, true]); assert.equal(p.$('say').textContent, w.askStay.replace('{d}', '▲')); assert.ok(button(p, 0).textContent.includes(w.askMore)); assert.equal(p.crosses.length, 1); assert.equal(p.$('emote').hidden, true);
    p.clock.now += 300; tap(p, 0); assert.equal(p.st.t, 0); assert.equal(asked(p, 0), true);      // two fast presses: the second does nothing, and the half second still counts from the first
    p.clock.now += 201; tap(p, 0); assert.deepEqual([p.st.t, p.st.bond], [1, 1]);
    p.click('undo'); assert.deepEqual([p.st.t, p.st.bond, asked(p, 0)], [0, 2, false]);
    tap(p, 0); tap(p, 1); assert.equal(p.st.t, 1); assert.equal(p.st.bond, 2); p.click('undo'); p.clock.now += 900; tap(p, 0); assert.equal(p.st.t, 0);      // another move in between: it asks again
  }
});
await scene('ask: the keyboard and a swipe ask too, and the setting turns it off', async () => {
  const p = await open(), key = k => p.win.dispatch('keydown', { key: k, target: p.doc.body }), swipe = () => { p.$('board').dispatch('pointerdown', { clientX: 100, clientY: 200 }); p.$('board').dispatch('pointerup', { clientX: 100, clientY: 100 }); };
  p.click('play'); enter(p, 0, 1); key('ArrowUp'); assert.equal(p.st.t, 0); p.clock.now += 100; swipe(); assert.equal(p.st.t, 0); p.clock.now += 600; swipe(); assert.deepEqual([p.st.t, p.st.bond], [1, 1]);
  p.storage.set('shadow:set:ask', 'off'); p.click('restart'); assert.equal(p.st.t, 0); tap(p, 0); assert.deepEqual([p.st.t, p.st.bond], [1, 1]);
});
await scene('ask: in the walk the first press burns no candle; at the last heart she says she will sulk', async () => {
  const p = await open({ storage: at({ bond: 1, doors: [5, 60] }) }); p.click('toWalk'); p.$('doorList').children[0].click();
  const { costs } = await import('./play.js'), q = [[p.st, []]], seen = new Set(); let hit;
  while (!hit) { const [s, acts] = q.shift(); for (let a = 0; a < 5 && !hit; a++) { if (s.bond === 1 && costs(p.room, s, a)) { hit = [acts, a]; break; } const n = step({ ...p.room, limit: 0 }, { ...s, last: undefined }, a), k = [n.k, n.s, n.bond, n.pat].join(); if (!n.out && !n.last.pushed && !seen.has(k)) { seen.add(k); q.push([n, [...acts, a]]); } } }
  for (const a of hit[0]) press(p, a); const c = candle(p); tap(p, hit[1]); assert.equal(candle(p), c); assert.match(p.$('say').textContent, /I sulk/); p.clock.now += 600; tap(p, hit[1]); assert.equal(candle(p), c - 1); assert.equal(p.st.bond, 0);
});
await scene('lost: one button takes back exactly the moves that lead to a way out again, for every room of the first four parts', async () => {
  let many = 0;
  for (let c = 0; c < 4; c++) for (let i = 0; i < CHAPTERS[c].length; i++) for (const lang of ['en', 'tr']) {
    const p = await open({ query: '?lang=' + lang, storage: kept({ rooms: all(), told: 1 }) }); if (lang === 'tr') p.storage.set('shadow:set:stuck', 'off'); enter(p, c, i); const trail = [p.st];      // in Turkish the warning is off, so the loss is told only at the last move
    const wayFrom = s => { const out = solve(p.room, { ...s, out: undefined, last: undefined }, step, 400000).path; return !!out && out.length <= p.room.limit - s.t; };
    while (p.$('lost').hidden) { assert.ok(!p.st.out || p.st.out === 'won'); if (p.st.out) break; press(p, Math.random() * 5 | 0); if (p.st !== trail.at(-1)) trail.push(p.st); await beat(); }
    if (p.st.out === 'won') { p.win.dispatch('pagehide'); continue; }      // or its end card would come a second later, on the next page
    assert.equal(p.$('pad').hidden, false); const n = +/\d+/.exec(named(p, 'takeBack'))[0]; if (n > 1) many++;
    assert.ok(!wayFrom(trail.at(-n)) && wayFrom(trail.at(-n - 1)), CHAPTERS[c][i]); assert.ok(p.$('say').textContent && !/[{}]|undefined/.test(p.$('say').textContent)); assert.ok(!p.$('say').textContent.startsWith('why'));
    p.click('takeBack'); assert.equal(p.st.t, trail.at(-1).t);      // the finger was still on the pad
    p.clock.now += 400; p.click('takeBack'); assert.deepEqual([p.st.t, p.st.k, p.st.s, p.$('lost').hidden], [trail.at(-n - 1).t, trail.at(-n - 1).k, trail.at(-n - 1).s, true]);
  }
  assert.ok(many > 10, 'rooms where one Undo is not enough: ' + many);
});
await scene('lost: out of moves stays in the room, also with the warning off, and Hint is offered by name the second time', async () => {
  const p = await open({ storage: kept({ rooms: all(), told: 1 }) }); p.storage.set('shadow:set:stuck', 'off'); enter(p, 0, 2);
  const waitOut = () => { while (!p.st.out) press(p, 4); p.clock.now += 400; };
  waitOut(); assert.equal(p.st.out, 'lost'); assert.equal(p.screen(), 'game'); assert.match(p.$('say').textContent, /^Out of moves\./); assert.equal(p.$('say').textContent.match(/\d+/g).length, 1); assert.deepEqual(p.seen.at(-1), ['react', 'sulk']);
  p.click('leave'); p.doc.querySelector('#options .backBtn').click(); assert.equal(p.$('lost').hidden, false);
  p.click('takeBack'); assert.equal(p.$('say').textContent, tables.en.takeBackSay); waitOut(); assert.match(p.$('hint').textContent, /^Hint.*goes back too/); assert.ok(p.$('hint').classList.contains('offer'));
  p.click('hint'); assert.ok(p.marked.length); assert.ok(!p.st.out); assert.equal(litUp(p).length, 0); waitOut(); p.click('lostEnd'); assert.equal(p.st.t, 0); assert.equal(p.$('say').textContent, tables.en.hintOffer); assert.ok(p.$('hint').classList.contains('offer'));
  win(p); assert.equal(p.screen(), 'end');
});
await scene('menu: a new player sees Play; the rest comes with rooms done; nothing the save used is hidden', async () => {
  const some = n => ({ rooms: Object.fromEntries(CHAPTERS.flat().slice(0, n).map(x => [idOf(x), solved])) }), shows = p => ['toRooms', 'toDaily', 'toWalk', 'toBuild', 'toBook'].filter(id => !p.$(id).hidden).join();
  assert.equal(shows(await open()), ''); assert.equal(shows(await open({ storage: kept(some(1)) })), 'toRooms,toBook'); assert.equal(shows(await open({ storage: kept(some(9)) })), 'toRooms,toDaily,toWalk,toBuild,toBook');
  assert.equal(shows(await open({ storage: kept({ walk: 2 }) })), 'toWalk'); assert.equal(shows(await open({ storage: at({}) })), 'toWalk'); assert.equal(shows(await open({ storage: kept({ days: { '2026-12-22': { s: 1, m: 9 } } }) })), 'toDaily'); assert.equal(shows(await open({ storage: kept({ draft: 'K..' }) })), 'toBuild');
  const p = await open({ storage: kept(some(3)) }); enter(p, 0, 3); win(p); assert.match(p.$('prizes').textContent, /New in the menu: Daily room/);
});
await scene('lessons: the third room and the fifth say their one thing at the move that shows it', async () => {
  const p = await open({ storage: kept({ rooms: Object.fromEntries(CHAPTERS[0].slice(0, 2).map(x => [idOf(x), solved])), told: 1 }) }); enter(p, 0, 2); press(p, 3); assert.equal(p.$('say').textContent, tables.en.tipBlock);
  enter(p, 0, 4); press(p, 0); assert.equal(p.$('say').textContent, tables.en.tipLast);
});
await scene('view: one canvas moves between menu and board, she shakes her head on a first press, and the crosses stand on lit squares, on mirrors too', async () => {
  const { lit } = await import('./sim.js'); let seen = 0;
  const p = await open({ storage: kept({ rooms: all(), told: 1 }) }); assert.equal(p.$('art').hidden, false); assert.deepEqual(p.seen, [['place', 'art'], ['title', 2]]);
  p.seen.length = 0; enter(p, 0, 1); assert.deepEqual(p.seen.filter(x => x[0] !== 'title').at(-1), ['place', 'board']); tap(p, 0); assert.deepEqual(p.seen.at(-1), ['react', 'refuse', [0, -1]]);
  for (let c = 0; c < CHAPTERS.length; c++) for (let i = 0; i < CHAPTERS[c].length; i++) {
    enter(p, c, i);
    for (let n = 0; n < 12 && !p.st.out && p.$('lost').hidden; n++) {
      const { costs } = await import('./play.js'), dear = [0, 1, 2, 3].find(a => costs(p.room, p.st, a)); assert.equal(p.crosses.length, 0); if (dear !== undefined) { tap(p, dear); assert.equal(p.crosses.length, 1); }
      for (const x of p.crosses) { assert.ok([0, 1].some(k => lit(p.room, x, p.st.lamps, p.st.t + k)) || /[AB]/.test(p.room.g), CHAPTERS[c][i]); if (p.st.mir) seen++; }
      press(p, Math.random() * 5 | 0);
    }
    p.win.dispatch('pagehide');
  }
  assert.ok(seen > 0, 'no cross was seen while mirrored');
});
await scene('lost: the arrows stay and moves go on while there are any, her words keep their place, and the early word waits for two rooms', async () => {
  let p = await open({ storage: kept({ rooms: { [idOf(CHAPTERS[0][0])]: solved } }) }); enter(p, 0, 0); for (let i = 0; i < 4; i++) press(p, 4); await beat(); assert.equal(p.$('lost').hidden, true);      // one room done: no early word
  press(p, 4); assert.equal(p.st.out, 'lost'); assert.equal(p.$('lost').hidden, false); assert.equal(button(p, 1).getAttribute('aria-disabled'), 'true');
  p = await open({ storage: kept({ rooms: all(), told: 1 }) }); enter(p, 0, 0); for (let i = 0; i < 4; i++) press(p, 4); await beat(); assert.equal(p.$('lost').hidden, false); assert.equal(named(p, 'takeBack'), 'Take back 1 move');
  assert.ok(!/needs \d+ moves/.test(p.$('say').textContent)); assert.equal(button(p, 1).getAttribute('aria-disabled'), 'false'); press(p, 1); assert.equal(p.st.t, 5); assert.equal(named(p, 'takeBack'), 'Take back 2 moves'); assert.match(p.$('say').textContent, /^Out of moves/);
});
await scene('lost: a check that is still waiting does nothing behind Options, and turning the word off takes it away', async () => {
  const p = await open({ storage: kept({ rooms: all(), told: 1 }) }), back = () => p.doc.querySelector('#options .backBtn').click(); enter(p, 0, 0); for (let i = 0; i < 4; i++) press(p, 4);
  p.click('leave'); await beat(); assert.equal(p.$('lost').hidden, true); back(); await beat(); assert.equal(p.$('lost').hidden, false);
  p.click('leave'); p.$('prefs').children[2].querySelectorAll('button')[1].click(); back(); await beat(); assert.equal(p.$('lost').hidden, true); assert.equal(p.$('say').textContent, '');
});
await scene('ask: in the first room, on her dark door, she says she stays and you go', async () => {
  for (const lang of ['en', 'tr']) {
    const w = tables[lang], p = await open({ query: '?lang=' + lang }); p.click('play'); press(p, 1); assert.equal(p.$('say').textContent, w.tipRing);
    tap(p, 1); assert.equal(p.$('say').textContent, w.askHere.replace('{d}', '▶')); assert.ok(button(p, 1).textContent.includes(w.askGo)); assert.deepEqual(p.seen.at(-1), ['react', 'wave']); p.clock.now += 600; tap(p, 1); assert.equal(p.st.out, 'won');
  }
});
await scene('ask: a question goes when its text or its screen goes', async () => {
  const p = await open({ storage: kept({ rooms: { [idOf(CHAPTERS[0][0])]: solved } }) });
  for (const away of [() => p.click('bond'), () => p.click('page'), () => { p.click('leave'); p.doc.querySelector('#options .backBtn').click(); }]) {
    enter(p, 0, 1); tap(p, 0); assert.equal(asked(p, 0), true); away(); assert.equal(asked(p, 0), false); p.clock.now += 900; tap(p, 0); assert.deepEqual([p.st.t, p.st.bond], [0, 2]);
  }
});
await scene('ask: a moth on the same turn gives the heart back, so no heart is asked for', async () => {
  const p = await open({ storage: kept({ rooms: all(), told: 1 }) }); enterId(p, 'emeusf'); press(p, 1); press(p, 0); assert.equal(p.st.bond, 1);
  assert.ok(!button(p, 1).classList.contains('cost')); assert.ok(!button(p, 1).getAttribute('aria-label').includes(tables.en.seeCost)); tap(p, 1); assert.deepEqual([p.st.t, p.st.bond], [3, 1]); assert.ok(p.st.last.pushed);
});
await scene('ask: that press says both, the heart that goes and the heart that comes', async () => {
  for (const lang of ['en', 'tr']) {
    const p = await open({ query: '?lang=' + lang, storage: kept({ rooms: all(), told: 1 }) }); enterId(p, 'emeusf'); assert.notEqual(button(p, 1).querySelector('i').textContent, '−♥ +♥'); press(p, 1); press(p, 0);
    const b = button(p, 1); assert.equal(b.querySelector('i').textContent, '−♥ +♥'); assert.ok(b.classList.contains('swap')); assert.ok(b.getAttribute('aria-label').includes(tables[lang].seeSwap)); tap(p, 1); assert.equal(p.$('emote').textContent, '−♥ +♥');
  }
});
await scene('lessons go by the room: each new thing is told in the room that shows it', async () => {
  for (const [id, tip] of Object.entries({ '9z5j7b': 'tipWish', jhaodl: 'tipPush', c3t5rq: 'tipGem', e0eq3o: 'tipOut', '4gb4mw': 'tipStubborn', jwymmh: 'tipStairs', emeusf: 'tipFirst', '7phsrk': 'tipSwitch', pzf7n: 'tipGate', '6rvx0e': 'tipBeam', '1oe9fdd': 'tipWait', ub1srb: 'tipMirror' })) for (const lang of ['en', 'tr']) {
    const p = await open({ query: '?lang=' + lang, storage: kept({ rooms: all(), told: 1 }) }); enterId(p, id); assert.equal(p.$('say').textContent, tables[lang][tip], id);
  }
  // The first room of each chapter has a line, and the first Stairs room says why there is one heart.
  for (let c = 0; c < 7; c++) { const p = await open({ storage: kept({ rooms: all(), told: 1 }) }); enter(p, c, 0); assert.notEqual(p.$('say').textContent, tables.en.goalRoom, 'chapter ' + c); if (c === 2) { assert.equal(p.st.bond, 1); assert.match(p.$('say').textContent, /start with one ♥/); } }
});
await scene('on her door: the line that offers to stay names the price that comes next', async () => {
  for (const lang of ['en', 'tr']) {
    const p = await open({ query: '?lang=' + lang }); p.click('play'); press(p, 1); assert.equal(p.st.s, p.room.sdoor); assert.equal(p.$('say').textContent, tables[lang].tipRing); assert.match(p.$('say').textContent, lang === 'en' ? /light.*say no.*♥/ : /ışığa.*hayır.*♥/);
    tap(p, 1); assert.ok(asked(p, 1)); assert.equal(p.$('say').textContent, tables[lang].askHere.replace('{d}', '▶')); p.clock.now += 600; tap(p, 1); assert.equal(p.st.bond, 1); assert.equal(p.st.out, 'won');
  }
});
await scene('in words: a dark lamp is off, and light between her and her door is said', async () => {
  for (const lang of ['en', 'tr']) {
    const p = await open({ query: '?lang=' + lang, storage: kept({ rooms: all(), told: 1 }) }), w = tables[lang]; const says = (key, i, n) => assert.ok(p.$('where').textContent.includes(w[key].replace('{r}', (i / p.room.w | 0) + 1).replace('{c}', i % p.room.w + 1).replace('{n}', n)), p.$('where').textContent);
    enterId(p, 'jhaodl'); says('srHer', p.st.s, 5);      // walls only: 2, through the light
    enterId(p, '1ddjuej'); says('srHerLight', p.st.s);
    enterId(p, '7phsrk'); const lamp = w.p_lamp.split(':')[0], count = (s, x) => s.split(x).length - 1, on = count(p.$('roomText').textContent, lamp); assert.ok(on > 0); assert.equal(count(p.$('roomText').textContent, w.srOff), 0);
    for (const act of path(p)) { press(p, act); if (!(p.st.lamps & 1)) break; } assert.equal(p.st.lamps & 1, 0); assert.equal(count(p.$('roomText').textContent, w.srOff), on); assert.equal(count(p.$('roomText').textContent, lamp + ','), 0, p.$('roomText').textContent);
  }
});
await scene('keys: G is Shade goes, Space is Wait, and both are named', async () => {
  const p = await open({ storage: kept({ rooms: all(), told: 1 }) }), key = k => p.win.dispatch('keydown', { key: k, target: p.$('board') }); enterId(p, '9z5j7b');
  key('g'); assert.equal(p.st.last.act, 5); key(' '); assert.equal(p.st.last.act, 4);
  assert.equal(button(p, 5).querySelector('kbd').textContent, 'G'); assert.equal(button(p, 4).querySelector('kbd').textContent, tables.en.keySpace); assert.match(p.doc.querySelector('.keys').textContent, /Space to wait, G for “Shade goes”/);
});
await scene('daily: a piece the player has not met is named in the menu, and in the room its squares glow the first time', async () => {
  const { DAILY } = await import('./rooms.js'), n = DAILY.findIndex(x => /m/.test(x.split(';')[0])), day = new Date(Date.parse('2026-12-22') + n * 864e5).toISOString().slice(0, 10);
  for (const lang of ['en', 'tr']) {
    const w = tables[lang], rooms = Object.fromEntries(CHAPTERS.flat().slice(0, 6).map(x => [idOf(x), solved])), storage = kept({ rooms, told: 1 }), name = w.newPieceTag.replace('{name}', w.s_mirror);
    let p = await open({ query: `?lang=${lang}&day=${day}`, storage }); assert.ok(p.$('toDaily').textContent.includes(name)); p.click('toDaily');
    assert.equal(p.$('say').textContent, w.newPiece.replace('{name}', w.s_mirror).replace('{line}', w.tipMirror)); assert.ok(p.marked.length && p.marked.every(i => p.room.g[i] === 'm')); press(p, 4); assert.ok(!p.marked.some(i => p.room.g[i] === 'm'));
    p = await open({ query: `?lang=${lang}&day=${day}`, storage }); assert.ok(!p.$('toDaily').textContent.includes(name)); p.click('toDaily'); assert.equal(p.$('say').textContent, w.tipMirror); assert.deepEqual(p.marked, []);      // the second time: the rule alone
    p = await open({ query: `?lang=${lang}&day=${day}`, storage: kept({ rooms: all(), told: 1 }) }); assert.ok(!p.$('toDaily').textContent.includes(name));      // met in the house
  }
});
await scene('rooms: a dot on a room the player went past and never opened, until it is opened', async () => {
  const rooms = all(); delete rooms['9z5j7b']; const storage = kept({ rooms, told: 1 }), dots = p => p.$('chapters').querySelectorAll('.fresh').length; let p = await open({ storage }); p.click('toRooms'); assert.equal(dots(p), 1);
  assert.match(p.$('chapters').querySelectorAll('.doors')[1].children[0].getAttribute('aria-label'), /, new,/); enterId(p, '9z5j7b'); p = await open({ storage }); p.click('toRooms'); assert.equal(dots(p), 0);
  p = await open({ storage: kept({ rooms: { [idOf(CHAPTERS[0][0])]: solved }, told: 1 }) }); p.click('toRooms'); assert.equal(dots(p), 0);      // a new player sees none
});
await scene('a save from before the new order keeps its stars, pages and open doors', async () => {
  const past = '1rumhn6 1jkw1v2 1r66605 i8hnpv gocvrz pifo0p jhaodl 1ddjuej rbzg0c vl0e9m 7p10g5 1njz6zp emeusf iesbio dpc3qg 7phsrk 188cnb0 1tfle3t'.split(' '), rooms = Object.fromEntries(past.map(id => [id, solved])), pages = Object.fromEntries(past.filter(id => id in PAGES).map(id => [id, 1]));
  const p = await open({ storage: kept({ rooms, pages, told: 1 }) }); p.click('toRooms'); const lists = p.$('chapters').querySelectorAll('.doors'); assert.equal(lists.length, 5);
  CHAPTERS.slice(0, 5).forEach((list, c) => list.forEach((x, i) => { const b = lists[c].children[i], had = past.includes(idOf(x)); assert.equal(b.querySelector('small').textContent.startsWith('★'), had, idOf(x)); if (idOf(x) in PAGES) assert.equal(b.querySelector('i').className, had ? '' : 'not'); }));
  p.doc.querySelector('#rooms .backBtn').click(); assert.ok(p.$('toRooms').textContent.includes('53 of'), p.$('toRooms').textContent); enterId(p, '9z5j7b'); win(p); const now = p.save(); for (const id of past) assert.deepEqual(now.rooms[id], { ...solved, s: Math.min(3, id === '1rumhn6' ? 2 : 3) }); assert.deepEqual(Object.keys(now.pages), Object.keys(pages));
});
await scene('swipe: the release of another pointer, or one after a cancel, is no swipe', async () => {
  const p = await open(), b = p.$('board'), go = (type, pointerId, y) => b.dispatch(type, { pointerId, clientX: 100, clientY: y }); p.click('play');
  go('pointerdown', 1, 100); go('pointerup', 2, 300); assert.equal(p.st.t, 0); go('pointercancel', 1, 100); go('pointerup', 1, 300); assert.equal(p.st.t, 0);
  go('pointerdown', 1, 100); p.click('leave'); p.doc.querySelector('#options .backBtn').click(); go('pointerup', 1, 300); assert.equal(p.st.t, 0); go('pointerdown', 3, 100); go('pointerup', 3, 300); assert.equal(p.st.t, 1);
});
await scene('hint: a move that was shown still costs the star after Restart out of moves', async () => {
  const p = await open(); p.click('play'); p.click('hint'); p.click('hint'); while (!p.st.out) press(p, 4); p.clock.now += 400; p.click('lostEnd'); assert.equal(p.st.t, 0); assert.equal(p.$('say').textContent, tables.en.shownStill);
  win(p); assert.equal(Object.values(p.save().rooms)[0].p, false);
});
await scene('hint: in the walk a clue that was paid for is still there after coming back', async () => {
  const storage = kept(); let p = await open({ storage }); p.click('toWalk'); p.click('hint'); const left = candle(p), marked = p.marked;
  p = await open({ storage }); p.click('toWalk'); assert.equal(candle(p), left); assert.deepEqual(p.marked, marked); assert.match(p.$('hint').textContent, /^Show the move/); p.click('hint'); assert.equal(litUp(p).length, 1);
  const lit = litUp(p); p = await open({ storage }); p.click('toWalk'); assert.deepEqual(litUp(p), lit); const c = candle(p); p.click('hint'); assert.equal(candle(p), c);
  const old = run(p); delete old.hint; storage.set('shadow:run', JSON.stringify(old)); p = await open({ storage }); p.click('toWalk'); assert.match(p.$('hint').textContent, /^Hint/);      // a walk kept before this
});
await scene('hint: with the moves star earned it leads to the happy star, for free', async () => {
  const [text] = CHAPTERS[0].slice(3), p = await open({ storage: kept({ told: 1, rooms: { ...all(), [idOf(text)]: { s: 2, m: 5, p: true, h: false, k: false } } }) }); enter(p, 0, 3);
  while (!p.st.out) { p.click('hint'); assert.match(p.$('say').textContent, /^For the happy star: /); assert.equal(p.$('hintCost').textContent, ''); p.click('hint'); press(p, litUp(p)[0]); }
  p.win.dispatch('pagehide'); assert.equal(p.save().rooms[idOf(text)].h, true); assert.ok(p.$('starList').children[1].textContent.includes(tables.en.had)); assert.ok(!p.$('starList').textContent.includes(tables.en.twoWays));
});
await scene('end card: what is left is a challenge on the replay button, and two stars that need two ways out say so', async () => {
  const p = await open({ storage: kept({ told: 1, rooms: Object.fromEntries(CHAPTERS[0].slice(0, 2).map(x => [idOf(x), solved])) }) }); enter(p, 0, 3); win(p);
  assert.ok(p.$('starList').textContent.includes(tables.en.twoWays)); assert.equal(p.$('again').textContent, tables.en.dareHappy); p.click('again'); assert.equal(p.$('say').textContent, tables.en.dareHappySay.replace('{h}', '♥♥'));
  const q = await open(); q.click('play'); press(q, 4); press(q, 4); win(q); assert.equal(q.$('again').textContent, 'Finish in 3 moves');
});
await scene('end card: a heart that came back does not cost the happy star, and the words do not say it does', async () => {
  const p = await open({ storage: kept({ rooms: all(), told: 1 }) }); enterId(p, '12anqo9'); for (const a of [0, 3, 3, 3, 2, 3]) press(p, a); assert.equal(p.st.out, 'won'); assert.ok(p.st.bond >= p.room.bond); p.win.dispatch('pagehide'); assert.match(p.$('starList').textContent, /trust ♥+ or more/);
});
await scene('house: after three bedrooms the moth comes first, on the end card and in the menu, and the bedrooms stay in reach', async () => {
  const rooms = Object.fromEntries(CHAPTERS[0].slice(0, 2).map(x => [idOf(x), solved])), p = await open({ storage: kept({ told: 1, rooms }) }); enter(p, 0, 2); win(p);
  assert.equal(p.$('forward').textContent, tables.en.toHall); assert.equal(p.$('forward2').hidden, false); p.click('forward2'); assert.equal(p.room.text, CHAPTERS[0][3]);
  p.click('leave'); p.click('quit'); assert.ok(p.$('play').textContent.includes(tables.en.toHall)); p.click('play'); assert.equal(p.room.text, CHAPTERS[1][0]); win(p); assert.equal(p.$('forward2').hidden, true); p.click('forward'); assert.equal(p.room.text, CHAPTERS[1][1]);
  const left = all(); delete left[idOf(CHAPTERS[0][5])]; const q = await open({ storage: kept({ rooms: left }) }); q.click('play'); assert.equal(q.room.text, CHAPTERS[0][5]);      // a bedroom that was left is not lost
});
await scene('moods: the rule is told once when it first appears, and again on a tap; Shade goes is hidden until she wants something', async () => {
  const storage = kept({ told: 1, rooms: Object.fromEntries(CHAPTERS[0].slice(0, 5).map(x => [idOf(x), solved])) }); let p = await open({ storage }); enter(p, 0, 1); assert.ok(button(p, 5).classList.contains('gone')); assert.match(p.$('bond').textContent, /^Trust ♥♥♡/);
  press(p, 0); assert.equal(p.$('say').textContent, tables.en.bondTip1); p.click('restart'); press(p, 0); assert.notEqual(p.$('say').textContent, tables.en.bondTip1); p.click('bond'); assert.equal(p.$('say').textContent, tables.en.bondTip1);
  p = await open({ storage: kept({ rooms: all(), told: 1 }) }); enter(p, 2, 0); assert.ok(!button(p, 5).classList.contains('gone')); p.click('bond'); assert.equal(p.$('say').textContent, tables.en.bondTip1want); p.click('pat'); assert.equal(p.$('say').textContent, tables.en.rule4);
});
await scene('daily: how hard comes from the list, and a room with a piece the player has not met is never easy', async () => {
  const { hardness } = await import('./play.js'), { DAILY } = await import('./rooms.js'), n = { easy: 0, medium: 0, hard: 0 };
  for (const text of DAILY) { n[hardness(text)]++; assert.notEqual(hardness(text, true), 'easy'); if (/m/.test(text.split(';')[0])) assert.notEqual(hardness(text), 'easy'); } assert.ok(Math.min(...Object.values(n)) >= 20, JSON.stringify(n)); assert.match(tables.en.tipMirror, /stays/);
});
await scene('diary: the last page stays open for a save that had it, and old pages keep their place', async () => {
  const p = await open({ storage: kept({ rooms: all(), medals: ['diary'], pages: Object.fromEntries(Object.keys(PAGES).slice(0, 44).map(x => [x, 1])) }) }); p.click('toBook'); p.click('toDiary'); for (let i = 0; i < 8; i++) p.click('spreadNext');
  assert.equal(p.$('spread').children.length, tables.en.pageEnd.length); assert.match(tables.en.page1[2], /^Note to myself/); assert.match(tables.tr.page1[2], /^Kendime not/);
});
await scene('take back: halving finds the same move as looking back one by one', async () => {
  const { takeBack, isLost } = await import('./play.js'), { parse, start } = await import('./sim.js'), { dailyText } = await import('./daily.js'), room = parse(dailyText('2027-01-29')), trail = [start(room)];
  for (const a of '053240351452302154') trail.push(step(room, { ...trail.at(-1), last: undefined }, +a)); assert.equal(trail.at(-1).out, 'lost');
  let n = 1; while (n < trail.length - 1 && isLost(room, trail.at(-1 - n), room.limit - trail.at(-1 - n).t)) n++; assert.equal(takeBack({ room, trail }).n, n); assert.equal(n, 15);
});
await scene('build: no way out says why', async () => {
  const { whyNone } = await import('./play.js'); for (const [text, why] of [['K#D/S#d;b2', 'noneYou'], ['K.D/###/S#d;b2', 'noneHer'], ['KgD/S.d;b2', 'nonePlate'], ['K.D/S#d;b2', 'noneBoth']]) assert.equal(whyNone(text), why, text);
  const p = await open({ storage: kept({ draft: 'K#D/S#d;b2' }) }); p.click('toBuild'); p.click('test'); await new Promise(r => setTimeout(r, 60)); assert.equal(p.$('buildSay').textContent, `${tables.en.buildNo} ${tables.en.noneYou}`); assert.equal(p.$('palette').children[6].children[0].getAttribute('data-p'), 'w');
});
await scene('build: the first visit names one square, and the wall there makes the room longer', async () => {
  const p = await open(); p.click('toBuild'); assert.equal(p.$('buildIntro').textContent, tables.en.buildFirst); const glow = p.$('plot').children.filter(b => b.classList.contains('glow')); assert.equal(glow.length, 1);
  glow[0].click(); assert.equal(p.$('buildIntro').textContent, tables.en.buildThen); p.click('test'); await new Promise(r => setTimeout(r, 400)); assert.match(p.$('buildSay').textContent, /It works: 11 moves/); assert.ok(p.$('buildPlay').classList.contains('primary'));
});

// On paper the room and the state are asked of the picture itself, so what it shows is what is checked.
const onPaper = p => Object.defineProperties(p, { room: { get: () => globalThis.paperView.parts.room }, st: { get: () => globalThis.paperView.parts.state } });
await scene('no WebGL: every page with a room draws it on paper, and no message stands over it', async () => {
  const day = '2026-12-24', full = () => kept({ rooms: all(), told: 1, walk: 3, made: 1, draft: 'K..D/.#../S..d;b2' });
  for (const query of ['', '&flat=1']) for (const lang of ['en', 'tr']) {
    globalThis.paperView = null; const p = onPaper(await open({ query: `?lang=${lang}&day=${day}${query}`, storage: full(), view: !!query })), seen = kind => globalThis.paperView.parts.seen.some(x => x.kind === kind), quiet = where => { assert.equal(p.$('warning').hidden, true, where); };
    assert.ok(globalThis.paperView, 'no paper picture'); await p.frames(2); assert.equal(p.$('art').hidden, false); assert.ok(seen('title')); quiet('menu'); assert.equal(p.$('stage').parent, p.$('art'));
    enter(p, 6, 0); await p.frames(3); assert.equal(p.$('stage').parent, p.$('board')); assert.ok(seen('child') && seen('shade') && seen('mirror') && !seen('title')); quiet('room');
    p.click('hint'); await p.frames(1); assert.ok(seen('mark')); for (const act of path(p)) { press(p, act); await p.frames(3); } assert.equal(p.st.out, 'won'); await p.frames(40); assert.equal(globalThis.paperView.parts.opened, 1); assert.ok(!seen('child')); p.win.dispatch('pagehide'); assert.equal(p.screen(), 'end'); quiet('end'); p.click('endMenu'); await p.frames(1); assert.ok(seen('title') && !seen('door'), 'the menu still shows the room');
    p.click('toDaily'); await p.frames(2); assert.ok(seen('child') && seen('door')); quiet('daily'); p.click('leave'); p.click('quit');
    p.click('toWalk'); await p.frames(2); assert.ok(seen('child')); quiet('walk'); p.click('leave'); p.click('quit'); if (p.screen() !== 'menu') { p.$('landing').hidden || p.click('landKeep'); }
    p.click('toBuild'); quiet('build'); p.click('test'); for (let n = 0; n < 200 && p.$('buildPlay').disabled; n++) await beat(); p.click('buildPlay'); await p.frames(1); assert.equal(p.screen(), 'game'); assert.ok(seen('child') && !seen('title')); quiet('own room'); p.click('leave'); p.click('quit');
    if (p.screen() === 'build') p.doc.querySelector('#build .backBtn').click(); p.click('toBook'); quiet('book'); const hat = p.$('hats').querySelectorAll('button').find(b => !b.disabled && b.getAttribute('aria-pressed') === 'false'); hat.click(); p.doc.querySelector('#book .backBtn').click(); await p.frames(1); assert.notEqual(globalThis.paperView.parts.seen.find(x => x.kind === 'title').hat, 'none');
  }
});
await scene('no WebGL and no 2D picture: only then the page says that it cannot draw', async () => {
  globalThis.noPen = true; try { const p = await open({ view: false }); assert.equal(p.$('warning').textContent, tables.en.nogl); p.click('play'); press(p, 1); assert.equal(p.$('board').hidden, false); } finally { globalThis.noPen = false; }
});
await scene('a 3D picture that is lost for good: paper takes over where the player is, and one that comes back does not', async () => {
  const wait = globalThis.setTimeout, late = []; globalThis.setTimeout = (fn, ms, ...a) => (ms === 2000 ? (late.push(fn), late.length) : wait(fn, ms, ...a)); const clear = globalThis.clearTimeout; globalThis.clearTimeout = id => { if (typeof id === 'number') late.length = 0; else clear(id); };
  try {
    globalThis.paperView = null; const p = await open({ storage: kept({ rooms: all(), told: 1 }) }); enter(p, 0, 2); press(p, path(p)[0]); const at = p.st;
    p.$('stage').dispatch('webglcontextlost'); assert.equal(late.length, 1); p.$('stage').dispatch('webglcontextrestored'); assert.equal(late.length, 0); assert.equal(globalThis.paperView, null);
    p.$('stage').dispatch('webglcontextlost'); late.shift()(); assert.ok(globalThis.paperView); await p.frames(2); const { seen } = globalThis.paperView.parts, find = kind => seen.find(x => x.kind === kind)?.i;
    assert.deepEqual([find('child'), find('shade')], [at.k, at.s]); assert.equal(p.$('stage').parent, p.$('board')); assert.equal(p.$('board').children.filter(x => x.tag === 'canvas').length, 1); assert.equal(p.$('warning').hidden, true);
    // A tap on the new picture still walks.
    const next = solve(globalThis.paperView.parts.room, { ...at, last: undefined }).path.find(a => a < 4), cell = at.k + [-globalThis.paperView.parts.room.w, 1, globalThis.paperView.parts.room.w, -1][next], [x, y] = globalThis.paperView.spot(cell);
    for (const type of ['pointerdown', 'pointerup']) p.$('board').dispatch(type, { clientX: x, clientY: y + 30, pointerId: 1 }); await p.frames(1); assert.equal(globalThis.paperView.parts.state.last.act, next); assert.equal(globalThis.paperView.parts.state.t, at.t + 1);
  } finally { globalThis.setTimeout = wait; globalThis.clearTimeout = clear; }
});

await scene('picture: Options changes it in the middle of a room and back, the choice is kept, and nothing of the try is lost', async () => {
  for (const lang of ['en', 'tr']) {
    const w = tables[lang], storage = kept({ rooms: all(), told: 1 }), row = p => p.$('prefs').children.find(r => r.children[0].textContent === w.set_picture + ':'), pick = (p, v) => row(p).querySelectorAll('button').find(b => b.textContent === w['pic_' + v]).click(), on = p => row(p).querySelectorAll('button').filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.textContent), back = p => p.doc.querySelector('#options .backBtn').click();
    globalThis.paperView = null; let p = await open({ query: '?lang=' + lang, storage }); enter(p, 0, 2); press(p, path(p)[0]); const at = p.st, solidCanvas = p.$('stage');
    p.click('leave'); assert.deepEqual(on(p), [w.pic_3d]); assert.equal(globalThis.paperView, null); pick(p, 'paper'); assert.deepEqual(on(p), [w.pic_paper]); back(p); await p.frames(2);
    const paperCanvas = p.$('stage'), { seen, state } = globalThis.paperView.parts; assert.notEqual(paperCanvas, solidCanvas); assert.equal(paperCanvas.parent, p.$('board')); assert.equal(state.t, at.t); assert.deepEqual(['child', 'shade'].map(k => seen.find(x => x.kind === k).i), [at.k, at.s]);
    // A 3D picture lost while paper is in use changes nothing on the screen.
    p.click('leave'); pick(p, '3d'); back(p); assert.equal(p.$('stage'), solidCanvas); assert.equal(p.$('stage').parent, p.$('board')); assert.equal(p.st.t, at.t); assert.equal(p.$('board').children.filter(x => x.tag === 'canvas').length, 1);
    p.click('leave'); pick(p, 'paper'); back(p); assert.equal(p.$('stage'), paperCanvas); solidCanvas.dispatch('webglcontextlost'); assert.equal(p.$('stage'), paperCanvas); assert.equal(p.$('warning').hidden, true);
    p.click('leave'); pick(p, '3d'); assert.notEqual(p.$('stage'), solidCanvas); assert.deepEqual(on(p), [w.pic_3d]); pick(p, 'paper'); back(p);
    // Lost while 3D is in use, then paper before the two seconds are over: 3D is made anew. One that came back is used again.
    p.click('leave'); pick(p, '3d'); const lost = p.$('stage'); lost.dispatch('webglcontextlost'); pick(p, 'paper'); pick(p, '3d'); const fresh = p.$('stage'); assert.notEqual(fresh, lost);
    pick(p, 'paper'); fresh.dispatch('webglcontextlost'); fresh.dispatch('webglcontextrestored'); pick(p, '3d'); assert.equal(p.$('stage'), fresh); pick(p, 'paper'); back(p);
    // The next visit starts on paper.
    globalThis.paperView = null; p = await open({ query: '?lang=' + lang, storage }); assert.ok(globalThis.paperView); await p.frames(1); assert.ok(globalThis.paperView.parts.seen.some(x => x.kind === 'title'));
  }
});
await scene('picture: no choice is offered when this browser cannot draw in 3D', async () => {
  const p = await open({ view: false, storage: kept({ rooms: all(), told: 1 }) }); enter(p, 0, 0); p.click('leave'); assert.ok(p.$('prefs').children.length >= 5); assert.ok(!p.$('prefs').textContent.includes(tables.en.set_picture + ':'));
});

Math.random = random;
assert.deepEqual(failed, []);
console.log('page: ' + ran + ' scenes passed');

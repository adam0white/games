// Runs the real page in Node on a stand-in browser (page-stub.mjs). No layout, no WebGL: how things look is not checked here.
// check.mjs runs it at the end. Alone: node experiments/shadow/page-check.mjs
import assert from 'node:assert/strict';
import { open } from './page-stub.mjs';
import { solve } from './sim.js';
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
  const { walk, medals, stickers, ...rest } = p.save(); assert.equal(walk, 1); const { walk: _, medals: m, stickers: s, ...was } = old; assert.deepEqual(rest, { v: 1, ...was });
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

Math.random = random;
assert.deepEqual(failed, []);
console.log('page: ' + ran + ' scenes passed');

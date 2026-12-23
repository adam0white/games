// The real touch.js under the real coach.js: orders are given with fingers on the pitch, and the page around it has to follow.
// Node, on the stand-in browser of page-stub.mjs with the parts added that the pitch needs. No WebGL, so touch.js shows its
// plain pitch: the 3D picture, the film and the look are not checked here. Alone: node experiments/substitute/joined-check.mjs
import assert from 'node:assert/strict';
globalThis.realPitch = true;      // coach-stub.mjs leaves touch.js in place
const { coach, KEY } = await import('./coach-stub.mjs');
import { council, orders, play, reply } from './v3.js';
import { choose, every } from './v3-bots.js';
import * as path from './path.js';

const W = 360, H = 460;
globalThis.ResizeObserver = class { observe() {} disconnect() {} };
// What the stand-in lacks: markup set as text, sizes, and events that climb to the pitch.
function grow(proto) {
  if (Object.hasOwn(proto, 'clientWidth')) return;
  const none = ['path', 'circle', 'i/'];
  Object.defineProperties(proto, {
    innerHTML:{ get() { return this.kids.length || this.words ? this.html ?? '' : ''; }, set(v) {
      this.replaceChildren(); this.html = String(v); const stack = [this];
      for (const [, end, tag, attrs, words] of this.html.matchAll(/<(\/?)([a-z0-9]+)([^>]*)>|([^<]+)/gi)) {
        if (words) { stack.at(-1).append(words.replace(/&nbsp;/g, '\u00a0')); continue; } if (end) { stack.pop(); continue; }
        const n = document.createElement(tag); for (const [, k, a = ''] of attrs.matchAll(/([\w-]+)(?:="([^"]*)")?/g)) { n.attrs[k] = a; if (k.startsWith('data-')) n.dataset[k.slice(5)] = a; }
        stack.at(-1).append(n); if (!attrs.endsWith('/') && !none.includes(tag)) stack.push(n);
      }
    } },
    clientWidth:{ get() { return W; } }, clientHeight:{ get() { return H; } }, offsetWidth:{ get() { return 100; } }, offsetHeight:{ get() { return 60; } }, scrollWidth:{ get() { return 0; } },
    firstChild:{ get() { return this.kids[0] ?? null; } }, lastChild:{ get() { return this.kids.at(-1) ?? null; } }, firstElementChild:{ get() { return this.kids[0] ?? null; } },
  });
  proto.getBoundingClientRect = () => ({ left:0, top:0, width:W, height:H });
  proto.contains = function (n) { for (; n; n = n.parent) if (n === this) return true; return false; };
}
await coach().catch(() => {}); grow(Object.getPrototypeOf(document.createElement('i')));      // the first page only gives the class of its nodes
const tick = () => new Promise(r => setImmediate(r));
async function start(options) {
  const p = await coach(options);
  const box = () => p.$('pitch').querySelector('.tch'), one = c => box().querySelector('.tch-' + c), cell = at => box().querySelectorAll('.tch-sq').find(b => String(b.dataset.at) === String(at));
  const css = b => Object.fromEntries(b.style.cssText.split(';').filter(Boolean).map(x => x.split(':')).map(([k, v]) => [k, parseFloat(v)]));
  // One touch as a browser sends it: down, up, and a click on whatever lies under the finger by then.
  async function finger(target, x, y, landed = () => target) {
    const e = { pointerId:1, isPrimary:true, button:0, clientX:x, clientY:y };
    p.clock.now += 700; box().dispatch('pointerdown', { ...e, target }); p.clock.now += 60; p.win.dispatch('pointerup', { ...e, target }); box().dispatch('click', { ...e, target:landed() }); await tick();
  }
  const tap = (at, landed) => { const c = css(cell(at)); return finger(cell(at), c.left + c.width / 2, c.top + c.height / 2, landed); };
  const press = b => finger(b, -50, -50);
  return Object.assign(p, { box, one, cell, tap, press,
    score:() => one('score').textContent, line:() => one('line').textContent, bubble:() => box().querySelector('.bb'),
    // The orders of one play by touch, then Play.
    async give(s, { calls, sub = null }) {
      if (sub) { await press(one('bench').querySelectorAll('button')[sub[1]]); await tap(s.pos[sub[0]]); }
      for (const [k, o] of calls.entries()) if (o !== 'hold') { await tap(s.pos[k]); await tap(o === 'shoot' ? 'goal' : o.startsWith('pass') ? s.pos[+o[4]] : o); }
      await press(one('go')); await tick();
    },
    // The result stays 1.5 s or until the next touch.
    async close() { await press(one('go')); } });
}
const failed = [], from = process.hrtime.bigint(); let ran = 0;
const scene = async (name, run) => { ran++; try { await run(); } catch (e) { failed.push(name + ': ' + String(e.stack).split('\n').slice(0, 8).join('\n   ')); } };
function answer(s) { for (const [calls] of every(s, council(s))) { const n = play(s, { calls, sub:null }); if (n.outcome === 'won') return [{ calls }]; if (!n.outcome) { const more = answer(n); if (more) return [{ calls }, ...more]; } } return null; }
const done = id => path.STEPS.slice(0, path.STEPS.findIndex(s => s.id === id)).map(s => s.id), first = path.STEPS.filter(s => s.kind === 'puzzle').slice(0, 4).map(s => s.id), m1 = path.STEPS.find(s => s.kind === 'match').id;
const at = id => path.setup({ ...path.fresh(), done:done(id) }, id, { seed:1 }), idle = s => { while (!s.outcome) s = play(s, { calls:s.on.map(() => 'hold'), sub:null }); return s; };
const kept = (p, open = {}) => new Map([[KEY, JSON.stringify({ v:1, p:{ ...path.fresh(), ...p }, open })]]);
const match = (seed, uid = 'x') => ({ uid, slot:'step:' + m1, kind:'step', step:m1, tries:1, from:path.setup({ ...path.fresh(), done:done(m1) }, m1, { seed }), moves:[], rev:1, at:Date.UTC(2027, 0, 2) });

await scene('the first puzzles, solved by touch, each lead to a card and to the next one', async () => {
  const p = await start(); p.click('go');
  for (const id of first) {
    assert.equal(p.screen(), 'play', id); let s = path.setup(p.save()?.p ?? path.fresh(), id, { seed:1 });
    for (const m of answer(s)) { await p.give(s, m); s = play(s, { sub:null, ...m }); }
    assert.ok(p.save().p.done.includes(id), id + ' is saved when Play is pressed'); assert.equal(p.screen(), 'play', 'the result is on the pitch first');
    await p.close(); assert.equal(p.screen(), 'end', id); assert.equal(p.text('outcome'), 'Solved'); assert.ok(p.$('pitch').querySelector('.tch').hidden);
    p.clock.now += 700; p.click('next');
  }
  assert.notEqual(p.screen(), 'end');
});
await scene('a whole match by touch: every play is saved as ordered, a reload goes on, the card shows the score', async () => {
  const storage = kept({ done:done(m1) }, { ['step:' + m1]:match(3) }); let p = await start({ storage }), s = match(3).from, n = 0; p.click('go');
  while (!s.outcome) {
    const m = choose(s); await p.give(s, m); s = play(s, m); n++;
    if (!s.outcome) { assert.deepEqual(p.save().open['step:' + m1].moves.at(-1).calls, m.calls, 'play ' + n); assert.equal(p.save().open['step:' + m1].moves.length, n); assert.match(p.score(), new RegExp(`^Play ${n + 1} of ${s.limit}.*${s.goals[0]} – ${s.goals[1]}$`)); }
    if (n === 2) { p = await start({ storage }); p.click('go'); assert.match(p.score(), /^Play 3 of/, 'after a reload'); }
  }
  await p.close(); assert.equal(p.screen(), 'end'); assert.equal(p.text('score'), `${s.goals[0]} : ${s.goals[1]}`); assert.equal(p.save().open['step:' + m1], undefined);
});
await scene('a lost puzzle says what happened, and Back one play returns to the pitch before it', async () => {
  const id = path.STEPS.find(x => x.kind === 'puzzle' && !x.guide && x.id !== first[0] && idle(at(x.id)).outcome === 'lost').id, p = await start({ storage:kept({ done:done(id) }) }); p.click('go'); let s = path.setup(p.save().p, id, { seed:1 });
  while (!s.outcome) { await p.give(s, { calls:s.on.map(() => 'hold') }); s = play(s, { calls:s.on.map(() => 'hold'), sub:null }); }
  await p.close(); assert.equal(s.outcome, 'lost'); assert.equal(p.screen(), 'end'); assert.equal(p.text('outcome'), 'Not this time'); assert.match(p.text('report'), /^\S.*\.$/);
  p.clock.now += 700; p.click('next'); assert.equal(p.screen(), 'play'); assert.match(p.score(), new RegExp(`Play ${s.turn} of ${s.limit}`));
});
await scene('a refusal stays open when the click of the same finger lands on its button', async () => {
  // The first step to a square that somebody refuses, on whatever step of the path it is.
  let found; for (const x of path.STEPS) { if (x.kind !== 'puzzle' || x.guide) continue; const s = at(x.id); s.on.forEach((_, k) => { for (const o of orders(s, k)) if (!found && !isNaN(o) && reply(s, k, o).cause) found = { id:x.id, s, k, o:+o }; }); if (found) break; }
  const { id, s, k, o } = found, p = await start({ storage:kept({ done:done(id) }) }); p.click('go');
  await p.tap(s.pos[k]); await p.tap(o, () => p.bubble()?.querySelector('[data-b=let]') ?? p.cell(o));
  assert.ok(p.bubble(), 'the refusal is shown'); assert.match(p.line(), /says no/);
  await p.press(p.bubble().querySelector('[data-b=let]')); assert.equal(p.bubble(), null); assert.doesNotMatch(p.line(), /says no/);
});
await scene('the menu opens the pause card, and Continue comes back to the same play', async () => {
  const p = await start({ storage:kept({ done:done(m1) }, { ['step:' + m1]:match(5) }) }); p.click('go'); await p.press(p.one('menu')); assert.equal(p.screen(), 'pause'); p.click('resume'); assert.equal(p.screen(), 'play'); assert.match(p.score(), /^Play 1 of/);
});
await scene('a change by touch: the one from the bench takes the square and the order, the save holds it', async () => {
  const id = path.STEPS.find(x => x.kind === 'puzzle' && path.setup({ ...path.fresh(), done:done(x.id) }, x.id, { seed:1 }).subs)?.id; assert.ok(id);
  const p = await start({ storage:kept({ done:done(id) }) }); p.click('go'); const s = path.setup(p.save().p, id, { seed:1 }), calls = s.on.map(() => 'hold');
  await p.give(s, { calls, sub:[1, 0] }); const kept1 = p.save().open['step:' + id].moves; assert.deepEqual(kept1, [{ calls, sub:[1, 0] }]);
});
for (const lang of ['en', 'tr']) await scene(lang + ': a lost match, its moment solved by touch, the heart given, back on the path', async () => {
  let p, seed = 0, s; const hold = x => ({ calls:x.on.map(() => 'hold'), sub:null });
  for (; !p?.seen('moment') && seed < 30; seed++) {
    s = match(seed).from; p = await start({ query:'?lang=' + lang, storage:kept({ done:done(m1) }, { ['step:' + m1]:match(seed, 'm' + seed) }) }); p.click('go');
    while (!s.outcome) { await p.give(s, hold(s)); s = play(s, hold(s)); } await p.close();
    if (p.seen('moment') && !answer(p.save().moment.state)) p = null;
  }
  assert.ok(p?.seen('moment')); const m = p.save().moment; s = m.state; p.clock.now += 700; p.click('next'); assert.equal(p.screen(), 'play');
  for (const x of answer(s)) { await p.give(s, x); s = play(s, { sub:null, ...x }); } await p.close();
  assert.equal(p.screen(), 'end'); assert.ok(p.seen('gift')); assert.ok(!p.seen('toPath'), 'the card waits for the heart');
  p.click('gift-' + m.state.on[0]); assert.equal(p.save().moment, null); assert.ok(p.seen('toPath')); p.click('toPath'); assert.equal(p.screen(), 'path'); assert.ok(!p.seen('momentGo'));
});
if (failed.length) { console.error(`joined: ${failed.length} of ${ran} scenes failed\n` + failed.join('\n')); process.exit(1); }
console.log(`joined: ${ran} scenes passed in ${(Number(process.hrtime.bigint() - from) / 1e9).toFixed(1)} s`);
process.exit(0);

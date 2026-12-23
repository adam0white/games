// The real touch.js under the real coach.js: orders are given with fingers on the pitch, and the page around it has to follow.
// Node, on the stand-in browser of page-stub.mjs with the parts added that the pitch needs. No WebGL, so touch.js shows its
// plain pitch: the 3D picture, the film and the look are not checked here. Alone: node experiments/substitute/joined-check.mjs
import assert from 'node:assert/strict';
globalThis.realPitch = true;      // coach-stub.mjs leaves touch.js in place
const { coach, KEY } = await import('./coach-stub.mjs');
import * as v3 from './v3.js';
const { council, orders, play, reply } = v3;
import { choose, every } from './v3-bots.js';
import * as path from './path.js';

const W = 360, H = 460;
globalThis.cancelAnimationFrame = () => {}; globalThis.ResizeObserver = class { observe() {} disconnect() {} };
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
    clientWidth:{ get() { return W; } }, clientHeight:{ configurable:true, get() { return H; } }, offsetWidth:{ get() { return 100; } }, offsetHeight:{ get() { return 60; } }, scrollWidth:{ get() { return 0; } },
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

// ----- the 3D pitch without a screen: the real v3-stage.js and three.js on a WebGL that draws nothing. What is read back is the scene
// itself: every figure the state has on the pitch must be shown, stand on its square, and have its size.
function noGL(canvas) {
  const known = { getExtension:() => null, getContextAttributes:() => ({}), getShaderPrecisionFormat:() => ({ precision:23, rangeMin:127, rangeMax:127 }), isContextLost:() => false, getShaderInfoLog:() => '', getProgramInfoLog:() => '', getError:() => 0, checkFramebufferStatus:() => 36053,
    getParameter:n => /VERSION/.test(n) ? 'WebGL 2.0' : /_BOX|VIEWPORT/.test(n) ? [0, 0, 1, 1] : 4096, getProgramParameter:(_, n) => /ACTIVE/.test(n) ? 0 : true, getShaderParameter:() => true, canvas };
  return new Proxy(known, { get:(o, k) => k in o ? o[k] : typeof k === 'string' && k === k.toUpperCase() ? k : o[k] = () => ({}) });
}
const draw2d = new Proxy({}, { get:(o, k) => k in o ? o[k] : () => ({ addColorStop() {} }), set:(o, k, v) => { o[k] = v; return true; } });
async function pitch3d(height, options = {}, lang = 'en') {
  const p = await start(options), proto = Object.getPrototypeOf(document.createElement('i')), blank = proto.getContext, tall = Object.getOwnPropertyDescriptor(proto, 'clientHeight'), errors = [];
  Object.defineProperty(proto, 'clientHeight', { configurable:true, get:() => height });
  proto.getContext = function (kind) { return kind === '2d' ? draw2d : this.gl ??= noGL(this); };
  const { playScreen } = await import('./touch.js'), root = document.createElement('main'); document.body.append(root);
  let state, ended = 0; const screen = playScreen(root, { lang, setting:n => n === 'sound' ? 'off' : options.still ? 'still' : 'full', onState:s => { state = s; }, onEnd:() => { ended++; } });
  const one = c => root.querySelector('.tch-' + c), box = root.querySelector('.tch'), press = b => { p.clock.now += 700; box.dispatch('click', { target:b }); };
  const cell = q => root.querySelectorAll('.tch-sq').find(b => String(b.dataset.at) === String(q));
  const look = (what, s = state) => {
    const { seen, spots, film } = screen.peek(), wrong = []; assert.ok(seen, 'the 3D pitch is in use'); assert.equal(film, false, what + ': the film is over');
    for (const [id, q] of [...s.on.map((x, k) => ['p' + x, s.pos[k]]), ...s.opp.map((x, i) => ['o' + i, x])]) {
      const f = seen[id], c = spots[q]; if (!f) { wrong.push(id + ' is missing'); continue; }
      const size = f.foot[1] - f.head[1], [x, y] = f.foot;
      if (!f.shown) wrong.push(id + ' is not drawn'); if (x < c.l - 2 || x > c.r + 2 || y < c.t - 2 || y > c.b + 2) wrong.push(`${id} is not on its square ${q}`);
      if (Math.abs(f.scale - 1) > .001 || size < (c.b - c.t) * .25 || size > (c.b - c.t) * 2) wrong.push(`${id} has the wrong size: ${size.toFixed(0)} px on a square of ${(c.b - c.t).toFixed(0)}, scale ${f.scale.toFixed(3)}`);
      for (const [a, b] of [f.foot, f.head]) if (a < 0 || a > W || b < 0 || b > height) wrong.push(id + ' is outside the view');
    }
    assert.deepEqual(wrong, [], what);
  };
  return { p, root, screen, one, cell, press, look, frames:n => p.frames(n), get state() { return state; }, get ended() { return ended; },
    open(s, view = {}) { state = s; screen.open(s, { kind:s.puzzle ? 'puzzle' : 'match', ...view }); },
    async play(skip = false) { press(one('go')); if (skip) press(one('go')); for (let i = 0; i < 40 && screen.peek().film; i++) { await (options.still ? new Promise(r => setTimeout(r, 20)) : tick()); await p.frames(5); } await tick(); await p.frames(45); },
    async change(k, b) { press(one('bench').querySelectorAll('button')[b]); press(cell(screen.state().pos[k])); await p.frames(40); await tick(); await p.frames(30); },
    done() { screen.dispose(); proto.getContext = blank; Object.defineProperty(proto, 'clientHeight', tall); } };
}
const five = [3,3,3,3,5];
for (const [height, still] of [[460, false], [600, false], [460, true]]) await scene(`every figure is drawn, on a pitch ${height} high${still ? ' without motion' : ''}`, async () => {
  const g = await pitch3d(height, { still }), m = (seed, more = {}) => v3.start({ team:3, seed, en:five, ...more });
  try {
    g.open(m(1)); await g.frames(30); g.look('a first match');
    await g.change(0, 0); g.look('a change that is planned', v3.swap(g.state, [0, 0])); await g.play(); g.look('the play after a change');
    g.open(m(2)); await g.frames(30); g.look('a new match with the player who went off');
    g.open(m(3, { on:[3,4,0], bench:[1,2] })); await g.frames(30); g.look('a new match with two from the bench');
    g.open(m(4, { on:[1,2,3], bench:[0,4] })); await g.frames(30); g.look('and once more');
    await g.play(true); g.look('a film that was skipped'); await g.change(1, 1); await g.play(true); g.look('a change and a skipped film');
    const resumed = g.state; g.screen.close(); g.open(m(5)); await g.frames(3); g.open(resumed); await g.frames(30); g.look('a match that is resumed');
    // A hidden tab gets no frames. Its film waits, and goes on when the tab is back.
    g.press(g.one('go')); await g.frames(4); document.hidden = true; document.dispatch('visibilitychange'); g.p.clock.now += 90000; document.hidden = false; document.dispatch('visibilitychange');
    for (let i = 0; i < 40 && g.screen.peek().film; i++) { await g.frames(5); await (still ? new Promise(r => setTimeout(r, 20)) : tick()); } await g.frames(45); g.look('a hidden tab');
    const z = v3.setPuzzle({ team:3, on:[0,4], bench:[1], pos:[7,15], opp:[11], jobs:['mark'], side:0, k:0, limit:3, en:[0,3,3,3,5], subs:1 });
    g.open(z, { canBack:true }); await g.frames(30); g.look('a puzzle'); await g.change(0, 0); await g.play(); g.look('a change in a puzzle'); g.screen.back(); await g.frames(45); g.look('Back one play', z);
    for (let seed = 6; seed < 9; seed++) { g.open(m(seed)); await g.frames(3); for (let n = 0; n < 10 && !g.state.outcome; n++) { if (n % 3 === 1 && g.state.subs) await g.change(n % 3, 0); await g.play(n % 2 > 0); if (!g.state.outcome) g.look(`match ${seed}, play ${n + 1}`); } }
  } finally { g.done(); }
});
// ----- passes to somebody who runs, and what is said at the moment of trying -----
const two = (more = {}) => v3.setPuzzle({ team:0, on:[2,0], bench:[], pos:[5,10], opp:[15], jobs:['keep'], side:0, k:0, limit:3, en:[3,3,3,3,5], ...more });
for (const lang of ['en', 'tr']) await scene(lang + ': a pass into a run goes to the ghost, to the figure and by drag, and is refused with its reason when it cannot work', async () => {
  const g = await pitch3d(600, { query:'?lang=' + lang }, lang), box = g.root.querySelector('.tch'), T = (await import('./touch-words.js')).words(lang);
  const ev = (type, x, y, target) => { const e = { pointerId:1, isPrimary:true, button:0, clientX:x, clientY:y, target }; type === 'down' ? box.dispatch('pointerdown', e) : g.p.win.dispatch('pointer' + type, e); };
  const spot = q => { const c = g.screen.peek().spots[q]; return [c.x, c.y - 6]; }, drag = async (a, b) => { g.p.clock.now += 700; ev('down', ...spot(a), g.cell(a)); await g.frames(2); ev('move', ...spot(b), g.cell(b)); ev('up', ...spot(b), g.cell(b)); await g.frames(2); };
  const tap = async q => { g.p.clock.now += 700; ev('down', ...spot(q), g.cell(q)); ev('up', ...spot(q), g.cell(q)); await g.frames(2); }, calls = () => [...g.screen.peek().calls], text = () => g.one('over').textContent + g.one('over').innerHTML;
  try {
    for (const way of ['tap the ghost', 'tap the figure', 'drag to the ghost', 'drag to the figure']) {
      g.open(two()); await g.frames(5); await drag(10, 9); assert.equal(calls()[1], '9', way + ': the run');
      const at = way.endsWith('ghost') ? 9 : 10; if (way.startsWith('tap')) { await tap(5); await tap(at); } else await drag(5, at);
      assert.deepEqual(calls(), ['pass1', '9'], way); await g.play(); assert.deepEqual([g.state.k, g.state.pos[1]], [1, 9], way + ': the ball is his');
    }
    for (const way of ['tap', 'drag']) {
      g.open(two()); await g.frames(5); await drag(10, 11); assert.equal(calls()[1], '11');
      if (way === 'tap') { await tap(5); assert.ok(g.cell(11).innerHTML.includes(T.dead.line), 'the pass is grey'); assert.ok(!g.cell(11).innerHTML.includes('>' + T.pass + '<')); await tap(11); } else await drag(5, 11);
      assert.equal(calls()[0], 'hold', way + ': no order'); assert.ok(text().includes(T.offLine('Umut', 'Efe', true)), way + ': the reason. ' + text());
    }
    // Ela measures from where the others stand now. Efe gets near only in this play, and that is said.
    const far = v3.setPuzzle({ team:0, on:[4,0], bench:[], pos:[0,10], opp:[15], jobs:['keep'], side:0, k:1, limit:3, en:[3,3,3,3,5] });
    g.open(far); await g.frames(5); const late = [6, 9].find(q => Math.abs(q % 4 - 0) + Math.abs((q >> 2) - 1) <= 2); assert.equal(v3.reply(far, 0, '4').cause, 'alone');
    await drag(10, late); await drag(0, 4); assert.equal(calls()[0], '4'); assert.ok(text().includes(T.ends.aloneLate('Ela', ['she','her','her'], 'Efe')), text());
  } finally { g.done(); }
});
await scene('the line after a play gives the result, and the first touch takes it away; nothing lies on the players', async () => {
  const g = await pitch3d(460); try { g.open(v3.start({ team:3, seed:4, en:five })); await g.frames(5); await g.play(); const p = () => g.one('line').kids[0]; assert.ok(p().className, 'the result is told'); assert.equal(g.one('over').innerHTML, '');
    const c = g.cell(0); g.p.clock.now += 700; g.root.querySelector('.tch').dispatch('pointerdown', { pointerId:1, isPrimary:true, button:0, clientX:300, clientY:300, target:c }); assert.equal(p().className, ''); g.p.win.dispatch('pointerup', { pointerId:1, clientX:300, clientY:300 }); } finally { g.done(); }
});

if (failed.length) { console.error(`joined: ${failed.length} of ${ran} scenes failed\n` + failed.join('\n')); process.exit(1); }
console.log(`joined: ${ran} scenes passed in ${(Number(process.hrtime.bigint() - from) / 1e9).toFixed(1)} s`);
process.exit(0);

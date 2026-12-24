// The real touch.js under the real coach.js: orders are given with fingers on the pitch, and the page around it has to follow.
// Node, on the stand-in browser of page-stub.mjs with the parts added that the pitch needs. No WebGL, so touch.js shows
// the pitch of v3-flat.js, except where a scene asks for the 3D one. How it looks is not checked here. Alone: node experiments/substitute/joined-check.mjs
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
    const e = { pointerId:1, isPrimary:true, button:0, detail:1, clientX:x, clientY:y };
    p.clock.now += 700; box().dispatch('pointerdown', { ...e, target }); p.clock.now += 60; p.win.dispatch('pointerup', { ...e, target }); box().dispatch('click', { ...e, target:landed() }); await tick();
  }
  const tap = (at, landed) => { const c = css(cell(at)); return finger(cell(at), c.left + c.width / 2, c.top + c.height / 2, landed); };
  const press = b => finger(b, -50, -50), byKey = b => { box().dispatch('click', { target:b, detail:0 }); return tick(); };
  return Object.assign(p, { box, one, cell, tap, press, byKey,
    score:() => one('score').textContent, line:() => one('line').textContent, bubble:() => box().querySelector('.ask'),
    // The orders of one play by touch, then Play.
    async give(s, { calls, sub = null }) {
      if (sub) { await press(one('bench').querySelectorAll('button')[sub[1]]); await tap(s.pos[sub[0]]); }
      for (const [k, o] of calls.entries()) if (o !== 'hold') { await tap(s.pos[k]); await tap(o === 'shoot' ? 'goal' : o.startsWith('pass') ? s.pos[+o[4]] : o); }
      await press(one('go')); if (one('go').classList.contains('skip')) await press(one('go')); await tick();      // the film is cut short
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
  assert.ok(p.bubble(), 'the refusal is shown'); assert.ok(p.line().includes('Choose another move')); assert.equal(p.one('over').innerHTML, '', 'nothing is written on the pitch');
  await p.press(p.bubble().querySelector('[data-b=let]')); assert.equal(p.bubble(), null);
  // Left alone it is gone at the next touch, the order stays, and the line says what Play would cost.
  await p.tap(s.pos[k]); await p.tap(o); assert.ok(p.bubble()); await p.press(p.one('line')); assert.equal(p.bubble(), null); assert.match(p.line(), /says no/);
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
  assert.ok(p?.seen('moment')); const m = p.save().moment; s = m.state; p.clock.now += 700; p.click('next'); assert.equal(p.screen(), 'play'); { const T = (await import('./touch-words.js')).words(lang), head = document.querySelector('.tch-score').textContent; assert.ok(head.includes(T.turn(1, s.limit - s.turn)), 'a moment counts its own plays: ' + head); }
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
  proto.getContext = function (kind) { return options.flat ? null : kind === '2d' ? draw2d : this.gl ??= noGL(this); };
  const { playScreen } = await import('./touch.js'), root = document.createElement('main'); document.body.append(root);
  let state, ended = 0, motion = options.still ? 'still' : 'full'; const screen = playScreen(root, { lang, setting:n => n === 'sound' ? 'off' : motion, onState:s => { state = s; }, onEnd:() => { ended++; } });
  const one = c => root.querySelector('.tch-' + c), box = root.querySelector('.tch'), press = b => { p.clock.now += 700; box.dispatch('click', { target:b, detail:0 }); };
  const cell = q => root.querySelectorAll('.tch-sq').find(b => String(b.dataset.at) === String(q));
  const look = (what, s = state) => {
    const { seen, spots, film } = screen.peek(), wrong = []; assert.ok(seen, 'the pitch can be read'); assert.equal(box.classList.contains('flat'), Boolean(options.flat), 'the pitch that was asked for'); assert.equal(film, false, what + ': the film is over');
    for (const [id, q] of [...s.on.map((x, k) => ['p' + x, s.pos[k]]), ...s.opp.map((x, i) => ['o' + i, x])]) {
      const f = seen[id], c = spots[q]; if (!f) { wrong.push(id + ' is missing'); continue; }
      const size = f.foot[1] - f.head[1], [x, y] = f.foot;
      if (!f.shown) wrong.push(id + ' is not drawn'); if (x < c.l - 2 || x > c.r + 2 || y < c.t - 2 || y > c.b + 2) wrong.push(`${id} is not on its square ${q}`);
      if (Math.abs(f.scale - 1) > .001 || size < (c.b - c.t) * .25 || size > (c.b - c.t) * 2) wrong.push(`${id} has the wrong size: ${size.toFixed(0)} px on a square of ${(c.b - c.t).toFixed(0)}, scale ${f.scale.toFixed(3)}`);
      for (const [a, b] of [f.foot, f.head]) if (a < 0 || a > W || b < 0 || b > height) wrong.push(id + ' is outside the view');
    }
    assert.deepEqual(wrong, [], what);
  };
  return { p, root, screen, one, set(m) { motion = m; }, cell, press, look, frames:n => p.frames(n), get state() { return state; }, get ended() { return ended; },
    open(s, view = {}) { state = s; screen.open(s, { kind:s.puzzle ? 'puzzle' : 'match', ...view }); },
    async play(skip = false) { press(one('go')); if (skip) press(one('go')); for (let i = 0; i < 40 && screen.peek().film; i++) { await (options.still ? new Promise(r => setTimeout(r, 20)) : tick()); await p.frames(5); } await tick(); await p.frames(45); },
    async change(k, b) { press(one('bench').querySelectorAll('button')[b]); press(cell(screen.state().pos[k])); await p.frames(40); await tick(); await p.frames(30); },
    done() { screen.dispose(); proto.getContext = blank; Object.defineProperty(proto, 'clientHeight', tall); } };
}
const five = [3,3,3,3,5];
for (const [height, still, flat] of [[420, false], [460, false], [600, false], [420, true], [420, false, true], [600, false, true], [420, true, true]]) await scene(`every figure is drawn, on a pitch ${height} high${still ? ' without motion' : ''}${flat ? ' and without WebGL' : ''}`, async () => {
  const g = await pitch3d(height, { still, flat }), m = (seed, more = {}) => v3.start({ team:3, seed, en:five, ...more });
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
// ----- the pitch without WebGL: everything a view can ask for is drawn, and a film moves, tells its sounds and always ends -----
await scene('without WebGL every arrow, mark, ghost, ring and number of a view is drawn', async () => {
  await start(); const { flatStage } = await import('./v3-flat.js'), svg = document.createElement('svg'), V = flatStage(svg, {}), all = (what, v) => svg.querySelectorAll(`[data-${what}]`).filter(n => n.attrs['data-' + what] === v); V.resize(360, 420);
  const styles = ['theirs1','theirs2','theirs3','run','order','refused','will','pass','shot'], kinds = ['lane','theirlane','danger','covered','safe','aim','take','place','no','will'];
  V.show({ team:2, figures:[...[0,1,2,3,4].map(i => ({ id:'p' + i, side:'us', look:i, square:i, hearts:1 })), ...['press','mark','keep','guard','mid'].map((job, i) => ({ id:'o' + i, side:'them', job, square:10 + i, ball:!i }))],
    arrows:styles.flatMap(style => [{ from:'p0', to:8, style }, { from:'o1', to:'p1', style, shut:true }, { from:'p2', to:'theirgoal:2', style }]), marks:[...kinds.flatMap((kind, i) => [{ square:i, kind }, { square:i, kind, hot:true }]), { square:'theirgoal:1', kind:'place' }], ghosts:['order','will','them'].map((tone, i) => ({ id:'p' + i, square:16 + i, tone })), numbers:[{ at:7, n:1, on:true }, { at:'ourgoal:2', n:2, shut:true }], rings:[{ at:'p3' }] });
  for (const x of styles) { assert.equal(all('arrow', x).length, 3, x); assert.equal(all('arrow', x).filter(n => 'data-shut' in n.attrs).length, 1); } for (const x of kinds) assert.equal(all('mark', x).length, x === 'place' ? 3 : 2, x);
  for (const x of ['p0','p1','p2']) assert.equal(all('ghost', x).length, 1); assert.equal(all('ring', 'p3').length, 1); for (const n of ['1','2']) assert.equal(all('number', n).length, 1); assert.ok(svg.querySelector('[data-holder]')); assert.ok([...svg.walk()].every(n => Object.values(n.attrs).every(x => !/NaN|undefined/.test(x))), 'every number is a number'); assert.equal(svg.querySelectorAll('[data-man]').length, 10); V.dispose();
});
await scene('without WebGL a film moves, tells its sounds, and ends on finish, on stop and when Movement is set to Little', async () => {
  const p = await start(), { flatStage } = await import('./v3-flat.js'), heard = [], svg = document.createElement('svg'), V = flatStage(svg, { cue:(what, side) => heard.push(what + ' ' + side) }); V.resize(360, 420);
  const at = (...f) => ({ team:0, figures:f.map(([id, square, ball]) => ({ id, side:id[0] === 'p' ? 'us' : 'them', look:+id[1], job:'mark', square, ball:Boolean(ball), hearts:1 })) }), run = async list => { let over = false; V.play(list).then(() => { over = true; }); await tick(); assert.equal(over, false, 'a film takes time'); return () => over; };
  V.show(at(['p0', 5, true], ['p1', 6], ['o0', 9])); let over = await run([{ do:'pass', id:'p0', to:'p1' }, { do:'move', id:'p0', to:9 }, { do:'shot', id:'p1' }, { do:'goal', id:'p1' }]); const from = V.seen().p0.foot[1]; await p.frames(18); assert.ok(V.seen().p0.foot[1] < from, 'he is on his way'); await p.frames(100); assert.ok(over()); assert.deepEqual(heard, ['pass us', 'run us', 'shot us', 'net us']);
  const cases = [['tackle', { id:'p0', on:'o0' }, 9, 5, 'p0'], ['stolen', { id:'o0', on:'p0' }, 9, 5, 'o0'], ['stolen', { id:'o0', on:'p0', stay:true }, 5, 9, 'o0'], ['cut', { id:'p0', to:'p1', by:'o0', at:10 }, 5, 10, 'o0'], ['shield', { id:'p0', from:'o0' }, 5, 9, 'p0'], ['stuck', { id:'p0', to:9 }, 5, 9, 'p0'], ['shake', { id:'p0' }, 5, 9, 'p0'], ['cheer', { side:'us' }, 5, 9, 'p0']];
  for (const [what, how] of [['finish', () => V.finish()], ['stop', () => { V.stop(); V.go(); }], ['Movement', () => { V.calm(true); V.calm(false); }], ['the last frame', () => p.frames(60)]]) for (const [name, args, ours, theirs, owner] of cases) {
    V.show(at(['p0', 5, name !== 'tackle'], ['p1', 6], ['o0', 9, name === 'tackle'])); over = await run([{ do:name, ...args }]); await p.frames(3); await how(); await tick(); assert.ok(over(), `${name} ends on ${what}`); const w = V.where(); assert.deepEqual([w.p0.sq, w.o0.sq, w.ball], [ours, theirs, owner], `${name}, ${what}`); assert.ok(w.p0.off < .01 && w.o0.off < .01, `${name}, ${what}: they stand on their squares`);
  }
  V.dispose();
});
// ----- passes to somebody who runs, and what is said at the moment of trying -----
const two = (more = {}) => v3.setPuzzle({ team:0, on:[2,0], bench:[], pos:[5,10], opp:[15], jobs:['keep'], side:0, k:0, limit:3, en:[3,3,3,3,5], ...more });
for (const lang of ['en', 'tr']) await scene(lang + ': a pass into a run goes to the ghost, to the figure and by drag; one that fails now can be ordered, says what is missing, and works when that is put right', async () => {
  const g = await pitch3d(600, { query:'?lang=' + lang }, lang), box = g.root.querySelector('.tch'), T = (await import('./touch-words.js')).words(lang);
  const ev = (type, x, y, target) => { const e = { pointerId:1, isPrimary:true, button:0, clientX:x, clientY:y, target }; type === 'down' ? box.dispatch('pointerdown', e) : g.p.win.dispatch('pointer' + type, e); };
  const spot = q => { const c = g.screen.peek().spots[q]; return [c.x, c.y - 6]; }, drag = async (a, b) => { g.p.clock.now += 700; ev('down', ...spot(a), g.cell(a)); await g.frames(2); ev('move', ...spot(b), g.cell(b)); ev('up', ...spot(b), g.cell(b)); await g.frames(2); };
  const tap = async q => { g.p.clock.now += 700; ev('down', ...spot(q), g.cell(q)); ev('up', ...spot(q), g.cell(q)); await g.frames(2); }, calls = () => [...g.screen.peek().calls], text = () => { assert.equal(g.one('over').innerHTML, '', 'no text on the pitch'); return g.one('line').textContent; };
  try {
    for (const way of ['tap the ghost', 'tap the figure', 'drag to the ghost', 'drag to the figure']) {
      g.open(two()); await g.frames(5); await drag(10, 9); assert.equal(calls()[1], '9', way + ': the run');
      const at = way.endsWith('ghost') ? 9 : 10; if (way.startsWith('tap')) { await tap(5); await tap(at); } else await drag(5, at);
      assert.deepEqual(calls(), ['pass1', '9'], way); await g.play(); assert.deepEqual([g.state.k, g.state.pos[1]], [1, 9], way + ': the ball is his');
    }
    for (const way of ['tap', 'drag']) {
      g.open(two()); await g.frames(5); await drag(10, 11); assert.equal(calls()[1], '11');
      if (way === 'tap') { await tap(5); assert.ok(g.cell(11).innerHTML.includes(T.dead.line('Efe')), 'the pass is grey'); assert.ok(!g.cell(11).innerHTML.includes(T.passTo('Efe'))); await tap(11); } else await drag(5, 11);
      assert.equal(calls()[0], 'pass1', way + ': the order stands'); assert.ok(text().includes(T.offLine('Umut', 'Efe', true)), way + ': the reason. ' + text()); assert.equal(g.one('orders').kids[0].className.trim(), 'dead');
      assert.ok(g.one('fore').textContent.includes(T.tell.noline('Umut', 'Efe')), 'and the forecast shows it'); await drag(10, 9); assert.deepEqual(calls(), ['pass1', '9']); assert.ok(g.one('fore').textContent.includes(T.tell.pass('Umut', 'Efe')), g.one('fore').textContent); assert.equal(g.one('orders').kids[0].className.trim(), 'set');
    }
    // Ela measures from where the others stand now. Efe gets near only in this play, and that is said.
    const far = v3.setPuzzle({ team:0, on:[4,0], bench:[], pos:[0,10], opp:[15], jobs:['keep'], side:0, k:1, limit:3, en:[3,3,3,3,5] });
    g.open(far); await g.frames(5); const late = [6, 9].find(q => Math.abs(q % 4 - 0) + Math.abs((q >> 2) - 1) <= 2); assert.equal(v3.reply(far, 0, '4').cause, 'alone');
    await drag(10, late); await drag(0, 4); assert.equal(calls()[0], '4'); assert.ok(text().includes(T.ends.aloneLate('Ela', ['she','her','her'], 'Efe')), text());
  } finally { g.done(); }
});
await scene('the line after a play gives the result, and the first touch takes it away; nothing lies on the players', async () => {
  const g = await pitch3d(460); try { g.open(v3.start({ team:3, seed:4, en:five })); await g.frames(5); await g.play(); const p = () => g.one('line').kids[0]; assert.ok(p().className, 'the result is told'); assert.equal(g.one('over').innerHTML, '');
    const c = g.cell(0); g.p.clock.now += 700; g.root.querySelector('.tch').dispatch('pointerdown', { pointerId:1, isPrimary:true, button:0, clientX:300, clientY:300, target:c }); assert.ok(!['good','bad','plain'].includes(p().className)); g.p.win.dispatch('pointerup', { pointerId:1, clientX:300, clientY:300 }); } finally { g.done(); }
});

// ----- one scene for each fault that was found by reading -----
// Fingers on a 3D pitch: down, moves and up are sent one by one.
function hand(g) {
  const box = g.root.querySelector('.tch'), xy = q => { if (Array.isArray(q)) return q; const c = g.screen.peek().spots[q]; return [c.x, c.y - 6]; };
  const send = (type, q) => { const [x, y] = xy(q), e = { pointerId:1, isPrimary:true, button:0, detail:1, clientX:x, clientY:y, target:Array.isArray(q) ? g.cell(0) : g.cell(q) }; type === 'down' || type === 'click' ? box.dispatch(type === 'down' ? 'pointerdown' : type, e) : g.p.win.dispatch('pointer' + type, e); };
  return { send, key:q => box.dispatch('click', { target:typeof q === 'object' ? q : g.cell(q), detail:0 }), async tap(q) { g.p.clock.now += 700; send('down', q); send('up', q); send('click', q); await g.frames(2); }, async drag(a, b) { g.p.clock.now += 700; send('down', a); send('move', b); send('up', b); await g.frames(2); }, calls:() => [...g.screen.peek().calls], line:() => g.one('line').textContent, fore:() => g.one('fore').textContent };
}
const pitch = async (name, run, height = 460, options = {}, lang = 'en') => scene(name, async () => { const g = await pitch3d(height, options, lang); try { await run(g, hand(g), (await import('./touch-words.js')).words(lang)); } finally { g.done(); } });
const alone = () => v3.setPuzzle({ team:0, on:[0], bench:[], pos:[10], opp:[14], jobs:['press'], side:0, k:0, limit:2, en:five });
await pitch('the place where the finger leaves the screen gives the order, not the last place that was reported', async (g, h) => {
  for (const [end, want] of [[11, '11'], [[355, 5], 'hold'], [[-40, 200], 'hold']]) { g.open(alone()); await g.frames(5); h.send('down', 10); h.send('move', 9); h.send('up', end); await g.frames(2); assert.deepEqual(h.calls(), [want], String(end)); g.p.clock.now += 700; }
  // Whoever is dragged stands in front of the square ahead: its label is under his head.
  for (const [k, from, to] of [[0, 5, 9], [0, 9, 13], [2, 9, 13], [0, 13, 9]]) { g.open(v3.setPuzzle({ team:0, on:[k], bench:[], pos:[from], opp:[19], jobs:['keep'], side:0, k:0, limit:2, en:five })); await g.frames(5); await h.drag(from, to); assert.deepEqual(h.calls(), [String(to)], `player ${k} from ${from} to ${to}`); }
  const s = v3.start({ team:3, seed:2, en:five }); g.open(s); await g.frames(5); const b = g.one('bench').querySelectorAll('button')[0], box = g.root.querySelector('.tch'), e = { pointerId:1, isPrimary:true, button:0, clientX:20, clientY:500, target:b };
  box.dispatch('pointerdown', e); h.send('move', s.pos[0]); h.send('up', s.pos[1]); await g.frames(2); assert.deepEqual(g.screen.peek().sub, [1, 0], 'from the bench too');
});
await pitch('an order by keyboard or screen reader counts at once after a touch, and the click of the finger itself does not', async (g, h) => {
  g.open(alone()); await g.frames(5); g.p.clock.now += 700; h.send('down', 10); h.send('up', 10); h.send('click', 10); assert.equal(g.screen.peek().sel, 0, 'the click of the finger changes nothing');
  g.p.clock.now += 100; h.key(9); assert.deepEqual(h.calls(), ['9'], 'a click with no finger, 100 ms later');
});
for (const lang of ['en', 'tr']) await pitch(lang + ': what is read about an order is what will happen', async (g, h, T) => {
  const s = v3.setPuzzle({ team:0, on:[0,4], bench:[], pos:[10,8], opp:[12], jobs:['press'], side:0, k:1, limit:2, en:five }), hold = async q => { g.p.clock.now += 700; h.send('down', q); await new Promise(r => setTimeout(r, 480)); const x = h.line(); h.send('up', q); await g.frames(2); return x; };
  g.open(s); await g.frames(5); await h.drag(10, 14); await h.tap(8); let x = await hold(14); assert.ok(x.includes(T.offLine('Ela', 'Efe', true)), x); assert.ok(!x.includes(T.does.pass('Ela', 'Efe')) && !x.includes(T.tell.pass('Ela', 'Efe')), x);
  // Both are sent to one square: the second is told that it is taken.
  const both = v3.setPuzzle({ team:0, on:[0,2], bench:[], pos:[10,8], opp:[19], jobs:['keep'], side:0, k:0, limit:2, en:five }); g.open(both); await g.frames(5); await h.drag(10, 9); await h.tap(8); x = await hold(9);
  assert.ok(x.includes(T.stuck('Umut', 'L3', 'Efe')), x); assert.ok(!x.includes(T.does.move('Umut', '', 0)), x);
  await h.drag(8, 9); assert.deepEqual(h.calls(), ['9', '9']); assert.ok(h.line().includes(T.stuck('Umut', 'L3', 'Efe')), h.line());
}, 600, { query:'?lang=' + lang }, lang);
await pitch('no forecast before the order that a lesson asks for, and its own label while nobody has an order', async (g, h, T) => {
  const text = 'Take Efe one square to the side.'; g.open(alone(), { guide:{ k:0, orders:['9','11'], text } }); await g.frames(5); assert.equal(h.fore(), T.before + T.need('Efe')); assert.ok(h.line().includes(text)); h.key(g.one('go')); assert.equal(g.screen.peek().film, false); assert.ok(h.line().includes(text));
  await h.drag(10, 9); assert.ok(h.fore().startsWith(T.ifPlay)); g.open(alone()); await g.frames(5); assert.ok(h.fore().startsWith(T.ifStay));
});
await pitch('a film ends when Movement is set to Little in the middle of a goal', async g => {
  const open = v3.setPuzzle({ team:0, on:[0], bench:[], pos:[9], opp:[19], jobs:['keep'], side:0, k:0, limit:2, en:five }); g.open(open); await g.frames(5); const h = hand(g); await h.tap(9); h.key(g.one('grid').kids[0]); assert.deepEqual(h.calls(), ['shoot']);
  g.press(g.one('go')); await g.frames(12); assert.ok(g.screen.peek().film); g.set('still'); g.screen.refresh(); await g.frames(60); assert.equal(g.screen.peek().film, false);
});
await pitch('stop() frees the graphics card and asks for no frames, a film is over, the end waits for go()', async g => {
  g.open(v3.start({ team:3, seed:1, en:five })); await g.frames(20); const full = g.screen.peek().stats.geometries, asked = () => { let n = 0; const old = globalThis.requestAnimationFrame; globalThis.requestAnimationFrame = f => { n++; return old(f); }; return async () => { await g.frames(10); globalThis.requestAnimationFrame = old; return n; }; };
  assert.ok(full > 10, 'geometries in use: ' + full); g.screen.stop(); let n = asked(); assert.equal(await n(), 0); assert.equal(g.screen.peek().stats.geometries, 0); g.screen.go(); await g.frames(20); g.look('after go()'); assert.ok(g.screen.peek().stats.geometries > 10);
  g.press(g.one('go')); await g.frames(5); g.screen.stop(); await tick(); assert.equal(g.screen.busy(), false); assert.equal(g.screen.state().turn, 1); g.screen.go(); await g.frames(20); g.look('a film that was stopped');
  g.open(v3.setPuzzle({ team:0, on:[0], bench:[], pos:[10], opp:[19], jobs:['keep'], side:0, k:0, limit:1, en:five }), { canBack:true }); await g.frames(5); g.press(g.one('go')); await g.frames(5); g.screen.stop(); await tick(); await new Promise(r => setTimeout(r, 1600)); assert.equal(g.ended, 0); g.screen.go(); await new Promise(r => setTimeout(r, 1600)); assert.equal(g.ended, 1);
  g.screen.stop(); assert.ok(g.screen.back()); await g.frames(20); g.look('Back one play after stop()', g.screen.state()); g.screen.close(); n = asked(); assert.equal(await n(), 0, 'closed');
  // The figures of every team are not kept.
  let most = 0; for (let team = 0; team < 6; team++) { g.open(v3.start({ team, seed:team, en:five })); await g.frames(20); most = Math.max(most, g.screen.peek().stats.geometries); g.screen.close(); } assert.ok(most <= full + 6, `${most} geometries after six teams, ${full} at the start`);
});
await pitch('Back one play after a reload, from the saved plays', async g => {
  const s0 = v3.setPuzzle({ team:0, on:[0,2], bench:[], pos:[1,3], opp:[19], jobs:['keep'], side:0, k:0, limit:4, en:five }), move = { sub:null, calls:['hold','hold'] }, s1 = v3.play(s0, move), s2 = v3.play(s1, move), back = g.one('back');
  g.open(s2, { canBack:true, history:[s0, s1] }); await g.frames(3); assert.equal(back.hidden, false); g.press(back); assert.equal(g.screen.state().turn, 1); g.press(back); assert.equal(g.screen.state().turn, 0); assert.equal(back.hidden, true);
  g.open(s2, { canBack:true, history:[s0] }); assert.equal(back.hidden, true, 'a history of another state is not used');
});
await pitch('the three orders stand below the pitch; a touch chooses the player, a second one takes the order back', async (g, h, T) => {
  g.open(two()); await g.frames(5); const chip = k => g.one('orders').kids[k]; assert.deepEqual([0, 1].map(k => chip(k).textContent), ['UmutStays', 'EfeStays']); await h.drag(10, 9); assert.equal(chip(1).textContent, 'EfeGoes to L3');
  h.key(chip(1)); assert.equal(g.screen.peek().sel, 1); assert.equal(chip(1).textContent, 'Efe' + T.clear); h.key(chip(1)); assert.deepEqual(h.calls(), ['hold', 'hold']); assert.equal(g.screen.peek().sel, -1); assert.equal(chip(1).textContent, 'EfeStays');
});
await pitch('a danger is red until an order solves it, then green, and the line stops repeating it', async (g, h) => {
  g.open(alone()); await g.frames(5); const kinds = () => g.screen.peek().drawn.marks.map(m => m.kind); assert.ok(kinds().includes('danger')); assert.match(h.line(), /takes the ball/); await h.drag(10, 9); assert.ok(!kinds().includes('danger') && kinds().includes('safe')); assert.match(h.line(), /cannot take the ball now/);
});
await pitch('a list of hints points at the next order when the one before is given', async (g, h) => {
  g.open(two()); await g.frames(5); g.screen.hint([{ k:1, order:'9', text:'First.' }, { k:0, order:'pass1', text:'Second.' }, { text:'Third.' }]); await g.frames(1); assert.equal(h.line(), 'First.'); await h.drag(10, 9); assert.equal(h.line(), 'Second.'); await h.drag(5, 9); assert.equal(h.line(), 'Third.');
});
for (const lang of ['en', 'tr']) await pitch(lang + ': on the screen a refusal at no heart costs nothing, and the last play says what is needed', async (g, h, T) => {
  const at = n => ({ ...v3.setPuzzle({ team:0, on:[0,2], bench:[], pos:[10,5], opp:[19], jobs:['keep'], side:0, k:0, limit:3, en:five }), hearts:[n,1,1,1,1] });
  for (const n of [1, 0]) {
    g.open(at(n)); await g.frames(5); await h.drag(10, 5); const b = g.root.querySelector('[data-b=let]'); assert.ok(b, 'a refusal'); assert.equal(b.textContent, T.let(T.does.hold('Efe', '', 3), n)); assert.equal(b.textContent === T.does.hold('Efe', '', 3).replace(/\.$/, ''), n === 0, b.textContent);
    g.p.clock.now += 700; h.send('down', [180, 300]); h.send('up', [180, 300]); await g.frames(2); g.screen.refresh(); await g.frames(1); assert.equal(h.line(), T.noPlay('Efe', n)); assert.equal(h.fore().includes('Efe ♥−1'), n === 1, h.fore());
  }
  const s = v3.start({ team:3, seed:1, en:five }); for (const goals of [[1,0], [1,1], [0,1], [0,3]]) { g.open({ ...s, turn:s.limit - 1, goals }); await g.frames(3); assert.ok(h.line().startsWith(T.lastAim(goals[0] - goals[1])), h.line()); }
}, 460, { query:'?lang=' + lang }, lang);
await pitch('a refusal at no heart names no cost; every text of the screen exists in both languages', async (g, h, T) => {
  const { EN, TR } = await import('./touch-words.js'), keys = (o, p = '') => Object.entries(o).flatMap(([k, v]) => v && typeof v === 'object' ? keys(v, p + k + '.') : [p + k]); assert.deepEqual(keys(EN).sort(), keys(TR).sort());
  assert.ok(!/costs ♥1/.test(EN.noPlay('Ela', 0)) && /♥1/.test(EN.noPlay('Ela', 1)) && !/♥1/.test(TR.noPlay('Ela', 0))); assert.equal(EN.let(EN.does.hold('Ela'), 1), 'Ela stays, no heart lost'); assert.equal(EN.let(EN.does.hold('Ela'), 0), 'Ela stays'); void T;
});

for (const lang of ['en', 'tr']) await scene(lang + ': the lesson for three players points at one order after the other, then at the man who takes the pass, and is over once he is stopped', async () => {
  const p = await start({ query:'?lang=' + lang, storage:kept({ done:done('1.5') }) }), lead = path.STEPS.find(s => s.id === '1.5').lead.map(x => x.text[lang]), s = at('1.5'); p.click('go'); assert.equal(p.screen(), 'play');
  assert.ok(p.line().includes(lead[0]), p.line()); await p.tap(s.pos[0]); await p.tap(11); assert.ok(p.line().includes(lead[1]), p.line());
  await p.tap(s.pos[1]); await p.tap(11); assert.ok(p.line().includes(lead[2]), p.line()); await p.tap(s.pos[2]); await p.tap(9); assert.ok(!lead.some(x => p.line().includes(x)), p.line());
  await p.press(p.one('go')); await tick(); assert.equal(p.save().open['step:1.5'].moves.length, 1);
});
await pitch('a puzzle taken out of a match counts its own plays', async (g, h, T) => {
  g.open({ ...two(), turn:4, limit:6 }, { from:4 }); await g.frames(3); const head = () => g.one('score').textContent; assert.ok(head().includes(T.turn(1, 2)), head()); await g.play(); assert.ok(head().includes(T.turn(2, 2)), head());
});

if (failed.length) { console.error(`joined: ${failed.length} of ${ran} scenes failed\n` + failed.join('\n')); process.exit(1); }
console.log(`joined: ${ran} scenes passed in ${(Number(process.hrtime.bigint() - from) / 1e9).toFixed(1)} s`);
process.exit(0);

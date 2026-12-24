// The real touch.js under the real coach.js: orders are given with fingers on the pitch, and the page around it has to follow.
// Node, on the stand-in browser of page-stub.mjs with the parts added that the pitch needs. No WebGL, so touch.js shows
// the pitch of v3-flat.js, except where a scene asks for the 3D one. How it looks is not checked here. Alone: node experiments/substitute/joined-check.mjs
import assert from 'node:assert/strict';
globalThis.realPitch = true;      // coach-stub.mjs leaves touch.js in place
const { coach, KEY } = await import('./coach-stub.mjs');
import * as v3 from './v3.js';
const { council, orders, play, reply } = v3, passTo = o => o.startsWith('pass') ? +o[4] : -1;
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
      for (const [k, o] of calls.entries()) if (o !== 'hold') { await tap(s.pos[k]); const x = o.startsWith('pass') ? +o[4] : -1; await tap(o === 'shoot' ? 'goal' : x < 0 ? o : x < k && !isNaN(calls[x]) ? calls[x] : s.pos[x]); }      // a pass to somebody already sent on is given where he goes: his old square may ask what is meant
      await press(one('go')); if (one('go').classList.contains('skip')) await press(one('go')); await tick();      // the film is cut short
    },
    // The result stays 1.5 s or until the next touch.
    async close() { await press(one('go')); } });
}
const failed = [], from = process.hrtime.bigint(); let ran = 0;
const only = process.env.SCENE && new RegExp(process.env.SCENE);      // as in coach-check.mjs
const scene = async (name, run) => { if (only && !only.test(name)) return; ran++; try { await run(); } catch (e) { failed.push(name + ': ' + String(e.stack).split('\n').slice(0, 8).join('\n   ')); } };
// Only orders that nobody refuses: a refused one cannot be played.
const willing = s => council(s).map(x => Object.fromEntries(Object.entries(x).filter(([, r]) => !r.cause)));
function answer(s) { for (const [calls] of every(s, willing(s))) { const n = play(s, { calls, sub:null }); if (n.outcome === 'won') return [{ calls }]; if (!n.outcome) { const more = answer(n); if (more) return [{ calls }, ...more]; } } return null; }
const done = id => path.STEPS.slice(0, path.STEPS.findIndex(s => s.id === id)).map(s => s.id), first = path.STEPS.filter(s => s.kind === 'puzzle').slice(0, 4).map(s => s.id), m1 = path.STEPS.find(s => s.kind === 'match').id;
const at = id => path.setup({ ...path.fresh(), done:done(id) }, id, { seed:1 });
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
    const m = choose(s); m.calls = m.calls.map((o, k) => reply(v3.swap(s, m.sub), k, o).action); await p.give(s, m); s = play(s, m); n++;
    if (!s.outcome) { assert.deepEqual(p.save().open['step:' + m1].moves.at(-1).calls, m.calls, 'play ' + n); assert.equal(p.save().open['step:' + m1].moves.length, n); assert.match(p.score(), new RegExp(`^Play ${n + 1} of ${s.limit}.*${s.goals[0]} – ${s.goals[1]}$`)); }
    if (n === 2) { p = await start({ storage }); p.click('go'); assert.match(p.score(), /^Play 3 of/, 'after a reload'); }
  }
  await p.close(); assert.equal(p.screen(), 'end'); assert.equal(p.text('score'), `${s.goals[0]} : ${s.goals[1]}`); assert.equal(p.save().open['step:' + m1], undefined);
});
// A puzzle begun well and then lost by standing still: the last pitch from which it can be solved is not its start. With the start the card says Try again instead of Back (coach-check.mjs).
// all: every pitch; calls: what was ordered on each; good: the last one that can still be solved, with more than `gap` plays after it.
const slip = gap => { for (const { id } of path.STEPS.filter(x => x.kind === 'puzzle' && !x.guide)) { const way = answer(at(id)); for (let k = 1; way && k < way.length; k++) {
  const all = [at(id)], calls = []; while (!all.at(-1).outcome) { const s = all.at(-1); calls.push(calls.length < k ? way[calls.length].calls : s.on.map(() => 'hold')); all.push(play(s, { calls:calls.at(-1), sub:null })); }
  const good = all.findLastIndex(s => !s.outcome && answer(s)); if (all.at(-1).outcome === 'lost' && good >= 1 && all.length - 1 - good > gap) return { id, all, calls, good }; } } };
await scene('a lost puzzle says what happened, and Back returns to the last pitch from which it can still be solved', async () => {
  const hit = slip(0), { id } = hit, p = await start({ storage:kept({ done:done(id) }) }); p.click('go'); const s = hit.all.at(-1), seen = hit.all.slice(0, -1);
  for (const [i, x] of seen.entries()) await p.give(x, { calls:hit.calls[i] });
  await p.close(); assert.equal(s.outcome, 'lost'); assert.equal(p.screen(), 'end'); assert.equal(p.text('outcome'), 'Not this time'); assert.match(p.text('report'), /^\S.*\.$/);
  p.clock.now += 700; p.click('next'); assert.equal(p.screen(), 'play'); const good = seen.findLast(x => answer(x)); assert.ok(good); assert.match(p.score(), new RegExp(`Play ${good.turn + 1} of ${s.limit}`)); assert.equal(p.save().open['step:' + id].moves.length, good.turn, 'and it is saved');
});
await scene('the card at the end does not take the click of a finger that was still on the pitch', async () => {
  const p = await start(); p.click('go'); await p.give(at(first[0]), { calls:['shoot'] }); await p.close(); assert.equal(p.screen(), 'end');
  const click = detail => p.$('end').dispatch('click', { detail, target:p.$('toPath') }).defaultPrevented; assert.equal(click(1), true); assert.equal(click(0), false, 'a keyboard counts at once'); p.clock.now += 500; assert.equal(click(1), false);
});
await scene('after a reload in a lost position, Back still goes to the last pitch from which the puzzle can be solved', async () => {
  const hit = slip(1); assert.ok(hit, 'no such puzzle');
  const storage = kept({ done:done(hit.id) }), p = await start({ storage }); p.click('go'); for (const [i, s] of hit.all.slice(0, -2).entries()) await p.give(s, { calls:hit.calls[i] });
  const q = await start({ storage }); q.click('go'); const last = hit.all.at(-2); await q.give(last, { calls:hit.calls.at(-1) }); assert.equal(q.one('back').hidden, true, 'on Finished it would do nothing'); await q.close(); assert.equal(q.screen(), 'end');
  assert.equal(q.text('next'), `Back ${hit.all.length - 1 - hit.good} plays`); q.clock.now += 700; q.click('next'); assert.equal(q.screen(), 'play'); assert.equal(q.save().open['step:' + hit.id].moves.length, hit.good);
});
await scene('a refusal stays open when the click of the same finger lands on its button', async () => {
  // The first step to a square that somebody refuses, on whatever step of the path it is.
  let found; for (const x of path.STEPS) { if (x.kind !== 'puzzle' || x.guide) continue; const s = at(x.id); s.on.forEach((_, k) => { for (const o of orders(s, k)) if (!found && !isNaN(o) && reply(s, k, o).cause) found = { id:x.id, s, k, o:+o }; }); if (found) break; }
  const { id, s, k, o } = found, p = await start({ storage:kept({ done:done(id) }) }); p.click('go');
  await p.tap(s.pos[k]); await p.tap(o, () => p.bubble()?.querySelector('[data-b=let]') ?? p.cell(o));
  assert.ok(p.bubble(), 'the refusal is shown'); assert.ok(p.line().includes('Choose another move')); assert.equal(p.one('over').innerHTML, '', 'nothing is written on the pitch');
  await p.press(p.bubble().querySelector('[data-b=let]')); assert.equal(p.bubble(), null);
  // Left alone it stays, with the order, until the player chooses.
  await p.tap(s.pos[k]); await p.tap(o); assert.ok(p.bubble()); await p.press(p.one('line')); assert.ok(p.bubble(), 'still asked'); await p.press(p.one('go')); assert.ok(p.bubble()); assert.ok(!p.save().open['step:' + id]?.moves.length, 'and nothing is played');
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
  proto.getContext = function (kind) { return options.flat ? null : kind === '2d' ? draw2d : this.gl ??= options.gl?.(this) ?? noGL(this); };
  const { playScreen } = await import('./touch.js'), root = document.createElement('main'); document.body.append(root);
  let state, ended = 0, motion = options.still ? 'still' : 'full'; const screen = playScreen(root, { lang, setting:n => n === 'sound' ? 'off' : n === 'pace' ? options.pace : motion, onState:s => { state = s; }, onEnd:() => { ended++; } });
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
  const styles = ['theirs1','theirs2','theirs3','run','order','refused','will','pass','shot'], kinds = ['lane','theirlane','danger','covered','safe','aim','take','place','no','will','near'];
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
  const s0 = v3.setPuzzle({ team:0, on:[0,2], bench:[], pos:[1,3], opp:[19], jobs:['keep'], side:0, k:0, limit:5, en:five }), move = { sub:null, calls:['hold','hold'] }, s1 = v3.play(s0, move), s2 = v3.play(s1, move), back = g.one('back');
  g.open(s2, { canBack:true, history:[s0, s1] }); await g.frames(3); assert.equal(back.hidden, false); g.press(back); assert.equal(g.screen.state().turn, 1, 'five plays: the second position can still be solved'); g.press(back); assert.equal(g.screen.state().turn, 0); assert.equal(back.hidden, true);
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
// ----- a refused order stands until the player chooses; Play waits -----
const refuses = (n, more = {}) => ({ ...v3.setPuzzle({ team:0, on:[0,2], bench:[], pos:[10,5], opp:[19], jobs:['keep'], side:0, k:0, limit:3, en:five, ...more }), hearts:[n,1,1,1,1] });
for (const lang of ['en', 'tr']) await pitch(lang + ': Play does nothing over a refusal, the two ways out stay in the line, and the button tells what the forecast says', async (g, h, T) => {
  const chase = { opp:[14], jobs:['press'] };      // number 1 takes the ball when Efe stays
  for (const [n, more, d] of [[1, {}, 0], [0, {}, 1], [1, chase, -1], [0, chase, 0]]) {
    const s = refuses(n, more), what = `♥${n}, ${d}`; g.open(s); await g.frames(5); await h.drag(10, 5); const b = () => g.root.querySelector('[data-b=let]'); assert.ok(b(), 'a refusal'); assert.equal(h.calls()[0], 'pass1');
    assert.equal(v3.forecast(s, ['hold','hold']).hearts[0], d, what); assert.equal(b().textContent, T.let(T.does.hold('Efe', '', 3), d), what); assert.equal(/♥/.test(b().textContent), d !== 0); assert.ok(!/no heart|kalp gitmez/.test(b().textContent));
    g.press(g.one('go')); await g.frames(3); assert.equal(g.screen.peek().film, false, 'Play waits'); assert.equal(g.screen.state().turn, 0); assert.equal(g.one('go').attrs['aria-disabled'], 'true'); assert.ok(b(), 'still there after Play'); await tick(); await g.frames(40);
    g.p.clock.now += 700; h.send('down', [180, 300]); h.send('up', [180, 300]); await g.frames(2); g.p.clock.now += 700; h.key(g.one('fore')); await g.frames(1); h.send('down', [180, 300]); h.send('up', [180, 300]); g.screen.refresh(); await g.frames(1); assert.ok(b(), 'and after other touches');
    assert.ok(h.fore().startsWith(T.ifLet(T.does.hold('Efe').replace(/\.$/, ''))), h.fore()); assert.equal(h.fore().includes('Efe ♥'), d !== 0, h.fore());
    h.key(b()); await g.frames(1); assert.deepEqual(h.calls(), ['hold', 'hold']); assert.ok(!b()); assert.equal(g.one('go').attrs['aria-disabled'], 'false'); await g.play(); assert.equal(g.state.hearts[0], n + d, 'what the button said: ' + what);
  }
  g.open(refuses(1)); await g.frames(5); await h.drag(10, 5); h.key(g.root.querySelector('[data-b=other]')); assert.equal(g.screen.peek().sel, 0); assert.deepEqual(h.calls(), ['hold', 'hold']);
  const s = v3.start({ team:3, seed:1, en:five }); for (const goals of [[1,0], [1,1], [0,1], [0,3]]) { g.open({ ...s, turn:s.limit - 1, goals }); await g.frames(3); assert.ok(h.line().startsWith(T.lastAim(goals[0] - goals[1], false, true)), h.line()); }
}, 460, { query:'?lang=' + lang }, lang);
await pitch('no text speaks of insisting; every text of the screen exists in both languages; no lesson asks for an order that is refused', async () => {
  const { EN, TR } = await import('./touch-words.js'), keys = (o, p = '') => Object.entries(o).flatMap(([k, v]) => v && typeof v === 'object' ? keys(v, p + k + '.') : [p + k]); assert.deepEqual(keys(EN).sort(), keys(TR).sort());
  for (const x of [EN.noPlay('Ela', 0), EN.noPlay('Ela', 1), TR.noPlay('Ela', 1)]) assert.ok(!/anyway|costs|yine de|♥/i.test(x), x);
  for (const x of path.STEPS) if (x.guide?.orders) for (const o of x.guide.orders) assert.equal(reply(at(x.id), x.guide.k, o).cause, '', x.id + ' ' + o);
});
// ----- the finger that means the square, not the man on it -----
for (const lang of ['en', 'tr']) for (const way of ['drag', 'tap']) await pitch(`${lang}: the one with the ball is sent to a square that a team-mate leaves in this play: a question, no silent pass (${way})`, async (g, h, T) => {
  const leaves = (on, more = {}) => v3.setPuzzle({ team:0, on, bench:[], pos:[5,9], opp:[19], jobs:['keep'], side:0, k:0, limit:3, en:five, ...more }), go = async (a, b) => { if (way === 'drag') return h.drag(a, b); await h.tap(a); await h.tap(b); }, two = () => g.root.querySelectorAll('.two')[0]?.kids ?? [];
  g.open(leaves([2,0])); await g.frames(5); await h.drag(9, 10); assert.deepEqual(h.calls(), ['hold', '10']); await go(5, 9);
  assert.deepEqual(h.calls(), ['hold', '10'], 'no order is given'); assert.ok(h.line().includes(T.leaves('Umut', 'L3', 'Efe')), h.line()); assert.deepEqual(two().map(b => b.textContent), [T.passTo('Efe'), T.other]);
  h.key(two()[0]); await g.frames(2); assert.deepEqual(h.calls(), ['pass1', '10']); assert.equal(g.root.querySelector('.ask'), null);
  // Who would refuse the pass is not offered it, and says why.
  g.open(leaves([0,2], { pos:[9,13], k:0 })); await g.frames(5); await h.drag(13, 14); await go(9, 13); assert.deepEqual(h.calls(), ['hold', '14']); assert.deepEqual(two().map(b => b.textContent), [T.other]); assert.ok(h.line().includes(T.say.greedy('', 3)), h.line());
  g.press(g.one('go')); await g.frames(2); assert.ok(g.screen.peek().film, 'a question does not hold up Play');
}, 460, { query:'?lang=' + lang }, lang);
// ----- the line above the pitch -----
for (const lang of ['en', 'tr']) await pitch(lang + ': "Now press Play" only when the forecast is not bad for us', async (g, h, T) => {
  let bad = 0, good = 0; const { story } = await import('./touch.js');
  for (const x of path.STEPS.filter(x => x.kind === 'puzzle')) { const s = at(x.id); for (const k of v3.slots(s)) for (const o of orders(s, k)) {
    if (o === 'hold' || reply(s, k, o).cause || x.guide && (x.guide.k !== k || !x.guide.orders.includes(o))) continue; const calls = s.on.map((_, i) => i === k ? o : 'hold');
    g.open(s, x.guide ? { guide:{ ...x.guide, text:x.guide.text[lang] } } : {}); await h.tap(s.pos[k]); h.key(o === 'shoot' ? g.one('grid').kids[0] : g.cell(o.startsWith('pass') ? s.pos[+o[4]] : o)); if (h.calls()[k] !== o) continue; g.p.clock.now += 700; h.send('down', [180, 2]); h.send('up', [180, 2]); g.screen.refresh();
    const tone = story(s, v3.next(s, calls)).tone, says = h.line().includes(T.nowPlay); if (tone === 'bad') { bad++; assert.ok(!says, `${x.id} ${calls}: ${h.line()} / ${h.fore()}`); } else good += says;
  } }
  assert.ok(bad > 20 && good > 5, `${bad} bad, ${good} with Play`);
}, 460, { query:'?lang=' + lang }, lang);
await pitch('the first drill: the ghost is explained before the shot, the shot is faster, and no hearts are named', async (g, h, T) => {
  const x = path.STEPS[0], s = at(x.id); g.open(s, { guide:{ ...x.guide, text:x.guide.text.en } }); await g.frames(5); assert.ok(h.line().includes(T.ghostTip), h.line()); assert.equal(g.screen.peek().drawn.ghosts.length, 1);
  await h.tap(s.pos[0]); h.key(g.one('grid').kids[0]); assert.equal(h.line(), T.shotFirst + ' ' + T.nowPlay); assert.ok(!h.fore().includes('♥'), h.fore()); await g.play(); assert.equal(g.state.outcome, 'won'); assert.ok(!h.line().includes('♥'), h.line());
});
// ----- Back -----
await pitch('Back goes to the last position that can still be solved, and says how many plays that is', async (g, h, T) => {
  const s0 = v3.setPuzzle({ team:0, on:[0,2], bench:[], pos:[1,3], opp:[19], jobs:['keep'], side:0, k:0, limit:4, en:five }), move = { sub:null, calls:['hold','hold'] }, s1 = v3.play(s0, move), s2 = v3.play(s1, move), back = g.one('back');
  assert.ok(answer(s0) && !answer(s1)); g.open(s2, { canBack:true, history:[s0, s1] }); for (let i = 0; i < 40 && back.textContent === T.back; i++) await new Promise(r => setTimeout(r, 10)); assert.equal(back.textContent, T.backBy(2)); assert.equal(g.screen.backBy(), 2); g.press(back); assert.equal(g.screen.state().turn, 0); assert.equal(back.hidden, true); assert.ok(g.one('dock').classList.contains('keep'), 'its room is kept');
  // Pressed at once, before the search is over.
  g.open(s2, { canBack:true, history:[s0, s1] }); g.press(back); assert.equal(g.screen.state().turn, 0);
});
// ----- Ela, Umut, Kaan -----
for (const lang of ['en', 'tr']) await pitch(lang + ': Ela: the squares within two steps and who counts are shown, and her no says what is missing', async (g, h, T) => {
  const s = v3.setPuzzle({ team:0, on:[4,0,2], bench:[], pos:[4,10,5], opp:[19], jobs:['keep'], side:0, k:0, limit:3, en:five }), near = () => g.screen.peek().drawn.marks.filter(m => m.kind === 'near').map(m => m.square).sort((a, b) => a - b), rings = () => g.screen.peek().drawn.rings.filter(r => r.color === '#5ff0c0').map(r => r.at), within = q => Array.from({ length:20 }, (_, i) => i).filter(i => i !== q && v3.dist(i, q) <= 2);
  g.open(s); await g.frames(5); assert.deepEqual(near(), []); await h.tap(4); assert.deepEqual(near(), within(4)); assert.deepEqual(rings(), ['p2']);
  assert.equal(reply(s, 0, 'pass1').cause, 'alone'); assert.equal(v3.dist(4, 10), 3); await h.tap(10); assert.ok(h.line().includes(T.say.alone('', 0, { q:'Efe', d:3 })), h.line()); assert.match(h.line(), /3/); assert.deepEqual(rings(), ['p2'], 'while the refusal stands too');
  const lone = v3.setPuzzle({ team:0, on:[4,0], bench:[], pos:[4,10], opp:[19], jobs:['keep'], side:0, k:0, limit:3, en:five }); g.open(lone); await g.frames(5); assert.equal(reply(lone, 0, '0').cause, 'alone'); await h.drag(4, 0); assert.ok(h.line().includes(T.say.alone('', 0, { a:'K1', q:'Efe', d:4 })), h.line()); assert.deepEqual(near(), within(0), 'measured from the square she would go to');
}, 460, { query:'?lang=' + lang }, lang);
await pitch('a place is green only when the shot it opens would be taken; a tackle from two steps says why not', async (g, h, T) => {
  const s = v3.setPuzzle({ team:0, on:[3], bench:[], pos:[8], opp:[19], jobs:['keep'], side:0, k:0, limit:3, en:five }); g.open(s); await g.frames(5); assert.equal(v3.effect(s, ['hold'], 0, '12').tone, 'plain'); assert.equal(reply(v3.next(s, ['12']), 0, 'shoot').cause, 'again'); await h.tap(8); assert.ok(g.cell(12).innerHTML.includes('do plain'), g.cell(12).innerHTML);
  const d = v3.setPuzzle({ team:0, on:[3], bench:[], pos:[5], opp:[13], jobs:['press'], side:1, k:0, aim:'ball', limit:3, en:five }); g.open(d); await g.frames(5); await h.tap(5); await h.tap(13); assert.ok(h.line().includes(T.not.twoBall('Kaan')), h.line());
  const up = v3.setPuzzle({ team:0, on:[2], bench:[], pos:[9], opp:[19], jobs:['keep'], side:0, k:0, limit:3, en:five }); for (const [o, no] of [['10', ''], ['5', ''], ['13', 'safety']]) assert.equal(reply({ ...up, hearts:[1,1,1,1,1] }, 0, o).cause, no, 'only up, as the words say');
});

for (const lang of ['en', 'tr']) await pitch(lang + ': the keeper who follows a player says where he goes, also when nobody is up', async (g, h, T) => {
  // at: ours, the ball with the first. Where he really goes is read from the state after a play in which nobody moves.
  const seen = new Set(), col = v3.col;
  for (const at of [[9,14,2], [8,1,2], [11,0,1], [8,3,2], [9,6,0]]) for (const keeper of [16,17,18,19]) {
    const s = v3.setPuzzle({ team:4, on:[0,1,2], bench:[], pos:at, opp:[keeper], jobs:['guard'], side:0, k:0, limit:3, en:five }), to = s.intent.to[0], others = at.slice(1), top = Math.max(...others.map(v3.row));
    g.open(s); await g.frames(5); await h.tap(keeper); const says = h.line(), ball = says.includes(T.guardBall), man = says.includes(T.hisJob.guard); assert.ok(ball !== man, says); seen.add(ball);
    const toward = c => Math.sign(c - col(keeper)), aims = ball ? [col(at[0])] : others.filter(q => v3.row(q) === top).map(col); assert.ok(aims.some(c => toward(c) === col(to) - col(keeper)), `${at} keeper ${keeper} goes to ${to}: ${says}`);
  }
  assert.equal(seen.size, 2);
}, 460, { query:'?lang=' + lang }, lang);
await pitch('a finger still down when the pitch goes does not wake up later', async (g, h) => {
  const late = [], add = e => late.push(String(e)); process.on('uncaughtException', add);
  try { for (const end of ['stop', 'close']) { g.open(alone()); await g.frames(5); g.p.clock.now += 700; h.send('down', 10); g.screen[end](); await new Promise(r => setTimeout(r, 480)); }
    g.open(alone()); await g.frames(5); g.p.clock.now += 700; h.send('down', 10); const { dispose } = g.screen; dispose(); g.screen.dispose = () => {}; await new Promise(r => setTimeout(r, 480)); assert.deepEqual(late, []);
  } finally { process.off('uncaughtException', add); }
});
for (const lang of ['en', 'tr']) await pitch(lang + ': Nil says from which rows Efe can make it up, and he can from each of them', async (g, h, T) => {
  for (const [from, can] of [[2, true], [6, true], [10, false]]) { const s = v3.setPuzzle({ team:0, on:[0,1], bench:[], pos:[from, from + 1], opp:[16], jobs:['keep'], side:0, k:0, limit:3, en:five }); assert.equal(!reply(s, 0, 'pass1').cause, can, String(from)); }
  const s = v3.setPuzzle({ team:0, on:[1,0], bench:[], pos:[5,6], opp:[19], jobs:['keep'], side:0, k:0, limit:4, en:five, sore:[-1,0,-1,-1,-1] }); s.on = [1,0,2]; s.pos = [5,6,0]; g.open(s); await g.frames(5); assert.equal(reply(s, 0, 'pass1').cause, 'snub'); await h.drag(5, 6); assert.match(h.line(), lang === 'en' ? /from row 2 or lower/ : /2\. sırada ya da daha geride/);
}, 460, { query:'?lang=' + lang }, lang);
for (const lang of ['en', 'tr']) await scene(lang + ': the lesson for three players points at one order after the other, then at the man who takes the pass, and is over once he is stopped', async () => {
  const p = await start({ query:'?lang=' + lang, storage:kept({ done:done('1.5') }) }), lead = path.STEPS.find(s => s.id === '1.5').lead.map(x => x.text[lang]), s = at('1.5'); p.click('go'); assert.equal(p.screen(), 'play');
  assert.ok(p.line().includes(lead[0]), p.line()); await p.tap(s.pos[0]); await p.tap(11); assert.ok(p.line().includes(lead[1]), p.line());
  await p.tap(s.pos[1]); await p.tap(11); assert.ok(p.line().includes(lead[2]), p.line()); await p.tap(s.pos[2]); await p.tap(9); assert.ok(!lead.some(x => p.line().includes(x)), p.line());
  await p.press(p.one('go')); await tick(); assert.equal(p.save().open['step:1.5'].moves.length, 1);
});
for (const flat of [false, true]) for (const still of [false, true]) await scene(`the one from the bench shoots at once: his own film, sound and words${flat ? ', without WebGL' : ''}${still ? ', without motion' : ''}`, async () => {
  const g = await pitch3d(460, { flat, still }), { matchSound } = await import('./v3-sound.js'), one = matchSound(() => false), old = one.cue; let cues = []; one.cue = id => { cues.push(id); };
  const s = v3.setPuzzle({ team:0, on:[0], bench:[4], pos:[13], opp:[4], jobs:['keep'], side:0, k:0, limit:2, en:[1,3,3,3,5], subs:1 });
  try {
    g.open(s); await g.frames(5); await g.change(0, 0); cues = []; g.press(g.cell(13)); g.press(g.cell('goal')); assert.deepEqual(g.screen.peek().calls, ['shoot'], g.one('line').textContent); await g.play();
    assert.equal(g.state.outcome, 'won'); assert.deepEqual(cues.filter(x => ['fresh','shot','net','freshgoal'].includes(x)), ['fresh','shot','net','freshgoal']); assert.match(g.one('line').textContent, /came on from the bench/); if (!still) g.look('after the goal');
    g.open(v3.setPuzzle({ ...s, on:[4], bench:[0], subs:0, limit:2 })); await g.frames(5); cues = []; g.press(g.cell(13)); g.press(g.cell('goal')); await g.play(); assert.equal(g.state.outcome, 'won'); assert.ok(cues.includes('net') && !cues.includes('fresh') && !cues.includes('freshgoal'), 'an ordinary goal: ' + cues);
  } finally { one.cue = old; g.done(); }
});
await pitch('a puzzle taken out of a match counts its own plays', async (g, h, T) => {
  g.open({ ...two(), turn:4, limit:6 }, { from:4 }); await g.frames(3); const head = () => g.one('score').textContent; assert.ok(head().includes(T.turn(1, 2)), head()); await g.play(); assert.ok(head().includes(T.turn(2, 2)), head());
});
await scene('R4: Play looks like a button that works only while it does, and names or passes side by side get the narrow form', async () => {
  const g = await pitch3d(460), has = c => g.one('go').classList.contains(c); try {
    g.open(v3.start({ team:3, seed:4, en:five })); await g.frames(5); assert.ok(!has('wait'), 'nothing is missing');
    const a = path.setup(path.fresh(), path.STEPS[0].id); g.open(a, { guide:{ k:0, orders:['shoot'], text:'x' } }); await g.frames(5); assert.ok(has('wait'), 'an order is asked for first');
    const s = v3.setPuzzle({ met:['long','vision'], team:1, on:[1,0,2], bench:[], pos:[1,9,10], opp:[17,14], jobs:['keep','press'], side:0, k:0, limit:3, en:five, sore:[-1,-1,-1,-1,-1] }); g.open(s); await g.frames(5);
    for (const q of [9, 10]) assert.match(g.cell(q).innerHTML, /class="pl [^"]*tight/, 'names side by side'); assert.doesNotMatch(g.cell(1).innerHTML, /tight/);
  } finally { g.dispose?.(); }
});

// ----- round 5: a second input during a gesture, the picture that is lost, what an arrow and a label say -----
const five5 = [3,3,3,3,5], lostGL = c => new Proxy(noGL(c), { get:(o, k) => k === 'isContextLost' ? () => true : k === 'getContextAttributes' ? () => null : o[k] });
const benchDrag = (g, b, q) => { const btn = g.one('bench').querySelectorAll('button')[b], h = hand(g); g.p.clock.now += 700; g.root.querySelector('.tch').dispatch('pointerdown', { pointerId:1, isPrimary:true, button:0, clientX:20, clientY:500, target:btn }); h.send('move', q); return h; };
const escape = g => g.root.querySelector('.tch').dispatch('keydown', { key:'Escape', target:g.one('go') });
await pitch('R5 A3: Escape, or a second finger, during a change from the bench ends the change, and Play still works', async g => {
  for (const other of [() => escape(g), () => g.press(g.one('orders')?.querySelector('button') ?? g.cell(g.screen.state().pos[1])), () => g.press(g.one('bench').querySelectorAll('button')[0])]) {
    const s = v3.start({ team:3, seed:2, en:five5 }); g.open(s); await g.frames(5); const h = benchDrag(g, 0, s.pos[0]); assert.equal(g.screen.peek().coming, 0); other(); const now = g.screen.peek();
    h.send('up', s.pos[0]); await g.frames(3); const p = g.screen.peek(); assert.ok(!p.sub || p.sub.every(x => x >= 0), JSON.stringify(p.sub)); assert.deepEqual([p.sub, p.sel, p.coming], [now.sub, now.sel, now.coming], 'the finger that was down changes nothing');
    escape(g); g.p.clock.now += 700; await g.play(); assert.equal(g.screen.state().turn, 1, 'the play runs');
  }
});
await pitch('R5 S8: Back, Escape or Play by keyboard while a square is held does not leave a reading behind', async (g, h) => {
  const errors = [], on = e => errors.push(String(e)); process.on('uncaughtException', on);
  try { for (const what of ['back', 'escape', 'play']) {
    const st = path.STEPS.find(x => x.id === '1.6'); g.open(path.setup(path.fresh(), '1.6', { seed:1 }), { canBack:true }); await g.frames(5); await g.play(); const s = g.screen.state(); assert.equal(s.turn, 1); void st;
    g.p.clock.now += 700; g.press(g.cell(s.pos[0])); assert.equal(g.screen.peek().sel, 0); const m = g.screen.peek().places.find(o => !isNaN(o)); assert.ok(m, 'a square to hold');
    h.send('down', +m); if (what === 'back') g.press(g.one('back')); else if (what === 'escape') escape(g); else g.press(g.one('go'));
    await new Promise(r => setTimeout(r, 500)); assert.deepEqual(errors, [], what); assert.equal(g.screen.peek().note, '', what); h.send('up', +m); await g.frames(3); assert.deepEqual(g.screen.peek().sel, -1, what); if (what === 'play') { for (let i = 0; i < 40 && g.screen.peek().film; i++) await g.frames(5); }
  } } finally { process.off('uncaughtException', on); }
});
await pitch('R5 A10: the arrow of a pass ends where the pass arrives, also when the one who gets it is then pushed away', async g => {
  let pushed = 0; const s = path.setup({ ...path.fresh(), done:path.STEPS.slice(0, 4).map(x => x.id) }, '1.5', { seed:1 }); g.open(s); await g.frames(5);
  const umut = s.on.indexOf(2), ela = s.on.indexOf(4), to = 2 * 4 + 1; g.p.clock.now += 700; g.press(g.cell(s.pos[umut])); g.press(g.cell(s.pos[ela])); g.press(g.cell(s.pos[ela])); g.press(g.cell(to)); await g.frames(3);
  const { calls, drawn } = g.screen.peek(), n = v3.play(s, { calls, sub:null }), pass = n.events.find(e => e.t === 'pass'); assert.ok(pass, JSON.stringify(calls)); if (n.pos[pass.x] !== pass.at) pushed++;
  assert.equal(drawn.arrows.find(a => a.style === 'pass').to, pass.at); assert.equal(pushed, 1, 'the case of the review: she is pushed');
});
for (const lang of ['en', 'tr']) await pitch(lang + ' R5 A11: the label of a square says that they take the ball only when they do', async (g, h, T) => {
  let seen = 0; const open = s => { g.open(s); return g.frames(4); }, label = q => g.cell(q).getAttribute('aria-label');
  const one = async s => { await open(s); const n = v3.play(s, { calls:g.screen.peek().calls, sub:null }), rob = n.events.find(e => e.t === 'robbed'), sh = n.events.find(e => e.t === 'shield'); s.pos.forEach((q, k) => assert.equal(label(q).includes(T.red), rob?.k === k && rob.at === q, label(q)));
    for (let q = 0; q < 20; q++) if (label(q).includes(T.comes)) assert.ok(n.events.some(e => ['run','robbed','shield'].includes(e.t) && e.at === q), label(q)); if (sh) { seen++; assert.ok(label(sh.at).includes(T.comes)); } };
  await one(path.setup({ ...path.fresh(), done:path.STEPS.slice(0, path.STEPS.findIndex(x => x.id === '4.1')).map(x => x.id) }, '4.1', { seed:1 })); assert.equal(seen, 1, 'Umut keeps it');
  for (let seed = 0; seed < 20; seed++) await one(v3.start({ team:seed % 6, seed, en:five5 }));
}, 460, {}, lang);
await scene('R5 S10: what brings a heart back is true for whoever has none', async () => {
  let back = 0, lostIt = 0; for (let seed = 0; seed < 60; seed++) { let s = v3.start({ team:seed % 6, seed, en:five5 }); s = { ...s, hearts:s.hearts.map(() => 0) }; for (let i = 0; i < 4 && !s.outcome; i++) { const n = v3.play(s, { calls:s.on.map(() => 'hold'), sub:null }); s.on.forEach((id, k) => { if (s.hearts[id]) return; const gone = n.events.some(e => ['robbed','cut'].includes(e.t) && e.k === k); assert.equal(n.hearts[id] > 0, !gone); gone ? lostIt++ : back++; }); s = n; } }
  assert.ok(back && lostIt, `${back} ${lostIt}`); const { words } = await import('./touch-words.js'); assert.match(words('en').ends.trust('Efe', ['he','him']), /without losing the ball/); assert.match(words('tr').ends.trust('Efe', []), /kaptırmazsa/);
});
await pitch('R5 A2: a browser that hands out a lost 3D picture gets the drawn pitch at once', async g => {
  g.open(v3.start({ team:3, seed:4, en:five5 })); await g.frames(5); assert.ok(g.root.querySelector('.tch').classList.contains('flat')); assert.equal(Object.keys(g.screen.peek().seen).length, 7); await g.play(); assert.equal(g.screen.state().turn, 1);
}, 460, { gl:lostGL });
const loseIt = (g, what = 'webglcontextlost') => g.root.querySelector('canvas').dispatch(what, { preventDefault() {} }), later = ms => new Promise(r => setTimeout(r, ms));
for (const when of ['open', 'paused', 'film']) await pitch('R5 S2: the 3D picture is lost for good, ' + when + ': the drawn pitch shows the same position with the same orders', async (g, h) => {
  const s = v3.start({ team:3, seed:4, en:five5 }), box = g.root.querySelector('.tch'); g.open(s); await g.frames(5); const id = benchDrag(g, 0, s.pos[1]); id.send('up', s.pos[1]); await g.frames(60); await tick(); const was = g.screen.peek(); assert.deepEqual(was.sub, [1, 0]); assert.ok(!box.classList.contains('flat'));
  if (when === 'film') { g.p.clock.now += 700; g.press(g.one('go')); assert.ok(g.screen.peek().film); }
  loseIt(g); if (when === 'paused') { g.screen.stop(); await later(100); } await later(2100); await tick(); if (when === 'paused') { g.screen.go(); await g.frames(3); }
  assert.ok(box.classList.contains('flat')); const p = g.screen.peek(); assert.equal(Object.keys(p.seen).length, 7, 'everybody is on the pitch'); assert.ok(p.drawn, 'and drawn');
  if (when === 'film') { assert.equal(p.film, false); assert.equal(g.screen.state().turn, 1, 'the play counts once'); } else { assert.deepEqual([p.calls, p.sub], [was.calls, was.sub]); assert.equal(g.screen.state(), s); }
  g.screen.stop(); g.screen.go(); await g.frames(3); assert.equal(Object.keys(g.screen.peek().seen).length, 7); const turn = g.screen.state().turn; await g.play(); assert.equal(g.screen.state().turn, turn + 1);
});
await pitch('R5 S2: a 3D picture that comes back in time stays, also when it came back out of sight', async g => {
  const s = v3.start({ team:3, seed:4, en:five5 }), box = g.root.querySelector('.tch'); g.open(s); await g.frames(5); loseIt(g); await later(300); loseIt(g, 'webglcontextrestored'); await later(2000); assert.ok(!box.classList.contains('flat')); g.look('back');
  document.hidden = true; loseIt(g); await later(2100); assert.ok(!box.classList.contains('flat'), 'not while nobody looks'); loseIt(g, 'webglcontextrestored'); document.hidden = false; document.dispatch?.('visibilitychange', {}); await later(2100); assert.ok(!box.classList.contains('flat'));
});
for (const flat of [false, true]) await scene('R5: Quick shortens the film of a play' + (flat ? ' on the drawn pitch' : ''), async () => {
  const long = async pace => { const g = await pitch3d(460, { flat, pace }); try { g.open(v3.start({ team:3, seed:4, en:five5 })); await g.frames(5); g.p.clock.now += 700; g.press(g.cell(g.screen.state().pos[0])); const m = g.screen.peek().places.find(o => !isNaN(o)); g.press(g.cell(+m)); g.press(g.one('go')); let n = 0; for (; n < 600 && g.screen.peek().film; n++) { await g.frames(1); await tick(); } return n; } finally { g.done(); } };
  const calm = await long('calm'), quick = await long('quick'); assert.ok(calm > 20 && calm < 600, 'calm ' + calm); assert.ok(quick < calm * .7 && quick > calm * .5, `${quick} of ${calm} frames`);
});

for (const lang of ['en', 'tr']) await pitch(lang + ' R5 A11: a square that is chosen by keyboard says that somebody comes only when he does, with the orders as they stand', async (g, h, T) => {
  const free = (s, q) => [q, q - 4].every(x => !s.pos.includes(x) && !s.opp.includes(x));      // nobody stands there, or in front of it
  let voided = 0, true1 = 0; for (let seed = 0; seed < 240 && !(voided > 1 && true1); seed++) {
    const s = v3.start({ team:seed % 6, seed, en:five5 }); if (s.side !== 0) continue; const said = v3.council(s);
    for (const [calls] of every(s, said.map(x => Object.fromEntries(Object.entries(x).filter(([, r]) => !r.cause))))) {
      if (voided > 1 && true1) break; const n = v3.play(s, { calls, sub:null }), gone = s.intent.to.find((q, i) => q !== s.opp[i] && free(s, q) && !n.events.some(e => ['run','robbed','shield'].includes(e.t) && e.at === q)), real = n.events.find(e => e.t === 'run' && free(s, e.at)); if ((voided > 1 || gone === undefined) && (true1 || !real) || n.outcome || calls.filter(c => c !== 'hold').length !== 1 || !calls.some(c => !isNaN(c))) continue;
      g.open(s); await g.frames(3); const k = calls.findIndex(c => c !== 'hold'); g.p.clock.now += 700; g.press(g.cell(s.pos[k])); g.press(g.cell(+calls[k])); await g.frames(3); if (g.screen.peek().calls.join() !== calls.join()) continue;
      const read = async q => { g.p.clock.now += 700; g.press(g.cell(q)); await g.frames(2); return g.screen.peek().toast; };
      if (gone !== undefined) { assert.ok(!(await read(gone)).includes(T.arrowTo), `${seed} ${calls} ${gone}`); voided++; }
      const told = real && await read(real.at); if (real) { assert.ok(told.includes(T.arrowTo), `${seed} ${calls} ${real.at} ${told}`); true1++; }
    }
  }
  assert.ok(voided > 0 && true1 > 0, `${voided} ${true1}`);
}, 460, {}, lang);

// ----- rules 6: the shot on arrival, stamina only on the bench, the heart a change costs -----
// Positions out of play: n plays with orders nobody refuses, chosen by the seed.
const played = (team, seed, n) => { let s = v3.start({ seed, team, hearts:[2,2,2,2,2] }); for (let i = 0; i < n && !s.outcome; i++) s = play(s, { calls:s.pos.map((_, k) => { const o = v3.orders(s, k).filter(o => !reply(s, k, o).cause); return o[(seed * 7 + i * 3 + k) % o.length]; }), sub:null }); return s; };
for (const lang of ['en', 'tr']) for (const flat of [false, true]) await scene(`${lang}${flat ? ', without WebGL' : ''}: an open shot on arrival is drawn as a shot exactly when standing still lets it in, and the play then says so`, async () => {
  const g = await pitch3d(600, { flat, query:'?lang=' + lang }, lang), T = (await import('./touch-words.js')).words(lang); let hit = 0, shut = 0, said = 0;
  try {
    for (const team of [1, 3, 4, 5]) for (let seed = 1; seed < 9; seed++) for (const n of [1, 3, 4]) {
      const s = played(team, seed, n); if (s.outcome || s.side !== 1) continue; g.open(s); await g.frames(3);
      const now = play(s, { calls:['hold','hold','hold'], sub:null }), any = now.goals[1] > s.goals[1], shot = any && now.events.find(e => e.t === 'theyshoot' && e.quick), arrows = g.screen.peek().drawn.arrows, open = arrows.filter(a => a.style === 'theirshot' && !a.shut);
      assert.equal(open.length, any ? 1 : 0, `${team} ${seed} ${n}`); if (team === 1) assert.ok(!shot, 'The Bus never shoots on arrival');
      if (!shot) { shut += !any; continue; } hit++; assert.match(String(open[0].to), /^ourgoal/); if (said++ < 2) { await g.play(); assert.ok(g.state.goals[1] > s.goals[1]); assert.ok(g.one('line').textContent.includes(T.why.quickEmpty()), g.one('line').textContent); }
    }
    assert.ok(hit > 5 && shut > 5, [hit, shut].join());
  } finally { g.done(); }
});
// One leaves the column and another comes into it: the shot is stopped, and the ring is round the one who stands there now.
await scene('the picture of a shot on arrival agrees with the play for every order: open, or stopped with a ring round whoever stands in the column now', async () => {
  const g = await pitch3d(600, {}, 'en'); let open = 0, stays = 0, relief = 0;
  try {
    for (const team of [3, 4, 5]) for (let seed = 1; seed < 400 && (relief < 9 || seed < 6); seed++) for (const n of [1, 2, 3, 4]) {
      const s = played(team, seed, n), a = s.intent?.acts[0]; if (s.outcome || s.side !== 1 || !a?.then || !a.then.some(q => s.pos.includes(q))) continue;
      const mine = s.pos.findIndex(q => a.then.includes(q)), can = k => v3.orders(s, k).filter(o => !isNaN(o) && !reply(s, k, o).cause), go = can(mine).find(o => !a.then.includes(+o) && !a.path.includes(+o)), other = s.pos.map((_, k) => k).filter(k => k !== mine).flatMap(k => can(k).filter(o => a.then.includes(+o) && !a.path.includes(+o)).map(o => [k, o]))[0]; if (seed > 5 && !(go && other)) continue;
      for (const set of [[], go && [[mine, go]], go && other && [[mine, go], other]].filter(Boolean)) {
        const calls = s.pos.map(() => 'hold'); for (const [k, o] of set) calls[k] = o; const end = play(s, { calls, sub:null }), shot = end.events.some(e => e.t === 'theyshoot' && e.quick), went = end.events.some(e => e.t === 'theypass' || e.t === 'run' && e.ball) && end.opp[end.k] !== undefined; if (!went || end.side !== 1 && !shot) continue;
        g.open(s); await g.frames(2); for (const [k, o] of set) { g.p.clock.now += 700; g.press(g.cell(s.pos[k])); g.press(g.cell(+o)); await g.frames(2); } if (g.screen.peek().calls.join() !== calls.join()) continue; const d = g.screen.peek().drawn, into = d.arrows.filter(x => x.style === 'theirshot'), held = into.filter(x => x.shut);
        assert.equal(into.some(x => !x.shut), shot, `${team} ${seed} ${n} ${calls}`); if (shot) { open++; continue; }
        if (held.length) { const k = end.end.pos.indexOf(held[0].to); assert.ok(k >= 0, 'nobody of ours stands where the shot ends'); assert.ok(d.rings.some(r => r.at === 'p' + s.on[k]), 'no ring'); assert.ok(a.then.includes(end.end.pos[k])); set.length > 1 ? relief++ : stays++; }
      }
    }
    assert.ok(open > 5 && stays > 5 && relief > 2, [open, stays, relief].join());
  } finally { g.done(); }
});
for (const lang of ['en', 'tr']) await scene(lang + ': an order without the stamina for it is pale, cannot be given, and says that the bench is the cure', async () => {
  const g = await pitch3d(600, { query:'?lang=' + lang }, lang), T = (await import('./touch-words.js')).words(lang), s = v3.start({ team:0, seed:3, hearts:[2,2,2,2,2], en:[0,2,2,2,4] });
  try {
    const k = s.on.indexOf(0); g.open(s); await g.frames(3); g.p.clock.now += 700; g.press(g.cell(s.pos[k])); await g.frames(3);
    const { pale, places } = g.screen.peek(); assert.ok(pale.length > 0); assert.ok(pale.every(o => !places.includes(o)));
    g.press(g.cell(+pale[0])); await g.frames(3); assert.equal(g.screen.peek().calls[k], 'hold'); assert.ok(g.screen.peek().toast.includes(T.not.spent()), g.screen.peek().toast); assert.ok(g.one('bench').classList.contains('cure'), 'the bench is marked');
  } finally { g.done(); }
});
for (const lang of ['en', 'tr']) await scene(lang + ': a change costs no heart, and nothing on the page says it does, by two taps and by drag', async () => {
  const g = await pitch3d(600, { query:'?lang=' + lang }, lang), box = g.root.querySelector('.tch'), T = (await import('./touch-words.js')).words(lang);
  try {
    for (const [en, hearts] of [[[0,2,2,2,4], [2,2,2,2,2]], [[2,2,2,2,4], [0,0,0,2,2]]]) for (const k of [0, 1, 2]) for (const way of ['taps', 'button', 'drag']) {
      const s = v3.start({ team:0, seed:3, hearts, en }); assert.deepEqual(v3.swap(s, [k, 0]).hearts, s.hearts); g.open(s); await g.frames(3); g.p.clock.now += 700;
      const b = g.one('bench').querySelectorAll('button')[0], chips = () => g.one('orders').querySelectorAll('button'), none = () => { for (const x of ['line', 'orders', 'bench']) assert.ok(!/♥−/.test(g.one(x).textContent), g.one(x).textContent); };
      if (way !== 'drag') { g.press(b); await g.frames(3); none(); s.on.forEach((x, j) => assert.ok(chips()[j].textContent.endsWith(T.off), chips()[j].textContent)); g.p.clock.now += 700; g.press(way === 'taps' ? g.cell(s.pos[k]) : chips()[k]); }
      else { const c = g.screen.peek().spots[s.pos[k]], ev = (type, x, y, target) => { const e = { pointerId:1, isPrimary:true, button:0, clientX:x, clientY:y, target }; type === 'down' ? box.dispatch('pointerdown', e) : g.p.win.dispatch('pointer' + type, e); };
        ev('down', 5, 590, b); await g.frames(2); ev('move', c.x, c.y - 6, g.cell(s.pos[k])); await g.frames(2); none(); ev('up', c.x, c.y - 6, g.cell(s.pos[k])); }
      await g.frames(5); assert.deepEqual(g.screen.peek().sub, [k, 0], way); none();
    }
  } finally { g.done(); }
});
// ----- what the arrows and the line say is what the play does (review of rules 6) -----
const sets = (s, own = true) => { const o = s.pos.map((_, k) => v3.orders(s, k).filter(x => !own || !reply(s, k, x).cause)), out = [], f = (k, c) => { if (k === o.length) { out.push(c); return; } for (const x of o[k]) if (isNaN(x) || !c.includes(x)) f(k + 1, [...c, x]); }; f(0, []); return out; };
await scene('every arrow of theirs that is drawn open ends where the man ends, also when he takes the ball on the first of two squares', async () => {
  const { walks } = await import('./touch.js'); let n = 0, first = 0;
  const ask = (s, calls) => { const f = v3.forecast(s, calls); for (const w of walks(s, f)) if (!w.shut) { n++; assert.equal(f.end.opp[w.i], w.to, `team ${s.team} seed ${s.seed} turn ${s.turn} ${calls} number ${w.i + 1}`); if ((w.cut || w.rob) && s.intent.via[w.i] === w.to) first++; } else assert.notEqual(f.goal >= 0 ? -1 : f.end.opp[w.i], s.intent.to[w.i], 'drawn shut and gets there: ' + calls); };
  { let s = v3.start({ team:2, seed:32, on:[1,2,3], limit:12 }); s.pos = [14,4,2]; s.opp = [15,18,13,17]; s.side = 0; s.k = 1; s.intent = v3.scheme(s); ask(s, ['hold','pass0','hold']); }
  for (const team of [0,1,2,3,4,5]) for (let seed = 1; seed < 30; seed++) { let s = v3.start({ team, seed }); for (let i = 0; i < 6 && !s.outcome; i++) { const all = sets(s, false); for (let q = i; q < all.length; q += 7) ask(s, all[q]); const own = sets(s); s = v3.next(s, own[(seed * 31 + i * 17) % own.length]); } }
  for (let seed = 1; seed < 400; seed++) { let s = v3.start({ team:2, seed, on:[[1,2,3],[1,0,4],[0,3,4]][seed % 3] }); for (let i = 0; i < 6 && !s.outcome; i++) { if (!s.side && s.intent.via.some(v => v >= 0)) for (const c of sets(s, false)) if (c[s.k].startsWith('pass')) ask(s, c); const own = sets(s); s = v3.next(s, own[(seed * 31 + i * 17) % own.length]); } }
  assert.ok(n > 5000 && first > 10, [n, first].join());
});
for (const lang of ['en', 'tr']) await scene(lang + ': whoever is named as the one who stops a shot by staying stops it, and an arrow is only named as the one to cover when every order that covers it is enough', async () => {
  const g = await pitch3d(600, { query:'?lang=' + lang }, lang), T = (await import('./touch-words.js')).words(lang); let stay = 0, cover = 0, both = 0; const lets = (s, c) => { const n = v3.next(s, c); return n.goals[1] > s.goals[1]; };
  try {
    for (const team of [3, 4, 5]) for (let seed = 1; seed < 40; seed++) for (const n of [0, 1, 2]) {
      const s = played(team, seed, n); if (s.outcome || s.side !== 1 || !s.intent.acts[0]?.then) continue; const all = sets(s); if (stay > 25 && cover > 25 && both > 5) break;
      for (const c of [['hold','hold','hold'], ...all.filter((x, i) => i % 29 === seed % 29 && x.some(o => !isNaN(o)) && lets(s, x)).slice(0, 3)]) {
        g.open(s); await g.frames(2); for (const [k, o] of c.entries()) if (o !== 'hold') { g.p.clock.now += 700; g.press(g.cell(s.pos[k])); await g.frames(1); g.p.clock.now += 700; g.press(g.cell(+o)); await g.frames(1); }
        await g.frames(3); if (g.screen.peek().calls.join() !== c.join()) continue; const text = g.one('line').textContent;
        for (const [k, id] of s.on.entries()) if (text.includes(T.quickStay(v3.squad[id].name))) { stay++; assert.ok(!lets(s, c.map((o, x) => x === k ? 'hold' : o)), `team ${team} seed ${seed} after ${n}: ${c}: ${text}`); }
        const alone = all.filter(x => x.filter((o, k) => o !== c[k]).length === 1), given = x => +x.find((o, k) => o !== c[k]), take = alone.some(x => given(x) === s.opp[s.k] && !lets(s, x)), where = `team ${team} seed ${seed} after ${n}: ${c}: ${text}`;
        for (const [i, a] of s.intent.acts.entries()) for (const of2 of [1, 2]) for (const or of [true, false]) if (text.includes(T.quick(i + 1, of2, or))) { cover++; assert.equal(or, take, where); const over = alone.filter(x => a.path.includes(given(x))); assert.ok(over.length && over.every(x => !lets(s, x)), where); }
        if ([1, 2].some(i => text.includes(T.quickBoth(i)))) { both++; assert.ok(alone.every(x => lets(s, x)), where); }
      }
    }
    assert.ok(stay > 5 && cover > 5 && both > 0, [stay, cover, both].join());
  } finally { g.done(); }
});
for (const lang of ['en', 'tr']) await scene(lang + ': the forecast says that nothing stops a goal in the next play exactly when that is so, below what this play does, and what still helps now', async () => {
  const { doomed, escape, tell, story } = await import('./touch.js'), ways = {}, kinds = {}, safe = (s, c, u) => { const n = v3.next(s, c, u); if (n.goals[1] > s.goals[1]) return false; if (n.outcome || n.side !== 1) return true; const d = doomed(n); let r = d.next(); while (!r.done) r = d.next(); return !r.value; }, g = await pitch3d(600, { query:'?lang=' + lang }, lang), T = (await import('./touch-words.js')).words(lang), subs = s => s.subs ? [null, ...s.on.flatMap((_, k) => s.bench.map((_, b) => [k, b]))] : [null]; let yes = 0, no = 0, shown = 0;
  try {
    for (const team of [3, 4, 5]) for (let seed = 1; seed < 40; seed++) {
      const s = played(team, seed, seed % 3); if (s.outcome) continue; const all = sets(s);
      for (let q = seed % 11; q < all.length; q += 11) { const n = v3.next(s, all[q]); if (n.outcome || n.side !== 1 || n.goals[1] > s.goals[1]) continue;
        const truth = subs(n).every(u => sets(v3.swap(n, u)).every(c => v3.next(n, c, u).goals[1] > n.goals[1])), d = doomed(n); let r = d.next(); while (!r.done) r = d.next(); assert.equal(Boolean(r.value), truth, `team ${team} seed ${seed} ${all[q]}`); truth ? yes++ : no++;
        const cols = truth && new Set(subs(n).flatMap(u => sets(v3.swap(n, u)).map(c => { const e = v3.next(n, c, u).events.find(e => e.t === 'theyshoot'); return `${e.at} ${Boolean(e.quick)}`; }))); if (truth) assert.equal(r.value.quick, [...cols].every(x => x.endsWith('true')), 'at once is said of a shot on arrival only');
        const said = r.value && T.nextShot(r.value.col < 0 ? '' : 'KLMN'[r.value.col], r.value.quick); if (truth ? shown > 12 : no > 12) continue;
        g.open(s); await g.frames(2); for (const [k, o] of all[q].entries()) if (o !== 'hold') { g.p.clock.now += 700; g.press(g.cell(o.startsWith('pass') ? s.pos[+o[4]] : s.pos[k])); if (o.startsWith('pass') || o === 'shoot') break; await g.frames(1); g.p.clock.now += 700; g.press(g.cell(+o)); await g.frames(1); }
        if (g.screen.peek().calls.join() !== all[q].join()) continue; for (let i = 0; i < 60; i++) { await g.frames(1); await new Promise(f => setImmediate(f)); }
        const fore = g.one('fore').textContent, line = [T.nextHow(''), ...['order','change','no'].map(T.nextHow)].some(x => fore.includes(x)); assert.equal(line, truth, fore); if (truth) { shown++; assert.ok(fore.includes(said), fore); const own = g.one('fore').querySelectorAll('b')[0].textContent; assert.equal(own, tell(T, { ...story(s, n), then:'', soon:false }), 'what this play does stays'); kinds[r.value.quick] = 1;
          const e = escape(s); let w = e.next(); while (!w.done) w = e.next(); ways[w.value] = (ways[w.value] ?? 0) + 1; const now = all.some(c => safe(s, c, null)), other = subs(s).slice(1).some(u => sets(v3.swap(s, u)).some(c => safe(s, c, u))); assert.equal(w.value, now ? 'order' : other ? 'change' : 'no'); assert.ok(fore.includes(T.nextHow(w.value)), fore); } }
    }
    assert.ok(yes > 20 && no > 100 && shown > 3 && ways.order && kinds.true && kinds.false, JSON.stringify([yes, no, shown, ways, kinds]));
  } finally { g.done(); }
});

// ----- what a first-time player did not see -----
const { story } = await import('./touch.js');
const sheetCss = (await import('node:fs')).readFileSync(new URL('./touch.css', import.meta.url), 'utf8'), rule = name => [...sheetCss.replace(/\/\*[^]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(m => m[1].split(',').some(x => x.trim() === name)).map(m => m[2]).join(';');
await scene('the forecast, the orders and the line wrap instead of being cut, and a long line grows away from the score', async () => {
  for (const x of ['.tch-fore', '.tch .tch-fore', '.tch-fore b', '.tch-orders span', '.tch-orders .long', '.tch-line p']) assert.ok(!/nowrap|ellipsis|overflow:hidden/.test(rule(x)), x + ' {' + rule(x) + '}'); assert.match(rule('.tch-line p'), /inset:0 0 auto/);
});
for (const lang of ['en', 'tr']) await pitch(lang + ': a goal of theirs stands on Play before it is pressed, and Play stays usable', async (g, h, T) => {
  const seen = { now:0, then:0, no:0 }, go = g.one('go'), hold = ['hold','hold','hold'];
  for (let seed = 1; seed < 9; seed++) for (const team of [3, 5]) for (let s = v3.start({ team, seed }), n = 0; n < 8 && !s.outcome; n++) {
    g.open(s); await g.frames(2); const next = v3.next(s, hold), r = story(s, next), what = r.key === 'theirs' || r.key === 'quick' ? 'now' : r.then === 'danger' || r.then === 'quick' ? 'then' : 'no'; seen[what]++;
    assert.equal(next.goals[1] > s.goals[1], what === 'now', 'the sign is true'); assert.equal(go.classList.contains('danger'), what === 'now'); assert.equal(go.classList.contains('risk'), what === 'then'); assert.equal(go.textContent, T.play + (what === 'no' ? '' : T.warn[what])); assert.ok(!go.disabled);
    if (r.then === 'quick' && what === 'then') assert.ok(g.screen.peek().drawn.marks.some(m => m.kind === 'danger' && String(m.square).startsWith('ourgoal')), 'the column of the next shot is marked');
    s = next;
  }
  assert.ok(seen.now > 3 && seen.then > 3 && seen.no > 3, JSON.stringify(seen));
}, 460, { query:'?lang=' + lang }, lang);
for (const flat of [false, true]) await pitch((flat ? 'drawn' : '3D') + ': the name of the player further up does not lie on the head of the one in front of him', async (g, h) => {
  for (const pos of [[5,1,2], [9,5,1], [8,4,14], [10,6,5]]) {
    const s = v3.setPuzzle({ team:4, on:[0,1,2], bench:[], pos, opp:[16,12,15], jobs:['guard','mark','press'], side:0, k:1, limit:3, en:five }); g.open(s); await g.frames(45); const { seen } = g.screen.peek();
    for (const [k, q] of pos.entries()) { const c = g.cell(q), e = c.querySelector('.pl'), num = x => parseFloat(x); assert.ok(e.style.top, 'the name has a place of its own'); const x = num(c.style.left) + num(e.style.left), y = num(c.style.top) + num(e.style.top);
      for (const [j, r] of pos.entries()) { const [X, Y] = seen['p' + s.on[j]].head; if (j !== k) assert.ok(!(Math.abs(X - x) < 25 && Y + 8 > y && Y + 4 < y + 20), `${pos}: the name on ${q} covers the head on ${r}`); } }
  }
}, 460, { flat });
for (const lang of ['en', 'tr']) await pitch(lang + ': a touch on one of theirs explains the word on him, also while somebody is chosen, and the line says so once', async (g, h, T) => {
  for (const job of ['press','mark','keep','mid','guard','wait']) for (const side of [0, 1]) {
    const s = v3.setPuzzle({ team:4, on:[0,1], bench:[], pos:[5,2], opp:[15,16], jobs:[job,'press'], side, k:side ? 1 : 0, limit:3, en:five }); g.open(s); await g.frames(3); await h.tap(15); assert.ok(h.line().includes(T.num(1)) && h.line().includes(T.job[job]), h.line()); assert.ok(side ? h.line().includes(T.jobRests(T.job[job])) : h.line().includes(T.hisJob[job]) || job === 'guard', h.line());
    if (!side) { await h.tap(5); await h.tap(15); assert.ok(h.line().includes(T.job[job]), h.line()); assert.equal(g.screen.peek().calls[0], 'hold'); }
  }
  let told = 0; for (let seed = 1; seed < 12; seed++) for (let s = v3.start({ team:0, seed }), n = 0; n < 8 && !s.outcome; n++) { g.open(s); await g.frames(2); if (h.line().includes(T.jobTip)) told++; s = v3.next(s, ['hold','hold','hold']); } assert.ok(told <= 1, 'once');
}, 460, { query:'?lang=' + lang }, lang);
for (const flat of [false, true]) await pitch((flat ? 'drawn' : '3D') + ': a drag from two figures that overlap takes the nearer one by the head, and a drag that changes nothing says so', async (g, h, T) => {
  const s = v3.setPuzzle({ team:4, on:[0,1,2], bench:[], pos:[5,1,2], opp:[16,8,15], jobs:['guard','mark','press'], side:0, k:1, limit:3, en:five }), box = g.root.querySelector('.tch');
  const pull = async (from, to) => { const r = g.one('board').getBoundingClientRect(), ev = (type, [x, y], target) => { const e = { pointerId:1, isPrimary:true, button:0, clientX:x + (r.left || 0), clientY:y + (r.top || 0), target }; type === 'down' ? box.dispatch('pointerdown', e) : g.p.win.dispatch('pointer' + type, e); }; g.p.clock.now += 700; ev('down', from, g.cell(1)); await g.frames(2); const sel = g.screen.peek().sel; ev('move', to, g.cell(1)); await g.frames(2); ev('up', to, g.cell(1)); await g.frames(3); return sel; };
  g.open(s); await g.frames(5); await h.drag(5, 9); assert.equal(g.screen.peek().calls[0], '9'); const { seen, spots } = g.screen.peek(), [x, y] = seen.p1.head;
  if (!flat) assert.equal(await pull([x, y + 6], [spots[6].x, spots[6].y]), 1, 'her head is hers');
  g.open(s); await g.frames(5); await h.drag(5, 9); await h.drag(5, 9); assert.equal(g.screen.peek().calls[0], '9'); assert.ok(h.line().includes(T.sameOrder('Efe')), h.line());
  const near = v3.setPuzzle({ team:0, on:[0,1,2], bench:[], pos:[5,6,15], opp:[19], jobs:['keep'], side:0, k:0, limit:3, en:five }); g.open(near); await g.frames(3); await h.tap(5); const pass = g.screen.peek().spots[6]; await pull([pass.x, pass.y + 10], [g.screen.peek().spots[7].x, pass.y - 6]); assert.deepEqual(h.calls(), ['hold','7','hold'], 'from the word of a pass, the drag moves the team-mate under it');
}, 460, { flat });
await scene('3D: the arrow of a pass and of a shot shows through a figure that stands in front of it', async () => {
  const { Object3D, GreaterDepth } = await import('../kitchen/vendor/r187/three.module.js'), add = Object3D.prototype.add, through = []; Object3D.prototype.add = function (...l) { for (const o of l) if (o.material?.depthFunc === GreaterDepth) through.push(o); return add.apply(this, l); };
  const s = v3.setPuzzle({ team:0, on:[0,1], bench:[], pos:[1,9], opp:[19], jobs:['keep'], side:0, k:0, limit:3, en:five }); let g; try { g = await pitch3d(460); g.open(s); await g.frames(3); } finally { Object3D.prototype.add = add; }
  try { const h = hand(g), shown = () => through.some(o => o.visible && o.geometry.attributes.position?.count > 0); assert.ok(through.length > 0);
    assert.ok(!shown(), 'nothing is ordered'); await h.drag(1, 9); assert.equal(h.calls()[0], 'pass1'); await g.frames(3); assert.ok(shown(), 'the pass');
    g.open(two({ pos:[13,5], opp:[19] })); await g.frames(3); await h.tap(13); g.p.clock.now += 700; g.press(g.cell('goal')); await g.frames(3); assert.equal(h.calls()[0], 'shoot'); assert.ok(shown(), 'the shot');
  } finally { g.done(); }
});

// ----- the second review of rules 6 (V3.md): what is said is what the play does -----
await scene('one of theirs takes the ball from us exactly when it is on his arrow after our orders, whatever his job, and only Umut keeps it by staying', async () => {
  const jobs = {}, begin = []; let kept = 0; for (const team of [0,1,2,3,4,5]) for (let seed = 1; seed < 25; seed++) begin.push(v3.start({ team, seed, met:['long','vision','shield','pace'] }));
  for (let q = 8; q < 16; q++) begin.push(v3.setPuzzle({ team:0, on:[0,2], bench:[], pos:[q,1], opp:[17,12], jobs:['mid','wait'], side:0, k:0, limit:3, en:five, met:['shield'] }));      // a keeper who has the ball beside him
  for (let s of begin) { for (let i = 0; i < 8 && !s.outcome; i++) {
    const all = sets(s, false); if (s.side === 0) for (let q = i; q < all.length; q += 5) {
      const n = v3.next(s, all[q]), ev = t => n.events.find(e => e.t === t); if (ev('goal') || ev('cut') || ev('theyshoot') || ev('shot')) continue;
      const pass = ev('pass'), move = ev('move') && n.events.find(e => e.t === 'move' && e.ball), ball = pass ? pass.at : move ? move.at : s.pos[s.k], on = s.opp.map((q, i) => i).filter(i => s.intent.to[i] !== s.opp[i] && (s.intent.to[i] === ball || s.intent.via[i] === ball)), rob = ev('robbed'), shield = ev('shield');
      assert.equal(Boolean(rob || shield), on.length > 0, `team ${s.team} seed ${s.seed} turn ${s.turn} ${all[q]}`); if (rob) { assert.ok(on.includes(rob.i)); jobs[s.jobs[rob.i]] = (jobs[s.jobs[rob.i]] ?? 0) + 1; } if (shield) { kept++; assert.equal(s.on[s.k], 2); assert.equal(n.acts[s.k], 'hold'); }
    }
    const own = sets(s); s = v3.next(s, own[((s.seed ?? 1) * 31 + i * 17) % own.length]);
  } }
  for (const job of ['press','mark','keep','mid','guard','wait']) assert.ok(jobs[job] > 0, job + ' ' + JSON.stringify(jobs)); assert.ok(kept > 0);
});
for (const lang of ['en', 'tr']) await pitch(lang + ': the text on every man of theirs says when he takes the ball, and none says that he does not', async (g, h, T) => {
  const rule = lang === 'tr' ? 'Senden sonra yürür. Top okunun üstündeyse kapar.' : 'He moves after you. If the ball is on his arrow, he takes it.';
  for (const job of ['press','mark','keep','mid','guard','wait']) { const s = v3.setPuzzle({ team:4, on:[0,1], bench:[], pos:[5,2], opp:[15,16], jobs:[job,'press'], side:0, k:0, limit:3, en:five }); g.open(s); await g.frames(3); await h.tap(15); assert.ok(h.line().includes(rule), h.line()); assert.doesNotMatch(h.line(), /beside|front or|does not take|does not go to the ball|Yanındaki|yandan|kapmaz|gitmez/); }
  assert.ok(T.guardBall.includes(rule));
}, 460, { query:'?lang=' + lang }, lang);
for (const lang of ['en', 'tr']) await pitch(lang + ': Umut keeps the ball by staying, and the line does not call that the only way', async (g, h, T) => {
  const s = at('4.1'); g.open(s); await g.frames(3); assert.doesNotMatch(h.line() + T.chasedHold('Umut', 1, ['pass','move']), /only|ancak|red square|kırmızı/); 
  const k = s.k, chaser = s.intent.to.indexOf(s.pos[k]); assert.ok(chaser >= 0); assert.ok(sets(s).some(c => c[k] !== 'hold' && c[k] !== 'shoot' && v3.next(s, c).side === 0), 'there is another way'); assert.ok(v3.next(s, s.on.map(() => 'hold')).side === 0, 'staying is one');
  g.open({ ...s }, { title:'' }); await g.frames(3); assert.ok(h.line().includes(T.chasedHold('Umut', chaser + 1, []).trim()), h.line());
}, 460, { query:'?lang=' + lang }, lang);
for (const lang of ['en', 'tr']) await pitch(lang + ': a square on both arrows is explained as both, and standing there takes the ball', async (g, h, T) => {
  const s = path.setup(path.fresh(), 'r6'); const { arrowBoth } = T, all = [s]; let seen = 0; assert.ok(arrowBoth); for (const team of [0,1,2,3,4,5]) for (let seed = 1; seed < 40; seed++) all.push(played(team, seed, seed % 4));
  for (const x of all) { if (x.outcome || x.side !== 1 || x.intent.acts.length < 2 || x.intent.acts.some(a => a.act === 'shoot' || a.act === 'hold')) continue; const both = x.intent.acts[0].path.filter(q => x.intent.acts[1].path.includes(q) && !x.pos.includes(q) && !x.opp.includes(q)); for (const q of both) {
    g.open(x); await g.frames(2); g.p.clock.now += 700; g.press(g.cell(q)); await g.frames(2); assert.ok(h.line().includes(arrowBoth), h.line()); seen++;
    for (const c of sets(x).filter(c => c.includes(String(q)) && !v3.next(x, c).events.some(e => e.t === 'stuck'))) assert.equal(v3.next(x, c).side, 0, `${x.pos} ${x.opp} ${c}`);
  } }
  assert.ok(seen > 1, String(seen));
}, 460, { query:'?lang=' + lang }, lang);
for (const lang of ['en', 'tr']) await scene(lang + ': after a reload and Back the first play of a lesson is still the one the lesson asks for', async () => {
  const storage = kept({ done:done('1.2') }), q = { storage, query:'?lang=' + lang }, p = await start(q); p.click('go'); const s = at('1.2'), T = (await import('./touch-words.js')).words(lang), go = x => x.one('go');
  await p.press(go(p)); assert.equal(Object.values(p.save()?.open ?? {})[0]?.moves.length ?? 0, 0, 'the first time Play waits for the order');
  await p.give(s, { calls:s.on.map((_, k) => k === 0 ? String(s.pos[0] - 1) : 'hold') }); assert.equal(Object.values(p.save().open)[0].moves.length, 1);
  const r = await start(q); r.click('go'); const n = Object.values(r.save().open)[0].moves.length; assert.equal(n, 1); assert.ok(!r.one('fore').textContent.includes(T.need('Efe')), 'the lesson is about the first play only');
  await r.press(r.one('back')); assert.ok(r.one('fore').textContent.includes(T.need('Efe')), r.one('fore').textContent); await r.press(go(r)); assert.equal(Object.values(r.save().open)[0]?.moves.length ?? 0, 0, 'standing still is not taken');
});
for (const lang of ['en', 'tr']) {
  const { words } = await import('./touch-words.js'), { walks, story, tell } = await import('./touch.js'), T = words(lang), who = (s, k) => v3.squad[s.on[k]].name;
  const ends = (s, c) => { const n = v3.next(s, c); return n.goals[1] > s.goals[1]; };
  const opened = async (s, orders = []) => { const g = await pitch3d(460, { query:'?lang=' + lang }, lang); g.open(s, { canBack:true }); await g.frames(2); for (const [k, o] of orders) { g.p.clock.now += 700; g.press(g.cell(s.pos[k])); await g.frames(1); g.p.clock.now += 700; g.press(g.cell(o)); await g.frames(2); } await g.frames(3); return g; };
  await scene(lang + ': an arrow is not named as the one to cover when one order that covers it lets the goal in', async () => {
    const s = v3.next(v3.start(path.daily('2027-02-18').args), ['10','hold','11']); assert.ok(!ends(s, ['14','hold','hold']) && ends(s, ['9','hold','hold']));
    const g = await opened(s); try { const text = g.one('line').textContent; for (const n of [1, 2]) for (const all of [1, 2]) for (const take of [true, false]) assert.ok(!text.includes(T.quick(n, all, take)), text); assert.ok(text.includes(who(s, 0)) && text.includes('M4'), text); } finally { g.done(); }
  });
  await scene(lang + ': the stopped shot is drawn to where the one who stops it stands after the orders', async () => {
    let n = 0, moved = 0;
    const s0 = v3.next(v3.start({ team:3, seed:126 }), ['2','0','5']);
    for (const s of [s0, ...[3,4,5].flatMap(team => [1,2,3,4,5,6,7,8].flatMap(seed => [0,1,2].map(i => played(team, seed, i))))]) {
      if (s.outcome || s.side !== 1 || !s.intent.acts.some(a => a.then)) continue;
      for (const c of [['hold','hold','hold'], ...sets(s).filter((_, i) => i % 23 === 5).slice(0, 3)]) {
        const g = await opened(s, c.flatMap((o, k) => o === 'hold' || isNaN(o) ? [] : [[k, +o]])); try { if (g.screen.peek().calls.join() !== c.join()) continue; const end = v3.forecast(s, c).end; for (const a of g.screen.peek().drawn.arrows.filter(a => a.shut && a.style === 'theirshot')) { n++; const act = s.intent.acts.find(x => x.at === a.from && x.then); assert.ok(typeof a.to === 'number' && a.to % 4 === a.from % 4, JSON.stringify(a)); assert.ok(end.pos.includes(a.to), `${JSON.stringify(a)} ${end.pos}`); assert.ok(!act || !end.pos.some(q => act.then.includes(q) && q > a.to), 'the first the ball meets'); if (!s.pos.includes(a.to)) moved++; } } finally { g.done(); }
      }
    }
    assert.ok(n > 5 && moved > 0, [n, moved].join());
  });
  if (lang === 'en') await scene('a man who cuts a pass where he stands and then runs is shown where he ends', async () => {
    const s = v3.setPuzzle({ team:3, on:[0,4,2], pos:[7,9,12], opp:[11,16,17,10], side:0, k:0, limit:2 }), f = v3.forecast(s, ['pass1','13','hold']); assert.ok(f.events.some(e => e.t === 'cut' && e.i === 3) && f.end.opp[3] !== s.opp[3]);
    const w = walks(s, f).find(w => w.i === 3); assert.ok(w && !w.shut && w.to === f.end.opp[3], JSON.stringify([w, f.end.opp]));
  });
  await scene(lang + ': a goal of ours after which they can shoot at once is told before Play, and only when it is certain', async () => {
    let s = v3.start({ team:3, seed:104 }); s = v3.next(s, ['6','hold','hold'], [1,0]); s = v3.next(s, ['10','12','hold']); const c = ['shoot','hold','hold'], n = v3.next(s, c), r = story(s, n); assert.ok(n.goals[0] > s.goals[0] && r.soon); assert.ok(tell(T, r, false).includes(T.soon)); assert.ok(!tell(T, r, true).includes(T.soon));
    let yes = 0, no = 0; for (const team of [0,1,2,3,4,5]) for (let seed = 1; seed < 60; seed++) for (const i of [0,1,2,3]) { const s = played(team, seed, i); if (s.outcome || s.side !== 0) continue; const x = ['hold','hold','hold']; x[s.k] = 'shoot'; if (!v3.orders(s, s.k).includes('shoot') || reply(s, s.k, 'shoot').cause) continue; const n = v3.next(s, x); if (n.goals[0] === s.goals[0]) continue; const real = !n.outcome && n.side === 1 && n.intent.acts.length && v3.next(n, ['hold','hold','hold']).goals[1] > n.goals[1]; assert.equal(Boolean(story(s, n).soon), Boolean(real), `team ${team} seed ${seed} after ${i}`); real ? yes++ : no++; }
    assert.ok(yes > 0 && no > 0, [yes, no].join());
    const g = await opened(s, [[0, 'goal']]); try { assert.equal(g.screen.peek().calls[0], 'shoot'); const seen = g.one('line').textContent; assert.ok(seen.includes(T.goalThenShot) || g.one('fore').textContent.includes(T.soon), seen + ' | ' + g.one('fore').textContent); assert.ok(g.one('go').className.includes('risk') && g.one('go').textContent.includes(T.warn.then), g.one('go').innerHTML); } finally { g.done(); }
  });
}
for (const flat of [false, true]) await pitch((flat ? 'drawn' : '3D') + ': a finger on the visible part of a figure means that figure, and a drag from there moves nobody else', async (g, h, T) => {
  const box = g.root.querySelector('.tch'), pull = async (from, to) => { const r = g.one('board').getBoundingClientRect(), ev = (type, [x, y]) => { const e = { pointerId:1, isPrimary:true, button:0, clientX:x + (r.left || 0), clientY:y + (r.top || 0), target:g.cell(1) }; type === 'down' ? box.dispatch('pointerdown', e) : g.p.win.dispatch('pointer' + type, e); }; g.p.clock.now += 700; ev('down', from); await g.frames(2); const sel = g.screen.peek().sel; ev('move', to); await g.frames(2); ev('up', to); await g.frames(3); return sel; };
  let n = 0; const states = [...['1.4', '1.6', '4.1', 'm1'].map(id => [id, at(id)]), ...[0,1,2,3,4,5].flatMap(team => [1,2,3,4,5,6].map(seed => [`team ${team} seed ${seed}`, played(team, seed, seed % 4)]))].filter(([, s]) => !s.outcome);
  for (const [id, s] of states) {
    for (const k of s.on.keys()) { g.open(s); await g.frames(45); const { seen } = g.screen.peek(), me = seen['p' + s.on[k]], [x, y] = me.head;
      // Nobody nearer stands over him here: the head of a man in a nearer row may cover his feet, never his face.
      for (const [dx, dy] of [[0, flat ? 12 : 0], [flat ? 6 : 3, flat ? 8 : 0]]) { g.open(s); await g.frames(45); const hit = await pull([x + dx, y + dy], [x + dx + 40, y + dy + 14]); assert.equal(hit, k, `${id} ${v3.squad[s.on[k]].name} ${dx},${dy}`); assert.ok(h.calls().every((c, i) => i === k || c === 'hold'), h.calls().join()); n++; } }
  }
  assert.ok(n > 15);
  if (flat) { const s = at('1.6'); g.open(s); await g.frames(5); const ela = s.on.indexOf(4), foe = g.screen.peek().seen.o1; assert.ok(ela >= 0); assert.equal(await pull([309, 286], [223, 320]), ela, 'the hair of Ela'); assert.ok(h.calls().every((c, i) => i === ela || c === 'hold')); assert.ok(foe); }
}, 460, { flat });
await pitch('drawn, 360 by 600: the top of a head that reaches into the next square belongs to the head', async (g, h) => {
  const s = at('1.4'); g.open(s); await g.frames(5); const box = g.root.querySelector('.tch'), r = g.one('board').getBoundingClientRect(); g.p.clock.now += 700; box.dispatch('pointerdown', { pointerId:1, isPrimary:true, button:0, clientX:137 + (r.left || 0), clientY:369 + (r.top || 0), target:g.cell(1) }); await g.frames(2); assert.equal(s.on[g.screen.peek().sel], 4, 'Ela, not Umut');
}, 600, { flat:true });
for (const lang of ['en', 'tr']) await scene(lang + ': a match that cannot be won any more goes on; the line says which play decided it, and its button starts again and counts one try', async () => {
  const { tables } = await import('./coach-words.js'), Y = tables[lang], id = 'm1'; let hit = null;
  const proof = g => { let x = g.next(); while (!x.done) x = g.next(); return x.value; };
  for (let seed = 1; seed < 40 && !hit; seed++) { let s = path.setup({ ...path.fresh(), done:done(id) }, id, { seed }); const from = s; while (!s.outcome && s.limit - s.turn > 2) { const was = s; s = v3.next(s, s.on.map(() => 'hold')); if (s.outcome) break; const lost = proof(path.settled(s)) === 'lost'; if (lost && !path.tooFew?.(s) && s.goals[0] <= s.goals[1] && (!path.winnable || proof(path.winnable(was)) === true)) { hit = { from, s, seed }; break; } if (lost) break; } }
  assert.ok(hit, 'no such match'); const { moves, args, ...now } = hit.s, slot = 'step:' + id, run = { uid:'t', slot, kind:'step', step:id, tries:1, from:hit.from, moves, now, rev:'a.1', at:1 };
  const make = async () => { const p = await start({ query:'?lang=' + lang, storage:new Map([[KEY, JSON.stringify({ v:1, p:{ ...path.fresh(), done:done(id) }, met:['p0','p1','p2','p3','p4', ...path.CHAPTERS.map(c => c.id)], open:{ [slot]:run } })]]) }); p.click('go'); for (let i = 0; i < 4000 && p.screen() === 'play' && !p.box().querySelector('.news'); i++) await p.frames(1); return p; }, want = Y.lostBy.replace('{n}', moves.length).replace('{g}', now.goals[1] === now.goals[0] ? Y.needOne : Y.needMany.replace('{n}', now.goals[1] - now.goals[0] + 1)).replace('{k}', Y.playMany.replace('{n}', now.limit - now.turn));
  const p = await make(); assert.equal(p.screen(), 'play'); assert.ok(p.line().includes(want), p.line()); const b = p.box().querySelector('.news').querySelector('button'); assert.equal(b.textContent, Y.tryAgain);
  await p.press(p.one('go')); if (p.one('go').classList.contains('skip')) await p.press(p.one('go')); await tick(); assert.ok(!p.line().includes(want), 'once'); assert.equal(p.screen(), 'play'); assert.equal(p.one('again').hidden, false, 'the way back stays'); assert.equal(p.one('again').textContent, Y.tryAgain); assert.equal(p.save().open[slot].moves.length, moves.length + 1);
  await p.press(p.one('again')); assert.notEqual(p.screen(), 'end'); assert.equal(p.save().open[slot]?.uid === 't', false); assert.equal(path.failed(p.save().p, id), 1, 'the small button does the same');
  const q = await make(); assert.equal(q.one('again').hidden, true, 'not twice'); await q.press(q.box().querySelector('.news').querySelector('button')); assert.notEqual(q.screen(), 'end'); assert.equal(q.save().open[slot]?.uid === 't', false); assert.equal(path.failed(q.save().p, id), 1);
});
await scene('what Play says about a shot fits beside two on the bench', async () => {
  // 96 px is the narrowest Play. Both words were measured there at 320, 360 and 390 wide, in every match and moment.
  const { words } = await import('./touch-words.js'); for (const l of ['en','tr']) for (const [k, x] of Object.entries(words(l).warn)) assert.ok(x.length <= 13, `${l} ${k}: ${x}`);
});
await scene('news of the match that comes while orders are given is not lost: it stands there after the play', async () => {
  const g = await pitch3d(600, { query:'?lang=en' }, 'en'); try { const s = v3.start({ team:1, seed:3 }), has = () => Boolean(g.one('line').querySelector('.news')); let pressed = 0, left = null; g.open(s); await g.frames(3);
    g.press(g.cell(s.pos[0])); await g.frames(2); assert.equal(g.screen.peek().sel, 0); g.screen.news(() => 'NEWS ' + g.screen.state().turn, () => 'Again', () => pressed++); await g.frames(3); assert.ok(!has(), 'orders come first'); left = g.screen.state().turn;
    const go = () => g.play(true);
    await go(); assert.equal(g.screen.state().turn, left + 1); await new Promise(r => setTimeout(r, 4600)); await g.frames(3);      // the words about the play stand for 4.5 s
    assert.ok(has(), g.one('line').textContent); assert.ok(g.one('line').textContent.includes('NEWS ' + (left + 1)));
    for (let i = 0; i < 300; i++) await g.frames(1); g.p.clock.now += 9000; await g.frames(3); await go(); assert.equal(g.screen.state().turn, left + 2); assert.ok(!has(), 'read once, it goes');
  } finally { g.done(); }
});

// ----- what a line promises is still possible -----
// A match after n plays: a careful coach in every second one, any orders in the others. Ela begins in every third.
const pushed = (team, seed, n) => { let s = v3.start({ team, seed, en:five, ...seed % 3 ? {} : { on:[4,1,0], bench:[2,3] } }), r = seed * 7919 + 1; for (let i = 0; i < n && !s.outcome; i++) { if (seed % 2) { s = play(s, choose(s)); continue; } const all = sets(s); s = v3.next(s, all[(r = r * 16807 % 2147483647) % all.length]); } return s; };
for (const lang of ['en', 'tr']) await pitch(lang + ': the line of the last play promises only what some order can still do', async (g, h, T) => {
  const seen = {}; for (let seed = 1; seed <= 30; seed++) for (const lead of [1, 0, -1, -2]) {
    const x = pushed(seed % 6, seed, 9); if (x.outcome || x.turn !== x.limit - 1) continue; const s = { ...x, goals:[Math.max(0, lead), Math.max(0, -lead)] };
    let ours = false, theirs = false; for (const sub of [null, ...s.subs ? s.on.flatMap((_, k) => s.bench.map((_, b) => [k, b])) : []]) for (const c of sets(v3.swap(s, sub))) { const n = v3.next(s, c, sub); ours ||= n.goals[0] > s.goals[0]; theirs ||= n.goals[1] > s.goals[1]; }
    g.open(s); await g.frames(3); const line = h.line(), en = lang === 'en', key = [lead, ours, s.side].join(); seen[key] = 1 + (seen[key] ?? 0);
    if (en ? /makes it level|Only a goal wins/.test(line) : /berabere yapar|gol lazım/.test(line)) assert.ok(ours, key + ' ' + line); if (en ? /cannot score any more|cannot win any more/.test(line.replace(/They cannot score any more/, '')) : /gol atamazsın|kazanamazsın/.test(line)) assert.ok(!ours, key + ' ' + line);
    if (en ? /They cannot|Nobody can/.test(line) : /gol atamazlar|kimse gol atamaz/.test(line)) assert.ok(!theirs, key + ' ' + line); if (lead === -1 && !ours) assert.match(line, en ? /The match is lost/ : /Maçı kaybediyorsun/); if (lead === -1 && ours) assert.match(line, en ? /makes it level/ : /berabere yapar/);
  }
  for (const k of ['-1,false,1', '-1,true,0', '0,false,1']) assert.ok(seen[k], k + ' ' + JSON.stringify(seen));
}, 460, { query:'?lang=' + lang }, lang);
for (const lang of ['en', 'tr']) await pitch(lang + ': a refusal names only a way out that the rules allow in the plays that are left', async (g, h, T) => {
  const en = lang === 'en', causes = {}, has = (a, b) => (en ? a : b).test(h.line());
  const look = async (s, k, o) => { g.open(s); await g.frames(3); await h.drag(s.pos[k], passTo(o) >= 0 ? s.pos[passTo(o)] : +o); const cause = reply(s, k, o).cause; if (h.calls()[k] !== o || !g.root.querySelector('[data-b=let]')) return; causes[cause] = 1 + (causes[cause] ?? 0);
    const left = s.limit - s.turn, ball = s.side === 0 && s.k === k, what = `${s.on[k]} ${o} ${cause}, ${left} left: ${h.line()}`, others = c => s.on.map((_, i) => i === k ? c : 'hold');
    if (has(/Let him shoot/, /şut çeksin/)) { assert.ok(orders(s, k).includes('shoot') && v3.canScore(s), what); assert.equal(reply(s, k, 'shoot').cause, '', what); }
    if (has(/bring him back|Bring him back/, /sıraya geri getir/)) { const down = v3.row(s.pos[k]) - 1; assert.ok(s.en[0] >= down && left > down, what); const n = v3.next(s, others(String(s.pos[k] - 4))); assert.equal(n.side, 0, what); assert.equal(n.pos[k], s.pos[k] - 4, what); }
    if (cause === 'trust' && has(/♥\+1/, /bir kalp kazanır/)) assert.equal(v3.next(s, others('hold')).hearts[s.on[k]], s.hearts[s.on[k]] + 1, what);
    if (cause === 'snub' && has(/passes to|passes the ball/, /pas verince/)) assert.ok(s.on.length > 2 && left >= 4, what);
    if (left === 1) assert.ok(!(en ? /one heart|for one play|closer|first/ : /kalp kazanır|bir tur otur/).test(h.line().replace(/“[^”]*”/, '')), what);
    if (has(/can pass to (\w+)/, /pas verebilir: /)) assert.ok(orders(s, k).some(x => x.startsWith('pass') && !reply(s, k, x).cause && v3.next(s, others(x)).events.some(e => e.t === 'pass' && e.k === k)), what); };
  // The two pictures: Efe on row 3 with no stamina and a man in front; Nil and Efe alone with three plays.
  await look(v3.setPuzzle({ team:0, on:[0,2], bench:[], pos:[10,5], opp:[14], jobs:['press'], side:0, k:0, limit:3, en:[0,3,3,3,5] }), 0, 'pass1'); assert.ok(!has(/Let him shoot|row 2/, /şut çeksin|2\. sıraya/), h.line());
  for (let seed = 1; seed <= 18; seed++) for (const n of [2, 6, 9]) { const x = pushed(seed % 6, seed, n); if (x.outcome) continue; const s = { ...x, hearts:[1,1,1,1,1].map((_, i) => (seed + i) % 3 === 0 ? 0 : 1), sore:[-1, seed % 2 ? 0 : -1, -1, -1, -1] };
    for (const k of s.on.keys()) { const o = orders(s, k).find(o => o !== 'hold' && o !== 'shoot' && reply(s, k, o).cause); if (o) await look(s, k, o); } }
  // Kaan after a run and Umut below two hearts, with one, two and four plays left.
  for (const limit of [1, 2, 4]) { const b = { team:0, bench:[], opp:[19], jobs:['keep'], side:0, k:0, limit, en:five }; for (const side of [0, 1]) { await look({ ...v3.setPuzzle({ ...b, on:[3,0], pos:[5,6], k:side ? 0 : 0, side }), ran:[0,0,0,1,0] }, 0, '9'); await look(v3.setPuzzle({ ...b, on:[2,0], pos:[5,6], side }), 0, '9'); } }
  for (const c of ['trust','greedy','snub','alone','again','safety']) assert.ok(causes[c], c + ' ' + JSON.stringify(causes));
}, 460, { query:'?lang=' + lang }, lang);
for (const lang of ['en', 'tr']) await pitch(lang + ': a refusal and its button count the orders the others have', async (g, h, T) => {
  // Ela measures before anybody goes. Efe has an order to come closer.
  const s = v3.setPuzzle({ team:0, on:[4,0], bench:[], pos:[4,10], opp:[19], jobs:['keep'], side:0, k:0, limit:3, en:five }); g.open(s); await g.frames(5); await h.drag(10, 9); await h.drag(4, 10); if (h.calls()[0] !== 'pass1') await h.drag(4, 9);
  assert.equal(h.calls()[0], 'pass1'); assert.match(h.line(), lang === 'en' ? /When this play begins, Efe is 3 steps/ : /Tur başlarken Efe benden 3 adım/);
  // Whoever refuses, by his own will would pass, and cannot because the other one goes away: the button does not offer that pass, and the forecast agrees with it.
  const names = ['Efe','Nil','Umut','Kaan','Ela']; let n = 0;
  for (let seed = 1; seed <= 400 && n < 12; seed++) { const x = pushed(seed % 6, seed, seed % 7); if (x.outcome || x.side) continue; const y = { ...x, hearts:x.hearts.map((h, i) => i === x.on[x.k] && seed % 2 ? 0 : h) }, k = y.k;
    for (const all of sets(y, false)) { if (all[k] === 'hold' || all[k] === 'shoot' || !reply(y, k, all[k]).cause || all.some((o, i) => i !== k && o !== 'hold' && (isNaN(o) || reply(y, i, o).cause || y.opp.includes(+o)))) continue;
      const real = all.map((o, i) => reply(y, i, o).action), j = passTo(real[k]); if (j < 0 || !v3.next(y, real).events.some(e => (e.t === 'noline' || e.t === 'cut') && e.k === k)) continue;
      g.open(y); await g.frames(2); for (const i of y.on.keys()) if (i !== k && all[i] !== 'hold') await h.drag(y.pos[i], +all[i]); await h.drag(y.pos[k], passTo(all[k]) >= 0 ? g.screen.peek().calls[passTo(all[k])] === 'hold' ? y.pos[passTo(all[k])] : +g.screen.peek().calls[passTo(all[k])] : +all[k]);
      const btn = g.root.querySelector('[data-b=let]'); if (!btn || h.calls().join() !== all.join()) continue; n++; const [p, q] = [names[y.on[k]], names[y.on[j]]]; assert.ok(!btn.textContent.includes(T.does.pass(p, q).replace(/\.$/, '')), btn.textContent + ' / ' + h.fore()); assert.ok(!h.fore().includes(T.tell.noline(p, q)), h.fore()); break; } }
  assert.ok(n > 0, 'no such position');
}, 460, { query:'?lang=' + lang }, lang);

for (const lang of ['en', 'tr']) await pitch(lang + ': stamina, hearts and the green squares are explained in one line each, once, and not again when the page has kept that', async (g, h, T) => {
  const kept = [], root = document.createElement('main'), { playScreen } = await import('./touch.js'), all = () => T.legTip + T.heartTip + T.nearTip; assert.ok(all());
  const show = async known => { const seen = [], told = new Set(known), r = document.createElement('main'); document.body.append(r); let s; const v = playScreen(r, { lang, setting:n => n === 'sound' ? 'off' : 'still', onState:x => { s = x; }, onEnd() {}, told:k => told.has(k), tell:k => { told.add(k); kept.push(k); } });
    const line = () => r.querySelector('.tch-line').textContent, box = r.querySelector('.tch'), press = b => { g.p.clock.now += 700; box.dispatch('click', { target:b, detail:0 }); }, cell = q => r.querySelectorAll('.tch-sq').find(b => String(b.dataset.at) === String(q)), note = () => { for (const k of ['legTip','heartTip','nearTip']) if (line().includes(T[k]) && seen.at(-1) !== k) seen.push(k); };
    s = v3.start({ team:3, seed:3, on:[4,1,0], bench:[2,3], en:five }); v.open(s, { kind:'match' }); await g.frames(3);
    for (let n = 0; n < 8 && !s.outcome; n++) { const e = { pointerId:1, isPrimary:true, button:0, clientX:300, clientY:300, target:box }; g.p.clock.now += 700; box.dispatch('pointerdown', e); g.p.win.dispatch('pointerup', e); await g.frames(3); note(); await g.frames(120); press(cell(s.pos[s.on.indexOf(4)])); await g.frames(3); note(); await g.frames(120); press(cell(s.pos[s.on.indexOf(4)])); g.p.clock.now += 9000; await g.frames(3); note(); await g.frames(120); const m = choose(s); for (const [k, o] of m.calls.entries()) if (!isNaN(o) && !reply(s, k, o).cause) { press(cell(s.pos[k])); press(cell(+o)); break; } await g.frames(3); note(); press(r.querySelector('.tch-go')); press(r.querySelector('.tch-go')); for (let i = 0; i < 30 && v.peek().film; i++) { await new Promise(x => setTimeout(x, 20)); await g.frames(5); } await g.frames(300); g.p.clock.now += 9000; await g.frames(3); }
    v.dispose(); return seen; };
  const a = await show([]); for (const k of ['legTip','nearTip']) assert.equal(a.filter(x => x === k).length, 1, k + ' ' + a); assert.ok(a.filter(x => x === 'heartTip').length <= 1); assert.ok(kept.includes('legs') && kept.includes('near'), kept.join()); assert.deepEqual(await show(['legs','heart','near']), []);
}, 460, { query:'?lang=' + lang, flat:true }, lang);
for (const lang of ['en', 'tr']) await pitch(lang + ': Play says that the ball will be lost, more quietly than a goal or a shot, and never together with them', async (g, h, T) => {
  const count = {}; for (let seed = 1; seed <= 40; seed++) { const s = pushed(seed % 6, seed, seed % 8); if (s.outcome || s.turn === s.limit - 1) continue; g.open(s); await g.frames(3); const go = g.one('go'), n = v3.next(s, s.on.map(() => 'hold')), is = c => go.classList.contains(c), what = is('danger') ? 'now' : is('risk') ? 'then' : is('lost') ? 'lost' : '';
    count[what] = 1 + (count[what] ?? 0); assert.ok(is('danger') + is('risk') + is('lost') <= 1); if (what) assert.ok(go.textContent.includes(T.warn[what]), go.textContent); if (what === 'lost') assert.ok(s.side === 0 && n.side === 1 && n.goals[1] === s.goals[1] && n.goals[0] === s.goals[0]); if (s.side === 0 && n.side === 1 && n.goals.join() === s.goals.join()) assert.ok(what, 'a lost ball is said: ' + seed); }
  assert.ok(count.lost > 0 && count[''] > 0, JSON.stringify(count));
}, 460, { query:'?lang=' + lang }, lang);
await scene('the title grows from its left edge when a goal is scored, so nothing of it leaves the screen', async () => { const { readFileSync } = await import('node:fs'); assert.match(readFileSync(new URL('./touch.css', import.meta.url), 'utf8'), /\.tch-score\.hit\{[^}]*transform-origin:left/); });

for (const lang of ['en', 'tr']) await pitch(lang + ': what the one with the ball is told to do about a man who comes for him, he can do', async (g, h, T) => {
  const s = v3.setPuzzle({ team:0, on:[0,2], bench:[], pos:[10,5], opp:[14], jobs:['press'], side:0, k:0, limit:3, en:five }), pass = lang === 'en' ? /[Pp]ass/ : /[Pp]as /, shoot = lang === 'en' ? /shoot/ : /şut/, move = lang === 'en' ? /[Mm]ove away/ : /[Uu]zaklaş/;
  g.open(s); await g.frames(3); assert.equal(reply(s, 0, 'pass1').cause, 'greedy'); assert.ok(!v3.canScore(s)); assert.ok(!pass.test(h.line()) && !shoot.test(h.line()) && move.test(h.line()), h.line());
  const tired = { ...s, en:[0,3,3,3,5] }; g.open(tired); await g.frames(3); assert.ok(![pass, shoot, move].some(x => x.test(h.line().replace(/Efe alone.*/, ''))), h.line()); assert.ok(h.line().includes(T.chased('Efe', 1, [])), h.line());
}, 460, { query:'?lang=' + lang }, lang);

if (failed.length) { console.error(`joined: ${failed.length} of ${ran} scenes failed\n` + failed.join('\n')); process.exit(1); }
console.log(`joined: ${ran} scenes passed in ${(Number(process.hrtime.bigint() - from) / 1e9).toFixed(1)} s`);
process.exit(0);

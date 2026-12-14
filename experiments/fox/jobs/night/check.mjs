import {init} from '../../cast/light3d.js';
await init();
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkJob } from '../../contract.mjs';
import { environment, Element, trace } from '../../harness.mjs';
import { quality, summary, validate } from '../../take.js';
import { bots, create, sets, replay, unpack, carried } from './rules.js';
import { player, examples } from './players.js';
import { play, table } from './bots.mjs';
import { words as W, captions } from './text.js';
import { mount, mountC, timing } from './view.js';

await checkJob('night');
assert.ok(table());
const copy = (x) => JSON.parse(JSON.stringify(x));
const save = (s) => copy(s.checkpoint());
const reload = (c) => create({ ...c, checkpoint: c });
function finish(s, bot = bots.careful, stop = () => s.done()) {
  for (let n = 0; n < 19000 && !s.done() && !stop(s.view()); n++) s.step(bot(s));
  assert.ok(stop(s.view()), 'Unreached cue');
  return s.result();
}
const sizes = [
  [320, 568],
  [390, 844],
  [414, 725],
  [1222, 883],
  [1280, 720],
];
const expert = play(bots.careful);
assert.ok(expert.take.events.length === 20);
assert.deepEqual(
  [1, 5, 10, 24].map((n) => play(player(1, 1, n), 'trick').band),
  [3, 2, 1, 0]
);
assert.ok(play(player(1, 1, 44), 'take', 1, {}, 12, 'gentler').passed);
const edgeOfPass = play(player(1, 1, 45), 'take', 1, {}, 12, 'gentler');
assert.ok(!edgeOfPass.passed && edgeOfPass.parts.timing > 0 && quality(edgeOfPass.parts) < 0.55);
assert.ok(!play(player(1, 1, 45)).passed);

const samples = [];
function keep(s) {
  samples.push(copy(s.view()));
}
{
  const s = create({ mode: 'learn' }),
    g = s.view();
  keep(s);
  for (let i = 0; i < 1800; i++) s.step();
  assert.equal(g.tickCount, 0);
  s.step({ ...g.target, down: true });
  assert.ok(g.blocked);
  s.step({});
  s.step({ ...g.head, down: true });
  for (let i = 0; i < 9; i++) s.step({ ...g.target, down: true });
  s.step({});
  assert.equal(g.phase, 'ready');
  finish(s, bots.slow600, (g) => g.knocks === 1);
  keep(s);
  s.step({});
  assert.equal(g.phase, 'ready');
  assert.equal(g.hits, 0);
  finish(s, bots.slow600, (g) => g.knocks === 3);
  const t = g.tickCount;
  for (let i = 0; i < 1800; i++) s.step({ ...g.target, down: true });
  assert.equal(g.tickCount, t);
  assert.equal(captions(g).hint, W.lift);
  const resumed = reload(save(s));
  resumed.step({});
  assert.equal(resumed.view().knocks, 3);
  resumed.step({ ...g.hand, down: true });
  resumed.step({});
  assert.ok(resumed.result().passed);
}
{
  const s = create(),
    g = s.view();
  finish(s, bots.still, (g) => g.reason === 'lead');
  const t = g.tickCount;
  keep(s);
  for (let i = 0; i < 150; i++) s.step();
  assert.equal(g.tickCount, t);
  assert.equal(g.reason, null);
  assert.equal(g.reminders, 1);
  assert.ok(g.resume);
  s.step({ ...g.hand, down: true });
  finish(s, bots.still, (g) => g.reminders === 2);
  const c = save(s);
  assert.equal(reload(c).view().reminders, 2);
  const again = create({ used: c.reminders });
  finish(again, bots.still, (g) => g.i === 4);
  assert.equal(again.view().reason, null);
  assert.equal(quality(again.result().parts), 0);
}
{
  const s = create(),
    g = s.view();
  finish(s, bots.careful, (g) => g.phase === 'count');
  const before = g.tickCount;
  // Lifting to reposition before flash one retains the journey.
  s.step({});
  assert.equal(g.tickCount, before);
  assert.ok(g.waiting);
  for (let i = 0; i < 265; i++) s.step({ ...g.target, down: true });
  assert.equal(g.reason, 'count');
  for (let i = 0; i < 64; i++) s.step({});
  keep(s);
  const resumed = reload(save(s));
  assert.equal(resumed.view().demo, 64);
  for (let i = 0; i < 86; i++) resumed.step({});
  assert.equal(resumed.view().reason, null);
  assert.equal(resumed.view().tickCount, before);
  const r = finish(resumed);
  assert.ok(r.passed && validate(r.take));
  unpack(r.take);
  assert.deepEqual(r.parts, expert.parts);
}
console.log('PASS lesson waits, early lift, frozen examples, regrip and carry-over limit');

for (const n of [1, 10, 40]) {
  for (const air of [{}, ...Object.values(examples)]) {
    const full = play(bots.careful, 'production', n, air);
    const split = play(player(1, 1, 1, 'split'), 'production', n, air);
    const neglect = play(player(1, 1, 1, 'neglect'), 'production', n, air);
    assert.ok(full.passed && split.passed && full.banked > split.banked && split.banked > 0);
    assert.ok(full.seconds >= 120 && full.seconds <= 300);
    assert.ok(neglect.banked>0 && neglect.banked<full.banked && neglect.attempts===full.attempts);
    if (!air.moon)
      console.log(
        'PASS turn set',
        n,
        full.seconds.toFixed(2),
        's · correct / split / lost',
        full.work,
        split.work,
        neglect.banked
      );
  }
}
{
  const s = create({ mode: 'production' }),
    g = s.view();
  s.step({ key: 'bank' });
  assert.ok(!s.done());
  finish(s, bots.careful, (g) => g.bank);
  keep(s);
  const c = save(s);
  assert.equal(g.i, 4);
  assert.equal(g.turn, 1);
  const idle=reload(c);
  for (let k=0;k<900;k++)idle.step();
  assert.ok(idle.view().i>g.i);
  const bank = reload(c);
  bank.step({ key: 'bank' });
  const r = bank.result();
  assert.equal(r.banked, g.work);
  assert.ok(r.passed && r.banked > 0 && !r.take);
  bank.step({ key: 'bank' });
  assert.deepEqual(reload(save(bank)).result(), r);
  const split = reload(c);
  split.step({ key: 'split' });
  assert.ok(split.view().split);
  assert.ok(split.view().groups.every((v, i) => v < g.groups[i]));
  keep(split);
  const old = g.groups.slice(),
    worst = g.worst;
  s.step({ key: String(worst + 1) });
  assert.equal(g.groups[worst], 0);
  assert.deepEqual(
    g.groups,
    old.map((v, i) => (i === worst ? 0 : v))
  );
  const failed = finish(split, (s) => {
    const v = s.view();
    return v.phase === 'lead' ? { ...(v.t < 60 ? { x: 0, y: 0 } : v.target), down: true } : bots.careful(s);
  });
  assert.ok(failed.hits<failed.attempts && failed.banked>0);
  keep(split);
  const abandon = finish(s, (v) => (v.view().phase === 'ready' ? bots.careful(v) : {}));
  assert.equal(abandon.banked,r.banked);
  assert.equal(abandon.work,r.work);
  assert.ok(abandon.creditedSeconds>0 && abandon.creditedSeconds<abandon.seconds);
}
{
  // A perfect last flash cannot repair an omitted required picture.
  const s = create();
  const r = finish(s, (s) =>
    s.view().phase === 'lead' && s.view().i === 5 ? { ...s.view().leg.from, down: true } : bots.careful(s)
  );
  assert.ok(!r.passed && r.release === 1 && r.hits < 19);
  assert.equal(r.take.events.length, 19);
  unpack(r.take);
  const memorized = create({ set: sets(12, 10, 'square') });
  for (const [, , x, y, d] of expert.take.path.slice(1))
    memorized.step({ x: x / 10000, y: y / 10000, down: d === 1 });
  for (let i = 0; i < 1000; i++) memorized.step();
  assert.ok(!memorized.result().passed);
}
console.log(
  'PASS early bank, automatic split, single correction, retained points, omitted light and stale inputs'
);

for (const mode of ['learn', 'take', 'production', 'trick']) {
  const s = create({ mode });
  for (const goal of [
    (g) => g.phase === 'lead' && g.t === 50,
    (g) => g.phase === 'count' && g.knocks === 2,
  ]) {
    finish(s, bots.careful, goal);
    keep(s);
    s.pause();
    const c = save(s),
      b = reload(c);
    assert.ok(b.view().resume);
    for (let i = 0; i < 20; i++) b.step({});
    assert.deepEqual(save(b), c);
    const v = b.view();
    b.step({ ...v.hand, down: true });
    assert.ok(!b.done() && !v.resume);
    c.moves[0] = [0, 0, 9];
    assert.throws(() => reload(c));
  }
  const r = finish(s);
  assert.ok(r.passed);
  assert.deepEqual(reload(save(s)).result(), r);
  keep(s);
}
{
  const edge = create();
  edge.step({ x: 0.332999, y: 0.38, down: true });
  assert.equal(edge.view().phase, 'lead');
  const b = reload(save(edge));
  assert.equal(b.view().tickCount, 1);
}
for (const bot of [bots.careful, bots.slow600, bots.sloppy, ...bots.styles]) {
  const { take } = play(bot);
  assert.ok(validate(take));
  const s = replay(copy(take), sets(12, 40), { original: true });
  for (let i = 1; i <= take.ticks; i++) {
    s.step();
    const { head, drift } = s.view();
    assert.deepEqual(
      [head.x, head.y, drift].map((x) => Math.round(10000 * x)),
      take.path[i].slice(5, 8)
    );
  }
  assert.deepEqual(s.result().parts, take.parts);
  assert.ok(s.done() && !s.result().take);
  const shifted = replay(take, sets(174, 40, 'loft'), { inherit: examples.wide });
  shifted.step({ key: 'skip' });
  assert.ok(shifted.done() && !shifted.result().take);
  if (bot === bots.careful) assert.ok(shifted.result().passed && shifted.result().hits === 19);
}
for (const change of [
  (t) => t.path[100][2]++,
  (t) => (t.path[44][3] = -2),
  (t) => t.events[0].dt++,
  (t) => t.style.lift++,
  (t) => (t.parts.moon = 0.111),
  (t) => (t.set.spec.cue = 'other'),
  (t) => (t.passed = false),
]) {
  const t = copy(expert.take);
  change(t);
  assert.throws(() => unpack(t));
}
console.log('PASS interrupted drags, count, checkpoint damage, exact and changed helpers');

const earlier = {};
for (const id of ['moon', 'bird', 'bite', 'lamp', 'call', 'street', 'answer', 'towns']) {
  const job = await import('../' + id + '/rules.js');
  earlier[id] = finish(
    job.create({ mode: 'take', seed: 12, set: job.sets(12, 1), inherit: earlier }),
    job.bots.careful
  ).take;
  assert.ok(earlier[id]?.passed, id);
}
{
  const summaries = Object.fromEntries(Object.entries(earlier).map(([id, t]) => [id, summary(t, 1)]));
  const original = create({ inherit: earlier }),
    air = original.view().air;
  assert.deepEqual(air, create({ inherit: summaries }).view().air);
  assert.equal(air.overlap, summaries.street.overlap);
  const pauses = Array.from({ length: 8 }, (_, i) => summaries.answer['pause' + i]);
  assert.equal(air.spread, Math.max(...pauses) - Math.min(...pauses));
  assert.equal(air.x, summaries.towns.exitX);
  assert.equal(air.speed, summaries.towns.exitSpeed);
  assert.equal(air.tempo, summaries.bird.tempo);
  const r = finish(original);
  assert.ok(r.passed);
  assert.equal(carried(summary(r.take))[0].value, original.view().echo);
  const ghost = replay(r.take, undefined, { inherit: { street: { overlap: 1 } } });
  assert.equal(ghost.view().air.tempo, air.tempo);
  assert.notEqual(ghost.view().layers[19].lag, original.view().layers[19].lag);
  for (const key of ['moon', 'street', 'answer']) {
    const other = create({ inherit: { ...summaries, [key]: examples.wide[key] } });
    assert.notEqual(other.view().layers[19].lag, original.view().layers[19].lag);
  }
  assert.deepEqual(create({ inherit: { moon: { v: 0 } } }).view().air, create().view().air);
  for (let seed = 0; seed < 50; seed++) {
    const small = play(player(15, 6, 15, 'correct', { seed, w: 320, h: 513 }), 'take', 1, summaries);
    assert.ok(small.passed && small.hits === 19);
  }
  console.log('PASS eight real earlier takes and summary inputs', JSON.stringify(air));
}

for (const [name, inherit] of Object.entries(examples))
  for (const [delay, noise] of [
    [1, 1],
    [15, 6],
    [36, 10],
  ]) {
    const scores = [];
    for (const [w, height] of sizes)
      for (let seed = 1; seed <= 8; seed++) {
        const bot = player(delay, noise, delay, 'correct', { seed, w, h: height - 55 });
        const r = play(bot, 'take', 1, inherit, seed);
        if (delay === 36) assert.ok(play(bot, 'learn', 1, inherit, seed).passed);
        assert.ok(
          r.done &&
            (delay === 1
              ? r.score >= 90
              : delay === 15
                ? r.score >= 60 && r.score <= 80 && r.passed
                : r.score >= 30)
        );
        scores.push(r.score);
      }
    console.log('PASS', name, delay, 'ticks', Math.min(...scores), Math.max(...scores));
  }

environment();
{
  const s = create();
  let checked = 0;
  while (!s.done()) {
    s.step(bots.careful(s));
    const g = s.view();
    if (g.phase !== 'lead' || g.tickCount % 6) continue;
    for (const [w, h] of sizes) {
      const f = timing(g, w, h - 55);
      if (!f) continue;
      const clear = (a) => Math.abs(a.x * w - f.x) > f.span / 2 + 18 || Math.abs(a.y * (h - 55) - f.y) > 49;
      assert.ok(clear(g.target) && clear(g.hand), JSON.stringify([w, h, f, g.target, g.hand]));
      checked++;
    }
  }
  assert.ok(checked > 900);
  console.log('PASS signed feedback clear of hand and target in', checked, 'samples');
}
let passes = 0;
function fakeGL() {
  return {
    debug: {},
    info: { reset() {} },
    setSize() {},
    setRenderTarget() {},
    dispose() {},
    forceContextLoss() {},
    getContext: () => ({ isContextLost: () => false }),
    render(scene, camera) {
      passes++;
      scene.updateMatrixWorld(true);
      for (const o of scene.children)
        if (o.visible && o.isMesh && o.layers.test(camera.layers)) {
          assert.ok(o.matrixWorld.elements.every(Number.isFinite));
          if (camera.layers.mask === 2) assert.equal(o.material, o.userData.mask);
        }
    },
  };
}
for (const [w, height] of sizes)
  for (const look of ['a', 'b', 'c'])
    for (const motion of ['full', 'reduced']) {
      const h = height - 55;
      const canvas = Object.assign(new Element(), { clientWidth: w, clientHeight: h });
      const seen = [];
      const sound = Object.fromEntries(
        ['knock', 'note', 'echo', 'paper'].map((id) => [id, () => seen.push(id)])
      );
      const opt = { look, motion, sound };
      const renderer = look === 'c' ? mountC(canvas, opt, fakeGL) : mount(canvas, opt);
      renderer.resize();
      for (const g of samples) {
        const calls = trace(() => assert.equal(renderer.draw(g, 1.5), true));
        const n = seen.length;
        renderer.draw(g, 1.5);
        assert.equal(seen.length, n);
        const lights = calls.filter(
          ([op, x, y, width, height]) => op === 'fillRect' && width === height && width < 4
        );
        assert.equal(lights.length, 400);
        const labels = calls.filter(([op]) => op === 'fillText');
        const words = Object.values(captions(g)).join(' · ');
        assert.ok(labels.some(([, word]) => word === captions(g).title));
        for (const [, s, x, y, max] of labels) {
          assert.ok(words.includes(s), s + ' not in DOM captions');
          assert.ok(s && x >= 0 && x <= w && y >= 0 && y <= h && max > 0, s + ' out of bounds');
        }
      }
      assert.ok(seen.includes('echo') && seen.includes('knock') && seen.includes('paper'));
      if (look === 'c') {
        canvas.fire('webglcontextlost');
        assert.equal(renderer.draw(samples[0], 2), false);
      }
      renderer.dispose();
    }
assert.equal(passes, 5 * 2 * samples.length * 4);
console.log(
  'PASS three looks, five sizes, both motion settings, DOM labels, audio triggers and',
  passes,
  'mock render passes'
);

{
  // Host decorates the view with a new wrapper on each draw.
  const knocks = [];
  const r = mount(new Element(), { look: 'b', sound: { knock: (kind) => knocks.push(kind) } });
  const s = create();
  finish(s);
  for (let i = 0; i <= 180; i++) r.draw({ ...s.view() }, i / 60);
  assert.deepEqual(knocks, [true, true, true]);
  r.dispose();
}
const html = readFileSync(new URL('./demo.html', import.meta.url), 'utf8');
assert.doesNotMatch(html, /\son\w+=|<script(?![^>]*\bsrc=)/i);
const storage = 'fox:night:demo:v1';
const store = new Map([
  [storage, '{bad'],
  ['fox:run:v1', 'untouched'],
]);
let serial = 0;
async function page(w, h, search = '') {
  environment();
  const ids = new Map(
    [...html.matchAll(/<[^>]* id="(\w+)"[^>]*>/g)].map((m) => [
      m[1],
      Object.assign(new Element(), { hidden: /\bhidden\b/.test(m[0]) }),
    ])
  );
  const get = (id) => ids.get(id),
    board = get('board');
  document.getElementById = get;
  for (const el of [get('stage'), board])
    Object.assign(el, {
      clientWidth: w,
      clientHeight: h,
      getBoundingClientRect: () => ({ left: 0, top: 55 }),
    });
  let now = 0,
    next;
  Object.assign(globalThis, {
    location: { search },
    requestAnimationFrame: (fn) => {
      next = fn;
    },
    matchMedia: () => new Element(),
    localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) },
  });
  await import('./demo.js?test=' + ++serial);
  function event(el, type, data) {
    const e = new Event(type);
    Object.defineProperty(e, 'timeStamp', { value: now });
    el.dispatchEvent(Object.assign(e, data));
  }
  next(now);
  return {
    get,
    save: () => JSON.parse(store.get(storage)),
    frame(n = 1) {
      now += (n * 1000) / 60;
      next(now);
    },
    key(type, key) {
      event(window, 'key' + type, { key });
    },
    point(type, { x, y }, id = 1) {
      event(board, 'pointer' + type, {
        clientX: x * w,
        clientY: y * h + 55,
        pointerId: id,
        isPrimary: id === 1,
        pointerType: w < 600 ? 'touch' : 'mouse',
        button: 0,
      });
    },
  };
}
{
  const demo = await page(414, 670, '?mode=take&look=b');
  const s = create({ inherit: examples.quiet });
  let held = false;
  while (!s.done()) {
    const input = bots.careful(s);
    if (input.down) demo.point(held ? 'move' : 'down', input);
    if (!input.down && held) demo.point('up', input);
    if (!s.view().tickCount) {
      demo.point('down', { x: 0.5, y: 0 }, 2);
      demo.point('up', { x: 0.5, y: 0 }, 2);
    }
    s.step(input);
    held = input.down;
    demo.frame();
  }
  assert.ok(!demo.get('card').hidden);
  assert.deepEqual(demo.save().lastTake, s.result().take);
  assert.ok(demo.get('spoken').textContent.includes(W.chick));
  assert.equal(demo.get('tip').textContent, W.tip[s.result().tip]);
  const fresh = await page(320, 513);
  assert.equal(fresh.get('score').textContent, demo.get('score').textContent);
  fresh.get('again').click();
  fresh.frame();
  assert.ok(fresh.get('card').hidden);
  fresh.get('mode').value = 'replay';
  fresh.get('mode').fire('change');
  fresh.frame();
  fresh.get('action').click();
  assert.ok(!fresh.get('card').hidden);
  fresh.get('go').click();
  fresh.frame();
  assert.equal(fresh.get('mode').value, 'production');
}
{
  const desktop = await page(1222, 828, '?mode=production&look=a');
  const s = create({ mode: 'production', inherit: examples.quiet });
  let held = false;
  while (!s.done() && !s.view().bank) {
    const input = bots.careful(s);
    if (input.down) desktop.point(held ? 'move' : 'down', input);
    if (!input.down && held) desktop.point('up', input);
    held = input.down;
    s.step(input);
    desktop.frame();
  }
  assert.ok(s.view().bank && !desktop.get('action').hidden);
  desktop.key('down', 'b');
  desktop.frame();
  assert.ok(desktop.save().scene.banked);
  assert.ok(!desktop.get('card').hidden);
  const again = await page(390, 789, '?mode=take');
  again.key('down', ' ');
  again.frame(3);
  window.fire('blur');
  const saved = again.save();
  assert.ok(saved.scene.moves.length);
  const resumed = await page(390, 789);
  assert.ok(resumed.get('spoken').textContent.includes(W.grip));
  resumed.point('down', { x: 0.26, y: 0.32 });
  resumed.frame(3);
  resumed.point('cancel', { x: 0.26, y: 0.32 });
  assert.ok(resumed.save().scene.moves.length > saved.scene.moves.length);
  const bad = resumed.save();
  bad.scene.moves[0] = [0, 0, 8];
  store.set(storage, JSON.stringify(bad));
  const fallback = await page(390, 789, '?look=c');
  assert.equal(fallback.get('mode').value, 'learn');
  assert.ok(!fallback.get('fallback').hidden);
}
assert.equal(store.get('fox:run:v1'), 'untouched');
console.log(
  'PASS touch take, retry, replay, mouse production, keyboard bank, pause, cancellation, reload and 3D fallback'
);

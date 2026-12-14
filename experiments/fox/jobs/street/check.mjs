import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkJob } from '../../contract.mjs';
import { environment, Element, trace } from '../../harness.mjs';
import { summary, validate } from '../../take.js';
import * as moon from '../moon/rules.js';
import * as bird from '../bird/rules.js';
import * as bite from '../bite/rules.js';
import { bots, create, sets, replay, unpack, carried, primary } from './rules.js';
import { route, even, target } from './street.js';
import { player } from './players.js';
import { play, table } from './bots.mjs';
import { words as W, captions } from './text.js';
import { mount, mountC } from './view.js';

await checkJob('street');
const {init}=await import('../../cast/light3d.js');
await init();
assert.ok(table());
const copy = (x) => JSON.parse(JSON.stringify(x));
const finish = (s, bot, stop = () => s.done()) => {
  for (let k = 0; k < 19000 && !s.done() && !stop(s.view()); k++) s.step(bot(s));
  assert.ok(stop(s.view()), 'Unreached cue');
  return s.result();
};
const expert = play(bots.careful),
  prod = play(bots.careful, 'production');
const novice = play(bots.slow600);
assert.equal(novice.tip, 'earlier');
assert.ok(play(bots.slowRetry).score > novice.score);
assert.ok(expert.seconds > 170 && expert.seconds < 190);
assert.equal(expert.hits, 34);
assert.equal(expert.take.events.length, 68);
assert.deepEqual(
  [0, 5, 12, 18].map((t) => play(player(t), 'trick').band),
  [3, 2, 1, 0]
);
assert.equal(play(player(-3, 0, 0), 'trick').band, 0);
assert.equal(play(player(8, 0, 0), 'trick').band, 0);

{
  const s = create({ mode: 'learn' }),
    g = s.view();
  for (let i = 0; i < 300; i++) s.step({});
  assert.equal(g.tickCount, 0);
  assert.equal(g.intro, 180);
  s.step({ ...primary(g), down: true });
  for (let i = 0; i < 4; i++) {
    finish(
      s,
      () => ({}),
      (v) => v.wait === 'press'
    );
    const t = g.tickCount;
    for (let i = 0; i < 300; i++) s.step({});
    assert.equal(g.tickCount, t);
    const touch = { ...g.target, down: true };
    finish(
      s,
      () => touch,
      (v) => v.wait === 'lift'
    );
    for (let i = 0; i < 300; i++) s.step(touch);
    assert.equal(g.tickCount, t + g.f.rise);
    s.step({});
    assert.equal(g.dark + g.double, 0);
    finish(
      s,
      () => ({}),
      (v) => v.i === i + 1
    );
  }
  finish(
    s,
    () => ({}),
    (v) => !!v.retry
  );
  assert.equal(g.hits, 4);
  assert.ok(captions(g).correction);
  assert.ok(finish(s, bots.careful).passed);
}
console.log('PASS four press/lift teaching waits and local recovery');

for (const skip of ['corner', 'crossing', 'long', 'near', 'tail']) {
  const r = play((s) => {
    const { f, i } = s.view();
    return (skip === 'tail' ? i >= 23 : f.kind === skip && i > 0) ? {} : bots.careful(s);
  });
  assert.ok(r.done && !r.passed, skip);
}
for (const mode of ['take', 'production']) {
  // A stronger repeater aims at the actual lamp and even gets one
  // perfectly timed edge. Its other edge is a fixed interval away.
  for (const release of [true, false])
    for (let hold = 6; hold <= 105; hold++) {
      const r = play((s) => {
        const g = s.view(),
          t = g.t + 1;
        const start = release ? g.f.seam - hold : g.f.press;
        return { ...primary(g), down: g.phase !== 'hold' || g.bank || (t >= start && t < start + hold) };
      }, mode);
      assert.ok(!r.passed && !r.banked, mode + ' fixed hold ' + hold);
    }
  for (const bad of [bots.still, bots.repeat, bots.primary]) {
    const r = play(bad, mode);
    assert.equal(r.score, 0);
    assert.ok(r.done || mode==='production' && !r.seconds);
  }
}
const memory = play(
  (s) => {
    const g = s.view();
    if (g.phase === 'ready') return { ...primary(g), down: true };
    const m = expert.take.path[g.tickCount + 1]?.[2];
    return { ...primary(g), down: m > 0 || (g.grip && m !== -1) };
  },
  'take',
  10
);
assert.ok(!memory.passed);
console.log('PASS omissions, 400 fixed-duration hands and memorized commands on a changed street');

{
  const s = create({ mode: 'production' }),
    g = s.view();
  const evenRun = play(player(1, 1), 'production');
  assert.ok(evenRun.passed && evenRun.work < prod.work);
  assert.ok(evenRun.take.set.lamps[1] < prod.take.set.lamps[1]);
  const first = (f) => route({ ...g, lamps: f }).legs[0];
  const safe = first(even),
    far = first(prod.take.set.lamps);
  assert.ok(far.margin < safe.margin && far.rise > safe.rise && far.pay > safe.pay);
  // Exactly the same late movement relative to the two marks.
  const steady = player(18),
    risk = player(18, 0, 18, true);
  const bankFirst = (bot) => (sim) => (sim.view().bank ? { key: 'bank' } : bot(sim));
  assert.ok(play(bankFirst(steady), 'production').banked > 0);
  assert.ok(play(bankFirst(risk), 'production').banked < play(bankFirst(steady), 'production').banked);
  finish(s, bots.careful, (v) => v.bank);
  const at = g.tickCount,
    stake = g.work;
  const next = create({...s.checkpoint(),checkpoint:s.checkpoint()});
  next.step(bots.careful(next));
  for (let i = 0; i < 400; i++) next.step({});
  assert.ok(next.view().tickCount>=at+400);
  assert.ok(g.bank && stake > 0);
  const c = copy(s.checkpoint());
  const lost = create({ ...c, checkpoint: c });
  const r = finish(lost, (sim) => (sim.view().bank ? bots.careful(sim) : {}));
  assert.ok(!r.passed && r.banked===stake && r.work===stake && r.creditedSeconds>0);
  s.step({ key: 'bank' });
  const paid = s.result();
  assert.equal(paid.banked, stake);
  assert.ok(paid.passed && !paid.take);
  s.step({ key: 'bank' });
  assert.deepEqual(paid, s.result());
  const saved = copy(s.checkpoint());
  assert.deepEqual(create({ ...saved, checkpoint: saved }).result(), paid);
  console.log('PASS long / even work, bank once, risk and lose', prod.work, evenRun.work, stake);
}
for (const mode of ['learn', 'take', 'production', 'trick']) {
  const s = create({ mode });
  finish(s, bots.careful, (g) => g.grip && g.t === g.f.press + 8);
  s.pause();
  const c = copy(s.checkpoint());
  const restored = create({ ...c, checkpoint: c });
  for (let i = 0; i < 240; i++) restored.step({});
  assert.equal(restored.view().tickCount, s.view().tickCount);
  assert.deepEqual(finish(restored, bots.careful), finish(s, bots.careful));
  assert.ok(s.result().passed);
  c.moves[0] = -1;
  assert.throws(() => create({ ...c, checkpoint: c }));
}
for (const { take: t } of [expert, prod, novice]) {
  assert.ok(validate(t));
  unpack(copy(t));
  const s = replay(copy(t));
  for (let i = 1; i <= t.ticks; i++) {
    s.step();
    const g = s.view();
    if (!g.t) continue;
    assert.equal(g.shadows, t.path[i][3]);
    assert.equal(Math.round(g.progress * 10000), t.path[i][4]);
  }
  assert.ok(s.done() && !s.result().take);
  assert.deepEqual(s.result().parts, t.parts);
}
for (const change of [
  (t) => t.path[100][3]++,
  (t) => (t.path[44][2] = 400),
  (t) => t.events[0].dt++,
  (t) => t.style.arrival++,
  (t) => (t.parts.pace = 0.111),
  (t) => (t.set.spec.cue = 'other'),
  (t) => (t.passed = false),
]) {
  const t = copy(expert.take);
  change(t);
  assert.throws(() => unpack(t));
}
console.log('PASS checkpoint recovery, original shadows and stride, corrupt recordings rejected');

{
  const upstream = {};
  for (const job of [moon, bird, bite]) {
    const take = finish(job.create({ mode: 'take', seed: 12, inherit: upstream }), job.bots.careful).take;
    assert.ok(take?.passed);
    upstream[job.meta.id] = take;
  }
  const inherited = create({ inherit: upstream }).view();
  assert.equal(inherited.air.reach, Math.round(summary(upstream.bite).reach));
  const changed = {
    bird: { width: 0.95 },
    bite: { reach: 55 },
    moon: { amplitude: 1, hz: 0.6 },
    call: { offset: 18 },
    lamp: { side: 0.12, distance: 0.72, shake: 0.55 },
  };
  const other = create({ inherit: changed }).view();
  assert.notEqual(inherited.f.span, other.f.span);
  assert.notEqual(inherited.f.press, other.f.press);
  const base = create().view();
  for (const [id, v] of Object.entries(changed)) {
    const test = create({ inherit: { [id]: v } }).view();
    assert.notDeepEqual(
      [test.f.span, test.f.rise, test.f.margin],
      [base.f.span, base.f.rise, base.f.margin],
      id
    );
  }
  const original = play(bots.careful, 'take', 1, upstream).take;
  assert.ok(original.passed);
  const edited = replay(original, undefined, { inherit: changed });
  const exact = replay(original, undefined, { inherit: changed, original: true });
  assert.deepEqual(exact.view().air, inherited.air);
  assert.deepEqual(edited.view().air, other.air);
  const links = carried(summary(original, 7));
  const edges = links.slice(0, 3);
  assert.equal(edges.length, 3);
  assert.deepEqual(links.slice(3), edges.map(edge => ({ ...edge, to: 'towns' })));
  assert.ok(
    edges.every(
      (e) =>
        e.to === 'answer' &&
        original.anchors[original.path[e.from.tick][0]].name === e.from.anchor &&
        e.from.tick < original.ticks
    )
  );
  assert.deepEqual(create({ inherit: { moon: { v: -1 } } }).view().air, base.air);
  const hand = play(bots.careful, 'take', 1, changed);
  assert.ok(hand.passed);
  for (let n of [1, 10, 40]) {
    const s = create({ mode: 'production', set: sets(12, n), inherit: changed });
    for (const f of route({ ...s.view(), lamps: [100, 474, 734, 900] }).legs) {
      const { x, y } = target(f, f.press - 1);
      assert.ok(x * 320 > 22 && (1 - x) * 320 > 22 && y * 400 > 22 && (1 - y) * 400 > 22);
    }
  }
}
console.log('PASS Moon, Bird and Bite recordings, separate inherited effects and changed helper physics');

// Exercise the real cast and the two-pass Three.js scene. No browser,
// GPU, speaker or pixels are involved in this command-level check.
environment();
const sizes = [
  [414, 725],
  [320, 568],
  [390, 844],
  [1280, 720],
  [1222, 883],
];
const samples = [];
for (const mode of ['learn', 'production', 'take']) {
  const s = create({ mode, set: sets(12, mode === 'production' ? 40 : 1) }),
    g = s.view();
  const keep = () => samples.push(copy(g));
  keep();
  const bot = mode === 'take' ? player(-18, 0, 12) : bots.careful;
  for (let i = 0; !s.done() && i < 19000; i++) {
    s.step(bot(s));
    if (
      g.i < 4 &&
      ([64, g.f.press, g.f.seam, g.f.seam + 5].includes(g.t) || g.signal?.tick === g.tickCount) &&
      !g.bank
    )
      keep();
    if (g.bank && g.i === 3) keep();
  }
  keep();
}
assert.ok(samples.some((g) => g.shadows === 3));
const cleanScene = create();
finish(cleanScene, bots.careful);
samples.push(copy(cleanScene.view()));
assert.ok(cleanScene.view().answer);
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
        const labels = calls.filter(([op]) => op === 'fillText');
        const words = Object.values(captions(g)).join(' · ');
        assert.ok(labels.some(([, word]) => word === captions(g).line));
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

const html = readFileSync(new URL('./demo.html', import.meta.url), 'utf8');
assert.doesNotMatch(html, /\son\w+=|<script(?![^>]*\bsrc=)/i);
const storage = 'fox:street:demo:v1';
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
  const s = create({ inherit: { moon: { amplitude: 0.12, hz: 0.33 } } });
  let held = false;
  while (!s.done()) {
    const input = bots.careful(s);
    if (input.down && !held) demo.point('down', input);
    if (input.down && held) demo.point('move', input);
    if (!input.down && held) demo.point('up', input);
    if (s.view().tickCount === 0) {
      demo.point('down', { x: 0.5, y: 0 }, 2);
      demo.point('up', { x: 0.5, y: 0 }, 2);
    }
    held = input.down;
    s.step(input);
    demo.frame();
  }
  assert.equal(demo.get('card').hidden, false);
  assert.deepEqual(demo.save().lastTake, s.result().take);
  assert.equal(demo.get('tip').textContent, W.tip[s.result().tip]);
  const reload = await page(320, 513);
  assert.equal(reload.get('score').textContent, demo.get('score').textContent);
  reload.get('again').click();
  reload.frame();
  assert.ok(reload.get('card').hidden);
  reload.get('mode').value = 'replay';
  reload.get('mode').fire('change');
  reload.frame();
  reload.get('action').click();
  assert.ok(!reload.get('card').hidden);
  reload.get('go').click();
  reload.frame();
  assert.equal(reload.get('mode').value, 'production');
}
{
  const desktop = await page(1222, 828, '?mode=production&look=a');
  desktop.point('down', { x: 0.367, y: 0.63 });
  desktop.frame();
  desktop.point('move', { x: 0.445, y: 0.63 });
  desktop.frame();
  desktop.point('cancel', { x: 0.445, y: 0.63 });
  assert.deepEqual(desktop.save().scene.lamps, even);
  desktop.key('down', 'ArrowRight');
  assert.equal(desktop.save().scene.lamps[1], 387);
  desktop.point('down', { x: 0.387, y: 0.63 });
  desktop.frame();
  desktop.point('move', { x: 0.445, y: 0.63 });
  desktop.frame();
  desktop.point('up', { x: 0.445, y: 0.63 });
  desktop.frame();
  window.fire('blur');
  assert.equal(desktop.save().scene.lamps[1], 445);
  const resumed = await page(1280, 665);
  const c = resumed.save().scene;
  assert.equal(c.lamps[1], 445);
  const sim = create({ ...c, checkpoint: c });
  let held = false;
  for (let i = 0; i < 2000 && !sim.view().bank; i++) {
    const g = sim.view();
    const down = g.phase === 'place' || g.phase==='ready' && !g.blocked || (g.t + 1 >= g.f.press && g.t + 1 < g.f.seam);
    if (held !== down) resumed.key(down ? 'down' : 'up', ' ');
    held = down;
    sim.step({ ...primary(g), down });
    resumed.frame();
  }
  assert.ok(sim.view().bank && !resumed.get('action').hidden);
  resumed.key('down', 'b');
  assert.ok(resumed.save().scene.banked && !resumed.get('card').hidden);
  const bad = resumed.save();
  bad.scene.moves[0] = -1;
  store.set(storage, JSON.stringify(bad));
  const fresh = await page(390, 789, '?look=c');
  assert.equal(fresh.get('mode').value, 'learn');
  assert.equal(fresh.get('fallback').hidden, false);
  fresh.point('down', { x: 0.43, y: 0.735 });
  fresh.point('up', { x: 0.43, y: 0.735 });
  fresh.frame(4);
  window.fire('blur');
  assert.ok(fresh.save().scene.moves.length > 0);
}
assert.equal(store.get('fox:run:v1'), 'untouched');
console.log(
  'PASS standalone touch take, score, replay, retry, mouse, keyboard bank, cancellation, reload, damaged save and 3D fallback'
);

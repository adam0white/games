import {init} from '../../cast/light3d.js';
await init();
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkJob } from '../../contract.mjs';
import { Element, environment, trace } from '../../harness.mjs';
import { summary, validate } from '../../take.js';
import { hitChance } from '../../../kit/curve.js';
import { guide, seat, voices, sources, stroke, half } from './score.js';
import { bots, carried, create, sets, replay, unpack } from './rules.js';
import { examples } from './examples.js';
import { play, table } from './bots.mjs';
import { hand, playAt } from './players.js';
import { words as W, captions } from './text.js';
import { mount, mountC, placement } from './view.js';

await checkJob('answer');
assert.ok(table());
const copy = (obj) => JSON.parse(JSON.stringify(obj));
function run(s, bot = bots.expert, until = () => s.done()) {
  for (let i = 0; !s.done() && !until(s.view()) && i < 19000; i++) s.step(bot(s));
  assert.ok(until(s.view()), 'Unreached cue');
  return s.result();
}
const resume = (s) => {
  const checkpoint = copy(s.checkpoint());
  return create({ ...checkpoint, checkpoint });
};
const idle = () => ({});
const samples = [];
const sizes = [
  [414, 725],
  [320, 568],
  [390, 844],
  [1280, 720],
  [1222, 883],
];
const expert = play(bots.expert);
const slow = play(bots.slow600);
assert.equal(slow.tip, 'earlier');
assert.ok(play(bots.slowRetry).score > slow.score + 20);
assert.deepEqual(
  [0, 4, 7, 11].map((offset) => play(playAt({ offset }), 'trick').band),
  [3, 2, 1, 0]
);
assert.ok(play(bots.slow600, 'take', 1, {}, 12, 'gentler').score > slow.score);

{
  const s = create({ mode: 'learn' });
  const g = s.view();
  for (let i = 0; i < 600; i++) s.step({});
  assert.equal(g.t, 0);
  samples.push(copy(g));
  const f = g.f,
    at = (y, down = true) => ({ x: f.x, y, down });
  s.step(at(f.y - 0.06));
  s.step(at(f.y + 0.08, false));
  assert.equal(g.hits, 0);
  assert.equal(captions(g).line, W.aimHigher);
  s.step(at(f.y - stroke));
  s.pause();
  s.step(at(f.y + 0.01, false));
  assert.equal(g.hits, 0);
  s.step(at(f.y - stroke));
  for (let i = 0; i < 600; i++) s.step(at(f.y + 0.02));
  assert.equal(g.hits, 0);
  assert.equal(captions(g).hand, W.lift);
  samples.push(copy(g));
  s.step({});
  assert.equal(g.hits, 1);
  const r = run(resume(s), bots.slow600);
  assert.ok(r.passed && Number.isFinite(r.meanMs));
  assert.deepEqual(copy(r), r);
}
{
  const s = create(),
    g = s.view();
  run(s, idle, (v) => v.phase === 'reminder');
  assert.equal(g.i, 2);
  const t = g.t;
  assert.equal(captions(g).line, W.missed);
  for (let i = 0; i < 149; i++) s.step({});
  assert.equal(g.t, t);
  samples.push(copy(g));
  const reload = resume(s);
  assert.equal(reload.view().practice, 149);
  reload.step({});
  assert.equal(reload.view().phase, 'play');
  assert.equal(reload.view().t, t);
  const r = run(reload, idle);
  assert.equal(r.reminders, 2);
  assert.equal(r.hits, 0);
  assert.equal(reload.view().tickCount, r.take.ticks + 300);
  const retry = create({ used: r.reminders });
  run(retry, idle);
  assert.equal(retry.view().tickCount, retry.view().t);
  const helped = create();
  run(helped, playAt({ aim: 0.16 }), (v) => v.phase === 'reminder');
  assert.equal(captions(helped.view()).line, W.offTarget);
  run(helped, bots.expert, (v) => v.phase === 'play');
  assert.equal(helped.view().hits, 0);
  assert.equal(helped.view().i, 2);
  assert.ok(run(helped).passed);
}
{
  // A sweep that crosses on the up sample is measured between ticks.
  const s = create(),
    g = s.view(),
    f = g.f;
  run(s, idle, (v) => v.t === f.at - 2);
  s.step({ x: f.x - 0.12, y: f.y - 0.11, down: true });
  s.step({ x: f.x + 0.12, y: f.y + 0.11, down: false });
  assert.equal(g.hits, 1);
  assert.equal(g.feedback.error, -0.5);
  assert.equal(g.feedback.x, f.x);
  assert.match(captions(g).timing, /early/);
  samples.push(copy(g));
  const q = g.f;
  run(s, idle, (v) => v.t === q.at + q.width - 2);
  s.step({ x: q.x, y: q.y - stroke, down: true });
  for (let i = 0; i < 4; i++) s.step({ x: q.x, y: q.y - stroke, down: true });
  assert.equal(g.feedback.error, null);
  assert.equal(captions(g).timing, W.silent);
  s.step({ x: q.x, y: q.y + 0.02, down: true });
  assert.match(captions(g).timing, /late/);
  assert.equal(g.i, 2);
  assert.equal(g.hits, 1);
  s.step({});
  assert.ok(run(s).passed);
}
console.log('PASS untimed practice, interrupted grip, two explained returns, early and expired strokes');

for (const [w, h] of sizes)
  for (const example of Object.values(examples)) {
    for (const delay of [15, 36]) {
      const fn = hand(delay, delay === 15 ? 6 : 10, false, w, h - 55);
      assert.ok(play(fn, 'learn', 1, example).passed);
      const r = play(fn, 'take', 1, example);
      assert.equal(r.hits, 32);
      assert.ok(delay === 15 ? r.score >= 60 && r.score <= 80 : r.score >= 30);
    }
  }

{
  const inherited = {};
  for (const id of ['moon', 'bird', 'bite', 'lamp', 'call', 'street']) {
    const job = await import('../' + id + '/rules.js');
    const s = job.create({
      mode: 'take',
      set: job.sets(12, 1),
      seed: 12,
      inherit: inherited,
      pace: 'standard',
    });
    const result = run(s, job.bots.careful);
    assert.ok(validate(result.take) && result.passed);
    inherited[id] = result.take;
  }
  const facts = Object.fromEntries(Object.entries(inherited).map(([id, t]) => [id, summary(t, 2)]));
  const a = sources(inherited);
  assert.deepEqual(a, sources(facts));
  assert.equal(a.lead, facts.call.lead);
  assert.equal(a.knocks[3], facts.moon.knocks[3] - 26);
  for (const k of ['arrival', 'corner', 'spread']) assert.equal(a[k], facts.street[k]);
  for (const [id, k] of [
    ['street', 'arrival'],
    ['street', 'corner'],
    ['street', 'spread'],
    ['call', 'lead'],
    ['moon', 'knocks'],
  ]) {
    const changed = copy(facts);
    changed[id][k] = id === 'moon' ? [0, 0, 0, 43] : 31;
    assert.notDeepEqual(voices(a).delays, voices(sources(changed)).delays);
  }
  assert.deepEqual(sources({ moon: { v: -1 }, street: { job: 'bird' }, call: null }), sources({}));
  const extreme = {
    moon: { knocks: [-99, 99, -999, 999] },
    street: { arrival: 400, corner: -200, spread: 400 },
    call: { lead: 999 },
  };
  assert.ok(play(bots.expert, 'take', 1, extreme).passed);
  const actual = play(bots.expert, 'take', 1, inherited);
  assert.ok(actual.passed);
  const m = summary(actual.take, 3),
    links = carried(m);
  for (const [k, link] of links.entries()) {
    const key = k ? 'pause' : 'tempo';
    assert.equal(link.value, m[key + m[key + 'Section']]);
    assert.equal(actual.take.anchors[actual.take.path[link.from.tick][0]].name, link.from.anchor);
    assert.equal(link.label, W.links[key]);
  }
  assert.ok(links.every((l) => l.to === 'towns'));
  console.log(
    'PASS real Moon, Call and Street recordings',
    a,
    'exported values',
    links.map((l) => l.value)
  );
}
{
  const a = play(bots.expert, 'take', 1, examples.close).take;
  const b = play(bots.expert, 'take', 1, examples.wide).take;
  assert.notDeepEqual(a.anchors, b.anchors);
  assert.notDeepEqual(voices(a.set.air).echoes, voices(b.set.air).echoes);
  for (const damaged of [
    (t) => (t.path[43][2] = 10001),
    (t) => t.path[33].push(5),
    (t) => (t.set.air.arrival = 54),
    (t) => (t.style.tempo = 999),
    (t) => (t.parts.timing = 0),
    (t) => t.events[0].dt++,
    (t) => t.anchors.at(-1).tick++,
    (t) => t.set.spec.n++,
  ]) {
    const t = copy(a);
    damaged(t);
    assert.throws(() => unpack(t));
  }
  const edited = replay(a, sets(12, 40), { inherit: examples.wide });
  assert.deepEqual(edited.view().air, b.set.air);
  assert.ok(run(edited, idle).passed);
  assert.equal(edited.result().take, null);
  for (const t of [a, b, slow.take, play(bots.repeat).take, play(bots.expert, 'production').take]) {
    const exact = replay(copy(t), sets(12, 40), { inherit: examples.wide, original: true });
    exact.step({ key: 'skip' });
    assert.deepEqual(exact.result().parts, t.parts);
    assert.equal(exact.view().t, t.ticks);
    assert.equal(exact.result().banked, 0);
    assert.equal(exact.result().creditedSeconds, 0);
  }

  const interrupted = create();
  run(interrupted, idle, (g) => g.t === 115);
  interrupted.step({ x: 0.14, y: 0.29, down: true });
  const restored = resume(interrupted);
  assert.equal(restored.view().hand, null);
  restored.step({ x: 0.14, y: 0.68, down: false });
  assert.equal(restored.view().i, 0);
  const r = run(restored);
  assert.equal(unpack(r.take).score, expert.score);
  const broken = copy(restored.checkpoint());
  broken.moves[0][1] = -1;
  assert.throws(() => create({ ...broken, checkpoint: broken }));
}
console.log('PASS five viewports, two example histories, exact & changed replays, damaged data');

for (const section of Array.from({ length: 8 }, (_, i) => i)) {
  const r = play((s) => (s.view().f.id === section ? {} : bots.expert(s)));
  assert.ok(!r.passed && r.hits === 28 && r.score > 80);
}
const ten = play((s) => (s.view().i < 10 ? bots.safe(s) : {}));
assert.equal(ten.hits, 10);
assert.equal(ten.score, 31);
assert.ok(!ten.passed);
for (const n of [10, 40]) {
  const r = play(
    (s) => {
      const p = expert.take.path[s.view().tickCount + 1];
      return p ? { x: p[2] / 10000, y: p[3] / 10000, down: p[4] === 1 } : {};
    },
    'take',
    n
  );
  assert.ok(!r.passed);
}
for (const mode of ['take', 'production']) {
  for (const id of [0, 1, 2, 3])
    for (const interval of [2, 30, 60, 120, 185, 205]) {
      const s = create({ mode });
      if(mode==='production')s.step(bots.careful(s));
      let rest = 0, longest=0;
      const r = run(s, (s) => {
        const g = s.view(),
          t = g.tickCount % interval;
        if (g.phase === 'reply') longest=Math.max(longest,++rest); else rest=0;
        return { x: seat(id).x, y: t === 0 ? 0.12 : 0.93, down: t === 0 };
      });
      assert.ok(!r.passed && longest < 480);
    }
}
console.log(
  'PASS ten hits read as 31, omitted sections fail, changed sets defeat memory, no long terminal wait'
);

for (const n of [1, 10, 40]) {
  for (const seed of [1, 2, 3, 4, 5, 12, 17, 25])
    for (const inherit of [{}, ...Object.values(examples)]) {
      const r = play(bots.expert, 'production', n, inherit, seed);
      assert.ok(r.passed && r.seconds >= 120 && r.seconds <= 300 && r.take?.passed);
    }
  const careful = play(bots.expert, 'production', n);
  const safe = play(bots.safe, 'production', n);
  const fast = play(bots.fast, 'production', n);
  assert.ok(careful.banked > safe.banked && safe.banked > 0 && fast.banked < careful.banked);
  assert.ok(fast.hits>1 && fast.hits<fast.attempts && fast.creditedSeconds>0 && fast.creditedSeconds<fast.seconds);
  console.log(
    'PASS set',
    n,
    'seconds',
    careful.seconds.toFixed(1),
    'shaped/safe/fast',
    careful.banked,
    safe.banked,
    fast.banked
  );
}
{
  const s = create({ mode: 'production' }),
    g = s.view();
  run(s, bots.safe, (v) => v.i === 8);
  const held = { x: g.f.x, y: g.f.y, down: true };
  run(s,()=>held,g=>g.bank);
  const next=resume(s);
  for(let i=0;i<900;i++)next.step(held);
  assert.ok(next.view().i>8 && !next.done());
  assert.ok(g.bank && g.i === 8 && g.work > 0);
  samples.push(copy(g));
  const bank = resume(s);
  const work = g.work;
  bank.step({ key: 'bank' });
  assert.equal(bank.result().banked, work);
  assert.equal(bank.result().take, null);
  bank.step({ key: 'bank' });
  assert.deepEqual(bank.result(), resume(bank).result());
  s.step({});
  s.step(held);
  s.step({});
  assert.ok(!g.bank);
  run(s,bots.fast,g=>g.sections.some(row=>row.miss==='clash'));
  samples.push(copy(g));
  run(s, bots.fast);
  assert.ok(g.sections.some(row=>row.miss==='clash' && row.score===0));
  assert.equal(g.sections.length,g.count);
  assert.ok(g.work>=work && s.result().banked>=work && s.result().creditedSeconds>0);
  samples.push(copy(g));
}
console.log('PASS hold across last sweep, bank on reload, only colliding waves missed');
console.log(
  'Modelled first/final hit chance for 250 ms spread',
  [56, 44].map((d) => hitChance((d * 2000) / 60, 250))
);

{
  const s = create(),
    g = s.view();
  let replies = 0;
  samples.push(copy(g));
  while (!s.done()) {
    const i = g.i;
    s.step(bots.expert(s));
    const v = guide(g),
      e = g.signals.at(-1);
    if (e?.kind === 'reply' && e.tick === g.tickCount) {
      replies++;
      if (replies <= 3) samples.push(copy(g));
    }
    if (v) {
      assert.ok(g.f.at - g.f.start >= 126);
      assert.equal(v.next?.id, g.next?.id);
      if (g.t === g.f.at - g.f.travel - 21) assert.ok(Math.abs(v.diamond - v.light) < 1e-8);
      if (g.t === g.f.at - g.f.travel) {
        assert.ok(v.sweep);
        assert.equal(captions(g).hand, W.sweep);
        if (i < 2) samples.push(copy(g));
      }
      if (g.feedback && g.tickCount - g.feedback.tick <= 81)
        for (const [w, height] of sizes) {
          const h = height - 55,
            p = placement(g, w, h);
          assert.ok(Math.abs(p.x - v.x * w) >= half * w + p.span / 2 + 14 || Math.abs(p.y - v.end * h) >= 42);
          assert.ok(p.x - p.span / 2 > 0 && p.x + p.span / 2 < w && p.y > 29 && p.y < h - 29);
        }
    }
  }
  assert.equal(replies, 96);
  assert.ok(g.crack);
  samples.push(copy(g));
  for (const n of [10, 40]) {
    const p = create({ mode: 'production', set: sets(12, n) });
    run(p, bots.expert, (g) => g.warning && g.t - g.f.start === 48);
    samples.push(copy(p.view()));
  }
  console.log('PASS 96 knocks, diamond, preview, timing strip clearance and the crack');
}

environment();
let passes = 0;
let maxMeshes = 0;
function fakeGL(canvas) {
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
      maxMeshes = Math.max(
        maxMeshes,
        scene.children.filter((o) => o.visible && o.isMesh && o.layers.test(camera.layers)).length
      );
      if (camera.layers.mask === 1) {
        const { clientWidth: w, clientHeight: h } = canvas;
        const moon = scene.children.find((o) => o.name === 'moon');
        const ndc = moon.position.clone().project(camera);
        assert.ok(Math.abs(((ndc.x + 1) * w) / 2 - w * 0.5) < 2);
        assert.ok(Math.abs(((1 - ndc.y) * h) / 2 - h * 0.211) < 2);
      }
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
  'mock render passes, peak visible meshes',
  maxMeshes
);

const html = readFileSync(new URL('./demo.html', import.meta.url), 'utf8');
assert.doesNotMatch(html, /\son\w+=|<script(?![^>]*\bsrc=)/i);
const storage = 'fox:answer:demo:v1';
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
  const s = create({ inherit: examples.close });
  let held = null;
  while (!s.done()) {
    const p = bots.expert(s);
    if (p.down) {
      demo.point(held ? 'move' : 'down', p);
      demo.point('down', { x: 0.5, y: 0 }, 2);
      demo.point('up', { x: 0.5, y: 1 }, 2);
      held = p;
      s.step(p);
    } else if (held) {
      demo.point('up', held);
      s.step({ ...held, down: false });
      held = null;
    } else s.step({});
    demo.frame();
  }
  assert.ok(!demo.get('card').hidden);
  assert.ok(demo.get('spoken').textContent.includes(W.crack));
  assert.equal(demo.get('tip').textContent, W.tip[s.result().tip]);
  assert.deepEqual(demo.save().lastTake, s.result().take);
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
  const d = await page(1222, 828, '?mode=learn&look=a');
  d.point('down', { x: 0.38, y: 0.32 });
  d.point('up', { x: 0.38, y: 0.6 });
  d.frame(3);
  assert.ok(d.get('spoken').textContent.includes(W.count(1, 2)));
  d.key('down', 'Enter');
  for (let i = 0; i < 4; i++) d.frame(6);
  d.key('up', 'Enter');
  d.frame();
  assert.equal(d.get('card').hidden, false);
  d.get('go').click();
  d.frame(1);
  d.point('down', { x: 0.14, y: 0.33 });
  d.frame(6);
  d.point('cancel', { x: 0.14, y: 0.65 });
  assert.ok(!d.get('resume').hidden);
  const a = d.save();
  assert.equal(a.scene.mode, 'take');
  const resume = await page(1280, 665);
  assert.ok(!resume.get('resume').hidden);
  resume.get('resume').click();
  resume.frame();
  resume.frame(7);
  window.fire('blur');
  assert.equal(resume.save().scene.moves.length, a.scene.moves.length + 7);
  assert.equal(resume.save().scene.moves.at(-7)[2], 4);
  const bad = resume.save();
  bad.scene.moves[0][0] = 100000;
  store.set(storage, JSON.stringify(bad));
  const fresh = await page(390, 789, '?look=c');
  assert.equal(fresh.get('mode').value, 'learn');
  assert.equal(fresh.get('fallback').hidden, false);
}
{
  const d = await page(414, 670, '?mode=production&look=a');
  const s = create({ mode: 'production', inherit: examples.close });
  let held = false;
  while (!s.view().bank && !s.done()) {
    const p = bots.safe(s);
    if (!!p.down !== held) d.key(p.down ? 'down' : 'up', ' ');
    held = !!p.down;
    s.step(p);
    d.frame();
  }
  assert.ok(s.view().bank && !d.get('action').hidden);
  d.key('down', 'c');
  d.frame();
  assert.equal(d.get('action').hidden, true);
  s.step({ key: 'continue' });
  s.step({});
  while (!s.view().bank && !s.done()) {
    const p = bots.safe(s);
    if (!!p.down !== held) d.key(p.down ? 'down' : 'up', ' ');
    held = !!p.down;
    s.step(p);
    d.frame();
  }
  assert.equal(s.view().i, 16);
  assert.ok(s.view().bank && !d.get('action').hidden);
  d.key('down', 'b');
  d.frame();
  assert.ok(!d.get('card').hidden && d.save().scene.banked);
  assert.ok(d.save().best.production > 0);
}
assert.equal(store.get('fox:run:v1'), 'untouched');
console.log(
  'PASS touch take, helper, retry, mouse, keyboard bank, cancellation, reload, damaged save and fallback'
);

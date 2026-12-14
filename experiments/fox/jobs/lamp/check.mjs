import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkJob } from '../../contract.mjs';
import { init } from '../../cast/light3d.js';
import { Element, environment, trace } from '../../harness.mjs';
import { summary, validate } from '../../take.js';
import * as moon from '../moon/rules.js';
import * as bird from '../bird/rules.js';
import * as bite from '../bite/rules.js';
import { create, replay, bots, carried, reads, unpack, sets } from './rules.js';
import { flight, catchPose, drift } from './helpers.js';
import { project } from './optics.js';
import { follower } from './players.js';
import { mount, mountC, captions } from './view.js';
import { words as W } from './text.js';
import { play, table } from './bots.mjs';

await checkJob('lamp');
assert.ok(table());
const clone = (x) => JSON.parse(JSON.stringify(x));
const saved = (s) => clone(s.checkpoint());
const restored = (checkpoint) => create({ ...checkpoint, checkpoint });
function until(sim, hand, stop = () => sim.done()) {
  for (let i = 0; i < 19000 && !sim.done() && !stop(sim.view()); i++) sim.step(hand(sim));
  assert.ok(stop(sim.view()), 'Missed cue');
  return sim.result();
}
const tap = (x, y) => ({ down: true, x, y });
const exact = (s) => ({ down: true, ...s.view().lead });
const repeatSafe = (s) => {
  const i = s.view().tickCount,
    sign = Math.floor(i / 360) % 2 ? -1 : 1;
  return tap(0.5 + sign * (0.08 + 0.09 * Math.min(1, (i % 360) / 60)), 0.837);
};
const keys = (s) => {
  const { hand, lead } = s.view();
  const axis = (key) => hand[key] + 0.015 * Math.sign(Math.round((lead[key] - hand[key]) / 0.015));
  return tap(axis('x'), axis('y'));
};
const memory = (take) => (s) => {
  const [, , x, y] = take.path[Math.min(take.ticks, s.view().tickCount + 1)];
  return tap(x / 10000, y / 10000);
};
const expert = play(bots.careful);
{
  const onTime = create(),
    early = create();
  for (let i = 0; i < 150; i++) {
    onTime.step(exact(onTime));
    early.step({ ...early.view().scene.target, down: true });
  }
  assert.notEqual(onTime.view().feedback?.word, 'early');
  assert.equal(early.view().feedback?.word, 'early');
}
assert.equal(expert.hits, 12);
assert.equal(expert.seconds, 72);
assert.ok(play(bots.slowRetry).score > play(bots.slow600).score);
assert.equal(play(bots.slow600).tip, 'late');
for (const mode of ['learn', 'take', 'trick', 'production']) {
  assert.ok(play(keys, mode).passed);
  for (const hand of [() => tap(0.67, 0.837), () => tap(0.18, 0.587), repeatSafe]) {
    const r = play(hand, mode);
    assert.ok(!r.passed && !r.banked && !r.band);
  }
}
for (const kind of ['moon', 'bird', 'bite']) {
  const r = play((s) => (s.view().p.kind === kind ? bots.still(s) : bots.careful(s)));
  assert.ok(!r.passed, 'Omitted ' + kind);
}
assert.ok(!play((s) => tap(s.view().lead.x, 0.89)).passed);
assert.ok(!play(memory(expert.take), 'take', 10).passed);
assert.deepEqual(
  [0, 2, 6, 12].map((t) => play(follower(t, 0.5), 'trick').band),
  [3, 2, 1, 0]
);
console.log('PASS keyboard steps, skipped pictures, far lamp, blind sweep, memorised set and trick bands');

{
  const s = create({ mode: 'learn' });
  for (let k = 0; k < 360; k++) s.step({});
  assert.equal(s.view().tickCount, 0);
  for (let i = 0; i < 3; i++) {
    until(s, exact, (g) => g.i === i && g.t === g.p.open - 1);
    const at = s.view().tickCount;
    // The centre is within the second picture's 0.065 tolerance. Hold
    // outside the actual ring so this checks a full wait on every picture.
    const miss=tap(s.view().lead.x>.5?.1:.9,.77);
    assert.ok(Math.abs(s.view().lead.x-miss.x)>.065);
    for (let k = 0; k < 240; k++) s.step(miss);
    assert.ok(s.view().wait);
    assert.equal(s.view().tickCount, at);
    assert.equal(restored(saved(s)).view().tickCount, at);
    s.step(exact(s));
    assert.equal(s.view().tickCount, at + 1);
  }
  assert.ok(until(s, exact).passed);
  const body = { x: 0, y: 0, r: 0.06, z: 1 };
  const near = project(body, { x: 0.35, y: 0.62 }),
    far = project(body, { x: 0.35, y: 0.83 });
  assert.ok(near.r > far.r && near.spread > far.spread && near.x > far.x);
  assert.ok(project(body, { x: 0.65, y: 0.62 }).x < 0);
  console.log(
    'PASS lesson stops for each new move and resumes on the same mark. Magnification and parallax agree.'
  );
}

{
  const s = create({ mode: 'production' });
  until(s, bots.careful, (g) => g.bank);
  assert.equal(s.view().hits, 3);
  const before = saved(s),
    stake = s.view().work;
  assert.ok(stake > 0 && !s.result().banked);
  s.pause();
  const following=restored(before);
  following.step(exact(following));
  for(let k=0;k<300;k++)following.step({});
  assert.ok(following.view().tickCount>s.view().tickCount && !following.done());
  assert.ok(s.view().bank);
  s.step({ key: 'bank' });
  const r = s.result();
  assert.ok(s.done() && r.passed && r.banked === stake && !r.take);
  s.step({ key: 'bank' });
  assert.deepEqual(s.result(), r);
  assert.deepEqual(restored(saved(s)).result(), r);
  const lost = restored(before);
  const failed = until(lost, (sim) => {
    const g = sim.view(),
      input = exact(sim);
    if (g.i === 3 && g.t >= g.p.beat - 8) input.y = 0.565;
    return input;
  });
  assert.equal(lost.view().sections[3].miss,'overlap');
  assert.ok(failed.passed && failed.hits===failed.attempts-1 && failed.banked>stake);
  assert.ok(failed.creditedSeconds>0 && failed.creditedSeconds<failed.seconds);
  assert.deepEqual(restored(saved(lost)).result(), failed);
  const first = create({ mode: 'production' });
  first.step(exact(first));
  assert.throws(() => restored({ ...saved(first), banked: true }));
  const switcher = play((sim) => (sim.view().i % 2 ? bots.safe : bots.careful)(sim), 'production');
  assert.ok(switcher.passed && switcher.crossings === 15);
  console.log(
    'PASS bank once, reload, continue and lose one picture on physical overlap. Mixed route',
    switcher.banked
  );
}

function record(module, bot, inherit = {}) {
  const s = module.create({ mode: 'take', seed: 12, inherit });
  return until(s, bot).take;
}
const inherit = { moon: record(moon, moon.bots.careful) };
inherit.bird = record(bird, bird.bots.careful, inherit);
inherit.bite = record(bite, bite.bots.careful, inherit);
const noisy = { ...inherit, moon: record(moon, moon.bots.sloppy) };
const real = play(bots.careful, 'take', 1, inherit);
const mismatch = play(memory(real.take), 'take', 1, noisy);
assert.ok(real.score > mismatch.score + 5);
assert.ok(play(bots.careful, 'take', 1, noisy).passed);
assert.ok(play(bots.slow600, 'learn', 1, inherit).passed);
const crew = real.take.set.crew;
for (const k of ['moon', 'bird', 'bite']) assert.ok(crew[k]);
assert.equal(drift(crew, crew.moon.drift), inherit.moon.path[crew.moon.drift][3]);
for (const [j, m] of [0, 3, inherit.bird.events.filter(e=>e.name==='peck').length-1].entries()) {
  const sim = bird.replay(inherit.bird);
  const at = inherit.bird.anchors.find((p) => p.name === 'beat' + m).tick;
  for (let t = 0; t < at; t++) sim.step();
  const g = sim.view(),
    f = flight(crew, j, 0);
  assert.ok(Math.abs(f.x - g.bird + g.moon) < 0.0001);
  assert.ok(Math.abs(f.y - g.height + g.rise) < 0.0001);
  assert.equal(f.dir, g.f.sign);
}
const catchAt = summary(inherit.bite).marks.catch.tick;
const fromBite = bite.carried(summary(inherit.bite));
assert.deepEqual(fromBite.map(e => e.to), ['lamp', 'lamp', 'call', 'street']);
const toLamp = fromBite.filter(e => e.to === 'lamp');
assert.equal(catchPose(crew, 2, 0).y, inherit.bite.path[catchAt][6] / 10000);
assert.deepEqual(
  [crew.give, crew.side],
  toLamp.map((edge) => edge.value)
);
{
  const pair = create({ mode: 'production', set: sets(12, 40), inherit });
  let maxStep = 0;
  while (!pair.done()) {
    const last = pair.view().light.shadows[1].x;
    pair.step(bots.careful(pair));
    const g = pair.view(),
      u = (g.t - g.p.open) / (g.p.shut - g.p.open);
    if (Math.abs(u - 0.5) < 0.08) maxStep = Math.max(maxStep, Math.abs(g.light.shadows[1].x - last));
  }
  assert.ok(maxStep < 0.01, 'Bird jumps between the two flights');
  assert.equal(pair.result().crossings, 60);
  console.log('PASS two forward passes per picture, largest turn step', maxStep.toFixed(4));
}
const source = create({ inherit });
until(source, exact, (g) => g.p.kind === 'bite' && g.t === g.p.beat);
assert.deepEqual(
  reads(source.view()),
  toLamp.map((edge) => edge.label)
);
const calm = create({ inherit: { moon: { v: 1, path: [] } } });
assert.equal(calm.view().crew.moon, null);
assert.deepEqual(
  carried(summary(real.take)).map((e) => e.to),
  ['street', 'street', 'street']
);
console.log(
  'PASS earlier replay samples and marks, same hand with steady / shaky moon',
  real.score,
  mismatch.score
);

for (const mode of ['learn', 'take', 'trick', 'production']) {
  const sim = create({ mode, inherit });
  until(sim, exact, (g) => g.tickCount === (mode === 'production' ? 1074 : 204));
  sim.pause();
  const checkpoint = saved(sim),
    again = restored(checkpoint);
  for (let i = 0; i < 90; i++) again.step({});
  assert.equal(again.view().tickCount, sim.view().tickCount);
  assert.deepEqual(until(sim, exact), until(again, exact));
  checkpoint.moves[4] = -1;
  assert.throws(() => restored(checkpoint));
}
for (const t of [real.take, expert.take, play(bots.slow600).take]) {
  assert.ok(validate(t));
  const s = replay(clone(t));
  for (let i = 1; i <= t.ticks; i++) {
    s.step();
    const g = s.view();
    assert.equal(g.hand.x, t.path[i][2] / 10000);
    assert.equal(g.hand.y, t.path[i][3] / 10000);
  }
  assert.ok(s.done() && !s.result().take);
  assert.deepEqual(s.result().parts, t.parts);
}
for (const mutate of [
  (t) => (t.path[80][2] = 99999),
  (t) => (t.style.side = 0.76),
  (t) => t.events[0].dt++,
  (t) => (t.set.crew.moon.path[0] = 410),
  (t) => (t.parts.flow = 0.3),
  (t) => (t.passed = false),
]) {
  const t = clone(real.take);
  mutate(t);
  assert.throws(() => unpack(t));
}
console.log(
  'PASS four checkpoints, every lamp position on original replay, corrupt paths, scores and saves rejected'
);

environment();
const sizes = [
  [414, 725],
  [320, 568],
  [390, 844],
  [1280, 720],
  [1222, 883],
];
await init();
function testRenderer() {
  return {
    debug: {},
    info: { reset() {} },
    setSize() {},
    setRenderTarget() {},
    dispose() {},
    getContext: () => ({ isContextLost: () => false }),
    forceContextLoss() {},
    render(scene, camera) {
      assert.ok(camera.projectionMatrix.elements.every(Number.isFinite));
      for (const mesh of scene.children)
        if (mesh.visible) {
          assert.ok(mesh.position.toArray().every(Number.isFinite));
          assert.ok(mesh.scale.toArray().every(Number.isFinite));
        }
    },
  };
}
for (const [w, height] of sizes)
  for (const motion of ['full', 'reduced']) {
    const h = height - 55;
    for (const look of ['a', 'b', 'c']) {
      const canvas = Object.assign(new Element(), { clientWidth: w, clientHeight: h });
      const heard = [];
      const sound = Object.fromEntries(
        ['note', 'knock', 'echo', 'paper'].map((k) => [k, (v) => heard.push([k, v])])
      );
      const opts = { motion, sound, look };
      const r = look === 'c' ? mountC(canvas, opts, testRenderer) : mount(canvas, opts);
      const s = create({ mode: 'learn' });
      while (!s.done()) {
        s.step(exact(s));
        const g = s.view();
        if (g.tickCount % 67 !== 1 && g.tickCount !== g.signal?.tick) continue;
        const commands = trace(() => assert.equal(r.draw(g, g.tickCount / 60), true));
        const labels = commands.filter((a) => a[0] === 'fillText');
        const text = Object.values(captions(g)).join(' · ');
        assert.ok(labels.some((a) => a[1] === captions(g).line));
        for (const [, label, x, y] of labels) {
          assert.ok(label && text.includes(label), label);
          assert.ok(x >= 0 && x <= w && y >= 0 && y <= h);
        }
        const count = heard.length;
        r.draw(g, g.tickCount / 60);
        assert.equal(heard.length, count);
      }
      assert.ok(heard.some(([k, v]) => k === 'knock' && v));
      assert.ok(heard.some(([k, v]) => k === 'knock' && !v));
      r.dispose();
    }
  }
console.log(
  'PASS 3 looks × 2 motion settings × 5 sizes, caption parity, finite rig transforms, sound once per cue'
);

// Run the preview entry through its actual event listeners. This exercises
// pointer capture, storage and timing, without a browser or audio device.
const html = readFileSync(new URL('./demo.html', import.meta.url), 'utf8');
assert.doesNotMatch(html, /\son\w+=|<script(?![^>]*\bsrc=)/i);
const key = 'fox:lamp:demo:v1';
const storage = new Map([
  [key, '{oops'],
  ['fox:run:v1', 'intact'],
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
  const get = (id) => ids.get(id);
  document.getElementById = get;
  function canvas(el) {
    return Object.assign(el, {
      clientWidth: w,
      clientHeight: h,
      getBoundingClientRect: () => ({ top: 55, left: 0 }),
      replaceWith(fresh) {
        ids.set('stage', canvas(fresh));
      },
    });
  }
  canvas(get('stage'));
  let now = 0,
    next;
  Object.assign(globalThis, {
    location: { search },
    matchMedia: () => new Element(),
    localStorage: {
      getItem: (id) => storage.get(id) ?? null,
      setItem: (id, value) => storage.set(id, value),
    },
    requestAnimationFrame: (fn) => {
      next = fn;
    },
  });
  await import('./demo.js?test=' + ++serial);
  next(now);
  function event(target, name, props) {
    const e = new Event(name);
    Object.defineProperty(e, 'timeStamp', { value: now });
    target.dispatchEvent(Object.assign(e, props));
  }
  return {
    get,
    save: () => JSON.parse(storage.get(key)),
    frame(ticks = 1) {
      next((now += (ticks * 1000) / 60));
    },
    point(name, point, id = 1) {
      event(get('stage'), 'pointer' + name, {
        button: 0,
        pointerId: id,
        isPrimary: id === 1,
        pointerType: w < 600 ? 'touch' : 'mouse',
        clientX: point.x * w,
        clientY: point.y * h + 55,
      });
    },
    key(name, key) {
      event(window, 'key' + name, { key });
    },
  };
}

const phone = await page(320, 513);
assert.equal(phone.get('mode').value, 'learn');
assert.equal(phone.get('build').textContent, W.version);
phone.point('down', tap(0.52, 0.7));
phone.point('down', tap(0.87, 0.83), 2);
phone.point('move', tap(0.61, 0.76));
phone.point('move', tap(0.85, 0.85), 2);
phone.frame();
phone.point('cancel', tap(0.61, 0.76));
assert.deepEqual(phone.save().scene.moves, [61007600]);
const mouse = await page(1222, 828);
mouse.key('down', ' ');
mouse.key('down', 'ArrowRight');
mouse.key('down', 'ArrowUp');
mouse.frame();
mouse.key('up', ' ');
window.fire('blur');
assert.deepEqual(mouse.save().scene.moves, [61007600, 62507450]);
mouse.point('down', tap(0.61, 0.75));
mouse.point('move', tap(0.65, 0.71));
mouse.frame(2);
mouse.point('cancel', tap(0.65, 0.71));
assert.equal(mouse.save().scene.moves.at(-1), 65007100);
const fallback = await page(1280, 665, '?mode=trick&look=c');
assert.ok(fallback.get('shortcut').textContent.includes(W.fallback));
const demo = await page(414, 670, '?mode=take&look=b');
const live = create({ inherit });
let held = false;
while (!live.done()) {
  const input = bots.careful(live);
  demo.point(held ? 'move' : 'down', input);
  held = true;
  live.step(input);
  demo.frame();
}
assert.equal(demo.get('card').hidden, false);
assert.ok(demo.get('tip').textContent);
assert.ok(demo.get('score').textContent.includes(W.best(real.score)));
assert.ok(JSON.stringify(demo.save().lastTake) === JSON.stringify(live.result().take));
const again = await page(390, 789);
assert.equal(again.get('score').textContent, demo.get('score').textContent);
again.key('down', 'Enter');
again.frame();
assert.equal(again.get('mode').value, 'replay');
again.get('action').click();
assert.equal(again.get('card').hidden, false);
again.get('again').click();
assert.equal(again.get('card').hidden, true);
const banking = await page(414, 670, '?mode=production');
const show = create({ mode: 'production', inherit });
while (!show.view().bank && !show.done()) {
  const input = bots.careful(show);
  banking.point(show.view().tickCount ? 'move' : 'down', input);
  show.step(input);
  banking.frame();
}
assert.ok(show.view().bank && !banking.get('action').hidden);
banking.point('up', show.view().hand);
banking.frame(20);
const receipt = await page(414, 670);
assert.equal(receipt.get('action').hidden, false);
receipt.get('action').click();
assert.ok(receipt.get('score').textContent.includes(W.banked(show.view().work)));
assert.equal(receipt.save().scene.banked, true);
assert.equal(storage.get('fox:run:v1'), 'intact');
console.log(
  'PASS preview touch take, second pointer ignored, keyboard, mouse, interruption, fallback, reload, replay, retry and isolation'
);

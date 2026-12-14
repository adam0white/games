import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkJob } from '../../contract.mjs';
import { environment, Element, trace } from '../../harness.mjs';
import { quality, summary, validate } from '../../take.js';
import { hitChance } from '../../../kit/curve.js';
import { bots, create, sets, replay, carried, primary, sources, unpack, line } from './rules.js';
import { examples } from './players.js';
import { table, play } from './bots.mjs';
import { words as W, captions } from './text.js';
import { mount, mountC, feedbackBox } from './view.js';

await checkJob('towns');
const {init}=await import('../../cast/light3d.js');
await init();
assert.ok(table());
const copy = (x) => JSON.parse(JSON.stringify(x));
function until(s, condition, bot = () => ({})) {
  for (let i = 0; i < 19000 && !s.done() && !condition(s.view()); i++) s.step(bot(s));
  assert.ok(condition(s.view()), 'expected a reachable cue');
}
function finish(s, bot = bots.careful) {
  until(s, () => s.done(), bot);
  return s.result();
}
function resume(s) {
  s.pause();
  const c = copy(s.checkpoint());
  assert.ok(!('pointer' in c));
  const fresh = create({ ...c, checkpoint: c });
  assert.deepEqual(fresh.checkpoint(), c);
  return fresh;
}
function start(mode = 'take') {
  const s = create({ mode });
  s.step({ x: 0.5, y: 0.1, down: true });
  s.step();
  return s;
}
const tap = (s, side = s.view().offer.loop, y = 0.81) => s.step({ down: true, x: 0.25 + side * 0.5, y });
const samples = [];
const keep = (s) => samples.push(copy(s.view()));
{
  const s = create({ mode: 'learn' });
  keep(s);
  for (let i = 0; i < 2; i++) {
    until(s, (g) => g.ready);
    const { tickCount, offer, live, tiles } = s.view();
    assert.equal(offer.loop, 1 - i);
    assert.ok(Math.hypot(live.x - tiles[offer.loop].x, live.y - tiles[offer.loop].y) < 1e-8);
    assert.ok(live.vx * tiles[1 - offer.loop].vx < 0);
    keep(s);
    for (let t = 0; t < 600; t++) s.step();
    assert.equal(s.view().tickCount, tickCount);
    tap(s, 1 - offer.loop);
    assert.equal(s.view().i, i);
    s.step();
    assert.deepEqual(resume(s).view().live, live);
    tap(s);
    s.step();
  }
  assert.ok(s.result().passed);
  assert.deepEqual(resume(s).result(), s.result());
}
{
  const s = start();
  tap(s);
  assert.equal(s.view().i, 0);
  assert.equal(s.view().feedback.kind, 'early');
  keep(s);
  until(s, (g) => g.i === 1);
  assert.equal(s.view().last.dt, null);
  assert.equal(s.view().last.id, 12);
  tap(s);
  assert.equal(s.view().i, 1, 'late reaction consumed next piece');
  until(s, (g) => g.left === 1);
  tap(s, 1 - s.view().offer.loop);
  assert.equal(s.view().lesson.reason, 'wrong');
  assert.equal(captions(s.view()).line, W.other);
  keep(s);
  const frozen = s.view().tickCount;
  for (let i = 0; i < 75; i++) s.step();
  assert.equal(s.view().tickCount, frozen);
  const timed = resume(s);
  for (let i = 0; i < 74; i++) timed.step();
  assert.ok(timed.view().lesson);
  timed.step();
  assert.equal(timed.view().lesson, null);
  assert.equal(timed.view().tickCount, frozen);
  tap(s);
  assert.equal(s.view().lesson, null);
  assert.equal(s.view().hits, 0);
  const r = finish(s, () => ({}));
  assert.equal(r.reminders, 2);
  assert.equal(r.attempts, 9);
  assert.equal(r.hits, 0);
  assert.deepEqual(unpack(r.take).parts, r.parts);
  assert.equal(r.take.style.exitTick, frozen, 'the last tap must survive later misses');
  assert.deepEqual(resume(s).result(), r);
}
{
  const s = start();
  until(s, (g) => g.left === 1);
  tap(s, undefined, line - 0.01);
  assert.equal(s.view().i, 0);
  assert.ok(s.view().ready);
  s.step();
  tap(s, undefined, line);
  keep(s);
  assert.equal(s.view().i, 1);
  assert.equal(s.view().feedback.dt, 2);
  assert.match(captions(s.view()).timing, /33 ms late/);
  const next = resume(s);
  assert.deepEqual(finish(next, bots.human250), finish(s, bots.human250));
  assert.deepEqual(s.view().pieces, Array(9).fill(true));
  keep(s);
  assert.ok(captions(s.view()).piece.includes(W.pieces[8]));
  const t = s.result().take;
  for (const change of [
    (a) => a.path[47][5]++,
    (a) => a.style.exitSpeed++,
    (a) => a.events[0].dt++,
    (a) => (a.parts.pieces = 0.5),
    (a) => (a.set.air.tempos[0] = 3),
  ]) {
    const bad = copy(t);
    change(bad);
    assert.throws(() => replay(bad));
  }
  const c = copy(s.checkpoint());
  c.taps[0][2] = 3;
  assert.throws(() => create({ ...c, checkpoint: c }));
}
for (const dt of [-109, -108, -55, -54, 54, 55]) {
  const s = start();
  until(s, (g) => g.left === 1 - dt);
  tap(s);
  if (dt === -109) assert.equal(s.view().i, 0);
  else assert.equal(s.view().hits, Number(Math.abs(dt) <= 54));
}
const old = play(bots.careful);
assert.ok(old.score > play(bots.retry).score);
for (const [i, bot] of [bots.slow600, bots.human250, bots.retry, bots.expert].entries())
  assert.equal(play(bot, 'trick').band, i);
for (const k of ['still', 'repeat', 'primary']) {
  for (const n of [1, 10, 40]) {
    assert.ok(!play(bots[k], 'take', n).passed);
    assert.equal(play(bots[k], 'production', n).banked, 0);
  }
}
for (const side of [0, 1]) {
  const s = start();
  const r = finish(s, (sim) => ({ x: 0.25 + side * 0.5, y: 0.76, down: sim.view().left === 1 }));
  assert.ok(!r.passed && r.hits <= 5);
}
console.log('PASS waiting lesson, two returns, no double spend, timing limits, retry, damage and bands');

const adverse = {
  bird: { tempo: 0.155, width: 0.4 },
  call: { offset: 5 },
  street: { arrival: -18, corner: 18, spread: 15 },
  answer: Object.fromEntries(
    Array.from({ length: 8 }, (_, i) => [
      ['tempo' + i, i % 2 ? 1.18 : 0.82],
      ['pause' + i, i % 2 ? 90 : 0],
    ]).flat()
  ),
};
for (const n of [1, 10, 40]) {
  const s = create({ mode: 'production', set: sets(12, n) });
  keep(s);
  let rare = 0,
    work = 0;
  const deadlines = [],
    ids = [];
  while (!s.done()) {
    const g = s.view();
    const next = g.offer;
    if (next.rare) rare++;
    assert.equal(next.films[g.offer.loop].id, g.live.id ^ 1);
    const distance = Math.abs(g.live.id - next.films[1 - g.offer.loop].id);
    assert.ok(distance >= 14 && distance <= 26);
    deadlines.push(next.at);
    ids.push(g.live.id);
    until(
      s,
      (x) => x.left === 1,
      (sim) => (sim.view().phase === 'ready' ? { down: true } : {})
    );
    s.step();
    keep(s);
    for (const [i, f] of next.films.entries()) {
      assert.equal(g.open[i], f.match);
      if (f.match) assert.ok(Math.hypot(g.live.x - g.tiles[i].x, g.live.y - g.tiles[i].y) < 1e-8);
    }
    tap(s, next.rare ? 1 - next.loop : next.loop);
    assert.equal(g.hits, g.i);
    assert.ok(g.work > work);
    work = g.work;
    assert.equal(g.bank, g.i % 3 === 0 && g.i < 27);
    if (g.bank) {
      if (g.i === 3) keep(s);
      const saved = resume(s);
      saved.step({ key: 'bank' });
      const r = saved.result();
      assert.ok(r.passed && r.banked === work && !r.take && r.creditedSeconds === r.seconds);
      saved.step({ key: 'bank' });
      assert.deepEqual(resume(saved).result(), r);
    }
    s.step();
  }
  const r = s.result(),
    loop = play(bots.loop, 'production', n);
  assert.ok(r.passed && validate(r.take) && rare >= 5 && rare <= 6);
  assert.ok(loop.passed && r.work > loop.work * 10);
  assert.equal(new Set(loop.take.path.map((p) => p[4])).size, 2);
  assert.ok(deadlines.every((k, i) => k - (deadlines[i - 1] ?? 0) < 480));
  assert.ok(Math.abs(r.work - 8 * (1.85 ** rare * 1.06 ** (27 - rare) - 1)) < 0.0001);
  const helper = replay(r.take);
  helper.step({ key: 'skip' });
  assert.equal(helper.result().work, r.work);
  assert.equal(helper.result().banked, 0);
  assert.equal(helper.result().creditedSeconds, 0);
  assert.equal(helper.result().take, null);
  const f = sets(12, n);
  console.log(
    'PASS set',
    n,
    ids.length,
    'switches,',
    rare,
    'far, seconds',
    r.seconds.toFixed(2),
    'hunt / loop',
    r.work,
    loop.work,
    'model timing chances',
    ...[f.near, f.far].map((t) => hitChance((2000 * t) / 60, 250).toFixed(3))
  );
}
{
  const s = start('production');
  until(s, (g) => g.bank, bots.careful);
  const lost = resume(s);
  until(lost, (g) => g.left === 1);
  // First bank on this seed has a distant match. A 250 ms late
  // hand still has the loop, but misses the short, more valuable cut.
  assert.ok(lost.view().offer.rare);
  const safe = resume(lost);
  for (let i = 0; i < 15; i++) {
    lost.step();
    safe.step();
  }
  assert.ok(!lost.view().open[1 - lost.view().offer.loop]);
  tap(lost, 1 - lost.view().offer.loop);
  tap(safe);
  assert.equal(lost.result().banked, 0);
  assert.equal(lost.result().streak, 0);
  assert.ok(!lost.done() && lost.view().sections[3].score===0 && !safe.done() && safe.view().streak===4);
  assert.ok(lost.view().work>0 && lost.view().work<safe.view().work);
  const helper = replay(play(bots.expert, 'production').take, sets(12, 10));
  helper.step({ key: 'skip' });
  assert.ok(!helper.result().passed && !helper.result().banked && !helper.result().creditedSeconds);
}
for (const air of [examples.quick, examples.quiet, adverse])
  for (const seed of [0, 1, 12, 17])
    for (const n of [1, 10, 40]) {
      const r = play(bots.careful, 'production', n, air, seed);
      assert.ok(r.passed && r.seconds >= 120 && r.seconds <= 300);
    }
console.log('PASS 36 broadcasts including extreme local drift, full bank, bank then break, no helper credit');

const takes = {};
for (const id of ['bird', 'call', 'street', 'answer']) {
  const job = await import('../' + id + '/rules.js');
  const s = job.create({ mode: 'take', seed: 12, set: job.sets(12, 1), inherit: takes });
  const r = finish(s, job.bots.careful);
  assert.ok(r.passed && validate(r.take));
  takes[id] = r.take;
}
const facts = Object.fromEntries(Object.entries(takes).map(([k, t]) => [k, summary(t, 8)]));
const inherited = sources(takes);
assert.deepEqual(inherited, sources(facts));
assert.equal(inherited.tempo, facts.bird.tempo);
assert.equal(inherited.offset, Math.round(facts.call.offset));
assert.equal(inherited.corner, facts.street.corner);
assert.equal(inherited.pauses[2], facts.answer.pause2);
assert.deepEqual(sources({ bird: { job: 'street' }, call: { v: -1 } }), sources({}));
const original = play(bots.careful, 'take', 1, takes);
const { conditions } = await import('../night/course.js');
const exit = conditions({ towns: original.take });
const links = carried(summary(original.take, 77));
assert.deepEqual(
  links.map((l) => l.value),
  [exit.x, exit.y, exit.speed]
);
for (const { from } of links) assert.equal(from.tick, original.take.ticks);
const altered = replay(original.take, undefined, { inherit: examples.quick });
const exact = replay(original.take, sets(12, 40), { inherit: examples.quick, original: true });
assert.deepEqual(altered.view().air, sources(examples.quick));
assert.deepEqual(exact.view().air, inherited);
exact.step({ key: 'skip' });
assert.deepEqual(exact.result().parts, original.parts);
assert.equal(exact.view().tickCount, original.take.ticks);
assert.equal(exact.result().take, null);
{
  // A 53-tick delay just fits the quick clock. Slowing the next
  // interval stretches it past 54 ticks. Never pull it back to a hit.
  const s = create({ inherit: examples.quick });
  const late = finish(s, (sim) => {
    const g = sim.view();
    return { ...primary(g), down: g.phase === 'ready' || g.left === -52 };
  });
  assert.equal(late.hits, 9);
  const copy = replay(late.take, sets(12), { inherit: examples.quiet });
  until(copy, (g) => g.i === 1);
  assert.equal(copy.view().hits, 0);
  assert.equal(copy.view().live.id, 12);
  copy.step({ key: 'skip' });
  assert.equal(copy.result().attempts, 9);
}
for (const key of ['bird', 'call', 'street', 'answer']) {
  const a = create({ inherit: { [key]: examples.quick[key] } }).view();
  const b = create().view();
  assert.notDeepEqual(a.offer.at, b.offer.at, key);
}
const script = [];
const recording = create({ inherit: examples.quiet });
const good = finish(recording, (s) => {
  const p = bots.expert(s);
  script.push(p);
  return p;
});
for (const test of [{ inherit: examples.quick }, { inherit: examples.quiet, set: sets(12, 10) }]) {
  const s = create(test);
  let tick = 0;
  const stale = finish(s, () => script[tick++] ?? {});
  assert.ok(!stale.passed && stale.hits < 6 && good.passed);
}
console.log(
  'PASS real earlier recordings, Night entry',
  exit.x,
  exit.y,
  exit.speed,
  'and memorized hands fail'
);

// As in Street, spy on the canvas and on both renderer passes.
environment();
const sizes = [
  [414, 725],
  [320, 568],
  [390, 844],
  [1280, 720],
  [1222, 883],
];
// A second hand uses only the captions a player gets. No access to
// target side, eligibility window, live pose or scheduled meeting.
function readSigns(width, height, delay) {
  let wait = 0;
  return (sim) => {
    const { line, leftCue, rightCue } = captions(sim.view());
    if (line === W.start) return { x: 0.5, y: 0.35, down: true };
    const side = [leftCue, rightCue].indexOf(W.tap);
    if (side < 0) {
      wait = 0;
      return {};
    }
    if (++wait !== delay) return {};
    const error = delay === 36 ? 10 : 6;
    return {
      x: 0.25 + 0.5 * side + (side ? -error : error) / width,
      y: 0.78 + error / (height - 64),
      down: true,
    };
  };
}
for (const [w, h] of sizes)
  for (const inherit of Object.values(examples))
    for (const seed of [1, 2, 3, 4]) {
      const learn = finish(create({ mode: 'learn', seed, inherit }), readSigns(w, h, 36));
      assert.ok(learn.passed);
      for (const [delay, low, high] of [
        [1, 90, 100],
        [15, 60, 80],
        [36, 30, 59],
      ]) {
        const r = finish(create({ mode: 'take', seed, inherit }), readSigns(w, h, delay));
        const score = 100 * quality(r.parts);
        assert.ok(score >= low && score <= high, JSON.stringify({ w, h, seed, delay, score }));
      }
    }
console.log('PASS caption-only hands, five sizes, both fixtures, four seeds');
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
      const h = height - 64;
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
        const words = Object.values(captions(g));
        assert.ok(words.every((v) => typeof v === 'string' && !v.includes('undefined')));
        const badge = feedbackBox(g, w, h);
        if (badge) {
          assert.ok(badge.x >= badge.span / 2 && badge.x <= w - badge.span / 2);
          assert.ok(badge.y-25 >= line*h+4+(w<660?13:16)+11 && badge.y+25 <= h-34);
          assert.ok(Math.abs(badge.y - badge.hand.y) >= 50);
        }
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
const storage = 'fox:towns:demo:v1';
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
  const demo = await page(414, 670, '?mode=take&look=b&example=quiet');
  const s = create({ inherit: examples.quiet });
  const step = () => {
    const p = bots.careful(s);
    if (p.down) {
      demo.point('down', p);
      demo.point('down', { x: 0.18, y: 0.89 }, 2);
      demo.point('up', { x: 0.18, y: 0.89 }, 2);
      demo.point('up', p);
    }
    s.step(p);
    demo.frame();
  };
  while (!s.done()) step();
  const r = s.result();
  assert.deepEqual(demo.save().lastTake, r.take);
  assert.ok(!demo.get('card').hidden && demo.get('spoken').textContent.includes(W.pieces[8]));
  assert.equal(demo.get('tip').textContent, W.tip[r.tip]);
  const reload = await page(320, 513);
  assert.equal(reload.get('score').textContent, demo.get('score').textContent);
  reload.get('again').click();
  reload.frame();
  assert.ok(reload.get('card').hidden);
  reload.get('mode').value = 'replay';
  reload.get('mode').fire('change');
  reload.frame();
  assert.ok(!reload.get('action').hidden);
  reload.get('action').click();
  assert.ok(!reload.get('card').hidden);
  reload.get('go').click();
  reload.frame();
  assert.equal(reload.get('mode').value, 'production');
}
{
  const demo = await page(1222, 828, '?mode=production&look=a');
  demo.point('down', { x: 0.42, y: 0.23 });
  demo.frame();
  demo.point('cancel', { x: 0.42, y: 0.23 });
  const cp = demo.save().scene;
  demo.frame(30);
  assert.deepEqual(demo.save().scene, cp);
  const resumed = await page(1280, 665);
  assert.ok(!resumed.get('resume').hidden);
  resumed.get('resume').click();
  resumed.frame();
  const s = create({ ...cp, checkpoint: cp });
  for (let k = 0; k < 2000 && !s.view().bank; k++) {
    const g = s.view();
    const press = g.left === 1;
    if (press) resumed.key('down', ' ');
    s.step(press ? { ...primary(g), down: true } : {});
    resumed.frame();
    if (press) resumed.key('up', ' ');
  }
  assert.ok(s.view().bank && !resumed.get('action').hidden);
  resumed.key('down', 'b');
  assert.ok(resumed.save().scene.banked && !resumed.get('card').hidden);
  const bad = resumed.save();
  bad.scene.ticks = -1;
  store.set(storage, JSON.stringify(bad));
  const fresh = await page(390, 789, '?look=c');
  assert.equal(fresh.get('mode').value, 'learn');
  assert.equal(fresh.get('fallback').hidden, false);
  for (let i = 0; i < 15; i++) fresh.frame(5);
  fresh.point('down', { x: 0.81, y: 0.64 });
  fresh.point('up', { x: 0.81, y: 0.64 });
  fresh.frame(3);
  window.fire('blur');
  assert.equal(fresh.save().scene.learned, 1);
}
assert.equal(store.get('fox:run:v1'), 'untouched');
console.log('PASS demo touch, mouse, keyboard, save, reload, retry, helper, bank and fallback');

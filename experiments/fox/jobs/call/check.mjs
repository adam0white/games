import {init} from '../../cast/light3d.js';
await init();
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkJob } from '../../contract.mjs';
import { summary, validate } from '../../take.js';
import { environment, Element, trace } from '../../harness.mjs';
import { bots, create, replay, sets, unpack, reads, carried } from './rules.js';
import { arrows, carriedIn, pull } from './score.js';
import { play, table } from './bots.mjs';
import { caller } from './players.js';
import { mount, mountC } from './view.js';
import { captions, words as W } from './text.js';

await checkJob('call');
assert.ok(table());
const copy = (value) => JSON.parse(JSON.stringify(value));
const until = (s, bot, reached = () => s.done()) => {
  for (let i = 0; i < 22000 && !s.done() && !reached(s.view()); i++) s.step(bot(s));
  assert.ok(reached(s.view()), 'cue not reached');
  return s.result();
};
const empty = () => ({});
const perfect = caller(0);
const expert = play(bots.careful);
const t = expert.take;
assert.ok(expert.seconds >= 170 && expert.seconds <= 190);
assert.equal(expert.hits, 60);
assert.equal(t.events.length, 94);
const offsets = t.events.map((e) => t.anchors.find((a) => a.name === e.anchor).tick + e.dt);
assert.ok(offsets.every((tick, i) => tick - (offsets[i - 1] ?? 0) < 8 * 60));
assert.equal(play(bots.slow600).tip, 'earlier');
assert.ok(play(bots.slow600).score < play(bots.slowRetry).score);
assert.deepEqual(
  [0, 4, 7, 10].map(
    (n) =>
      play(
        caller(0, 0, {
          offset: (c) => (c.lane === 3 ? n : 0),
        }),
        'trick'
      ).band
  ),
  [3, 2, 1, 0]
);

const lesson = create({ mode: 'learn' });
for (let t = 0; t < 400; t++) lesson.step();
assert.equal(lesson.view().tickCount, 0);
lesson.step({ key: 'start' });
for (const [i, k] of [0, 1, 2, 3, 0, 0, 1].entries()) {
  until(lesson, empty, (g) => g.wait === k);
  const before = lesson.view().tickCount;
  for (let j = 0; j < 500; j++) lesson.step();
  lesson.pause();
  lesson.step({ key: 'start' });
  assert.equal(lesson.view().phase, 'play');
  lesson.step({ key: arrows[(k + 1) % 4] });
  if (i === 4) lesson.step({ key: arrows[k] });
  assert.equal(lesson.view().tickCount, before);
  lesson.step({ key: arrows[k], firm: i === 4 });
  assert.equal(lesson.view().tickCount, before + 1);
  assert.ok(reads(lesson.view()).length);
}
assert.ok(until(lesson, bots.slow600).passed);
console.log('PASS four directions, long stroke, both halves of a joint wait. Trick bands 3/2/1/0.');

const earlier = {};
for (const id of ['moon', 'bird', 'bite']) {
  const job = await import('../' + id + '/rules.js');
  earlier[id] = until(job.create({ inherit: earlier }), job.bots.careful).take;
  assert.ok(validate(earlier[id]));
}
const facts = Object.fromEntries(Object.entries(earlier).map(([id, t]) => [id, summary(t)]));
const sources = carriedIn(earlier);
assert.deepEqual(sources, carriedIn(facts));
assert.equal(sources.release, facts.moon.release);
assert.equal(sources.knock, facts.moon.knocks[3] - 26);
assert.equal(sources.reach, facts.bite.reach);
assert.equal(sources.tempo, facts.bird.tempo);
const early = { moon: { release: -18, knocks: [0, 0, 0, 14] }, bird: { tempo: 0.2 }, bite: { reach: -39 } };
const late = { moon: { release: 18, knocks: [0, 0, 0, 38] }, bird: { tempo: 0.12 }, bite: { reach: -6 } };
const leads = (v) =>
  create({ mode: 'trick', inherit: v })
    .view()
    .calls.map((c) => c.delay);
const one = leads(early),
  two = leads(late);
assert.ok(one.every((n, i) => n < two[i]));
assert.deepEqual(carriedIn({ moon: { v: 2 }, bird: { v: 1 }, bite: null }), carriedIn({}));
const edge = carried(summary(t))[0];
assert.equal(edge.to, 'street');
assert.equal(edge.label, W.links.lift);
assert.equal(edge.value, Math.round(t.style.offset));
assert.ok(t.path[edge.from.tick][7] > 0);
assert.equal(carried(summary(play(bots.slow600).take))[0].value, 18);
assert.ok(play(bots.careful, 'take', 1, earlier).passed);
for (const inherit of [early, late, earlier]) {
  for (const seed of [1, 5, 12, 42]) {
    assert.ok(play(bots.slow600, 'learn', 1, inherit, seed).passed);
    const score = (bot) => play(bot, 'take', 1, inherit, seed).score;
    assert.ok(score(bots.slow600) >= 30);
    assert.ok(score(bots.human250) >= 60 && score(bots.human250) <= 80);
    assert.ok(score(bots.careful) >= 90);
  }
}
function answer(inherit, firm) {
  const s = create({ mode: 'trick', inherit });
  s.step({ key: 'start' });
  until(s, empty, (g) => g.tickCount === 105);
  s.step({ key: 'ArrowUp', firm });
  const hit = s.view().calls[0].answer.land;
  until(s, empty, (g) => g.landed[0] === hit);
  return hit;
}
assert.equal(answer(late, false) - answer(early, false), two[0] - one[0]);
assert.equal(answer(late, false) - answer(late, true), pull);
assert.notDeepEqual(replay(t, undefined, { inherit: late }).view().delays, replay(t).view().delays);
console.log('PASS real upstream takes', sources, 'earlier / later response ticks', one, two);

const byKey =
  (t, skip = () => false) =>
  (sim) => {
    const g = sim.view(),
      code = t.path[g.tickCount + 1]?.[6];
    return code && !skip(g) ? { key: arrows[(code - 1) % 4], firm: code > 4 } : { key: 'start' };
  };
assert.deepEqual(play(byKey(t)).parts, t.parts);
assert.ok(!play(byKey(t, (g) => g.scene === 4)).passed);
assert.ok(
  !play(byKey(t, (g) => g.beats.some((b) => b.calls.length === 4 && Math.abs(b.at - g.tickCount) < 130)))
    .passed
);
for (const n of [2, 7, 10, 40]) assert.ok(!play(byKey(t), 'take', n).passed);
for (const [pace, period] of [
  ['standard', 17],
  ['gentler', 20],
]) {
  let frame = 0;
  const blind = (s) => {
    const g = s.view(),
      t = frame++;
    return g.bank ? { key: 'bank' } : t % period === 0 ? { key: arrows[(t / period) % 4] } : {};
  };
  const r = play(blind, 'production', 1, {}, 12, pace);
  assert.equal(r.banked, 0);
  assert.equal(r.creditedSeconds, 0);
}
console.log('PASS keyboard, skipping story or all fours, memorised hands and blind cycling');

const firstChoice = create({ mode: 'production' });
firstChoice.step({ key: 'start' });
const choosing = firstChoice.view().tickCount;
for(let i=0;i<300;i++)firstChoice.step();
assert.equal(firstChoice.view().tickCount,choosing+300);
assert.equal(firstChoice.view().sections[0].score,0);
const show = play(bots.careful, 'production');
const speed = (firm, slip = 0) =>
  play(
    caller(0, 0, {
      firm: (c) => firm && c.attention,
      offset: (c) => (c.index === 7 && c.lane === 1 ? slip : 0),
    }),
    'production'
  );
const fast = speed(true),
  wide = speed(false);
assert.ok(fast.work > wide.work && fast.seconds < wide.seconds);
assert.ok(wide.speeds.every((bpm) => bpm === 74));
assert.ok(Math.max(...fast.speeds) > 100);
const dropped = speed(true, 24),
  kept = speed(false, 24);
assert.equal(dropped.drops, 1);
assert.equal(kept.saves, 1);
assert.equal(kept.drops, 0);
assert.ok(dropped.speeds[2] < dropped.speeds[1]);
const show1 = create({ mode: 'production' });
until(show1, bots.careful, (g) => g.i === 2 && g.tickCount === g.end - 8);
until(show1,bots.careful,g=>g.bank);
assert.ok(show1.view().bank);
const bank = copy(show1.checkpoint());
const { work, stake } = show1.view();
const carriedOn=create({...bank,checkpoint:bank});
for(let i=0;i<360;i++)carriedOn.step();
assert.ok(carriedOn.view().tickCount>show1.view().tickCount);
assert.ok(show1.view().bank);
show1.step({ key: 'bank' });
show1.step({ key: 'bank' });
assert.ok(show1.done() && show1.result().passed);
assert.equal(show1.result().banked, work);
assert.equal(show1.result().take, null);
const paid = copy(show1.checkpoint());
assert.deepEqual(create({ ...paid, checkpoint: paid }).result(), show1.result());
const lost = create({ ...bank, checkpoint: bank });
assert.ok(lost.view().bank);
lost.step({ key: 'start' });
const loss = until(lost, empty);
assert.ok(!loss.passed && stake > 0 && Math.abs(loss.banked - work) < 0.0001);
assert.equal(loss.creditedSeconds, show1.result().creditedSeconds);
console.log(
  'PASS speed / room',
  fast.banked,
  wide.banked,
  'same 400 ms slip',
  dropped.speeds.slice(0, 3),
  kept.speeds.slice(0, 3),
  'bank',
  work
);

for (const [mode, end] of [
  ['learn', 60],
  ['take', 3456],
  ['production', 1752],
  ['trick', 127],
]) {
  const live = create({ mode, inherit: earlier });
  until(live, bots.careful, (g) => g.tickCount === end);
  live.pause();
  const cp = copy(live.checkpoint());
  const back = create({ ...cp, checkpoint: cp });
  for (let i = 0; i < 400; i++) back.step({});
  assert.equal(back.view().tickCount, end);
  const sameHand = caller(1, 1);
  assert.deepEqual(until(live, sameHand), until(back, sameHand));
  cp.moves.push([end + 1, -1]);
  assert.throws(() => create({ ...cp, checkpoint: cp }));
}
for (const take of [t, show.take, play(bots.slow600).take, play(bots.repeat).take]) {
  const s = replay(copy(take));
  for (let i = 1; i <= take.ticks; i++) {
    s.step();
    const g = s.view();
    assert.deepEqual(g.hand, take.path[i].slice(2, 7));
    assert.equal(
      g.landed.reduce((mask, v, k) => (v === i ? mask | (1 << k) : mask), 0),
      take.path[i][7]
    );
  }
  assert.ok(s.done() && !s.result().take);
  assert.deepEqual(s.result().parts, take.parts);
}
for (const mutate of [
  (t) => t.path[1][7]++,
  (t) => (t.path[40][3] = -1),
  (t) => (t.path[100][6] = 5),
  (t) => t.events[0].dt++,
  (t) => t.style.firm++,
  (t) => (t.parts.calm = 0),
  (t) => t.set.speeds[2]++,
  (t) => (t.passed = false),
]) {
  const altered = copy(t);
  mutate(altered);
  assert.throws(() => unpack(altered));
}
const changed = replay(show.take, sets(12, 10));
while (!changed.done()) {
  changed.step();
  const g = changed.view();
  assert.ok(g.bpm <= Math.min(...g.caps));
}
assert.ok(changed.result().drops > 0);
console.log('PASS pause, JSON resume, every original sample, changed-set cap and damaged tapes');

const sizes = [
  [414, 725],
  [320, 568],
  [390, 844],
  [1280, 720],
  [1222, 883],
];
const samples = [];
const stageSim = create({ mode: 'take', inherit: earlier });
for (const target of [0, 80, 118, 220, 3500, 5500, 8500, 10660, 10838]) {
  until(stageSim, bots.human250, (g) => g.tickCount === target);
  samples.push(copy(stageSim.view()));
}
const hitSim = create({ mode: 'trick' });
const signals = [];
while (!hitSim.done()) {
  hitSim.step(perfect(hitSim));
  if (hitSim.view().signals.at(-1)?.tick === hitSim.view().tickCount) signals.push(copy(hitSim.view()));
}
let maxDraws = 0;
for (const [w, height] of sizes) {
  const h = height - 55;
  for (const motion of ['full', 'reduced']) {
    for (const look of ['a', 'b', 'c']) {
      const canvas = environment()('stage');
      Object.assign(canvas, { clientWidth: w, clientHeight: h });
      const soundLog = [];
      const sound = Object.fromEntries(
        ['knock', 'note', 'prop', 'gust', 'echo', 'paper'].map((name) => [
          name,
          (value) => soundLog.push([name, value]),
        ])
      );
      let passes = 0;
      const engine = {
        debug: {},
        info: { reset() {} },
        getContext: () => ({ isContextLost: () => false }),
        setSize() {},
        setRenderTarget() {},
        dispose() {},
        forceContextLoss() {},
        render(scene, camera) {
          passes++;
          scene.updateMatrixWorld(true);
          for (const mesh of scene.children) {
            if (!mesh.isMesh || !mesh.visible || !camera.layers.test(mesh.layers)) continue;
            assert.ok(mesh.matrixWorld.elements.every(Number.isFinite), mesh.name);
            if (camera.layers.mask === 2) assert.equal(mesh.material, mesh.userData.mask);
            this.calls++;
          }
        },
      };
      const options = { motion, sound, look };
      const r = look === 'c' ? mountC(canvas, options, () => engine) : mount(canvas, options);
      for (const g of [...samples, ...signals]) {
        engine.calls = passes = 0;
        const commands = trace(() => assert.ok(r.draw(g, g.t / 60)));
        if (look === 'c') {
          assert.equal(passes, 2);
          assert.ok(engine.calls > 12 && engine.calls <= 80);
          maxDraws = Math.max(maxDraws, engine.calls);
        }
        const n = soundLog.length;
        r.draw(g, g.t / 60);
        assert.equal(soundLog.length, n);
        const labels = commands.filter(([op]) => op === 'fillText');
        const dom = Object.values(captions(g));
        assert.ok(labels.some(([, s]) => s === captions(g).line));
        for (const [, s, x, y, width] of labels)
          assert.ok(s && dom.includes(s) && x >= 0 && x <= w && y >= 0 && y <= h && width > 0 && width <= w);
        // The strip uses a painted arrow for the active direction.
        if(!g.tickCount && g.next) {
          const [dx,dy]=[[0,-10],[-10,0],[10,0],[0,10]][g.next.lane];
          assert.ok(commands.some(([op,x,y],i)=>{
            const [next,u,v]=commands[i+1]??[];
            return op==='moveTo' && next==='lineTo' && Math.abs(u-x-dx)<.01 && Math.abs(v-y-dy)<.01;
          }));
        }
      }
      assert.ok(soundLog.some(([name]) => name === 'knock'));
      assert.equal(new Set(soundLog.filter(([name]) => name === 'note').map(([, v]) => v)).size, 4);
      r.dispose();
    }
  }
}
console.log(
  'PASS all looks, both motion settings, five sizes, DOM labels, sound hooks, light + camera draws',
  maxDraws
);

const html = readFileSync(new URL('./demo.html', import.meta.url), 'utf8');
assert.doesNotMatch(html, /\son\w+=|<script(?![^>]*\bsrc=)/i);
const key = 'fox:call:demo:v1',
  store = new Map([
    [key, '{broken'],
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
  const get = (id) => ids.get(id);
  document.getElementById = get;
  const stage = get('stage');
  Object.assign(stage, {
    clientWidth: w,
    clientHeight: h,
    getBoundingClientRect: () => ({ left: 0, top: 0 }),
  });
  document.createElement = () => Object.assign(new Element(), { clientWidth: w, clientHeight: h });
  let now = 0,
    next;
  Object.assign(globalThis, {
    requestAnimationFrame: (fn) => {
      next = fn;
    },
    location: { search },
    matchMedia: () => new Element(),
    localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) },
  });
  await import('./demo.js?probe=' + ++serial);
  next(now);
  function emit(el, type, data) {
    const e = new Event(type);
    Object.defineProperty(e, 'timeStamp', { value: now });
    el.dispatchEvent(Object.assign(e, data));
  }
  return {
    get,
    saved: () => JSON.parse(store.get(key)),
    frames(n = 1) {
      while (n > 0) {
        now += (Math.min(5, n) * 1000) / 60;
        n -= 5;
        next(now);
      }
    },
    pointer(type, x, y, id = 1) {
      emit(stage, 'pointer' + type, {
        clientX: x,
        clientY: y,
        button: 0,
        pointerId: id,
        isPrimary: id === 1,
        pointerType: w < 700 ? 'touch' : 'mouse',
      });
    },
    press(key, shiftKey = false) {
      emit(window, 'keydown', { key, shiftKey });
    },
  };
}
const phone = await page(414, 670);
assert.equal(phone.get('mode').value, 'learn');
assert.equal(phone.get('stage').children[0].dataset.look, 'a'); // No GPU.
phone.pointer('down', 207, 500);
phone.pointer('up', 207, 500);
phone.frames(3);
assert.ok(!phone.get('spoken').textContent.includes(W.feedback.longer));
phone.frames(130);
phone.pointer('down', 207, 500);
phone.pointer('down', 90, 80, 2);
phone.pointer('move', 207, 468);
phone.frames();
phone.pointer('up', 207, 468);
phone.frames();
assert.ok(phone.get('spoken').textContent.includes(W.feedback.good));
assert.equal(phone.saved().scene.moves.at(-1)[5], 1);
phone.pointer('down', 207, 500);
phone.frames();
phone.pointer('cancel', 207, 440);
const before = phone.saved().scene;
const back = await page(320, 513);
back.frames(300);
assert.equal(back.saved().scene.ticks, before.ticks);
back.press('Enter');
back.frames(2);
window.fire('blur');
assert.equal(back.saved().scene.ticks, before.ticks + 2);

const desktop = await page(1222, 828, '?mode=trick&look=b');
const ref = create({ mode: 'trick' });
desktop.press(' ');
ref.step({ key: 'start' });
desktop.frames();
for (const c of ref.view().calls) {
  const ticks = c.at - ref.view().tickCount - 2;
  desktop.frames(ticks);
  for (let i = 0; i < ticks; i++) ref.step();
  if (c.lane === 0) {
    desktop.pointer('down', 630, 455);
    desktop.pointer('up', 630, 390);
  } else {
    desktop.frames();
    desktop.press(arrows[c.lane]);
  }
  desktop.frames(c.lane === 0 ? 2 : 1);
  ref.step();
  ref.step({ key: arrows[c.lane] });
}
desktop.frames(150);
assert.ok(!desktop.get('card').hidden && desktop.get('score').textContent.includes(W.stars(3)));
const touch = await page(414, 670, '?mode=take&look=a');
const sim = create();
let held = false;
while (!sim.done()) {
  const m = bots.careful(sim);
  if (m.key === 'start') touch.press(' ');
  if (m.down || held) touch.pointer(m.down ? (held ? 'move' : 'down') : 'up', m.x * 414, m.y * 670);
  held = !!m.down;
  sim.step({ ...m, aspect: 414 / 670 });
  touch.frames();
}
assert.equal(touch.get('card').hidden, false);
assert.ok(touch.get('tip').textContent);
assert.equal(touch.get('parts').children.length, 3);
assert.deepEqual(touch.saved().lastTake, sim.result().take);
const reload = await page(390, 789, '?mode=take');
assert.equal(reload.get('score').textContent, touch.get('score').textContent);
reload.press('Enter');
reload.frames();
assert.equal(reload.get('mode').value, 'replay');
reload.get('action').click();
assert.equal(reload.get('card').hidden, false);
reload.get('again').click();
assert.equal(reload.get('card').hidden, true);
assert.equal(store.get('fox:run:v1'), 'untouched');
console.log(
  'PASS actual demo handlers, fast flick, second touch, cancel, reload, mouse, keyboard, full touch take, replay, retry and host isolation'
);

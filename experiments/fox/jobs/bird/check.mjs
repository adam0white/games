import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkJob } from '../../contract.mjs';
import { environment, Element, trace } from '../../harness.mjs';
import { summary, validate } from '../../take.js';
import * as moon from '../moon/rules.js';
import { bots, create, replay, sets, unpack } from './rules.js';
import { mount } from './view.js';
import {fromMoon,peckLead} from './flight.js';
import { player } from './players.js';
import { play, table } from './bots.mjs';
import { captions, prompt, words as W } from './text.js';

await checkJob('bird');
assert.ok(table());
const copy = (obj) => JSON.parse(JSON.stringify(obj));
function until(s, bot, when = () => s.done()) {
  for (let k = 0; k < 19000 && !when(s.view()) && !s.done(); k++) s.step(bot(s));
  assert.ok(when(s.view()), 'Did not reach requested cue');
  return s.result();
}
for (const d of [-4,-3,-2,-1,0,4,5,6,7]) {
  const trial=create(),g=trial.view();
  until(trial,s=>({x:s.view().lead,down:true}),v=>v.t===v.f.beat+d);
  assert.equal(prompt(g),d < -peckLead ? W.soon : d<6 ? W.lift : W.past);
  trial.step({x:g.lead,down:false});
  assert.equal(g.t-g.f.beat,d+1);
  assert.equal(g.feedback.word,d+1 < -peckLead?'early':d+1>6?'late':'beat');
}
const intro=create({exercise:true});
const lessonFlights=until(intro,bots.careful);
assert.equal(lessonFlights.attempts,2);
assert.equal(lessonFlights.take,null);
const previous=create({checkpoint:{v:1,set:sets(12),air:fromMoon(),moves:[],banked:false}});
assert.equal(previous.view().count,24);
const oldTake=until(previous,bots.careful).take;
assert.equal(oldTake.events.filter(e=>e.name==='peck').length,24);
assert.ok(validate(oldTake));
assert.ok(unpack(oldTake));
console.log('PASS signed cue edges and recorded 24-flight score');
const slow = play(bots.slow600);
assert.equal(slow.tip, 'earlier');
assert.ok(play(bots.slowRetry).score > slow.score);
const expert = play(bots.careful);
assert.ok(expert.seconds >= 70 && expert.seconds <= 90);
assert.equal(expert.take.events.filter((e) => e.name === 'peck').length, 12);
assert.equal(expert.take.events.filter((e) => e.name === 'land').length, 12);
assert.ok(expert.take.events.some((e) => e.name === 'peck' && e.dt === 2));
assert.ok(bots.styles.every((bot) => play(bot).passed));
assert.notEqual(...bots.styles.map((bot) => summary(play(bot).take).width));

const wait = create({ mode: 'learn' });
for (let i = 0; i < 600; i++) wait.step({});
assert.equal(wait.view().tickCount, 0);
until(wait, bots.still, (g) => g.wait === 'push');
const at = wait.view().tickCount;
for (let i = 0; i < 300; i++) wait.step(bots.still(wait));
assert.equal(wait.view().tickCount, at);
const held = (s) => ({ ...bots.careful(s), down: true });
const lesson = create({ mode: 'learn' });
until(lesson, held, (g) => g.wait === 'lift');
const lift = lesson.view().tickCount;
for (let i = 0; i < 180; i++) lesson.step(held(lesson));
assert.equal(lesson.view().tickCount, lift);
lesson.step({ down: false });
for (let i = 0; i < 180; i++) lesson.step({ down: false });
assert.equal(lesson.view().tickCount, lift + 1);
assert.equal(prompt(lesson.view()), W.catch);
assert.ok(until(lesson, bots.careful).passed);
console.log('PASS first push, first peck and regrip wait for the player');

{
  const s = create({ mode: 'learn' });
  until(s, bots.careful, (g) => g.i === 1);
  until(
    s,
    () => ({ x: 0.735, down: true }),
    (g) => g.wait === 'lift'
  );
  s.step({ x: 0.735, down: false });
  const g = s.view();
  assert.equal(g.retry, 'wide');
  assert.equal(g.phase, 'ready');
  const m = copy(g.mark);
  const distance = Math.hypot(m.bird - m.x, m.top - m.y);
  assert.ok(distance > m.radius);
  const expected = W.distance(Math.round((100 * distance) / m.radius));
  for (let k = 0; k < 360; k++) s.step({ down: false });
  assert.deepEqual(g.mark, m);
  assert.equal(captions(g).measure, expected);
  assert.equal(captions(g).correction, W.fix.wide);
  assert.equal(prompt(g), W.retry);
  assert.ok(until(s, bots.careful).passed);
  console.log('PASS peck miss retains measured gap for six seconds and the same flight recovers');
}
for (const mode of ['take', 'production']) {
  const r = play(held, mode);
  assert.equal(r.parts.rhythm, 0);
  assert.equal(r.work, 0);
  assert.equal(r.passed, false);
  assert.equal(play(() => ({ x: 0.71, down: true }), mode).score, 0);
}
const falseLanding = play((s) => {
  const { t, f } = s.view();
  return t >= f.land + 19 ? { x: 0.1, down: true } : bots.careful(s);
}, 'trick');
assert.equal(falseLanding.parts.landing, 0);
assert.equal(falseLanding.band, 0);
const bands = [0, 0.013, 0.016].map((wobble) => play(player(0, 0, { wobble }), 'trick'));
assert.deepEqual(
  bands.map((r) => r.band),
  [3, 2, 1]
);
assert.equal(new Set(bands.map((r) => r.parts.landing)).size, 1);
assert.ok(bands[0].pumps < bands[1].pumps && bands[1].pumps < bands[2].pumps);
const secondTry = play((s) => {
  const g = s.view();
  return g.t + 1 === g.f.beat - 72 ? { x: g.rod, down: false } : bots.careful(s);
});
assert.equal(secondTry.hits, expert.hits);
const keyboard = play((s) => {
  const g = s.view();
  const x = g.rod + 0.015 * Math.sign(Math.round((g.lead - g.rod) / 0.015));
  return { x, down: g.t + 1 !== g.f.beat };
});
assert.ok(keyboard.passed);
const memorised = play(
  (s) => {
    const t = s.view().tickCount + 1;
    return {
      x: (expert.take.path[t]?.[2] ?? 5000) / 10000,
      down: !expert.take.events.some(
        (e) => e.name === 'peck' && expert.take.anchors.find((a) => a.name === e.anchor).tick + e.dt === t
      ),
    };
  },
  'take',
  10
);
assert.ok(!memorised.passed);
console.log('PASS missed pictures, stationary off-centre, fly-by, memorised gestures on a changed set');

const safe = player(2, 1, { safe: true });
const stored = play(bots.careful, 'production');
const damped = play(safe, 'production');
assert.ok(stored.bursts > 0 && damped.bursts === 0 && stored.work > damped.work);
assert.ok(!play(safe, 'production', 40).passed);
function launch(bot) {
  const sim = create({ mode: 'production' });
  until(sim, bot, (g) => g.i === 1);
  for (let i = 0; i < 42; i++) sim.step({ x: 0.5, down: true });
  return sim.view().bird;
}
assert.ok(Math.abs(launch(safe) - launch(bots.careful)) > 0.01);
{
  const s = create({ mode: 'production' });
  until(s, bots.careful, (g) => g.i === 1);
  const firstFlight = s.view().tickCount / 60;
  const r = until(s, bots.still);
  assert.ok(!r.passed && r.banked > 0);
  assert.equal(r.creditedSeconds, firstFlight);
  assert.ok(r.seconds > 3 * firstFlight);
}
const bank = create({ mode: 'production' });
until(bank, bots.careful, (g) => g.bank && g.i === 3);
const work = bank.view().work;
const idleFlight=create({mode:'production'});
until(idleFlight,bots.careful,g=>g.bank && g.i===3);
const tick=idleFlight.view().tickCount;
for(let i=0;i<300;i++)idleFlight.step({down:false});
assert.equal(idleFlight.view().tickCount,tick+300);
assert.ok(bank.view().bank);
bank.step({ key: 'bank' });
assert.ok(bank.done() && bank.result().passed);
assert.equal(bank.result().banked, work);
bank.step({ key: 'bank' });
assert.equal(bank.result().banked, work);
const savedBank = copy(bank.checkpoint());
assert.deepEqual(create({ ...savedBank, checkpoint: savedBank }).result(), bank.result());
console.log('PASS stored swing changes the next flight, burst payout and bank', stored.bursts, damped.bursts);

const earlyMoon = until(moon.create(), moon.bots.isolate.release[0]).take;
const cleanMoon = until(moon.create(), moon.bots.isolate.release[1]).take;
const bent = until(moon.create(), moon.bots.retry).take;
const firstBeat = (m) => create({ inherit: { moon: m } }).view().f.beat;
assert.equal(firstBeat(earlyMoon), firstBeat(cleanMoon));
const inherit = (m) => play(bots.careful, 'take', 1, { moon: m }).take;
const early = inherit(earlyMoon),
  clean = inherit(cleanMoon);
assert.notEqual(
  early.anchors.find((a) => a.name === 'beat3').tick,
  clean.anchors.find((a) => a.name === 'beat3').tick
);
assert.notEqual(inherit(bent).set.air.amplitude, clean.set.air.amplitude);
const steady = create({ inherit: { moon: cleanMoon } }),
  breezy = create({ inherit: { moon: bent } });
for (let i = 0; i < 110; i++) for (const s of [steady, breezy]) s.step({ x: 0.61, down: true });
assert.notEqual(steady.view().bird, breezy.view().bird);
assert.ok(early.passed && clean.passed);
console.log('PASS two real moon releases move beat four, wobble moves the bob under identical input');

for (const t of [expert.take, stored.take, early, slow.take]) {
  assert.ok(validate(t));
  const s = replay(copy(t));
  for (let i = 1; i <= t.ticks; i++) {
    s.step();
    assert.equal(Math.round(s.view().bird * 10000), t.path[i][3]);
  }
  assert.ok(s.done());
  assert.deepEqual(s.result().parts, t.parts);
  assert.equal(s.result().take, null);
}
for (const change of [
  (t) => t.path[50][3]++,
  (t) => (t.path[20][2] = -1),
  (t) => (t.events[0].dt += 5),
  (t) => (t.style.width = 0.1),
  (t) => (t.set.spec.motion = 'other'),
  (t) => (t.parts.landing = 0.17),
  (t) => (t.passed = false),
]) {
  const t = copy(expert.take);
  change(t);
  assert.throws(() => unpack(t));
}

for (const mode of ['learn', 'take', 'trick', 'production']) {
  const s = create({ mode, inherit: { moon: bent } });
  const before = s.result();
  assert.ok(!before.passed);
  until(s, bots.careful, (g) => g.tickCount === (mode === 'production' ? 914 : 80));
  s.pause();
  const c = copy(s.checkpoint());
  const resumed = create({ ...c, checkpoint: c });
  for (let t = 0; t < 120; t++) resumed.step({});
  assert.equal(resumed.view().tickCount, s.view().tickCount);
  assert.deepEqual(until(resumed, bots.careful), until(s, bots.careful));
  c.moves[10] = -1;
  assert.throws(() => create({ ...c, checkpoint: c }));
}
console.log('PASS exact original replay, altered recordings rejected, four checkpoint round trips');

const sizes = [
  [320, 568],
  [390, 844],
  [414, 725],
  [1280, 720],
  [1222, 883],
];
for (const [w, h] of sizes) {
  for (const look of ['a', 'b'])
    for (const motion of ['full', 'reduced']) {
      const c = Object.assign(new Element(), { clientWidth: w, clientHeight: h });
      const seen = [];
      const sound = { knock: (yes) => seen.push(yes), note: () => seen.push('land') };
      const r = mount(c, { look, motion, sound });
      const sim = create({ mode: 'production', set: sets(12, 40) });
      for (let i = 0; i < 870; i++) {
        const g = sim.view();
        sim.step(bots.careful(sim));
        if (i % 35 && g.tickCount !== g.signal?.tick) continue;
        const commands = trace(() => r.draw(g, i / 60));
        const n = seen.length;
        r.draw(g, i / 60);
        assert.equal(seen.length, n);
        const labels = commands.filter(([name]) => name === 'fillText');
        assert.ok(labels.some(([, text]) => text === prompt(g)));
        for (const [, text, x, y] of labels) assert.ok(text && x >= 0 && x <= w && y >= 0 && y <= h);
      }
      assert.ok(seen.includes(true) && seen.includes(false) && seen.includes('land'));
      r.dispose();
    }
}
console.log(
  'PASS canvas commands for both looks, both motion settings and five sizes. Sound hooks fire once.'
);

// Drive the real demo entry and the kit listeners with the host's DOM
// doubles. These are input and draw-call checks, not a browser or audio test.
const source = readFileSync(new URL('./demo.html', import.meta.url), 'utf8');
assert.doesNotMatch(source, /\son\w+=|<script(?![^>]*\bsrc=)/i);
const store = new Map([
  ['fox:run:v1', 'untouched'],
  ['fox:bird:demo:v1', '{invalid'],
]);
async function page(id, width, height, search = '') {
  environment();
  const ids = new Map([...source.matchAll(/ id="(\w+)"/g)].map((m) => [m[1], new Element()]));
  const get = (name) => ids.get(name);
  document.getElementById = get;
  const stage = get('stage');
  Object.assign(stage, {
    clientWidth: width,
    clientHeight: height,
    getBoundingClientRect: () => ({ left: 0 }),
  });
  let next,
    time = 0;
  Object.assign(globalThis, {
    requestAnimationFrame: (fn) => {
      next = fn;
    },
    location: { search },
    matchMedia: () => new Element(),
    localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) },
  });
  await import('./demo.js?test=' + id);
  next(time);
  function emit(target, type, data) {
    const e = new Event(type);
    Object.defineProperty(e, 'timeStamp', { value: time });
    target.dispatchEvent(Object.assign(e, data));
  }
  return {
    get,
    frame() {
      time += 1000 / 60;
      next(time);
    },
    point(type, x, pointerId = 1) {
      emit(stage, 'pointer' + type, {
        clientX: x * width,
        pointerId,
        isPrimary: pointerId === 1,
        button: 0,
        pointerType: width < 600 ? 'touch' : 'mouse',
      });
    },
    key(type, key) {
      emit(window, 'key' + type, { key });
    },
    save() {
      return JSON.parse(store.get('fox:bird:demo:v1'));
    },
  };
}
const phone = await page(1, 320, 514);
phone.point('down', 0.5);
phone.point('down', 0.7, 2);
phone.point('move', 0.6);
phone.frame();
phone.point('cancel', 0.6);
assert.deepEqual(phone.save().scene.moves, [6000]);
const desktop = await page(2, 1222, 829);
desktop.key('down', ' ');
desktop.key('down', 'ArrowRight');
desktop.frame();
desktop.key('up', 'ArrowRight');
desktop.key('up', ' ');
window.fire('blur');
assert.deepEqual(desktop.save().scene.moves, [6000, 6150]);
desktop.point('down', 0.615);
desktop.point('move', 0.675);
desktop.frame();
desktop.frame();
desktop.point('cancel', 0.675);
assert.equal(desktop.save().scene.moves.at(-1), 6750);
const demo = await page(3, 390, 790, '?mode=take&look=b');
const sim = create();
let pointer = false;
while (!sim.done()) {
  const input = bots.careful(sim);
  if (input.down) demo.point(pointer ? 'move' : 'down', input.x);
  else if (pointer) demo.point('up', input.x);
  pointer = input.down;
  sim.step(input);
  demo.frame();
}
assert.equal(demo.get('card').hidden, false);
assert.deepEqual(demo.save().lastTake, expert.take);
const again = await page(4, 414, 670);
assert.equal(again.get('score').textContent, demo.get('score').textContent);
again.get('go').fire('click');
again.frame();
assert.equal(again.get('mode').value, 'replay');
again.get('action').fire('click');
assert.equal(again.get('card').hidden, false);
again.get('again').fire('click');
assert.equal(again.get('card').hidden, true);
assert.equal(store.get('fox:run:v1'), 'untouched');
console.log(
  'PASS demo touch take, cancel, keyboard, replay, skip, retry, broken save, reload and host isolation'
);

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { create, version, script, wind, flame, HZ, IMPACT, HANDOFF, DROP, REVEAL, echoedAt,
  grip, pause, lift, tick, primary, retry, teach, restore, save } from './sim.js';
import { project, radius, theatre } from './looks/theatre.js';
import * as a from './looks/a.js';
import * as b from './looks/b.js';

const source = file => readFileSync(new URL(file, import.meta.url), 'utf8');
const json = x => JSON.parse(JSON.stringify(x));
function advance(g, n, steer = () => 0) {
  for (let i = 0; i < n; i++) tick(g, steer(g.t + 1));
}
function perform(g, offset = 0, noise = () => 0) {
  grip(g);
  const set = g.set;
  advance(g, (set.third ?? set.first) + offset - g.t, t => -wind(set, t) + noise(t));
  if (set.step) lift(g);
}
function ready(pace, seed) {
  const g = create(pace, seed);
  perform(g);
  perform(g);
  advance(g, DROP);
  primary(g);
  assert.deepEqual([g.phase, g.step], ['ready', 2]);
  return g;
}
function preview(g) {
  advance(g, DROP);
  primary(g);
  advance(g, HANDOFF + g.copy.path.length - 1 + DROP + echoedAt(g) + 96 + REVEAL - 1);
  assert.equal(g.phase, 'window');
}
function reload(g) {
  const raw = json(save(g)), result = restore(raw);
  assert.ok(result);
  assert.deepEqual(json(save(result)), raw);
  return result;
}

test('0.1.0, CSP, no inline code or unseeded rule inputs', () => {
  assert.equal(version, '0.1.0');
  assert.equal(source('_headers'), source('../intern/_headers'));
  assert.doesNotMatch(source('index.html'), /<script(?![^>]+src=)|\son\w+=/i);
  assert.doesNotMatch(source('sim.js'), /Math\.random|\bDate\b|document\.|window\./);
});

test('300 ms lead, signed gusts, one reversal under load and a stronger final set', () => {
  const opening = script(0), final = script(2);
  assert.equal(opening.first, HZ * 20);
  assert.equal(final.first, HZ * 25);
  assert.equal(final.gusts.filter(g => g.cross).length, 1);
  assert.ok(final.gusts[0].size > opening.gusts[0].size);
  const at = final.gusts.find(g => g.cross).at;
  assert.ok(wind(final, at) > 1.5 && wind(final, at + 39) < -1.5);
  for (let t = 0; t < final.third; t++) assert.equal(wind(final, t), flame(final, t - 18));
});

test('parking never completes lesson one, then a correction works', () => {
  const g = create();
  grip(g);
  advance(g, HZ * 90);
  assert.equal(g.step, 0);
  perform(g);
  assert.equal(g.step, 1);
});
test('failed timing, bad position, window edges and a long late hold', () => {
  for (const [offset, bias, hit] of [[-18, 0, false], [-17, 0, true], [0, -1.1, false], [17, 0, true], [18, 0, false], [600, 0, false]]) {
    const g = ready();
    perform(g, offset, () => bias);
    assert.equal(g.current.caught, hit);
    assert.equal(g.current.lift, offset);
    assert.equal(g.current.answer, offset + IMPACT);
    const copy = teach(g.current).take;
    assert.equal(copy.lift, offset);
    assert.equal(copy.caught, hit);
  }
});
test('the assisted pace actually widens timing and softens the same air', () => {
  const g = ready('gentler');
  perform(g, 22);
  assert.equal(g.current.caught, true);
  assert.ok(g.set.gusts.every((v, i) => Math.abs(v.size) < Math.abs(script(2).gusts[i].size)));
});
test('a six-tick shake cannot hide between smoothness samples', () => {
  const smooth = ready(), bad = ready();
  perform(smooth, 0, () => 0.15);
  perform(bad, 0, t => t % 6 < 3 ? -0.15 : 0.15);
  assert.equal(smooth.current.steady, bad.current.steady);
  assert.ok(bad.current.quiet < smooth.current.quiet / 2);
});
test('two Hz residual, amplitude, negative bias and every event anchor survive', () => {
  const g = ready();
  perform(g, 9, t => -0.25 + Math.sin(2 * Math.PI * t / 30) * 0.2);
  const { wobble, path, anchors } = g.current;
  assert.ok(Math.abs(wobble.hz - 2) < 0.03 && Math.abs(wobble.amplitude - 0.141) < 0.003);
  assert.ok(Math.abs(wobble.bias + 0.25) < 0.003);
  path.forEach(([index, offset], i) => assert.equal(anchors[index] + offset, i));
  const copy = teach(g.current).take;
  assert.notDeepEqual(copy.anchors, anchors);
  copy.anchors.forEach((t, i) => {
    assert.equal(copy.path[t][2], path[anchors[i]][2]);
  });
  assert.deepEqual(copy, teach(json(g.current)).take);
});
test('perfect take stays successful in the changed air across twelve seeds and both paces', () => {
  for (const pace of ['standard', 'gentler']) for (let seed = 0; seed < 12; seed++) {
    const g = ready(pace, seed);
    perform(g);
    assert.ok(g.current.score >= 98 && g.current.passed);
    assert.ok(teach(g.current).take.passed);
  }
});
test('quick tap, pause and clock-free regrip preserve the entire hand path', () => {
  const g = ready(), clean = ready();
  grip(g);
  advance(g, 6);
  lift(g);
  assert.equal(g.phase, 'ready');
  grip(g);
  advance(g, 600, t => -wind(g.set, t));
  pause(g);
  const h = reload(g);
  advance(h, 8000);
  assert.equal(h.t, 606);
  perform(h);
  perform(clean);
  assert.deepEqual(h.current, clean.current);
});
test('story and replacement are separate, even after a reload during the preview', () => {
  const g = ready();
  perform(g, -108);
  preview(g);
  assert.equal(g.chosen, null);
  tick(g);
  assert.equal(g.phase, 'end');
  const old = g.chosen;
  primary(g);
  perform(g);
  preview(g);
  assert.equal(g.chosen, old);
  const h = reload(g);
  tick(h);
  assert.equal(h.chosen.score, 100);
  assert.deepEqual(h.previous, old);
  retry(h);
  perform(h, 24);
  preview(h);
  tick(h);
  assert.equal(h.chosen.score, 100);
  assert.deepEqual(h.previous, old);
});
test('a catch wins a tie against a miss, including a second preview', () => {
  const g = ready();
  perform(g, 20);
  preview(g);
  tick(g);
  assert.equal(g.chosen.score, 60);
  assert.equal(g.chosen.caught, false);
  retry(g);
  perform(g, 17, () => 0.27);
  preview(g);
  tick(g);
  assert.equal(g.chosen.score, 60);
  assert.equal(g.chosen.passed, true);
  assert.equal(g.best.caught, true);
});
test('reload at every scene boundary keeps the correct performer and impact phase', () => {
  let g = reload(ready());
  perform(g, -8);
  g = reload(g);
  advance(g, DROP);
  assert.equal(g.phase, 'score');
  g = reload(g);
  primary(g);
  for (const [n, after] of [[HANDOFF, 'copy'], [g.copy.path.length - 1, 'drop'], [DROP, 'echo'],
    [echoedAt(g) + 96, 'window'], [REVEAL, 'end']]) {
    g = reload(g);
    advance(g, n);
    assert.equal(g.phase, after);
  }
  assert.equal(echoedAt(g), 54 + IMPACT - 8);
  assert.equal(reload(g).chosen.lift, -8);
});
test('bad checkpoints are discarded and scores are reconstructed', () => {
  const g = ready();
  perform(g);
  advance(g, DROP);
  primary(g);
  const raw = json(save(g));
  for (const value of [null, 0, [], {}, { ...raw, phase: ['copy'] }, { ...raw, v: 0 },
    { ...raw, current: -1 }, { ...raw, t: -4 }, { ...raw, takes: [] }]) assert.equal(restore(value), null);
  raw.takes[0].score = -99;
  assert.equal(restore(raw).current.score, 100);
  raw.takes[0].path[1][0] = 22;
  assert.equal(restore(raw), null);
});
test('point projection and finite flame footprint obey similar triangles', () => {
  assert.deepEqual(project(0.5, 10, 3, 8), { m: 2, x: -10, y: -3, blur: 8 });
  const far = project(0.1, 0, 0, 8);
  assert.ok(far.m < 2 && far.blur < 8);
});

// Command spies catch invalid geometry and broken event wiring. They
// neither rasterise a pixel nor emulate WebGL, layout or an audio device.
let calls = 0;
function operation(...args) {
  for (const v of args) if (typeof v === 'number' && !Number.isFinite(v)) assert.fail('Non-finite canvas argument');
  calls++;
}
const gradient = (...args) => { operation(...args); return { addColorStop: operation }; };
const context = new Proxy({ createLinearGradient: gradient, createRadialGradient: gradient }, {
  get: (obj, k) => obj[k] ?? operation
});
class Element extends EventTarget {
  constructor() {
    super();
    this.style = {};
    this.dataset = {};
    this.classList = { add() {}, toggle() {} };
    this.clientWidth = 320;
    this.clientHeight = 568;
    this.children = [];
    this.textContent = '';
    this.open = false;
  }
  append(...items) { this.children.push(...items); }
  prepend(...items) { this.children.unshift(...items); }
  replaceChildren(...items) { this.children = items; }
  setAttribute() {}
  getContext(name) { return name === '2d' ? context : null; }
  showModal() { this.open = true; }
  close() { this.open = false; }
  setPointerCapture(id) { this.held = id; }
  hasPointerCapture(id) { return id === this.held; }
  releasePointerCapture() { this.held = null; }
  fire(name, data = {}) {
    this.dispatchEvent(Object.assign(new Event(name), data));
  }
}
function environment() {
  const root = new Element();
  const ids = new Map([...source('index.html').matchAll(/ id="(\w+)"/g)].map(m => [m[1], new Element()]));
  const get = id => ids.get(id);
  Object.assign(globalThis, {
    window: root, addEventListener: root.addEventListener.bind(root), Path2D: class {},
    document: Object.assign(new Element(), {
      head: new Element(), body: new Element(), createElement: () => new Element(),
      querySelector: () => null, getElementById: get
    })
  });
  return get;
}

test('both layer stacks emit finite drawing commands for both landings at five sizes', () => {
  environment();
  assert.equal(b.init(new Element()), false);
  b.dispose();
  for (const renderer of [a, theatre(true)]) {
    const canvas = new Element();
    renderer.init(canvas);
    for (const [w, h] of [[320, 568], [390, 844], [414, 725], [1280, 720], [1222, 883]]) {
      canvas.clientWidth = w;
      canvas.clientHeight = h;
      renderer.resize();
      for (const offset of [-31, 7]) {
        const g = ready();
        const state = { g, title: true, reduced: false };
        renderer.draw(state, 0);
        state.title = false;
        renderer.draw(state, 1);
        perform(g, offset);
        let frames = 0;
        while (g.phase !== 'end' && frames++ < 3000) {
          if (g.phase === 'score') primary(g);
          if (g.phase !== 'copy' || g.t % 129 === 0) renderer.draw(state, frames / HZ);
          tick(g);
        }
        assert.equal(g.phase, 'end');
        state.reduced = true;
        renderer.draw(state, frames / HZ);
      }
    }
    renderer.dispose();
  }
  assert.ok(calls > 100000);
});

test('page handlers run touch, cancellation, settings, mouse, skip, retake and keyboard against doubles', async () => {
  const get = environment();
  const store = new Map(), key = 'fox-moon:run:v1';
  let clock = 1, next;
  Object.assign(globalThis, {
    PORTAL: 'test-no-recorder', location: { search: '?look=b' },
    localStorage: { setItem: (k, v) => store.set(k, v), getItem: k => store.get(k) ?? null },
    matchMedia: () => new Element(), performance: { now: () => clock },
    requestAnimationFrame: f => { next = f; }
  });
  store.set(key, '{broken');
  await import('./main.js');
  const state = () => restore(JSON.parse(store.get(key)));
  const stage = get('stage');
  const frames = n => { for (let i = 0; i < n; i++) next(clock += 1000 / HZ + 0.001); };
  const event = (type, x, pointerType = 'touch', pointerId = 1) => {
    stage.fire('pointer' + type, { pointerType, pointerId, clientX: x, button: 0, isPrimary: true });
  };
  assert.equal(store.get('fox-moon:set:look'), 'a');
  get('begin').fire('click');
  assert.equal(state().step, 0);
  event('down', 0);
  event('move', 6);
  event('move', 0);
  frames(24);
  event('cancel', 1);
  assert.ok(state().path.at(-1)[2] < -1);
  get('settings').fire('click');
  frames(130);
  assert.equal(state().t, 24);
  get('back').fire('click');
  event('down', 160);
  frames(1200);
  event('up', 160);
  window.fire('pointerup', { pointerId: 1 });
  assert.equal(state().step, 1);
  event('down', 160);
  frames(1220);
  event('up', 160);
  frames(DROP);
  assert.equal(state().phase, 'practice');
  get('go').fire('click');
  const set = script(2);
  event('down', 160, 'mouse');
  let x = 160;
  for (let i = 1; i <= set.third; i++) {
    x = 160 - wind(set, i) * radius(320, 568) / 1.24;
    event('move', x, 'mouse');
    event('down', 10, 'touch', 2);
    event('move', 270, 'touch', 2);
    event('up', 270, 'touch', 2);
    frames(1);
  }
  event('up', x, 'mouse');
  frames(DROP);
  assert.equal(state().phase, 'score');
  assert.equal(state().current.score, 100);
  get('go').fire('click');
  frames(HANDOFF + 5);
  assert.equal(state().phase, 'copy');
  get('skip').fire('click');
  frames(900);
  assert.equal(state().phase, 'end');
  window.fire('keydown', { key: 'Enter' });
  window.fire('keyup', { key: 'Enter' });
  assert.equal(state().phase, 'ready');
  window.fire('keydown', { key: ' ' });
  window.fire('keydown', { key: 'ArrowLeft' });
  frames(16);
  window.fire('keyup', { key: ' ' });
  frames(DROP);
  assert.equal(state().phase, 'score');
  assert.ok(state().current.path.at(-1)[2] < -1);
  assert.equal(state().chosen.score, 100);
  get('retry').fire('click');
  assert.equal(state().phase, 'ready');
});

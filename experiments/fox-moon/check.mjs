import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { habit, picture, sourceTick, create, version, script, wind, flame, HZ, IMPACT, HANDOFF, DROP, REVEAL, echoedAt,
  grip, pause, lift, tick, primary, retry, teach, restore, save } from './sim.js';
import { composition, project, radius, theatre } from './looks/theatre.js';
import * as a from './looks/a.js';
import * as b from './looks/b.js';
import { calls, Element, environment, page, trace, moonX } from './harness.mjs';
import { compare, swing, timeline } from './looks/marks.js';
import { makeSound } from './sound.js';
import { words as W } from './text.js';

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

test('0.3.0, CSP, no inline code or unseeded rule inputs', () => {
  assert.equal(version, '0.3.0');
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
  for (const [offset, bias, hit] of [[-21, 0, false], [-20, 0, true], [0, -1.1, false], [20, 0, true],
    [21, 0, true], [40, 0, true], [41, 0, false], [600, 0, false]]) {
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
  assert.deepEqual(h.current, { ...clean.current, regripped: true, score: 98, quiet: 18, penalty: 2 });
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
  perform(g, 41);
  preview(g);
  tick(g);
  assert.equal(g.chosen.score, 60);
  assert.equal(g.chosen.caught, false);
  retry(g);
  perform(g, 40, () => 0.27);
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
        const draw = t => {
          renderer.draw(state, t);
          renderer.foreground?.(canvas.getContext('2d'));
        };
        draw(0);
        state.title = false;
        draw(1);
        perform(g, offset);
        let frames = 0;
        while (g.phase !== 'end' && frames++ < 3000) {
          if (g.phase === 'score') primary(g);
          if (g.phase !== 'copy' || g.t % 129 === 0) draw(frames / HZ);
          tick(g);
        }
        assert.equal(g.phase, 'end');
        state.reduced = true;
        draw(frames / HZ);
      }
    }
    renderer.dispose();
  }
  assert.ok(calls > 100000);
});

test('page handlers run touch, cancellation, settings, mouse, skip, retake and keyboard against doubles', async () => {
  const { get, store, state, event, frames } = await page(null, 320, 568, '?look=b');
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
    x = 160 - wind(set, i) * radius(320, 568);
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
  frames(HZ + DROP);
  assert.equal(state().phase, 'score');
  assert.ok(state().current.path.at(-1)[2] < -1);
  assert.equal(state().chosen.score, 100);
  get('retry').fire('click');
  assert.equal(state().phase, 'ready');
});

test('1 · step two keeps the grip and recovers an early lift in place', async () => {
  const g = create();
  grip(g);
  advance(g, g.set.first - 1, t => -wind(g.set, t));
  const { get, frames, event, state } = await page(g);
  get('begin').fire('click');
  event('down', 300, 'mouse');
  frames(46);
  assert.equal(get('stage').dataset.hold, 'hold');
  assert.doesNotMatch(get('tip').textContent, /rest|let go/i);
  event('up', 300, 'mouse');
  assert.equal(state().phase, 'ready');
  assert.equal(state().t, 45);
  assert.match(get('line').textContent, /hold again/i);
  event('down', 400);
  frames(5);
  event('cancel', 400);
  assert.equal(state().t, 50);
});

async function result(offset, x) {
  const g = ready();
  grip(g);
  advance(g, g.set.third + offset);
  const p = await page(g);
  p.get('begin').fire('click');
  p.event('down', 611, 'mouse');
  p.event('up', 611 + x, 'mouse');
  p.frames(IMPACT);
  const flash = p.get('line').textContent;
  p.frames(DROP - IMPACT);
  return { ...p, flash, take: p.state().current };
}
test('2 · a literal nose bounce can never read as a success', async () => {
  for (const dt of [0, 7, 50]) {
    const { get, flash, take } = await result(dt, 0);
    assert.equal(take.release, 0);
    assert.equal(flash, get('kind').textContent);
    assert.match(flash, dt === 50 ? /late/i : /outside/i);
  }
});
test('2 · a well-timed catch earns timing credit even after seven misses', async () => {
  for (const dt of [0, 7]) {
    const { get, flash, take } = await result(dt, 135);
    assert.equal(take.pictures, 0);
    assert.ok(take.caught && take.release > 0 && !take.passed);
    assert.equal(flash, get('kind').textContent);
    assert.match(get('factor').textContent, /0.*7/);
  }
});
test('3 · one slow frame does not stretch the next two knocks', async () => {
  const g = ready();
  grip(g);
  advance(g, g.set.first - 1);
  const { get, event, frames } = await page(g);
  get('begin').fire('click');
  event('down', 611);
  frames(1);
  assert.equal(get('line').textContent, W.count[0]);
  const beat = g.set.knocks[1] - g.set.first;
  frames(1, 1000 * 12 / HZ);
  frames(beat - 12);
  assert.equal(get('line').textContent, W.count[1]);
  frames(beat);
  assert.equal(get('line').textContent, W.count[2]);
});

function scene(g, w = 320, h = 568, lit = false) {
  environment();
  const renderer = theatre(lit);
  renderer.init(new Element());
  renderer.resize(w, h);
  const draw = () => trace(() => renderer.draw({ g, title: false, reduced: false }, g.t / HZ));
  return { draw, renderer };
}
test('5 · phone knocks are three large numbered targets and visible wind marks', () => {
  const g = ready();
  grip(g);
  advance(g, g.set.first, t => -wind(g.set, t));
  const { draw } = scene(g);
  const ops = draw();
  assert.deepEqual(ops.filter(([k, s]) => k === 'fillText' && W.numbers.includes(s)).map(op => op[1]), ['1', '2', '3']);
  assert.ok(ops.filter(([k,,, r]) => k === 'ellipse' && r >= 18 && r < 26).length >= 3);
  assert.equal(ops.filter(([k, x, y]) => k === 'scale' && x === 6 && y === 6).length, 7);
});
test('6 · the paper slip overlays a full canvas and the stage shows the take', () => {
  const g = ready();
  perform(g, 8);
  advance(g, DROP);
  const ops = scene(g, 840, 720).draw();
  assert.ok(ops.some(([k, s]) => k === 'fillText' && /knock/i.test(s)));
  assert.ok(ops.filter(([k]) => k === 'lineTo').length > 100);
  const css = source('style.css');
  assert.match(css, /#stage\s*\{[^}]*position: absolute;\s*inset: 0/);
  assert.match(css, /#card\s*\{[^}]*position: absolute;[^}]*linear-gradient\([^)]*#[\da-f]{8}/);
  assert.doesNotMatch(css, /main[^{}]*\{[^}]*grid-template/);
});
test('7 · three measured reasons, scaling, and an actionable retry', async () => {
  const { get } = await result(7, 0);
  const why = get('scores').children.map(cell => cell.children[2]?.textContent);
  assert.ok(why.every(line => line && line.length <= 55));
  assert.match(why[1], /0\.1 s late/);
  assert.match(get('factor').textContent, /0.*7/);
  assert.match(get('advice').textContent, /slide|ring|move/i);
});
test('8 · a saved replay can start fresh from the title without erasing the best', async () => {
  const g = ready();
  perform(g);
  advance(g, DROP);
  primary(g);
  advance(g, HANDOFF + 89);
  const { get, state } = await page(g, 414, 725, '?look=b');
  assert.equal(get('begin').textContent, W.resume);
  assert.ok(get('fresh')?.textContent && !get('fresh').hidden);
  get('fresh').fire('click');
  assert.equal(state().step, 0);
  assert.equal(state().best.score, 100);
});
test('9 · name both performers before Nell moves, then show the source ghost', () => {
  const g = ready();
  perform(g, 0, () => -0.55);
  advance(g, DROP);
  primary(g);
  const { draw } = scene(g);
  const labels = draw().filter(([op]) => op === 'fillText').map(op => op[1]);
  assert.ok(labels.includes('You') && labels.includes('Nell'));
  advance(g, HANDOFF + 131);
  assert.ok(draw().some(([op,,, r]) => op === 'arc' && Math.abs(r - radius(320, 568)) < 0.01));
});
test('10 · light moves the fox in depth and keeps a separate foreground', () => {
  const g = ready();
  grip(g);
  const { draw, renderer } = scene(g, 414, 725, true);
  const scales = () => draw().filter(([op, x]) => op === 'scale' && x >= 0.9 && x < 1.75).map(([, x]) => x);
  const before = scales();
  advance(g, 120);
  const after = scales();
  assert.ok(after.filter((x, i) => Math.abs(x - before[i]) > 0.06).length >= 3);
  assert.equal(typeof renderer.foreground, 'function');
});

test('3 · only three contacts and identical upstrokes at both paces', () => {
  for (const pace of ['standard', 'gentler']) for (const step of [1, 2]) {
    const set = script(step, pace), beat = set.knocks[1] - set.first;
    const contacts = [];
    for (let t = set.first - beat; t < set.third + beat; t++) {
      if (swing(set, t)?.impact === 1) contacts.push(t);
    }
    assert.deepEqual(contacts, set.knocks);
    for (let t = 0; t < beat; t++) {
      assert.deepEqual(swing(set, set.first + t), swing(set, set.first + beat + t));
    }
  }
});
test('3 · wood taps use the audio clock across a slow frame, and unsounded taps cancel', () => {
  environment();
  const starts = [], stops = [];
  let clock = 0;
  window.AudioContext = class {
    get currentTime() { return clock; }
    sampleRate = 8000;
    createGain() { return { connect() {}, gain: { setTargetAtTime() {} } }; }
    createOscillator() { return { frequency: {}, connect() {}, start() {} }; }
    createBuffer(n, size) { return { getChannelData: () => new Float32Array(size) }; }
    createBufferSource() {
      return { connect() {}, start(t) { starts.push(t); }, stop() { stops.push(clock); } };
    }
  };
  const audio = makeSound(() => true), set = script(2);
  audio.start();
  audio.rhythm(set, set.first - 15);
  clock += 0.32;
  audio.rhythm(set, set.first + 4);
  assert.deepEqual(starts.map(v => Math.round(v * 1000)), [250, 1150, 2050]);
  audio.stop();
  assert.equal(stops.length, 2);
});
test('9 · observed habit, aligned ghost, and wind checks belong to the current frame', () => {
  const cases = [[0, -0.4, 'left'], [0, 0.5, 'right'], [0, 0, 'centre'], [-31, 0, 'early'], [32, 0, 'late']];
  for (const [lift, bias, name] of cases) {
    const g = ready();
    perform(g, lift, () => bias);
    const { take, set } = teach(g.current);
    assert.equal(habit(g.current), name);
    assert.equal(take.lift, lift);
    assert.ok(Math.abs(take.wobble.bias - bias) < 0.12);
    set.anchors.forEach((t, i) => {
      if (t < take.path.length) assert.equal(sourceTick(g.current, set, t), g.current.anchors[i]);
    });
    assert.equal(picture(set.gusts[0], take.path, 0), false);
    // A right bias and the stronger first push carry Nell out of
    // the ring. The player's same grip met that push in the old air.
    assert.equal(picture(g.set.gusts[0], g.current.path), true);
    assert.equal(picture(set.gusts[0], take.path), name !== 'right');
  }
});

test('2 · the rendered third knock at +1 and +109 ms uses that same release clock', async () => {
  for (const ms of [1, 109]) {
    const g = ready();
    grip(g);
    advance(g, g.set.third - 1, t => -wind(g.set, t));
    const { get, event, frames, state } = await page(g);
    get('begin').fire('click');
    event('down', 500, 'mouse');
    frames(1);
    assert.equal(get('line').textContent, W.count[2]);
    frames(1, ms);
    event('up', 500, 'mouse');
    const { current } = state();
    assert.equal(current.lift, Math.floor(ms * HZ / 1000));
    assert.equal(current.verdict, 'caught');
    assert.ok(current.release > 35);
    assert.equal(get('line').textContent, W.caught);
    frames(DROP);
    assert.equal(get('kind').textContent, W.caught);
  }
});

test('8 · switch both looks in a paused replay, lose WebGL and still resume', async () => {
  const g = ready();
  perform(g);
  advance(g, DROP);
  primary(g);
  advance(g, HANDOFF + 140);
  let lost = false, passes = 0;
  const gl = new Proxy({
    isContextLost: () => lost, drawArrays() { passes++; },
    getExtension: () => null, getShaderParameter: () => true, getProgramParameter: () => true
  }, { get: (o, k) => o[k] ?? (() => ({})) });
  const { get, frames, state, store } = await page(g, 414, 725, '?look=b', gl);
  get('begin').fire('click');
  frames(1);
  assert.equal(passes, 1);
  get('settings').fire('click');
  const paused = save(state());
  const click = value => get('choices').children.find(row => row.dataset.setting === 'look')
    .children.find(button => button.dataset.value === value).fire('click');
  for (const id of ['a', 'b']) {
    click(id);
    frames(6);
    assert.equal(store.get('fox-moon:set:look'), id);
    assert.deepEqual(save(state()), paused);
  }
  get('back').fire('click');
  lost = true;
  frames(3);
  assert.equal(store.get('fox-moon:set:look'), 'a');
  assert.equal(get('fallback').hidden, false);
  get('settings').fire('click');
  assert.equal(state().t, paused.t + 3);
  assert.deepEqual(state().current.path, g.current.path);
});

test('9 · Nell names the recorded fault and repeats its signed drop error', async () => {
  const g = ready();
  perform(g, -36);
  advance(g, DROP);
  const { get, frames, state } = await page(g);
  get('begin').fire('click');
  get('go').fire('click');
  assert.equal(get('line').textContent, W.habits.early);
  frames(HANDOFF + 5);
  get('skip').fire('click');
  frames(2 * HZ + 12);
  assert.equal(state().phase, 'drop');
  assert.equal(get('line').textContent, W.early);
  assert.equal(get('tip').textContent, W.sameEarly('0.6'));
});

test('a higher total cannot replace a passing performance with a failed sweep', () => {
  const g = ready();
  perform(g, 40, () => 0.27);
  preview(g);
  tick(g);
  const kept = g.chosen;
  assert.equal(kept.score, 60);
  assert.ok(kept.passed);
  retry(g);
  grip(g);
  advance(g, g.set.third, t => 2.2 * Math.sin(2 * Math.PI * (t / (5.7 * HZ) + 0.4)));
  lift(g);
  assert.ok(g.current.score > kept.score);
  assert.equal(g.current.problem, 'hold');
  preview(g);
  tick(g);
  assert.equal(g.chosen, kept);
  assert.equal(g.best, g.current);
});

const labels = ops => ops.filter(([op]) => op === 'fillText').map(([, s]) => s);
const sizes = [[320, 568], [390, 844], [414, 725], [1280, 720], [1222, 883]];
test('round 2.1 · the waiting fist, clock, three hollow seals and separate gust flags appear on frame one', () => {
  for (const step of [1, 2]) {
    const g = create();
    if (step === 1) perform(g);
    else Object.assign(g, ready());
    grip(g);
    tick(g);
    const { draw } = scene(g);
    const ops = draw(), words = labels(ops);
    assert.equal(swing(g.set, 1).travel, 1);
    assert.ok(ops.some(([op, x, y]) => op === 'translate' && x > 240 && y < 130), 'waiting hand at the right');
    assert.ok(words.includes(W.countdown(step === 1 ? 18 : 25)));
    assert.ok(words.includes('Gusts'));
    assert.deepEqual(words.filter(s => W.numbers.includes(s)), W.numbers);
    assert.equal(ops.filter(([k, x, y]) => k === 'scale' && x === 6 && y === 6).length, step === 1 ? 5 : 7);
    assert.ok(ops.find(([k, s]) => k === 'fillText' && s === 'Gusts')[3] >
      ops.find(([k, s]) => k === 'fillText' && s === '3')[3] + 100);
  }
});

test('round 2.1 · recover at 59 ticks on a different grip, pause away and deduct only two points', async () => {
  const g = ready();
  grip(g);
  advance(g, 660, t => -wind(g.set, t));
  const p = await page(g);
  p.get('begin').fire('click');
  p.event('down', 610, 'mouse');
  p.event('up', 610, 'mouse');
  assert.equal(p.get('line').textContent, 'Not yet. Wait for the knocks.');
  assert.equal(p.state().grace, HZ);
  p.frames(30);
  window.fire('blur');
  p.frames(120);
  const paused = p.state();
  assert.equal(paused.grace, 30);
  assert.equal(paused.t, 660);
  p.get('back').fire('click');
  p.frames(29);
  p.event('down', 790, 'mouse');
  const h = p.state();
  assert.equal(h.regripped, true);
  assert.equal(h.attempts, 0);
  assert.deepEqual(json(h.path), json(g.path));
  perform(h);
  assert.equal(h.current.score, 98);
  assert.equal(reload(h).current.score, 98);
  grip(paused);
  tick(paused);
  lift(paused);
  assert.equal(paused.phase, 'drop');
  assert.equal(paused.current.lift, 661 - g.set.third);
  assert.equal(paused.attempts, 1);
});

test('round 2.1 · a down and up in one frame get the same recovery, then a valid one-sample replay', () => {
  let g = ready();
  grip(g);
  lift(g);
  assert.equal(g.grace, HZ);
  g = reload(g);
  advance(g, HZ + DROP);
  assert.equal(g.current.path.length, 1);
  const { draw } = scene(g);
  draw();
  primary(g);
  draw();
  advance(g, HANDOFF);
  draw();
  assert.equal(reload(g).phase, 'copy');
  advance(g, 900);
  assert.equal(reload(g).phase, 'end');
});

test('round 2.1/2/5 · all reported lifts keep their real times after the grace period, even outside', async () => {
  const positions = [];
  for (const seconds of [15.8, 13.2, 5, 4.3]) {
    const g = ready();
    grip(g);
    advance(g, g.set.third - Math.round(seconds * HZ));
    const p = await page(g);
    p.get('begin').fire('click');
    p.event('down', 611, 'mouse');
    p.event('up', wind(g.set, g.t) > 0 ? 711 : 511, 'mouse');
    assert.equal(p.state().attempts, 0);
    p.frames(HZ - 1);
    assert.equal(p.get('stage').dataset.hold, 'ready');
    p.frames(1);
    assert.equal(p.get('stage').dataset.hold, 'drop');
    assert.match(p.get('line').textContent, /early/);
    p.frames(DROP);
    const score = p.state();
    assert.equal(score.current.lift, -Math.round(seconds * HZ));
    assert.ok(score.current.outside);
    assert.equal(score.current.score, 0);
    assert.equal(score.attempts, 1);
    const copy = ['kind', 'advice', 'factor'].map(id => p.get(id).textContent)
      .concat(p.get('scores').children.flatMap(c => c.children.map(el => el.textContent))).join(' ');
    assert.doesNotMatch(copy, /outside|push|breeze|hits three|×|smooth moves|\baim\b/i);
    assert.match(copy, /early.*third knock.*gusts/i);
    const ops = trace(() => p.frames(1));
    assert.ok(labels(ops).includes((seconds - 1.8).toFixed(1) + ' s before the first knock'));
    assert.deepEqual(labels(ops).filter(s => W.numbers.includes(s)), W.numbers);
    positions.push(ops.find(([op,,, r]) => op === 'ellipse' && Math.abs(r - 21 * 0.33) < 0.001)[1]);
  }
  assert.ok(positions.every((x, i) => i === 0 || x > positions[i - 1]));
});

test('round 2.3 · the watching child and her two hands precede the first named button', async () => {
  const p = await page(null, 320, 568);
  p.get('begin').fire('click');
  const ops = trace(() => p.frames(1));
  assert.ok(labels(ops).includes('Nell is watching.'));
  assert.equal(ops.filter(([op,, x, y]) => op === 'drawImage' && x === -44 && y === -50).length, 3);
  assert.equal(p.get('card').hidden, true);
  assert.equal(p.get('go').textContent, '');
});

test('round 2.4 · the ring, extreme path, moon, fox and window fit outside the slip', () => {
  const g = ready();
  perform(g, 0, t => t === 99 ? 5 : t === 305 ? -5 : 0);
  advance(g, DROP);
  for (const [w, h] of sizes) {
    const slip = w > h ? { left: 0.02*w, right: 0.32*w, width: 0.3*w } : { top: 0.58*h, width: 0.95*w };
    const { left, height, r } = composition(w, h, slip);
    const { renderer } = scene(g, w, h);
    const ops = trace(() => renderer.draw({ g, slip }, 0));
    const mx = moonX(ops);
    assert.ok(mx - 6.5*r > left && mx + 6.5*r < w);
    const ring = ops.find(([op,,, d]) => op === 'arc' && Math.abs(d - 1.56*r) < 0.01);
    assert.ok(ring[1] - ring[3] > left && ring[2] + ring[3] < height);
    const head = ops.findIndex(([op,, x]) => op === 'drawImage' && x === -115);
    assert.ok(head > 0);
    const [, x, y] = ops.slice(0, head).filter(([op]) => op === 'translate').at(-2);
    assert.ok(x - r > left && x + 4.8*r < w && y + 3.1*r < height);
    const end = structuredClone(g);
    primary(end);
    advance(end, 3000);
    assert.equal(end.phase, 'end');
    const last = trace(() => renderer.draw({ g: end, slip }, 0));
    const moon = last.filter(([op]) => op === 'ellipse').at(-1);
    assert.ok(moon[1] - moon[3] > left && moon[2] + moon[3] < height);
  }
});

test('round 2.5 · the release lines up with each numbered knock and half beats', () => {
  for (const pace of ['standard', 'gentler']) {
    const set = script(2, pace), beat = set.knocks[1] - set.first;
    for (const t of [0, 0.5, 1, 1.5, 2, 2.5]) {
      const { pos, first, unit } = timeline(set, set.first + beat * t);
      assert.equal(pos, first + unit * t);
      assert.ok(pos > 0 && pos < 1);
    }
  }
});

test('round 2.6 · the mouse reverses immediately from a travel stop and never runs on at an edge', async () => {
  const p = await page(ready());
  p.get('begin').fire('click');
  p.event('down', 611, 'mouse');
  p.event('move', 1221, 'mouse');
  const x = moonX(trace(() => p.frames(1)));
  p.event('move', 1191, 'mouse');
  const y = moonX(trace(() => p.frames(1)));
  assert.ok(Math.abs(x - y - 30) < 0.06);
  p.event('cancel', 1191, 'mouse');
  p.event('down', 20, 'mouse');
  p.event('move', 2, 'mouse');
  const edge = moonX(trace(() => p.frames(1)));
  assert.equal(moonX(trace(() => p.frames(30))), edge);
});

test('round 2.7 · moving dot draws every recorded point in two seconds, including one-tick extrema', () => {
  const g = ready();
  perform(g, 0, t => t === 99 ? 5 : t === 305 ? -5 : 0.25 * Math.sin(t) + (t % 3) * 0.07);
  advance(g, DROP);
  primary(g);
  const ctx = new Element().getContext('2d'), path = g.current.path;
  for (const t of [0, 30, 60, 120]) {
    advance(g, t - g.t);
    const ops = trace(() => compare(ctx, 1222, 883, g));
    const vertices = ops.filter(([op]) => op === 'moveTo' || op === 'lineTo').slice(2);
    assert.equal(vertices.length, 1 + Math.floor((path.length - 1) * t / 120));
    const scale = 1222 * 0.18 / 5, centre = 1222 * 0.265;
    const raw = vertices.map(([, x]) => Math.round((x - centre) / scale * 1000) / 1000);
    assert.deepEqual(raw, path.slice(0, raw.length).map(p => p[3] || 0));
    const dot = ops.find(([op]) => op === 'ellipse');
    assert.deepEqual(dot.slice(1, 3), vertices.at(-1).slice(1, 3));
    if (t === 120) assert.deepEqual([Math.min(...raw), Math.max(...raw)], [-5, 5]);
  }
});

test('round 2.7 · equal scores, opposite habits, mirrored slips, held pole and the same star at the window', () => {
  const pair = [];
  for (const sign of [-1, 1]) {
    const g = ready();
    perform(g, 0, t => sign * (t === 495 ? 2.7 : 0.4));
    advance(g, DROP);
    primary(g);
    const { draw } = scene(g, 1222, 883);
    const { peak, path, score } = g.current;
    assert.equal(peak, 495);
    assert.equal(g.copy.path[peak][3], path[peak][3]);
    assert.deepEqual(teach(json(save(g)).takes[0]).take, g.copy);
    advance(g, HANDOFF);
    primary(g);
    assert.equal(g.t, peak - HZ);
    advance(g, HZ);
    const ops = draw(), side = Number(sign > 0);
    assert.ok(labels(ops).includes(W.yours[side]) && labels(ops).includes(W.hers[side]));
    assert.ok(ops.some(([op, dash]) => op === 'setLineDash' && dash.length > 0));
    const hands = ops.filter(([op,, x, y]) => op === 'drawImage' && x === -44 && y === -50);
    assert.equal(hands.length, 2);
    const x = moonX(ops), r = radius(1222, 883);
    assert.ok(Math.abs(x - 1222 * 0.54 - sign * 2.7 * r) < 0.1);
    const stars = ops.filter(([op,,, d]) => op === 'ellipse' && d === r * 0.35);
    assert.equal(stars.length, 2);
    assert.equal(stars[1][1], x);
    assert.ok(Math.abs(stars[1][1] - stars[0][1] - 2.65*r) < 0.01);
    assert.ok(ops.some(([op, a, b]) => op === 'moveTo' && a === x && b === 883 * 0.37), 'pole starts at moon');
    advance(g, g.copy.path.length - 1 - peak + DROP + echoedAt(g) + 96 + REVEAL - 1);
    const sceneAtWindow = draw();
    const star = sceneAtWindow.filter(([op]) => op === 'ellipse').at(-1);
    const target = sceneAtWindow.filter(([op]) => op === 'arc').at(-1)[1];
    assert.equal(Math.sign(star[1] - target), sign);
    const name = W.habits[habit(g.current)];
    assert.ok(name.split(' ').length <= 6);
    pair.push({ score, name, x });
  }
  assert.equal(pair[0].score, pair[1].score);
  assert.notEqual(pair[0].name, pair[1].name);
  assert.ok(pair[1].x - pair[0].x > 250);
});

test('round 2.7 · even a last-sample lurch is marked beside the falling moon', () => {
  const g = ready();
  perform(g, 0, t => t === g.set.third ? -1.9 : 0);
  advance(g, DROP);
  primary(g);
  advance(g, HANDOFF + g.copy.path.length - 1 + 20);
  assert.equal(g.phase, 'drop');
  const ops = scene(g).draw();
  assert.ok(labels(ops).includes(W.yours[0]) && labels(ops).includes(W.hers[0]));
  assert.ok(ops.some(([op, dash]) => op === 'setLineDash' && dash.length > 0));
  assert.ok(Object.values(W.habits).every(s => s.split(' ').length <= 6));
});

test('round 2.8 · the reaction allowance preserves precision and ends at the new late boundary', () => {
  for (const [dt, points] of [[0, 40], [6, 39], [15, 27], [36, 16], [40, 8], [41, 0]]) {
    const g = ready();
    perform(g, dt);
    assert.equal(g.current.release, points);
  }
});

test('round 2.9 · both looks use the identical sharp edge and chalk geometry at peak wind', () => {
  const g = ready();
  grip(g);
  advance(g, g.set.gusts[0].peak);
  const reference = scene(g, 1222, 883).draw();
  const { draw, renderer } = scene(g, 1222, 883, true);
  const projected = draw();
  const front = trace(() => renderer.foreground(new Element().getContext('2d')));
  const ring = ops => ops.filter(([op]) => op === 'arc').slice(0, 4);
  assert.deepEqual(ring(front), ring(reference));
  assert.equal(moonX(front), moonX(reference));
  for (const ops of [reference, front]) {
    const moon = ops.findIndex(([op,, x, y, w]) => op === 'drawImage' && x === -111 && y === -111 && w === 222);
    assert.ok(moon > 0);
    assert.deepEqual(ops.slice(0, moon).filter(([op]) => op === 'scale').at(-1), ['scale', 1, 1]);
  }
  assert.equal(projected.filter(([op,,, , w]) => op === 'drawImage' && w >= 222 && w < 250).length, 0);
});

test('round 2.7 · against knock 3 in the window an early release has fallen and a late one is still held', () => {
  for (const lift of [-36, 42]) {
    const g = ready();
    perform(g, lift);
    preview(g);
    g.t = 228;
    const ops = scene(g).draw();
    assert.deepEqual(labels(ops), W.numbers);
    const ring = ops.filter(([op]) => op === 'arc').at(-1);
    const disc = ops.find(([op,,, d]) => op === 'ellipse' && d === 320 * 0.095 * 0.6);
    assert.equal(disc[2] > ring[2], lift < 0);
    assert.equal(g.copy.lift, lift);
  }
});

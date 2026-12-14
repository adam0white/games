import {through} from './harness.mjs';
import assert from 'node:assert/strict';
import { environment, trace, page } from './harness.mjs';
import { init, lightView, makeSet, reducedPower, frameBudget } from './cast/light3d.js';
import { paintMoon } from './jobs/moon/c.js';
import * as A from './jobs/moon/a.js';
import * as moon from './jobs/moon/rules.js';
import { wind } from './jobs/moon/lesson.js';
import { roster } from './test-roster.mjs';
import { words as W } from './text.js';
import { create } from './sim.js';
import { paintHouse } from './house.js';
import { ShaderLib, WebGLRenderer } from '../kitchen/vendor/r187/three.module.js';

await init();
function walk(sim, bot, count = 19000) {
  for (let k = 0; k < count && !sim.done(); k++) sim.step(bot(sim));
  return sim.view();
}
const lesson = moon.create({ mode: 'learn' });
const take = moon.create();
const samples = [];
for (const [sim, steps] of [
  [lesson, [0, 57, 62]],
  [take, [2, 84, 137]],
  [moon.create({ mode: 'production', set: moon.sets(12, 40) }), [131, 303]],
  [moon.create({ mode: 'trick' }), [173]],
]) {
  for (const n of steps) samples.push(structuredClone(walk(sim, moon.bots.sloppy, n)));
}
walk(take, moon.bots.careful);
const replay = moon.replay(take.result().take);
samples.push(structuredClone(walk(replay, () => ({}), 350)));
assert.equal(samples.length, 10);
assert.equal(samples.at(-1).phase, 'copy');

// Independent reference: the transforms and arcs emitted by the original
// flat view. C must use the centre vertex of the final curled mesh.
function reference(ops) {
  const i = ops.findLastIndex(
    ([op, , x, y, width]) => op === 'drawImage' && x === -111 && y === -111 && width === 222
  );
  assert.ok(i > 0);
  const moon = ops
    .slice(0, i)
    .filter(([op]) => op === 'translate')
    .at(-2)
    .slice(1);
  const ring = ops.find(([op]) => op === 'arc').slice(1, 4);
  return { moon, ring };
}
function error([x, y], [u, v]) {
  return Math.hypot(x - u, y - v);
}
function project(mesh, camera, w, h) {
  const attr = mesh.geometry.attributes.position;
  const center = mesh.position.clone().fromBufferAttribute(attr, (attr.count - 1) / 2);
  const ndc = center.applyMatrix4(mesh.matrixWorld).project(camera);
  return [((1 + ndc.x) * w) / 2, ((1 - ndc.y) * h) / 2];
}

let maximum = 0;
function counter(set) {
  let calls = 0;
  const passes = [];
  set.render(
    {
      setRenderTarget(target) {
        passes.push(target);
      },
      render(scene, camera) {
        scene.updateMatrixWorld(true);
        for (const m of scene.children) {
          if (!m.isMesh || !m.visible || !camera.layers.test(m.layers)) continue;
          assert.ok(m.matrixWorld.elements.every(Number.isFinite), m.name);
          if (camera === set.wick) assert.equal(m.material, m.userData.mask);
          calls++;
        }
      },
    },
    1
  );
  assert.deepEqual(passes, [set.mask, null]);
  maximum = Math.max(maximum, calls);
  return calls;
}

for (const [w, h] of [
  [1222, 883],
  [414, 725],
]) {
  const canvas = environment()('stage'),
    c = canvas.getContext('2d');
  const set = makeSet(),
    hud = w < 700 ? 2 : 1;
  const frame = { set, c, w, h, hud, now: 1700 };
  A.init(canvas);
  A.resize(w, h);
  let moonError = 0,
    ringError = 0;
  for (const [i, g] of samples.entries()) {
    const t = i * 2.11,
      state = { g, title: false, reduced: false };
    const expected = reference(trace(() => A.draw(state, t)));
    const ops = trace(() => paintMoon(frame, state, t));
    const calls = counter(set);
    const mesh = set.layers.get('moon');
    assert.ok(mesh.visible && mesh.material.isMeshLambertMaterial);
    assert.ok(mesh.material.map.isCanvasTexture && mesh.material.map.image.width >= 400);
    assert.ok(mesh.geometry.attributes.position.getZ(0) > 1);
    assert.ok(set.lamp.isPointLight && mesh.position.z > 0 && mesh.position.z < set.lamp.position.z);
    assert.deepEqual(set.wick.position, set.lamp.position);
    assert.ok(set.layers.get('linen').geometry.attributes.position.count > 1000);
    assert.ok(set.layers.get('moon rod').geometry.isBufferGeometry);
    const center = project(mesh, set.camera, w, h);
    const ring = ops.find(
      ([name, , , radius]) => name === 'arc' && Math.abs(radius - expected.ring[2]) < 1e-6
    );
    assert.ok(ring, 'progress ring');
    moonError = Math.max(moonError, error(expected.moon, center));
    ringError = Math.max(ringError, error(expected.ring, ring.slice(1)));
    assert.ok(moonError <= 2 && ringError <= 2);
    if (i === 4) {
      // Deliberately shift the actual geometry. The test must catch it.
      mesh.position.x += 3;
      mesh.updateMatrixWorld();
      assert.ok(error(expected.moon, project(mesh, set.camera, w, h)) > 2);
      console.log('PASS', w, h, 'take draws', calls);
    }
  }
  const ghost = set.layers.get('ghost');
  assert.ok(ghost.visible && ghost.material.transparent && ghost.material.emissiveIntensity > 0);
  console.log('PASS', w, h, '10 matrix samples, max CSS px', { moonError, ringError });
  const still = { g: samples[1], title: false, reduced: true };
  assert.equal(wind(still.g.set, still.g.t), 0);
  assert.notEqual(wind(still.g.set, still.g.t + 18), 0);
  paintMoon(frame, still, 1);
  const before = set.lamp.position.clone(),
    eye = set.camera.position.clone();
  const fold = set.layers.get('linen').geometry.attributes.position.array.slice();
  const moonMesh = set.layers.get('moon');
  const outside = project(moonMesh, set.wick, w, h);
  paintMoon(frame, still, 9);
  assert.deepEqual(set.lamp.position, before);
  assert.deepEqual(set.camera.position, eye);
  assert.deepEqual(set.layers.get('linen').geometry.attributes.position.array, fold);
  paintMoon(frame, { ...still, g: samples[0] }, 9);
  assert.ok(
    error(outside, project(moonMesh, set.wick, w, h)) > 0.01,
    'forecast shifts the shadow before wind'
  );
  assert.notEqual(before.x, set.lamp.position.x);
  paintMoon(frame, { ...still, reduced: false, g: { ...samples[4], pupils: true } }, 4);
  assert.notDeepEqual(set.camera.position, eye);
  assert.notDeepEqual(set.layers.get('linen').geometry.attributes.position.array, fold);
  console.log('PASS', w, h, 'five pupils draws', counter(set));
  const last = moon.create();
  let after = false;
  while (!last.done()) {
    last.step(moon.bots.careful(last));
    const g = last.view();
    if (g.phase === 'drop' && g.t === 57) {
      paintMoon(frame, { g }, 7);
      assert.equal(set.layers.get('moon').visible, false);
      after = true;
    }
  }
  assert.ok(after);
  paintMoon(frame, { g: last.view(), slip: { width: w, top: h * 0.56 } }, 8);
  counter(set);
  let disposed = false;
  moonMesh.material.map.addEventListener('dispose', () => {
    disposed = true;
  });
  set.dispose();
  assert.ok(disposed && set.layers.size === 0);
  A.dispose();
}

{
  const w = 1222,
    h = 883,
    canvas = environment()('stage');
  const set = makeSet(),
    c = canvas.getContext('2d');
  const s = create(),
    scene = { job: 1, heard: {}, thumb: roster.get(1).thumb };
  const frame={set,w,h,c,hud:1};
  const draw = (time=1) =>
    paintHouse(
      frame,
      s,
      replay.view(),
      time,
      { motion: 'full', look: 'c' },
      '',
      0,
      null,
      scene
    );
  draw();
  const layer = (id) => set.layers.get(id);
  const width = layer('linen').scale.x,
    radius = layer('beam').scale.x;
  assert.ok(layer('row0-1').visible);
  assert.equal(layer('take').material.map.isCanvasTexture, true);
  s.gear = { wicks: 4, seats: 5, cloth: 5 };
  draw();
  assert.equal(layer('linen').scale.x,width);
  const size=set.layers.size;
  draw(1.2);
  const half=layer('linen').scale.x;
  draw(1.41);
  assert.equal(set.layers.size,size);
  assert.ok(layer('linen').scale.x > half && half>width && layer('beam').scale.x > radius);
  assert.ok(layer('row3-4').visible && !layer('row0-1').visible);
  assert.ok(layer('bench0').position.z > layer('bench3').position.z);
  console.log('PASS house screen, cone, four full benches, draws', counter(set));
  set.dispose();
}

// Inspect all joints against individual rods, including a moved and
// resized stage. Both cameras must see the same six transforms.
{
  const set = makeSet();
  for (const w of [414, 320]) {
    set.begin(w, 520, 2);
    let group;
    const bars = [];
    for (let i = 0; i < 6; i++) {
      const args = [i * 15, 99, 9, 122 + i, 2 + i, .076];
      bars.push(set.bar('single' + i, ...args));
      group = set.bar('stage0leg' + Math.floor(i / 3) + (1 + i % 3), ...args);
    }
    assert.ok(group.isInstancedMesh && group.count === 6);
    assert.match(group.userData.mask.vertexShader, /instanceMatrix \* local/);
    assert.ok(set.wick.layers.test(group.layers) && set.camera.layers.test(group.layers));
    for (const [i, bar] of bars.entries()) {
      bar.updateMatrix();
      const pose = group.matrix.clone();
      group.getMatrixAt(i, pose);
      assert.deepEqual(pose.elements, bar.matrix.elements.map(Math.fround));
    }
  }
  set.clear();
  console.log('PASS all six joint transforms in both passes');
}

// Real Three cameras, materials and geometry, with a draw submission spy.
// The spy does not create a WebGL context or compile a shader.
function spy() {
  const seen = new Set(),
    checked = new WeakSet();
  let scene,
    draws = 0,
    lost = false,
    disposed = 0;
  return {
    debug: {},
    info: {
      reset() {
        draws = 0;
      },
    },
    setSize(w, h) {
      this.width = w;
      this.height = h;
    },
    setRenderTarget() {},
    getContext() {
      return { isContextLost: () => lost };
    },
    forceContextLoss() {
      lost = true;
    },
    render(s, camera) {
      scene = s;
      s.updateMatrixWorld(true);
      for (const m of s.children) {
        if (!m.isMesh || !m.visible || !camera.layers.test(m.layers)) continue;
        draws++;
        seen.add(m.name);
        assert.ok(m.matrixWorld.elements.every(Number.isFinite), m.name);
        const a = m.geometry.attributes.position.array;
        if (!checked.has(m.geometry) || m.name === 'linen') {
          assert.ok(a.every(Number.isFinite), m.name);
          checked.add(m.geometry);
        }
        if (m.material.isMeshLambertMaterial && !checked.has(m.material)) {
          const s = { ...ShaderLib.lambert, uniforms: {} };
          m.material.onBeforeCompile(s);
          if (m.name === 'linen') {
            assert.match(s.vertexShader, /lightClip = fromFlame/);
            assert.match(s.fragmentShader, /texture2D\(occlusion/);
          }
          if (m.name === 'moon') assert.match(s.fragmentShader, /vec4 lip/);
          checked.add(m.material);
        }
      }
      maximum = Math.max(maximum, draws);
    },
    dispose() {
      disposed++;
    },
    get disposed() {
      return disposed;
    },
    get scene() {
      return scene;
    },
    get draws() {
      return draws;
    },
    seen,
  };
}

const lateMeshes = new Set();
for (const job of roster.values()) {
  const engine = spy(),
    canvas = environment()('stage');
  Object.assign(canvas, { clientWidth: 414, clientHeight: 725 });
  const notes = [],
    flat = [];
  const sounds = (arr) =>
    new Proxy(
      {},
      {
        get:
          (_, key) =>
          (...args) =>
            arr.push([key, ...args]),
      }
    );
  const view = job.mountC(canvas, { sound: sounds(notes) }, () => engine);
  const compare = job.mount(document.createElement('canvas'), { look: 'a', sound: sounds(flat) });
  let max = 0,
    saved, stock;
  for (const mode of ['learn', 'take', 'production', 'trick', 'replay']) {
    const sim =
      mode === 'replay'
        ? job.replay(saved, job.sets(12, 10))
        : job.create({ mode, seed: 12, set: job.sets(12, 1) });
    for (let tick = 0; tick < 19000 && !sim.done(); tick++) {
      const g = sim.view();
      if (tick % 31 === 0 || (g.signal && g.signal.tick === g.tickCount && tick % 7 === 0)) {
        assert.equal(view.draw(g, tick / 60), true);
        const meshes = engine.scene.children.filter(m => m.isMesh);
        stock ??= new Map(meshes.map(m => [m.name, [m.geometry, m.material.map]]));
        for (const m of meshes) {
          const pair = stock.get(m.name);
          if (!pair || pair[0] !== m.geometry || pair[1] !== m.material.map)
            lateMeshes.add(job.meta.id + '/' + m.name);
        }
        compare.draw(g, tick / 60);
        max = Math.max(max, engine.draws);
      }
      sim.step(mode === 'replay' ? {} : job.bots.careful(sim));
    }
    assert.ok(sim.done(), job.meta.id + ' ' + mode);
    if (mode === 'take') {
      assert.ok(sim.result().passed);
      saved = sim.result().take;
    }
  }
  const [actor, light, subject] = ({
    street: ['runner', 'keeper0', 'fox0head'],
    answer: ['wing', 'left', 'moon'],
    towns: ['wing', 'stage0rod', 'stage0moon'],
    night: ['grip', 'head', 'moon'],
  })[job.meta.id] ?? ['wing', 'flame', 'moon'];
  if (job.meta.id !== 'moon') {
    assert.ok(engine.seen.has(actor) && notes.length > 0, job.meta.id);
    assert.deepEqual(notes, flat);
  }
  assert.ok(engine.seen.has(light) && engine.seen.has(subject), [...engine.seen]);
  assert.ok(max > 0);
  console.log('PASS', job.meta.id, 'five modes, peak sampled draws', max);
  compare.dispose();
  view.dispose();
  assert.equal(engine.disposed, 1);
}

// Reuse a mount across the five target shapes. The camera, offscreen
// texture, and overlay all need new dimensions after a rotation.
{
  const canvas = environment()('stage'), engine = spy();
  const view = roster.get(1).mountC(canvas, { motion: 'reduced' }, () => engine);
  for (const [w, h] of [[1280, 720], [320, 568], [390, 844], [1222, 883], [414, 725]]) {
    Object.assign(canvas, { clientWidth: w, clientHeight: h });
    view.resize();
    const g = samples[1];
    assert.equal(view.draw(g, 0), true);
    const linen = engine.scene.getObjectByName('linen');
    assert.equal(linen.material.map.image.width, w);
    assert.equal(linen.material.map.image.height, h);
    assert.equal(engine.width, w);
    const map = linen.material.map;
    view.resize();
    assert.equal(view.draw(g, 9), true);
    assert.equal(engine.scene.getObjectByName('linen').material.map, map);
  }
  view.dispose();
  view.dispose();
  assert.equal(engine.disposed, 1);
  console.log('PASS five resizes, reduced motion, map reuse, idempotent disposal');
}

{
  const prior = globalThis.matchMedia;
  globalThis.matchMedia = () => ({ matches: true });
  assert.ok(reducedPower());
  globalThis.matchMedia = prior;
  const slow = frameBudget();
  for (let k = 0; k <= 135; k++) assert.equal(slow.sample(k * 40, true), Math.floor(k / 45));
  const fast = frameBudget();
  for (let i = 0; i <= 90; i++) assert.equal(fast.sample(i * 1000 / 120, true), 0);
  for (let i = 1; i <= 90; i++) assert.equal(fast.sample(750 + i * 13, true), Math.floor(i / 45));
  const good = frameBudget();
  for (let k = 0; k <= 180; k++) assert.equal(good.sample(k * 16 + (k > 22 ? 10000 : 0), false), 0);
  const canvas = environment()('stage'),
    engine = spy();
  window.devicePixelRatio = 3;
  let now = 0;
  const old = globalThis.performance;
  globalThis.performance = { now: () => now };
  const view = lightView(
    canvas,
    ({ set, w, h }) => set.begin(w, h, 0),
    () => engine
  );
  assert.equal(engine.width, 640);
  const widths = new Set();
  for (let k = 0; k <= 135; k++) {
    now = 40 * k;
    assert.equal(view.draw(), k < 135);
    widths.add(engine.width);
  }
  assert.equal(widths.size, 3);
  view.dispose();
  globalThis.performance = old;
  console.log('PASS reduced power, DPR cap, three measured tiers, slowest fallback, pause gap');
}

{
  const defaults = await page(320, 568);
  const choices = defaults.get('choices').children[0].children.slice(2);
  assert.deepEqual(
    choices.map((b) => b.textContent),
    [W.c, W.a, W.b]
  );
  assert.equal(choices[0].className, 'on');
  assert.equal(defaults.get('stage').children[0].dataset.look, 'a');
  assert.ok(!defaults.get('fallback').hidden);
  assert.equal(defaults.store.has('fox:set:look'), false);
  assert.equal(defaults.get('version').textContent, W.build('0.35.0'));
  choices[1].fire('click');
  assert.equal(defaults.store.get('fox:set:look'), 'a');
  assert.ok(defaults.get('fallback').hidden);
  defaults.get('choices').children[0].children[4].fire('click');
  assert.equal(defaults.store.get('fox:set:look'), 'b');
  assert.ok(!defaults.get('fallback').hidden);
  const job = roster.get(1);
  try {
    const original = { ...job, mountC: undefined };
    const mountLooks = [];
    roster.set(1, {
      ...original,
      mount(canvas, config) {
        mountLooks.push(config.look);
        return job.mount(canvas, config);
      },
    });
    const guest = await page(414, 725, null, '?look=c');
    assert.deepEqual(mountLooks, ['a']);
    assert.equal(guest.store.get('fox:set:look'), 'c');
    for (const fault of ['event', 'lost', 'shader', 'throw']) {
      const engine = spy();
      roster.set(1, {
        ...job,
        mount(canvas, config) {
          return config.look === 'c' ? job.mountC(canvas, config, () => engine) : job.mount(canvas, config);
        },
      });
      const p = await page(414, 725, null, '?look=c');
      const canvas = p.get('stage').children[0];
      assert.equal(canvas.dataset.look, 'c');
      through(p); p.click('begin'); through(p);
      p.event('down', 220);
      p.frames(52);
      if (fault === 'event') canvas.fire('webglcontextlost');
      if (fault === 'lost') engine.forceContextLoss();
      if (fault === 'shader') engine.debug.onShaderError();
      if (fault === 'throw')
        engine.render = () => {
          throw Error('draw failure');
        };
      p.frame();
      p.event('move', 211);
      p.frames(5);
      p.event('cancel', 211);
      assert.equal(p.state().scene.t, 58);
      assert.equal(p.get('stage').children[0].dataset.look, 'a');
      assert.notEqual(p.get('stage').children[0], canvas);
      assert.equal(engine.disposed, 1);
      assert.equal(p.store.get('fox:set:look'), 'c');
    }
  } finally {
    roster.set(1, job);
  }
}
assert.ok(maximum <= 80, 'draw budget');
console.log('PASS host fallback during hold, retained selection, unsupported job, max draws', maximum);

// Submit three representative frames through r187 itself. WebGL commands
// are counted, not executed. Link status and empty reflection are stubs.
function commandCheck() {
  const w = 1222,
    h = 883,
    canvas = environment()('stage');
  Object.assign(canvas, { width: w, height: h, clientWidth: w, clientHeight: h });
  const codes = { TRIANGLES: 4, LINES: 1, POINTS: 0 };
  const shaders = [];
  let code = 80000,
    draws = 0;
  const context = new Proxy(
    {
      canvas,
      drawingBufferWidth: w,
      drawingBufferHeight: h,
      getContextAttributes: () => ({ alpha: false, antialias: true, depth: true }),
      getExtension: () => null,
      getSupportedExtensions: () => [],
      getParameter(k) {
        if (k === context.VERSION) return 'WebGL 2.0';
        if (k === context.SHADING_LANGUAGE_VERSION) return 'WebGL GLSL ES 3.00';
        if ([context.VIEWPORT, context.SCISSOR_BOX].includes(k)) return new Int32Array([0, 0, w, h]);
        if (k === context.MAX_VIEWPORT_DIMS) return new Int32Array([8192, 8192]);
        if ([context.MAX_TEXTURE_SIZE, context.MAX_CUBE_MAP_TEXTURE_SIZE].includes(k)) return 8192;
        return k === context.MAX_SAMPLES ? 4 : 16;
      },
      getShaderPrecisionFormat: () => ({ precision: 23, rangeMin: 127, rangeMax: 127 }),
      getProgramInfoLog: () => '',
      getShaderInfoLog: () => '',
      getShaderParameter: () => true,
      getProgramParameter: (_, k) =>
        [context.ACTIVE_UNIFORMS, context.ACTIVE_ATTRIBUTES].includes(k) ? 0 : true,
      checkFramebufferStatus: () => context.FRAMEBUFFER_COMPLETE,
      shaderSource(_, source) {
        shaders.push(source);
      },
      drawElements() {
        draws++;
      },
      drawArrays() {
        draws++;
      },
    },
    {
      get(o, k, receiver) {
        if (k in o || typeof k !== 'string') return Reflect.get(o, k, receiver);
        if (/^[A-Z][A-Z_0-9]+$/.test(k)) return (codes[k] ??= code++);
        return /^create[A-Z]/.test(k) ? () => ({}) : () => {};
      },
    }
  );
  const renderer = new WebGLRenderer({ canvas, context, antialias: true, alpha: false });
  renderer.info.autoReset = false;
  renderer.setSize(w, h, false);
  const set = makeSet(),
    c = canvas.getContext('2d');
  try {
    for (const mode of ['learn', 'take', 'production']) {
      const title = mode === 'learn',
        sim = moon.create({ mode, seed: 12 });
      if (!title) walk(sim, moon.bots.careful, 90);
      const g = { ...sim.view(), pupils: mode === 'production' };
      draws = 0;
      renderer.info.reset();
      paintMoon({ set, c, w, h, hud: 1, now: 1600 }, { g, title, reduced: false }, 1.5);
      set.render(renderer, 1);
      assert.equal(renderer.info.render.calls, draws);
      assert.ok(draws > 0 && draws <= 80);
      assert.equal(draws, counter(set));
      console.log('PASS r187 draw commands', title ? 'title' : mode, draws);
    }
    const sources = shaders.join('\n');
    assert.match(sources, /#define SHEET 1/);
    assert.match(sources, /lightClip = fromFlame/);
    assert.match(sources, /float shade = texture2D\(occlusion/);
    assert.match(sources, /uniform PointLight pointLights\[ 1 \]/);
    assert.match(sources, /float heat = clamp/);
    assert.doesNotMatch(sources, /#include </);
  } finally {
    set.dispose();
    renderer.dispose();
  }
}
const oldSelf = globalThis.self;
try {
  globalThis.self = { requestAnimationFrame() {}, cancelAnimationFrame() {} };
  commandCheck();
} finally {
  if (oldSelf === undefined) delete globalThis.self;
  else globalThis.self = oldSelf;
}

assert.deepEqual([...lateMeshes], [], 'no new maps or geometry across all five modes');

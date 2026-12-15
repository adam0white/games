// Isolated process. Keep Three's real transforms, meshes and canvas maps.
// Swap only WebGL submission. No GPU, lab transport, layout or real disk.
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import assert from 'node:assert/strict';
import { performance as clock } from 'node:perf_hooks';
import * as moon from './jobs/moon/rules.js';
import { radius } from './jobs/moon/theatre.js';
import { page } from './harness.mjs';
import { create, act, step } from './sim.js';

const maps = new Map(), geos = new Set();
let calls = 0, uploads = 0, current, previousX, motion = 0;
globalThis.engineDouble = () => ({
  debug: {}, info: { reset() {} }, getContext: () => ({ isContextLost: () => false }),
  setSize() {}, setRenderTarget() {}, dispose() {}, forceContextLoss() {},
  render(s, camera) {
    s.updateMatrixWorld(true);
    calls++;
    if (current && camera.layers.mask === 1) {
      if (camera.position.x !== previousX) motion++;
      previousX = camera.position.x;
    }
    for (const m of s.children) {
      if (!m.isMesh) continue;
      geos.add(m.geometry);
      const map = m.material.map;
      if (map) {
        if (maps.has(map) && maps.get(map) !== map.version) uploads++;
        maps.set(map, map.version);
      }
    }
  }
});
registerHooks({
  load(url, context, next) {
    const module = next(url, context);
    if (!url.endsWith('/fox/cast/light3d.js')) return module;
    return { ...module, source: module.source.toString().replace('createRenderer = webgl', 'createRenderer = globalThis.engineDouble') };
  }
});
function fixture(house) {
  const raw = JSON.parse(gunzipSync(readFileSync(new URL('./page-040.json.gz', import.meta.url))));
  const { run } = raw, s = create(12);
  for (const t of run.company.jobs[0].takes) {
    assert.ok(act(s, { job: 1, parts: t.parts, style: t.style }));
    assert.ok(act(s, { type: 'assign', job: 1, id: t.id }));
  }
  step(s, 65);
  act(s, { type: 'reveal', job: 1 });
  Object.assign(run, { company: s, roles: {}, copied: [1], assignments: [], unlocked: ['knock','copy','counter'] });
  // The embedded scene predates resumable shows, even with a fresh economy.
  if (!house) s.version='0.36.1';
  if (house) { step(s,86400);assert.ok(act(s,{type:'encore'}));run.played = 2; run.unlocked.push('bird','thread'); run.screen = 'house'; raw.scene = null; }
  raw.at = Date.now();
  return JSON.stringify(raw);
}
const stringify = JSON.stringify;
let longest = 0;
for (const house of [false, true]) {
  const raw = fixture(house);
  const p = await page(414, 774, raw, '?look=c&debug=1');
  const marks = new Map(), counts = new Map();
  Object.assign(performance, {
    mark: label => marks.set(label, clock.now()),
    measure(label) {
      assert.ok(marks.has(label), label);
      counts.set(label, (counts.get(label) || 0) + 1);
    },
    clearMarks: label => marks.delete(label), clearMeasures() {}
  });
  window.devicePixelRatio = 2.5;
  p.click('begin');
  if (!house) {
    assert.ok(!p.get('house').hidden, 'reload settles the old show');
    p.click('perform');
  }
  window.fire('resize');
  p.frame();
  assert.equal(p.get(house?'film':'stage').children[0].dataset.look, 'c');
  const { scene: checkpoint } = p.state();
  const sim = house ? null : moon.create({ ...checkpoint, checkpoint });
  let held = false, anchor = 0;
  const create = document.createElement, write = localStorage.setItem;
  const samples = [], saves = [], sizes = [];
  let writes = 0, canvases = 0, serial = 0, maxWrites = 0, maxBytes = 0;
  const oldMaps = maps.size, oldGeo = geos.size, start = calls, prior = uploads;
  document.createElement = name => {
    if (name === 'canvas' && current) canvases++;
    return create(name);
  };
  localStorage.setItem = (k,v) => {
    if (current) current.writes++;
    if (k === p.key) sizes.push(v.length);
    write(k,v);
  };
  JSON.stringify = (...args) => {
    const before = clock.now(), value = stringify(...args);
    if (current) current.bytes += value?.length ?? 0;
    if (value?.length > 4096) { saves.push(clock.now() - before); serial += value.length; }
    return value;
  };
  counts.clear();
  motion = 0;
  for (let i = 0; i < 7200; i++) {
    current = { writes: 0, bytes: 0 };
    if (sim && i % 2 === 0 && (sim.view().phase!=='ready' || p.get('stage').dataset.hold==='ready')) {
      const hand = sim.view().phase === 'drop' ? { down:false } : moon.bots.careful(sim);
      if (!held && hand.down) anchor = sim.view().path.at(-1)?.[2] ?? 0;
      if (hand.down || held) p.event(!held ? 'down' : hand.down ? 'move' : 'up',
        207 + ((hand.x - .5) * 10 - anchor) * radius(414,774));
      held = hand.down;
      sim.step(hand);
    }
    const before = clock.now();
    p.frame(.5, false);
    samples.push(clock.now() - before);
    writes += current.writes;
    maxWrites = Math.max(maxWrites, current.writes);
    maxBytes = Math.max(maxBytes, current.bytes);
    current = null;
    p.idle?.();
  }
  JSON.stringify = stringify;
  if (sim) assert.ok(p.state().scene.index >= 2, 'page completes two passages');
  const stats = values => {
    values.sort((a,b) => a-b);
    return [.5, .95, 1].map(q => (values[Math.ceil(q * values.length)-1] || 0).toFixed(3)).join('/');
  };
  const created = canvases + (maps.size - oldMaps) + (geos.size - oldGeo);
  console.log(house ? 'House' : 'Production', { frames: 7200, writes, maxWrites, maxBytes,
    runChars: stats(sizes), totalSerialized: serial, created, uploads: uploads - prior, passes: calls-start,
    'frame ms p50/p95/max': stats(samples), 'JSON >4K ms p50/p95/max': stats(saves) });
  assert.ok(calls-start >= 14400, 'both passes at 120 Hz');
  assert.equal(motion, 7200, 'fresh camera transform even between scored ticks');
  if(house)assert.ok(sizes.length>=10 && sizes.length<=12,'one idle save per five seconds');
  else assert.equal(sizes.length,0,'no idle writes in a take');
  assert.equal(counts.get('fox:frame'), 7200);
  assert.equal(counts.get('fox:save')??0, sizes.length);
  assert.ok(!counts.has('fox:shadow-resize'));
  if (house) {
    assert.equal(counts.get('fox:film'), 3600);
    assert.ok(!counts.has('fox:thumbs'),'no hidden thumbnail animation');
    assert.ok(uploads-prior<=3601,'no duplicate film uploads');
    p.goPage('parts');p.press('partTitle');
    assert.equal(p.get('rigs').children.length,9);p.frame();
    counts.clear();
    const menuUploads=uploads,menuCalls=calls;
    p.frames(3600);
    assert.equal(uploads,menuUploads);
    assert.equal(calls,menuCalls,'no draws under the chooser');
    p.press('partTitle');
    p.click('settings');
    const covered=calls, work=p.state().run.company.work;
    p.frames(120);
    assert.equal(calls,covered,'no draws under settings');
    assert.ok(p.state().run.company.work>work+1.7,'company advances with settings open');
    p.press('back');p.frame();
    assert.ok(calls>covered,'stage resumes');
    const shown=calls,stored=sizes.length;
    document.hidden=true;
    document.fire('visibilitychange');p.leave();p.frames(90);
    assert.equal(calls,shown,'no draws while hidden');
    assert.equal(sizes.length,stored+1,'one write on hide plus pagehide');
    assert.ok(!counts.has('fox:thumbs'),'the menu uses static portraits');
  } else assert.ok(!counts.has('fox:thumbs'));
  assert.equal(marks.size, 0);
  longest = Math.max(longest, maxWrites, maxBytes > 1024 ? maxBytes : 0, created);
}
assert.equal(longest, 0, 'no frame writes, JSON >1 KiB, canvas, map or geometry creation, or duplicate film uploads');
console.log('PASS two minutes of Look C page frames');

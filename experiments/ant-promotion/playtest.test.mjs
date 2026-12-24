import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createContext, runInContext } from 'node:vm';
import { stick } from '../kit/stick.js';
import * as MW from './meadow.js';
import { ANT, FORMS, HIDE_S } from './sim.js';
import { skillFor } from './skills.js';
import { COVER } from './cover.js';

const read = name => readFileSync(new URL(name, import.meta.url), 'utf8');
const page = read('./index.html');
function section(source, from, to) {
  const start = source.indexOf(from), end = source.indexOf(to, start + 1);
  assert.ok(start >= 0 && end > start, `missing section ${from}`);
  return source.slice(start, end);
}

function harness(search = '', webdriver = false, writes = new Map()) {
  const window = new EventTarget(), cv = new EventTarget(), elements = new Map(), starts = [];
  const $ = id => {
    if (!elements.has(id)) elements.set(id, Object.assign(new EventTarget(), { style: {} }));
    return elements.get(id);
  };
  const send = (target, type, fields) => target.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), fields));
  let real = 100, callbacks = [], steps = 0;
  const noop = () => {};
  const sandbox = createContext({
    $, cv, stick, MW, COVER, HIDE_S, skillFor, location: { search }, navigator: { webdriver }, URLSearchParams,
    performance: { now: () => real }, requestAnimationFrame: fn => callbacks.push(fn),
    readJson: (key, fallback = null) => writes.has(key) ? JSON.parse(writes.get(key)) : fallback,
    writeJson: (key, data) => { writes.set(key, JSON.stringify(data)); return true; },
    lab: () => ({ start: info => starts.push({ ...info }), event: noop, notice: noop, toggle: noop }),
    document: { addEventListener: noop, getElementById: $ }, addEventListener: window.addEventListener.bind(window),
    hubLink: noop, siteMark: noop, hint: () => ({ done: () => writes.set('hint', '1'), dispose: noop }), t: key => key, lang: () => 'en',
    matchMedia: () => ({ matches: true }), W: 1200, H: 800,
    KEY: 'save', COVER_KEY: 'cover', save: { look: 1, xp: 1, seen: ['Ant'] }, ownLook: 1, keepNem: noop,
    loadedSave: JSON.parse(writes.get('save') ?? '{}'),
    mode: 'play', s: { player: { xp: 1, stack: [ANT] }, mobs: [], events: [] }, level: () => 1, me: () => ({ name: 'Ant' }),
    show: name => { sandbox.mode = name; }, say: noop, portrait: noop, draw: noop, isLiving: () => false,
    step: s => { s.tick = ++steps; s.events = [{ t: 'coverTeach' }]; }, powerButton: noop,
    practice: null, dying: 0, last: 0, acc: 0, floats: [], bits: [], flash: 0, glow: 0, beam: 0, shake: 0,
    pendingOffer: false, sayTimer: 0, bubble: null, work: [], hideWas: false, keys: new Set(), wantPower: false,
  });
  const run = code => runInContext(code, sandbox);
  run(read('../kit/pause.js').replaceAll('export ', ''));
  const meadow = read('./meadow-page.js').replace(/^(?:import |export \{).*\n/gm, '').replace('export function', 'function');
  run(`{
    ${meadow}
    globalThis.meadowPage = meadowPage;
  }`);
  run(section(page, 'const rec = lab(', '\nfunction skins()'));
  run(section(page, 'const progressKeys =', '\nlet arrowTo'));
  run(section(page, '// ---------- input:', '// The power button'));
  run(section(page, 'function input() {', '// ---------- drawing'));
  run(section(page, 'function frame(now)', '// ---------- language:'));
  run(section(page, "addEventListener('pagehide',", 'if (agentRun()) window.__ant'));
  return {
    run, starts, writes, get steps() { return steps; },
    close() { send(window, 'pagehide'); },
    tick(ms) { real += ms; const frame = callbacks.shift(); frame(real); },
    start() { send($('continue'), 'click'); run('requestAnimationFrame(frame)'); },
    point(type, x, y, fields = {}) { send(cv, type, { clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse', button: 0, ...fields }); },
    key(type, key, repeat = false, shiftKey = false) { send(window, type, { key, repeat, shiftKey }); },
    input: () => ({ ...run('input()') }),
  };
}

test('the green arrow uses the projected food position in 3D and world distance for the nearest meal', () => {
  const p = { x: 0, y: 0 }, food = { id: 1, x: 49, y: 30 };
  const ctx = createContext({
    W: 100, H: 100, zoom: 1, s: { mobs: [food, { id: 2, x: 90, y: 0 }] },
    me: () => ({ power: 2 }), powerOf: () => 1, save: {}, pad: {}, bubble: null, beam: 0, flash: 0, glow: 0,
    edgeArrow: angle => { ctx.angle = angle; },
  });
  runInContext(section(page, 'function foodOff(', '// A promotion: a column'), ctx);
  const draw = (at, w) => { ctx.overlay([], p, { at, me: { x: 50, y: 50, w } }); return ctx.arrowTo; };
  assert.equal(draw((x, y) => [50 + x, 50 + y]), null);
  assert.equal(draw((x, y) => [50 + x * 1.2, 50 + y, 1], 1), 1, 'inside flat bounds but outside the near edge');
  assert.ok(Math.abs(ctx.angle - Math.atan2(30, 49 * 1.2)) < 1e-9);
  food.x = 55; food.y = -40;
  assert.equal(draw((x, y) => [50 + x * .8, 50 + y, 1], 1), null, 'visible beyond the flat edge');
  assert.equal(draw(() => [25, 25, -1], 1), 1, 'behind the camera');
});

test('the green arrow checks visibility first and takes one angle for 64 successively nearer meals', () => {
  const mobs = Array.from({ length: 64 }, (_, id) => ({ id, x: 200 - id, y: 0 }));
  const p = { x: 0, y: 0 };
  for (const w of [undefined, 1]) {
    let angles = 0, distances = 0;
    const math = Object.create(Math);
    math.atan2 = (...args) => { angles++; return Math.atan2(...args); };
    math.hypot = (...args) => { distances++; return Math.hypot(...args); };
    const ctx = createContext({ Math: math, W: 100, H: 100, zoom: 1, s: { mobs }, me: () => ({ power: 2 }), powerOf: () => 1 });
    runInContext(section(page, 'function foodOff(', 'function overlay('), ctx);
    const buffers = new Set();
    const view = { me: { x: 50, y: 50, w }, at(x, y, out = []) {
      buffers.add(out); out[0] = 50 + x; out[1] = 50 + y; out[2] = 1; return out;
    } };
    assert.equal(ctx.foodOff(p, view).id, 63);
    assert.equal(angles, 1);
    assert.equal(buffers.size, w ? 1 : 0);
    ctx.s.mobs = [p]; distances = 0;
    assert.equal(ctx.foodOff(p, view), null);
    assert.equal(distances, 0);
    assert.equal(angles, 1);
  }
});

test('a paused tab closing last keeps the other climb and its next save', () => {
  const a = harness(), b = harness('', false, a.writes);
  a.run("mode = 'paused'");
  const next = FORMS.find(f => f.level === 2).id;
  b.run(`s.player.stack.push(${next}); save.stack = s.player.stack.slice(); save.xp = 0; store();`);
  a.run('store({ sound: false })');
  b.run('s.player.xp = 2');
  b.close();
  a.close();
  const saved = harness('', false, a.writes).run('loadedSave');
  assert.deepEqual(saved.stack, [ANT, next]);
  assert.equal(saved.xp, 2);
  assert.equal(saved.sound, false);
});

test('both tabs contribute their completed runs to the meadow on close', () => {
  const a = harness(), b = harness('', false, a.writes);
  for (const tab of [a, b]) tab.run('mp.tally.time = MW.MIN_RUN');
  b.close();
  a.close();
  assert.equal(JSON.parse(a.writes.get(MW.MEADOW_KEY)).runs, 2);
});

test('a failed write keeps local progress for the next save attempt', () => {
  const a = harness();
  a.run('mp.tally.time = MW.MIN_RUN; mp.end("menu"); const write = writeJson; writeJson = () => false;');
  a.run('mp.tally.time = MW.MIN_RUN; mp.end("menu"); save.xp = 4; store()');
  a.run('writeJson = write; mp.tally.time = MW.MIN_RUN; s.player.xp = 5');
  a.close();
  assert.equal(JSON.parse(a.writes.get('save')).xp, 5);
  assert.equal(JSON.parse(a.writes.get(MW.MEADOW_KEY)).runs, 3);
});

test('a skill and a hide that were still filling are not ready early after leaving', () => {
  const a = harness(), bear = FORMS.find(f => f.name === 'Bear').id;
  const back = (tab, form, ago) => {
    tab.run(`me = () => (FORM); s = { t: 0, player: { stack: [${form}], cd: 0, hideAt: 0 } }`.replace('FORM', JSON.stringify(FORMS[form])));
    if (ago) { const r = JSON.parse(a.writes.get('ant-promotion:rest')); r.at -= ago * 1000; a.writes.set('ant-promotion:rest', JSON.stringify(r)); }
    tab.run('takeRest()'); return { ...tab.run('({ cd: s.player.cd, hide: s.player.hideAt })') };
  };
  a.run(`s.t = 100; s.player.stack = [${bear}]; s.player.cd = 15.48; s.player.hideAt = 120; keepRest()`);
  let r = back(a, bear, 0); assert.ok(r.cd > 15 && r.cd <= 15.48 && r.hide > 19 && r.hide <= 20, JSON.stringify(r));
  r = back(a, bear, 10); assert.ok(r.cd > 5 && r.cd < 5.5 && r.hide > 9 && r.hide <= 10, 'it goes on filling while you are away');
  assert.deepEqual(back(a, ANT, 0), { cd: 0, hide: 0 }, 'another animal starts ready');
  assert.deepEqual(back(a, bear, 60), { cd: 0, hide: 0 });
});

test('Shift with the keys creeps, in every direction, and a key alone runs', () => {
  const a = harness(), size = () => { const { x, y } = a.input(); return Math.hypot(x, y); };
  a.key('keydown', 'Shift', false, true); a.key('keydown', 'D', false, true); assert.ok(Math.abs(size() - COVER.creep) < 1e-9);
  a.key('keydown', 'W', false, true); assert.ok(Math.abs(size() - COVER.creep) < 1e-9);
  a.key('keyup', 'Shift'); assert.ok(size() > 1);
});

test('returning to the same progress in a newer climb still invalidates the old tab', () => {
  const disk = new Map([['save', JSON.stringify({ stack: [ANT], xp: 0, seen: [ANT] })]]);
  const a = harness('', false, disk), b = harness('', false, disk);
  b.run('Object.assign(save, loadedSave); save.xp = 3; store(); save.xp = 0; store()');
  a.close();
  assert.equal(JSON.parse(disk.get('save')).xp, 0);
});

test('Ant Promotion scales both game time sources and marks the life record only with both switches', () => {
  for (const [query, pace, driven] of [
    ['?labRunSource=agent&labPace=0.5', 0.5],
    ['?labPace=0.5', 1], ['?labPace=0.5', 1, true], ['?labRunSource=agent', 1],
    ['?labRunSource=agent&labPace=0.01', 1], ['', 1],
  ]) {
    const h = harness(query, driven);
    const before = h.run('performance.now()');
    h.start(); h.tick(20);
    for (let i = 0; i < 10; i++) h.tick(20);
    assert.equal(h.run('performance.now()') - before, 220 * pace, query);
    assert.equal(h.starts[0].labPace, pace < 1 ? pace : undefined, query);
    assert.equal(h.steps, pace === 0.5 ? 6 : 12, query);
  }
});

test('a slowed life cannot persist a promotion, cover lesson, steering hint or meadow run', () => {
  for (const slowed of [true, false]) {
    const h = harness(slowed ? '?labRunSource=agent&labPace=0.5' : '?labPace=0.5');
    h.start(); h.key('keydown', 'ArrowRight'); h.tick(50); h.tick(50);
    h.run(`save.stack = [0, 1]; save.seen.push(1); store(); mp.tally.time = MW.MIN_RUN; mp.end('leave');`);
    assert.deepEqual([...h.writes.keys()].sort(), slowed ? [] : ['cover', 'hint', MW.MEADOW_KEY, 'save'].sort());
  }
});

test('saving a preference from a slowed page keeps the stored animal and book', () => {
  const h = harness('?labRunSource=agent&labPace=0.5');
  const original = { stack: [ANT], seen: [ANT], xp: 9 };
  h.writes.set('save', JSON.stringify(original));
  h.run('save.stack = [3, 4]; save.seen = [3, 4]; save.xp = 0; store({ sound: false }); store();');
  assert.deepEqual(JSON.parse(h.writes.get('save')), { look: 1, ...original, sound: false });
});

test('a desktop press steers immediately, movement reclaims steering, and release stops it', () => {
  const h = harness();
  h.point('pointermove', 850, 400);
  assert.deepEqual(h.input(), { x: 0, y: 0 });
  h.point('pointerdown', 850, 400);
  assert.deepEqual(h.input(), { x: 1, y: 0 });
  h.key('keydown', 'ArrowLeft');
  assert.deepEqual(h.input(), { x: -1, y: 0 });
  h.point('pointermove', 600, 150);
  h.key('keydown', 'ArrowLeft', true);
  assert.deepEqual(h.input(), { x: 0, y: -1 });
  h.point('pointerup', 600, 150);
  assert.deepEqual(h.input(), { x: 0, y: 0 });
  h.key('keyup', 'ArrowLeft'); h.key('keydown', 'd');
  assert.deepEqual(h.input(), { x: 1, y: 0 });
  h.key('keyup', 'd');
  h.point('pointerdown', 850, 400, { button: 2 });
  assert.deepEqual(h.input(), { x: 0, y: 0 });
  h.point('pointerdown', 850, 400); h.point('lostpointercapture', 850, 400);
  assert.deepEqual(h.input(), { x: 0, y: 0 });
  h.run("mode = 'menu'"); h.point('pointerdown', 850, 400);
  assert.deepEqual(h.input(), { x: 0, y: 0 });
});

test('touch still uses the floating stick, keeps its first finger, and drops on cancellation', () => {
  const h = harness(), finger = { pointerType: 'touch' };
  h.point('pointerdown', 200, 300, finger);
  assert.deepEqual(h.input(), { x: 0, y: 0 });
  h.point('pointerdown', 800, 300, { ...finger, pointerId: 2 });
  h.point('pointermove', 255, 300, finger);
  assert.deepEqual(h.input(), { x: 1, y: 0 });
  h.point('pointercancel', 255, 300, finger);
  assert.deepEqual(h.input(), { x: 0, y: 0 });
});

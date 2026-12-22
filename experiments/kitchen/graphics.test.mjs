import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createRenderer, createView, LOOK_IDS } from './art.js';
import { openGraphics, reserveRecordingNotice } from './graphics.js';
import { W } from './words.js';

function element() {
  const attributes = new Map(), parts = new Map();
  return {
    dataset: {}, setAttribute: (name, value) => attributes.set(name, value),
    hasAttribute: name => attributes.has(name), showModal: () => attributes.set('open', ''), close: () => attributes.delete('open'),
    focus() {}, append() {}, replaceChildren() {},
    addEventListener(type, handler) { this[type] = handler; },
    querySelector(key) { if (!parts.has(key)) parts.set(key, element()); return parts.get(key); },
  };
}

test('switching styles releases each replaced floor texture', async t => {
  // Build the real Three.js scene with fallback models and no WebGL context.
  const noop = () => {};
  const ctx = { fillRect: noop, strokeRect: noop, beginPath: noop, arc: noop, fill: noop, fillText: noop, strokeText: noop, clearRect: noop };
  const document = { documentElement: { style: { setProperty: noop } }, createElement: () => ({ getContext: () => ctx }) };
  t.mock.method(globalThis, 'fetch', async () => ({ ok: false }));
  for (const [key, value] of Object.entries({ document, devicePixelRatio: 1, addEventListener: noop })) {
    const old = Object.getOwnPropertyDescriptor(globalThis, key);
    t.after(() => { if (old) Object.defineProperty(globalThis, key, old); else delete globalThis[key]; });
    globalThis[key] = value;
  }
  const view = await createView({ clientWidth: 900, clientHeight: 450 }, 'diner', { setPixelRatio: noop, setSize: noop, shadowMap: {} });
  await view.peopleReady;
  const floor = view.world.children.find(m => m.material?.map?.isCanvasTexture && m.rotation.x === -Math.PI / 2);
  let disposed = 0;
  for (let i = 1; i <= 20; i++) {
    const previous = floor.material.map;
    previous.addEventListener('dispose', () => disposed++);
    view.setLook(LOOK_IDS[i % LOOK_IDS.length]);
    assert.ok(floor.material.map.isCanvasTexture);
    assert.notEqual(floor.material.map, previous);
  }
  assert.equal(disposed, 20);
});

function fixture(t) {
  const canvas = element(), dialog = element();
  const oldDocument = globalThis.document;
  globalThis.document = { documentElement: { lang: 'en' }, getElementById: () => dialog, createElement: element };
  const previous = W.lang();
  t.after(() => { W.setLang(previous); globalThis.document = oldDocument; });
  W.setLang('en');
  let pauses = 0, verifies = 0;
  const options = { words: W, pause: () => { pauses++; }, verify: () => { verifies++; }, retext() {} };
  return { canvas, dialog, options, counts: () => [pauses, verifies] };
}

test('a WebGL1-only browser sees standalone help in both languages', t => {
  const { canvas, dialog, options } = fixture(t), attempts = [];
  canvas.getContext = kind => { attempts.push(kind); return kind === 'webgl' ? {} : null; };
  const graphics = openGraphics(canvas, createRenderer, options);
  assert.deepEqual(attempts, ['webgl2']);
  assert.equal(graphics.renderer, null);
  assert.ok(graphics.blocked());
  assert.match(dialog.querySelector('h1').textContent, /3D.*off or unavailable/);
  assert.match(dialog.querySelector('p').textContent, /hardware acceleration.*another browser/);
  dialog.querySelector('[data-lang]').click();
  assert.match(dialog.querySelector('h1').textContent, /3B.*kapalı ya da kullanılamıyor/);
  assert.match(dialog.querySelector('p').textContent, /donanım hızlandırmayı.*başka bir tarayıcı/);
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  assert.doesNotMatch(html, /id="menu" class="[^"]*\bon\b/);
  assert.match(html, /<dialog id="nogl"[\s\S]+?<a href="\/"/);
});

test('failed context creation has its own message', t => {
  const { canvas, dialog, options } = fixture(t);
  t.mock.method(console, 'error', () => {});
  canvas.getContext = () => { throw Error('test context creation failure'); };
  assert.ok(openGraphics(canvas, createRenderer, options).blocked());
  assert.match(dialog.querySelector('h1').textContent, /could not start/);
});

test('loss pauses the existing session and restoration requires acknowledgment', t => {
  const { canvas, dialog, options, counts } = fixture(t), renderer = {};
  const graphics = openGraphics(canvas, () => renderer, options);
  let prevented = false;
  assert.equal(graphics.blocked(), false);
  canvas.webglcontextlost({ preventDefault: () => { prevented = true; } });
  assert.ok(prevented && graphics.blocked());
  assert.deepEqual(counts(), [1, 0]);
  assert.match(dialog.querySelector('h1').textContent, /lost the 3D graphics.*saved/);
  dialog.querySelector('[data-resume]').click();
  assert.ok(graphics.blocked());
  canvas.webglcontextrestored();
  assert.deepEqual(counts(), [1, 1]);
  assert.match(dialog.querySelector('h1').textContent, /graphics are back/);
  assert.ok(graphics.blocked());
  dialog.querySelector('[data-resume]').click();
  assert.equal(graphics.blocked(), false);
  assert.equal(graphics.renderer, renderer);
});

test('the start card reserves space for both collapsed and expanded recording notices', t => {
  let measure, height = 31;
  const oldObserver = globalThis.ResizeObserver;
  globalThis.ResizeObserver = class { constructor(fn) { measure = fn; } observe() {} };
  t.after(() => { globalThis.ResizeObserver = oldObserver; });
  const values = new Map(), menu = { style: { setProperty: (key, value) => values.set(key, value) } };
  reserveRecordingNotice(menu, { getBoundingClientRect: () => ({ height }) });
  assert.equal(values.get('--notice-space'), 'calc(31px + 16px + env(safe-area-inset-bottom))');
  height = 105;
  measure();
  assert.equal(values.get('--notice-space'), 'calc(105px + 16px + env(safe-area-inset-bottom))');
  const css = readFileSync(new URL('./style.css', import.meta.url), 'utf8');
  assert.match(css, /#menu\s*\{[^}]*bottom: var\(--notice-space, 0px\)/);
});

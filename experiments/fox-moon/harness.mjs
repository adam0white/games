import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { HZ, restore, save } from './sim.js';
const source = file => readFileSync(new URL(file, import.meta.url), 'utf8');

// Command spies catch invalid geometry and broken event wiring. They
// neither rasterise a pixel nor emulate WebGL, layout or an audio device.
export let calls = 0;
const drawing = [];
let capture = false;
const observe = name => (...args) => {
  operation(...args);
  if (capture) drawing.push([name, ...args]);
};
export function trace(fn) {
  drawing.length = 0;
  capture = true;
  try { fn(); } finally { capture = false; }
  return drawing.slice();
}
function operation(...args) {
  for (const v of args) if (typeof v === 'number' && !Number.isFinite(v)) assert.fail('Non-finite canvas argument');
  calls++;
}
const gradient = (...args) => { operation(...args); return { addColorStop: operation }; };
const context = new Proxy({
  ...Object.fromEntries(['fillText', 'translate', 'drawImage', 'arc', 'ellipse', 'scale', 'lineTo'].map(k => [k, observe(k)])),
  createLinearGradient: gradient, createRadialGradient: gradient
}, {
  get: (obj, k) => obj[k] ?? operation
});
export class Element extends EventTarget {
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
  set textContent(text) { this.text = text; this.children = []; }
  get textContent() { return this.text; }
  after() {}
  remove() {}
  append(...items) { this.children.push(...items); }
  prepend(...items) { this.children.unshift(...items); }
  replaceChildren(...items) { this.children = items; }
  setAttribute() {}
  blur() {}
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
export function environment() {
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

let serial = 0;
export async function page(g, width = 1222, height = 883, search = '', gl = null) {
  const get = environment(), stage = get('stage');
  const store = new Map(), key = 'fox-moon:run:v1';
  let clock = 1, next;
  stage.clientWidth = width;
  stage.clientHeight = height;
  const create = document.createElement;
  document.createElement = type => Object.assign(create(type), {
    clientWidth: width, clientHeight: height, getContext: name => name === '2d' ? context : gl
  });
  Object.assign(globalThis, {
    PORTAL: 'test-no-recorder', location: { search },
    localStorage: { setItem: (k, v) => store.set(k, v), getItem: k => store.get(k) ?? null },
    matchMedia: () => new Element(), performance: { now: () => clock },
    requestAnimationFrame: f => { next = f; }
  });
  store.set(key, g ? JSON.stringify(save(g)) : '{broken');
  await import('./main.js?test=' + ++serial);
  const state = () => restore(JSON.parse(store.get(key)));
  const frames = (n, ms = 1000 / HZ + 0.001) => { for (let i = 0; i < n; i++) next(clock += ms); };
  const event = (type, x, pointerType = 'touch', pointerId = 1) => {
    stage.fire('pointer' + type, { pointerType, pointerId, clientX: x, button: 0, isPrimary: true });
  };
  return { get, store, state, event, frames };
}

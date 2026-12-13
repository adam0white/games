import assert from 'node:assert/strict';
import { test } from 'node:test';
import { board } from './art.js';
import { stroke } from './bots.mjs';
import * as g from './sim.js';

const saveKey = 'intern-shadow:run:v1';
let visit = 0;

// Exercise the page handlers and the kit's real settings and save code in Node.
async function openPage(t, state) {
  let now = 10000;
  t.mock.method(Date, 'now', () => now);
  const storage = new Map([[saveKey, JSON.stringify({ state, at: now })]]);
  const motion = Object.assign(new EventTarget(), { matches: false });
  class Element extends EventTarget {
    dataset = {};
    attributes = {};
    children = [];
    classList = { toggle() {} };
    set textContent(value) { this.text = value; this.children = []; }
    get textContent() { return this.text; }
    setAttribute(key, value) { this.attributes[key] = String(value); }
    append(...children) { this.children.push(...children); }
    prepend(...children) { this.children.unshift(...children); }
    replaceChildren(...children) { this.children = children; }
    getBoundingClientRect() { return { width: 414, height: 400, left: 0, top: 0 }; }
    getContext() { return {}; }
    setPointerCapture(id) { this.captured = id; }
    hasPointerCapture(id) { return this.captured === id; }
    releasePointerCapture() { this.captured = null; }
    showModal() { this.open = true; }
  }
  const elements = new Map();
  function el(id) {
    if (!elements.has(id)) elements.set(id, new Element());
    return elements.get(id);
  }
  const globals = {
    PORTAL: 'test',
    window: new EventTarget(),
    document: Object.assign(new EventTarget(), {
      getElementById: el, head: new Element(), createElement: () => new Element(), querySelector: () => null
    }),
    localStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) },
    matchMedia: () => motion,
    ResizeObserver: class { observe() {} },
    requestAnimationFrame() {},
    addEventListener() {}
  };
  for (const [key, value] of Object.entries(globals)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    t.after(() => previous ? Object.defineProperty(globalThis, key, previous) : Reflect.deleteProperty(globalThis, key));
  }
  await import(`./main.js?visit=${++visit}`);
  function pointer(type) {
    const b = board(414, 400), p = g.scenery(0).perch;
    el('cloth').dispatchEvent(Object.assign(new Event(type, { cancelable: true }), {
      pointerId: 1, clientX: b.x(p.x), clientY: b.y(p.y)
    }));
  }
  return { el, motion, storage, pointer, tick: ms => { now += ms; }, saved: () => JSON.parse(storage.get(saveKey)).state };
}

for (const end of ['pagehide', 'visibilitychange', 'pointercancel', 'lostpointercapture', 'pointerup']) {
  test(`a perch drag during playback ends with ${end}`, async t => {
    const state = g.create();
    g.act(state, { type: 'start' });
    g.act(state, { type: 'take', points: stroke(g.scenery(0)) });
    g.advance(state, 750);
    const page = await openPage(t, { ...state, version: '0.3.1' });
    if (end === 'pagehide') {
      page.el('actions').children.find(b => b.dataset.act === 'replayTake').onclick();
      g.act(state, { type: 'replayTake' });
    }
    page.pointer('pointerdown');
    assert.ok(page.el('cloth').hasPointerCapture(1));
    page.tick(g.SHOT + 100);
    if (end === 'visibilitychange') {
      document.hidden = true;
      document.dispatchEvent(new Event(end));
    } else {
      if (end !== 'pagehide') page.pointer(end);
      if (end === 'pointercancel' || end === 'lostpointercapture') {
        page.tick(100);
        g.advance(state, 100);
      }
      window.dispatchEvent(new Event('pagehide'));
    }
    assert.ok(!page.el('cloth').hasPointerCapture(1));
    const saved = page.saved();
    if (end === 'pointerup') {
      assert.equal(saved.film, null);
      assert.equal(saved.result, 'gloveMiss');
      assert.deepEqual(saved.take, state.take);
    } else {
      assert.deepEqual(saved.film, state.film);
      assert.deepEqual(saved, state);
    }
  });
}

test('the open Motion panel follows the OS until the player chooses', async t => {
  const { el, motion, storage } = await openPage(t, g.create());
  el('settings').onclick();
  const choices = () => el('choices').children.find(row => row.dataset.setting === 'motion').children.slice(2);
  const selected = () => choices().find(b => b.attributes['aria-pressed'] === 'true').dataset.value;
  function setOS(matches) {
    motion.matches = matches;
    motion.dispatchEvent(new Event('change'));
  }
  assert.equal(selected(), 'full');
  setOS(true);
  assert.equal(selected(), 'reduced');
  assert.ok(!storage.has('intern-shadow:set:motion'));
  choices().find(b => b.dataset.value === 'full').dispatchEvent(new Event('click'));
  setOS(false);
  setOS(true);
  assert.equal(selected(), 'full');
});

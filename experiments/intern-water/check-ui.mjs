import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { gatePoints, gateRun, networkValves } from './art.js';
import { create, SAVE_KEY, reduce, action } from './sim.js';

// Run the page's actual handlers with a DOM stub and no rendering or requests.
const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
let pageNumber = 0;
async function load(saved) {
  const frames = [];
  const storage = new Map([[SAVE_KEY, JSON.stringify(saved)]]);
  let now = 0;
  class Element extends EventTarget {
    children = [];
    dataset = {};
    style = {};
    attributes = {};
    classList = { toggle() {} };
    set textContent(value) { this.children = []; }
    setAttribute(key, value) { this.attributes[key] = String(value); }
    focus() { document.activeElement = this; }
    setPointerCapture() {}
    getContext() { return {}; }
    getBoundingClientRect() { return { width: 360, height: 346, left: 0, top: 0 }; }
    replaceChildren() { this.children = []; }
    append(...children) { this.children.push(...children); }
    prepend(...children) { this.children.unshift(...children); }
    showModal() { this.open = true; }
  }
  const elements = new Map([...html.matchAll(/\bid="([^"]+)"/g)].map(([, id]) => [id, new Element()]));
  const el = id => elements.get(id);
  const motion = Object.assign(new EventTarget(), { matches: false });
  Object.assign(globalThis, {
    PORTAL: 'test',
    window: {},
    document: Object.assign(new EventTarget(), {
      body: new Element(), head: new Element(), getElementById: el, createElement: () => new Element(),
      querySelector: () => null,
    }),
    localStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) },
    ResizeObserver: class { observe() {} },
    addEventListener() {},
    matchMedia: () => motion,
    requestAnimationFrame: callback => frames.push(callback),
    performance: { now: () => now },
  });
  await import(`./main.js?test=${++pageNumber}`);
  frames.shift()(); // Restore the saved state, then let the input guard expire.
  now += 351;
  return { el, motion, storage, readSave: () => JSON.parse(storage.get(SAVE_KEY)) };
}

function pointer(input, type, clientX, clientY) {
  input.dispatchEvent(Object.assign(new Event('pointer' + type, { cancelable: true }), {
    button: 0, pointerId: 1, clientX, clientY,
  }));
}

test('a gate tap tolerates jitter and a horizontal drag at 8 px takes a gate step', async () => {
  const { el, readSave } = await load(reduce(create(), action('start')));
  const gate = el('gate0');
  const [center, y] = gatePoints[0];
  const x = center + gateRun * (1 / 6 - .5);
  pointer(gate, 'down', x, y);
  pointer(gate, 'up', x + 1, y + 1);
  assert.deepEqual(readSave().gates, [1, 0]);

  pointer(gate, 'down', x, y);
  pointer(gate, 'up', x - 8, y);
  assert.deepEqual(readSave().gates, [0, 0]);
});

test('a valve tap tolerates jitter and a drag stays relative even if it returns to its start', async () => {
  const saved = { ...create(), stage: 'steward', crewAt: 0, stockAt: 0, buffer: 'ridge', lesson: { kind: 'bank' },
    steward: { permit: 'tank', site: 'terrace', committed: [], draft: { policy: 'main', valves: [0, 0, 0], moves: 0 } } };
  const { el, readSave } = await load(saved);
  const [mill, baths] = el('network-controls').children.slice(1, 3);
  const { at: [center, y], run } = networkValves.mill;
  const x = center + run / 2;
  pointer(mill, 'down', x, y);
  pointer(mill, 'up', x - 1, y);
  assert.deepEqual(readSave().steward.draft.valves, [1, 0, 0]);

  const [bathsX, bathsY] = networkValves.baths.at;
  pointer(baths, 'down', bathsX, bathsY);
  pointer(baths, 'move', bathsX + 8, bathsY);
  pointer(baths, 'up', bathsX, bathsY);
  assert.deepEqual(readSave().steward.draft.valves, [1, 0, 0]);

  pointer(baths, 'down', bathsX, bathsY);
  pointer(baths, 'move', bathsX + 30, bathsY);
  pointer(baths, 'cancel', bathsX + 30, bathsY);
  assert.deepEqual(readSave().steward.draft.valves, [1, 0, 0]);
});

test('Settings follows OS motion changes until a player selects a Motion option', async () => {
  const { el, motion, storage } = await load(reduce(create(), action('start')));
  el('options').dispatchEvent(new Event('click'));
  assert.equal(el('panel').open, true);
  const motionOptions = () => el('preferences').children.find(row => row.dataset.setting === 'motion').children.slice(2);
  const selected = () => motionOptions().find(button => button.attributes['aria-pressed'] === 'true')?.dataset.value;
  assert.equal(selected(), 'full');
  motion.matches = true;
  motion.dispatchEvent(new Event('change'));
  assert.equal(document.body.dataset.motion, 'reduced');
  assert.equal(selected(), 'reduced');
  assert.equal(storage.has('intern-water:set:motion'), false);

  motionOptions().find(button => button.dataset.value === 'full').dispatchEvent(new Event('click'));
  for (const matches of [false, true]) {
    motion.matches = matches;
    motion.dispatchEvent(new Event('change'));
    assert.equal(selected(), 'full');
    assert.equal(document.body.dataset.motion, 'full');
  }
});

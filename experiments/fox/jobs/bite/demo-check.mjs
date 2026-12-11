// Drive the real demo's listeners and RAF through the host's command spies.
// No browser, audio device, CSS engine or TCP listener is used here.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { environment, Element } from '../../harness.mjs';
import { create, bots } from './rules.js';
import { words as W } from './text.js';

const html = readFileSync(new URL('./demo.html', import.meta.url), 'utf8');
assert.doesNotMatch(html, /\bon\w+=|<script(?![^>]*\bsrc=)/i);
const key = 'fox:bite:demo:v1';
const saved = new Map([[key, '{old'], ['fox:run:v1', 'house']]);
let serial = 0;

async function page(width, height) {
  environment();
  const ids = new Map([...html.matchAll(/ id="(\w+)"/g)].map(m => [m[1], new Element()]));
  const get = id => ids.get(id);
  document.getElementById = get;
  const stage = get('stage');
  Object.assign(stage, {
    clientWidth: width, clientHeight: height, focus() {},
    getBoundingClientRect: () => ({ width, height, left: 0, top: 56 }),
  });
  for (const id of ['mode', 'set']) get(id).options = get(id).children;
  let now = 1, next;
  Object.assign(globalThis, {
    requestAnimationFrame: fn => { next = fn; },
    localStorage: { getItem: k => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, v) },
    matchMedia: () => new Element(),
  });
  await import('./demo.js?case=' + ++serial);
  const tick = (n = 1) => {
    do {
      now += 1000 / 60 * Math.min(n, 5);
      next(now);
      n -= 5;
    } while (n > 0);
  };
  const pointer = (type, x, y, id = 1) => {
    const e = new Event('pointer' + type);
    Object.defineProperty(e, 'timeStamp', { value: now });
    stage.dispatchEvent(Object.assign(e, {
      pointerType: width > 600 ? 'mouse' : 'touch', pointerId: id, isPrimary: id === 1,
      button: 0, clientX: x * width, clientY: 56 + y * height,
    }));
  };
  const select = (mode, id = 'mode') => {
    get(id).value = mode;
    get(id).fire('change');
    tick(0);
  };
  tick(0);
  return { get, tick, pointer, select };
}
function state() { return JSON.parse(saved.get(key)); }
for (const width of [320, 1222]) {
  saved.set(key, '{old');
  const { get, tick, pointer, select } = await page(width, width === 320 ? 455 : 770);
  assert.equal(get('mode').value, 'learn');
  assert.ok(get('mode').options[4].disabled);
  // Start at the jaw. Follow the ring with one captured pointer. Release
  // the unrelated pointer in the middle of the stroke.
  const s = create({ mode: 'learn' });
  while (!s.done()) {
    const g = s.view();
    const p = bots.careful(s);
    if (!g.t) {
      pointer('down', g.head.x, g.head.y);
      pointer('down', 0, 0, 2);
    }
    if (g.t === g.d.hit - 4) pointer('up', 0, 0, 2);
    if (p.down) pointer('move', p.x, p.y);
    else if (g.lift === null) pointer('up', p.x, p.y);
    s.step(p);
    tick();
  }
  assert.ok(!get('card').hidden);
  assert.ok(get('verdict').textContent.includes(W.catches(3, 3)));
  get('go').fire('click');
  assert.equal(get('mode').value, 'take');
  select('production');
  select('40', 'set');
  pointer('down', 0.5, 0.64);
  tick(40);
  pointer('cancel', 0.5, 0.64);
  const before = state().scene;
  assert.equal(before.set.n, 40);
  assert.equal(before.inputs.length, 40);
  const again = await page(width, 455);
  again.tick(100);
  assert.equal(again.get('cue').textContent, W.teach.paused);
  again.pointer('down', 0.5, 0.64);
  again.tick(5);
  again.pointer('cancel', 0.5, 0.64);
  assert.equal(state().scene.inputs.length, 45);
}
{
  const { get, tick, select } = await page(1280, 600);
  select('learn');
  const down = key => window.fire('keydown', { key });
  const up = key => window.fire('keyup', { key });
  down(' ');
  down('ArrowLeft');
  down('ArrowUp');
  tick(18);
  up('ArrowUp');
  tick(6);
  up('ArrowLeft');
  tick(178);
  assert.equal(get('cue').textContent, W.teach.down);
  down('ArrowDown');
  tick(32);
  up('ArrowDown');
  tick(65);
  assert.equal(get('cue').textContent, W.teach.lift);
  up(' ');
  tick(68);
  assert.equal(get('cue').textContent, W.teach.again);
  select('take');
  // A background tab while the jaw is closing must not strand the
  // player. An interrupted animation needs no second grip to finish.
  down('Enter');
  tick(5);
  up('Enter');
  tick(4);
  window.fire('blur');
  window.fire('focus');
  tick(400);
  assert.equal(get('cue').textContent, W.teach.again);
  select('take');
  // Early lifts earn no points. They still give the player a recording
  // and a result card. Retry must not erase the previous recording.
  for (let i = 0; i < 30; i++) {
    down('Enter');
    tick(10);
    up('Enter');
    tick(360);
  }
  assert.ok(!get('card').hidden);
  assert.equal(get('total').textContent, W.total(0));
  assert.ok(get('tip').textContent);
  assert.equal(get('mode').options[4].disabled, false);
  get('retry').fire('click');
  assert.ok(get('card').hidden);
  assert.ok(state().lastTake);
  select('replay');
  get('skip').fire('click');
  tick(370);
  assert.ok(!get('card').hidden);
}
assert.equal(saved.get('fox:run:v1'), 'house');
console.log('PASS demo events, input interruption, reload, result, retry and replay with host DOM doubles');

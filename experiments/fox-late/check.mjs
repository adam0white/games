import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as g from './sim.js';
import { play, perform, careful, replay, shortcuts, result } from './bots.mjs';
import { draw } from './art.js';
import { T } from './text.js';

const { input, step, action, Hz } = g;
const file = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const tick = (s, n) => {
  for (let i = 0; i < n; i++) step(s);
};
const copy = structuredClone;
const steady = play('steady'),
  quick = play('quick');
const [street, film, cliff] = steady.starts;
const sizes = [
  [320, 568],
  [390, 844],
  [414, 725],
  [1222, 883],
  [1280, 720]
];

test('The page has the exact policy, external scripts, no game network calls and a pure simulation', () => {
  assert.equal(file('_headers'), file('../intern/_headers'));
  const html = file('index.html');
  assert.doesNotMatch(html, /\son\w+\s*=|<script(?![^>]*src=)/i);
  for (const source of ['art.js', 'text.js', 'main.js', 'sim.js']) {
    assert.doesNotMatch(file(source), /\b(fetch|XMLHttpRequest|WebSocket)\b|https?:/);
  }
  assert.doesNotMatch(file('sim.js'), /\b(Date|document|performance|window)\b|Math\.random/);
});

test('All six careful tapes reproduce their three parts exactly, including gesture times', () => {
  for (const run of [steady, quick]) {
    for (const [i, s] of run.starts.entries()) {
      const got = replay(s, run.jobs[i]);
      assert.deepEqual(result(got), run.scores[i]);
      assert.ok(result(got).passed);
    }
  }
});

test('Each joined bank knocks exactly three times, even on tick boundaries', () => {
  for (const run of [steady, quick]) {
    const s = replay(run.starts[0], run.jobs[0]);
    const beats = s.events.filter(([k]) => k === 'knock');
    assert.equal(s.calls.length, 32);
    assert.equal(beats.length, 96);
    for (let i = 0; i < 3; i++) assert.equal(beats.filter(([, v]) => v === i).length, 32);
    for (let i = 0; i < 4; i++) assert.equal(new Set(s.calls.slice(i * 8, i * 8 + 8).map((c) => c.id)).size, 8);
  }
});

test('First ring waits for a hand. A tap or an upward stroke never invites a reply', () => {
  const s = g.create();
  tick(s, Hz * 80);
  assert.equal(s.calls.length, 0);
  input(s, 'down', 0.14, 0.5);
  input(s, 'down', 0.77, 0.83);
  assert.equal(s.drag.x, 0.14);
  input(s, 'up', 0.14, 0.16);
  assert.equal(s.calls.length, 0);
  input(s, 'down', 0.14, 0.49);
  input(s, 'up', 0.14, 0.49);
  assert.equal(s.calls.length, 0);
});
test('Changing the stroke alone retimes the next reply and downstream towns', () => {
  const [a, b] = [12, 31].map((n) => {
    const s = g.create();
    tick(s, 156 - n);
    input(s, 'down', s.cue.x, 0.28);
    tick(s, n);
    input(s, 'up', s.cue.x, 0.49);
    step(s);
    return s;
  });
  assert.equal(a.calls[0].reply, b.calls[0].reply);
  assert.ok(a.cue.at < b.cue.at);
  const fast = perform(street, { ...careful, rate: 0.72 }).s;
  action(fast, 'next');
  action(fast, 'next');
  assert.notEqual(fast.towns[0].tempo, film.towns[0].tempo);
  assert.notEqual(fast.towns[0].pause, film.towns[0].pause);
});

test('An instantaneous swipe cannot teach the towns a runaway tempo. A rough take can finish', () => {
  const s = g.create('quick');
  for (let i = 0; i < 32; i++) {
    const { x, y, at } = s.cue;
    tick(s, Math.round(at * Hz) - s.tick);
    input(s, 'down', x, 0);
    input(s, 'up', x, y);
    step(s);
  }
  tick(s, Hz * 3);
  assert.equal(s.mode, 'result');
  assert.equal(result(s).passed, false);
  action(s, 'next');
  tick(s, 5 * Hz);
  assert.ok(s.towns.every((t) => t.tempo < 1.5));
  const rough = shortcuts(s, 'repeat');
  assert.equal(rough.mode, 'result');
  assert.equal(result(rough).passed, false);
  action(rough, 'next');
  action(rough, 'next');
  assert.equal(perform(rough).s.mode, 'hatch');
});
test('Both pullbacks last five simulated seconds. Skip produces the same next job', () => {
  for (const job of steady.jobs.slice(0, 2)) {
    const s = copy(job.s);
    action(s, 'next');
    const skip = copy(s);
    action(skip, 'next');
    tick(s, 299);
    assert.equal(s.mode, 'promote');
    step(s);
    assert.deepEqual(s, skip);
    assert.equal(s.events.filter(([k]) => k === 'promotion').length, 1);
  }
});
test('A retake restores the inherited job. Downstream input is cleared', () => {
  for (const [i, job] of steady.jobs.entries()) {
    const s = copy(job.s);
    action(s, 'retry');
    assert.equal(s.scores.length, i);
    assert.equal(s.tick, 0);
    assert.equal(s.mode, 'play');
    assert.deepEqual(result(perform(s).s), steady.scores[i]);
    assert.deepEqual(s.events.at(-1), ['retry', i + 7]);
  }
});
test('Every visible town in both layouts can supply every clue. Successive clue windows are disjoint', () => {
  for (const run of [steady, quick]) {
    for (const count of [2, 3]) {
      const s = copy(run.starts[1]);
      for (let i = 0; i < 9; i++) {
        if (i) assert.ok(Math.abs(g.clues[i] - g.clues[i - 1]) > (2 * 0.081 * 4) / 3);
        assert.equal(new Set(g.choices(s, count)).size, count);
        for (let k = 0; k < count; k++) {
          const x = (k + 0.5) / count;
          input(s, 'down', x, 0.88, count);
          assert.ok(T.town(s.drag.town));
          let found = false;
          for (let px = 0; px <= 320; px += 3) {
            input(s, 'move', px / 320, 0.88, count);
            if (g.match(s, s.drag).clue) {
              found = true;
              break;
            }
          }
          assert.ok(found);
          input(s, 'cancel');
          assert.equal(s.cuts.length, i);
        }
        input(s, 'down', 0.8, 0.88, count);
        input(s, 'up', 0.7, 0.88, count);
      }
      assert.equal(s.mode, 'result');
      assert.ok(play(s.hand, careful, count).scores.every((x) => x.passed));
    }
  }
});
test('A cut compares motion as well as position, and preserves the actual released pose', () => {
  assert.ok(g.match(film, film.live).flow > 0.9999);
  const other = copy(film);
  other.towns[2] = { ...other.towns[0], tempo: other.towns[0].tempo * 0.5 };
  const m = g.match(other, { town: 2, shift: 0 });
  assert.equal(m.exit.x, g.frame(film, film.live).x);
  assert.ok(m.flow < 0.85);
  const entry = cliff.cuts.at(-1).exit;
  assert.deepEqual(cliff.head, { x: entry.x, y: entry.y });
  assert.equal(cliff.speed, entry.speed);
  assert.notDeepEqual(cliff.head, quick.starts[2].head);
});

test('A parked hand cannot finish. Holding lets the head walk on while the moon settles and the far lamps trail', () => {
  const s = copy(cliff),
    dest = s.route[4];
  input(s, 'down', dest.x, dest.y);
  tick(s, Hz);
  assert.ok(s.held && s.drift < 0.1 && s.head.x > cliff.head.x);
  assert.ok(s.head.x > s.layers[0].x && s.layers[0].x > s.layers.at(-1).x);
  tick(s, Hz * 20);
  const mark = s.mark,
    earned = s.calm;
  tick(s, Hz * 80);
  assert.equal(s.mark, mark);
  assert.equal(s.calm, earned);
  assert.equal(s.scores.length, 2);
  assert.equal(s.mode, 'play');
});

function lastLight() {
  const s = copy(cliff),
    o = steady.jobs[2];
  let t = 0;
  for (const [at, type, ...args] of o.tape) {
    if (type === 'up') break;
    tick(s, at - t);
    t = at;
    input(s, type, ...args);
  }
  while (!s.knockAt && t < 150 * Hz) {
    step(s);
    t++;
  }
  assert.ok(s.knockAt);
  return s;
}
test('An interrupted last drag or early regrip never drops the moon. Space can finish on the third knock', () => {
  const s = lastLight();
  input(s, 'up', 0.3, 0.4);
  assert.equal(s.mode, 'play');
  input(s, 'down', 0.5, 0.7);
  tick(s, Hz);
  input(s, 'cancel');
  assert.equal(s.knockAt, null);
  input(s, 'hold');
  tick(s, Math.round(g.beats(s)[2] * Hz) + 1);
  input(s, 'free');
  assert.equal(s.mode, 'hatch');
  assert.ok(result(s).parts[2] >= 98);
  const heard = [];
  for (let i = 0; i < 4 * Hz; i++) {
    s.events = [];
    step(s);
    if (s.events.some(([k]) => k === 'chick')) heard.push(i + 1);
  }
  assert.deepEqual(
    heard,
    g.echoes(s).map((v) => Math.round((2.1 + v) * Hz))
  );
  assert.equal(s.mode, 'end');
});

test('Gentler widens the sweep, clue and drop windows by a third', () => {
  const s = g.create(),
    base = s.cue.width;
  g.setPace(s, 'gentler');
  assert.ok(Math.abs(s.cue.width / base - 4 / 3) < 1e-6);
  const f = copy(film);
  const frames = Array.from({ length: 2000 }, (_, i) => ({ town: 1, shift: i / 2000 }));
  const within = () => frames.filter((a) => g.match(f, a).clue).length;
  const normal = within();
  g.setPace(f, 'gentler');
  assert.ok(within() > normal);
  const a = lastLight(),
    b = copy(a);
  g.setPace(b, 'gentler');
  for (const u of [a, b]) {
    tick(u, Math.round((g.beats(u)[2] + 0.74) * Hz));
    input(u, 'up', 0.2, 0.7);
  }
  assert.equal(result(a).parts[2], 0);
  assert.ok(result(b).parts[2] > 0);
});

test('Round trips all stages, cards and a half-finished gesture. Reject stale or damaged state', () => {
  for (const s of [...steady.starts, ...steady.jobs.map((job) => job.s)]) {
    const data = JSON.parse(JSON.stringify(g.saveState(s, { top: 61 })));
    const loaded = g.restore(data);
    assert.equal(loaded.best.top, 61);
    assert.deepEqual(loaded.run.scores, s.scores);
    assert.equal(loaded.run.mode, s.mode);
    data.run.tick++;
    assert.equal(g.restore(data), null);
  }
  const s = copy(film);
  input(s, 'down', 0.5, 0.85);
  input(s, 'move', 0.6, 0.85);
  const reload = g.restore(g.saveState(s, {})).run;
  assert.equal(reload.drag, null);
  assert.equal(reload.cuts.length, 0);
  assert.ok(s.drag);
  for (const bad of [null, 1, {}, [], { version: '0.0.1' }, 'oops', { version: g.version, run: {} }])
    assert.equal(g.restore(bad), null);
});

// A drawing-command audit in Node. No pixels or browser layout are tested.
test('Canvas emits finite coordinates and defined captions at the five target sizes', () => {
  let depth = 0,
    draws = 0;
  const ctx = new Proxy(
    {
      save() {
        depth++;
      },
      restore() {
        assert.ok(--depth >= 0);
      },
      createPattern: () => ({}),
      createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      measureText(str) {
        assert.equal(typeof str, 'string');
        return { width: str.length * 7 };
      }
    },
    {
      get(obj, k) {
        return (
          obj[k] ??
          ((...args) => {
            draws++;
            for (const a of args) if (typeof a === 'number') assert.ok(Number.isFinite(a), k);
            if (k === 'fillText') assert.equal(typeof args[0], 'string');
            return { addColorStop() {} };
          })
        );
      }
    }
  );
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
  try {
    const states = [null, ...steady.starts, ...steady.jobs.map((j) => j.s), lastLight()];
    const pressed = copy(film);
    for (let i = 0; i < 9; i++) {
      input(pressed, 'down', 0.7, 0.84);
      for (let t = 0; t < 30 * Hz && !g.match(pressed, pressed.drag).clue; t++) step(pressed);
      states.push(copy(pressed));
      input(pressed, 'up', 0.7, 0.84);
    }
    for (const j of steady.jobs.slice(0, 2)) {
      const u = copy(j.s);
      action(u, 'next');
      tick(u, 160);
      states.push(u);
    }
    const h = copy(steady.jobs[2].s);
    tick(h, 151);
    states.push(h);
    for (const [w, height] of sizes)
      for (const s of states)
        for (const reduced of [true, false]) {
          draw(ctx, w, height - (s ? 156 : 0), s, { count: w < 660 ? 2 : 3, reduced, clock: 3 });
          assert.equal(depth, 0);
        }
    assert.ok(draws > 100000);
  } finally {
    delete globalThis.document;
  }
});

test('Page wiring replays the pointer tape through a paused tab and records the three takes (DOM and lab doubles)', async () => {
  const { registerHooks } = await import('node:module');
  const saved = new Map(),
    log = [],
    elements = new Map();
  let raf,
    ms = 100;
  class Element {
    constructor() {
      this.style = {};
      this.dataset = {};
      this.classList = { toggle() {} };
      this.events = {};
      this.children = [];
    }
    getContext() {
      return {};
    }
    setPointerCapture() {}
    setAttribute() {}
    focus() {}
    showModal() {
      this.open = true;
    }
    close() {
      this.open = false;
    }
    getBoundingClientRect() {
      return { left: 0, top: 0, width: 1280, height: 540 };
    }
    get clientWidth() {
      return 1280;
    }
    get clientHeight() {
      return 0;
    } // drawing is audited separately
    querySelector() {
      return new Element();
    }
    addEventListener(kind, fn) {
      this.events[kind] = fn;
    }
    fire(kind, e = {}) {
      this.events[kind]?.({ preventDefault() {}, ...e });
    }
    click() {
      this.onclick?.();
      this.fire('click');
    }
    append(...nodes) {
      this.children.push(...nodes);
    }
    replaceChildren() {
      this.children = [];
    }
  }
  const ids = [...file('index.html').matchAll(/\bid="(\w+)"/g)].map((match) => match[1]);
  for (const id of ids) elements.set(id, new Element());
  const el = (id) => elements.get(id),
    win = new Element();
  const doc = Object.assign(new Element(), { getElementById: el, createElement: () => new Element() });
  const kit = {
    'lab.js': 'export const lab=(id,opt)=>globalThis.labDouble(id,opt);',
    'audio.js': 'export const sound=()=>({tone(){},noise(){},hold(){},release(){},unlock(){}});',
    'zoom.js': 'export function playZoom(){}'
  };
  const hooks = registerHooks({
    resolve(id, ctx, next) {
      const fake = id.startsWith('../kit/') && kit[id.slice(7)];
      if (fake) return { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent(fake) };
      return next(id, ctx);
    }
  });
  const globals = {
    labDouble: (id, opt) => {
      assert.equal(id, 'fox-late');
      assert.equal(opt.version, g.version);
      return {
        notice() {},
        toggle() {},
        event: (...a) => log.push(a),
        start: (a) => log.push(['run', a]),
        end: (why) => log.push(['done', why])
      };
    },
    document: doc,
    matchMedia: () => new Element(),
    requestAnimationFrame: (fn) => {
      raf = fn;
    },
    addEventListener: win.addEventListener.bind(win),
    localStorage: {
      getItem: (key) => saved.get(key) ?? null,
      setItem: (key, v) => saved.set(key, v)
    }
  };
  const previous = Object.getOwnPropertyDescriptors(globalThis);
  try {
    for (const [k, value] of Object.entries(globals))
      Object.defineProperty(globalThis, k, { value, configurable: true });
    const data = () => g.restore(JSON.parse(saved.get('fox-late:run:v1'))).run;
    await import('./main.js');
    const advance = (n) => {
      for (let i = 0; i < n; i++) raf((ms += 1000 / 60 + 0.00001));
    };
    advance(1);
    win.fire('keydown', { key: 'Enter' });
    assert.equal(data().stage, 7);
    for (let n = 0; n < 6; n++) {
      (el('menu').open ? el('back') : el('pause')).click();
      advance(60);
    }
    assert.equal(data().stage, 7);
    assert.equal(data().scores.length, 0);
    // Start again after the primary-button probe.
    el('pause').click();
    el('leave').click();
    el('steady').click();
    log.splice(0, log.length - 2);
    win.fire('blur');
    const stopped = data().tick;
    advance(180);
    assert.equal(data().tick, stopped);
    assert.ok(el('menu').open);
    el('back').click();
    for (const [i, job] of steady.jobs.entries()) {
      advance(1);
      let t = 0;
      for (const [at, type, x, y] of job.tape) {
        advance(at - t);
        t = at;
        el('stage').fire('pointer' + type, {
          clientX: 1280 * x,
          clientY: 540 * y,
          pointerId: 1,
          isPrimary: true,
          button: 0
        });
      }
      advance(job.ticks - t + 1);
      assert.deepEqual(data().scores[i], steady.scores[i]);
      if (i < 2) {
        win.fire('keydown', { key: ' ' });
        assert.equal(data().mode, 'promote');
        el('skip').click();
      }
    }
    advance(250);
    assert.equal(el('scores').children.length, 3);
    assert.equal(data().mode, 'end');
    assert.equal(log[0][1].version, g.version);
    assert.equal(log[0][1].pace, 'standard');
    assert.equal(log.find(([k, v]) => k === 'take' && v.stage === 7)[1].apart, steady.scores[0].parts[0]);
    assert.equal(log.find(([k, v]) => k === 'take' && v.stage === 8)[1].towns, steady.scores[1].parts[2]);
    assert.equal(log.find(([k, v]) => k === 'take' && v.stage === 9)[1].moon, steady.scores[2].parts[1]);
    assert.deepEqual(
      log.map((e) => e[0]),
      ['run', 'start', 'take', 'promotion', 'take', 'promotion', 'take', 'end', 'done']
    );
    el('retry').click();
    assert.equal(data().stage, 9);
    assert.equal(log.at(-1)[0], 'retry');
    el('pause').click();
    el('leave').click();
    el('resume').click();
    assert.equal(data().stage, 9);
    assert.equal(log.at(-1)[1].resumed, true);
  } finally {
    hooks.deregister();
    for (const key of Object.keys(globals)) {
      if (previous[key]) Object.defineProperty(globalThis, key, previous[key]);
      else delete globalThis[key];
    }
  }
});

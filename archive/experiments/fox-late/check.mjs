import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as g from './sim.js';
import { play, perform, careful, replay, shortcuts, result, taught, newcomer } from './bots.mjs';
import { draw, wave } from './art.js';
import { timeline } from './clock.js';
import { guide, timing, card } from './guide.js';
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
  for (const source of ['art.js', 'text.js', 'main.js', 'sim.js', 'clock.js', 'guide.js']) {
    assert.doesNotMatch(file(source), /\b(fetch|XMLHttpRequest|WebSocket)\b|https?:/);
  }
  assert.doesNotMatch(file('sim.js'), /\b(Date|document|performance|window)\b|Math\.random/);
});

test('All six careful tapes reproduce their score parts exactly, including gesture times', () => {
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

test('First stripe waits for a hand. A tap or an upward stroke never invites a reply', () => {
  const s = g.create();
  tick(s, Hz * 80);
  assert.equal(s.calls.length, 0);
  input(s, 'down', 0.14, s.cue.y - g.sweepLength);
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
    const s = taught(street);
    tick(s, 156 - n);
    input(s, 'down', s.cue.x, s.cue.y - g.sweepLength);
    tick(s, n);
    input(s, 'up', s.cue.x, s.cue.y);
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
  const s = taught(g.create('quick'));
  for (let i = 0; i < 32; i++) {
    while (s.lesson) step(s);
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
  assert.ok(!result(shortcuts(s, 'repeat')).passed);
  const rough = perform(s, { ...careful, left: true }).s;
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
test('Two large towns, one matching pose and one uninterrupted fox across all nine switches', () => {
  for (const run of [steady, quick]) {
    const s = taught(run.starts[1]);
    for (let i = 0; i < 9; i++) {
      const { at, side, films } = s.offer;
      const towns = g.choices(s);
      assert.equal(new Set([s.live.town, ...towns]).size, 3);
      assert.ok(towns.every((id) => T.town(id)));
      const live = g.frame(s, s.live, at);
      const incoming = g.frame(s, films[side], at);
      const other = g.frame(s, films[1 - side], at);
      assert.ok(Math.hypot(live.x - incoming.x, live.y - incoming.y) < 1e-6);
      assert.ok(incoming.vx * live.vx > 0 && other.vx * live.vx < 0);
      tick(s, Math.ceil(at * Hz) - s.tick);
      const v = guide(s, 1222, 705);
      assert.equal(v.word, T.tap);
      const point = g.frame(s, films[side]);
      input(s, 'down', v.x / 1222, v.y / 705);
      assert.equal(s.live.town, towns[side]);
      assert.equal(s.hits, i + 1);
      assert.deepEqual(s.cuts[i].exit, point);
      assert.deepEqual(g.frame(s, s.live), point);
      input(s, 'up', 0, 0);
      assert.equal(s.cuts.length, i + 1);
    }
    assert.equal(s.mode, 'result');
    assert.ok(result(s).score >= 90);
    assert.equal(card(s).lines[0], T.collected(9));
  }
});
test('A cut compares motion as well as position, and keeps the real exit for Moon night', () => {
  const start = taught(film);
  const { at, films, side } = start.offer;
  assert.ok(g.match(start, start.live, at).flow > 0.9999);
  assert.ok(g.match(start, films[side], at).flow > 0.85);
  assert.ok(g.match(start, films[1 - side], at).flow < 0.1);
  const entry = cliff.cuts.at(-1).exit;
  assert.deepEqual(cliff.head, { x: entry.x, y: entry.y });
  assert.equal(cliff.speed, entry.speed);
  assert.notDeepEqual(cliff.head, quick.starts[2].head);
});

test('A parked hand cannot finish. Holding lets the head walk on while the moon settles and the far lamps trail', () => {
  const s = taught(cliff),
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
    if (type === 'up' && !s.lesson) break;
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

test('Gentler widens the sweep, cut and drop windows by a third', () => {
  const s = g.create(),
    base = s.cue.width;
  g.setPace(s, 'gentler');
  assert.ok(Math.abs(s.cue.width / base - 4 / 3) < 1e-6);
  const f = taught(film);
  const normal = g.cutWindow(f);
  g.setPace(f, 'gentler');
  assert.ok(Math.abs(g.cutWindow(f) / normal - 4 / 3) < 1e-6);
  for (const u of [taught(film), f]) {
    tick(u, Math.ceil((u.offer.at + 1.05) * Hz));
    input(u, 'down', u === f ? f.offer.side * 0.5 + 0.25 : 0.75, 0.78);
    assert.equal(u.hits, u === f ? 1 : 0);
  }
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
  const s = taught(street);
  input(s, 'down', 0.14, 0.35);
  input(s, 'move', 0.14, 0.45);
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
  const captions = new Set();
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
            if (k === 'fillText') {
              assert.equal(typeof args[0], 'string');
              captions.add(args[0]);
            }
            return { addColorStop() {} };
          })
        );
      }
    }
  );
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
  try {
    const states = [null, ...steady.starts, ...steady.jobs.map((j) => j.s), lastLight()];
    const pressed = taught(film);
    for (let i = 0; i < 9; i++) {
      states.push(copy(pressed));
      tick(pressed, Math.ceil(pressed.offer.at * Hz) - pressed.tick);
      states.push(copy(pressed));
      input(pressed, 'down', pressed.offer.side * 0.5 + 0.25, 0.78);
      input(pressed, 'up', 0.5, 0.78);
      states.push(copy(pressed));
    }
    const sweeping = taught(street);
    tick(sweeping, 144);
    states.push(sweeping);
    for (const start of steady.starts) {
      const u = taught(start);
      for (let i = 0; !u.rehearsing && i < 20 * Hz; i++) step(u);
      states.push(u);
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
          draw(ctx, w, height - (s ? (w <= 600 ? 154 : 178) : 0), s, { reduced, clock: 3 });
          assert.equal(depth, 0);
        }
    assert.ok(draws > 100000);
    for (let i = 0; i < g.pieces; i++) {
      assert.ok(captions.has(T.storyCount(i + 1)));
      assert.ok(captions.has(T.added(T.pieces[i])));
    }
    for (const name of [T.nextCall, T.sweep, T.tap, T.watch]) assert.ok(captions.has(name));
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
      (this.events[kind] ??= []).push(fn);
    }
    fire(kind, e = {}) {
      for (const fn of this.events[kind] ?? []) fn({ preventDefault() {}, ...e });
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
    assert.equal(el('build').textContent, 'v0.3.0');
    raf((ms += 42000));
    assert.ok(!el('menu').open);
    win.fire('keydown', { key: 'Enter' });
    el('stage').fire('pointermove', { pointerId: 9, timeStamp: ms });
    raf((ms += 400));
    raf((ms += 250));
    advance(60);
    assert.ok(!el('menu').open);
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
    doc.hidden = true;
    doc.fire('visibilitychange');
    win.fire('blur');
    const stopped = data().tick;
    advance(180);
    assert.equal(data().tick, stopped);
    assert.ok(!el('menu').open);
    doc.hidden = false;
    doc.fire('visibilitychange');
    win.fire('focus');
    for (const n of [3, 2, 1]) {
      advance(30);
      assert.equal(el('countdown').textContent, T.number(n));
      assert.equal(data().tick, stopped);
    }
    advance(1);
    assert.equal(el('countdown').hidden, true);
    assert.ok(!el('menu').open);
    for (const [i, job] of steady.jobs.entries()) {
      advance(1);
      let t = 0;
      for (const [at, type, x, y] of job.tape) {
        advance(at - t);
        if (i === 0 && type === 'down' && data().calls.length === 8) {
          assert.equal(el('echo').textContent, T.group(2, 0));
        }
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
        const evidence = card(steady.jobs[i].s);
        const rows = el('scores').children[0].children.map((x) => x.textContent);
        assert.ok(evidence.lines.every((line) => rows.includes(line)));
        assert.equal(el('future').textContent, evidence.tip);
        win.fire('keydown', { key: ' ' });
        assert.equal(data().mode, 'promote');
        el('skip').click();
      }
    }
    advance(250);
    assert.equal(el('scores').children.length, 3);
    const lastRows = el('scores').children[2].children.map((x) => x.textContent);
    assert.ok(card(steady.jobs[2].s).lines.every((line) => lastRows.includes(line)));
    assert.equal(data().mode, 'end');
    assert.equal(log[0][1].version, g.version);
    assert.equal(log[0][1].pace, 'standard');
    assert.equal(log.find(([k, v]) => k === 'take' && v.stage === 7)[1].landed, steady.scores[0].parts[0]);
    assert.equal(log.find(([k, v]) => k === 'take' && v.stage === 8)[1].pieces, steady.scores[1].parts[0]);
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

    // Exercise actual rAF, menu and pointer listeners. Between 10 fps
    // bursts the test operator explicitly resumes with no away-time debt.
    for (const fps of [10, 30, 60, 120]) {
      el('pause').click();
      el('leave').click();
      el('steady').click();
      const point = (kind, y, timeStamp) =>
        el('stage').fire('pointer' + kind, {
          clientX: 1280 * 0.14,
          clientY: 540 * y,
          timeStamp,
          pointerId: 3,
          isPrimary: true,
          button: 0
        });
      let origin = ms + 100;
      raf(origin);
      point('down', 0.4, origin);
      point('up', 0.64, origin);
      assert.equal(data().lesson, null);
      if (fps === 60) {
        // Suspend a live take. A pointer during the count-in cannot
        // advance the clock or spend a call. A manual pause stays open.
        doc.hidden = true;
        doc.fire('visibilitychange');
        win.fire('pagehide');
        raf(origin + 30000);
        doc.hidden = false;
        win.fire('pageshow');
        origin += 30000;
        raf(origin);
        point('down', 0.4, origin + 550);
        point('up', 0.61, origin + 900);
        raf(origin + 1000);
        assert.equal(el('countdown').textContent, '1');
        assert.equal(data().calls.length, 0);
        assert.ok(!el('menu').open);
        origin += 1500;
        raf(origin);
        el('pause').click();
        assert.equal(data().tick, 0);
        win.fire('blur');
        win.fire('focus');
        raf(origin += 10000);
        assert.equal(el('settings').textContent, T.options);
        assert.ok(el('menu').open && el('countdown').hidden);
        el('back').click();
        raf(origin);
      }
      let pauses = 0;
      const pending = [
        ['down', 0.4, 2421],
        ['up', 0.61, 2637]
      ];
      for (let i = 1; i <= 4 * fps; i++) {
        const elapsed = (1000 * i) / fps;
        while (pending.length && pending[0][2] <= elapsed) {
          const [kind, y, at] = pending.shift();
          point(kind, y, origin + at);
        }
        ms = origin + elapsed;
        raf(ms);
        if (el('menu').open) {
          pauses++;
          assert.equal(el('settings').textContent, T.tooSlow);
          assert.equal(el('slow').hidden, false);
          ms += 7000;
          origin += 7000;
          raf(ms);
          el('back').click();
          raf(ms);
        }
      }
      assert.equal(pauses > 0, fps === 10);
      el('pause').click();
      assert.equal(data().tick, 240);
      assert.equal(data().hits, 1);
      assert.equal(Math.round(data().calls[0].reply * 1000), 3187);
      assert.equal(Math.round(data().calls[0].offset * 1000), 37);
      el('back').click();
    }
  } finally {
    hooks.deregister();
    for (const key of Object.keys(globals)) {
      if (previous[key]) Object.defineProperty(globalThis, key, previous[key]);
      else delete globalThis[key];
    }
  }
});

test('First practice needs a real sweep, a choice of the marked town, or a lead and release', () => {
  for (const start of steady.starts) {
    const s = copy(start);
    input(s, 'down', 0.25, 0.85);
    tick(s, 130 * Hz);
    input(s, 'up', 0.25, 0.85);
    assert.equal(s.tick, 0);
    assert.equal(s.lesson, ['sweep', 'town', 'lead'][s.stage - 7]);
    assert.equal(s.scores.length, s.stage - 7);
    assert.equal(s.stage === 7 ? s.calls.length : s.stage === 8 ? s.cuts.length : s.mark - 1, 0);
  }
});

test('Two misses show one reason and one brief example. No third return, including on reload or retry', () => {
  for (const start of steady.starts) {
    let s = taught(start);
    for (let visit = 1; visit <= 2; visit++) {
      for (let n = 0; n < 20 * Hz && !s.lesson; n++) step(s);
      assert.ok(s.rehearsing && T.reasons[s.reason]);
      assert.equal(s.reminders, visit);
      assert.equal(s.misses, 2);
      const before = s.tick;
      tick(s, Hz);
      s = g.restore(g.saveState(s, {})).run;
      assert.ok(s.lesson && s.tick === before);
      tick(s, Hz * 1.5);
      assert.equal(s.lesson, null);
      assert.equal(s.tick, before);
      assert.equal(s.hits, 0);
      step(s);
      assert.equal(s.tick, before + 1);
    }
    tick(s, Hz * 180);
    assert.equal(s.reminders, 2);
    assert.equal(s.lesson, null);
    if (s.stage !== 9) {
      assert.equal(s.mode, 'result');
      assert.equal(result(s).score, 0);
      action(s, 'retry');
      s = taught(s);
      tick(s, 30 * Hz);
      assert.equal(s.reminders, 2);
      assert.equal(s.lesson, null);
    } else assert.equal(s.mark, 1);
  }
});

test('A hand mark, light mark and signed time survive each job', () => {
  for (const { s } of steady.jobs) {
    assert.equal(typeof s.feedback?.offset, 'number');
    assert.equal(typeof s.feedback.hit, 'boolean');
    assert.ok(s.hits > 0);
  }
});

test('No speed names or music vocabulary, progress has a label', () => {
  assert.doesNotMatch(
    JSON.stringify(T, (_, v) => (typeof v === 'function' ? String(v) : v)),
    /\b(phrase|phrases|beat|beats|glide|fast|gentler|pace|knocks?|clues?|noses|slider)\b(?!":)/i
  );
  assert.match(file('index.html'), /aria-labelledby="progress"/);
});

test('Page timeline gives identical knock ticks and input offsets at 10, 30, 60 and 120 fps', () => {
  function drive(fps) {
    const s = taught(street);
    const knocks = [];
    let stopped = false,
      pauses = 0;
    const timer = timeline(
      () => {
        step(s);
        for (const [type, value] of s.events) if (type === 'knock') knocks.push([s.tick, value]);
        s.events.length = 0;
      },
      () => {
        pauses++;
        stopped = true;
      }
    );
    // Input arrives between frames. The same two strokes cross at 2.637
    // and 5.523 seconds, independently of when each picture is painted.
    const events = [
      [2421, 'down', 0.14, 0.4],
      [2637, 'up', 0.14, 0.61],
      [5413, 'down', 0.38, 0.4],
      [5523, 'up', 0.38, 0.61]
    ];
    let away = 0;
    for (let i = 0; i <= 8 * fps; i++) {
      const ms = (i * 1000) / fps;
      while (events.length && events[0][0] <= ms) {
        const [at, type, x, y] = events.shift();
        input(s, type, x, y, 3, timer.input(at + away));
      }
      timer.frame(ms + away);
      if (stopped) {
        const before = s.tick;
        away += 8000;
        timer.frame(ms + away);
        assert.equal(s.tick, before);
        // Synthetic Resume. Paused time never enters the next interval.
        timer.reset();
        timer.frame(ms + away);
        stopped = false;
      }
    }
    assert.equal(s.tick, 8 * Hz);
    assert.equal(pauses > 0, fps === 10);
    assert.equal(knocks.length, 6);
    assert.equal(Math.round(s.calls[0].offset * 1000), 37);
    return { knocks, offsets: s.calls.map((c) => Math.round(c.offset * 1000000)) };
  }
  const reference = drive(60);
  for (const fps of [10, 30, 120]) assert.deepEqual(drive(fps), reference);
});

test('Only sustained slow gameplay pauses. First paint, single frame or input stalls, and inactive frames cannot', () => {
  let ticks = 0,
    stopped = 0;
  const timer = timeline(
    () => ticks++,
    () => stopped++
  );
  timer.frame(60000);
  timer.input(60250);
  timer.frame(60250);
  assert.equal(ticks, 0);
  for (let i = 1; i <= 60; i++) timer.frame(60250 + (i * 1000) / 60);
  timer.frame(61376);
  assert.equal(ticks, 60);
  assert.equal(stopped, 0);
  for (let i = 1; i <= 30; i++) timer.frame(61376 + i * 100, false);
  assert.equal(stopped, 0);
  for (const fps of [4, 10, 15, 20, 60]) {
    timer.reset();
    const before = stopped;
    for (let i = 0; i < 8; i++) timer.frame((1000 * i) / fps);
    assert.equal(stopped, before);
    timer.frame(8000 / fps);
    assert.equal(stopped, before + (fps < 20 ? 1 : 0));
  }
});

test('Hand falls either side of the light, never invent a hand for silence', () => {
  for (const offset of [-0.25, 0, 0.25]) {
    const s = taught(street);
    const { x, y, at } = s.cue;
    tick(s, Math.round((at + offset) * Hz) - 24);
    input(s, 'down', x, y - 0.21);
    tick(s, 24);
    input(s, 'up', x, y);
    const f = timing(s, 320, 414);
    assert.equal(Math.sign(f.hand - f.x), Math.sign(offset));
    assert.equal(f.text, offset < 0 ? '250 ms early' : offset ? '250 ms late' : 'On time');
    assert.equal(s.hits, 1);
    assert.equal(s.calls.length, 1);
  }
  const idle = taught(street);
  tick(idle, 4 * Hz);
  assert.equal(timing(idle, 414, 571).hand, null);
  assert.equal(idle.hits, 0);
});

test('Unobscured drag paths, drawable controls and full careers at five sizes', () => {
  for (const [w, height] of sizes) {
    const h = height - (w <= 600 ? 154 : 178);
    const s = taught(street);
    for (let id = 0; id < 8; id++) {
      Object.assign(s.cue, g.bank(id));
      const v = guide(s, w, h);
      const radius = Math.max(24, Math.min(37, h * 0.065)) + 5;
      assert.ok(v.y - radius > 0.32 * h, 'grip overlaps puppet band');
      assert.ok(v.end + radius < h && v.x > radius && v.x < w - radius);
    }
    const first = guide(film, w, h);
    assert.ok(first.y - 31 > first.line && first.y + 31 < h);
    const fox = guide(cliff, w, h);
    assert.ok(Math.hypot(fox.x - fox.tx, fox.y - fox.ty) > 44);
    const jobs = newcomer(w, height);
    assert.equal(jobs.length, 3);
    for (const job of jobs) {
      assert.ok(job.learned < 20 && job.first < 40);
      assert.ok(job.score >= 60 && job.passed);
    }
  }
});

test('Waves begin where called, advance outwards, and break apart on a late sweep', () => {
  const good = { ...g.bank(1), joined: 1, apart: 1 };
  const ragged = { ...good, apart: 0.05 };
  const intensity = (call, t, dx, seed) => wave(call, t, call.x + dx, call.y, seed, g.echoes(street));
  assert.equal(intensity(good, 0, 0, 2), 1);
  assert.equal(intensity(good, 0, 0.2, 2), 0);
  assert.ok(intensity(good, 0.346, 0.2, 2) > 0.99);
  assert.equal(intensity(good, 0.346, 0.2, 2), intensity(good, 0.346, 0.2, 3));
  const samples = Array.from({ length: 120 }, (_, i) => intensity(ragged, 0.346, 0.2, i));
  assert.ok(new Set(samples).size > 5);
  assert.ok(Math.max(...samples) < 0.99);
});

test('A tap 600 ms after Tap counts immediately. One late tap never spends two towns', () => {
  const s = taught(film);
  tick(s, Math.ceil(s.offer.at * Hz));
  const v = guide(s, 1222, 705);
  assert.equal(v.word, T.tap);
  tick(s, 36);
  input(s, 'down', v.x / 1222, v.y / 705);
  assert.equal(s.hits, 1);
  tick(s, Hz);
  input(s, 'up', 0, 0);
  assert.equal(s.cuts.length, 1);
  const x = 0.25 + s.offer.side * 0.5;
  tick(s, Math.ceil((s.offer.at + g.cutWindow(s)) * Hz) - s.tick + 1);
  input(s, 'down', x, 0.78);
  assert.equal(s.cuts.length, 2);
  assert.equal(s.misses, 1);
  assert.equal(s.lesson, null);
  tick(s, Math.ceil(s.offer.at * Hz) - s.tick);
  input(s, 'down', 0.75 - 0.5 * s.offer.side, 0.78);
  assert.equal(s.reason, 'wrongTown');
  assert.ok(T.reasons[s.reason]);
});

test('Lead, hold and lift all wait. A missed third knock can be rehearsed', () => {
  const s = copy(cliff);
  const { x, y } = g.aim(s);
  input(s, 'down', s.head.x, s.head.y);
  input(s, 'move', x, y);
  tick(s, Hz);
  assert.equal(s.lesson, 'release');
  input(s, 'up', x, y);
  assert.equal(s.lesson, 'lead');
  input(s, 'down', s.head.x, s.head.y);
  input(s, 'move', x, y);
  tick(s, 30 * Hz);
  assert.equal(s.knocks, 3);
  assert.equal(s.tick, 0);
  input(s, 'up', x, y);
  assert.equal(s.lesson, null);
  const end = lastLight();
  tick(end, Math.round((g.beats(end)[2] + 0.8) * Hz));
  assert.notEqual(guide(end, 414, 571, 2).word, T.lift);
  for (let n = 0; n < Hz * 10 && !end.lesson; n++) step(end);
  assert.equal(end.lesson, 'count');
  assert.equal(end.rehearsing, true);
  tick(end, 2 * Hz);
  const resume = g.restore(g.saveState(end, {})).run;
  assert.equal(resume.knocks, 3);
  tick(resume, Hz / 2);
  assert.equal(resume.events.filter(([k]) => k === 'practiceKnock').length, 0);
  assert.equal(resume.mark, end.route.length);
  assert.equal(resume.lesson, null);
});

test('Warm drawing budgets include cache refills on town changes', async () => {
  const { sampleCost } = await import('./cost.mjs');
  const old = [22864, 5118, 3447];
  for (const [i, row] of sampleCost().entries()) {
    assert.ok(row.methods < old[i] * 0.35);
    assert.ok(row.gradients <= 2);
  }
});

test('Ten of 32 roughly on time read as about a third. Misses cannot erase the landed calls', () => {
  for (const hits of [0, 1, 10, 32]) {
    const s = taught(street);
    for (let i = 0; i < hits; i++) {
      const q = s.cue;
      tick(s, Math.round((q.at + 0.065) * Hz) - s.tick - 21);
      input(s, 'down', q.x, q.y - 0.28);
      tick(s, 21);
      input(s, 'up', q.x, q.y);
      step(s);
    }
    tick(s, 160 * Hz);
    assert.equal(s.hits, hits);
    assert.equal(s.calls.length, 32);
    assert.equal(s.mode, 'result');
    assert.ok(Math.abs(result(s).score - (hits / 32) * 96) <= 1);
    if (hits === 10) assert.ok(result(s).score >= 28 && result(s).score <= 33);
    assert.equal(card(s).lines[0], T.landed(hits));
  }
});

test('Crossing after expiry cannot consume the next crowd', () => {
  const s = taught(street);
  const { x, y, at, width } = s.cue;
  tick(s, Math.ceil((at + width - 0.1) * Hz));
  input(s, 'down', x, y - 0.21);
  tick(s, 18);
  input(s, 'up', x, y);
  assert.equal(s.calls.length, 1);
  assert.equal(s.hits, 0);
  assert.ok(s.feedback.offset > width);
  assert.match(timing(s, 1222, 705).text, /late/);
  assert.equal(s.cue.id, 1);
  assert.equal(s.cue.swept, false);
});

test('Migrate 0.1.0 in-progress jobs, keep bests and hold on reload', () => {
  for (const start of steady.starts) {
    const run = copy(start);
    for (const k of [
      'lesson',
      'practiceIndex',
      'hits',
      'misses',
      'practice',
      'idle',
      'rehearsing',
      'aimAt',
      'litAt',
      'preview'
    ])
      delete run[k];
    if (run.stage === 7) run.cue.y = 0.49;
    const body = { version: '0.1.0', run, best: { 'steady/7/standard': 76 } };
    let check = 0;
    for (const ch of JSON.stringify(body)) check = (Math.imul(check, 31) + ch.charCodeAt(0)) >>> 0;
    const restored = g.restore({ ...body, check });
    assert.equal(restored.best['steady/7/standard'], 76);
    assert.equal(restored.run.stage, start.stage);
    assert.deepEqual(restored.run.scores, start.scores);
    assert.ok(restored.run.lesson);
    const after = g.restore(g.saveState(restored.run, restored.best));
    assert.equal(after.run.lesson, restored.run.lesson);
    assert.ok(result(perform(after.run).s).passed);
  }
});

test('320 careers across both hands, both reaction times and all five viewports', () => {
  for (const career of ['steady', 'quick']) {
    for (const [w, h] of sizes) {
      for (let seed = 1; seed <= 16; seed++) {
        for (const delay of [250, 600]) {
          const jobs = newcomer(w, h, career, seed, { delay, noise: delay === 600 ? 10 : 6 });
          assert.equal(jobs.length, 3);
          assert.ok(jobs[0].firstRound >= 6);
          assert.ok(jobs.every((j) => j.learned < 20 && j.first < 40 && !j.reminders));
          assert.ok(
            jobs.every((j) => (delay === 600 ? j.score >= 35 : j.passed && j.score >= 65 && j.score <= 85)),
            JSON.stringify({ career, w, seed, delay, jobs })
          );
        }
      }
    }
  }
});

test('Every third call, 100 ms late with a ten-frame sweep, used to earn 3 and trigger 11 returns', () => {
  const s = taught(street);
  for (let t = 0; t < 160 * Hz && s.mode === 'play'; t++) {
    const q = s.cue;
    if (!s.lesson && !q.swept && s.calls.length % 3 === 2) {
      tick(s, Math.round((q.at + 0.1) * Hz) - 10 - s.tick);
      input(s, 'down', q.x, q.y - 0.21);
      tick(s, 10);
      input(s, 'up', q.x, q.y);
    }
    step(s);
  }
  assert.equal(s.calls.length, 32);
  assert.equal(s.hits, 10);
  assert.equal(s.reminders, 2);
  assert.equal(result(s).score, 29);
});

test('The light travels before each sweep. Preview matches the next crowd, even between rounds', () => {
  for (const run of [steady, quick]) {
    const s = taught(run.starts[0]);
    for (let i = 0; i < 32; i++) {
      const q = s.cue,
        before = guide(s, 1222, 705);
      assert.ok(q.at - g.time(s) >= 2);
      assert.ok(before.light <= before.top + 1);
      tick(s, Hz);
      const after = guide(s, 1222, 705);
      assert.ok(after.light > before.light && after.light < after.start);
      assert.equal(after.word, T.watch);
      tick(s, Math.ceil((q.at - 0.31) * Hz) - s.tick);
      assert.equal(guide(s, 1222, 705).word, T.sweep);
      input(s, 'down', q.x, q.y - 0.19);
      tick(s, 18);
      input(s, 'up', q.x, q.y);
      step(s);
      if (i === 31) assert.equal(before.next, null);
      else assert.deepEqual(before.next, { x: s.cue.x * 1222, y: s.cue.y * 705 });
    }
    assert.equal(s.hits, 32);
    assert.equal(s.events.filter(([k]) => k === 'fall').length, 32);
  }
});

test('Feedback stays at the hand and clears the next target throughout the Steady tape', () => {
  for (const [i, job] of steady.jobs.entries()) {
    const s = copy(steady.starts[i]);
    let k = 0,
      seen = 0;
    for (let t = 0; t < job.ticks; t++) {
      while (job.tape[k]?.[0] === t) input(s, ...job.tape[k++].slice(1));
      for (const [w, height] of sizes) {
        const h = height - (w <= 600 ? 154 : 178);
        const f = timing(s, w, h);
        if (!f) continue;
        seen++;
        const v = guide(s, w, h);
        assert.ok(Math.hypot(f.x - s.feedback.x * w, f.y - s.feedback.y * h) < (w === 320 ? 150 : 110));
        if (v) assert.ok(Math.abs((v.tx ?? v.x) - f.x) >= f.span / 2 + 35 || Math.abs((v.ty ?? v.y) - f.y) >= 51);
      }
      step(s);
    }
    assert.ok(seen > 100);
  }
});

test('All cards show additive points and take-specific evidence, even for a personal best', () => {
  for (const { s } of steady.jobs) {
    const { points, score } = result(s);
    const { lines, tip } = card(s);
    assert.ok(tip);
    assert.equal(
      score,
      points.reduce((a, b) => a + b, 0)
    );
    assert.equal(lines.length, points.length);
    assert.equal(lines.length, T.parts[s.stage].length);
    assert.ok(lines.every((line) => /[0-9]/.test(line)));
  }
});

test('A 0.2 town save resumes with the new control, keeping previous cuts, scores and bests', () => {
  const run = taught(film);
  tick(run, Math.round(run.offer.at * Hz));
  input(run, 'down', 0.75, 0.78);
  run.lesson = 'slide';
  for (const key of ['offer', 'reminders', 'reason']) delete run[key];
  delete run.scores[0].points;
  const body = { version: '0.2.0', run, best: { 'steady/7/standard': 91 } };
  let check = 0;
  for (const ch of JSON.stringify(body)) check = (Math.imul(check, 31) + ch.charCodeAt(0)) >>> 0;
  const saved = g.restore({ ...body, check });
  assert.equal(saved.best['steady/7/standard'], 91);
  assert.equal(saved.run.lesson, 'town');
  assert.equal(saved.run.cuts.length, 1);
  assert.equal(saved.run.scores[0].score, steady.scores[0].score);
  assert.ok(result(perform(saved.run).s).passed);
});

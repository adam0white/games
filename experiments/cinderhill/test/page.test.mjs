// The page's expected hash (quick.js) must be what Node computes, or the page and the phone check would
// report a false mismatch.
import assert from 'node:assert/strict';
import test from 'node:test';
import { EXPECTED, EXPECTED_COLONY, quick, quickColony } from '../quick.js';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { CG, CMD, KIND, REASON, TRAILS } from '../war/sim.js';
import { decodeOrder, roomSim } from '../war/wire.js';
import { GameRenderer } from '../game/gl.js';
import { Renderer } from '../render.js';

const LONG = process.env.CINDERHILL_LONG === '1' ? false : 'over 15 s: runs nightly (CINDERHILL_LONG=1)';

test('the page expects the hash Node computes for the quick run', () => {
  const h = quick();
  assert.equal(h.tick, EXPECTED.tick);
  assert.equal(h.total, EXPECTED.total, `set EXPECTED.total to ${h.total} in quick.js`);
});

test('the page expects the hash Node computes for the colony run (days, brood)', () => {
  const h = quickColony();
  assert.equal(h.tick, EXPECTED_COLONY.tick);
  assert.equal(h.total, EXPECTED_COLONY.total, `set EXPECTED_COLONY.total to ${h.total} in quick.js`);
});

// The check page's long run (check.js, the Firefox route for spike S2) steps the same way: a fresh Sim, every
// scripted order queued up front, no events drained. Its expected total must be Node's, or a phone would report
// a false DIFFERENT. Plays 12,000 ticks of 2,000 ants (about half a minute).
test('the page expects the hash Node computes for the long run', { skip: LONG }, async () => {
  const { LONG, EXPECTED_LONG } = await import('../quick.js');
  const { Sim, encodeCommand } = await import('../sim/sim.js');
  const { script } = await import('../sim/replay.js');
  const { cfg, ticks } = LONG, sim = new Sim(cfg);
  for (const c of script(cfg, ticks)) sim.queueCommand(encodeCommand(c));
  while (sim.tick < ticks) sim.step();
  const h = sim.hashes();
  assert.equal(h.tick, EXPECTED_LONG.tick);
  assert.equal(h.total, EXPECTED_LONG.total, `set EXPECTED_LONG.total to ${h.total} in quick.js`);
});

// Run the war page handlers with real simulation state and in-memory browser APIs.
const url = new URL('../war/main.js', import.meta.url), source = readFileSync(url, 'utf8');
const imports = [...source.matchAll(/^import \{ (.+) \} from '(.+)';$/gm)];
const modules = await Promise.all(imports.map(([, , path]) => import(new URL(path, url))));
const noop = () => {};
function fixture(search = '', rival = 'timid', { width = 1024, height = 768, gl = true, saved = [] } = {}) {
  const elements = new Map(), values = new Map(saved);
  const arcs = [];
  const canvas = new Proxy({ arc: (...args) => arcs.push(args), createImageData: (w, h) => ({ data: new Uint8Array(w * h * 4) }) }, { get: (target, key) => target[key] ?? noop });
  const element = () => {
    const attrs = new Set(), classes = new Set(), children = new Map();
    return {
      children: [], dataset: {}, style: {}, parentElement: { classList: { toggle: noop } },
      firstElementChild: { style: {} }, classList: {
        add: name => classes.add(name), remove: name => classes.delete(name), contains: name => classes.has(name),
        toggle: (name, on = !classes.has(name)) => on ? classes.add(name) : classes.delete(name),
      },
      setAttribute: name => attrs.add(name), hasAttribute: name => attrs.has(name), focus: noop,
      showModal() { attrs.add('open'); }, close() { attrs.delete('open'); }, replaceChildren: noop,
      append(...items) { this.children.push(...items); },
      addEventListener(type, callback) { this[type] = callback; },
      querySelector(key) { if (!children.has(key)) children.set(key, element()); return children.get(key); },
      querySelectorAll: () => [], getContext: () => canvas,
      getBoundingClientRect: () => ({ width, height }),
    };
  };
  const get = id => { if (!elements.has(id)) elements.set(id, element()); return elements.get(id); };
  const document = { body: element(), documentElement: { lang: 'en' }, createElement: element, getElementById: get, querySelector: get, querySelectorAll: () => [] };
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  const location = new URL('https://fixture.invalid/cinderhill/' + search);
  let shared, graphicsHooks; const sent = [];
  const actual = Object.fromEntries(imports.flatMap(([, names], i) => names.split(', ').map(name => [name, modules[i][name]])));
  const runtime = {
    ...actual, document, location, window: {}, URLSearchParams, URL, localStorage: storage, innerWidth: width,
    innerHeight: height, devicePixelRatio: 1, performance: { now: () => 1000 },
    addEventListener: noop, requestAnimationFrame: noop, setTimeout: noop, clearTimeout: noop, onLeave: noop, playZoom: noop, hubLink: noop, keyBoard: () => ({ update: noop }), keyFocus: () => false,
    sound: () => ({ hold: noop, release: noop, tone: noop, unlock: noop }),
    lab: () => ({ notice: noop, toggle: noop, event: noop, start: noop, end: noop }),
    settings: (_, defs) => ({ ids: Object.keys(defs), panel: () => noop, snapshot: () => ({}), get: id => id === 'rival' ? rival : defs[id].def }),
    roomLink: ({ host }) => { host().send = text => sent.push(decodeOrder(JSON.parse(text).cmd.ints)); return {}; }, shareLink: href => { shared = href; return 'copied'; },
    GameRenderer: { create: (_, hooks) => {
      graphicsHooks = hooks;
      if (gl === 'throws') throw Error('test context creation failure');
      return gl ? { resize: noop, setTerrain: noop, setScent: noop, setAnts: noop, setTrails: noop } : null;
    } },
  };
  const savedDocument = globalThis.document;
  globalThis.document = document;
  let page;
  try {
    page = runInNewContext(source.replace(/^import .*$/gm, '') + '\n({ sim, pickTrailAt, trailMesh, trailMid, toScreen, finish, needLine, drawGhost, select: () => sel })', runtime);
  } finally {
    globalThis.document = savedDocument;
  }
  return { ...page, get, values, sent, arcs, runtime, graphicsHooks, shared: () => new URL(shared) };
}

test('missing or failed 3D opens the help screen before the title', () => {
  for (const [gl, message] of [[false, /off or unavailable/], ['throws', /could not start/]]) {
    const page = fixture('', 'timid', { gl });
    const dialog = page.get('nogl');
    assert.ok(dialog.hasAttribute('open'));
    assert.match(dialog.querySelector('h1').textContent, message);
    assert.match(dialog.querySelector('p').textContent, /hardware acceleration.*another browser/);
    assert.equal(page.get('menu').classList.contains('on'), false);
    page.get('play').click();
    assert.equal(page.runtime.window.game.state().t, 0);
  }
  for (const path of ['../index.html', '../painter.html', '../game/index.html']) {
    const html = readFileSync(new URL(path, import.meta.url), 'utf8');
    assert.doesNotMatch(html, /id="menu" class="[^"]*\bon\b/);
    assert.match(html, /<dialog id="nogl"[\s\S]+?<a href="\/"/);
  }
});

test('a lost picture pauses solo play and keeps the campaign and current run', () => {
  const key = 'cinderhill:war:campaign', campaign = JSON.stringify({ v: 1, done: { crossing: { won: true, best: 40 } }, caste: 'warden', forks: {} });
  const page = fixture('?tutorial=1&seed=1', 'timid', { saved: [[key, campaign]] });
  const game = page.runtime.window.game;
  page.get('play').click();
  game.run(25);
  const tick = game.state().t, hash = game.hash();
  assert.ok(tick > 0);
  const doc = globalThis.document;
  globalThis.document = page.runtime.document;
  try {
    page.graphicsHooks.lost();
    const dialog = page.get('nogl');
    assert.ok(dialog.hasAttribute('open'));
    assert.match(dialog.querySelector('h1').textContent, /lost the 3D graphics/);
    dialog.querySelector('[data-lang]').click();
    assert.match(dialog.querySelector('h1').textContent, /3B grafikleri kaybetti/);
    dialog.querySelector('[data-lang]').click();
    page.get('resume').click();
    assert.equal(game.state().screen, 'paused');
    page.graphicsHooks.restored();
    assert.match(dialog.querySelector('h1').textContent, /graphics are back/);
    dialog.querySelector('[data-resume]').click();
    page.get('resume').click();
    assert.equal(game.state().screen, 'play');
    assert.equal(game.state().t, tick);
    assert.equal(game.hash(), hash);
    assert.equal(page.values.get(key), campaign);
  } finally {
    globalThis.document = doc;
  }
});

test('both renderers keep the loss state and report a failed rebuild', () => {
  for (const Base of [GameRenderer, Renderer]) {
    const events = new Map(), failures = [];
    const canvas = { addEventListener: (type, fn) => events.set(type, fn) };
    class BrokenOnRestore extends Base {
      init() { if (this.lost) throw Error('test rebuild failure'); }
    }
    const renderer = new BrokenOnRestore(canvas, {}, { failed: error => failures.push(error.message) });
    events.get('webglcontextlost')({ preventDefault() {} });
    events.get('webglcontextrestored')();
    assert.equal(renderer.lost, true);
    assert.deepEqual(failures, ['test rebuild failure']);
  }
});

test('the opening frames the door and food with a readable worker and an immediate target', () => {
  for (const [width, height, minimum] of [[390, 844, 30], [1280, 800, 38]]) {
    const page = fixture('?tutorial=1&seed=1', 'timid', { width, height });
    page.get('play').click();
    const door = page.toScreen(36.5, 56.5), seeds = page.toScreen(27.5, 49.5), meat = page.toScreen(45.5, 66.5);
    for (const point of [door, seeds, meat]) {
      assert.ok(point.x > 24 && point.x < width - 24);
      assert.ok(point.y > 200 && point.y < height - 90);
    }
    assert.ok(2 * 0.98 * door.s >= minimum, 'worker quad width in CSS px');
    assert.match(page.get('guideText').innerHTML, /Tap the ringed seeds/);
    page.drawGhost(1000);
    assert.ok(page.arcs.some(([x, y, r]) => x === seeds.x && y === seeds.y && r === 19), 'seed ring on the first frame');
    page.pickTrailAt(seeds.x, seeds.y);
    assert.equal(page.runtime.window.game.state().orders, 1, 'the ring is over a tappable pile');
  }
});

test('trail badges select only the player’s colony-local slot', () => {
  for (const side of [1, 0]) {
    const p = fixture('?room=ABCD&mission=crossing&side=' + side);
    for (const t of [0, 1]) {
      const door = p.sim.door[t], sw = p.sim.L.sw;
      p.sim.apply({ team: t, type: CMD.TRAIL, kind: KIND.FORAGE, points: [door % sw + 5, Math.floor(door / sw)] });
    }
    p.trailMesh();
    for (const [t, expected] of [[1 - side, -1], [side, 0]]) {
      const { x, y } = p.trailMid.get(t * TRAILS), badge = p.toScreen(x, y, 1.6);
      p.pickTrailAt(badge.x, badge.y);
      assert.equal(p.select(), expected, 'side ' + side + ' selecting side ' + t);
    }
    p.get('erase').click();
    assert.deepEqual(p.sent.at(-1), { type: CMD.ERASE, team: side, trail: 0 });
  }
});

test('ending a room preserves a newer campaign in storage', () => {
  const key = 'cinderhill:war:campaign', latest = JSON.stringify({ v: 1, done: { crossing: { won: true, best: 40 } }, caste: 'warden', forks: {} });
  const room = fixture('?room=ABCD&mission=crossing');
  room.values.set(key, latest);
  room.finish(true, REASON.DUSK);
  assert.equal(room.values.get(key), latest);
  const solo = fixture('?mission=crossing');
  solo.finish(true, REASON.DUSK);
  assert.equal(JSON.parse(solo.values.get(key)).done.crossing.won, true);
});

test('the seed forecast compares income with winter meals per minute', () => {
  const p = fixture('?mission=frost&seed=1');
  const { sim } = p, forecast = () => p.needLine(40, 100, 0, 100, 100);
  sim.cg[CG.ADULTS] = 40;
  sim.cg[CG.SUGAR] = 10;
  const frost = sim.cfg.frostTick;
  sim.tick = frost - 1201;
  forecast();
  sim.tick = frost - 1;
  sim.cg[CG.LOADS_S] = 4;
  forecast();
  assert.equal(p.get('need').innerHTML, '');
  sim.tick = frost;
  forecast();
  assert.match(p.get('need').innerHTML, /the hill eats 16 a minute and 4 came in/);
});

test('onward invitation preserves the co-op handshake', async () => {
  for (const [botSide, guest] of [[0, 'timid'], [1, 'steady']]) {
    const p = fixture('?room=ABCD&mission=crossing&bot=2&side=' + (1 - botSide) + '&botSide=' + botSide, guest);
    await p.get('roomShare').click();
    const q = p.shared().searchParams;
    assert.equal(roomSim({ mission: q.get('mission'), bot: +q.get('bot'), botSide: q.get('botSide') === '0' ? 0 : 1 }),
      roomSim({ mission: 'crossing', bot: 2, botSide }));
    assert.equal(Number(q.get('side')), 1 - botSide);
  }
});

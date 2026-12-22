// The page's expected hash (quick.js) must be what Node computes, or the page and the phone check would
// report a false mismatch.
import assert from 'node:assert/strict';
import test from 'node:test';
import { EXPECTED, EXPECTED_COLONY, quick, quickColony } from '../quick.js';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { CG, CMD, KIND, REASON, ROOM, TRAILS } from '../war/sim.js';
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

// Run either page's handlers with real simulation state and in-memory browser APIs.
async function client(name) {
  const url = new URL(`../${name}/main.js`, import.meta.url), source = readFileSync(url, 'utf8');
  const imports = [...source.matchAll(/^import \{ (.+) \} from '(.+)';$/gm)];
  const modules = await Promise.all(imports.map(([, , path]) => import(new URL(path, url))));
  const actual = Object.fromEntries(imports.flatMap(([, names], i) => names.split(', ').map(spec => {
    const [key, local = key] = spec.split(' as ');
    return [local, modules[i][key]];
  })));
  return { source, actual };
}
const war = await client('war'), colony = await client('game');
const noop = () => {};
function fixture(search = '', rival = 'timid', { width = 1024, height = 768, gl = true, saved = [], expose = '', leave = noop, recorder, manual = false, game = false } = {}) {
  const elements = new Map(), values = new Map(saved);
  const arcs = [], tones = [];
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
      getBoundingClientRect: () => ({ width, height, left: 0, top: 0, right: width, bottom: height }),
    };
  };
  const get = id => { if (!elements.has(id)) elements.set(id, element()); return elements.get(id); };
  const document = { addEventListener: noop, body: element(), documentElement: { lang: 'en' }, createElement: element, getElementById: get, querySelector: get, querySelectorAll: () => [] };
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  const location = new URL('https://fixture.invalid/cinderhill/' + search);
  let shared, graphicsHooks; const sent = [], keys = [];
  const { source, actual } = game ? colony : war;
  const runtime = {
    ...actual, document, navigator: {}, location, window: {}, URLSearchParams, URL, localStorage: storage, innerWidth: width,
    innerHeight: height, devicePixelRatio: 1, performance: { now: () => 1000 },
    addEventListener(type, fn) { if (type === 'keydown') keys.push(fn); },
    requestAnimationFrame: noop, setTimeout: noop, clearTimeout: noop, onLeave: noop, playZoom: noop, hubLink: noop, keyBoard: () => ({ update: noop }), keyFocus: () => false,
    read: storage.getItem, readJson: key => JSON.parse(storage.getItem(key)),
    write: storage.setItem, writeJson: (key, data) => storage.setItem(key, JSON.stringify(data)),
    sound: () => ({ hold: noop, release: noop, tone: (...args) => tones.push(args), unlock: noop }),
    lab: () => ({ notice: noop, toggle: noop, event: noop, start: noop, end: noop, ...recorder }),
    settings: recorder ? actual.settings : (_, defs) => ({ ids: Object.keys(defs), panel: () => noop, snapshot: () => ({}), get: id => id === 'rival' ? rival : defs[id].def }),
    roomLink: ({ host }) => { host().send = text => sent.push(decodeOrder(JSON.parse(text).cmd.ints)); return { leave }; },
    shareLink: href => { if (manual) return 'shown'; shared = href; return 'copied'; },
    prompt: (_, href) => { shared = href; },
    GameRenderer: { create: (_, hooks) => {
      graphicsHooks = hooks;
      if (gl === 'throws') throw Error('test context creation failure');
      return gl ? { resize: noop, setTerrain: noop, setScent: noop, setAnts: noop, setTrails: noop, draw: noop, setDots: noop } : null;
    } },
  };
  const savedDocument = globalThis.document;
  globalThis.document = document;
  let page;
  try {
    const hooks = game ? 'sim: host.sim, host, settle, hud, act, select: () => crewSeq' : 'sim, finish, needLine, drawGhost, select: () => sel';
    page = runInNewContext(source.replace(/^import .*$/gm, '') + `\n({ ${hooks}, pickTrailAt, trailMesh, trailMid, toScreen, ${expose} })`, runtime);
  } finally {
    globalThis.document = savedDocument;
  }
  const keyDown = key => keys.forEach(fn => fn({ target: get('c'), key, preventDefault: noop }));
  return { ...page, get, values, sent, arcs, tones, runtime, graphicsHooks, keyDown, shared: () => new URL(shared) };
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

for (const game of [true, false]) {
  const clientName = game ? 'colony' : 'war';
  function lowView() {
    const p = fixture('?tutorial=1&seed=1', 'timid', {
      game, expose: 'frame, renderer, toWorld, current: () => host.sim, low: () => Object.assign(lens, VIEW.low), jolt: () => { shake = 0.25; }',
    });
    p.get('play').click();
    p.low();
    p.current().mat.fill(war.actual.MAT.OPEN, 0, p.current().L.nestBase);
    p.runtime.window.game.setCamera({ x: 70.5, y: 56.5, z: 24 });
    return p;
  }

  test(clientName + ' low view keeps the grabbed point under a finger and a pinch midpoint', () => {
    for (const pinch of [false, true]) {
      const p = lowView(), c = p.get('c');
      p.runtime.window.game.setTool('camera');
      const finger = (pointerId, clientX, clientY) => ({ pointerId, clientX, clientY, pointerType: 'touch', button: 0, isPrimary: pointerId === 1 });
      c.pointerdown(finger(1, 160, 310));
      if (pinch) c.pointerdown(finger(2, 320, 330));
      const w = p.toWorld(pinch ? 240 : 160, pinch ? 320 : 310);
      c.pointermove(finger(1, 180, 390));
      const target = p.toScreen(w.x, w.y);
      assert.ok(Math.abs(target.x - (pinch ? 250 : 180)) < 1e-6);
      assert.ok(Math.abs(target.y - (pinch ? 360 : 390)) < 1e-6);
    }
  });

  test(clientName + ' low view picks the raised side of a stone ahead of the ground behind it', () => {
    const p = lowView(), side = p.toScreen(70.5, 56.5, 0.85);
    assert.ok(p.toWorld(side.x, side.y).y < 55);
    p.current().mat[56 * p.current().L.sw + 70] = war.actual.MAT.STONE;
    assert.equal(Math.floor(p.toWorld(side.x, side.y).y), 56);
  });

  test(clientName + ' shake uses one pose for the picture, overlay and pick', () => {
    const p = lowView();
    let v;
    p.renderer.draw = ({ view }) => { v = view; return true; };
    p.runtime.Math = Object.assign(Object.create(Math), { random: () => 0.75 });
    p.jolt();
    p.frame(100);
    const x = v.ex, y = v.ey - v.sin * v.dist;
    assert.ok(Math.abs(p.toWorld(512, 384).x - x) < 1e-6);
    assert.ok(Math.abs(p.toScreen(x, y).y - 384) < 1e-6);
  });
}

test('ant and ribbon clip coordinates cross the near plane continuously', () => {
  // Execute the shader's scalar arithmetic with a tuple in place of the GLSL constructor.
  const shader = readFileSync(new URL('../game/gl.js', import.meta.url), 'utf8');
  const body = shader.match(/vec4 toClip\(vec3 c\) \{([^}]+)\}/)[1];
  const clip = runInNewContext(`c => {${body}}`, { vec4: (...args) => args, uF: 100, uView: { x: 400, y: 200 } });
  for (const depth of [-1, 0, 0.04, 0.05, 1, 1000]) {
    const [x, y, z, w] = clip({ x: 0.5, y: 0.25, z: depth });
    assert.equal(w, depth);
    assert.equal(x, 0.25);
    assert.equal(y, 0.25);
    assert.equal(z >= -w && z <= w, depth >= 0.05);
  }
});

function lesson(search = '?tutorial=1&seed=1') {
  const p = fixture(search, 'timid', { expose: 'guideTick, current: () => sim' });
  p.get('play').click();
  const game = p.runtime.window.game;
  const advance = (ticks = 1) => { game.run(ticks); p.guideTick(); return game.tutorial().step; };
  const trail = (x, y, kind = KIND.FORAGE) => game.order({ type: CMD.TRAIL, kind, points: [x, y] });
  return { p, game, sim: p.current(), advance, trail };
}

test('the Crossing guide checks the food at each destination and accepts Quarters on open ground', () => {
  const { game, sim, advance, trail } = lesson('?mission=crossing&seed=1');
  trail(39, 60);
  assert.equal(advance(), 0, 'an empty cell is not seeds');
  trail(27, 49);
  trail(27, 49);
  assert.equal(advance(), 1, 'two yellow trails are not meat');
  trail(45, 66);
  assert.equal(advance(), 2, 'a forage trail to meat counts');
  game.setNest(true);
  game.order({ type: CMD.ROOM, kind: ROOM.STORE, cells: [36, 16] });
  assert.equal(advance(), 3, 'more food capacity is not housing');
  game.order({ type: CMD.DIG, cells: [35, 8] });
  assert.equal(advance(300), 3);
  assert.ok(game.bare(35, 8));
  game.order({ type: CMD.ROOM, kind: ROOM.REST, cells: [35, 8] });
  assert.equal(advance(), 4, 'painted Quarters need no outstanding mark');
  assert.equal(sim.g(0, CG.MARKS), 0);
});

test('the tutorial rejects two yellow trails, plain digging, diet alone and a raid on home ground', () => {
  const { p, game, sim, advance, trail } = lesson();
  trail(27, 49);
  trail(27, 49);
  game.setNest(true);
  game.order({ type: CMD.DIG, cells: [10, 20] });
  game.order({ type: CMD.DIET, share: 1 });
  trail(39, 60, KIND.RAID);
  advance();
  assert.equal(game.state().loads, 0);
  assert.equal(game.state().majors, 0);
  assert.equal(p.values.has('cinderhill:war:taught'), false);
  assert.equal(game.tutorial().rival, false);
  trail(45, 66);
  assert.equal(advance(), 1, 'wait for meat to arrive');
  assert.equal(advance(400), 3, 'Nest already visited, plain dig still not Quarters');
  assert.ok(sim.g(0, CG.LOADS_P) > 0);
  game.order({ type: CMD.ROOM, kind: ROOM.REST, dig: 1, cells: [35, 8] });
  assert.equal(advance(), 4, 'a Quarters designation counts before digging finishes');
  assert.equal(advance(1800), 5, 'a soldier hatched, but the home raid did not reach the ford');
  assert.ok(game.state().majors > 0);
  assert.equal(game.tutorial().rival, false);
  game.setNest(false);
  trail(79, 28, KIND.RAID);
  assert.equal(advance(), 6);
  assert.equal(game.tutorial().rival, true);
  assert.equal(p.values.get('cinderhill:war:taught'), '1');
});

test('a full tutorial hill can still hatch a soldier by adding Quarters', () => {
  const { game, sim, advance, trail } = lesson();
  trail(27, 49);
  trail(45, 66);
  trail(30, 84);
  game.setNest(true);
  game.order({ type: CMD.ROOM, kind: ROOM.REST, dig: 1, cells: [35, 8] });
  assert.equal(advance(2300), 4);
  assert.ok(sim.g(0, CG.ADULTS) >= sim.g(0, CG.CAP_ADULTS));
  game.order({ type: CMD.DIET, share: 1 });
  assert.equal(advance(1450), 4, 'diet alone cannot produce a soldier in a full hill');
  game.order({ type: CMD.ROOM, kind: ROOM.REST, dig: 1, cells: [35, 9, 34, 9, 33, 9, 32, 9] });
  assert.equal(advance(1650), 5);
  assert.ok(game.state().majors > 0);
});

test('the Skirmish needs the north ford reinforced and the requested diet', () => {
  const { game, trail, advance } = lesson('?seed=1');
  trail(27, 49);
  trail(79, 28, KIND.RAID);
  trail(39, 60, KIND.RAID);
  game.order({ type: CMD.DIET, share: 2 });
  assert.equal(advance(), 1);
  game.order({ type: CMD.CREW, trail: 1, level: 3 });
  assert.equal(advance(), 2);
  game.order({ type: CMD.DIET, share: 1 });
  assert.equal(advance(), 3);
});

test('The Narrows names the defending queen in the briefing, health bar and dusk result for both seats', () => {
  for (const side of [1, 0]) {
    const p = fixture('?room=ABCD&mission=narrows&side=' + side, 'timid', { expose: 'hud' });
    assert.match(p.get('mSub').textContent, side ? /your queen/i : /their queen/i);
    assert.match(p.get('mGoals').children[0].textContent, side ? /your queen.*dusk.*win/i : /kill the rival queen before dusk/i);
    p.sim.cg[CG.SIZE + CG.QUEEN_HP] = p.sim.cfg.queenHp / 4;
    p.hud();
    assert.equal(p.get(side ? 'vsUs' : 'vsThem').textContent, side ? 'Your queen 25%' : 'Rival queen 25%');
    assert.equal(p.get('bar2').firstElementChild.style.width, side ? '25%' : '75%');
    p.sim.tick = p.sim.cfg.duskTick - 1;
    p.sim.step();
    assert.equal(p.sim.result, 2);
    p.finish(p.sim.result === side + 1, REASON.DUSK);
    assert.match(p.get('overWhy').textContent, side ? /your queen still lives/i : /their queen still lives/i);
    assert.equal(p.get('overTitle').classList.contains('lost'), side === 0);
  }
});

test('S3 navigates to the painter with the requested load, look and agent tag', async () => {
  const spike = readFileSync(new URL('../spikes/s3.mjs', import.meta.url), 'utf8');
  const navigation = spike.match(/await page\.goto\(.*\);/)[0];
  let address;
  await runInNewContext('(async () => { ' + navigation + ' })()', {
    page: { goto: url => { address = new URL(url); } }, base: 'http://localhost', ants: 2000, LOOK: 'ember',
  });
  assert.equal(address.pathname, '/cinderhill/painter.html');
  assert.equal(address.search, '?ants=2000&look=ember&labRunSource=agent');
});

test('both seats leave after processing the terminal tick and keep their opposite result cards', () => {
  for (const side of [0, 1]) {
    const exits = [];
    const page = fixture('?room=ABCD&mission=crossing&side=' + side, 'timid', {
      expose: 'host, news', leave: () => exits.push(page.sim.tick),
    });
    const { host, sim } = page;
    sim.cfg.duskTick = 2;
    host.sealed({ through: 2, commands: [[0, 0, 1, 0]] });
    host.run(1); page.news();
    assert.deepEqual(exits, []);
    const timers = [];
    page.runtime.setTimeout = fn => timers.push(fn);
    host.run(1); page.news();
    timers.forEach(fn => fn());
    assert.equal(sim.result, 1);
    assert.deepEqual(exits, [2]);
    assert.equal(page.get('over').classList.contains('on'), true);
    assert.equal(page.get('overTitle').classList.contains('lost'), side === 1);
    assert.equal(page.get('next').textContent, 'A new room');
  }
});

test('a manual versus invite offers the other side in the copy prompt', async () => {
  for (const side of [0, 1]) {
    const page = fixture('?room=ABCD&mission=crossing&side=' + side, 'timid', { manual: true });
    await page.get('roomShare').click();
    const q = page.shared().searchParams;
    assert.equal(q.get('room'), 'ABCD');
    assert.equal(q.get('mission'), 'crossing');
    assert.equal(Number(q.get('side')), 1 - side);
  }
});

test('war setting events and run settings use the same names, distinct from sim 11', () => {
  const events = [];
  let start;
  const page = fixture('?mission=crossing', 'timid', {
    expose: 'set', recorder: { event: (kind, data) => { if (kind === 'setting') events.push(data); }, start: data => { start = data; } },
  });
  page.set.track('view', 'tilt', 'low');
  page.set.track('size', '1.5', '1');
  page.get('play').click();
  assert.deepEqual(events.map(d => [d.name, d.from, d.to]), [['war:view', 'low', 'tilt'], ['war:size', '1', '1.5']]);
  assert.equal(start.mode, 'war');
  for (const e of events) assert.equal(start[e.name], e.to);
  assert.equal(start.view, undefined);
  assert.equal(start.size, undefined);
});

function controls(game, expose = '') {
  const page = fixture('?tutorial=1&seed=1', 'timid', { game, expose: 'current: () => ({ pulses, sim: ' + (game ? 'host.sim' : 'sim') + ' }), nestCam, ' + expose });
  page.get('play').click();
  return { ...page, ...page.current(), api: page.runtime.window.game, surface: page.get('c'), nest: page.get('nest') };
}
const finger = (x, y, id = 1, button = 0) => ({ clientX: x, clientY: y, pointerId: id, button, isPrimary: id === 1, pointerType: button ? 'mouse' : 'touch' });

function ford(tool = 'raid', search = '?tutorial=1&seed=1') {
  const p = fixture(search, 'timid', { width: 390, height: 844,
    expose: 'keyAt, set, guideTick, drawOverlay, current: () => sim, low: () => Object.assign(lens, VIEW.low), fightChips, goal: () => camGoal' });
  p.get('play').click();
  const api = p.runtime.window.game, surface = p.get('c');
  p.low();
  api.setCamera({ x: 79.5, y: 28.5, z: 20 });
  api.setTool(tool);
  return { ...p, api, surface, sim: p.current() };
}

// lab-yur4: the red meat is above (79,23) on screen. The order must end on the ford.
for (const [tool, y, kind] of [['raid', 394, KIND.RAID], ['trail', 394, KIND.FORAGE], ['raid', 422, KIND.RAID]]) {
  test(`north ford: ${tool} at (195,${y})`, () => {
    const { surface, api } = ford(tool);
    surface.pointerdown(finger(195, y));
    surface.pointerup(finger(195, y));
    const log = api.log();
    assert.equal(log.length, 1);
    assert.equal(log[0].kind, kind);
    assert.deepEqual([...log[0].points], [79, 28]);
    api.run(1);
    assert.deepEqual([...api.ends(0)[0]], [79, 28]);
  });
}

for (const [tool, key, y, target] of [['raid', 'Enter', 23, 23], ['trail', ' ', 27, 28]]) {
  test(`keyboard ${tool} uses terrain and carcass priority under a heap`, () => {
    const { sim, keyAt, keyDown, api } = ford(tool);
    if (tool === 'trail') {
      sim.beast[0] = 0;
      sim.beast[1] = 28 * sim.L.sw + 79; // the fallen beetle beside the selected food
      sim.pileCell[0] = y * sim.L.sw + 79;
      sim.pileAmount[0] = 10;
    }
    Object.assign(keyAt, { x: 79, y });
    keyDown(key);
    assert.deepEqual([...api.log()[0].points], [79, target]);
  });
}

test('the Skirmish credits a raid on the raised meat at the north ford', () => {
  const { api, surface, guideTick } = ford('raid', '?seed=1');
  api.order({ type: CMD.TRAIL, kind: KIND.FORAGE, points: [27, 49] });
  api.order({ type: CMD.TRAIL, kind: KIND.RAID, points: [79, 28] });
  api.run(1); guideTick();
  assert.equal(api.tutorial().step, 1);
  surface.pointerdown(finger(195, 394));
  surface.pointerup(finger(195, 394));
  api.run(1); guideTick();
  assert.equal(api.tutorial().step, 2);
});

for (const amount of [0, 1]) test(`the beetle abdomen preserves a ground raid with ${amount} food behind it`, () => {
  const { sim, api, surface, drawOverlay } = ford();
  api.setCamera({ x: 80.5, y: 50, z: 44 });
  sim.beast[0] = 10;
  sim.beast[1] = 38 * sim.L.sw + 80;
  sim.mission = { ...sim.mission, beast: { hp: 10, range: 4 } };
  sim.pileAmount.fill(0);
  sim.pileAmount[0] = amount;
  sim.pileCell[0] = 36 * sim.L.sw + 78;
  drawOverlay(1000);
  surface.pointerdown(finger(150, 302));
  surface.pointerup(finger(150, 302));
  assert.deepEqual([...api.log()[0].points], [78, 33]);
});

for (const [name, mode, events, expected] of [
  ['hill drag pans', 'hill', ['down', 'move', 'up'], []],
  ['draw drag starts on terrain', 'draw', ['down', 'move', 'up'], [[79, 23, 74, 23]]],
  ['second finger cuts the stroke', 'draw', ['down', 'move', 'second', 'pinch', 'lift', 'up'], []],
  ['later chip press leaves the pinch active', 'draw', ['down', 'second', 'chip', 'pinch', 'lift', 'up'], []],
  ['chip over heap takes the tap', 'hill', ['chip'], []],
  ['stale stroke cannot replace a heap tap', 'draw', ['down', 'move', 'replace', 'up'], [[79, 28]]],
]) {
  test('heap gesture: ' + name, () => {
    const { surface, api, set, fightChips, goal } = ford();
    const get = set.get;
    set.get = key => key === 'finger' ? mode : get(key);
    const start = finger(195, 394), end = finger(115, 394), second = finger(300, 394, 2);
    for (const event of events) {
      switch (event) {
        case 'down': surface.pointerdown(start); break;
        case 'move': surface.pointermove(end); break;
        case 'up': surface.pointerup(end); break;
        case 'second': surface.pointerdown(second); break;
        case 'pinch': surface.pointermove(finger(350, 394, 2)); break;
        case 'lift': surface.pointerup(finger(350, 394, 2)); break;
        case 'replace': {
          const fresh = { ...start, pointerId: 4 };
          surface.pointerdown(fresh); surface.pointerup(fresh);
          break;
        }
        case 'chip': {
          const press = events.length === 1 ? start : finger(195, 394, 3);
          fightChips.push({ x: 195, y: 394, f: { x: 90, y: 11 } });
          surface.pointerdown(press); surface.pointerup(press);
          assert.equal(goal().x, 90);
          break;
        }
      }
    }
    assert.deepEqual(Array.from(api.log(), o => [...o.points]), expected);
    if (events.includes('pinch')) assert.ok(api.camera().z > 20);
    if (mode === 'hill' && events.includes('move')) assert.ok(api.camera().x > 79.5);
  });
}

test('the colony page follows an ant standing on food and a second tap releases her', () => {
  const { api, sim, surface, toScreen } = controls(true);
  const cell = sim.pileCell.find((c, i) => sim.pileAmount[i] > 0);
  const x = cell % sim.L.sw + 0.5, y = Math.floor(cell / sim.L.sw) + 0.5;
  sim.x[0] = x * 256; sim.y[0] = y * 256; sim.layer[0] = 0;
  api.setCamera({ x, y, z: 20 });
  const point = toScreen(x, y, 0.1), e = finger(point.x, point.y);
  surface.pointerdown(e); surface.pointerup(e);
  assert.equal(api.following().i, 0);
  surface.pointerdown(e); surface.pointerup(e);
  assert.equal(api.following(), null);
});

test('a fight chip click after a missed mouse lift discards the stale trail', () => {
  const { api, surface, toScreen, fightChips } = controls(false, 'fightChips');
  api.setTool('trail');
  const mouse = (x, y) => ({ ...finger(x, y), pointerType: 'mouse' });
  const { x, y } = toScreen(36.5, 56.5);
  surface.pointerdown(mouse(x, y));
  surface.pointermove(mouse(x + 80, y));
  fightChips.push({ x: 80, y: 200, f: { x: 80, y: 38 } });
  surface.pointerdown(mouse(80, 200));
  surface.pointerup(mouse(80, 200));
  assert.equal(api.log().length, 0);
});

for (const game of [false, true]) {
  const name = game ? 'colony' : 'war';
  test(name + ' replaces the entire trail after a missed lift', () => {
    const { api, surface, toScreen } = controls(game);
    api.setTool('trail');
    const [x, y] = game ? [128, 128] : [36, 57]; // outside the snap distance of the seeds
    const at = dx => { const p = toScreen(x + dx + 0.5, y + 0.5); return finger(p.x, p.y); };
    surface.pointerdown(at(0));
    surface.pointermove(at(2));
    surface.pointermove(at(4));
    // The lift never arrived. A new primary drag starts one cell to the left.
    surface.pointerdown(at(-1));
    surface.pointerup(at(-5));
    const log = api.log();
    assert.equal(log.length, 1);
    assert.deepEqual([...log[0].points], [x - 1, y, x - 5, y]);
  });

  test(name + ' cancels a stroke when a second finger lands on the other canvas', () => {
    const { api, surface, nest, toScreen } = controls(game);
    api.setNest(true);
    const { x, y } = game ? toScreen(128.5, 128.5) : toScreen(36.5, 56.5);
    surface.pointerdown(finger(x, y));
    surface.pointermove(finger(x + 100, y));
    nest.pointerdown(finger(400, 250, 2));
    nest.pointerup(finger(400, 250, 2));
    surface.pointerup(finger(x + 100, y));
    assert.equal(api.log().length, 0);
    if (game) api.setTool('dig'); else api.setNestTool('tunnel');
    nest.pointerdown(finger(400, 250));
    surface.pointerdown(finger(x, y, 2));
    surface.pointerup(finger(x, y, 2));
    nest.pointerdown(finger(400, 250, 3)); // first finger still down
    nest.pointerup(finger(490, 250, 3));
    nest.pointerup(finger(400, 250));
    assert.equal(api.log().length, 0);
  });
  test(name + ' ignores secondary nest clicks and includes the release segment of the next drag', () => {
    const { api, nest, nestCam } = controls(game);
    api.setNest(true);
    if (game) api.setTool('dig'); else api.setNestTool('tunnel');
    nest.pointerdown(finger(400, 250, 1, 2)); nest.pointerup(finger(400, 250, 1, 2));
    assert.equal(api.log().length, 0);
    nest.pointerdown(finger(400, 250)); nest.pointerup(finger(520, 250));
    const cells = api.log().at(-1).cells, xs = cells.filter((_, i) => i % 2 === 0);
    assert.ok(Math.max(...xs) - Math.min(...xs) >= Math.floor(120 / nestCam.z));
  });
  test(name + ' bounds a long nest drag to the cells the orders can carry', () => {
    const { api, nest } = controls(game);
    api.setNest(true);
    if (game) api.setTool('dig'); else api.setNestTool('tunnel');
    nest.pointerdown(finger(250, 120));
    for (let i = 0; i < 20; i++) nest.pointermove(finger(i % 2 ? 250 : 750, 120 + 24 * i));
    nest.pointerup(finger(250, 600));
    const log = api.log();
    assert.equal(log.length, game ? 4 : 1);
    assert.ok(log.every(o => o.cells.length === 512));
  });
  test(name + ' picks a wide badge at its ends and ignores points above it', () => {
    const p = controls(game, game ? 'trails: () => stats.trails' : '');
    if (game) {
      p.host.order({ type: p.runtime.CMD.TRAIL, points: [128, 128, 133, 128] });
      p.host.step(); p.hud();
      Object.assign(p.trails()[0], { on: 123, want: 500 });
    } else {
      p.api.order({ type: CMD.TRAIL, kind: KIND.FORAGE, points: [40, 56] }); p.api.run(1);
      p.api.setTool('camera'); p.api.select(-1); p.trailMesh();
      p.sim.trDry[0] = 0; p.sim.crew[0] = 123; p.sim.want[0] = 500;
    }
    const m = p.trailMid.values().next().value, { x, y } = p.toScreen(m.x, m.y, 1.6);
    p.pickTrailAt(x, y - 23); assert.equal(p.select(), -1);
    p.pickTrailAt(x + 37, y); assert.ok(p.select() >= 0);
  });
}

test('colony settles alarm, dig and crew sounds after the host accepts or rejects each order', () => {
  const p = controls(true);
  const accepted = (send, ok) => {
    p.tones.length = 0; send(); p.settle();
    const entry = p.host.log.at(-1);
    assert.equal(p.tones.length, 0, entry.type + ' still queued');
    p.host.step(); p.settle();
    assert.equal(entry.state, ok ? 'applied' : 'rejected');
    assert.equal(p.tones.length, 1);
    assert.equal(p.tones[0][0] === 150, !ok);
  };
  const alarm = () => p.act({ type: 'alarm', phase: 'start', ...p.toScreen(128.5, 128.5) });
  const c = 128 * p.sim.L.sw + 128;
  p.sim.mat[c] = 4; accepted(alarm, false);
  p.sim.mat[c] = 0; accepted(alarm, true);
  p.api.setTool('dig');
  const dig = y => { const e = finger(512, 26 + (y + 0.5) * p.nestCam.z); p.nest.pointerdown(e); p.nest.pointerup(e); };
  accepted(() => dig(13), false);
  accepted(() => dig(20), true);
  const trail = () => p.host.order({ type: p.runtime.CMD.TRAIL, points: [128, 128, 133, 128] });
  trail(); p.host.step(); p.hud();
  accepted(() => p.get('crewPlus').click(), true);
  for (let i = 0; i < 4; i++) trail(); // The selected trail will be replaced before this crew order applies.
  accepted(() => p.get('crewPlus').click(), false);
});

test('colony pulses follow the accepted paths when the sim erases loops on two strokes in one tick', () => {
  const p = controls(true);
  for (const dy of [0, 1]) {
    const points = [128, 133, 130].map(x => { const q = p.toScreen(x + 0.5, 128.5 + dy); return [q.x, q.y]; });
    p.act({ type: 'order', tool: 'trail', points });
  }
  p.host.step(); p.settle();
  assert.deepEqual(Array.from(p.pulses, q => Array.from(q.pts)), [[128, 128, 129, 128, 130, 128], [128, 129, 129, 129, 130, 129]]);
});

test('a war tap pulses along the path the sim took from the door', () => {
  const p = controls(false);
  const seed = p.toScreen(27.5, 49.5);
  p.pickTrailAt(seed.x, seed.y); p.api.run(1);
  assert.deepEqual(Array.from(p.pulses[0].pts.slice(0, 2)), [36, 56]);
  assert.deepEqual(Array.from(p.pulses[0].pts.slice(-2)), [27, 49]);
});

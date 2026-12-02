// The page's expected hash (quick.js) must be what Node computes, or the page and the phone check would
// report a false mismatch.
import assert from 'node:assert/strict';
import test from 'node:test';
import { EXPECTED, EXPECTED_COLONY, quick, quickColony } from '../quick.js';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { CG, CMD, KIND, REASON, TRAILS } from '../war/sim.js';
import { decodeOrder, roomSim } from '../war/wire.js';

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
function fixture(search = '', rival = 'timid') {
  const elements = new Map(), values = new Map();
  const canvas = new Proxy({}, { get: (_, key) => key === 'createImageData' ? (w, h) => ({ data: new Uint8Array(w * h * 4) }) : noop });
  const element = () => ({
    children: [], dataset: {}, style: {}, parentElement: { classList: { toggle: noop } },
    firstElementChild: { style: {} }, classList: { add: noop, remove: noop, toggle: noop },
    setAttribute: noop, append(...items) { this.children.push(...items); },
    addEventListener(type, callback) { this[type] = callback; },
    querySelector: element, querySelectorAll: () => [], getContext: () => canvas,
    getBoundingClientRect: () => ({ width: 1024, height: 768 }),
  });
  const get = id => { if (!elements.has(id)) elements.set(id, element()); return elements.get(id); };
  const document = { body: element(), createElement: element, getElementById: get, querySelector: get, querySelectorAll: () => [] };
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  const location = new URL('https://fixture.invalid/cinderhill/' + search);
  let shared; const sent = [];
  const actual = Object.fromEntries(imports.flatMap(([, names], i) => names.split(', ').map(name => [name, modules[i][name]])));
  const runtime = {
    ...actual, document, location, window: {}, URLSearchParams, URL, localStorage: storage, innerWidth: 1024,
    innerHeight: 768, devicePixelRatio: 1, performance: { now: () => 1000 },
    addEventListener: noop, requestAnimationFrame: noop, setTimeout: noop, clearTimeout: noop, onLeave: noop, playZoom: noop, hubLink: noop, keyBoard: () => ({ update: noop }), keyFocus: () => false,
    sound: () => ({ hold: noop, release: noop, tone: noop }),
    lab: () => ({ notice: noop, toggle: noop, event: noop, end: noop }),
    settings: (_, defs) => ({ ids: Object.keys(defs), panel: () => noop, get: id => id === 'rival' ? rival : defs[id].def }),
    roomLink: ({ host }) => { host().send = text => sent.push(decodeOrder(JSON.parse(text).cmd.ints)); return {}; }, shareLink: href => { shared = href; return 'copied'; },
    GameRenderer: { create: () => null },
  };
  const page = runInNewContext(source.replace(/^import .*$/gm, '') + '\n({ sim, pickTrailAt, trailMesh, trailMid, toScreen, finish, needLine, select: () => sel })', runtime);
  return { ...page, get, values, sent, shared: () => new URL(shared) };
}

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

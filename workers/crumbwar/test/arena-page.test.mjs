import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { apiBase, connectDuel, recordingFields } from '../public/crumbwar/duels/haul/transport.js';
import { HAUL_VERSION, packFrame } from '../public/crumbwar/haul/wire.js';
import { createHaul } from '../public/crumbwar/haul/sim.js';

function globals(t, values) {
  for (const [key, value] of Object.entries(values)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    t.after(() => before ? Object.defineProperty(globalThis, key, before) : delete globalThis[key]);
  }
}
function transport(t, kind = 'ranked') {
  const sockets = [], states = [], phases = [], ended = [], faults = [];
  class Socket {
    static OPEN = 1;
    readyState = 1;
    sent = [];
    constructor(url) { this.url = url; sockets.push(this); }
    close() { this.readyState = 3; }
    send(data) { this.sent.push(data); }
    receive(data) { this.onmessage({ data: typeof data === 'string' ? data : JSON.stringify(data) }); }
  }
  globals(t, { location: new URL('https://example.org/crumbwar/duels/haul/'), WebSocket: Socket });
  t.mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now: 10000 });
  const match = { id: crypto.randomUUID(), kind };
  const client = connectDuel(match, {
    onState: (state, seat) => states.push([state.tick, seat]), onStatus() {}, onEvent() {},
  }, { phase: p => phases.push(p), result: (...args) => ended.push(args), lost: code => faults.push(code) });
  t.after(() => client.close());
  return { client, sockets, states, phases, ended, faults, match };
}

test('the duel transport only accepts the assigned seat and round and reports a settled outcome once', t => {
  const { client, sockets: [ws], match, ended, phases } = transport(t);
  assert.equal(ws.url.pathname, apiBase + 'play');
  assert.equal(ws.url.searchParams.get('match'), match.id);
  assert.equal(ws.url.searchParams.get('v'), String(HAUL_VERSION));
  assert.equal(ws.url.protocol, 'wss:');
  const frame = packFrame(createHaul(), 1, [true, true], []);
  ws.receive(frame);
  assert.equal(client.allocate(5), false);
  ws.receive({ kind: 'welcome', seat: 1, mode: 'ranked' });
  ws.receive({ kind: 'waiting' });
  assert.equal(client.spend('grip'), false);
  ws.receive(frame);
  assert.equal(client.allocate(5), true);
  assert.equal(client.spend('rush'), true);
  assert.deepEqual(ws.sent, ['[1,"pull",5]', '[1,"spend","rush"]']);
  ws.receive({ kind: 'reconnecting' });
  assert.equal(client.spend('rush'), false);
  ws.receive(frame);
  assert.deepEqual(phases, ['waiting', 'playing', 'reconnecting', 'playing']);
  ws.receive({ kind: 'result', reason: 'forfeit', winner: 1 });
  ws.receive({ kind: 'result', reason: 'forfeit', winner: 1 });
  assert.deepEqual(ended, [['forfeit', 1, 1]]);
  assert.equal(client.allocate(6), false);
});

test('a lost socket retries the same seat, discards old input and stops when another tab owns it', t => {
  const { client, sockets, states, faults } = transport(t, 'invite');
  const welcome = { kind: 'welcome', seat: 0, mode: 'invite' };
  const frame = packFrame(createHaul(), 1, [true, true], []);
  sockets[0].receive(welcome); sockets[0].receive(frame);
  sockets[0].onclose({ code: 1006 });
  assert.equal(client.spend('grip'), false);
  t.mock.timers.tick(1000);
  assert.equal(sockets[1].url.href, sockets[0].url.href);
  sockets[0].receive(frame);
  sockets[1].receive(frame);
  assert.equal(states.length, 1);
  sockets[1].receive(welcome); sockets[1].receive(frame);
  assert.deepEqual(states, [[0, 0], [0, 0]]);
  assert.deepEqual(sockets[1].sent, []);
  sockets[1].onclose({ code: 4001 });
  t.mock.timers.tick(30000);
  assert.deepEqual(faults, [4001]);
  assert.equal(sockets.length, 2);
});

test('a Practice seat cannot become a ranked recording', t => {
  const { sockets, faults } = transport(t, 'practice');
  sockets[0].receive({ kind: 'welcome', seat: 1, mode: 'ranked' });
  assert.deepEqual(faults, [1008]);
  assert.deepEqual(recordingFields('practice'), { mode: 'haul-practice', rivalMode: 'practice', ratingEligible: false });
  assert.deepEqual(recordingFields('invite'), { mode: 'haul-invite', rivalMode: 'rival', ratingEligible: false });
});

test('opening the lobby reads the board without creating a guest, and the queue retains priority through the bot offer', async t => {
  const elements = new Map(), calls = [];
  function element() {
    return {
      hidden: false, value: '', children: [],
      append(...children) { this.children.push(...children); },
      replaceChildren(...children) { this.children = children; },
      querySelectorAll() { return []; }, querySelector() { return null; },
    };
  }
  function get(id) { if (!elements.has(id)) elements.set(id, element()); return elements.get(id); }
  const snap = { profile: { alias: 'Sugar Ant', publicAlias: false, rating: 1500, games: 0, provisional: true },
    board: [], recent: [], queued: false, waitMs: 0, botOffered: false, match: null, invite: null };
  let guest = false;
  globals(t, { location: new URL('https://example.org/crumbwar/duels/haul/'), addEventListener() {},
    document: { getElementById: get, createElement: element, hidden: false }, fetch: async (url, opts) => {
      const action = url.slice(apiBase.length);
      calls.push([opts.method, action]);
      if (action === 'status' && !guest) return new Response(null, { status: 401 });
      if (action === 'guest') guest = true;
      if (action === 'join') snap.queued = true;
      if (action === 'fallback') snap.queued = false;
      return Response.json(action === 'board' ? { board: [] } : snap);
    },
  });
  const hooks = registerHooks({ resolve(spec, context, next) {
    if (spec.startsWith('/kit/')) return next(new URL('../../../experiments' + spec, import.meta.url).href, context);
    return next(spec, context);
  } });
  t.after(() => hooks.deregister());
  t.mock.timers.enable({ apis: ['setTimeout'] });
  await import('../public/crumbwar/duels/haul/lobby.js');
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(calls, [['GET', 'status'], ['GET', 'board']]);
  assert.equal(get('choices').hidden, false);
  assert.equal(get('your-rating').hidden, true);
  await get('ranked').onclick();
  assert.deepEqual(calls.slice(-2), [['POST', 'guest'], ['POST', 'join']]);
  assert.equal(get('queue').hidden, false);
  assert.equal(get('fallback').hidden, true);
  snap.waitMs = 16000; snap.botOffered = true;
  t.mock.timers.tick(1500);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(get('fallback').hidden, false);
  assert.deepEqual(calls.slice(-1), [['GET', 'status']]);
  await get('fallback').onclick();
  assert.deepEqual(calls.slice(-1), [['POST', 'fallback']]);
  assert.equal(get('queue').hidden, true);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { connectHaul } from '../public/crumbwar/haul/transport.js';
import { packFrame, unpackFrame } from '../public/crumbwar/haul/wire.js';
import { createHaul } from '../public/crumbwar/haul/sim.js';

for (const second of ['server kick', 'one-way timeout']) {
  test(`commands require an admitted frame; lag resumes once and stops on a second ${second}`, t => {
    t.mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now: 100000 });
    const sockets = [], statuses = [];
    class Socket {
      static OPEN = 1;
      readyState = 1;
      sent = [];
      constructor(url) { this.url = url; sockets.push(this); }
      send(data) { this.sent.push(data); }
      close(code) { this.code = code; this.readyState = 3; }
      receive(data) { this.onmessage({ data }); }
    }
    for (const [name, value] of Object.entries({ WebSocket: Socket, location: new URL('http://localhost/crumbwar/haul/') })) {
      const descriptor = Object.getOwnPropertyDescriptor(globalThis, name);
      Object.defineProperty(globalThis, name, { value, configurable: true });
      t.after(() => descriptor ? Object.defineProperty(globalThis, name, descriptor) : delete globalThis[name]);
    }
    const peer = connectHaul({ onStatus: s => statuses.push(s), onState() {}, onEvent() {} });
    t.after(() => peer.close());
    const first = sockets[0];
    assert.equal(peer.allocate(1), false);
    assert.equal(peer.spend('grip'), false);
    assert.deepEqual(first.sent, []);
    const welcome = JSON.stringify({ kind: 'welcome', room: 'enam-0', seat: 0, token: '1234567812345678' });
    const frame = packFrame(createHaul(), 1, [true, false], []);
    first.receive(frame);
    first.receive('{"kind":"waiting"}');
    assert.deepEqual(first.sent, [], 'no round exists before this socket admits our seat');
    assert.deepEqual(statuses, ['connecting']);
    first.receive(welcome);
    first.receive(frame);
    assert.deepEqual(first.sent, []);
    assert.equal(peer.allocate(4.5), false);
    assert.equal(peer.spend('__proto__'), false);
    assert.equal(peer.allocate(17), true);
    assert.equal(peer.spend('rush'), true);
    assert.deepEqual(first.sent, ['[1,"pull",17]', '[1,"spend","rush"]']);
    for (let i = 0; i < 4; i++) t.mock.timers.tick(3000);
    assert.equal(first.code, 4004);
    t.mock.timers.tick(250);
    assert.equal(sockets[1].url.searchParams.get('resume'), '1234567812345678');
    first.onclose({ code: 1006 });
    sockets[1].receive(welcome);
    sockets[1].receive(frame);
    for (let i = 0; i < 5; i++) {
      t.mock.timers.tick(3000);
      sockets[1].receive('{"kind":"pong"}');
    }
    assert.deepEqual(sockets[1].sent, Array(5).fill('p'));
    assert.equal(sockets.length, 2);
    assert.equal(statuses.at(-1), 'connected');
    if (second === 'server kick') sockets[1].onclose({ code: 4006 });
    else {
      for (let i = 0; i < 4; i++) t.mock.timers.tick(3000);
      assert.equal(sockets[1].code, 4006, 'the page stops retrying even without a peer FIN');
    }
    t.mock.timers.tick(5000);
    assert.equal(statuses.at(-1), 'lost');
    assert.equal(sockets.length, 2, 'a second lag kick requires explicit play');
  });
}

test('a self-contained frame restores every accepted decision, score, grip and quantized ant position', () => {
  const state = createHaul(7);
  state.tick = 105;
  const events = [];
  for (const tick of [100, 104, 105]) {
    for (const seat of [0, 1]) {
      for (let n = 0; n <= 20; n++) {
        events.push({ tick, type: 'slider', seat, pull: n }, { tick, type: 'grip', seat, count: n });
      }
      for (const effect of ['rush', 'grip']) events.push({ tick, type: 'spend', seat, effect, cost: 3 });
    }
    for (const left of [0, 1, 20]) for (const right of [0, 10, 20]) {
      events.push({ tick, type: 'majority', dir: Math.sign(right - left), grips: [left, right] });
    }
    for (const kind of ['sugar', 'cracker']) {
      events.push({ tick, type: 'bank', seat: 0, crew: null, kind, value: 12, banks: [63, 32] });
    }
    events.push({ tick, type: 'horn', winner: null, banks: [32, 32] });
  }
  state.pull = [4, 17];
  state.effects = [{ rush: 0, grip: 446 }, { rush: 209, grip: 0 }];
  state.mode = 'practice';
  for (const team of state.crews) for (let i = 2; i < team.length; i += 2) {
    team[i] = { job: 'haul', phase: 'approach', x: 1 - i / 17, y: i / 23 };
  }
  const { state: decoded, events: decodedEvents } = unpackFrame(JSON.parse(packFrame(state, 1, [true, false], events)));
  assert.deepEqual(decodedEvents, events);
  for (const key of ['pull', 'effects', 'mode']) assert.deepEqual(decoded[key], state[key]);
  for (const seat of [0, 1]) {
    assert.equal(decoded.crews[seat].length, 20);
    for (const [i, ant] of state.crews[seat].entries()) {
      const restored = decoded.crews[seat][i];
      assert.equal(restored.job, ant.job);
      assert.equal(restored.phase, ant.phase);
      assert.ok(Math.abs(restored.x - ant.x) <= 0.000501 && Math.abs(restored.y - ant.y) <= 0.000501);
    }
  }
});

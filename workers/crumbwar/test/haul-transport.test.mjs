import test from 'node:test';
import assert from 'node:assert/strict';
import { connectHaul } from '../public/crumbwar/haul/transport.js';
import { packFrame, unpackFrame } from '../public/crumbwar/haul/wire.js';
import { createHaul } from '../public/crumbwar/haul/sim.js';

for (const second of ['server kick', 'one-way timeout']) {
  test(`opening commands wait for a seat; lag resumes once and stops on a second ${second}`, t => {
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
    peer.order(1, 'sugar');
    assert.deepEqual(first.sent, []);
    const welcome = JSON.stringify({ kind: 'welcome', room: 'enam-0', seat: 0, token: '1234567812345678' });
    const frame = packFrame(createHaul(), 1, [true, false], []);
    first.receive(frame);
    first.receive('{"kind":"waiting"}');
    assert.deepEqual(first.sent, [], 'no round exists before this socket admits our seat');
    assert.deepEqual(statuses, ['connecting']);
    first.receive(welcome);
    first.receive(frame);
    assert.deepEqual(first.sent, ['[1,1,"sugar"]']);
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

test('a complete packet replays every switch, grip, majority and bank in order', () => {
  const state = createHaul(7);
  state.tick = 105;
  const events = [];
  for (const tick of [100, 104, 105]) {
    for (const seat of [0, 1]) for (const crew of [0, 1]) {
      for (const previous of ['idle', 'haul', 'sugar']) for (const job of ['haul', 'sugar']) {
        if (job !== previous) events.push({ tick, type: 'order', seat, crew, previous, job });
      }
      for (const attached of [true, false]) events.push({ tick, type: 'grip', seat, crew, attached });
    }
    for (const left of [0, 1, 2]) for (const right of [0, 1, 2]) {
      events.push({ tick, type: 'majority', dir: Math.sign(right - left), grips: [left, right] });
    }
    events.push({ tick, type: 'bank', seat: 0, crew: 1, kind: 'sugar', value: 1, banks: [1, 0] });
  }
  const packet = JSON.parse(packFrame(state, 1, [true, false], events));
  assert.deepEqual(unpackFrame(packet).events, events);
});

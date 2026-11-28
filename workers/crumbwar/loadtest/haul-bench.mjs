// Each table is a separate two-seat Room. Measure the aggregate cost of advancing them one tick.
// Network and storage latency are excluded. The sockets consume exactly the strings the room sends.
import assert from 'node:assert/strict';
import { unpackFrame } from '../public/crumbwar/haul/wire.js';
import { performance } from 'node:perf_hooks';
import { HaulRoom } from '../src/haul-room.mjs';
import { createHaul, HZ } from '../public/crumbwar/haul/sim.js';

function run(tables, scenario, cloth) {
  let bytes = 0, steps = 0, simulatedMs = 0, peakClientSecond = 0;
  const clientCount = tables * 2;
  const wireWindow = new Uint32Array(clientCount);
  const buckets = Array.from({ length: HZ }, () => new Uint32Array(clientCount));
  let bucket = buckets[0], rimSwitches = 0;
  const realNow = Date.now;
  Date.now = () => simulatedMs;
  try {
    const rooms = Array.from({ length: tables }, (_, table) => {
      const host = { name: 'bench', stat: { bytesOut: 0, msgsOut: 0, msgsIn: 0 }, sent: {}, report() {} };
      const room = new HaulRoom(host);
      for (const seat of [0, 1]) {
        const ws = { send(message) {
          const length = Buffer.byteLength(message);
          bytes += length;
          const client = table * 2 + seat, wire = length + (length < 126 ? 2 : 4);
          wireWindow[client] += wire;
          bucket[client] += wire;
        } };
        room.clients.set(ws, { ws, seat, tokens: 20, refill: 0, heard: 0 });
      }
      return room;
    });
    const start = performance.now();
    for (let sample = 0; sample < 8; sample++) {
      simulatedMs += 1000; // allow the result card to be read before both players vote
      wireWindow.fill(0);
      for (const bin of buckets) bin.fill(0);
      for (const [i, r] of rooms.entries()) {
        r.round++;
        const seed = Math.imul(1 + sample * 100 + i, 2654435761) >>> 0;
        const layout = scenario === 'ceiling' && sample % 2 === 0 ? 'short-haul' : 'short-sugar';
        r.state = createHaul(seed, { layout, round: r.round });
        r.groove = cloth ? [-1, 1] : [0, 0];
        // Largest cloth snapshot: a fifth game with grooves reaching both nests.
        if (cloth) r.state.series = { game: 5, wins: [2, 2], draws: 0, groove: r.groove, finished: false };
        r.finishedAt = null;
        r.broadcast();
      }
      for (let tick = 0; tick < rooms[0].state.difficulty.roundTicks; tick++) {
        simulatedMs += 1000 / HZ;
        for (const room of rooms) {
          if (scenario === 'ceiling') {
            for (const c of room.clients.values()) {
              if (tick === 0) {
                for (const crew of [0, 1]) room.message(c.ws, JSON.stringify([room.round, crew, 'haul']));
              } else if (tick === 6 * HZ) {
                // Both seats spend their full saved burst, then sustain 10 switches/s each.
                for (let j = 0; j < 20; j++) room.message(c.ws, JSON.stringify([room.round, 1, j % 2 ? 'haul' : 'sugar']));
              } else if (tick > 6 * HZ && tick % 2 === 0) {
                const job = tick % 4 === 0 ? 'sugar' : 'haul';
                if (job === 'sugar' && room.state.crews[c.seat][1].phase === 'grip') rimSwitches++;
                room.message(c.ws, JSON.stringify([room.round, 1, job]));
              }
            }
          } else if (tick % 10 === 0) for (const c of room.clients.values()) {
            if (tick % (HZ * 3) === 0) room.message(c.ws, 'p');
            for (const [crew, current] of room.state.crews[c.seat].entries()) {
              // A sugar order keeps running. At a contested table switch the second
              // crew every five seconds, alternating a stalemate and a moving cracker.
              const haul = scenario === 'contest' && room.state.cracker.owner === null &&
                (crew === 0 || (Math.floor(tick / (HZ * 5)) + c.seat) % 2 === 0);
              const job = haul ? 'haul' : 'sugar';
              if (current.job !== job) room.message(c.ws, JSON.stringify([room.round, crew, job]));
            }
          }
          room.tick();
        }
        steps++;
        peakClientSecond = Math.max(peakClientSecond, ...wireWindow);
        bucket = buckets[steps % HZ];
        for (let i = 0; i < clientCount; i++) {
          wireWindow[i] -= bucket[i];
          bucket[i] = 0;
        }
      }
    }
    const meanTickMs = (performance.now() - start) / steps;
    const bytesPerClientSecond = bytes / (tables * 2 * steps / HZ);
    const withinBytes = peakClientSecond < 2000 && (scenario === 'ceiling'
      ? rimSwitches > tables * 100
      : bytesPerClientSecond < (tables === 6 ? 1200 : 1800));
    const pass = withinBytes && (tables !== 6 || meanTickMs < 1);
    return { tables, people: tables * 2, ants: tables * 40, scenario, cloth, seconds: steps / HZ, bytesPerClientSecond, peakClientSecond, rimSwitches, meanTickMs, pass };
  } finally { Date.now = realNow; }
}
// Pace the burst so the redirected crew grips again between pairs. Each tick
// exercises the real room's admission bucket, orders, simulation and encoding.
function pacedSeries() {
  let now = 0;
  const realNow = Date.now;
  Date.now = () => now;
  try {
    const received = [];
    const room = new HaulRoom({ stat: { bytesOut: 0, msgsOut: 0, msgsIn: 0 }, report() {},
      kick() { assert.fail('the paced workload must be accepted'); } });
    room.round = 5;
    room.state = createHaul(0xffffffff, { round: room.round, layout: 'short-haul' });
    room.state.cracker.x = 0.1;
    room.groove = [-1, 1];
    room.state.series = { game: 5, wins: [2, 2], draws: 0, groove: room.groove, finished: false };
    for (const seat of [0, 1]) {
      const ws = { send(message) { if (seat === 0) received.push(message); } };
      room.clients.set(ws, { ws, seat, tokens: 20, refill: now, heard: now });
      for (const crew of [0, 1]) room.message(ws, JSON.stringify([room.round, crew, 'haul']));
    }
    const tick = () => { now += 1000 / HZ; room.tick(); };
    for (let i = 0; i < 100; i++) tick();
    received.length = 0;
    for (let i = 0; i < HZ; i++) {
      if (i < 12 || i === 15 || i === 19) {
        assert.deepEqual(room.state.grips, [2, 2]);
        for (const ws of room.clients.keys()) for (const job of ['sugar', 'haul']) {
          room.message(ws, JSON.stringify([room.round, 1, job]));
        }
      }
      tick();
    }
    const orders = received.flatMap(message => unpackFrame(JSON.parse(message)).events)
      .filter(e => e.type === 'order').length;
    assert.equal(orders, 56);
    assert.equal(received.length, 4);
    const peakClientSecond = received.reduce((sum, msg) => {
      const length = Buffer.byteLength(msg);
      return sum + length + (length < 126 ? 2 : 4);
    }, 0);
    return { scenario: 'paced', cloth: true, game: 5, orders, peakClientSecond, pass: peakClientSecond < 2000 };
  } finally { Date.now = realNow; }
}

const paced = pacedSeries();
console.log(JSON.stringify(paced));
if (!paced.pass) process.exitCode = 1;
for (const cloth of [false, true]) for (const tables of [6, 30]) {
  for (const scenario of ['contest', 'sugar', 'ceiling']) {
    const result = run(tables, scenario, cloth);
    console.log(JSON.stringify(result));
    if (!result.pass) process.exitCode = 1;
  }
}

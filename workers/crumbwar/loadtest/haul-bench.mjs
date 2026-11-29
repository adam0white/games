// Each table is a separate two-seat Room. Measure the aggregate cost of advancing them one tick.
// Network and storage latency are excluded. The sockets consume exactly the strings the room sends.
import assert from 'node:assert/strict';
import { unpackFrame } from '../public/haul/play/wire.js';
import { performance } from 'node:perf_hooks';
import { HaulRoom } from '../src/haul-room.mjs';
import { BotScheduler } from '../src/haul-bot-scheduler.mjs';
import { createHaul, HZ } from '../public/haul/play/sim.js';

function run(tables, scenario, cloth) {
  let bytes = 0, steps = 0, liveRoomSteps = 0, lockedRoomSteps = 0, simulatedMs = 0, peakClientSecond = 0;
  const clientCount = tables * 2;
  const wireWindow = new Uint32Array(clientCount);
  const buckets = Array.from({ length: HZ }, () => new Uint32Array(clientCount));
  let bucket = buckets[0], acceptedSliders = 0, acceptedSpends = 0, opposedTicks = 0;
  const realNow = Date.now;
  Date.now = () => simulatedMs;
  try {
    const rooms = Array.from({ length: tables }, (_, table) => {
      const host = { name: 'bench', stat: { bytesOut: 0, msgsOut: 0, msgsIn: 0 }, sent: {}, report() {} };
      const room = new HaulRoom(host);
      const record = room.emit;
      room.emit = event => {
        if (event.type === 'slider') acceptedSliders++;
        if (event.type === 'spend') acceptedSpends++;
        record(event);
      };
      for (const seat of [0, 1]) {
        const ws = { send(message) {
          const length = Buffer.byteLength(message);
          const client = table * 2 + seat, wire = length + (length < 126 ? 2 : 4);
          bytes += wire;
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
        r.wallTicks = 0;
        const seed = Math.imul(1 + sample * 100 + i, 2654435761) >>> 0;
        const layout = scenario === 'ceiling' && sample % 2 === 0 ? 'short-haul' : 'short-sugar';
        r.state = createHaul(seed, { layout, round: r.round });
        r.groove = cloth ? [-1, 1] : [0, 0];
        // Largest cloth snapshot: a fifth game with grooves reaching both nests.
        if (cloth) r.state.series = { game: 5, wins: [2, 2], draws: 0, groove: r.groove, finished: false };
        r.bots = new BotScheduler(['rival', 'rival'], r.state, r.round);
        r.finishedAt = null;
        r.broadcast();
      }
      for (let tick = 0; rooms.some(room => !room.state.result); tick++) {
        simulatedMs += 1000 / HZ;
        for (const room of rooms) {
          if (room.state.result) continue;
          liveRoomSteps++;
          if (room.state.cracker.owner !== null) lockedRoomSteps++;
          if (scenario === 'ceiling') {
            for (const c of room.clients.values()) {
              if (tick === 0) room.message(c.ws, JSON.stringify([room.round, 'pull', 20]));
              else if (tick === 6 * HZ) {
                // Both seats exhaust a saved burst then sustain 10 slider moves/s.
                for (let j = 0; j < 20; j++) room.message(c.ws, JSON.stringify([room.round, 'pull', j % 2 ? 20 : 0]));
              } else if (tick > 6 * HZ && tick % 2 === 0) {
                room.message(c.ws, JSON.stringify([room.round, 'pull', tick % 4 ? 20 : 0]));
              }
            }
          } else if (tick % 10 === 0) for (const c of room.clients.values()) {
            if (tick % (HZ * 3) === 0) room.message(c.ws, 'p');
            if (scenario === 'tally' && tick === 0 && c.seat === 0) {
              room.message(c.ws, JSON.stringify([room.round, 'pull', 20]));
            }
            if (scenario === 'contest') {
              const leg = Math.floor(tick / (HZ * 5));
              const pull = (leg + c.seat) % 2 === 0 ? 15 : 8;
              if (room.state.pull[c.seat] !== pull) room.message(c.ws, JSON.stringify([room.round, 'pull', pull]));
              if (tick && tick % (HZ * 5) === 0) {
                room.message(c.ws, JSON.stringify([room.round, 'spend', leg % 2 ? 'rush' : 'grip']));
              }
            }
          }
          if (room.state.grips.every(n => n > 0)) opposedTicks++;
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
    // A delivered cracker shortens wall duration. Exclude completed rooms from
    // both denominators, even while their neighbours are still playing.
    const meanTickMs = (performance.now() - start) * tables / liveRoomSteps;
    const bytesPerClientSecond = bytes / (2 * liveRoomSteps / HZ);
    const withinBytes = peakClientSecond < 2000 && (scenario === 'ceiling'
      ? acceptedSliders > tables * 100 && opposedTicks > tables * 100
      : bytesPerClientSecond < (tables === 6 ? 1200 : 1800) && (scenario !== 'contest' || acceptedSpends > 0));
    const pass = withinBytes && (tables !== 6 || meanTickMs < 1) && (scenario !== 'tally' || lockedRoomSteps > tables * 100);
    return { tables, people: tables * 2, ants: tables * 40, scenario, cloth, seconds: liveRoomSteps / (HZ * tables), lockedRoomSteps, bytesPerClientSecond, peakClientSecond, acceptedSliders, acceptedSpends, opposedTicks, meanTickMs, pass };
  } finally { Date.now = realNow; }
}
// Pace legal bursts over one second with twenty ants per side on the rope. Each tick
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
    room.bots = new BotScheduler(['rival', 'rival'], room.state, room.round);
    for (const seat of [0, 1]) {
      const ws = { send(message) { if (seat === 0) received.push(message); } };
      room.clients.set(ws, { ws, seat, tokens: 20, refill: now, heard: now });
      room.message(ws, JSON.stringify([room.round, 'pull', 20]));
    }
    const tick = () => { now += 1000 / HZ; room.tick(); };
    while (room.state.grips.some(n => n < 20) && room.state.tick < room.state.difficulty.roundTicks) tick();
    assert.deepEqual(room.state.grips, [20, 20]);
    while (room.state.tick % 5) tick();
    received.length = 0;
    for (let i = 0; i < HZ; i++) {
      if (i < 12 || i === 15 || i === 19) {
        for (const ws of room.clients.keys()) for (const pull of [0, 20]) {
          room.message(ws, JSON.stringify([room.round, 'pull', pull]));
        }
      }
      tick();
    }
    const orders = received.flatMap(message => unpackFrame(JSON.parse(message)).events)
      .filter(e => e.type === 'slider').length;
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
  for (const scenario of ['contest', 'sugar', 'ceiling', 'tally']) {
    const result = run(tables, scenario, cloth);
    console.log(JSON.stringify(result));
    if (!result.pass) process.exitCode = 1;
  }
}

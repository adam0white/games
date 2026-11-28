// Each table is a separate two-seat Room. Measure the aggregate cost of advancing them one tick.
// Network and storage latency are excluded. The sockets consume exactly the strings the room sends.
import { performance } from 'node:perf_hooks';
import { HaulRoom } from '../src/haul-room.mjs';
import { createHaul, HZ } from '../public/crumbwar/haul/sim.js';

function run(tables, scenario) {
  let bytes = 0, steps = 0, simulatedMs = 0;
  const realNow = Date.now;
  Date.now = () => simulatedMs;
  try {
    const rooms = Array.from({ length: tables }, () => {
      const host = { name: 'bench', stat: { bytesOut: 0, msgsOut: 0, msgsIn: 0 }, sent: {}, report() {} };
      const room = new HaulRoom(host);
      for (const seat of [0, 1]) {
        const ws = { send(message) { bytes += Buffer.byteLength(message); } };
        room.clients.set(ws, { ws, seat, tokens: 20, refill: 0, heard: 0 });
      }
      return room;
    });
    const start = performance.now();
    for (let sample = 0; sample < 8; sample++) {
      for (const [i, r] of rooms.entries()) {
        r.round++;
        r.state = createHaul(sample * 100 + i, { layout: 'short-sugar', round: r.round });
        r.finishedAt = null;
        r.broadcast();
      }
      for (let tick = 0; tick < rooms[0].state.difficulty.roundTicks; tick++) {
        simulatedMs += 1000 / HZ;
        for (const room of rooms) {
          if (tick % 10 === 0) for (const c of room.clients.values()) {
            if (tick % (HZ * 3) === 0) room.message(c.ws, 'p');
            for (const [crew, current] of room.state.crews[c.seat].entries()) {
              // Reissue each completed sugar trip. At a contested table switch the second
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
      }
    }
    const meanTickMs = (performance.now() - start) / steps;
    const bytesPerClientSecond = bytes / (tables * 2 * steps / HZ);
    const pass = bytesPerClientSecond < (tables === 6 ? 1200 : 1800) && (tables !== 6 || meanTickMs < 1);
    return { tables, people: tables * 2, ants: tables * 40, scenario, seconds: steps / HZ, bytesPerClientSecond, meanTickMs, pass };
  } finally { Date.now = realNow; }
}
for (const tables of [6, 30]) for (const scenario of ['contest', 'sugar']) {
  const result = run(tables, scenario);
  console.log(JSON.stringify(result));
  if (!result.pass) process.exitCode = 1;
}

// A reproducible race for the last unpromised timber. At 08:00 six units
// remain in camp. Five must stay. The ferryman needs the sixth to work.
import { frame } from './people-posts.js';
import { HZ } from '../frontier/mechanics.js';
import { addPlayer } from '../frontier/simulation.js';
import { open, advance, act } from './people-run-check.mjs';

export const race = {
  revision: 'posts-2-hf-5.1.3', seed: 87201,
  events: [
    [6160, { kind: 'deal', site: 'camp', day: 2, key: 'wood', side: 'buy', price: 6, amount: 1 }],
    [6190, { kind: 'help', npc: 'mara', method: 'help' }],
  ],
};

export function start() {
  return open(race.seed, w => {
    w.market.crossing.wood = 0;
    w.market.camp.wood = 7;
    addPlayer(w, 'p1');
  });
}

// Only accepted guest commands and their game ticks cross the checkpoint.
// One seat in this fixture, one source sequence for that seat. Applying
// the same tail twice cannot execute a purchase twice.
export function play(s, until, ledger = race, metrics) {
  const { w, h } = s;
  if (ledger.seed !== w.seed || ledger.revision !== race.revision || until < w.tick)
    throw Error('Incorrect replay source or clock');
  for (let index = h.cursor ?? 0; index < ledger.events.length; index++) {
    const [tick, action] = ledger.events[index];
    if (tick > until) break;
    if (tick < w.tick) throw Error('Past command');
    advance(s, tick - w.tick, metrics);
    const answer = act(s, action, metrics);
    if (!answer.ok) throw Error(answer.message);
    h.cursor = index + 1;
  }
  advance(s, until - w.tick, metrics);
}

// Fixed, invented households only. Export both branches at five frames
// per second, plus the exact purchase, help and arrival ticks. Hold the
// same favour to Mara constant so only the timber sale changes.
export function recording() {
  const stride = HZ / 5;
  const branches = [];
  let dayLength;
  for (const id of ['leave', 'buy']) {
    const s = start();
    dayLength = s.w.dayLength;
    const ledger = { ...race, events: race.events.slice(id === 'buy' ? 0 : 1) };
    const events = ledger.events.map(([tick, action]) => ({ tick, ...action }));
    const times = new Set([6160, 6190, 6249, 6250, 6251, 6500, 6501]);
    for (let tick = dayLength; tick <= 7700; tick += stride) times.add(tick);
    const frames = [];
    for (const tick of [...times].sort((a, b) => a - b)) {
      play(s, tick, ledger);
      frames.push(frame(s));
    }
    branches.push({ id, events, frames });
  }
  return { format: 'exile-posts/1', revision: race.revision, seed: race.seed, hz: HZ, stride, dayLength, branches };
}

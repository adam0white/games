// This projection saves packing ants and computing forecasts a second time.
// Each field is identical to the field obtained by decoding the outgoing frame.
import { encodeCoordinate, FRAME_EVERY } from '../public/haul/play/rules.js';
import { setPull, spend } from '../public/haul/play/sim.js';
import { BOTS } from '../public/haul/play/bots.js';

const coordinate = x => encodeCoordinate(x) / 1000;
export function botFrame(s, round, events) {
  return { state: {
    round, tick: s.tick, layout: s.layout, seed: s.seed, difficulty: { ...s.difficulty },
    banks: [...s.banks], grips: [...s.grips], pull: [...s.pull], effects: s.effects.map(e => ({ ...e })),
    cracker: { x: coordinate(s.cracker.x), owner: s.cracker.owner, dir: s.cracker.dir },
    sugar: s.sugar.map(p => ({ x: coordinate(p.x), y: coordinate(p.y) })),
    result: s.result && { winner: s.result.winner },
  }, events };
}

export function applyHaulInput(s, round, seat, order, emit) {
  if (!Array.isArray(order) || order.length !== 3 || order[0] !== round) return false;
  if (order[1] === 'pull') return setPull(s, seat, order[2], emit);
  if (order[1] === 'spend' && (order[2] === 'rush' || order[2] === 'grip')) {
    return spend(s, seat, order[2], emit);
  }
  return false;
}

export class BotScheduler {
  constructor(ids, s, round) {
    this.ids = ids;
    this.memory = [];
    this.events = [];
    this.frame = botFrame(s, round, []);
  }

  observe(s, round) {
    if (s.tick % FRAME_EVERY !== 0 || s.cracker.owner !== null || s.result) return;
    this.frame = botFrame(s, round, this.events.splice(0));
  }

  act(humans, apply) {
    const view = this.frame;
    if (!view) return;
    this.frame = null;
    view.humans = humans;
    for (const [seat, id] of this.ids.entries()) {
      if (!id) continue;
      const { order, memory } = BOTS[id].decide(view, this.memory[seat], seat, view.state.seed);
      this.memory[seat] = memory;
      if (!humans[seat] && order) apply(seat, order);
    }
  }
}

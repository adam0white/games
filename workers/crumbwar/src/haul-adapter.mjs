// Arena drives the same 20 Hz simulation, purchases and four novice orders as casual Haul.
import { createHaul, setPull, spend, stepHaul } from '../public/crumbwar/haul/sim.js';
import { HZ, FRAME_EVERY, FINAL_HARVEST_SPEED } from '../public/crumbwar/haul/rules.js';
import { packFrame } from '../public/crumbwar/haul/wire.js';
import { practiceInput } from '../public/crumbwar/haul/practice.js';
import { POOL } from './arena-config.mjs';

export const haulAdapter = {
  stepMs: 1000 / HZ,
  create(seed, { pool, kind }) {
    if (pool !== POOL) throw new Error('Unknown Haul ruleset');
    const sim = createHaul(seed, { round: 1, layout: 'short-haul' });
    const practice = kind === 'practice';
    sim.mode = practice ? 'practice' : 'rival';
    const events = [[], []];
    return { sim, humans: [true, !practice], events, emit(event) {
      for (const queue of events) queue.push(event);
    } };
  },
  applyInput({ sim, emit }, seat, input) {
    if (!Array.isArray(input) || input.length !== 3 || input[0] !== 1) return false;
    if (input[1] === 'pull') return setPull(sim, seat, input[2], emit);
    if (input[1] === 'spend' && (input[2] === 'rush' || input[2] === 'grip')) {
      return spend(sim, seat, input[2], emit);
    }
    return false;
  },
  tick(match) {
    const { sim, emit } = match;
    // Match casual Haul: after the cracker is banked, the forced harvest runs FINAL_HARVEST_SPEED
    // scoring ticks per wall tick. Frames stay paced by wall ticks, as in casual rooms.
    const steps = sim.cracker.owner !== null ? FINAL_HARVEST_SPEED : 1;
    for (let i = 0; i < steps && !sim.result; i++) stepHaul(sim, emit);
    match.wall = (match.wall || 0) + 1;
    return match.wall % FRAME_EVERY === 0 || !!sim.result;
  },
  view({ sim, humans, events }, seat) {
    return packFrame(sim, 1, humans, events[seat].splice(0));
  },
  outcome({ sim }) {
    return sim.result && { reason: 'horn', winner: sim.result.winner };
  },
  scoreMargin({ sim }) {
    return Math.abs(sim.banks[0] - sim.banks[1]);
  },
  botInput(view, preset) {
    return preset === 'novice' ? practiceInput(JSON.parse(view)[1]) : null;
  },
};

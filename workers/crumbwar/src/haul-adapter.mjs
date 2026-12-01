// The arena and casual rooms share the 20 Hz simulation and the public 4 Hz bot scheduler.
import { createHaul, stepHaul } from '../public/haul/play/sim.js';
import { HZ, FRAME_EVERY, FINAL_HARVEST_SPEED } from '../public/haul/play/rules.js';
import { packFrame } from '../public/haul/play/wire.js';
import { applyHaulInput, BotScheduler } from './haul-bot-scheduler.mjs';
import { POOL } from './arena-config.mjs';

export const haulAdapter = {
  stepMs: 1000 / HZ,
  create(seed, { pool, kind, bot, layout = 'short-haul' }) {
    if (pool !== POOL) throw new Error('Unknown Haul ruleset');
    const sim = createHaul(seed, { round: 1, layout });
    const botId = bot?.id ?? (kind === 'practice' ? 'practice' : null);
    const practice = botId === 'practice';
    sim.mode = practice ? 'practice' : 'rival';
    const events = [[], []];
    const bots = botId && new BotScheduler([null, botId], sim, 1);
    const humans = [true, !botId];
    const match = { sim, bots, humans, events, hadOrder: false, emit(event) {
      if (event.type === 'slider' || event.type === 'spend') match.hadOrder = true;
      for (const [seat, queue] of events.entries()) if (humans[seat]) queue.push(event);
      if (bots) bots.events.push(event);
    } };
    return match;
  },
  applyInput({ sim, emit }, seat, input) {
    return applyHaulInput(sim, 1, seat, input, emit);
  },
  tick(match) {
    const { sim, emit, bots } = match;
    bots?.act(match.humans, (seat, order) => applyHaulInput(sim, 1, seat, order, emit));
    // Match casual Haul: after the cracker is banked, the forced harvest runs FINAL_HARVEST_SPEED
    // scoring ticks per wall tick. Frames stay paced by wall ticks, as in casual rooms.
    const steps = sim.cracker.owner !== null ? FINAL_HARVEST_SPEED : 1;
    for (let i = 0; i < steps && !sim.result; i++) stepHaul(sim, emit);
    bots?.observe(sim, 1);
    match.wall = (match.wall || 0) + 1;
    return match.wall % FRAME_EVERY === 0 || !!sim.result;
  },
  // The seed fixes a bot's opening (bots.js, `choose`), so a page that sees it can read a rated opening and leave
  // before the first order for a free void. The page never uses the seed; the bots still read it from `sim`.
  view({ sim, humans, events }, seat) {
    return packFrame({ ...sim, seed: 0 }, 1, humans, events[seat].splice(0));
  },
  outcome({ sim }) {
    return sim.result && { reason: 'horn', winner: sim.result.winner };
  },
  scoreMargin({ sim }) {
    return Math.abs(sim.banks[0] - sim.banks[1]);
  },
};

import { practiceOrders } from './practice.js';
import { createHaul, setPull, spend, stepHaul } from './sim.js';
import { FINAL_HARVEST_SPEED, FRAME_EVERY, HZ, loserStart } from './rules.js';
import { extendGroove, nextSeries, scoreGame } from './series.js';
import { packFrame, rematchesUsedUp, unpackFrame } from './wire.js';

const BEATEN = 'haul:coach-beaten';
function coachBeaten() { try { return localStorage.getItem(BEATEN) === '1'; } catch { return false; } }

export function connectPractice({ onState, onStatus, onEvent }) {
  let sim, groove, timer, closed = false, round = 0, wallTicks, replayPending = false;
  let beaten = coachBeaten(), lesson = 1;
  const events = [];
  const emit = event => events.push(event);

  function publish() {
    // Use the existing client frame, including its forecasts and event ordering.
    const frame = unpackFrame(JSON.parse(packFrame(sim, round, [true, false], events.splice(0))));
    for (const event of frame.events) onEvent(event);
    // Only the page needs the lesson: the room's Coach has one, and its frames carry none.
    if (lesson === 2) frame.state.lesson = 2;
    onState(frame.state, 0, frame.humans, false);
  }

  function tick() {
    if (document.hidden) return;
    const harvesting = sim.cracker.owner !== null;
    if (!harvesting) practiceOrders(sim, 1, emit, lesson);
    const steps = harvesting ? FINAL_HARVEST_SPEED : 1;
    for (let i = 0; i < steps && !sim.result; i++) stepHaul(sim, emit);
    extendGroove(groove, sim.cracker.x);
    if (sim.result) {
      clearInterval(timer);
      if (sim.series) scoreGame(sim.series, sim.result.winner);
      if (sim.result.winner === 0 && !beaten) {
        beaten = true;
        try { localStorage.setItem(BEATEN, '1'); } catch { /* This visit still moves on. */ }
      }
    }
    if (++wallTicks % FRAME_EVERY === 0 || sim.result) publish();
  }

  function startRound(cloth = false) {
    if (closed) return;
    const previous = sim, keepCloth = cloth && !previous.series?.finished;
    const seed = keepCloth ? previous.seed : crypto.getRandomValues(new Uint32Array(1))[0];
    round++;
    lesson = beaten ? 2 : 1;
    const layout = keepCloth ? previous.layout : round % 2 ? 'short-haul' : 'short-sugar';
    sim = createHaul(seed, { round, layout });
    sim.mode = 'practice';
    if (cloth) sim.series = nextSeries(keepCloth ? previous : null, groove);
    if (keepCloth) {
      const winner = previous.result.winner;
      sim.cracker.x = loserStart(winner === null ? null : 1 - winner);
    }
    groove = sim.series?.groove ?? [0, 0];
    extendGroove(groove, sim.cracker.x);
    wallTicks = 0;
    replayPending = false;
    timer = setInterval(tick, 1000 / HZ);
    if (round === 1) onStatus('connected');
    publish();
  }

  queueMicrotask(startRound);
  return {
    allocate(pull) { return !closed && !!sim && setPull(sim, 0, pull, emit); },
    spend(effect) { return !closed && !!sim && (effect === 'rush' || effect === 'grip') && spend(sim, 0, effect, emit); },
    again(cloth = false) {
      if (closed || replayPending || !sim?.result || rematchesUsedUp(round)) return false;
      replayPending = true;
      queueMicrotask(() => startRound(cloth));
      return true;
    },
    close() { closed = true; clearInterval(timer); },
  };
}

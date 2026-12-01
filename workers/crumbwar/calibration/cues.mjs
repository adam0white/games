// Each policy follows the named player's loss cue. Read only published frames.
// The opening is scheduled. Hold each observed response for half a second.
import { FRAME_EVERY, HZ } from '../public/haul/play/rules.js';

function playCue(start, crew, response) {
  return ({ state }, pending = [], seat) => {
    const { tick, round } = state;
    const next = [...pending, response(state, 1 - seat)];
    const observed = next.length > (HZ / 2) / FRAME_EVERY ? next.shift() : undefined;
    let count;
    if (tick === start * HZ) count = crew;
    if (tick > start * HZ) count = observed;
    const order = count !== undefined && count !== state.pull[seat] ? [round, 'pull', count] : null;
    return { order, memory: next };
  };
}

export const cues = {
  tug: playCue(3, 14, (s, foe) => {
    if (s.tick === 10 * HZ) return Math.min(19, s.pull[foe] + 3);
  }),
  tempo: playCue(3, 16, (s, foe) => s.pull[foe] >= 10 ? Math.min(20, s.pull[foe] + 1) : undefined),
  marshal: playCue(3, 18, (s, foe) => s.pull[foe] >= 10 ? s.pull[foe] : undefined),
};

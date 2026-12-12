// Only new scored takes ask for the extra fraction of a beat. Replaying
// an unmarked recording must reproduce the old score sample for sample.
export const scoredSet = (set, mode) => mode === 'take' ? {...set, timed: true} : set;
export const timingError = (dt, set) => dt < 0 && set.timed ? -1.5 * dt : Math.abs(dt);

// Marker and callbacks for a private host. The map and its closures never
// cross a save or wire boundary. Ordinary renderers import no HF engine.
const hosts = new WeakMap();

export function bind(w, hooks) {
  if (hosts.has(w)) throw Error('This world already has an actor host.');
  hosts.set(w, hooks);
}

export const host = w => hosts.get(w);

// Movement frames reuse the last public roles and timetable. A committed
// change that seats cannot infer from time requires one fresh state delta.
// The room reads this counter locally. No save or packet contains it.
const revisions = new WeakMap();
export const stateRevision = w => revisions.get(w) ?? 0;
export function stateChanged(w) { revisions.set(w, stateRevision(w) + 1); }

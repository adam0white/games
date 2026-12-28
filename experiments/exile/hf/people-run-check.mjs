// Only the developer tests retain a complete replay log. Both scenarios
// use the real game phases and the same clock as the production host.
import { exportRun, replay, exportRunCopy, trimRun } from '@adam0white/human-framework';
import { createWorld, tick, command, restore } from '../frontier/simulation.js';
import { begin, resume, before, after } from './people-session.js';
import { bind } from './roles.js';
import { unavailable } from './people-roads.js';

function drive(s, hooks) {
  hooks.before = () => before(s, s.metrics);
  hooks.after = () => after(s, s.metrics);
  hooks.sleeping = trade => unavailable(s.h, trade);
  return s;
}

// The first household receipt arrives at the second dawn. Keep the
// unmodified valley clock and all the other market phases.
export function open(seed, prepare = () => {}, options = {}) {
  const w = createWorld({ seed, difficulty: 'hearth' });
  while (w.tick < w.dayLength - 1) tick(w);
  prepare(w);
  const hooks = { workshops: !!options.workshops };
  bind(w, hooks);
  tick(w);
  return drive(begin(w, options), hooks);
}
export function advance(session, ticks, metrics, inputs) {
  session.metrics = metrics;
  for (let i = 0; i < ticks; i++) tick(session.w, inputs);
  session.metrics = undefined;
}
export function act(session, action, metrics) {
  const { w, h } = session;
  session.metrics = metrics;
  try {
    const answer = command(w, 'p1', action);
    if (answer.ok && action.kind === 'help' && action.method === 'help') {
      h.helpSeq = (h.helpSeq ?? 0) + 1;
      (h.aid ??= []).push({ person: action.npc, other: 'p1', evidenceId: 'aid-' + h.helpSeq });
    }
    return answer;
  } finally {
    session.metrics = undefined;
  }
}
export function save({ run, w, h }) {
  return JSON.stringify({ copy: exportRunCopy(run, { recent: true }), h, w });
}
// Trusted storage only. A recent copy has no complete replay proof.
export function load(text) {
  const { copy, w: value, h } = JSON.parse(text);
  const w = restore(JSON.stringify(value));
  const hooks = { workshops: !!h.crew };
  bind(w, hooks);
  return drive(resume(w, copy, h), hooks);
}
export { read } from './people-session.js';
export { exportRun, trimRun };
export function verify(log) {
  const r = replay(log);
  if (!r.ok) throw Error(JSON.stringify(r.error));
  return r.value;
}

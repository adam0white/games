// Scripted players for Intern to CEO. One input every 2 s at the bench or 5 s in management.
import { pathToFileURL } from 'node:url';
import * as rules from './sim.js';

function repair({ bench }) {
  if (bench.phase === 'closed') return ['open'];
  if (bench.phase === 'lit') return ['next'];
  if (bench.gauge !== bench.target) return ['adjust', bench.target];
  return ['test'];
}

export const BOTS = {
  idle: () => null,
  'tap-only': ({ bench }) => [bench.phase === 'closed' ? 'open' : 'test'],
  'never-prestige': repair,
  sensible(state, view, prefer) {
    if (state.solo) return null;
    if (view.canHandoff) return ['handoff'];
    if (state.stage === 0) return repair(state);
    const choice = prefer ?? (state.stage === 6
      ? (state.relays > 0 ? 'b' : 'a')
      : (state.completed[state.stage] % 2 === 0 ? 'a' : 'b'));
    if (choice === 'b' && view.canB) return ['b'];
    if (view.canA) return ['a'];
    if (view.canB) return ['b'];
    return null;
  },
};

export function play(name, {
  seed = 1, maxSeconds = 1800, sim = rules, prefer, until = () => false,
} = {}) {
  const decide = BOTS[name];
  if (!decide) throw new Error(`Unknown bot ${name}`);

  let state = sim.create(seed);
  let elapsed = 0;
  const inputs = [];
  while (elapsed < maxSeconds && !state.done && !until(state)) {
    const cadence = state.stage === 0 ? 2 : 5;
    const seconds = Math.min(cadence, maxSeconds - elapsed);
    state = sim.advance(state, seconds);
    elapsed += seconds;
    if (state.done || until(state) || seconds < cadence) break;
    const action = decide(state, sim.view(state), prefer);
    if (!action) continue;
    inputs.push({ at: elapsed, stage: state.stage, action });
    state = sim.act(state, ...action);
  }
  return { state, inputs };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log('Intern to CEO at standard pace, up to 30 minutes');
  console.table(Object.keys(BOTS).map(name => {
    const { state, inputs } = play(name);
    return { name, stage: state.stage, done: state.done, seconds: state.elapsed,
      inputs: inputs.length, manual: state.manual, delegated: state.jobs, worlds: state.worlds };
  }));
}

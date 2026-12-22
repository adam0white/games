import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { registerHooks } from 'node:module';
import * as current from './sim.js';
import { choose } from './bots.js';

// Run with --origin to load the original ESM graph (including HF and kit)
// from Git without a second worktree. CI uses its digest in shallow clones.
export function originModules(ref='origin/main') {
  return registerHooks({
    resolve(id, context, next) {
      if (!id.startsWith('baseline:') && !context.parentURL?.startsWith('baseline:')) return next(id,context);
      return { url:new URL(id,context.parentURL).href, shortCircuit:true };
    },
    load(url, context, next) {
      if (!url.startsWith('baseline:')) return next(url,context);
      const path = new URL(url).pathname.slice(1);
      const source = execFileSync('git',['show',ref+':'+path],{cwd:import.meta.dirname});
      return { source, format:'module', shortCircuit:true };
    },
  });
}

async function original() {
  const hooks = originModules();
  try {
    const sim = await import('baseline:/experiments/bucketline/sim.js');
    const bots = await import('baseline:/experiments/bucketline/bots.js');
    return sample(sim,bots.choose);
  } finally { hooks.deregister(); }
}

function sample(sim, decide) {
  const dates = Array.from({length:31}, (_,i) => ({ day:'2027-01-'+String(i+1).padStart(2,'0') }));
  const legacy = Array.from({length:5}, (_,level) => ({ level, seed:level+1, tool:sim.gear[Math.min(level,3)] }));
  return [...dates,...legacy].map(setup => {
    const board = sim.start(setup);
    if (setup.day) assert.deepEqual(board,sim.start({...setup,seed:7,tool:'tank'}));
    const runs = ['careful','fire'].map(bot => {
      let s = board;
      const scores = [];
      while (!s.outcome) {
        s = sim.play(s,decide(s,bot));
        scores.push(sim.score(s));
      }
      const record = JSON.parse(JSON.stringify(sim.save(s)));
      assert.deepEqual(current.replay(record),s);
      return { record, scores, outcome:s.outcome };
    });
    return { board, runs };
  });
}

const results = sample(current,choose);
const reference = process.argv.includes('--origin') ? await original() : results;
assert.deepEqual(results,reference);
// origin/main at 38cef969ccceb7155d08c7f11c4c2bcbcc4461fc
assert.equal(createHash('sha256').update(JSON.stringify(reference)).digest('hex'),
  '61f63d531922ade42613be6a6a79f2f7993b4796244b845188543227fe211dbb');
console.log('January 2027 · 31 daily boards + 5 legacy villages · 72 JSON replays and per-turn scores matched.');

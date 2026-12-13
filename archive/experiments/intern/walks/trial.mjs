// Trials for the Company's bands: node experiments/intern/walks/trial.mjs [edit ...]
// An edit is FROM=>TO applied to company.js (one occurrence). Prints each bot's mean minutes on the 20 runs, with
// the reset's stop at 0 and as built, and the away rhythms.
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { play } from '../bots.mjs';

const edits = process.argv.slice(2).filter(a => a.includes('=>')).map(a => a.split('=>'));
const only = process.argv.slice(2).filter(a => !a.includes('=>') && !a.startsWith('--')), rhythm = process.argv.includes('--rhythm');
const NO_STOP = ['export const STOP = 5; ', 'export const STOP = 0; '];
async function load(tag, list) {
  const simUrl = new URL(`../sim.js?trial=${tag}`, import.meta.url).href, coUrl = new URL(`../company.js?trial=${tag}`, import.meta.url).href;
  const hook = registerHooks({ load(url, context, nextLoad) {
    const loaded = nextLoad(url, context);
    if (url === simUrl) return { ...loaded, source: String(loaded.source).replace("from './company.js'", `from './company.js?trial=${tag}'`) };
    if (url === coUrl) return { ...loaded, source: list.reduce((text, [from, to]) => { if (text.split(from).length !== 2) throw new Error('edit not found once: ' + from); return text.replace(from, to); }, String(loaded.source)) };
    return loaded;
  } });
  try { return [await import(simUrl), await import(coUrl)]; } finally { hook.deregister(); }
}
const mean = l => l.reduce((a, b) => a + b, 0) / l.length;
const HOUR = 3600;
const BOTS = only.length ? only : ['sensible', 'line-cold', 'tamper', 'tamper-12', 'timer-three', 'sign-one', 'sign-three', 'reads-off-6', 'no-bands', 'sensible-12', 'line-wait', 'end-tight', 'never-reset', 'all-tight', 'all-loose', 'never-sample', 'line-idle'];
for (const [label, list] of [['stop 0', [...edits, NO_STOP]], ['as built', edits]]) {
  const [sim, line] = await load(label.replace(' ', '') + edits.length, list);
  const starts = [1, 2, 3, 4, 5].map(seed => play('sensible', { sim, seed, until: s => s.stage >= 3 }).state);
  const runs = Array.from({ length: 20 }, (_, k) => { const s = structuredClone(starts[k % 5]); s.co.seed = ((k + 1) * 7919) >>> 0; return s; });
  console.log(`${label}: goal ${line.GOAL / 1000}, cost ${line.COST}`);
  let S = 0, Sruns = [];
  for (const name of BOTS) {
    const got = runs.map(from => {
      const { state } = play(name, { sim, from, pace: name === 'line-cold' ? 5 : 2, maxSeconds: HOUR, until: s => s.stage > 3 });
      const good = state.co.shops.reduce((a, x) => a + x.good, 0), back = state.co.shops.reduce((a, x) => a + x.back, 0);
      return { min: state.stage > 3 ? (state.marks[4] - from.t) / 60000 : Infinity, back: 100 * back / Math.max(1, good + back), sets: state.co.sets, spare: state.co.spare, reads: state.co.readsN, count: state.co.count, done: state.co.count >= line.GOAL };
    });
    const mins = got.map(r => r.min);
    if (name === 'sensible') { S = mean(mins); Sruns = mins; }
    const over = Sruns.length ? mins.filter((m, i) => m > 1.15 * S).length : 0;
    console.log(`  ${name.padEnd(13)} ${mean(mins).toFixed(2)} min (${Math.min(...mins).toFixed(1)} to ${Math.max(...mins).toFixed(1)}), ${(mean(mins) / S).toFixed(2)}x, ${over}/20 over 1.15x; back ${mean(got.map(r => r.back)).toFixed(1)}; resets ${mean(got.map(r => r.sets)).toFixed(1)} (not needed ${mean(got.map(r => r.spare)).toFixed(1)}); reads ${mean(got.map(r => r.reads)).toFixed(0)}; count met ${got.filter(r => r.done).length}/20, least ${Math.round(Math.min(...got.map(r => r.count)) / 1000)}`);
  }
  if (only.length && !rhythm) continue;
  // Away rhythms: the sensible player plays `on` seconds, is away `off` seconds, round and round. Attended minutes.
  for (const [on, off] of [[20, 60], [5, 300], [1, 3600], [60, 20]]) {
    const att = runs.slice(0, 10).map(from => {
      let s = from, attended = 0;
      for (let k = 0; k < 20000 && s.stage === 3; k++) {
        const r = play('sensible', { sim, from: s, maxSeconds: on, until: st => st.stage > 3 });
        attended += (r.state.t - s.t) / 1000; s = r.state;
        if (s.stage > 3) break;
        s = sim.advance(s, off, true);
      }
      return s.stage > 3 ? attended / 60 : Infinity;
    });
    console.log(`  rhythm ${on}/${off}: attended ${mean(att).toFixed(2)} min, ${(mean(att) / S).toFixed(2)}x of sensible (least ${(Math.min(...att) / S).toFixed(2)}x)`);
  }
}

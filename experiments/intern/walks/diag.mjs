import * as sim from '../sim.js';
import * as line from '../company.js';
import { play } from '../bots.mjs';
const starts = [1, 2, 3, 4, 5].map(seed => play('sensible', { sim, seed, until: s => s.stage >= 3 }).state);
const runs = Array.from({ length: 20 }, (_, k) => { const s = structuredClone(starts[k % 5]); s.co.seed = ((k + 1) * 7919) >>> 0; return s; });
const bot = process.argv[2] || 'sensible';
runs.forEach((from, k) => {
  let met = null, log = [];
  const r = play(bot, { sim, from, maxSeconds: 3600, until: s => { if (s.stage > 3) return true; if (met === null && s.co.count >= line.GOAL) met = s.t; if (process.argv[3] == k) log.push(((s.t-from.t)/1000).toFixed(0)+' '+s.co.shops.map(x => `${(x.centre/1000).toFixed(0)}/${x.band}/${x.proved?'P':'-'}${line.need(x)||''}/${Math.round(x.lb/1000)}:${Math.round(x.lg/1000)}/f${x.fresh}`).join('  ')+' '+JSON.stringify(sim.view(s).co.suggest)); return false; } });
  console.log(k, 'met', ((met - from.t) / 60000).toFixed(2), 'handoff', ((r.state.marks[4] - from.t) / 60000).toFixed(2), 'sets', r.state.co.sets);
  if (process.argv[3] == k) console.log(log.filter((x,i)=>i%3==0).join('\n'));
});

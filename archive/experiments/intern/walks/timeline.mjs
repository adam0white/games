// The sensible player's decisions as a timeline, with every wait over 20 s marked. node experiments/intern/walks/timeline.mjs [bot] [seed]
import { play, longestGap } from '../bots.mjs';
const [name = 'sensible', seed = '1'] = process.argv.slice(2);
const r = play(name, { seed: Number(seed) });
let last = r.marks[1] ?? 0;
const out = [];
for (const at of r.decisions) {
  if (at < (r.marks[1] ?? 0)) continue;
  const input = r.inputs.find(i => i.at === at);
  out.push(`${Math.round(at)}:${input.action.join(' ')}${at - last > 20 ? `  <<${Math.round(at - last)}` : ''}`);
  last = at;
  if (at > (r.marks[3] ?? 1e9)) break;
}
console.log(out.join(' | '));
console.log('marks', r.marks.map(n => Math.round(n)), 'gap10', longestGap(r.decisions, r.marks[1], 600 - r.marks[1]));

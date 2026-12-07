// Writes saves-2.4.0.json: intern:run:v3 envelopes from build 2.4.0 in chapters 5 to 7, when those chapters still ran
// on the round 1 rules, made by the scripted sensible player (seed 1). It was run once on build 2.4.0, before 2.5.0
// changed chapter 5. Never run it again: later builds must load what it wrote.
import { writeFileSync } from 'node:fs';
import * as sim from '../sim.js';
import { envelope } from '../save.js';
import { play } from '../bots.mjs';

if (sim.BUILD !== '2.4.0') throw new Error('this writes the 2.4.0 record only');
const AT = 1_764_900_000_000;   // one fixed wall time for every envelope
const found = {};
const want = {
  'chapter 5, just handed over': s => s.stage === 4 && s.late && s.late.completed[4] === 0 && !s.late.order,
  'chapter 5, the first order running': s => s.stage === 4 && s.late?.order && s.late.completed[4] === 0,
  'chapter 5, one order done, none running': s => s.stage === 4 && s.late && s.late.completed[4] === 1 && !s.late.order,
  'chapter 5, two orders done, the third running': s => s.stage === 4 && s.late?.order && s.late.completed[4] === 2,
  'chapter 5, the handoff ready': s => s.stage === 4 && sim.canHandoff(s),
  'chapter 6, just handed over': s => s.stage === 5 && s.late.completed[5] === 0 && !s.late.order,
  'chapter 6, an order running': s => s.stage === 5 && s.late?.order,
  'chapter 7, a flight on its way': s => s.stage === 6 && s.late?.order,
  'the ending': s => s.done,
};
const see = s => { for (const [name, when] of Object.entries(want)) if (!found[name] && when(s)) found[name] = s; };
// The bot hands over as soon as it can; the "handoff ready" point is taken from a copy held back one input.
play('sensible', { seed: 1, maxSeconds: 3 * 3600, until: s => { see(s); return Object.keys(found).length === Object.keys(want).length; } });
if (!found['chapter 5, the handoff ready']) {
  let s = found['chapter 5, two orders done, the third running'];
  s = sim.advance(s, Math.ceil(sim.view(s).late.eta) + 1);
  if (sim.canHandoff(s) && s.stage === 4) found['chapter 5, the handoff ready'] = s;
}
if (!found['the ending']) found['the ending'] = play('sensible', { from: found['chapter 7, a flight on its way'], maxSeconds: 3600 }).state;
for (const name of Object.keys(want)) if (!found[name]) throw new Error(`never reached: ${name}`);
const saves = {};
for (const [name, state] of Object.entries(found)) {
  if (!sim.restore(JSON.parse(JSON.stringify(state)))) throw new Error(`does not load: ${name}`);
  saves[name] = JSON.parse(envelope({ state, at: AT, revision: 7, theme: 'lamp' }));
}
writeFileSync(new URL('../saves-2.4.0.json', import.meta.url), JSON.stringify({
  build: sim.BUILD, key: 'intern:run:v3',
  note: 'intern:run:v3 envelopes written by build 2.4.0 in chapters 5 to 7 on the round 1 rules (the scripted sensible player, seed 1; walks/fixtures-2.4.mjs). Never regenerate: later builds must load them.',
  saves,
}) + '\n');
console.log(Object.keys(saves).map(name => `${name}: chapter ${saves[name].state.stage + 1}, t ${saves[name].state.t}`).join('\n'));

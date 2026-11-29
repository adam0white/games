// Harvest Morning: quick questions with numbers. node measure.mjs <question> [seeds] [--off]
//   storm   does the order of cutting matter? near-first against storm-first against gold-first, and full loads against small
//   idle    an idle player, and one who only taps (hires everyone, never moves), on every day: no star, no pay
//   tools   each tool against none, on a low and a high day
//   days    the careful player on every day: stars, grain, first cart load
// --off turns the rule under question off (storm: the rain takes nothing; tools: tools do nothing), to show the measure can fail.
import * as sim from './sim.js';
import { careful, clumsy, play } from './brain.js';

import { pathToFileURL } from 'node:url';
const MAIN = import.meta.url === pathToFileURL(process.argv[1] ?? '').href; // imported by bots.mjs: only the functions
const [q = 'storm', ...rest] = MAIN ? process.argv.slice(2) : ['none'], off = rest.includes('--off'), N = Number(rest.find(a => /^\d+$/.test(a)) ?? 6);
const seeds = Array.from({ length: N }, (_, i) => 11 + i * 17);
const mean = a => a.reduce((x, y) => x + y, 0) / a.length, f1 = v => v.toFixed(1).padStart(6);
const idle = () => () => null;
export function run(day, brain, { tools, hires = [], L, on = seeds } = {}) {
  const out = on.map(seed => play(sim, { level: day - 1, L: L ?? sim.dayLevel(day), seed, tools, hires, brain: brain() }).result);
  return { kept: mean(out.map(r => r.kept)), stars: mean(out.map(r => r.stars)), pass: mean(out.map(r => r.passed ? 1 : 0)), lost: mean(out.map(r => r.lost)) };
}
const DAYS = [1, 2, 3, 4, 5, 6, 8, 10, 12, 16, 24, 40];
if (q === 'storm') {
  if (off) sim.mutate('no-storm');
  console.log('day  value  s1/s3   near          storm         gold          storm,load2   clumsy');
  for (const d of DAYS) {
    const L = sim.dayLevel(d), c = p => { const r = run(d, () => careful(p)); return `${f1(r.kept)} ${r.stars.toFixed(1)}*  `; };
    const k = run(d, () => clumsy(d));
    console.log(String(d).padStart(3), String(L.value).padStart(6), `${L.stars[0]}/${L.stars[2]}`.padStart(8), c({ order: 'near' }), c({ order: 'storm' }), c({ order: 'gold' }), c({ order: 'storm', load: 2 }), `${f1(k.kept)} ${k.stars.toFixed(1)}*`);
  }
} else if (q === 'idle') {
  let bad = 0;
  for (let d = 1; d <= 40; d++) for (const L of [sim.dayLevel(d), sim.dailyLevel(d * 977)]) for (const hires of [[], L.help.filter(h => h !== 'strong'), L.help.filter(h => h !== 'fast')]) for (const tools of [{}, { glass: 3, boots: 4, straps: 3, tarp: 1, ox: 1 }]) {
    const r = run(d, idle, { hires, tools, L });
    if (r.stars > 0 || r.pass > 0) { bad++; console.log('IDLE EARNS', 'day', d, L.learn, hires.join('+') || 'alone', 'kept', r.kept, 'stars', r.stars); }
  }
  console.log(bad ? `${bad} idle cases earn something` : 'ok: idle and tap-only players earn no star and no barn grain on days 1 to 40 and on 40 daily fields');
  process.exitCode = bad ? 1 : 0;
} else if (q === 'tools') {
  if (off) sim.mutate('no-tools');
  console.log('tool      day 5 kept  stars   day 12 kept  stars   day 30 kept  stars');
  const row = (name, tools) => console.log(name.padEnd(9), ...[5, 12, 30].map(d => { const r = run(d, () => careful(), { tools }); return `${f1(r.kept)}      ${r.stars.toFixed(1)}    `; }));
  row('none', {});
  for (const id of sim.TOOL_IDS) row(id + ' 1', { [id]: 1 });
  for (const id of sim.TOOL_IDS) if (sim.TOOLS[id].max > 1) row(id + ' max', { [id]: sim.TOOLS[id].max });
  row('all', Object.fromEntries(sim.TOOL_IDS.map(id => [id, sim.TOOLS[id].max])));
} else if (q === 'days') {
  console.log('day  field        dir value time sweep stars       careful: kept stars lost  firstLoad');
  for (let d = 1; d <= 40; d += d < 14 ? 1 : 4) {
    const L = sim.dayLevel(d), out = seeds.map(seed => play(sim, { level: d - 1, L, seed, brain: careful() }));
    console.log(String(d).padStart(3), `${L.cols}x${L.rows} ${L.shape}`.padEnd(14), L.dir, String(L.value).padStart(4), String(L.time).padStart(4), String(L.sweep).padStart(4), L.stars.join('/').padEnd(12), f1(mean(out.map(s => s.result.kept))), mean(out.map(s => s.result.stars)).toFixed(1), f1(mean(out.map(s => s.result.lost))), f1(mean(out.map(s => s.stats.firstLoad ?? 99))));
  }
}
// A whole season: days in order, three tries a day, the barn pays what a passed morning adds to that day's best, and the
// player buys tools between mornings. Prints the stars day by day and the day the player sticks (three failed tries).
export function season(brain, { buy = 'none', hire = 'none', days = 30, seed0 = 1, tries = 3 } = {}) {
  let bank = 0; const tools = {}, row = [], bought = []; let stuck = 0, earned = 0;
  for (let d = 1; d <= days; d++) {
    const L = sim.dayLevel(d);
    for (;;) { // shop
      const can = sim.TOOL_IDS.filter(id => sim.price(id, tools[id] ?? 0) <= bank);
      if (buy === 'none' || !can.length) break;
      const id = buy === 'cheap' ? can.sort((a, b) => sim.price(a, tools[a] ?? 0) - sim.price(b, tools[b] ?? 0))[0] : buy.find(x => can.includes(x));
      if (!id) break;
      bank -= sim.price(id, tools[id] ?? 0); tools[id] = (tools[id] ?? 0) + 1; bought.push(`${id}@${d}`);
    }
    const hires = hire === 'none' ? [] : hire === 'one' ? [['old', 'strong'].find(h => L.help.includes(h))].filter(Boolean) : L.help.filter(h => hire.includes(h));
    let best = 0, stars = 0;
    for (let k = 0; k < tries && stars < 1; k++) {
      const r = play(sim, { level: d - 1, L, seed: seed0 * 1000 + d * 31 + k, tools, hires, brain: brain() }).result;
      if (r.passed && r.kept > best) { best = r.kept; stars = r.stars; }
    }
    if (!stars) { stuck = d; row.push('-'); break; }
    bank += best; earned += best; row.push(stars);
  }
  return { row: row.join(''), stuck, earned, tools, bought };
}
if (q === 'season') {
  const who = { 'storm-first': () => careful({ order: 'storm' }), 'near-first': () => careful({ order: 'near' }), clumsy: () => clumsy(3) };
  for (const [name, brain] of Object.entries(who)) for (const buy of ['none', 'cheap', ['straps', 'boots', 'glass', 'ox', 'tarp']]) for (const hire of ['none', 'one']) {
    const r = season(brain, { buy, hire });
    console.log(name.padEnd(12), (Array.isArray(buy) ? 'straps..' : buy).padEnd(8), ('hire ' + hire).padEnd(10), r.row.padEnd(31), r.stuck ? `stuck day ${r.stuck}` : 'day 30 reached', r.bought.join(' '));
  }
}

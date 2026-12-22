// node experiments/shadow/pick.mjs <pool folder> : chooses rooms from gen.mjs
// output and writes rooms.js. Rooms in a chapter go from easy to hard by the
// measured score. Run it only to add rooms: saves are keyed by room text, and
// the daily list may only grow at its end (AGENTS.md, consistency for players).
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { mulberry32 } from '../kit/seed.js';
import { measure } from './gen.mjs';
import { parse, solve, start, step, happy } from './sim.js';
import { existsSync } from 'node:fs';

const dir = process.argv[2], pool = {};
for (const f of readdirSync(dir).filter(f => f.endsWith('.jsonl')))
  for (const line of readFileSync(`${dir}/${f}`, 'utf8').split('\n').filter(Boolean)) { const r = JSON.parse(line); (pool[r.tier] ??= new Map()).set(r.text, r); }
// The third star (Shade is happy) must be winnable: find the shortest happy way out, once per room.
const memoFile = `${dir}/happy.json`, memo = existsSync(memoFile) ? JSON.parse(readFileSync(memoFile, 'utf8')) : {};
function happyLen(r) {
  if (!(r.text in memo)) { const room = parse(r.text); memo[r.text] = solve(room, start(room), step, 80000, st => happy(room, st)).path?.length || 0; }
  return memo[r.text];
}
const withLimit = r => `${r.text}l${Math.max(r.len + Math.max(3, Math.ceil(r.len * .35)), happyLen(r) + 2)}r${r.len + 1}${happyLen(r) ? '' : 'h0'}`;
const good = (tier, r) => r.lucky <= 2 && (!r.blindWon || tier === 'hello') && happyLen(r) > 0 && happyLen(r) <= r.len + 8;
const shape = r => r.text.split(';')[0].replace(/[^#]/g, '.');
function spread(tier, n, from = 0, to = 1) {
  const all = [...(pool[tier]?.values() || [])].filter(r => good(tier, r)).sort((a, b) => a.score - b.score);
  const out = [], shapes = new Set();
  for (let k = 0; k < n; k++) {
    let at = Math.round((from + (to - from) * (n === 1 ? .5 : k / (n - 1))) * (all.length - 1));
    while (at < all.length && (out.includes(all[at]) || shapes.has(shape(all[at])))) at++;
    if (at >= all.length) { at = all.findIndex(r => !out.includes(r)); if (at < 0) break; }
    out.push(all[at]); shapes.add(shape(all[at]));
  }
  return out.sort((a, b) => a.score - b.score);
}
const plan = [
  [['hello', 2, 0, .25], ['copy', 3, .05, .7]], [['plans', 6, 0, .85]], [['wilful', 6, 0, .9]], [['lamps', 6, 0, .9]],
  [['gates', 5, 0, .9]], [['beam', 5, 0, .9]], [['mirror', 5, 0, .9]], [['all', 6, 0, 1]],
];
const used = new Set(), table = [];
// The first room is written by hand: two steps, and her refusal is what wins it.
const HAND = ['#K.D/Sd*.;b2'].map(text => ({ tier: 'hand', ...measure(text, null) }));
const chapters = plan.map((parts, c) => (c ? [] : HAND.map(r => { table.push({ c, ...r }); return withLimit(r); })).concat(parts.flatMap(([tier, n, a, b]) => spread(tier, n, a, b).map(r => { used.add(r.text); table.push({ c, tier, ...r }); return withLimit(r); }))));
const rest = Object.entries(pool).flatMap(([tier, m]) => [...m.values()].filter(r => !used.has(r.text) && good(tier, r) && tier !== 'hello'));
const rand = mulberry32(20261222);
const mid = rest.filter(r => r.tier !== 'copy' && r.len >= 7 && r.len <= 18).map(r => [rand(), r]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
const daily = mid.slice(0, 120).map(withLimit);
const walk = rest.sort((a, b) => a.score - b.score).map(r => r.text);
const lines = a => a.map(s => `  '${s}',`).join('\n');
writeFileSync(new URL('./rooms.js', import.meta.url), `// Made by pick.mjs from rooms that gen.mjs found and measured. Each room's
// text carries its own move limit (l) and best count (r).
export const CHAPTERS = [\n${chapters.map(c => `  [\n${c.map(s => `    '${s}',`).join('\n')}\n  ],`).join('\n')}\n];
// The daily room for a UTC day is DAILY[(days since DAILY_EPOCH) mod the counted length].
// Add rooms only at the end, with a step [from-day, new length] in DAILY_STEPS.
export const DAILY_EPOCH = '2026-12-22';
export const DAILY_STEPS = [['', ${daily.length}]];
export const DAILY = [\n${lines(daily)}\n];
// Night walk rooms, easy to hard.
export const WALK = [\n${lines(walk)}\n];
`);
writeFileSync(memoFile, JSON.stringify(memo));
console.log('chapters', chapters.map(c => c.length).join(' '), 'daily', daily.length, 'walk', walk.length);
for (const r of table) console.log(r.c, r.tier.padEnd(7), String(r.len).padStart(2), 'ev', r.events, 'dead', r.dead, 'blindWon', +r.blindWon, 'lucky', r.lucky, 'score', r.score, 'happy', memo[r.text], r.text);

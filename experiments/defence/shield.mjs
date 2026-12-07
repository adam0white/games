// 0.6.1 Shield unlock trial: node experiments/defence/shield.mjs [seeds] [--site=gut]
// For each place, unlock rule (sim.js SHIELD_RULES) and bot, the same seeds twice: with the Shield and with it off
// (opts.noGuard, every other choice the same). Prints how often the Shield is ever usable (unlocked, affordable, not
// waiting), the median wave it is first usable, Shields bought and damage blocked per run, and tissue and holds against
// the run without it. Then the idle measure for a player who leaves a spot empty, with the nudge off and on.
// Sim only (Node); no browser. NOTES.md "Round 8" holds the numbers this printed.
import { newRun, step, act, done, result, canGuard, guardReady, SITES, ORDER, TPS, SHIELD_RULES, COST } from './sim.js';
import { play, botFor, guardBot, shieldFirst, gapFiller } from './bots.mjs';

const seeds = Number(process.argv.slice(2).find(a => /^\d+$/.test(a)) ?? 40);
const only = (process.argv.find(a => a.startsWith('--site=')) ?? '').split('=')[1];
const sites = only ? [only] : ORDER;
const skipOf = (site, seed) => (seed * 7) % SITES[site].niches.length;
export const BOTS = {
  'filler-tap': (site) => shieldFirst(guardBot('filler', site)),  // taps the Shield when the page highlights it
  'gap-tap': (site, seed) => shieldFirst(gapFiller(site, skipOf(site, seed))), // leaves one spot empty
  'cold-tap': (site) => shieldFirst(botFor('cold', site)),
};
const med = a => { if (!a.length) return null; const b = [...a].sort((x, y) => x - y); return b[b.length >> 1]; };
export function trial(site, rule, name, n = seeds) {
  const o = { usable: 0, waves: [], bought: 0, blocked: 0, kept: 0, held: 0, keptOff: 0, heldOff: 0, n };
  for (let seed = 1; seed <= n; seed++) {
    let first = null, bought = 0, at = -1;
    const on = play(BOTS[name](site, seed), seed, { shield: rule }, { site, onTick: s => {
      if (first === null && canGuard(s)) first = s.wave;
      if (s.guard && s.guard.at !== at) { at = s.guard.at; bought++; }
    } });
    const off = play(BOTS[name](site, seed), seed, { shield: rule, noGuard: true }, { site });
    const r = result(on), q = result(off);
    if (first !== null) { o.usable++; o.waves.push(first); }
    o.bought += bought / n; o.blocked += r.guardSaved / n;
    o.kept += Math.max(0, r.left) / r.tissue / n; o.keptOff += Math.max(0, q.left) / q.tissue / n;
    o.held += r.won / n; o.heldOff += q.won / n;
  }
  o.usable /= n; o.firstWave = med(o.waves);
  return o;
}
// Idle: after wave 1 begins, the longest stretch with no action at all, and the longest with an empty spot and the
// protein for the cheapest pool but no action (seconds, median and worst over seeds).
export function idle(site, nudge, n = seeds) {
  const quiet = [], empty = []; let held = 0, kept = 0, filled = 0;
  for (let seed = 1; seed <= n; seed++) {
    let last = null, q = 0, e = 0, eRun = 0, prevLast;
    const cheapest = Math.min(...SITES[site].kinds.map(k => COST[k]));
    const s = play(shieldFirst(gapFiller(site, skipOf(site, seed), nudge)), seed, { shield: 'full' }, { site, onTick: s => {
      if (s.wave < 1 || done(s)) return;
      if (last === null || s.botLast !== prevLast) { last = s.tick; prevLast = s.botLast; eRun = 0; }
      q = Math.max(q, (s.tick - last) / TPS);
      if (s.pools.some(p => !p) && s.prot >= cheapest) e = Math.max(e, ++eRun / TPS); else eRun = 0;
    } });
    const r = result(s); held += r.won / n; kept += Math.max(0, r.left) / r.tissue / n; filled += s.pools.every(Boolean) / n;
    quiet.push(q); empty.push(e);
  }
  return { quiet: [med(quiet), Math.max(...quiet)], empty: [med(empty), Math.max(...empty)], held, kept, filled };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const pc = x => `${Math.round(x * 100)}%`, f1 = x => x.toFixed(2);
  console.log(`Shield unlock trial, ${seeds} seeds, sim (Node). usable: share of runs where the Shield was ever usable; wave: median first wave usable.`);
  console.log('site    rule  bot          usable wave bought blocked  kept(on/off)   held(on/off)');
  for (const site of sites) for (const rule of SHIELD_RULES) for (const name of Object.keys(BOTS)) {
    const o = trial(site, rule, name);
    console.log(`${site.padEnd(7)} ${rule.padEnd(5)} ${name.padEnd(12)} ${pc(o.usable).padStart(6)} ${String(o.firstWave ?? '-').padStart(4)} ${f1(o.bought).padStart(6)} ${f1(o.blocked).padStart(7)}  ${pc(o.kept).padStart(4)}/${pc(o.keptOff).padEnd(4)}     ${pc(o.held).padStart(4)}/${pc(o.heldOff)}`);
  }
  console.log('\nIdle, a filler that leaves one spot empty (spot 7*seed mod spots), seconds after wave 1: median/worst');
  console.log('site    nudge  no action   empty spot + protein, no action   held   kept  board filled');
  for (const site of sites) for (const nudge of [false, true]) {
    const o = idle(site, nudge);
    console.log(`${site.padEnd(7)} ${String(nudge).padEnd(6)} ${o.quiet.map(x => x.toFixed(0)).join('/').padStart(9)}   ${o.empty.map(x => x.toFixed(0)).join('/').padStart(9)}                       ${pc(o.held).padStart(4)}  ${pc(o.kept).padStart(4)}  ${pc(o.filled)}`);
  }
}

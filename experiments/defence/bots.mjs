// Scripted players for Body Defence: node experiments/defence/bots.mjs [seeds] [--mutate=nobind|noinflame|nomemory]
// They use only a player's inputs (open, grow, signal, aim the collector), decide at most once a second, and pay the
// collector's travel time like a person does. Every bot but `idle` uses the same competent collector, so a difference
// between them is a difference in placement, kind and signalling. Prints a table; exits non-zero when a pass line fails.
import { zonesNow, newRun, step, act, done, result, canOpen, canGrow, canSignal, signalOpen, NICHES, RANGE, HOME, TPS, COLLECTOR, KINDS, WAVES } from './sim.js';

// The order a careful player builds in: a rusher pool at the low crossing, markers above it, eaters by the upper tissue
// cells, then growth, then the lower tissue cells.
export const PLAN = [
  ['open', 5, 'rush'], ['open', 4, 'mark'], ['open', 0, 'eat'], ['open', 1, 'eat'], ['grow', 5], ['grow', 4],
  ['open', 6, 'eat'], ['open', 7, 'eat'], ['open', 2, 'rush'], ['open', 3, 'rush'], ['grow', 5], ['grow', 0], ['grow', 1],
  ['grow', 4], ['grow', 2], ['grow', 3], ['grow', 6], ['grow', 7], ['grow', 0], ['grow', 1], ['grow', 2], ['grow', 3], ['grow', 6], ['grow', 7],
];
const only = kind => PLAN.map(a => a[0] === 'open' ? ['open', a[1], kind] : a);
// The same plan with one kind of pool swapped for another: the full plan must beat each of these.
const swap = (from, to) => PLAN.map(a => a[0] === 'open' && a[2] === from ? ['open', a[1], to] : a);
export const SWAPS = [['mark', 'rush'], ['mark', 'eat'], ['eat', 'rush'], ['eat', 'mark'], ['rush', 'eat'], ['rush', 'mark']];

function inRange(s, n) { const p = s.pools[n]; return p ? s.foes.filter(f => !f.dead && !f.gone && Math.hypot(f.x - p.x, f.y - p.y) <= RANGE[p.lv]) : []; }
const CROWD = 5;
// Signal only for a crowd or the fungus, at the pool that has most in reach.
function signalWhenNeeded(s) {
  if (!signalOpen(s)) return null;
  let best = null, score = 0;
  if (zonesNow(s).length) return null; // one zone at a time
  for (let n = 0; n < NICHES.length; n++) if (canSignal(s, n)) {
    // the last line (the crossing pools) when a crowd reaches it, or wherever the fungus is
    const fs = inRange(s, n), v = (n === 4 || n === 5 ? fs.length : 0) + 11 * fs.some(f => f.k === 'fun');
    if (v >= CROWD && v > score) { best = n; score = v; }
  }
  return best === null ? null : { t: 'signal', n: best };
}
function followPlan(plan) {
  return s => {
    const i = s.botPlan ?? 0, a = plan[i];
    if (!a) return null;
    if (a[0] === 'open' && s.pools[a[1]]) { s.botPlan = i + 1; return null; }
    if (a[0] === 'open' ? canOpen(s, a[1], a[2]) : canGrow(s, a[1])) { s.botPlan = i + 1; return a[0] === 'open' ? { t: 'open', n: a[1], kind: a[2] } : { t: 'grow', n: a[1] }; }
    if (a[0] === 'grow' && s.pools[a[1]]?.lv >= 2) { s.botPlan = i + 1; }
    return null;
  };
}

export const BOTS = {
  idle: { collect: false, decide: () => null },
  random: {
    decide(s, r) {
      if (s.prot >= 6 && r() < 0.35) {
        const empty = NICHES.map((_, n) => n).filter(n => !s.pools[n]), mine = NICHES.map((_, n) => n).filter(n => s.pools[n]);
        if (empty.length && (r() < 0.6 || !mine.length)) return { t: 'open', n: empty[Math.floor(r() * empty.length)], kind: KINDS[Math.floor(r() * 3)] };
        if (mine.length) return { t: 'grow', n: mine[Math.floor(r() * mine.length)] };
      }
      if (signalOpen(s) && r() < 0.03) { const mine = NICHES.map((_, n) => n).filter(n => canSignal(s, n)); if (mine.length) return { t: 'signal', n: mine[Math.floor(r() * mine.length)] }; }
      return null;
    },
  },
  sensible: { decide: s => signalWhenNeeded(s) ?? followPlan(PLAN)(s) },
  'sensible-nosignal': { decide: followPlan(PLAN) },
  'only-eat': { decide: s => signalWhenNeeded(s) ?? followPlan(only('eat'))(s) },
  'only-rush': { decide: s => signalWhenNeeded(s) ?? followPlan(only('rush'))(s) },
  'only-mark': { decide: s => signalWhenNeeded(s) ?? followPlan(only('mark'))(s) },
  // signals whenever any pool can, at the pool with most in reach
  spam: {
    decide(s) {
      if (signalOpen(s)) { let best = null, v = -1; for (let n = 0; n < NICHES.length; n++) if (canSignal(s, n) && inRange(s, n).length > v) { v = inRange(s, n).length; best = n; } if (best !== null) return { t: 'signal', n: best }; }
      return followPlan(PLAN)(s);
    },
  },
  'no-collect': { collect: false, decide: s => signalWhenNeeded(s) ?? followPlan(PLAN)(s) },
  // the same plan, steering the collector only every 2.5 s (a relaxed player, not a twitchy one)
  'sensible-slow-steer': { aimEvery: 50, decide: s => signalWhenNeeded(s) ?? followPlan(PLAN)(s) },
  ...Object.fromEntries(SWAPS.map(([a, b]) => [`swap-${a}-${b}`, { decide: s => signalWhenNeeded(s) ?? followPlan(swap(a, b))(s) }])),
  'swap-mark-rush-nosignal': { decide: followPlan(swap('mark', 'rush')) },
};

// The shared collector: the drop that can be reached before it fades, cheapest by travel time there and home; home when
// full or when nothing is worth the walk. Re-aimed twice a second.
function aim(s) {
  const c = s.col;
  if (c.carry >= COLLECTOR.carry) return { t: 'aim', x: HOME.x, y: HOME.y };
  let best = null, cost = Infinity;
  for (const d of s.drops) {
    const go = Math.hypot(d.x - c.x, d.y - c.y) / COLLECTOR.top, back = Math.hypot(d.x - HOME.x, d.y - HOME.y) / COLLECTOR.top;
    if (d.age / TPS + go + 1 > COLLECTOR.dropLife) continue;
    const k = go + back * 0.5;
    if (k < cost) { cost = k; best = d; }
  }
  if (best && !(c.carry && cost > 14)) return { t: 'aim', x: best.x, y: best.y };
  if (c.carry) return { t: 'aim', x: HOME.x, y: HOME.y };
  return { t: 'aim', x: 180, y: 400 };
}

// Play an existing run forward with a bot for `ticks` ticks (the page's check hook uses this to reach a screen).
export function drive(s, name, ticks, onEvent) {
  const bot = BOTS[name]; let r = (s.seed * 9301 + 49297) >>> 0; const rr = () => { r = (r * 1664525 + 1013904223) >>> 0; return r / 4294967296; };
  for (let i = 0; i < ticks && !done(s); i++) {
    if (s.tick % TPS === 7) { const a = bot.decide(s, rr); if (a) act(s, a); }
    if (bot.collect !== false && s.tick % (bot.aimEvery ?? 10) === 3) act(s, aim(s));
    step(s); for (const e of s.ev) onEvent?.(e); s.ev.length = 0;
  }
  return s;
}

export function play(name, seed, opts = {}, { maxSeconds = 1500, onTick } = {}) {
  const bot = BOTS[name], s = newRun(seed, opts);
  let r = (seed * 9301 + 49297) >>> 0; const rr = () => { r = (r * 1664525 + 1013904223) >>> 0; return r / 4294967296; };
  while (!done(s) && s.tick < maxSeconds * TPS) {
    if (s.tick % TPS === 7) { const a = bot.decide(s, rr); if (a) act(s, a); }
    if (bot.collect !== false && s.tick % (bot.aimEvery ?? 10) === 3) act(s, aim(s));
    step(s); s.ev.length = 0;
    onTick?.(s);
  }
  return s;
}

export function summary(name, seeds, opts = {}) {
  const out = { name, n: seeds, wins: 0, kept: 0, wave: 0, seconds: 0, bound: 0, burned: 0, signals: 0, infected: 0, gathered: 0, leaks: 0 };
  for (let seed = 1; seed <= seeds; seed++) {
    const r = result(play(name, seed, opts));
    out.wins += r.won / seeds; out.kept += r.kept / seeds; out.wave += r.wave / seeds; out.seconds += r.seconds / seeds;
    out.bound += r.bound / seeds; out.burned += r.burned / seeds; out.signals += r.signals / seeds; out.infected += r.infectedSecs / seeds;
    out.gathered += r.gathered / seeds; out.leaks += r.leaks / seeds;
  }
  return out;
}

export const OPTS = { nobind: { noBind: true }, noinflame: { noInflame: true }, nomemory: { noMemory: true } };

if (typeof process !== 'undefined' && import.meta.url === `file://${process.argv[1]}`) {
  const seeds = Number(process.argv.slice(2).find(a => /^\d+$/.test(a)) ?? 200);
  const mut = (process.argv.find(a => a.startsWith('--mutate=')) ?? '').split('=')[1] ?? '';
  const opts = OPTS[mut] ?? {};
  const rows = Object.keys(BOTS).map(n => summary(n, seeds, opts));
  const pc = x => `${Math.round(100 * x)}%`, f1 = x => x.toFixed(1);
  console.log(`Body Defence bots, ${seeds} seeds each${mut ? `, mutation ${mut}` : ''}, ${WAVES.length} waves\n`);
  console.log('| Bot | Wins | Tissue kept | Wave reached | Minutes (1x) | Rushers spent | Inflammation | Signals | Lost cell-s | Protein home | Leaks |');
  console.log('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const r of rows) console.log(`| ${r.name} | ${pc(r.wins)} | ${pc(r.kept)} | ${f1(r.wave)} | ${(r.seconds / 60).toFixed(1)} | ${f1(r.bound)} | ${f1(r.burned)} | ${f1(r.signals)} | ${f1(r.infected)} | ${f1(r.gathered)} | ${f1(r.leaks)} |`);
  const by = Object.fromEntries(rows.map(r => [r.name, r]));
  let fails = 0;
  const need = (ok, text) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${text}`); if (!ok) fails++; };
  console.log('');
  need(by.idle.wins === 0, `1. doing nothing loses every seed (${pc(by.idle.wins)})`);
  need(by.random.wins <= 0.3, `2. random placement wins at most 30% (${pc(by.random.wins)})`);
  need(by.sensible.wins >= 0.9, `3. the sensible mixed plan wins at least 90% (${pc(by.sensible.wins)})`);
  for (const k of ['only-eat', 'only-rush', 'only-mark']) need(by[k].wins <= by.sensible.wins - 0.3 && by[k].kept <= by.sensible.kept - 0.15, `4. ${k} wins 30 points fewer and keeps 15 points less tissue than mixed (${pc(by[k].wins)} vs ${pc(by.sensible.wins)}; ${pc(by[k].kept)} vs ${pc(by.sensible.kept)})`);
  need(by['sensible-nosignal'].kept <= by.sensible.kept - 0.05, `6. a well-timed signal pays: never signalling keeps at least 5 points less tissue (${pc(by['sensible-nosignal'].kept)} vs ${pc(by.sensible.kept)})`);
  need(by.spam.kept <= by.sensible.kept - 0.05, `6. signalling whenever possible keeps at least 5 points less tissue (${pc(by.spam.kept)} vs ${pc(by.sensible.kept)})`);
  need(by['swap-eat-rush'].infected >= 2 * by.sensible.infected, `8. without eaters (eaters swapped for rushers), tissue cells stay taken or scarred at least twice as long (${f1(by['swap-eat-rush'].infected)} s vs ${f1(by.sensible.infected)} s)`);
  need(by['sensible-slow-steer'].wins >= 0.8, `1b. steering the collector only every 2.5 s, the sensible plan still wins at least 80% (${pc(by['sensible-slow-steer'].wins)})`);
  for (const k of [...SWAPS.map(([a, b]) => `swap-${a}-${b}`), 'swap-mark-rush-nosignal']) need(by[k].kept <= by.sensible.kept - 0.05 && by[k].wins <= by.sensible.wins, `4b. ${k} keeps at least 5 points less tissue than the full plan and wins no more (${pc(by[k].kept)} vs ${pc(by.sensible.kept)}; ${pc(by[k].wins)} wins)`);
  need(by['no-collect'].wins <= 0.1, `9. with an idle collector the mixed plan wins at most 10% (${pc(by['no-collect'].wins)})`);
  const min = by.sensible.seconds / 60;
  need(min >= 5 && min <= 10, `10. a sensible run lasts 5 to 10 minutes at 1x (estimate: ${min.toFixed(1)} min of sim time)`);
  if (fails) { console.log(`\n${fails} failed`); process.exit(1); }
}

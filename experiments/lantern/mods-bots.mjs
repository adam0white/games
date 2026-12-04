// Round sixteen: the modifiers measured (node experiments/lantern/mods-bots.mjs [runs] [nights] [--stats] [--only=id,id]). For each modifier and some
// common stacks on nights 1, 10, 25 and 50, the careful and greedy bots ride the same seeds with the stack on, and the table prints
// clear rate, seconds per run, embers per run and embers banked per minute (embers × the stack's reward / minutes ridden). --stats gives
// the boat a bought loadout (Hearts 2, Calm 3, Wick 3, Pull 3), as the owner's at night 50. Exits non-zero when a modifier makes the
// careful bot's clear rate higher than on no modifiers by more than the noise (CHECK), so a modifier is never an easy way out.
import { create, GRACE_PASS } from './sim.js?v=24';
import { policies } from './policies.mjs?v=4';
import { startRun, stepRun, reward, MODS } from './mods/index.js?v=1';
import { MIN_GAP } from './mods/duet.js?v=1';

const args = process.argv.slice(2).filter(a => !a.startsWith('--')), flags = process.argv.filter(a => a.startsWith('--'));
const runs = Number(args[0] ?? 40), nights = (args[1] ?? '1,10,25,50').split(',').map(Number);
const stats = flags.includes('--stats') ? { hearts: 2, calm: 3, wick: 3, pull: 3 } : {};
const only = flags.find(f => f.startsWith('--only='))?.slice(7).split(',');
// The bots see every rock and ember whatever the light, so Spark's and Moonless's darkness costs them nothing: those stacks are measured
// for pay, not held to the clear-rate check.
const BLIND = ['spark', 'moonless'];
const ALL = [[], ...MODS.map(m => [m.id]), ['tide', 'gale'], ['drought', 'restless'], ['moonless', 'oneheart'], ['spark', 'restless'], ['gale', 'ice', 'skittish'], ['tide', 'moonless', 'restless', 'oneheart']];
export const STACKS = ALL.filter(s => !only || !s.length || s.some(id => only.includes(id)));
export function ride(seed, night, stack, policy, loadout = stats) {
  const s = create(seed, night, false, undefined, loadout);
  s.gentle = true; s.grace = GRACE_PASS; s.pass = true; // as the page sets every story night
  const r = startRun(s, stack);
  const spark = r.mods.find(m => m.id === 'spark'), duet = r.mods.some(m => m.id === 'duet');
  for (let i = 0; i < 60 * 600 && !s.over; i++) {
    if (spark && r.tin > 0 && r.vis < 0.3) spark.strike(r);
    let target;
    if (duet) { const x = s.x; s.x = (x + r.x2) / 2; target = policy(s) - MIN_GAP / 2; s.x = x; r.target2 = target + MIN_GAP; } else target = policy(s); // the pair steers as one boat, the rope short
    stepRun(r, target);
  }
  return { over: s.over, t: s.t, taken: s.taken };
}
export function measure(night, stack, name, n = runs, loadout = stats) {
  let clear = 0, t = 0, taken = 0;
  for (let seed = 1; seed <= n; seed++) { const o = ride(seed * 7919 + night, night, stack, policies[name], loadout); clear += o.over === 'dawn'; t += o.t; taken += o.taken; }
  return { clear: clear / n, t: t / n, embers: taken / n, perMin: taken * reward(stack) / (t / 60) };
}
if (import.meta.url === `file://${process.argv[1]}`) {
  console.log(`runs ${runs} per cell, stats ${JSON.stringify(stats)}`);
  console.log('night | stack | reward | careful clear | greedy clear | greedy s | greedy embers | greedy banked/min');
  let bad = 0;
  for (const night of nights) {
    const base = measure(night, [], 'careful');
    for (const stack of STACKS) {
      const c = stack.length ? measure(night, stack, 'careful') : base, g = measure(night, stack, 'greedy');
      console.log(`${night} | ${stack.join('+') || 'none'} | ×${reward(stack)} | ${(100 * c.clear).toFixed(0)}% | ${(100 * g.clear).toFixed(0)}% | ${g.t.toFixed(0)} | ${g.embers.toFixed(1)} | ${g.perMin.toFixed(1)}`);
      if (stack.length && !stack.some(id => BLIND.includes(id)) && c.clear > base.clear + 0.15) { bad++; console.error(`  ${stack.join('+')} night ${night}: careful clears ${(100 * c.clear).toFixed(0)}%, more than none ${(100 * base.clear).toFixed(0)}%`); }
    }
  }
  if (bad) process.exitCode = 1;
}

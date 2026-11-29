// node experiments/flock/measure.mjs <question> [seeds] [--off]
// Questions (each runs the same seeds for every plan and prints home, lost, taken, time and the outcome):
//   idle    a player who touches once and then does nothing, on every evening and four endless waves: must win nothing.
//   wolf    chase every wolf / chase a wolf near a sheep / never chase, on evenings 2, 4, 9, 12, 16, 20.
//   stray   fetch the separated band first / drive the biggest band first, on evenings 2, 5, 14, 17.
//   shut    bring every sheep / shut the fold the moment enough are in, on evenings 2, 7, 12, 20: what the par star
//           and the all-home star cost each other.
//   curve   the gradient's values per evening and its problems() at every pace.
//   all     the careful player on every evening (the default question).
// --off switches the wolf's taking off (it only scatters, as before 2026-11-29): the wolf question must then show no taken sheep.
import { readFile } from 'node:fs/promises';
const off = process.argv.includes('--off');
const args = process.argv.slice(2).filter(a => !a.startsWith('--'));
const question = args[0] ?? 'all';
const seedCount = +(args[1] ?? 12);
let sim = await import('./sim.js');
if (off) {
  const code = await readFile(new URL('./sim.js', import.meta.url), 'utf8');
  const target = 'if (gap < game.knob.grab && separated(game, field, prey)) {';
  if (!code.includes(target)) throw new Error('--off target missing');
  sim = await import('data:text/javascript;base64,' + Buffer.from(code.replace(target, 'if (false) {')
    .replace("'../kit/curve.js'", `'${new URL('../kit/curve.js', import.meta.url).href}'`)).toString('base64'));
}
const { players } = await import('./players.mjs');
const P = players(sim);
const seeds = Array.from({ length: seedCount }, (_, i) => 5000 + 37 * i);
const pct = (n, d) => `${Math.round(100 * n / d)}%`;
function run(level, policy, pace = 'standard') {
  const rows = seeds.map(seed => P.play(level, seed, policy, 3, { pace }));
  const won = rows.filter(g => g.status === 'won').length;
  const avg = k => (rows.reduce((s, g) => s + (typeof k === 'function' ? k(g) : g[k]), 0) / rows.length);
  const all = rows.filter(g => g.status === 'won' && g.home === g.sheep.length).length;
  const first = avg(g => Math.min(g.time, ...g.sheep.filter(s => s.homeAt != null).map(s => s.homeAt)));
  const par = rows.filter(g => g.status === 'won' && g.time <= g.par).length;
  return { won, all, line: `won ${pct(won, rows.length)} · all home ${pct(all, rows.length)} · under par ${pct(par, rows.length)} · home ${avg('home').toFixed(1)}/${rows[0].sheep.length} (need ${rows[0].need}) · taken ${avg('taken').toFixed(2)} · lost ${avg('lost').toFixed(2)} · ${avg('time').toFixed(1)} s · first home ${first.toFixed(1)} s` };
}
const careful = opts => game => P.careful(game, opts);
if (question === 'curve') {
  for (const pace of Object.keys(sim.PACES)) {
    console.log(pace, 'problems:', JSON.stringify(sim.CURVE.problems([0, 1, 2, 4, 8, 12, 19, 40, 200], { pace: sim.PACES[pace] })));
    for (const level of [1, 2, 3, 5, 10, 15, 20, 25, 60]) {
      const k = sim.knobs(level, pace), g = sim.createGame(level, 1, { pace });
      console.log(`  ${level > 20 ? 'wave ' + (level - 20) : 'evening ' + level}: wolf ${k.wolfSpeed.toFixed(1)} u/s, gap ${k.wolfGap.toFixed(1)} s, keep ${(k.keep * 100).toFixed(0)}% (${g.need}/${g.sheep.length}), grab ${k.grab.toFixed(1)}, alone <${k.alone.toFixed(1)}`);
    }
  }
} else if (question === 'idle') {
  let wins = 0, total = 0;
  for (const level of [...Array(20).keys()].map(i => i + 1).concat([21, 22, 25, 30])) {
    for (const seed of seeds.slice(0, 4)) {
      const g = sim.createGame(level, seed);
      sim.step(g, 1 / 30, { ...g.dog });
      for (let i = 0; i < (g.limit + 2) * 30 && g.status === 'play'; i++) sim.step(g, 1 / 30, null);
      total++; if (g.status === 'won') wins++;
      if (seed === seeds[0]) console.log(`evening ${level}: ${g.status}, ${g.home}/${g.sheep.length} home, ${g.taken} taken, ${g.lost - g.taken} to banks`);
    }
  }
  console.log(`idle: won ${wins}/${total}`);
  process.exitCode = wins ? 1 : 0;
} else if (question === 'wolf') {
  for (const level of [2, 4, 9, 12, 16, 20]) {
    console.log(`evening ${level}`);
    for (const chase of ['always', 'near', 'never']) console.log(`  chase ${chase.padEnd(6)} ${run(level, careful({ chase })).line}`);
  }
} else if (question === 'shut') {
  const shutting = opts => game => { if (sim.canClose(game)) sim.closeFold(game); return P.careful(game, opts); };
  for (const level of [2, 7, 12, 20]) {
    console.log(`evening ${level}`);
    console.log(`  bring every sheep         ${run(level, careful()).line}`);
    console.log(`  shut at enough            ${run(level, shutting()).line}`);
    console.log(`  main band, shut at enough ${run(level, shutting({ main: true })).line}`);
  }
} else if (question === 'stray') {
  for (const level of [2, 5, 14, 17]) {
    console.log(`evening ${level}`);
    console.log(`  careful (fetches strays)  ${run(level, careful()).line}`);
    console.log(`  main band first           ${run(level, careful({ main: true })).line}`);
    console.log(`  main first, never chase   ${run(level, careful({ main: true, chase: 'never' })).line}`);
  }
} else {
  for (let level = 1; level <= 24; level++) console.log(`${level > 20 ? 'wave ' + (level - 20) : 'evening ' + level}: ${run(level, careful()).line}`);
}

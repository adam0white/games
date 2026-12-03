import { registerHooks } from 'node:module';
const stop = process.argv[2] ?? '5', names = (process.argv[3] ?? 'sensible').split(','), N = Number(process.argv[4] ?? 30);
registerHooks({ load(url, c, next) { const l = next(url, c); if (url.endsWith('/company.js')) return { ...l, source: String(l.source).replace('export const STOP = 5;', `export const STOP = ${stop};`) }; return l; } });
const sim = await import('./sim.js'); const { play } = await import('./bots.mjs');
const real = play('sensible', { sim, seed: 1, until: s => s.stage >= 3 }).state;
const starts = Array.from({ length: N }, (_, k) => { const s = structuredClone(real); s.co.seed = ((k + 1) * 7919) >>> 0; return s; });
for (const name of names) {
  const t0 = Date.now();
  const rows = starts.map(from => { const { state } = play(name, { sim, from, pace: name === 'line-cold' ? 5 : 2, maxSeconds: 3600, until: s => s.stage > 3 }); const co = state.co; const g = co.shops.reduce((a, s) => a + s.good, 0), b = co.shops.reduce((a, s) => a + s.back, 0);
    return { min: state.stage > 3 ? (state.t - from.t) / 60000 : Infinity, back: 100 * b / (g + b), sets: co.sets, reads: co.readsN, count: co.count }; });
  const mean = k => rows.reduce((a, r) => a + r[k], 0) / rows.length, mins = rows.map(r => r.min);
  console.log(name.padEnd(16), 'stop', stop, 'mean', mean('min').toFixed(2), 'min', Math.min(...mins).toFixed(1), 'max', Math.max(...mins).toFixed(1), 'back%', mean('back').toFixed(1), 'sets', mean('sets').toFixed(1), 'reads', mean('reads').toFixed(0), 'count', Math.round(mean('count') / 1000), (Date.now() - t0) + 'ms');
}

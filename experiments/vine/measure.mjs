// node experiments/vine/measure.mjs [who,who,...] [seeds] [--off=light|weed|dawn|anger] [--pace=calm] [--mode=endless|daily]
// Each gardener (gardener.js) plays every bed on the same seeds. Prints, per bed: wins/seeds, mean stars, mean
// finish time against the night and the star mark, bindweed cuts. --off switches one rule off, to show the numbers move.
import { readFile } from 'node:fs/promises';
import { WHO, gardener } from './gardener.js';
const arg = n => process.argv.find(a => a.startsWith('--' + n + '='))?.split('=')[1];
const off = arg('off'), pace = arg('pace') ?? 'brisk', mode = arg('mode') ?? 'bed';
let code = await readFile(new URL('./sim.js', import.meta.url), 'utf8');
const swap = { light: ['const light = lightAt(s, tip);', 'const light = 1;'], weed: ['if (tip.weed) { s.status = \'choked\'; return; }', 'if (tip.weed) continue;'],
  dawn: ['else if (s.time >= s.night) s.status = \'dawn\';', ''], anger: ['s.anger * 1.22', 's.anger * 1'] }[off];
if (off && (!swap || !code.includes(swap[0]))) throw new Error('unknown or stale --off');
if (swap) code = code.replace(swap[0], swap[1]);
code = code.replace("'../kit/curve.js'", JSON.stringify(new URL('../kit/curve.js', import.meta.url).href));
const sim = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
const pos = process.argv.slice(2).filter(a => !a.startsWith('--'));
const who = (pos[0] ?? Object.keys(WHO).join()).split(','), n = Number(pos[1] ?? 12);
const seeds = Array.from({ length: n }, (_, i) => Math.imul(i + 1, 2654435761) >>> 0);
export function play(sim, level, seed, kind, mode = 'bed', pace = 'brisk') {
  const [name, ...kv] = kind.split(':'), spec = kv.length ? { ...WHO[name], ...Object.fromEntries(kv.map(x => x.split('=')).map(([a, b]) => [a, Number(b)])) } : name;
  const s = sim.createBed(level, seed, mode, { pace }), step = gardener(spec, seed + level);
  while (s.status === 'growing' && s.time < 200) {
    const a = step(s);
    if (a?.aim) sim.aim(s, a.aim.x, a.aim.y); else if (a?.cut) sim.prune(s, a.cut.from.x, a.cut.from.y, a.cut.to.x, a.cut.to.y);
    sim.tick(s);
  }
  return s;
}
const levels = mode === 'bed' ? sim.BEDS : mode === 'daily' ? 1 : 14;
console.log(`off=${off ?? '-'} pace=${pace} mode=${mode} seeds=${n}; cells: wins stars time/night(mark) weedcuts`);
for (const k of who) {
  const cells = [];
  for (let level = 1; level <= levels; level++) {
    let wins = 0, st = 0, t = 0, cuts = 0, night = 0, mark = 0; const why = {};
    for (const seed of seeds) {
      const s = play(sim, level, mode === 'daily' ? seed : seed, k, mode, pace);
      if (s.status === 'won') { wins++; st += sim.stars(s); t += s.time; } else why[s.status] = (why[s.status] ?? 0) + 1;
      cuts += s.weedCuts; night = s.night; mark = s.mark;
    }
    cells.push(`${String(level).padStart(2)}: ${wins}/${n} ★${(st / n).toFixed(1)} ${wins ? (t / wins).toFixed(1) : '-'}/${night.toFixed(0)}(${mark.toFixed(0)}) c${(cuts / n).toFixed(1)} ${Object.entries(why).map(e => e.join(':')).join(' ')}`);
  }
  console.log(k + '\n  ' + cells.join('\n  '));
}

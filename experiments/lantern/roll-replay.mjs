// Round twenty-one: the owner's session replayed by the competent bot (NOTES.md, "Round twenty-one"). Knob stretch ×3, Finer steps on,
// Reward floor ×-1, Reward ceiling ×1000, Random every night at Wild, nights 50 to 55, the owner loadout. Run from the repo root:
//   node experiments/lantern/roll-replay.mjs <tree> <main|branch> [rolls]
// where <tree> is a checkout (for main, e.g. git archive 314aea27 experiments | tar -x -C <dir>). main rolls as origin/main did
// (each knob uniform over its steps, no check); branch through roll.js. Prints one JSON line.
const [root, which, N = '200'] = process.argv.slice(2);
const { resolve } = await import('node:path'), { pathToFileURL } = await import('node:url');
const L = pathToFileURL(resolve(root, 'experiments/lantern')).href;
const fit = await import(`${L}/mods-fit.mjs`);
const ver = (await import('node:fs')).readFileSync(new URL(`${L}/mods-fit.mjs`), 'utf8').match(/mods\/index\.js\?v=(\d+)/)[1];
const M = await import(`${L}/mods/index.js?v=${ver}`);
const R = which === 'branch' ? await import(`${L}/roll.js?v=2`) : null;
let a = 0x9e3779b9; const rand = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
M.setMeta({ reach: 3, fine: true, floor: -1, cap: 1000 });
// Round twenty-two: on a tree with mods/index.js steps, the steps Knob stretch ×3 offers (the listed ones and those it adds).
const stepsOf = id => M.ladder(id, M.steps ? M.steps(id) : M.codes(id));
const rows = []; let tries = 0, t0 = Date.now();
for (let i = 0; i < Number(N); i++) {
  const night = 50 + (i % 6), seed = 1000 + i * 7919;
  let pick, x;
  if (R) { const r = R.rollNight(seed, night, stepsOf, rand, 'wild'); pick = r.pick; tries += r.tries; x = M.reward(pick, null, night); }
  else { const p = {}; for (const m of M.MODS) { const cs = stepsOf(m.id), c = cs[Math.floor(rand() * cs.length)]; if (c && c !== m.def && !Object.keys(p).some(id => M.clash(id, m.id, p[id], c))) p[m.id] = c; } pick = M.pick(p); x = M.reward(pick); }
  const o = fit.ride(seed, night, pick, fit.LOADOUTS.owner);
  let banked;
  if (M.banked) banked = M.banked(o.taken, x, o.dawn, o.progress, 3, true).banked;
  else { const mult = M.paid(x, o.dawn), got = Math.round(o.taken * mult), least = Math.round(3 * Math.min(1, mult)); banked = mult < 0 ? got : Math.max(least, got); }
  const fresh = fit.ride(seed + 104729, night, pick, fit.LOADOUTS.new);
  rows.push({ x, dawn: o.dawn, t: o.t, banked, n: Object.keys(pick).length, fresh3: fresh.t < 3 });
}
const q = (xs, p) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const xs = rows.map(r => r.x), cls = r => (r.dawn ? 'dawn' : r.t < 3 ? 'instant' : 'slow');
const by = k => rows.filter(r => cls(r) === k), mean = rs => rs.length ? (rs.reduce((a, r) => a + r.banked, 0) / rs.length).toFixed(1) : '-';
console.log(JSON.stringify({ which, rolls: rows.length, under3s: (rows.filter(r => r.t < 3).length / rows.length).toFixed(3), under3sFreshSeedNewBoat: (rows.filter(r => r.fresh3).length / rows.length).toFixed(3), dawn: (by('dawn').length / rows.length).toFixed(3),
  totals: { p10: q(xs, 0.1), p25: q(xs, 0.25), median: q(xs, 0.5), p75: q(xs, 0.75), p90: q(xs, 0.9), below0: (xs.filter(v => v < 0).length / xs.length).toFixed(2), below1: (xs.filter(v => v < 1).length / xs.length).toFixed(2), above1: (xs.filter(v => v > 1).length / xs.length).toFixed(2) },
  netPerRoll: { dawn: [by('dawn').length, mean(by('dawn'))], slow: [by('slow').length, mean(by('slow'))], instant: [by('instant').length, mean(by('instant'))], all: mean(rows) },
  knobsPerRoll: (rows.reduce((a, r) => a + r.n, 0) / rows.length).toFixed(1), meanTries: R ? (tries / rows.length).toFixed(1) : null, perMinute: (rows.reduce((a, r) => a + r.banked, 0) / (rows.reduce((a, r) => a + r.t, 0) / 60)).toFixed(1), secs: (Date.now() - t0) / 1000 }));

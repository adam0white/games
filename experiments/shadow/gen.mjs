// node experiments/shadow/gen.mjs <tier> <count> <seed> : finds rooms.
// A room is kept only when the real solver gets out, each element matters,
// and the tier's own demand holds. Prints JSON lines with measures.
import { mulberry32 } from '../kit/seed.js';
import { parse, solve, run, start, blindStep, toward, GO } from './sim.js';
import { blind, careless, traps } from './bots.js';

const pick = (r, a) => a[r() * a.length | 0];
const between = (r, lo, hi) => lo + (r() * (hi - lo + 1) | 0);

export const TIERS = {
  // name: [w, h, walls, min, max, features, demand(trail, room)]
  hello: { w: [3, 4], h: [2, 3], walls: [0, .15], len: [2, 5], star: [1, 2], bond: 2,
    need: t => t[1].last.verdict === 'refused' },
  copy: { w: [4, 5], h: [4, 5], walls: [.1, .3], len: [5, 12], star: [1, 4], bond: 2,
    need: t => t.some(s => s.last?.pushed) },
  plans: { w: [4, 5], h: [4, 6], walls: [.08, .25], len: [6, 14], star: [2, 5], wish: 1, bond: 2,
    need: t => t.some(s => s.last?.got >= 0) && t.some(s => s.last?.action === 'copy' && s.last.glareCross) },
  wilful: { w: [5, 6], h: [5, 6], walls: [.08, .25], len: [8, 18], star: [1, 5], wish: [1, 2], bond: [1, 2], pat: [1, 3],
    need: t => t.filter(s => s.last && s.last.verdict !== 'assented').length >= 2 && t.some(s => s.last?.got >= 0) },
  lamps: { w: [5, 6], h: [5, 6], walls: [.08, .25], len: [8, 20], star: [0, 3], lamp: 1, wish: [0, 1], bond: [2, 3],
    need: (t, room) => t.some((s, i) => i && s.lamps !== t[i - 1].lamps) },
  gates: { w: [5, 6], h: [5, 7], walls: [.1, .28], len: [9, 22], star: [0, 4], gate: 1, lamp: [0, 1], wish: [0, 1], bond: [2, 3],
    need: t => t.some((s, i) => i && s.gate !== t[i - 1].gate) },
  beam: { w: [5, 6], h: [5, 7], walls: [.08, .22], len: [9, 22], star: [0, 2], beam: 1, wish: [0, 1], bond: 2,
    need: t => t.some(s => s.last && s.last.verdict !== 'assented') },
  mirror: { w: [5, 6], h: [5, 7], walls: [.08, .25], len: [9, 24], star: [0, 3], mirror: [1, 2], wish: [0, 1], lamp: [0, 1], bond: [2, 3],
    need: t => t.some((s, i) => i && s.mir !== t[i - 1].mir) },
  all: { w: [6, 6], h: [6, 7], walls: [.1, .25], len: [12, 30], star: [0, 4], mirror: [0, 1], wish: [1, 2], lamp: [0, 1], gate: [0, 1], beam: [0, 1], bond: [1, 2], pat: [2, 3],
    need: (t, room) => t.filter(s => s.last && s.last.verdict !== 'assented').length >= 2 && new Set(room.g.replace(/[.#KSDd]/g, '')).size >= 4 },
};
const num = (r, v) => Array.isArray(v) ? between(r, v[0], v[1]) : v || 0;

export function draft(r, T) {
  const w = num(r, T.w), h = num(r, T.h), n = w * h, g = Array(n).fill('.');
  const dens = T.walls[0] + r() * (T.walls[1] - T.walls[0]);
  for (let i = 0; i < n; i++) if (r() < dens) g[i] = '#';
  const free = () => { for (let k = 0; k < 200; k++) { const i = r() * n | 0; if (g[i] === '.') return i; } return -1; };
  const put = c => { const i = free(); if (i >= 0) g[i] = c; return i; };
  const line = (c, len) => {            // a short run of cells
    let i = free(); const d = r() < .5 ? 1 : w;
    for (let k = 0; k < len && i >= 0 && i < n; k++) { if (g[i] === '.') g[i] = c; if (d === 1 && i % w === w - 1) break; i += d; }
  };
  for (const c of 'KSDd') if (put(c) < 0) return null;
  for (let k = num(r, T.wish); k > 0; k--) put(k === 2 ? 'v' : 'w');
  for (let k = num(r, T.star); k > 0; k--) line('*', between(r, 1, 3));
  if (num(r, T.lamp)) { put('A'); for (let k = between(r, 1, 2); k > 0; k--) line('a', between(r, 1, 3)); }
  if (num(r, T.gate)) { put('p'); for (let k = between(r, 1, 2); k > 0; k--) put('g'); }
  for (let k = num(r, T.mirror); k > 0; k--) put('m');
  if (num(r, T.beam)) { const i = free(), d = r() < .5 ? 1 : w; for (let k = 0; k < 3; k++) { const j = i + d * k; if (j < n && g[j] === '.' && (d !== 1 || (j / w | 0) === (i / w | 0))) g[j] = '123'[k]; } if (r() < .6) line(pick(r, '123'), 2); }
  const rows = []; for (let y = 0; y < h; y++) rows.push(g.slice(y * w, y * w + w).join(''));
  let opts = `b${num(r, T.bond) || 2}`;
  if (T.pat) opts += `p${num(r, T.pat)}`;
  return rows.join('/') + ';' + opts;
}

const strip = (text, re) => { const [g, o] = text.split(';'); return g.replace(re, '.') + ';' + o; };
export function measure(text, T) {
  let room; try { room = parse(text); } catch { return null; }
  // every open cell can be walked to
  const seen = new Set([room.kid]), q = [room.kid];
  for (const i of q) for (let d = 0; d < 4; d++) { const j = toward(room, i, d); if (j >= 0 && !seen.has(j)) { seen.add(j); q.push(j); } }
  for (let i = 0; i < room.g.length; i++) if (room.g[i] !== '#' && !seen.has(i)) return null;
  const sol = solve(room, start(room), undefined, 50000);
  if (!sol.path) return null;
  const len = sol.path.length;
  if (T && (len < T.len[0] || len > T.len[1])) return null;
  const { trail } = run(room, sol.path);
  // mark steps where she walked into light because she trusts you
  trail.forEach(s => { if (s.last?.glare) s.last.glareCross = true; });
  if (T?.need && !T.need(trail, room)) return null;
  // each kind of thing in the room must change the answer
  for (const re of [/\*/g, /[wv]/g, /[aA]/g, /[gp]/g, /m/g, /[123]/g]) {
    if (!re.test(room.g)) continue;
    const other = solve(parse(strip(text, re)), undefined, undefined, 50000).path;
    if (other && other.length === len && sameEnd(room, text, re, sol.path)) return null;
  }
  const b = solve(room, start(room), blindStep, 30000).path;
  room.limit = len + Math.max(3, Math.ceil(len * .35)); room.par = len + 1;
  const blindWon = blind(room).won;
  let lucky = 0; for (let s = 1; s <= 40; s++) lucky += careless(room, s).won;
  const tr = traps(room);
  const events = trail.filter(s => s.last && s.last.verdict !== 'assented').length;
  const gos = sol.path.filter(a => a === GO).length;
  const kinds = new Set(room.g.replace(/[.#KSDd]/g, '').replace(/v/g, 'w').replace(/[A]/g, 'a').replace(/[23]/g, '1').replace(/p/g, 'g')).size;
  const score = len + events * 1.5 + kinds * 1.5 + (tr.dead < 0 ? 5 : tr.dead * 12) + Math.log2(sol.seen) * .5;
  return { text, len, events, gos, kinds, blindPlan: b ? b.length : 0, blindWon, lucky, dead: +tr.dead.toFixed(2), states: tr.total, score: +score.toFixed(1), path: sol.path.join('') };
}
// Removing a thing can leave the length the same by luck; it only counts as
// useless when the very same moves still get out.
function sameEnd(room, text, re, path) { try { return run(parse(strip(text, re)), path).st.out === 'won'; } catch { return false; } }

if (process.argv[1].endsWith('gen.mjs')) {
  const [tier, count = 10, seed = 1] = process.argv.slice(2);
  const T = TIERS[tier], r = mulberry32(+seed * 7919 + tier.length);
  const seenTexts = new Set();
  let found = 0, tries = 0;
  const t0 = Date.now();
  while (found < +count && tries < 400000 && Date.now() - t0 < (+process.argv[5] || 240) * 1000) {
    tries++;
    const text = draft(r, T);
    if (!text || seenTexts.has(text)) continue;
    seenTexts.add(text);
    const m = measure(text, T);
    if (!m) continue;
    found++;
    console.log(JSON.stringify({ tier, ...m }));
  }
  console.error(tier, 'found', found, 'in', tries, 'tries', ((Date.now() - t0) / 1000).toFixed(0) + 's');
}

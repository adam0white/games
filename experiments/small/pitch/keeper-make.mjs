// Makes keeper.js: node keeper-make.mjs > keeper.js. Run once; the output is committed and checked by bots.mjs.
// The keeper's pages are defence puzzles (keeper-rules.js). Positions come from seeded bot-against-bot play on the
// ladder's rungs, so they look like real matches: Blue to move near its own goal, no way to score this turn, and the
// move the Medium bot would make loses to a Red scoring chain. Kept when at most 40% of the ways to finish the turn
// are safe. Eight are chosen so the share of safe ways falls page by page.
import { create, apply, xy, mulberry32, rungTurn, botTurn } from './sim.js';
import { scoringChain, turnEnds } from './keeper-rules.js';

const PAGES = 8, found = [], seen = new Set();
for (let g = 0; g < 1600 && found.length < 48; g++) {
  const rng = mulberry32(900001 + g * 7919), first = g & 1, s = create(8, 10, first), moves = [];
  const blue = 2 + Math.floor(rng() * 4), red = 4 + Math.floor(rng() * 3);
  let took = false;
  while (s.winner < 0 && moves.length < 120 && !took) {
    if (s.turn === 0 && moves.length >= 10 && xy(s, s.ball).y >= 5 && scoringChain(s) === null) {
      const ends = turnEnds(s, 200);
      if (ends && ends.length >= 6) {
        const safe = ends.filter(e => e.safe), pass = ends.filter(e => e.end === 'pass');
        const obvious = botTurn(s, 1, mulberry32(1)).join('');
        const key = s.ball + ':' + s.mask.join('');
        if (safe.length && safe.length / ends.length <= 0.4 && pass.length > safe.length && !safe.some(e => e.chain.join('') === obvious) && !seen.has(key)) {
          seen.add(key);
          found.push({ w: 8, h: 10, first, moves: moves.join(''), rate: safe.length / ends.length, lines: Math.min(...safe.map(e => e.chain.length)), ends: ends.length, safe: safe.length });
          took = true;
        }
      }
    }
    for (const d of rungTurn(s, s.turn === 0 ? blue : red, rng)) { apply(s, d); moves.push(d); if (s.winner >= 0) break; }
  }
}
if (found.length < PAGES) { console.error(`only ${found.length} pages found`); process.exit(1); }
// Easiest first: the larger share of safe ways, then the shorter safe chain. Eight spread evenly over the candidates.
found.sort((a, b) => b.rate - a.rate || a.lines - b.lines);
const pick = Array.from({ length: PAGES }, (_, i) => found[Math.round(i * (found.length - 1) / (PAGES - 1))]);
pick.forEach((p, i) => console.error(`${i + 1}. safe ${p.safe}/${p.ends} (${(p.rate * 100).toFixed(0)}%), shortest safe chain ${p.lines}, setup ${p.moves.length} lines`));
console.log(`// Paper Pitch keeper's pages, made by keeper-make.mjs (seeded; do not edit by hand). Checked by bots.mjs.
export const KEEPER = [
${pick.map((p, i) => `  ${JSON.stringify({ id: 'k' + (i + 1), w: p.w, h: p.h, first: p.first, moves: p.moves })},`).join('\n')}
];`);

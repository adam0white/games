// Dev tool, run by hand after a rule or briefing change:  node build.mjs
// Runs check.mjs with Human Framework asked live for every moment, and writes
// each answer as given to answers.js so the page and the check need not ask again.
// node build.mjs pieces  first finds set pieces in real match positions and writes pieces.js anew, easiest first.
// Not for a rule change: saves keep solved puzzles by number, so the twelve in pieces.js must stay where they are.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
process.env.SUBSTITUTE_LIVE = '1';
const { start, play, teams, setPiece, advance, council, swap } = await import('./sim.js');
const { choose, usual, lines } = await import('./bots.js');
const { memo, pack } = await import('./people.js');
const here = new URL('.', import.meta.url).pathname;
const t0 = Date.now(), secs = () => ((Date.now() - t0) / 1000).toFixed(0) + 's';

// ----- set pieces -----
if (process.argv[2] === 'pieces') {
const fails = (s, pick) => {
  while (!s.outcome) s = play(s, pick(s));
  return s.outcome !== 'won';
};
const found = [], seen = new Set();
for (const bot of ['careful', 'obeys']) for (const team of teams.keys()) for (let seed = 1; seed <= 12; seed++) {
  let s = start({ team, seed });
  while (!s.outcome) {
    if (s.side === 0 && s.turn > 0) {
      const def = [team, seed * 100 + s.turn, 2, s.lane, s.row, s.opp, s.on, s.en, s.hearts, s.since.map(x => Math.min(x, 9)), s.sore];
      const key = JSON.stringify(def.slice(3));
      if (!seen.has(key)) {
        seen.add(key);
        const p = setPiece(0, def);
        if (fails(p, x => ({ sub:null, calls:usual(x) })) && fails(p, x => choose(x, 'obeys'))) {
          const { wins, total } = lines(p);
          if (wins && wins / total <= .2) found.push({ def, wins, total, share:wins / total });
        }
      }
    }
    s = play(s, choose(s, bot));
  }
}
found.sort((a, b) => b.share - a.share || a.def[1] - b.def[1]);
// Twelve spread over the range, no two with the same board and line-up.
const N = 12, chosen = [], boards = new Set();
const board = c => JSON.stringify(c.def.slice(3, 7));
for (let i = 0; i < N; i++) {
  const at = Math.round(i * (found.length - 1) / (N - 1));
  const pick = [...found.keys()].sort((a, b) => Math.abs(a - at) - Math.abs(b - at)).map(k => found[k]).find(c => !boards.has(board(c)));
  if (pick) { boards.add(board(pick)); chosen.push(pick); }
}
chosen.sort((a, b) => b.share - a.share || a.def[1] - b.def[1]);
console.log('set pieces: candidates', found.length, 'kept', chosen.map(c => c.wins + '/' + c.total).join(' '), secs());
fs.writeFileSync(here + 'pieces.js', `// Written by build.mjs. Each row is a set piece, easiest first (most first plays that still score).
// [team, seed, plays, ball lane, our rows, their rows, on, legs, hearts, plays since each got their way, sore]
export const pieces = [
${chosen.map(c => '  ' + JSON.stringify(c.def) + ',').join('\n')}
];
`);
  // pieces.js is read when sim.js loads, so the answers are gathered in a second process.
  execFileSync(process.execPath, [here + 'build.mjs'], { stdio:'inherit' });
  process.exit(0);
}

// ----- every moment the check meets, asked live -----
await import('./check.mjs');
const table = Object.fromEntries([...memo].sort(([a], [b]) => a < b ? -1 : 1).map(([k, v]) => [k, pack(v)]));
fs.writeFileSync(here + 'answers.js', `// Written by build.mjs: Human Framework's own answers, as given. ${memo.size} moments.
export const table = ${JSON.stringify(table, null, 0).replace(/","/g, '",\n"')};
`);
console.log('answers', memo.size, secs());

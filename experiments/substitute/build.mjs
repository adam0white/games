// Dev tool, run by hand after a rule or briefing change:  node build.mjs
// Runs check.mjs with Human Framework asked live for every moment, and writes
// each answer as given to answers.js so the page and the check need not ask again.
// node build.mjs win  looks for "Win it back" puzzles in real match positions; with  win write  it adds them at the end of pieces.js.
// Saves keep solved puzzles by number, so a row that is there never moves and is never replaced.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
process.env.SUBSTITUTE_LIVE = '1';
const { start, play, teams, setPiece } = await import('./sim.js');
const { choose, usual, lines } = await import('./bots.js');
const { memo, pack } = await import('./people.js');
const here = new URL('.', import.meta.url).pathname;
const t0 = Date.now(), secs = () => ((Date.now() - t0) / 1000).toFixed(0) + 's';

// ----- more puzzles -----
if (process.argv[2] === 'win') {
if (process.argv[3] === 'write' && fs.readFileSync(here + 'pieces.js', 'utf8').includes(',"win"]')) throw Error('"Win it back" is in pieces.js already: a second write would add the same boards again');
const fails = (s, pick) => {
  while (!s.outcome) s = play(s, pick(s));
  return s.outcome !== 'won';
};
const found = [], seen = new Set();
for (const bot of ['careful', 'obeys']) for (const team of teams.keys()) for (let seed = 1; seed <= 24; seed++) {
  let s = start({ team, seed });
  while (!s.outcome) {
    if (s.side === 1 && s.turn > 0) {
      const def = [team, seed * 100 + s.turn, 2, s.lane, s.row, s.opp, s.on, s.en, s.hearts, s.since.map(x => Math.min(x, 9)), s.sore, 'win'];
      const key = JSON.stringify(def.slice(3));
      if (!seen.has(key)) {
        seen.add(key);
        const p = setPiece(0, def);
        if (fails(p, x => ({ sub:null, calls:usual(x) })) && fails(p, x => choose(x, 'obeys'))) {
          const { wins, total, once } = lines(p), ready = p.intent.opts?.map(o => o.act + (o.step || '')).sort().join() ?? p.intent.act;
          if (wins && wins / total <= .2) found.push({ def, wins, total, once, ready, share:wins / total, alone:lines(p, false).wins > 0 });
        }
      }
    }
    s = play(s, choose(s, bot));
  }
}
found.sort((a, b) => b.share - a.share || a.def[1] - b.def[1]);
// Twelve spread over the range. No two with the same players standing on the same rows, whoever they are; the least used
// kind of threat first when there is a choice. The first three can be done without a change, and nobody in them is at no hearts.
const N = 12, chosen = [], boards = new Set(), kinds = {};
const board = c => JSON.stringify(c.def.slice(3, 6));
for (let i = 0; i < N; i++) {
  const from = i * found.length / N, room = found.length / N;
  const pick = [...found.keys()].filter(k => !boards.has(board(found[k])) && Math.abs(k - from - room / 2) <= room
    && (i > 2 || (found[k].alone && found[k].def[6].every(id => found[k].def[8][id] > 0))))
    .sort((a, b) => (kinds[found[a].ready] || 0) - (kinds[found[b].ready] || 0) || Math.abs(a - from) - Math.abs(b - from)).map(k => found[k])[0];
  if (pick) { boards.add(board(pick)); kinds[pick.ready] = (kinds[pick.ready] || 0) + 1; chosen.push(pick); }
}
chosen.sort((a, b) => b.share - a.share || a.def[1] - b.def[1]);
console.log('win it back: positions', seen.size, 'candidates', found.length, 'kept', chosen.map(c => c.wins + '/' + c.total + ' ' + c.ready).join('; '), secs());
if (process.argv[3] !== 'write') process.exit(0);
// Only ever added at the end: what is there stays, letter for letter.
fs.writeFileSync(here + 'pieces.js', fs.readFileSync(here + 'pieces.js', 'utf8').replace(/\];\s*$/, chosen.map(c => '  ' + JSON.stringify(c.def) + ',\n').join('') + '];\n'));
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

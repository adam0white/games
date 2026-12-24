// The rules of v3.js as text, to play by hand:  node v3-play.mjs help
import { line, start, setPuzzle, next, teams, council, orders, swap, slots, forecast, W, H, sq, col, row, kind, squad } from './v3.js';
import { choose } from './v3-bots.js';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
// Squares are a1 (our goal line, left) to d5. Ours: E N U K L (Efe Nil Umut Kaan eLa). Theirs: 1 2 3 4. * has the ball.
export const at = p => 'abcd'[col(p)] + (row(p) + 1);
const mark = id => 'ENUKL'[id], who = (s, k) => squad[s.on[k]].name;
export const word = (s, k, o) => o.startsWith('pass') ? 'pass ' + who(s, +o[4]) : isNaN(o) ? o : (kind(s, k, o) === 'tackle' ? 'tackle ' : '') + at(+o);
export function board(s) {
  const out = ['      THEIR GOAL'];
  for (let r = H - 1; r >= 0; r--) {
    let l = `  ${r + 1} `;
    for (let c = 0; c < W; c++) {
      const p = sq(c, r), k = s.pos.indexOf(p), i = s.opp.indexOf(p), to = s.intent.to.findIndex((q, j) => q === p && s.opp[j] !== p);
      l += (k >= 0 ? mark(s.on[k]) + (s.side === 0 && s.k === k ? '*' : ' ') : i >= 0 ? (i + 1) + (s.side === 1 && s.k === i ? '*' : ' ') : '. ') + (to >= 0 ? '<' + (to + 1) : '  ') + ' ';
    }
    out.push(l);
  }
  out.push('     a    b    c    d', '      OUR GOAL');
  const runs = [...s.opp.keys()].filter(i => s.intent.to[i] !== s.opp[i] && !(s.side === 1 && i === s.k)).map(i => `${i + 1} (${s.jobs[i]}) ${at(s.opp[i])}>${at(s.intent.to[i])}` + ((s.intent.via?.[i] ?? -1) >= 0 ? ` over ${at(s.intent.via[i])}` : '') + (s.side === 0 && s.pos[s.k] === s.intent.to[i] ? ' TAKES THE BALL' : ''));
  const ball = s.intent.acts.map((a, n) => `${n + 1}. ${a.act}${a.act === 'pass' ? ' to ' + (a.mate + 1) : ''} [${a.path.map(at).join(' ')}]` + (!a.then ? '' : a.shut < 0 ? ' AND SHOOTS AT ONCE' : ` and would shoot, ${who(s, a.shut)} stands below`));
  out.push('  Their arrows: ' + (runs.join(', ') || 'nobody moves') + (ball.length ? ' | ball: ' + ball.join('  else ') : ''));
  return out.join('\n');
}
export const people = s => '  ' + [...s.on, ...s.bench].map((id, n) => `${n === s.on.length ? '| bench: ' : ''}${squad[id].name} legs ${s.en[id]} hearts ${s.hearts[id]}${s.ran[id] && id === 3 ? ' rests after his run' : ''}${s.sore[id] >= 0 ? ' sore at ' + squad[s.sore[id]].name : ''}`).join(', ');
export function answers(s) {
  const said = council(s);
  return slots(s).map(k => `  ${who(s, k).padEnd(5)}` + orders(s, k).map(o => { const r = said[k][o]; return word(s, k, o) + (o.startsWith('pass') && !line(s.pos[k], s.pos[+o[4]]) ? ' (no straight line yet)' : '') + (r.cause ? ` -> NO, ${r.cause}: ${word(s, k, r.action)}` : ''); }).join(' | ')).join('\n');
}
// One event as a sentence. b is the position before the play, after any change.
export const say = (b, e) => ({
  tackle:() => `${who(b, e.k)} takes the ball off ${e.i + 1} on ${at(e.at)}`, move:() => `${who(b, e.k)} goes to ${at(e.at)}`, stuck:() => `${who(b, e.k)} finds ${at(e.at)} taken`,
  shot:() => `${who(b, e.k)} shoots`, noline:() => `no straight line to ${who(b, e.x)}, ${who(b, e.k)} keeps the ball`,
  cut:() => `${e.i + 1} ${e.walked ? 'walks into' : 'stands in'} the pass of ${who(b, e.k)} on ${at(e.at)}`, pass:() => `${who(b, e.k)} passes to ${who(b, e.x)}${e.through ? ' through a man' : ''}`, mend:() => `${who(b, e.k)} is no longer sore`,
  theyshoot:() => `${e.i + 1} shoots${e.quick ? ' at once' : ''}`, stop:() => `${who(b, e.k)} stands on the ${e.act} of ${e.i + 1} and has the ball`, run:() => `${e.i + 1} goes to ${at(e.at)}`, shield:() => `Umut keeps the ball from ${e.i + 1}`,
  robbed:() => `${e.i + 1} takes the ball off ${who(b, e.k)}`, held:() => `${e.i + 1} cannot go to ${at(e.at)}`, theypass:() => `${e.i + 1} passes to ${e.j + 1}`, snub:() => `${who(b, e.k)} is sore at ${who(b, e.x)}`,
  heart:() => `${who(b, e.k)} ${e.d > 0 ? '+' : '-'}heart (${e.why})`, goal:() => e.side ? 'GOAL FOR THEM' : `GOAL by ${who(b, e.i)}` })[e.t]();
export const tell = (b, n) => '  => ' + slots(b).map(k => who(b, k) + ': ' + word(b, k, n.acts[k])).join(', ') + '. ' + n.events.map(e => say(b, e)).join('; ') + `.  ${n.goals.join('-')}`;
// "Efe b3, Nil pass Efe, Umut hold; sub Efe>Kaan"
export function parse(s, text) {
  const find = n => squad.findIndex(p => p.name.toLowerCase().startsWith(n.toLowerCase()));
  let sub = null;
  const parts = text.split(/[;,]/).map(x => x.trim()).filter(Boolean), change = parts.find(x => /^sub /i.test(x));
  if (change) { const [a, b] = change.slice(4).split('>').map(find); sub = [s.on.indexOf(a), s.bench.indexOf(b)]; }
  const t = swap(s, sub), calls = slots(t).map(() => 'hold');
  for (const x of parts) if (x !== change) {
    const [n, ...rest] = x.split(' '), k = t.on.indexOf(find(n)); let o = rest.join(' ');
    if (k < 0) throw Error('Who? ' + x);
    calls[k] = /^pass/.test(o) ? 'pass' + t.on.indexOf(find(o.slice(5))) : (o = o.replace('tackle ', ''), /^[a-d][1-5]$/.test(o)) ? String(sq('abcd'.indexOf(o[0]), o[1] - 1)) : o;
    if (!orders(t, k).includes(calls[k])) throw Error('Not possible now: ' + x);
  }
  return { sub, calls };
}
export const full = s => `Play ${s.turn + 1} of ${s.limit}. ${s.goals.join('-')}. ${s.side ? 'They have' : 'We have'} the ball. Changes left ${s.subs}.\n${board(s)}\n${people(s)}`;
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [what = '1', ...plays] = process.argv.slice(2);
  if (what === 'help') console.log(`node v3-play.mjs <seed[:opponent 0-5[:trio]]> "Efe b3, Nil pass Efe, Umut hold" ...   your match, one argument a play (trio such as 034; "?..." shows a forecast only)
node v3-play.mjs position.json ...   a position for setPuzzle
node v3-play.mjs auto <seed[:opponent[:trio]]>   the careful coach plays (BOT=obeys for the one who assumes yes)`);
  else {
    const auto = what === 'auto', name = auto ? plays.shift() ?? '1' : what, [seed, team = 0, trio = '012'] = name.split(':');
    let s = name.endsWith('.json') ? setPuzzle(JSON.parse(readFileSync(name))) : start({ seed:+seed, team:+team, on:[...trio].map(Number) });
    console.log(s.puzzle ? `Aim: ${s.aim} in ${s.limit} plays` : `Match against ${teams[s.team].id}, jobs ${s.jobs.join(', ')}`);
    for (let n = 0; !s.outcome && (auto || n < plays.length); n++) {
      const only = !auto && plays[n][0] === '?', m = auto ? choose(s, process.env.BOT || 'careful') : parse(s, only ? plays[n].slice(1) : plays[n]), b = swap(s, m.sub);
      if (only) { console.log('  Forecast ' + plays[n].slice(1) + '\n' + tell(b, { ...forecast(s, m.calls, m.sub) })); continue; }
      if (auto || n >= plays.length - 1) console.log(full(s));
      console.log('  Orders: ' + (m.sub ? `sub ${who(s, m.sub[0])}>${who(b, m.sub[0])}; ` : '') + slots(b).map(k => who(b, k) + ' ' + word(b, k, m.calls[k])).join(', '));
      s = next(s, m.calls, m.sub);
      console.log(tell(b, s) + '\n');
    }
    console.log(s.outcome ? `Over: ${s.outcome} ${s.goals.join('-')}` : full(s) + '\n' + answers(s));
  }
}

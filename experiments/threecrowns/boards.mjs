// node boards.mjs [seeds] [write]   Searches the board lists of main.js: which seeds the 'short' bot wins, and in what order a level shows them.
// node boards.mjs check             Plays 'short' on the lists that main.js has now. Run it after every change to a rule number; if a board is lost, search again.
// With `write` the lists go straight into main.js. Seeds 1 to [seeds] (default 160) a level, daily from 5001. Real HF answers. Long: use the suite lock.
// RAW=file keeps what was found, and reads it back if the file is there: a change to the choice or the order then takes no new search.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { start, play, replay, save, ask, turn, route, price, near, joined, crowns, lostAlready, N, NEED, LEVELS } from './sim.js';
import { run, lines, est, HABITS } from './bots.js';

const guestsAt = s => { const j = joined(s); return s.hs.filter(h => h.seat && j[h.c] >= 0).length; }, wanted = s => s.L.goal * NEED + 2; // the third star, as main.js counts it
// Can the third star be had? A beam over whole suppers with the real answers. A yes is a line of play that replays; a no only means that this search found none.
function star(setup, width = 60) {
  let beam = [start(setup)];
  const score = s => { // what is still to seat for the star, then the bots' own estimate of the way to the crowns
    const need = Math.max(0, wanted(s) - guestsAt(s)) + s.L.goal - crowns(s), left = s.L.turns - s.turn + 1; return need > left ? 1e6 : need * 6 + est(s); };
  while (beam.length) {
    const next = new Map();
    for (const s of beam) for (const line of lines(s)) { const a = ask(s, line); for (const reply of a.replies) {
      const n = turn(s, { line, reply }, undefined, a);
      if (n.out === 'won' && guestsAt(n) >= wanted(n)) return n; if (n.out || lostAlready(n)) continue;
      const v = score(n), key = [n.planks, n.table.slice().sort((x, y) => x - y), n.hs.map(h => [h.c, h.seat, h.due])].join('|'); if (v < 1e6) next.set(key, [v, n]);
    } }
    beam = [...next.values()].sort((x, y) => x[0] - y[0]).slice(0, width).map(x => x[1]);
  }
  return null;
}
// One supper, turn by turn: who wanted a seat, what the rain threatened on the way to them, and whose thread was in the way.
function look(end) {
  const rain = new Set(), thread = new Set(); let s = start(end.setup), asked = 0;
  const cost = l => price(s, l);
  for (const m of end.moves) {
    const all = [...s.hs.map((h, i) => ['home' + i, h, end.hs[i]]), ...s.halls.map((h, i) => ['hall' + i, h, end.halls[i]])].filter(([, h, then]) => !h.seat && !h.left && then.seat);
    for (const [id, h] of all) {
      const way = route(s, h.c); if (!way) continue;
      if (s.turn < s.L.rain && cost(way) <= s.planks) { // a stream nobody holds: no seated home beside it, nor the home this line would seat
        const loose = c => s.t[c] === 2 && !s.table.includes(c) && !near[c].some(n => s.hs.some(g => g.c === n && (g.seat || g === h)));
        const avoid = new Uint8Array(N); for (let c = 0; c < N; c++) avoid[c] = +loose(c); const dry = way.some(loose) && route(s, h.c, { avoid }), more = dry ? cost(dry) - cost(way) : 0;
        if (more >= 2 && more <= 3) rain.add(id);
      }
      if (ask(s, way).why.some(k => k === 'tiff' || k === 'feud')) thread.add(id);
    }
    if (ask(s, m.line).why.some(k => k === 'tiff' || k === 'feud')) asked++;
    s = play(s, m);
  }
  return { rain: rain.size, thread: thread.size, asked };
}
function study({ level, seed, daily }) {
  const setup = { level, seed }, a = run(setup, 'short'); if (a.out !== 'won') return null; if (daily) return { seed };
  const b = run(setup, 'careful'), wins = [a, b].filter(s => s.out === 'won'), seen = wins.map(look), max = k => Math.max(...seen.map(x => x[k])), third = star(setup);
  if (third && replay(save(third)).out !== 'won') throw Error('the third star does not replay');
  return { seed, careful: b.out === 'won', turn: Math.min(...wins.map(s => s.turn - 1)), forgives: Object.keys(HABITS).filter(h => run(setup, h).out === 'won').length,
    planned: wins.some(s => !s.tally.idea.proud), third: !!third, rain: max('rain'), thread: max('thread'), asked: max('asked') };
}
// Which twelve, and in which order. The theme of the level comes first, then the wish that the last crown can be planned for and the third star can be had.
const theme = [null, null, null, b => b.rain > 0, b => b.asked > 0, b => b.rain > 0 && b.asked > 0 && b.planned];
const like = b => b.planned + b.third, more = b => (b.rain > 0) + (b.asked > 0); // `more` only parts equals
function choose12(level, all) {
  const T = theme[level] || (() => 0), pool = all.slice().sort((a, b) => T(b) - T(a) || like(b) - like(a) || more(b) - more(a) || a.seed - b.seed);
  if (level === 1 || level === 2) { // four that also forgive a player who ignores the people, then boards as they come, kinder ones first
    const easy = pool.filter(b => like(b) === 2).sort((a, b) => b.forgives - a.forgives || a.seed - b.seed).slice(0, 4);
    return [...easy, ...pool.filter(b => !easy.includes(b)).slice(0, 8).sort((a, b) => b.forgives - a.forgives || a.seed - b.seed)];
  }
  return pool.slice(0, 12).sort((a, b) => (level === 3 ? b.rain - a.rain : level === 5 ? (b.rain > 1) - (a.rain > 1) : 0) || a.turn - b.turn || a.seed - b.seed); // shorter suppers first; on level 4 those that the rain touches most, level 6 opens with one that it touches twice
}

const file = new URL('./main.js', import.meta.url), listed = src => ({ BOARDS: JSON.parse(src.match(/const BOARDS = (\[\[[\s\S]*?\]\]);/)[1]), DAYS: JSON.parse(src.match(/const DAYS = (\[[\s\S]*?\])/)[1]) });
const DAY_LEVEL = 4, DAY_SEED = 5000, DAYS = 120;
function pool(jobs, each) { // three workers; `each` may add more jobs
  return new Promise((done, fail) => { let busy = 0; const idle = [];
    const feed = () => { while (idle.length && jobs.length) { const w = idle.pop(); busy++; w.job = jobs.shift(); w.postMessage(w.job); } if (!busy && !jobs.length) { idle.forEach(w => w.terminate()); done(); } };
    for (let i = 0; i < 3; i++) { const w = new Worker(new URL(import.meta.url)); idle.push(w); w.on('error', fail); w.on('message', r => { busy--; idle.push(w); each(w.job, r); feed(); }); }
    feed(); });
}
if (!isMainThread) parentPort.on('message', job => parentPort.postMessage(study(job)));
else if (process.argv[2] === 'check') {
  const { BOARDS, DAYS } = listed(readFileSync(file, 'utf8')); let lost = 0; const jobs = [...BOARDS.flatMap((l, level) => l.map(seed => ({ level, seed, daily: 1 }))), ...DAYS.map(d => ({ level: DAY_LEVEL, seed: DAY_SEED + d, daily: 1 }))], n = jobs.length;
  await pool(jobs, (job, r) => { if (!r) { lost++; console.log('lost: level', job.level + 1, 'seed', job.seed); } }); console.log(`${n - lost} of ${n} listed boards are won.`); process.exitCode = +(lost > 0);
} else {
  const seeds = +process.argv[2] || 160, raw = process.env.RAW, old = raw && existsSync(raw) ? JSON.parse(readFileSync(raw, 'utf8')) : null, found = old?.found || LEVELS.map(() => []), days = old?.days || [], jobs = [];
  if (!old) for (let level = 0; level < LEVELS.length; level++) for (let seed = 1; seed <= seeds; seed++) jobs.push({ level, seed });
  if (!old) for (let day = 1; day <= DAYS * 2; day++) jobs.push({ level: DAY_LEVEL, seed: DAY_SEED + day, daily: 1 });
  await pool(jobs, (job, r) => { if (r) (job.daily ? days : found[job.level]).push(r); }); if (raw && !old) writeFileSync(raw, JSON.stringify({ found, days }));
  const BOARDS = found.map((all, level) => {
    all.sort((a, b) => a.seed - b.seed); const twelve = choose12(level, all), n = (l, k) => l.filter(b => b[k]).length + '/' + l.length;
    console.log(`\nL${level + 1} ${LEVELS[level].name}: short wins ${all.length} of ${seeds}. Third star found ${n(all, 'third')}, a win without a carried house ${n(all, 'planned')}, rain ${n(all, 'rain')}, thread asked ${n(all, 'asked')}`);
    console.table(twelve); return twelve.map(b => b.seed); });
  const DAYLIST = days.map(d => d.seed - DAY_SEED).sort((a, b) => a - b).slice(0, DAYS); if (DAYLIST.length < DAYS || BOARDS.some(l => l.length < 12)) throw Error('too few boards: search more seeds');
  BOARDS[3] = listed(readFileSync(file, 'utf8')).BOARDS[3]; // by hand: the first eight are the boards where the rain spoils a good plan made without it. `check` proves that each is still won
  const b = 'const BOARDS = ' + JSON.stringify(BOARDS).replaceAll(',', ', ').replace(/\], \[/g, (m, i, s) => (s.slice(0, i).match(/\], \[/g) || []).length === 2 ? '],\n  [' : m) + ';', d = 'const DAYS = [' + DAYLIST.join(', ').replace(/(.{180,}?,) /g, '$1\n  ') + ']';
  console.log('\n' + b + '\n' + d);
  if (process.argv.includes('write')) writeFileSync(file, readFileSync(file, 'utf8').replace(/const BOARDS = \[\[[\s\S]*?\]\];/, b).replace(/const DAYS = \[[\s\S]*?\]/, d));
}

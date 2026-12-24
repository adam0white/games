import { start, play, reply, evening, affordable, promisable, open, site, left, puzzles, JOBS, PRICE } from './sim.js';

// Every clean solution of the short shifts, by exhaustive search over sensible
// orders. Run by hand after changing a puzzle, a price or what people.js states:
//   node puzzles.search.mjs [id,id] [rules] [fire]
// Clean: won with nothing broken, nobody forced, nobody hurt. Sensible: no visit
// (unless 'fire' is given), no order a crew would refuse, and a promise only where
// the plain ask is refused. `ways` counts
// whole solutions; `opens` lists the first evenings that still lead to one.
const [, , only, rules = '2', visits] = process.argv;
const clean = s => !(s.tally.broken + s.tally.pushed + s.tally.hurt);
const key = s => JSON.stringify([s.night, s.works, s.rails, s.coin, s.lamps, s.crews]);
export function solutions(root, fires = [undefined]) {
  const memo = new Map();
  let tried = 0;
  const first = [], opens = [];
  function count(s) {
    if (s.outcome) return s.outcome === 'won' && clean(s) ? 1 : 0;
    // Nobody lays more than three yards a night.
    if (left(s) > (s.nights - s.night) * 12) return 0;
    const k = key(s);
    if (memo.has(k)) return memo.get(k)[0];
    const next = new Map();
    const goods = ['rails', 'lamps', 'timber', 'feast'].filter(b => PRICE[b] <= s.coin);
    for (let bits = 0; bits < 1 << goods.length; bits++) for (const fire of fires) {
      const buy = goods.filter((_, j) => bits >> j & 1), extra = { ...(buy.length && { buy }), ...(fire !== undefined && { fire }) };
      const rest = s.crews.map(() => ({ job: 'camp' }));
      if (!affordable(s, { orders: rest, ...extra })) continue;
      const view = evening(s, { orders: rest, ...extra });
      const choices = s.crews.map((c, i) => {
        if (c.hurt || c.rest) return [{ job: 'camp' }];
        const list = [{ job: 'camp' }];
        for (const job of JOBS) {
          if (job === 'camp' || !open(view, job) && !(job === 'tunnel' && site(view, 'shore') >= 0)) continue;
          const yes = order => reply(view, i, order).verdict === 'assented';
          if (yes({ job })) list.push({ job });
          else for (const promise of ['pay', 'rest']) if (promisable(view, promise) && yes({ job, promise })) list.push({ job, promise });
        }
        return list;
      });
      for (const a of choices[0]) for (const b of choices[1]) for (const c of choices[2]) for (const d of choices[3]) {
        const move = { orders: [a, b, c, d], ...extra };
        if (!affordable(s, move)) continue;
        tried++;
        const n = play(s, move);
        if (!clean(n) || n.outcome === 'lost') continue;
        const id = n.outcome + key(n);
        if (next.has(id)) next.get(id)[1]++; else next.set(id, [n, 1, move]);
      }
    }
    let ways = 0, best;
    for (const [n, times, move] of next.values()) { const w = count(n); if (w) { ways += w * times; best ||= move; if (s === root) opens.push([move, w * times]); } }
    memo.set(k, [ways, best]);
    return ways;
  }
  const ways = count(root);
  for (let s = root; ways && !s.outcome;) { const move = memo.get(key(s))[1]; first.push(move); s = play(s, move); }
  return { ways, tried, first, opens };
}
if (process.argv[1] === new URL(import.meta.url).pathname) for (const p of puzzles) {
  if (only && only !== 'all' && !only.split(',').includes(p.id)) continue;
  const t0 = performance.now(), { ways, tried, first } = solutions(start({ puzzle: p.id, rules: +rules }), visits ? [undefined, 0, 1, 2, 3] : undefined);
  console.log(p.id.padEnd(9), 'rules', rules, 'clean solutions', ways, 'evenings tried', tried, ((performance.now() - t0) / 1000).toFixed(1) + 's');
  for (const m of first) console.log('   ', (m.buy || []).join('+') || '-', m.fire ?? '', m.orders.map(o => o.job + (o.promise ? '+' + o.promise : '')).join('  '));
}

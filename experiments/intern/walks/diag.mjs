import { play } from '../bots.mjs';
import * as sim from '../sim.js';
import * as line from '../company.js';
const starts = [1, 2, 3, 4, 5].map(seed => play('sensible', { sim, seed, until: s => s.stage >= 3 }).state);
const runs = Array.from({ length: 20 }, (_, k) => { const s = structuredClone(starts[k % 5]); s.co.seed = ((k + 1) * 7919) >>> 0; return s; });
const what = process.argv[2];
if (what === 'cold') {
  const S = [], C = [], Q = [];
  runs.forEach((from, i) => {
    const a = play('sensible', { sim, from, pace: 2, maxSeconds: 3600, until: s => s.stage > 3 }).state;
    S.push((a.marks[4] - from.t) / 60000);
    let lastWhat = '', worst = [0, ''];
    const cold = play('line-cold', { sim, from, pace: 5, maxSeconds: 7200, until: st => st.stage > 3 });
    const moments = [from.t / 1000, ...cold.decisions, cold.state.marks[4] / 1000];
    const gaps = moments.slice(1).map((at, k) => [at - moments[k], Math.round(moments[k] - from.t / 1000)]);
    gaps.sort((x, y) => y[0] - x[0]);
    C.push((cold.state.marks[4] - from.t) / 60000); Q.push(gaps[0][0]);
    console.log(i, 'sens', S[i].toFixed(1), 'cold', C[i].toFixed(1), 'quiet', gaps.slice(0, 3).map(g => g.join('@')).join(' '), 'of', Math.round((cold.state.marks[4] - from.t) / 1000));
  });
  const m = l => l.reduce((a, b) => a + b, 0) / l.length;
  console.log('S', m(S).toFixed(2), Math.min(...S).toFixed(1), Math.max(...S).toFixed(1), 'cold', m(C).toFixed(2), Math.max(...C).toFixed(1), (Math.max(...C) / m(S)).toFixed(2), 'quiet', Math.max(...Q));
}
if (what === 'buttons') {
  const from = starts[0];
  const errs = [];
  from.co.shops.forEach((_, i) => {
    for (const centre of [0, 5000, 9000, -7000, 14000]) {
      // one finished batch at this centre under band A, then the forecast for B, then a batch under B
      for (const A of line.BANDS) {
        let s = structuredClone(from);
        Object.assign(s.co.shops[i], { centre, worn: 0, held: true, band: A, bm: 0, bg: 0, bb: 0, bs: 0, proved: false });
        s.co.shops[i].every = 10_000_000;
        for (let k = 0; k < 400 && !s.co.shops[i].proved; k++) s = sim.advance(s, 1);
        const v = sim.view(s).co.shops[i];
        const here = v.bands.find(o => o.band === A);
        errs.push(['self', i, centre, A, v.rate, here.rate, v.batch.join('/'), here.of40]);
        for (const o of v.bands) {
          if (o.band === A) continue;
          let t = sim.act(s, 'band', i, o.band);
          t = structuredClone(t); Object.assign(t.co.shops[i], { bm: 0, bg: 0, bb: 0, bs: 0, proved: false });
          for (let k = 0; k < 400 && !t.co.shops[i].proved; k++) t = sim.advance(t, 1);
          const w = sim.view(t).co.shops[i];
          errs.push(['pred', i, centre, A + '>' + o.band, o.rate, w.rate, o.of40, w.batch.join('/')]);
        }
      }
    }
  });
  const rows = errs.filter(e => e[0] === 'pred').map(e => ({ e, d: Math.abs(e[4] - e[5]), b: Math.abs(e[6] - Number(e[7].split('/')[1])) }));
  rows.sort((x, y) => y.d - x.d); for (const r of rows.slice(0, 8)) console.log('rate', r.d, r.e.join(' '));
  rows.sort((x, y) => y.b - x.b); for (const r of rows.slice(0, 8)) console.log('back', r.b, r.e.join(' '));
  const selfs = errs.filter(e => e[0] === 'self').map(e => ({ e, d: Math.abs(e[4] - e[5]), b: Math.abs(Number(e[6].split('/')[1]) - e[7]) }));
  selfs.sort((x, y) => y.d - x.d); for (const r of selfs.slice(0, 4)) console.log('self rate', r.d, r.e.join(' '));
  selfs.sort((x, y) => y.b - x.b); for (const r of selfs.slice(0, 4)) console.log('self back', r.b, r.e.join(' '));
  console.log(errs.length);
}
if (what === 'trace') {
  const from = runs[Number(process.argv[3] ?? 17)];
  let last = '';
  play('line-cold', { sim, from, pace: 5, maxSeconds: 7200, until: st => {
    if (st.stage > 3) return true;
    const v = sim.view(st).co, t = Math.round((st.t - from.t) / 1000);
    const g = v.suggest, line = [g.what, g.shop, g.why ?? ''].join(' ') + ' | ' + v.shops.map((sh, i) => `${sh.need ?? (sh.proved ? 'ok' : 'prov')}:${sh.batch.join('/')}:c${Math.round(st.co.shops[i].centre / 1000)}:b${sh.band}:[${sh.reads.slice(-sh.fresh).join(',')}]${sh.proposal ? sh.proposal.kind + sh.proposal.shift : ''}`).join('  ');
    if (v.done && line !== last) { console.log(t, st.said.k, line); last = line; }
    return false;
  } });
}

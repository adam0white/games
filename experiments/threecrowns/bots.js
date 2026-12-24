import { start, ask, turn as play, route, reach, guests, joined, stepsFrom, mood, wordOwed, fewest, crowns, dist, N, NEED, near, saved } from './sim.js';
// What a player who has read the map expects to hear. No HF call: everything used is drawn on the map or the flags.
const FIRM = ['keep', 'feud', 'word', 'alone'], T = 'theirs';
export const guess = ({ p, want }, why, offer, led, own, s) => {
  if (!why.length) return { verdict: 'assented', action: 'sit' };
  const no = v => ({ verdict: v, action: own ? T : 'home' });
  if (why.some(w => FIRM.includes(w))) return no('refused');
  if (offer && why.length === 1) {
    const m = mood(s, p), right = (offer === 'promise') === (want === 'chair');
    if (own ? m !== 'cool' && (right || (m === 'warm' && want === 'chair')) : right || (m !== 'cool' && want === 'chair') || m === 'warm') return { verdict: 'assented', action: 'sit' };
  }
  return no('deferred');
};
const yes = () => ({ verdict: 'assented', action: 'sit' });
export function lines(s, o = {}) {
  const out = [[]], has = new Set([''])
  const add = (to, opt) => {
    const r = route(s, to, opt); if (!r) return; let b = s.planks, n = 0; for (const c of r) { b -= s.table.includes(c) ? 0 : s.t[c]; if (b < 0) break; n++; }
    const keep = r.findIndex(c => s.hs.some(h => h.keep === c && !h.left && !h.seat)); if (keep >= 0) n = Math.min(n, keep + 1);
    const l = r.slice(0, n), k = l.join(); if (n && !has.has(k)) { has.add(k); out.push(l); }
  };
  const seats = s.hs.filter(h => h.seat);
  s.hs.forEach((h, i) => { if (h.seat || h.left) return; if (o.never && s.hs.some(g => g.due && g.friend === i)) return;
    add(h.c); add(h.c, { through: true }); if (o.blind) return;
    // the same house by a longer way round, so that the objection does not arise
    if (h.foe >= 0 && s.hs[h.foe].seat) { const d = stepsFrom(s, s.hs[h.foe].c), from = d.map(v => +(v >= s.L.span || v < 0)); const avoid = new Uint8Array(N); for (let c = 0; c < N; c++) if (d[c] >= 0 && d[c] < s.L.span - 1) for (const n of near[c]) avoid[n] = 1; add(h.c, { from, avoid }); }
    if (h.p === 0 && seats.length >= s.L.crowd || h.p === 1 && seats.length) { const D = seats.map(g => stepsFrom(s, g.c)), from = new Uint8Array(N), k = h.p ? s.L.draught : s.L.elbow; for (let c = 0; c < N; c++) { const n = D.reduce((n, d) => n + (d[c] >= 0 && d[c] < k ? 1 : 0), 0); from[c] = +(h.p ? n > 0 : n < s.L.crowd); } add(h.c, { from }); }
  });
  s.halls.forEach((h, p) => { if (h.seat) return; add(h.c);
    if (!o.blind && s.L.court && crowns(s)) { const from = new Uint8Array(N), D = seats.filter(g => g.p !== p).map(g => stepsFrom(s, g.c)); for (let c = 0; c < N; c++) from[c] = +(D.reduce((n, d) => n + (d[c] >= 0 && d[c] < s.L.court ? 1 : 0), 0) >= crowns(s)); add(h.c, { from }); } });
  return out;
}
// How far from supper: planks and asks still needed. `blind` leaves out everything about people.
export function est(s, o = {}) {
  if (s.out === 'won') return -1000 + s.turn * 10; if (s.out === 'lost') return 1000;
  const F = reach(s), j = joined(s); let c = 0, asks = 0; const seats = s.hs.filter(h => h.seat), few = o.blind ? 0 : fewest(s, 2);
  const late = seats.reduce((n, h) => n + (h.p === 2 ? 1 : 0), 0), around = (at, k, not) => seats.reduce((n, g) => n + (g.p !== not && dist(g.c, at) <= k ? 1 : 0), 0);
  const per = [];
  for (let p = 0; p < 3; p++) { let c = 0, asks = 0;
    const need = NEED - guests(s, p, j);
    if (need > 0) {
      const a = s.hs.filter(h => h.p === p && !h.seat && !h.left).map(h => {
        let v = Math.min(20, F(h.c)) - 1; if (o.blind) return v; let why = 0; if (saved(s, s.hs.indexOf(h))) return v;
        if (h.busy > s.turn) { v += Math.min(4, h.busy - s.turn) * .5; why++; }
        if (h.foe >= 0 && s.hs[h.foe].seat && dist(s.hs[h.foe].c, h.c) <= s.L.span) { v += h.feud ? 2.5 : 0; why++; }
        if (!h.sent && (p === 0 ? around(h.c, s.L.elbow - 1) >= s.L.crowd : p === 1 ? !around(h.c, s.L.draught) : late > few - s.L.lag)) why++;
        return v + (wordOwed(s, p) ? 4 : 0) + (why > 1 ? 3 : why ? 1.5 : 0); }).sort((a, b) => a - b);
      for (let k = 0; k < need; k++) { c += a[k] ?? 40; asks++; }
    }
    if (!s.halls[p].seat) { c += Math.min(30, F(s.halls[p].c)); asks++; }
    per.push([c, asks, p]);
  }
  const go = per.sort((a, b) => a[0] + a[1] * 3 - b[0] - b[1] * 3).slice(0, s.L.goal); for (const [x, y] of go) { c += x; asks += y; }
  // Each crown wants one stranger more than the one before him, so the crown with the fewest strangers near should sit first.
  if (!o.blind && s.L.court) go.map(x => s.halls[x[2]]).filter(h => !h.seat && !h.used.includes('proud')).map(h => around(h.c, s.L.court, h.p)).sort((a, b) => a - b).forEach((n, k) => { if (n < crowns(s) + k) c += 4; });
  if (!o.blind) for (const h of s.hs) if (h.due) {
    const g = s.hs[h.friend], q = Math.min(20, F(g.c)), need = Math.max(1, Math.ceil((q - s.planks) / s.L.income) + 1), left = h.due - (g.busy > s.turn ? Math.min(g.busy, s.turn + 1) : s.turn) + 1;
    c += .3 + q * .15; if (need > left) c += 12;
  }
  if (!o.blind && s.L.rain >= s.turn) for (const x of s.table) if (s.t[x] === 2 && !near[x].some(n => s.hs.some(h => h.c === n && h.seat))) c += 2.5;
  return Math.max(asks, (c - s.planks) / s.L.income) * 3 + c * .6 - s.planks * .5 + asks * 1.2 + s.turn;
}
const D = 'theirs', R = 'promise', M = 'mend';
const pick = (s, a, o) => { // which replies this bot is willing to give
  const r = a.replies; if (r[0] === '') return r;
  if (o.noR) return r.filter(x => x !== R);
  if (o.sign) { const g = (a.w.kind === 'hall' ? s.halls : s.hs)[a.w.i].want === 'roof' ? M : R; return [r.includes(g) ? g : r.includes(D) ? D : 'stop']; }
  if (o.order) return [o.order.find(x => r.includes(x)) || 'stop'];
  return r;
};
const WIDTH = +(globalThis.process?.env?.WIDTH || 12);
function value(s, o, judge, deep) { // best the bot can see from here, `deep` more turns ahead
  if (s.out || !deep) return est(s, o);
  const c = []; for (const l of lines(s, o)) { const a = ask(s, l, judge); for (const r of pick(s, a, o)) { const n = play(s, { line: l, reply: r }, judge, a); c.push([est(n, o), n]); } }
  if (deep === 1) { let b = 1e9; for (const x of c) if (x[0] < b) b = x[0]; return b; }
  c.sort((x, y) => x[0] - y[0]); let b = 1e9; for (const x of c.slice(0, 3)) b = Math.min(b, value(x[1], o, judge, deep - 1)); return b;
}
export const stats = { asks: 0, right: 0 };
function plan(s, o) {
  const judge = o.blind ? yes : guess, c = [], deep = (o.depth || 2) - 1;
  for (const l of lines(s, o)) { const a = ask(s, l, judge); for (const r of pick(s, a, o)) { const n = play(s, { line: l, reply: r }, judge, a); c.push({ l, r, n, v: est(n, o), a }); } }
  c.sort((x, y) => x.v - y.v); let b, bv = 1e9;
  for (const x of c.slice(0, WIDTH)) { const v = value(x.n, o, judge, deep); if (v < bv) { bv = v; b = x; } }
  const heard = ask(s, b.l); if (o.blind) return { line: b.l, reply: pick(s, heard, o)[0] };
  if (heard.w) { stats.asks++; if (heard.replies.join() === b.a.replies.join() && heard.verdict === b.a.verdict) stats.right++; }
  if (heard.replies.join() === b.a.replies.join()) return { line: b.l, reply: b.r };
  let br, rv = 1e9; for (const r of pick(s, heard, o)) { const v = value(play(s, { line: b.l, reply: r }, undefined, heard), o, judge, deep); if (v < rv) { rv = v; br = r; } }
  return { line: b.l, reply: br };
}
// The map-only bots plan two turns ahead as if everybody said yes, then give one fixed habit.
export const HABITS = { 'map: idea': [D, M, R], 'map: idea only': [D], 'map: promise': [R, D, M], 'map: promise,mend': [R, M, D], 'map: mend': [M, D, R], 'map: mend,promise': [M, R, D] };
export const BOTS = {
  short: {}, careful: { depth: 5 }, careless: { random: 1 },
  ...Object.fromEntries(Object.entries(HABITS).map(([k, order]) => [k, { blind: 1, order }])),
  'map: sign': { blind: 1, sign: 1 },      // map-only, but looks at the house for the gift: reported, not one of the fixed habits
  'sign>door': { sign: 1 },                // plans with the people, one fixed rule for the reply
  breaker: { never: 1, order: [R, D, M] }, // promises whenever it can and never asks the friend
};
export function choose(s, name) {
  const o = BOTS[name];
  if (o.random) { // random legal: a random drawn line, then a random reply
    let z = (s.setup.seed * 7919 + s.turn * 104729) >>> 0; const r = () => ((z = (Math.imul(z, 1664525) + 1013904223) >>> 0) / 4294967296); r();
    const L = lines(s).filter(l => l.length), l = L.length ? L[r() * L.length | 0] : [], a = ask(s, l); return { line: l, reply: a.replies[r() * a.replies.length | 0] };
  }
  return plan(s, o);
}
export function run(setup, name, { from, over, see, judge } = {}) {
  let s = from || start(setup, over);
  while (!s.out) { const m = choose(s, name), a = judge && ask(s, m.line, judge); if (a && !a.replies.includes(m.reply)) m.reply = a.replies[0]; s = play(s, m, judge); if (see) see(s); }
  return s;
}

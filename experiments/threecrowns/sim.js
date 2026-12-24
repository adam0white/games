// Three Crowns: The Long Table. Pure rules. No clock, no DOM, no Math.random. A game is its setup plus its moves.
import { answer, trust } from './people.js';
export const W = 7, H = 9, N = 63, WELL = 31, TURNS = 12, NEED = 2, HOLD = 8;
const X = c => c % W, Y = c => (c / W) | 0;
export const dist = (a, b) => Math.abs(X(a) - X(b)) + Math.abs(Y(a) - Y(b));
export const near = Array.from({ length: N }, (_, c) => [X(c) > 0 ? c - 1 : -1, X(c) < W - 1 ? c + 1 : -1, Y(c) > 0 ? c - W : -1, Y(c) < H - 1 ? c + W : -1].filter(v => v >= 0));
const rng = a => () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// Numbers that hold on every level. A level may override any of them, and so may an easing setting (saved in the setup).
export const BASE = {
  income: 2,    // planks each dusk
  stool: 1,     // planks a home brings when it sits
  door: 4, fence: 1, porch: 4, pole: 1, // planks that come with their own idea: bread, kept thing, walking house, curtain
  elbow: 4, crowd: 1, // Laddermen: not where `crowd` or more guests already sit within `elbow` table steps
  draught: 2,   // Dampfeet: not unless a guest sits within this many table steps
  lag: 1,       // the Late: not unless every other people has at least this many more guests than they have
  saved: 1,     // a ribbon saves its friend's chair: no clock, no principle while it is open
  cure: 1,      // a proud crown whose idea was taken is satisfied
  court: 3,     // a later crown wants one stranger within this many steps for every crown already seated
  bench: 6,     // longest bench a Dampfoot lends, in cells
  mend: 2,      // planks a roof takes
  due: 4,       // turns a ribbon has
  span: 6,      // enemies this many table steps apart or nearer will not sit
  far: 4,       // a ribbon is for a friend at least this many planks from the table, your new line counted
  clock: 8,     // earliest hour of an ordinary oven clock (latest 11); the homes near the well may be earlier
  keep: .6, busy: .33, foe: 0, feud: .5, // chance a home has a kept thing, a clock, an enemy; chance a grudge is firm
  goal: 3, turns: TURNS, // crowns wanted, and by when
  rough: .08, planks: 4, ribbons: 1, rain: 0,
};
export const LEVELS = [ // each adds one thing; the order is by how often the bots win
  { id: 'one', name: 'A Place for One', goal: 1, turns: 5, keep: 0, busy: 0, ribbons: 0, rough: .04 },
  { id: 'bread', name: 'Bread and Bees', goal: 2, turns: 9, ribbons: 0, rough: .05, clock: 5 },
  { id: 'ribbon', name: 'The Saved Chair', rough: .05, clock: 7 },
  { id: 'rain', name: 'Rain by Eight', ribbons: 2, rough: .1, rain: 8 },
  { id: 'thread', name: "Two Who Don't Speak", foe: .7, ribbons: 2 },
  { id: 'lean', name: 'A Lean Year', foe: .7, ribbons: 2, rough: .1, rain: 8, turns: 11, planks: 6 },
];

export function start({ level, seed }, over) {
  const L = { ...BASE, ...LEVELS[level], ...over }, r = rng(seed * 7919 + level * 101 + 17);
  for (;;) {
    const t = Array.from({ length: N }, () => { const v = r(); return v < L.rough ? 3 : v < L.rough * 2 ? 2 : 1; });
    const halls = [W * (r() * 2 | 0) + (r() * 2 | 0), W * (r() * 2 | 0) + 5 + (r() * 2 | 0), W * (7 + (r() * 2 | 0)) + 1 + (r() * 5 | 0)];
    const used = new Set([WELL, ...halls]), hs = [];
    for (let i = 0; i < 9; i++) {
      const free = [...t.keys()].filter(c => !used.has(c) && !near[c].some(n => used.has(n)));
      if (!free.length) break;
      const c = free[r() * free.length | 0]; used.add(c);
      hs.push({ c, p: i % 3, keep: -1, busy: 0, foe: -1, feud: 0, friend: -1, want: '', seat: 0, sent: 0, used: [], due: 0, left: 0, sorry: 0 });
    }
    if (hs.length < 9) continue;
    for (const c of [WELL, ...halls, ...hs.map(h => h.c)]) t[c] = 1;
    hs.forEach((h, i) => {
      if (r() < L.busy) h.busy = L.clock + (r() * (L.turns - L.clock) | 0);
      if (h.foe < 0 && r() < L.foe) {
        const o = [...hs.keys()].filter(j => j !== i && hs[j].foe < 0 && hs[j].p !== h.p).sort((a, b) => dist(hs[a].c, h.c) - dist(hs[b].c, h.c));
        if (o.length) { const j = o[0], f = +(r() < L.feud); h.foe = j; hs[j].foe = i; h.feud = hs[j].feud = f; }
      }
    });
    hs.forEach(h => { // a house shows at most three marks: what it lacks, and two of clock, thread, kept thing
      if (r() < L.keep && !(h.busy && h.foe >= 0)) {
        const o = near[h.c].filter(n => !used.has(n)).sort((a, b) => dist(a, WELL) - dist(b, WELL) || a - b);
        if (o.length > 2) { h.keep = o[0]; used.add(o[0]); }
      }
    });
    hs.forEach((h, i) => {
      const o = [...hs.keys()].filter(j => hs[j].p !== h.p && j !== h.foe).sort((a, b) => dist(hs[a].c, h.c) - dist(hs[b].c, h.c));
      h.friend = o[r() * o.length | 0];
    });
    { const w = [0, 1, 2].map(() => r() * 3 | 0); hs.forEach((h, i) => { h.want = ((i / 3 | 0) + w[i % 3]) % 3 === 0 || (((i / 3 | 0) + w[i % 3]) % 3 === 1 && i % 2) ? 'chair' : 'roof'; }); }
    const lack = halls.map(() => r() < .5 ? 'chair' : 'roof');
    const s = { v: 1, setup: { level, seed, ...(over && { over }) }, L, t, halls: halls.map((c, p) => ({ c, p, want: lack[p], seat: 0, used: [] })), hs, table: [WELL], gone: [], curt: [],
      turn: 1, planks: L.planks, led: [[], [], []], out: '', moves: [], last: null, tally: { asks: 0, no: 0, kept: 0, broke: 0, promise: 0, mend: 0, theirs: 0, stop: 0, why: {}, idea: {} } };
    if (L.goal > 2) { // some order of the crowns must give the second his stranger and the last his two, as the map lies
      const n = halls.map((c, p) => hs.filter(h => h.p !== p && dist(h.c, c) <= L.court).length).sort((a, b) => a - b);
      if (n[1] < 1 || n[2] < 2) continue; }
    // Somebody must be within reach on turn 1.
    if (hs.some(h => reach(s)(h.c) <= s.planks)) { befriend(s); return s; }
  }
}
export function clone(s) {
  return { ...s, t: s.t.slice(), halls: s.halls.map(h => ({ ...h, used: h.used.slice() })), hs: s.hs.map(h => ({ ...h, used: h.used.slice() })), table: s.table.slice(), gone: s.gone.slice(), curt: s.curt.slice(), led: s.led.map(l => l.slice()),
    moves: s.moves.slice(), tally: { ...s.tally, why: { ...s.tally.why }, idea: { ...s.tally.idea } } };
}

// ---- reading the table ----
const ON = new Uint8Array(N), seen = new Int16Array(N);
function walk(table, from, extra) { // steps along the table from one cell; -1 = not joined. Shared buffer: read before the next call.
  ON.fill(0); for (const c of table) ON[c] = 1; if (extra) for (const c of extra) ON[c] = 1;
  seen.fill(-1); seen[from] = 0; const q = [from];
  for (let i = 0; i < q.length; i++) for (const n of near[q[i]]) if (ON[n] && seen[n] < 0) { seen[n] = seen[q[i]] + 1; q.push(n); }
  return seen;
}
// Steps between people. A curtain stops the count: nobody past it is near.
const steps = (s, c, line) => { walk(s.table, c, line); if (!s.curt.length) return seen;
  for (const c2 of s.curt) ON[c2] = 0; seen.fill(-1); seen[c] = 0; const q = [c];
  for (let i = 0; i < q.length; i++) for (const n of near[q[i]]) if (ON[n] && seen[n] < 0) { seen[n] = seen[q[i]] + 1; q.push(n); }
  return seen; };
export const joined = s => walk(s.table, WELL).slice();
export const guests = (s, p, j = joined(s)) => s.hs.reduce((n, h) => n + (h.p === p && h.seat && j[h.c] >= 0 ? 1 : 0), 0);
const closedKeep = h => h.keep >= 0 && !h.left && !h.seat;
export function blocked(s, through) { // cells a line may not enter (homes and halls are ends, not passages, until seated)
  const b = new Uint8Array(N); for (const c of s.gone) b[c] = 1;
  for (const h of s.hs) { if (!h.seat && !h.left) b[h.c] = 1; if (closedKeep(h) && !through) b[h.keep] = 1; }
  for (const h of s.halls) if (!h.seat) b[h.c] = 1;
  return b;
}
const isTable = s => { const a = new Uint8Array(N); for (const c of s.table) a[c] = 1; return a; };
function spread(s, { through, avoid, from } = {}) {
  const D = new Int16Array(N).fill(99), P = new Int16Array(N).fill(-1), b = blocked(s, through), tb = isTable(s), j = joined(s), q = [[]];
  if (avoid) for (let c = 0; c < N; c++) if (avoid[c] && !tb[c]) b[c] = 1;
  for (let c = 0; c < N; c++) if (j[c] >= 0 && (!from || from[c])) { D[c] = 0; q[0].push(c); }
  for (let k = 0; k < q.length; k++) for (const c of q[k] || []) if (D[c] === k) for (const n of near[c]) if (!b[n]) {
    const e = k + (tb[n] ? 0 : s.t[n]); if (e < D[n]) { D[n] = e; P[n] = c; (q[e] ||= []).push(n); }
  }
  return { D, P, j };
}
// Planks needed to bring the table to a home or hall, by the cheapest open way.
export function reach(s) { const { D } = spread(s); return c => { let m = 99; for (const n of near[c]) if (D[n] < m) m = D[n]; return m + 1; }; }
export function route(s, to, opt) { // the cells to lay, cheapest first, ending at `to`
  const { D, P, j } = spread(s, opt); let b = -1; for (const n of near[to]) if (D[n] < 99 && (b < 0 || D[n] < D[b])) b = n;
  if (b < 0) return null; const r = [to]; while (j[b] < 0) { r.unshift(b); b = P[b]; } return r;
}
// A promise is only worth a chair if the friend is neither beside the table already nor out of reach before the ribbon is due.
const distant = (s, d) => d >= s.L.far && d <= HOLD + (s.L.due - 1) * s.L.income;
export const friendFar = (s, line, f) => // planks to the friend with the line laid and its house seated
  reach({ ...s, table: [...s.table, ...line], hs: s.hs.map(h => h.c === line[line.length - 1] ? { ...h, seat: 1 } : h) })(f.c);
export const friendIsFar = (s, line, f) => distant(s, friendFar(s, line, f));
export const ribbonFor = (s, line, f) => openRibbons(s) < s.L.ribbons && s.turn <= s.L.turns - 2 && !f.seat && !f.left && friendIsFar(s, line, f); // can a ribbon be tied for this friend today?
export function stepsFrom(s, c) { return walk(s.table, c, [c]).slice(); }

// ---- one ask ----
export function whoAnswers(s, line) {
  for (let at = 0; at < line.length; at++) {
    const c = line[at];
    let i = s.hs.findIndex(h => h.keep === c && closedKeep(h)); if (i >= 0) return { kind: 'keep', i, p: s.hs[i].p, at };
    i = s.hs.findIndex(h => h.c === c && !h.seat && !h.left); if (i >= 0) return { kind: 'home', i, p: s.hs[i].p, at };
    i = s.halls.findIndex(h => h.c === c && !h.seat); if (i >= 0) return { kind: 'hall', i, p: i, at };
  }
  return null;
}
// Somebody at the table wears a ribbon for this person: their chair is saved, so neither the clock nor the people's principle holds them.
export const saved = (s, i) => !!s.L.saved && s.hs.some(h => h.due && h.friend === i);
export const wordOwed = (s, p) => s.hs.some(h => h.left && h.p === p && !h.sorry);
const near2 = (s, d, k, p = -1) => s.hs.reduce((n, g) => n + (g.seat && g.p !== p && d[g.c] >= 0 && d[g.c] <= k ? 1 : 0), 0);
export const crowns = s => s.halls.reduce((n, h) => n + h.seat, 0);
export const fewest = (s, not) => Math.min(...[0, 1, 2].filter(p => p !== not).map(p => s.hs.reduce((n, g) => n + (g.p === p && g.seat ? 1 : 0), 0)));
export function reasons(s, w, line) { // what this ask crosses. Everything here is drawn on the map before the line is sent.
  if (w.kind === 'keep') return ['keep'];
  if (w.kind === 'hall') { // the line itself may rejoin his guests, so it is counted as laid
    const why = []; if (guests(s, w.i, walk(s.table, WELL, line)) < NEED) why.push('alone');
    if (s.L.court && !(s.L.cure && s.halls[w.i].used.includes('proud')) && near2(s, steps(s, s.halls[w.i].c, line), s.L.court, w.i) < crowns(s)) why.push('proud'); return why;
  }
  const h = s.hs[w.i], why = []; if (s.turn < h.busy && !saved(s, w.i)) why.push('busy'); if (wordOwed(s, h.p)) why.push('word');
  const d = steps(s, h.c, line);
  if (h.foe >= 0 && s.hs[h.foe].seat) { const k = d[s.hs[h.foe].c]; if (k >= 0 && k <= s.L.span) why.push(h.feud ? 'feud' : 'tiff'); }
  if (!h.sent && !saved(s, w.i)) {
    if (h.p === 0 && near2(s, d, s.L.elbow) >= s.L.crowd) why.push('elbow');
    if (h.p === 1 && !near2(s, d, s.L.draught)) why.push('draught');
    if (h.p === 2 && s.hs.reduce((n, g) => n + (g.p === 2 && g.seat ? 1 : 0), 0) > fewest(s, 2) - s.L.lag) why.push('first');
  }
  return why;
}
const openRibbons = s => s.hs.reduce((n, h) => n + (h.due ? 1 : 0), 0);
export const mood = (s, p) => { const v = trust(p, s.led[p]); return v >= .545 ? 'warm' : v >= .49 ? 'even' : 'cool'; }; // shown as the people's flag
const taken = (s, line) => new Set([...line, ...s.table, ...s.gone, ...s.hs.flatMap(g => g.left ? [] : [g.c, g.keep]), ...s.halls.map(g => g.c)]);
function landing(s, h, line) { // where a Ladderman carries his house: up to 3 cells, fewer than `crowd` guests near, nearest his own hall
  const occ = taken(s, line), hall = s.halls[h.p].c, free = c => s.hs.reduce((n, g) => n + (g.seat && dist(g.c, c) <= s.L.elbow ? 1 : 0), 0) < s.L.crowd;
  let b = -1; for (let c = 0; c < N; c++) if (!occ.has(c) && dist(c, h.c) <= 3 && free(c) && (b < 0 || dist(c, hall) < dist(b, hall))) b = c;
  return b;
}
const best = (a, f) => a.reduce((b, x) => b < 0 || f(x) < f(b) ? x : b, -1);
const waiting = (s, ok) => [...s.hs.keys()].filter(i => !s.hs[i].seat && !s.hs[i].left && ok(s.hs[i], i));
const cousin = (s, p) => best(waiting(s, g => g.p === p), i => dist(s.hs[i].c, s.halls[p].c));
const count = (s, p) => s.hs.reduce((n, g) => n + (g.p === p && g.seat ? 1 : 0), 0);
const standin = (s, i) => best(waiting(s, (g, k) => k !== i && g.p !== 2 && !g.sent), k => count(s, s.hs[k].p) * 20 + dist(s.hs[k].c, s.hs[i].c));
function bench(s, i, line) { // table a Dampfoot lends: from your end of the line to the nearest waiting neighbour's gate
  const b = blocked(s), from = line.length > 1 ? line[line.length - 2] : near[line[0]].find((n, _, a, j = joined(s)) => j[n] >= 0), P = new Int16Array(N).fill(-1), q = [from], tb = isTable(s); P[from] = from;
  for (const c of line) if (c !== s.hs[i].c) tb[c] = 1; // the new line is table already: a bench adds cells, it never lies on it
  for (let k = 0; k < q.length; k++) {
    const c = q[k], r = []; for (let x = c; x !== from; x = P[x]) r.unshift(x);
    if (r.length && near[c].some(n => s.hs.some((g, j) => j !== i && g.c === n && !g.seat && !g.left)) && !tb[c]) return r;
    if (r.length < s.L.bench) for (const n of near[c]) if (P[n] < 0 && !b[n] && !tb[n]) { P[n] = c; q.push(n); }
  }
  return null;
}
function carried(s, p, line) { // the stranger whose house a proud crown has carried to his side, and the cell it lands on
  const i = best(waiting(s, g => g.p !== p), k => dist(s.hs[k].c, s.halls[p].c)); if (i < 0) return null;
  const occ = taken(s, line), at = [...s.t.keys()].filter(c => !occ.has(c) && dist(c, s.halls[p].c) === 2 && !near[c].some(n => s.halls.some(h => h.c === n)));
  const c = best(at, x => dist(x, WELL)); return c < 0 || dist(s.hs[i].c, s.halls[p].c) <= s.L.court ? null : { i, c };
}
export const ORDER = ['keep', 'alone', 'word', 'feud', 'tiff', 'proud', 'elbow', 'draught', 'first', 'busy']; // who speaks first when there is more than one reason
export const lead = why => ORDER.find(w => why.includes(w));
export function idea(s, w, why, line) { // the reason whose own idea is on offer: each person has each idea once, and only if it can really be done
  const h = w.kind === 'hall' ? s.halls[w.i] : s.hs[w.i];
  return ORDER.find(k => why.includes(k) && !h.used.includes(k) && (k === 'alone' ? cousin(s, w.i) >= 0 : k === 'proud' ? carried(s, w.i, line) : k === 'elbow' ? landing(s, h, line) >= 0
    : k === 'draught' ? bench(s, w.i, line) : k === 'first' ? standin(s, w.i) >= 0 : true)) || '';
}
export function price(s, line, upto = line.length) { const tb = isTable(s); let n = 0; for (let i = 0; i < upto; i++) n += tb[line[i]] ? 0 : s.t[line[i]]; return n; }
export function legal(s, line) {
  if (s.out || !Array.isArray(line)) return false; if (!line.length) return true;
  if (line.some(c => !Number.isInteger(c) || c < 0 || c >= N)) return false;
  const w = whoAnswers(s, line); if (w && w.at !== line.length - 1) return false;
  if (new Set(line).size !== line.length || price(s, line) > s.planks) return false;
  const b = blocked(s, true), j = joined(s);
  for (let i = 0; i < line.length; i++) { if (j[line[i]] >= 0 || (b[line[i]] && !(w && i === w.at && w.kind !== 'keep'))) return false; if (i ? !near[line[i - 1]].includes(line[i]) : !near[line[0]].some(n => j[n] >= 0)) return false; }
  return true;
}
// Draw a line, hear the answer, see the replies that can be tried. `judge` is HF; bots may pass their own guess instead.
// A firm no leaves only their own idea or walking away. A "not now" can be answered, and that answer is itself an ask.
export function ask(s, line, judge = answer) {
  const w = whoAnswers(s, line); if (!w) return { w: null, why: [], verdict: '', replies: [''] };
  const h = w.kind === 'home' ? s.hs[w.i] : null, who = { p: w.p, want: (w.kind === 'hall' ? s.halls : s.hs)[w.i].want };
  const why = reasons(s, w, line), own = why.length ? idea(s, w, why, line) : '', a = judge(who, why, '', s.led[w.p], !!own, s);
  if (a.verdict === 'assented') return { w, who, why, own, verdict: a.verdict, replies: [''] };
  const replies = [];
  if (own && a.action === 'theirs') replies.push('theirs');
  if (a.verdict === 'deferred' && h) { // a crown takes no gifts; a gift that would not move them is never on offer
    const f = s.hs[h.friend], moves = o => judge(who, why, o, s.led[w.p], !!own, s).verdict === 'assented';
    if (ribbonFor(s, line, f) && moves('promise')) replies.push('promise');
    if (s.planks - price(s, line) >= s.L.mend && moves('mend')) replies.push('mend');
  }
  replies.push('stop');
  return { w, who, why, own, verdict: a.verdict, replies };
}
export const play = (s, move) => turn(s, move);
// `judge` and `heard` are for the bots, which look ahead with their own guess. The page calls play().
export function turn(s0, { line, reply = '' }, judge = answer, heard) {
  if (!heard && !legal(s0, line)) throw new Error('illegal line');
  const a = heard || ask(s0, line, judge), s = clone(s0), { w, why } = a;
  if (!a.replies.includes(reply)) throw new Error('that reply is not on offer: ' + reply);
  const lay = n => { s.planks -= price(s, line, n); for (let i = 0; i < n; i++) if (!s.table.includes(line[i])) s.table.push(line[i]); };
  const ev = [];
  if (!w) lay(line.length);
  else {
    s.tally.asks++;
    const h = w.kind === 'hall' ? s.halls[w.i] : s.hs[w.i];
    const sit = () => { lay(w.at + 1); h.seat = 1; if (w.kind === 'home') s.planks += s.L.stool; ev.push('sit'); };
    if (reply === '') sit();
    else {
      s.tally.no++; s.tally[reply]++; const k = why.join('+'); s.tally.why[k] = (s.tally.why[k] || 0) + 1;
      if (reply === 'promise' || reply === 'mend') { sit(); if (reply === 'mend') s.planks -= s.L.mend; else h.due = s.turn + s.L.due; }
      else {
        const bn = a.own === 'draught' && bench(s0, w.i, line), to = a.own === 'elbow' && landing(s0, h, line); lay(w.at);
        if (reply === 'theirs') { h.used.push(a.own); s.tally.idea[a.own] = (s.tally.idea[a.own] || 0) + 1; ev.push('idea:' + a.own); switch (a.own) {
          case 'alone': { const g = s.hs[cousin(s, w.i)]; g.busy = 0; g.sent = 1; open(s, g); break; }
          case 'proud': { const m = carried(s0, w.i, line), g = s.hs[m.i]; g.c = m.c; g.keep = -1; g.busy = 0; s.t[m.c] = 1; break; }
          case 'keep': h.keep = -1; open(s, h); s.planks += s.L.fence; break; // they take it in, so the way past them is open too
          case 'word': for (const g of s.hs) if (g.p === w.p && g.left) g.sorry = 1; s.led[w.p].push('+0.3'); break;
          case 'busy': s.planks += s.L.door; break;
          case 'elbow': h.c = to; s.t[to] = 1; h.keep = -1; h.sent = 1; s.planks += s.L.porch; break;
          case 'draught': for (const c of bn) if (!s.table.includes(c)) s.table.push(c); break;
          case 'first': { const g = s.hs[standin(s0, w.i)], c = g.c; g.c = h.c; h.c = c; g.keep = h.keep = -1; g.busy = 0; g.sent = 1; break; } // they change houses
          default: s.curt.push(line.length > 1 ? line[w.at - 1] : near[line[0]].find(n => s0.table.includes(n))); s.planks += s.L.pole;
        } }
      }
    }
  }
  s.last = { who: w, why, own: a.own, verdict: a.verdict, reply, ev };
  dusk(s, ev);
  s.moves.push({ line: line.slice(), reply });
  return s;
}
const opened = (s, h, inside) => near[h.c].filter(c => c !== (inside ? -1 : h.keep) && !s.hs.some(g => g.c === c && !g.left) && !s.halls.some(g => g.c === c));
const open = (s, h) => { for (const c of opened(s, h)) s.t[c] = 0; };
function dusk(s, ev) {
  if (s.turn === s.L.rain) { // the forecast rain: table over a stream floats off unless a guest sits beside it to hold it down
    const held = c => near[c].some(n => s.hs.some(h => h.c === n && h.seat));
    const go = s.table.filter(c => s.t[c] === 2 && !held(c)); s.table = s.table.filter(c => !go.includes(c)); if (go.length) ev.push('rain' + go.length);
  }
  const j = joined(s);
  for (const h of s.hs) if (h.due) {
    const f = s.hs[h.friend];
    if (f.seat && j[f.c] >= 0) { h.due = 0; s.led[h.p].push('k:sit'); s.led[f.p].push('+0.3'); s.tally.kept++; ev.push('kept'); }
    else if (s.turn >= h.due || f.left) {
      const D = walk(s.table, h.c).slice();
      for (const g of s.hs) if (g !== h && g.seat && D[g.c] >= 0 && D[g.c] <= 3) { g.seat = g.due = 0; s.table = s.table.filter(c => c !== g.c); }
      h.due = h.seat = 0; h.left = 1; s.gone.push(h.c); s.table = s.table.filter(c => c !== h.c); s.planks = Math.max(0, s.planks - 2);
      s.led[h.p].push('b'); s.led.forEach((l, q) => { if (q !== h.p) l.push('-0.3'); }); s.tally.broke++; ev.push('broke');
    }
  }
  const j2 = joined(s);
  for (const h of s.halls) if (h.seat && guests(s, h.p, j2) < NEED) { h.seat = 0; s.table = s.table.filter(c => c !== h.c); ev.push('crown rose'); }
  const j3 = joined(s);
  if (s.halls.filter(h => h.seat && j3[h.c] >= 0).length >= s.L.goal && !openRibbons(s)) s.out = 'won';
  s.turn++; if (!s.out && s.turn > s.L.turns) s.out = 'lost';
  s.planks = Math.min(HOLD, s.planks + s.L.income);
  if (!s.out) befriend(s);
}
function befriend(s) { // whoever is still at home thinks of a friend who is far: the first on their own round of the homes. It holds until dusk
  const F = reach(s), ok = (h, i) => { const f = s.hs[i]; return i !== h.foe && f.p !== h.p && !f.seat && !f.left && distant(s, F(f.c)); };
  for (const h of s.hs) if (!h.seat && !h.left) for (let k = 0; k < 9; k++) { const i = (h.friend + k) % 9; if (ok(h, i)) { h.friend = i; break; } }
}
// The page warns when supper can no longer happen. One new seating a turn is the most anybody can do; a line that rejoins seated guests is free.
export function lostAlready(s) {
  if (s.out) return s.out === 'lost';
  const need = s.halls.map(h => s.hs.filter(k => k.p === h.p && !k.left).length < NEED ? 99 : Math.max(0, NEED - count(s, h.p)) + (h.seat ? 0 : 1)).sort((a, b) => a - b);
  return need.slice(0, s.L.goal).reduce((x, y) => x + y, 0) > s.L.turns - s.turn + 1;
}
// What their idea would do, for the map to draw before the player chooses. Everything here is what play() will then do.
export function preview(s, line, a = ask(s, line)) {
  if (!a.own) return null; const { w, own } = a, h = (w.kind === 'hall' ? s.halls : s.hs)[w.i];
  switch (own) {
    case 'alone': { const i = cousin(s, w.i); return { own, who: i, open: opened(s, s.hs[i]) }; }
    case 'proud': { const m = carried(s, w.i, line); return { own, who: m.i, from: s.hs[m.i].c, to: m.c }; }
    case 'elbow': return { own, who: w.i, from: h.c, to: landing(s, h, line), planks: s.L.porch };
    case 'draught': return { own, who: w.i, cells: bench(s, w.i, line) };
    case 'first': { const i = standin(s, w.i); return { own, who: i, from: s.hs[i].c, to: h.c, swap: true }; }
    case 'keep': return { own, who: w.i, open: opened(s, h, true), planks: s.L.fence };
    case 'busy': return { own, who: w.i, planks: s.L.door };
    case 'word': return { own, who: w.i };
    default: return { own, who: w.i, curtain: line.length > 1 ? line[w.at - 1] : near[line[0]].find(n => s.table.includes(n)), planks: s.L.pole };
  }
}
export const save = s => ({ v: 1, setup: s.setup, moves: s.moves });
export function replay({ v, setup, moves }) { if (v !== 1) throw new Error('unknown save'); let s = start(setup, setup.over); for (const m of moves) s = play(s, m); return s; }

// De-identified long-term play statistics from the lab's raw records (docs/retune.md, "Aggregates"). The raw records
// expire at 180 days and cannot be re-aggregated after that, so this file decides once what survives: counts and
// fixed-bin histograms per game, period (ISO week or calendar month), build label and channel (src), with no player,
// device, session or run id, no run-level row, no free text, no IP-derived field and no time finer than the period.
// A cell is published only when at least K distinct browsers and K distinct device signatures played in it; smaller cells
// merge into one "(other)" cell, and a published cell joins it while that cell would otherwise be smaller than K, so no
// small group can be recovered by subtracting published cells from the total. Known owner and tester devices, emulated
// phones and agent runs are left out before anything is counted.
//
// No Node imports: the Worker (workers/retune) bundles this file. scripts/agg.test.mjs holds it to its schema.
import { BUCKETS, QUIT, addDays, dayOf, isInput, model, playEvent, stageOf, windowStats } from './retune-core.mjs';

export const SCHEMA = 'lab-stats/1';
// Bump when the numbers a given set of records produces change; a higher ALGO may rewrite a period (never with fewer rows).
// 2: k went from 5 to 3 (the owner, 2026-12-08). 3: browsers marked env.known are left out (2026-12-15).
export const ALGO = 3;
// The minimum group: 3 distinct browsers and 3 distinct device signatures. Browsers overcount people (ids churn) and
// signatures undercount them (two phones of one model are one), so both must reach it. The owner chose 3 on 2026-12-08
// ("3 is fine") over 5, which kept 2 of 29 game-weeks at that day's volume against 8 at 3.
export const K = 3;
// A period's numbers may still change for this many days after it ends: late records, and "came back after 28 days".
export const SETTLE_DAYS = 35;

// ---- periods -----------------------------------------------------------------------------------------------------
const ms = day => Date.parse(`${day}T00:00:00Z`);
// ISO 8601 week of a day: weeks start on Monday, week 1 holds the year's first Thursday.
export function isoWeek(day) {
  const t = new Date(ms(day)), dow = (t.getUTCDay() + 6) % 7; // Monday 0
  const from = addDays(day, -dow), thu = new Date(ms(addDays(from, 3))), year = thu.getUTCFullYear();
  const week = 1 + Math.floor((ms(dayOf(thu.getTime())) - ms(`${year}-01-01`)) / (7 * 864e5));
  return { kind: 'week', id: `${year}-W${String(week).padStart(2, '0')}`, from, to: addDays(from, 6) };
}
export function month(day) {
  const from = `${day.slice(0, 7)}-01`, next = new Date(ms(from)); next.setUTCMonth(next.getUTCMonth() + 1);
  return { kind: 'month', id: day.slice(0, 7), from, to: addDays(dayOf(next.getTime()), -1) };
}
// Every week and month that touches [since, last] and has ended by `last`.
export function periods(since, last) {
  const out = new Map();
  for (let d = since; d <= last; d = addDays(d, 1)) for (const p of [isoWeek(d), month(d)]) if (p.to <= last) out.set(`${p.kind}/${p.id}`, p);
  return [...out.values()];
}

// ---- fixed bins --------------------------------------------------------------------------------------------------
// Upper edges, exclusive. Histograms, never medians alone, so any percentile can be read to a bin later. The duration
// bins contain the retune report's session-length edges (30 s, 2, 5 and 15 min), so its table can be rebuilt.
const S = 1000, MIN = 60 * S, H = 60 * MIN;
const edges = (list, name) => list.map((lim, i) => [lim, i === list.length - 1 ? `${name(list[i - 1])}+` : `<${name(lim)}`]);
const dur = x => (x < MIN ? `${x / S}s` : x < H ? `${x / MIN}m` : x < 24 * H ? `${x / H}h` : `${x / (24 * H)}d`);
export const BINS = {
  runLength: edges([10 * S, 30 * S, MIN, 2 * MIN, 5 * MIN, 10 * MIN, 15 * MIN, 30 * MIN, H, 2 * H, Infinity], dur),
  sessionLength: edges([10 * S, 30 * S, MIN, 2 * MIN, 5 * MIN, 10 * MIN, 15 * MIN, 30 * MIN, H, 2 * H, Infinity], dur),
  firstInput: edges([500, S, 2 * S, 3 * S, 5 * S, 10 * S, 20 * S, 30 * S, MIN, Infinity], dur),
  inputGap: edges([250, 500, S, 2 * S, 3 * S, 5 * S, 10 * S, 20 * S, Infinity], dur),
  eventGap: edges([250, 500, S, 2 * S, 3 * S, 5 * S, 10 * S, 20 * S, Infinity], dur),
  timeToOutcome: edges([MIN, 2 * MIN, 5 * MIN, 15 * MIN, 30 * MIN, H, 2 * H, 24 * H, 7 * 24 * H, Infinity], dur),
  runsPerSession: edges([2, 3, 4, 5, 6, 11, 21, Infinity], x => String(x)),
  fps: edges([15, 24, 30, 45, 55, Infinity], x => `${x}fps`),
  reachedStage: edges([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 16, 21, 31, 51, Infinity], x => `s${x}`),
};
export const binOf = (name, x) => BINS[name].find(([lim]) => x < lim)[1];
const hist = (name, xs) => { const h = {}; for (const x of xs) if (Number.isFinite(x) && x >= 0) { const b = binOf(name, x); h[b] = (h[b] ?? 0) + 1; } return h; };
// Lower edge of each bin, for reading a percentile back from a histogram.
export function binRange(name, label) {
  const i = BINS[name].findIndex(([, l]) => l === label);
  return i < 0 ? null : [i ? BINS[name][i - 1][0] : 0, BINS[name][i][0]];
}
// The bin holding the p-th value (same rank rule as the retune report's q()).
export function quantileBin(name, h, p) {
  const n = Object.values(h ?? {}).reduce((a, b) => a + b, 0); if (!n) return null;
  let rank = Math.min(n - 1, Math.floor(p * n));
  for (const [, label] of BINS[name]) { const c = h[label] ?? 0; if (rank < c) return label; rank -= c; }
  return null;
}

// ---- labels ------------------------------------------------------------------------------------------------------
// A string from a record reaches an aggregate only as a short label of game vocabulary ("night 3, dawn", "look", "ink").
// Anything else (an id, typed text, a long string) becomes "(other)". Maps are capped, the rest summed into "(other)".
export const OTHER = '(other)';
// A label is one token (letters, digits, . _ + -; no spaces, at most 24 characters), a stage as the retune report writes
// it ("night 3", "endless wave 5", "-"), or a stage and an outcome ("night 3, dawn"). Typed sentences never fit.
const TOKEN = '[\\p{L}\\p{N}][\\p{L}\\p{N}._+-]{0,23}';
const STAGE = `(?:-|${TOKEN}|(?:${TOKEN} )?(?:night|level|wave|floor|day|tier|stage|round|step) \\d{1,5})`;
const LABEL = new RegExp(`^(?:${STAGE}|${STAGE}, ${TOKEN})$`, 'u');
const IDLIKE = /[a-f0-9]{12,}|[A-Za-z0-9_-]{24,}|@|\d{6,}/;
export const label = s => (s === null || s === undefined ? 'none' : typeof s !== 'string' && typeof s !== 'number' && typeof s !== 'boolean' ? OTHER
  : LABEL.test(String(s)) && !IDLIKE.test(String(s)) ? String(s) : OTHER);
function capMap(pairs, cap) {
  const m = new Map();
  for (const [k, n] of pairs) { const l = label(k); m.set(l, (m.get(l) ?? 0) + n); }
  const sorted = [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const out = Object.fromEntries(sorted.slice(0, cap).filter(([k]) => k !== OTHER));
  const rest = sorted.filter(([k], i) => i >= cap || k === OTHER).reduce((a, [, n]) => a + n, 0);
  if (rest) out[OTHER] = (out[OTHER] ?? 0) + rest;
  return out;
}
const BUILD = /^[0-9A-Za-z.+-]{1,20}$/, SRC = /^[a-z]{1,10}$/i;
export const buildOf = r => (BUILD.test(r?.build?.a ?? '') && !IDLIKE.test(r.build.a) ? r.build.a : 'none');
export const srcOf = r => (SRC.test(r?.data?.env?.src ?? '') ? r.data.env.src.toLowerCase() : 'none');

// ---- one cell ----------------------------------------------------------------------------------------------------
const stageNum = run => { const m = /(\d+)$/.exec(stageOf(run)); return m ? Number(m[1]) : null; };
const finished = run => run.data.outcome !== null && run.data.outcome !== undefined && !QUIT.test(String(run.data.outcome));
function gapMedian(r, pick) {
  const pts = pick(r), out = []; let hidden = false, last = null;
  const tr = (r.data.trace ?? []).filter(x => x[1] === 'hide' || x[1] === 'show').map(x => ({ t: x[0], h: x[1] }));
  for (const p of [...pts.map(t => ({ t })), ...tr].sort((a, b) => a.t - b.t)) {
    if (p.h) { hidden = p.h === 'hide'; last = null; continue; } if (hidden || p.t < 0) continue; if (last !== null) out.push(p.t - last); last = p.t;
  }
  const s = out.sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(0.5 * s.length))] : null;
}
const fpsOf = r => { const f = (r.data.trace ?? []).filter(x => x[1] === 'fps' && x[2] > 0).map(x => x[2]).sort((a, b) => a - b); return f.length ? 1000 / f[Math.floor(f.length / 2)] : null; };

// sub: a game's model restricted to some sessions ({ runs, sessions, first, between, later }). later: every session of
// the same browsers in this game (for "came back"), observed up to `until` (ms).
export function cellStats(sub, from, to, until) {
  const st = windowStats(sub, from, to);
  const inWin = t => t >= from && t < to;
  const runs = sub.runs.filter(r => inWin(r.data.started));
  const sessions = sub.sessions.filter(s => inWin(s.runs[0].data.started));
  const fresh = sub.first.filter(s => inWin(s.runs[0].data.started) && !s.switched && s.fresh);
  const sessRuns = sessions.map(s => s.runs.filter(r => inWin(r.data.started)));
  // "Came back": a later session of the same browser in this game, at least 1, 7 or 28 days after the first began.
  const returned = { after1d: 0, after7d: 0, after28d: 0 };
  const outcomeTimes = new Map();
  for (const s of fresh) {
    const t0 = s.runs[0].data.started, later = (sub.later.get(s.browser) ?? []).filter(x => x.runs[0].data.started < until);
    for (const [k, d] of [['after1d', 1], ['after7d', 7], ['after28d', 28]]) if (later.some(x => x.runs[0].data.started >= t0 + d * 864e5)) returned[k]++;
    const seen = new Set();
    for (const x of later) for (const r of x.runs) {
      const o = label(r.data.outcome ?? 'unfinished');
      if (!finished(r) || seen.has(o) || r.data.ended >= until || r.data.started < t0) continue;
      seen.add(o); if (!outcomeTimes.has(o)) outcomeTimes.set(o, []); outcomeTimes.get(o).push(r.data.ended - t0);
    }
  }
  const timeTop = [...outcomeTimes].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0])).slice(0, 8);
  const stageOut = new Map();
  for (const r of runs) { const s = label(stageOf(r)); if (!stageOut.has(s)) stageOut.set(s, []); stageOut.get(s).push(r.data.outcome ?? 'unfinished'); }
  const stagePairs = [...stageOut].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  const stageOutcomes = {};
  for (const [s, outs] of stagePairs.slice(0, 40)) stageOutcomes[s] = capMap(outs.map(o => [o, 1]), 8);
  if (stagePairs.length > 40) stageOutcomes[OTHER] = capMap(stagePairs.slice(40).flatMap(([, o]) => o.map(x => [x, 1])), 8);
  const ask = {};
  for (const r of [...runs, ...sub.between.filter(b => inWin(b.at))]) for (const e of r.data.events ?? []) {
    if (e?.type !== 'ask' || !e.data) continue;
    const q = label(e.data.q), after = label(e.data.after), a = e.data.skipped || e.data.a === null || e.data.a === undefined || e.data.a === '' ? 'skipped' : 'answered';
    ask[q] ??= {}; ask[q][after] ??= { answered: 0, skipped: 0 }; ask[q][after][a]++;
  }
  return {
    freshBrowsers: new Set(fresh.map(s => s.browser)).size, freshDevices: new Set(fresh.map(s => s.sig ?? 'unknown')).size,
    browsers: st.browsers, devices: st.devices, runs: st.runs, sessions: st.sessions, first: st.first, fresh: st.fresh, freshOneRun: st.freshOneRun,
    finished: runs.filter(finished).length,
    outcomes: capMap(runs.map(r => [r.data.outcome ?? 'unfinished', 1]), 12),
    outcomesReached: capMap(st.outcomesReached, 12),
    endAt: capMap(st.ends.at, 30),
    endLength: Object.fromEntries(st.ends.long),
    confusion: { ...st.confusion },
    settings: Object.fromEntries(st.settings.slice(0, 20).filter(s => label(s.name) !== OTHER).map(s => [label(s.name), {
      browsers: s.browsers, offDefault: s.offDefault, def: s.def === null ? null : label(s.def), picks: capMap(s.picks, 3) }])),
    hist: {
      runLength: hist('runLength', runs.map(r => r.data.ended - r.data.started)),
      sessionLength: hist('sessionLength', sessRuns.filter(rs => rs.length).map(rs => rs.at(-1).data.ended - rs[0].data.started)),
      runsPerSession: hist('runsPerSession', sessRuns.map(rs => rs.length).filter(n => n > 0)),
      firstInput: hist('firstInput', fresh.map(s => (s.runs[0].data.trace ?? []).find(x => x[0] >= 0 && isInput(x))?.[0])),
      inputGap: hist('inputGap', runs.map(r => gapMedian(r, r => (r.data.trace ?? []).filter(isInput).map(x => x[0])))),
      eventGap: hist('eventGap', runs.map(r => gapMedian(r, r => (r.data.events ?? []).filter(playEvent).map(e => e.t ?? 0)))),
      fps: hist('fps', runs.map(fpsOf)),
    },
    // The furthest numbered stage each fresh first session reached ("night 3" is 3): the funnel, "reached step N or more".
    reachedStage: hist('reachedStage', fresh.map(s => Math.max(...s.runs.map(r => stageNum(r) ?? -Infinity))).filter(Number.isFinite)),
    stageOutcomes,
    timeToOutcome: Object.fromEntries(timeTop.map(([o, ts]) => [o, hist('timeToOutcome', ts)])),
    returned,
    ask,
  };
}

// ---- what is published -------------------------------------------------------------------------------------------
// A cell (build x channel) holds counts and per-run histograms only. Numbers about a subgroup of the people in a group
// (fresh first sessions, those who changed a setting, those who met the end question) are published only in the total,
// and only when that subgroup itself reaches k; in a cell they could be recovered for a small subgroup by subtraction.
const CELL_FIELDS = ['browsers', 'devices', 'runs', 'sessions', 'first', 'fresh', 'freshOneRun', 'finished', 'outcomes', 'confusion', 'stageOutcomes'];
const RUN_HISTS = ['runLength', 'sessionLength', 'runsPerSession', 'inputGap', 'eventGap', 'fps'];
export function publish(c, { total = false, k = K } = {}) {
  const out = Object.fromEntries(CELL_FIELDS.map(f => [f, c[f]]));
  out.hist = Object.fromEntries(RUN_HISTS.map(h => [h, c.hist[h]]));
  if (!total) return out;
  out.freshDetail = Math.min(c.freshBrowsers, c.freshDevices) >= k ? { outcomesReached: c.outcomesReached, endAt: c.endAt, endLength: c.endLength,
    firstInput: c.hist.firstInput, reachedStage: c.reachedStage, timeToOutcome: c.timeToOutcome, returned: c.returned } : null;
  // A pick made by fewer than k browsers is merged into "(other)": a setting may hold a typed name (a boat's name).
  const picks = m => { const o = {}; for (const [v, n] of Object.entries(m)) { const key = n >= k && v !== OTHER ? v : OTHER; o[key] = (o[key] ?? 0) + n; } return o; };
  out.settings = Object.fromEntries(Object.entries(c.settings).filter(([, v]) => v.browsers >= k).map(([name, v]) => [name, { ...v, picks: picks(v.picks) }]));
  out.ask = Object.fromEntries(Object.entries(c.ask).filter(([, m]) => Object.values(m).reduce((a, x) => a + x.answered + x.skipped, 0) >= k));
  return out;
}
// A month: distinct browsers and devices only. Anything that adds up over weeks would let a suppressed week be read off
// as the month minus the published weeks.
const monthOnly = c => ({ browsers: c.browsers, devices: c.devices });

// ---- a game's period, cut by build and channel -------------------------------------------------------------------
const contributors = c => Math.min(c.browsers, c.devices);
function subOf(g, sessions) {
  const ids = new Set(sessions.map(s => s.runs[0].session));
  return { runs: g.runs.filter(r => ids.has(r.session)), sessions, first: g.first.filter(s => ids.has(s.runs[0].session)),
    between: g.between.filter(b => ids.has(b.session)), later: g.later };
}
// cells: Map key -> sessions. Returns the published cells (each with >= k contributors) and the residual "(other)" cell.
function suppress(g, cells, from, to, until, k) {
  const stats = [...cells].map(([key, ss]) => ({ key, ss, c: cellStats(subOf(g, ss), from, to, until) })).filter(x => x.c.runs || x.c.sessions);
  let pub = stats.filter(x => contributors(x.c) >= k).sort((a, b) => contributors(a.c) - contributors(b.c) || a.c.runs - b.c.runs || a.key.localeCompare(b.key));
  let rest = stats.filter(x => !pub.includes(x));
  // The residual must be empty or itself at least k, or subtracting the published cells from the total would expose it.
  for (;;) {
    if (!rest.length) break;
    const r = cellStats(subOf(g, rest.flatMap(x => x.ss)), from, to, until);
    if (contributors(r) >= k || !pub.length) return { pub, other: contributors(r) >= k ? r : null };
    rest = [...rest, pub.shift()];
  }
  return { pub, other: null };
}

// records: as for the retune report (every record since `since`, in receipt order). known: device signatures to leave
// out. last: the last finished day; only periods that ended by then are built. Returns one document per game and period
// whose total reaches k, plus what was left out (counts only, for the survival table).
export function aggregate({ records, known = new Set(), since, last, k = K, rowsByDay = new Map(), only = null }) {
  const M = model(records);
  // A browser's signature, as in the retune model: the first seen on any of its runs, games in order.
  const sigOf = new Map();
  for (const g of M.values()) for (const r of g.runs) if (r.sig && !sigOf.has(r.browser)) sigOf.set(r.browser, r.sig);
  const marked = new Set(); // browsers that have signed in to the notes page (env.known): the owner and testers
  for (const g of M.values()) for (const r of g.runs) if (r.known) marked.add(r.browser);
  const keep = b => { if (marked.has(b)) return false; const s = sigOf.get(b); return !known.has(s) && s !== 'emulated'; };
  const docs = [], left = [];
  const until = ms(addDays(last, 1));
  for (const [game, g0] of [...M].sort((a, b) => a[0].localeCompare(b[0]))) {
    if (!/^[a-z0-9][a-z0-9-]{0,40}$/.test(game)) continue;
    const g = { runs: g0.runs.filter(r => keep(r.browser)), sessions: g0.sessions.filter(s => keep(s.browser)),
      first: g0.first.filter(s => keep(s.browser)), between: g0.between.filter(b => keep(b.browser)), later: new Map() };
    for (const s of g.sessions) { if (!g.later.has(s.browser)) g.later.set(s.browser, []); g.later.get(s.browser).push(s); }
    if (!g.runs.length) continue;
    for (const p of periods(since, last)) {
      if (only && !only(p)) continue;
      const from = ms(p.from), to = ms(addDays(p.to, 1));
      const touching = g.sessions.filter(s => s.runs.some(r => r.data.started >= from && r.data.started < to));
      if (!touching.length) continue;
      const total = cellStats(subOf(g, touching), from, to, until);
      if (!total.runs && !total.sessions) continue;
      if (contributors(total) < k) { left.push({ game, period: p, runs: total.runs, sessions: total.sessions, fresh: total.fresh }); continue; }
      const head = { schema: SCHEMA, algo: ALGO, game, kind: p.kind, period: p.id, from: p.from, to: p.to, k, partial: p.from < since };
      const days = []; for (let d = p.from; d <= p.to; d = addDays(d, 1)) days.push(d);
      const source = { rows: days.reduce((a, d) => a + (rowsByDay.get(d) ?? 0), 0), historyFrom: since, observedUntil: isoWeek(last).id };
      if (p.kind === 'month') { docs.push({ ...head, source, total: monthOnly(total) }); continue; }
      const cells = new Map();
      for (const s of touching) { const r = s.runs[0], key = `${buildOf(r)}\u0000${srcOf(r)}`; if (!cells.has(key)) cells.set(key, []); cells.get(key).push(s); }
      const { pub, other } = suppress(g, cells, from, to, until, k);
      docs.push({ ...head, source, total: publish(total, { total: true, k }),
        cells: [...pub.sort((a, b) => a.key.localeCompare(b.key)).map(x => { const [build, src] = x.key.split('\u0000'); return { build, src, ...publish(x.c) }; }),
          ...(other ? [{ build: OTHER, src: OTHER, ...publish(other) }] : [])],
      });
    }
  }
  return { docs, left };
}
export const keyOf = (prefix, d) => `${prefix}${d.game}/${d.kind}/${d.period}.json`;

// ---- the schema: every field an aggregate may hold ---------------------------------------------------------------
// 'n' a count (non-negative integer), 'n?' a count or null, 's' a label, 's?' a label or null, 'b' true/false,
// { '*': x } a map whose keys are labels, [x] a list; any other field fails validate(). Histogram keys must be bin names.
const N = 'n', HISTOF = name => ({ '#bins': name });
const RUNHIST = Object.fromEntries(RUN_HISTS.map(n => [n, HISTOF(n)]));
const CELL_BASE = {
  browsers: N, devices: N, runs: N, sessions: N, first: N, fresh: N, freshOneRun: N, finished: N,
  outcomes: { '*': N }, confusion: { helpSess: N, rage: N, silent: N, quickRestarts: N, quickQuits: N, shortSessions: N },
  stageOutcomes: { '*': { '*': N } }, hist: RUNHIST,
};
const TOTAL = {
  ...CELL_BASE,
  freshDetail: { '?': { outcomesReached: { '*': N }, endAt: { '*': N }, endLength: { '#keys': BUCKETS.map(([, l]) => l) }, firstInput: HISTOF('firstInput'),
    reachedStage: HISTOF('reachedStage'), timeToOutcome: { '*': HISTOF('timeToOutcome') }, returned: { after1d: N, after7d: N, after28d: N } } },
  settings: { '*': { browsers: N, offDefault: 'n?', def: 's?', picks: { '*': N } } },
  ask: { '*': { '*': { answered: N, skipped: N } } },
};
const CELL = { build: 's', src: 's', ...CELL_BASE };
const HEAD = { schema: 's', algo: N, game: 's', kind: 's', period: 's', from: 's', to: 's', k: N, partial: 'b', source: { rows: N, historyFrom: 's', observedUntil: 's' } };
export const WEEK = { ...HEAD, total: TOTAL, cells: [CELL] };
export const MONTH = { ...HEAD, total: { browsers: N, devices: N } };
const isLabel = s => typeof s === 'string' && (s === OTHER || s === 'none' || s === SCHEMA || /^\d{4}-(W\d{2}|\d{2})(-\d{2})?$/.test(s) || (LABEL.test(s) && !IDLIKE.test(s)));
// Throws on the first field the schema does not allow. The Worker calls it before every write.
export function validate(x, spec = x?.kind === 'month' ? MONTH : WEEK, path = '$') {
  const fail = why => { throw new Error(`aggregate schema: ${path} ${why}`); };
  if (spec === 'n' || spec === 'n?') { if (spec === 'n?' && x === null) return; if (!Number.isInteger(x) || x < 0) fail('is not a count'); return; }
  if (spec === 's' || spec === 's?') { if (spec === 's?' && x === null) return; if (!isLabel(x)) fail('is not a label'); return; }
  if (spec === 'b') { if (typeof x !== 'boolean') fail('is not true/false'); return; }
  if (Array.isArray(spec)) { if (!Array.isArray(x)) fail('is not a list'); x.forEach((v, i) => validate(v, spec[0], `${path}[${i}]`)); return; }
  if (spec['?']) { if (x === null) return; return validate(x, spec['?'], path); }
  if (!x || typeof x !== 'object' || Array.isArray(x)) fail('is not an object');
  if (spec['#bins']) { const ok = new Set(BINS[spec['#bins']].map(([, l]) => l)); for (const [k, v] of Object.entries(x)) { if (!ok.has(k)) fail(`has bin "${k}"`); validate(v, N, `${path}.${k}`); } return; }
  if (spec['#keys']) { for (const [k, v] of Object.entries(x)) { if (!spec['#keys'].includes(k)) fail(`has key "${k}"`); validate(v, N, `${path}.${k}`); } return; }
  if (spec['*']) { for (const [k, v] of Object.entries(x)) { if (!isLabel(k)) fail('has a key that is not a label'); validate(v, spec['*'], `${path}[label]`); } return; }
  for (const k of Object.keys(x)) if (!(k in spec)) fail(`has field "${k}" outside the schema`);
  for (const [k, s] of Object.entries(spec)) validate(x[k], s, `${path}.${k}`);
}

export const README = `# Lab play statistics (${SCHEMA})

De-identified aggregates of the game lab's play records, kept after the raw records expire at 180 days.
Written by the games-retune Worker (games repository, workers/retune, docs/retune.md "Aggregates").

- One JSON object per game and ISO week (<game>/week/<id>.json): a total and cells by build label and channel (src)
  with counts, per-run fixed-bin histograms and outcome counts. Details about a subgroup (fresh first sessions, settings
  changed, end-question answered or skipped, never the text) are in the total only, and only when that subgroup reaches k.
- One per game and calendar month (<game>/month/<id>.json): distinct browsers and devices only.
- No player, device, session or run id; no run-level rows; no free text; nothing from IP addresses; no time finer
  than the period. Owner and tester devices, emulated phones and agent runs are left out before counting.
- Minimum group: a total or cell is kept only when at least k (3) distinct browsers and k distinct device signatures
  played in it; smaller cells are merged into "(other)" (which is itself at least k, or merged further), and a period
  whose total is below k is not written.
- index.json lists what was written, with the source row count, used to refuse overwriting a period with less data.
- Reader: node scripts/agg-report.mjs (games repository).
`;

#!/usr/bin/env node
// Reads the lab's de-identified aggregates (scripts/agg-core.mjs, docs/retune.md "Aggregates") and prints a
// retune-style table from them alone: no raw record is needed, so it still works after the records expire.
//
//   node scripts/agg-report.mjs --dir=<folder>   [--game=<slug>] [--from=YYYY-Www] [--to=YYYY-Www]
//        a folder laid out like the bucket prefix (<game>/week/<id>.json), e.g. copied with Wrangler
//   node scripts/agg-report.mjs --remote [--dry] [--game=...]
//        read index.json and the week objects with Wrangler (the owner's login, in a human-framework checkout:
//        --hf=<dir> or $HF_DIR, default ~/code/lab/hf-new). --dry reads the dry run under private/retune/agg-dry/v1/.
//   node scripts/agg-report.mjs --survival [--cache=~/lab-mine/retune] [--to=YYYY-MM-DD]
//        local only: build the aggregates from the retune cache at k=5 and k=3 (the code uses k=3) and print how much of today's play each
//        keeps (counts only). Reads ~/lab-mine/retune/known-devices.json.
//
// Weeks add up for every count that is per run or per session (runs, sessions, fresh first sessions, where they end,
// outcomes, confusion signs, histograms). Distinct browsers and devices do not add across weeks: read a month object.
import { execFile } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { BINS, K, OTHER, aggregate, binRange, quantileBin } from './agg-core.mjs';
import { addDays, dayOf } from './retune-core.mjs';

const add = (a = {}, b = {}) => { const o = { ...a }; for (const [k, v] of Object.entries(b)) o[k] = (o[k] ?? 0) + v; return o; };
// The sum of the totals of some week documents of one game.
export function summarize(docs) {
  const s = { weeks: docs.length, runs: 0, sessions: 0, first: 0, fresh: 0, freshOneRun: 0, finished: 0, outcomes: {}, outcomesReached: {}, endAt: {}, endLength: {},
    confusion: {}, hist: {}, reachedStage: {}, returned: {}, partial: docs.some(d => d.partial) };
  s.freshDetailWeeks = 0;
  for (const { total: t } of docs) {
    for (const k of ['runs', 'sessions', 'first', 'fresh', 'freshOneRun', 'finished']) s[k] += t[k];
    for (const k of ['outcomes', 'confusion']) s[k] = add(s[k], t[k]);
    for (const [h, v] of Object.entries(t.hist)) s.hist[h] = add(s.hist[h], v);
    // Fresh-first-session details are left out of a week whose fresh first sessions are under k.
    const f = t.freshDetail; if (!f) continue;
    s.freshDetailWeeks++;
    for (const k of ['outcomesReached', 'endAt', 'endLength', 'reachedStage', 'returned']) s[k] = add(s[k], f[k]);
    s.hist.firstInput = add(s.hist.firstInput, f.firstInput);
  }
  return s;
}
const top = (m, n = 3) => Object.entries(m).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n);
const bin = (name, h, p = 0.5) => quantileBin(name, h, p) ?? '-';
export function table(byGame) {
  const head = ['game', 'weeks', 'runs', 'sessions', 'fresh first sessions', 'played one run', 'most common end (n)', 'median run length', 'median first input', 'came back after 1 day'];
  const rows = [...byGame].map(([game, s]) => [game, `${s.weeks}${s.partial ? '*' : ''}${s.freshDetailWeeks < s.weeks ? ` (${s.freshDetailWeeks} with first-session detail)` : ''}`, s.runs, s.sessions, s.fresh, s.freshOneRun,
    top(s.endAt, 1).map(([k, n]) => `${k} (${n})`)[0] ?? '-', bin('runLength', s.hist.runLength), bin('firstInput', s.hist.firstInput), s.returned.after1d ?? 0]);
  rows.sort((a, b) => b[4] - a[4] || b[2] - a[2]);
  return [`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`, ...rows.map(r => `| ${r.join(' | ')} |`)].join('\n')
    + '\n\nMedians are bins of fixed histograms (for example "<2m" is 1 to 2 minutes). * a week begins before the history the numbers were read from.';
}

function wrangler(hf, key) {
  const cmd = (process.env.LAB_WRANGLER ?? 'fnm exec --using=26.12.0 -- pnpm exec wrangler').split(' ').filter(Boolean);
  return new Promise((done, fail) => execFile(cmd[0], [...cmd.slice(1), 'r2', 'object', 'get', `hf-lab/${key}`, '--remote', '--pipe'],
    { cwd: hf, encoding: 'utf8', maxBuffer: 64 << 20, timeout: 120000 }, (err, out) => (err ? fail(err) : done(out))));
}

async function survival({ cache, to }) {
  const { fetchRecords } = await import('./lab-mine.mjs');
  const since = '2026-11-15', last = addDays(to, -3), records = [], rowsByDay = new Map();
  for (let d = since; d <= to; d = addDays(d, 1)) {
    const s = { quiet: true };
    records.push(...await fetchRecords({ from: d, to: d, out: cache, offline: true, keep: r => !r.runSource, stats: s }));
    rowsByDay.set(d, s.rows ?? 0);
  }
  let known = new Set();
  try { known = new Set(JSON.parse(readFileSync(join(cache, 'known-devices.json'), 'utf8')).devices ?? []); } catch { console.error('no known-devices.json: owner devices are not left out'); }
  const all = aggregate({ records, known, since, last, k: 1, rowsByDay });
  const lines = ['| k | period | game-periods with play | written (total >= k) | runs kept in written totals | runs kept in build x channel cells (not "(other)") | weeks with first-session detail |', '|---|---|---|---|---|---|---|'];
  for (const k of [5, 3]) {
    const { docs } = aggregate({ records, known, since, last, k, rowsByDay });
    for (const kind of ['week', 'month']) {
      const base = all.docs.filter(d => d.kind === kind), got = docs.filter(d => d.kind === kind);
      const runs = base.reduce((a, d) => a + d.total.runs, 0), kept = got.reduce((a, d) => a + d.total.runs, 0);
      const inCells = got.reduce((a, d) => a + (d.cells ?? []).filter(c => c.build !== OTHER).reduce((x, c) => x + c.runs, 0), 0);
      const fresh = got.filter(d => d.total.freshDetail).length;
      const pc = x => (runs ? `${Math.round((100 * x) / runs)}%` : '-');
      lines.push(kind === 'week' ? `| ${k} | ${kind} | ${base.length} | ${got.length} | ${kept} of ${runs} (${pc(kept)}) | ${inCells} (${pc(inCells)}) | ${fresh} |`
        : `| ${k} | ${kind} | ${base.length} | ${got.length} | distinct counts only | - | - |`);
    }
  }
  return `Aggregates from the retune cache, ${since} to ${last} (finished days), owner/tester devices, emulated phones and agent runs left out.\n\n${lines.join('\n')}`;
}

async function main() {
  const args = process.argv.slice(2), opt = n => args.find(a => a.startsWith(`--${n}=`))?.slice(n.length + 3);
  const games = args.filter(a => a.startsWith('--game=')).map(a => a.slice(7));
  if (args.includes('--survival')) { console.log(await survival({ cache: opt('cache') ?? join(homedir(), 'lab-mine', 'retune'), to: opt('to') ?? dayOf(Date.now()) })); return; }
  const docs = [];
  if (opt('dir')) {
    const dir = opt('dir');
    for (const g of readdirSync(dir)) { const w = join(dir, g, 'week'); if (existsSync(w)) for (const f of readdirSync(w)) if (f.endsWith('.json')) docs.push(JSON.parse(readFileSync(join(w, f), 'utf8'))); }
  } else if (args.includes('--remote')) {
    const hf = opt('hf') ?? process.env.HF_DIR ?? join(homedir(), 'code/lab/hf-new'), prefix = args.includes('--dry') ? 'private/retune/agg-dry/v1/' : 'stats/v1/';
    const index = JSON.parse(await wrangler(hf, `${prefix}index.json`));
    for (const key of Object.keys(index.written)) if (key.includes('/week/') && (!games.length || games.some(g => key.startsWith(`${prefix}${g}/`)))) docs.push(JSON.parse(await wrangler(hf, key)));
  } else { console.error('usage: node scripts/agg-report.mjs --dir=<folder> | --remote [--dry] | --survival  [--game=<slug>] [--from=YYYY-Www] [--to=YYYY-Www]'); process.exit(1); }
  const from = opt('from') ?? '', to = opt('to') ?? '9999';
  const byGame = new Map();
  for (const d of docs.filter(d => d.kind === 'week' && d.period >= from && d.period <= to && (!games.length || games.includes(d.game))).sort((a, b) => a.period.localeCompare(b.period))) {
    if (!byGame.has(d.game)) byGame.set(d.game, []); byGame.get(d.game).push(d);
  }
  console.log(`# Lab aggregates, weeks ${from || 'all'} to ${to === '9999' ? 'latest' : to} (k=${docs[0]?.k ?? K})\n`);
  console.log(table(new Map([...byGame].map(([g, ds]) => [g, summarize(ds)]))));
}
export { BINS, binRange };
if (import.meta.url === `file://${process.argv[1]}`) main().catch(e => { console.error(e?.message ?? e); process.exit(2); });

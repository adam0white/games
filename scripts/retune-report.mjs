#!/usr/bin/env node
// Retune report: what the lab records say about how new players get on in one game, in one window of days, beside the
// window before it. The procedure that reads it is docs/retune.md; each pass is logged in docs/retune-log.md.
//
//   node scripts/retune-report.mjs --game=lantern                 the last 14 UTC days against the 14 before
//   node scripts/retune-report.mjs --all                          every game with play in the window, plus a drop-off table
//   options: --days=N        window length in days (default 14); the sample rule counts from --since, or the game's
//                            sampleFrom day in docs/retune-frozen.json, whatever the window
//            --to=YYYY-MM-DD last day of the window, UTC, included (default today)
//            --since=DAY     first day of history read (default 2026-11-15). A browser is new only if it has no earlier
//                            record in any game since this day, so read the whole history, not just the window.
//            --hf=<dir>      human-framework checkout Wrangler runs in (default $HF_DIR or ~/code/lab/hf-new)
//            --cache=<dir>   download cache (default ~/lab-mine/retune, outside this repository)
//            --out=<file>    also write the report there (keep it outside this repository)
//            --offline       read only the cache
//
// It reuses scripts/lab-mine.mjs to download and join records. Only rows without runSource are read (the owner, testers
// and outsiders; agent runs are left out). Downloads are cached by record id, and day indexes older than three days are
// read from the cache, so a warm run downloads only the last days.
//
// Exit codes: 0 a report was printed, whether or not the sample is enough (the report says which); 1 usage; 2 Wrangler
// is not signed in or a download failed, so the numbers would be partial. Never treat exit 2 as "not enough data".
//
// Privacy: the report prints counts only. Browsers are named A, B, C by their share of runs; no player id, session id
// or screen size is printed. The repository is public: copy only these counts into docs/retune-log.md.
import { execFile } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchRecords } from './lab-mine.mjs';
import { DAY, addDays, buildReport, dayOf, daysFrom } from './retune-core.mjs';

// The numbers and the text live in retune-core.mjs (shared with the cloud Worker in workers/retune); re-exported here.
export { RULE, sampleVerdict, signature, stageOf, bucket, rageTaps, model, storyStats, windowStats, report, buildReport } from './retune-core.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

// ---- reading -----------------------------------------------------------------------------------------------------
function run(cmd, args, cwd) {
  return new Promise(done => execFile(cmd, args, { cwd, timeout: 60000 }, (err, out, errOut) => done({ ok: !err, text: `${out}${errOut}` })));
}
async function signedIn(hf) {
  const cmd = (process.env.LAB_WRANGLER ?? 'fnm exec --using=26.12.0 -- pnpm exec wrangler').split(' ').filter(Boolean);
  const r = await run(cmd[0], [...cmd.slice(1), 'whoami'], hf);
  return r.ok && /logged in/i.test(r.text) && !/not authenticated|not logged in/i.test(r.text);
}
async function readAll({ since, to, hf, cache, offline }) {
  const stats = { quiet: true }, records = [], recent = addDays(to, -3);
  for (const day of daysFrom(since, to)) {
    const cached = existsSync(join(cache, 'cache', `index-${day}.json`));
    const local = offline || (cached && day < recent);
    const s = { quiet: true };
    let got = await fetchRecords({ from: day, to: day, hf, out: cache, offline: local, keep: r => !r.runSource, stats: s });
    // A record the cache should hold but does not: fetch that day for real.
    if (local && !offline && s.missing) { const s2 = { quiet: true }; got = await fetchRecords({ from: day, to: day, hf, out: cache, offline: false, keep: r => !r.runSource, stats: s2 }); s.failed = s2.failed; s.missing = 0; }
    records.push(...got);
    for (const k of ['rows', 'fetched', 'failed', 'missing']) stats[k] = (stats[k] ?? 0) + (s[k] ?? 0);
  }
  return { records, stats };
}
function lists() {
  try { return JSON.parse(readFileSync(join(ROOT, 'docs', 'retune-frozen.json'), 'utf8')); } catch { return {}; }
}

async function main() {
  const args = process.argv.slice(2), opt = n => args.find(a => a.startsWith(`--${n}=`))?.slice(n.length + 3);
  const games = args.filter(a => a.startsWith('--game=')).map(a => a.slice(7)), all = args.includes('--all');
  const days = Number(opt('days') ?? 14), to = opt('to') ?? dayOf(Date.now()), since = opt('since') ?? '2026-11-15';
  if ((!games.length && !all) || !(days >= 1) || !DAY.test(to) || !DAY.test(since)) {
    console.error('usage: node scripts/retune-report.mjs --game=<slug> [--game=...] | --all  [--days=14] [--to=YYYY-MM-DD] [--since=2026-11-15] [--hf=dir] [--cache=dir] [--out=file] [--offline]');
    process.exit(1);
  }
  const hf = opt('hf') ?? process.env.HF_DIR ?? join(homedir(), 'code/lab/hf-new'), cache = opt('cache') ?? join(homedir(), 'lab-mine', 'retune');
  const offline = args.includes('--offline');
  mkdirSync(join(cache, 'cache'), { recursive: true });
  if (!offline && !(await signedIn(hf))) { console.error(`Wrangler is not signed in (checked in ${hf}). Not a small sample: no report. Run \`wrangler login\` there, or pass --hf.`); process.exit(2); }
  const { records, stats } = await readAll({ since, to, hf, cache, offline });
  if (!stats.rows) { console.error(`No index rows read for ${since} to ${to}${offline ? ' in the cache' : ' (Wrangler fetches failed, or the bucket is empty)'}. No report.`); process.exit(2); }
  if (stats.failed || (offline && stats.missing)) { console.error(`${stats.failed || stats.missing} record(s) could not be read (${offline ? 'missing from the cache' : 'download failed'}). No report: the numbers would be partial. Run again.`); process.exit(2); }
  const { frozen = {}, sampleFrom = {} } = lists();
  // Private list of device signatures known to be the owner's or a tester's (kept beside the cache, never in this repository):
  // { "devices": ["phone|414x774|2.5", ...] }. Their first sessions are not new players.
  let known = new Set();
  try { known = new Set(JSON.parse(readFileSync(join(cache, 'known-devices.json'), 'utf8')).devices ?? []); } catch {}
  const { text } = buildReport({ records, to, days, since, rows: stats.rows, fetched: stats.fetched, known, frozen, sampleFrom, games, all });
  console.log(text);
  if (opt('out')) writeFileSync(opt('out'), text);
}
if (import.meta.url === `file://${process.argv[1]}`) main().catch(e => { console.error(e); process.exit(2); });

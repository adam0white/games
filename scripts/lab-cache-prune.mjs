#!/usr/bin/env node
// Deletes local copies of raw lab records older than 180 days, so the Mac keeps them no longer than the lab's bucket does
// (human-framework privacy page: linked records expire after 180 days). Dry run by default: it prints what it would delete.
//
//   node scripts/lab-cache-prune.mjs            dry run over ~/lab-mine
//   node scripts/lab-cache-prune.mjs --apply    delete
//   options: --root=<dir> (default ~/lab-mine)  --days=180  --today=YYYY-MM-DD (default: today, UTC)
//
// What counts as a raw copy, dated by the record, not by the file:
//   <any>/cache/index-<day>.json     a day's private index (scripts/lab-mine.mjs, scripts/retune-report.mjs): <day>
//   <any>/cache/<32 hex>.json        one record: its `at` time (else receiptDay)
//   <any>/old-index/<day>.json       index rows kept by an analysis: <day>
// Derived files (runs/*.txt timelines, data.json, reports) also hold ids. They are not deleted here; the run counts those
// last changed more than --days ago so a person can delete them. It never follows a symbolic link and never leaves --root.
// Output: counts only, no ids.
import { lstatSync, readFileSync, readdirSync, realpathSync, unlinkSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, relative, sep } from 'node:path';

const DAYF = /^(?:index-)?(\d{4}-\d{2}-\d{2})\.json$/, REC = /^[a-f0-9]{32}\.json$/;

// The day a raw copy belongs to, or null when the file is not a raw copy (or cannot be dated: then it is kept).
export function recordDay(path, name, parent) {
  if ((parent === 'cache' || parent === 'old-index') && DAYF.test(name)) return DAYF.exec(name)[1];
  if (parent === 'cache' && REC.test(name)) {
    try {
      const r = JSON.parse(readFileSync(path, 'utf8'));
      if (Number.isFinite(r.at)) return new Date(r.at).toISOString().slice(0, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(r.receiptDay ?? '')) return r.receiptDay;
    } catch {}
  }
  return null;
}

export function prune({ root, days = 180, today = new Date().toISOString().slice(0, 10), apply = false }) {
  const base = realpathSync(root);
  const cutoff = new Date(Date.parse(`${today}T00:00:00Z`) - days * 864e5).toISOString().slice(0, 10);
  const res = { cutoff, raw: 0, old: 0, deleted: 0, bytes: 0, oldest: null, undated: 0, derivedOld: 0, byFolder: {} };
  const walk = dir => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name), st = lstatSync(p);
      if (st.isSymbolicLink()) continue;
      if (st.isDirectory()) { walk(p); continue; }
      if (!st.isFile()) continue;
      const parent = dir.split(sep).at(-1), day = recordDay(p, name, parent);
      if (day === null) {
        if (parent === 'cache' || parent === 'old-index') res.undated++;
        else if (Date.now() - st.mtimeMs > days * 864e5) res.derivedOld++;
        continue;
      }
      res.raw++;
      if (!res.oldest || day < res.oldest) res.oldest = day;
      if (day >= cutoff) continue;
      res.old++; res.bytes += st.size;
      const folder = relative(base, dir); res.byFolder[folder] = (res.byFolder[folder] ?? 0) + 1;
      if (apply) { unlinkSync(p); res.deleted++; }
    }
  };
  walk(base);
  return res;
}

function main() {
  const args = process.argv.slice(2), opt = n => args.find(a => a.startsWith(`--${n}=`))?.slice(n.length + 3);
  const apply = args.includes('--apply'), days = Number(opt('days') ?? 180), root = opt('root') ?? join(homedir(), 'lab-mine');
  if (!(days >= 1)) { console.error('usage: node scripts/lab-cache-prune.mjs [--apply] [--root=dir] [--days=180] [--today=YYYY-MM-DD]'); process.exit(1); }
  const r = prune({ root, days, today: opt('today'), apply });
  console.log(`${apply ? 'Deleted' : 'Dry run: would delete'} ${r.old} raw record file(s) dated before ${r.cutoff} (${(r.bytes / 1048576).toFixed(1)} MB) of ${r.raw} under ${root}; oldest record day ${r.oldest ?? '-'}.`);
  for (const [f, n] of Object.entries(r.byFolder).sort()) console.log(`  ${f}: ${n}`);
  if (r.undated) console.log(`${r.undated} file(s) in cache folders could not be dated and were kept.`);
  if (r.derivedOld) console.log(`${r.derivedOld} derived file(s) (timelines, data.json, reports) last changed more than ${days} days ago also hold ids: delete them by hand.`);
}
if (import.meta.url === `file://${process.argv[1]}`) main();

// One cloud retune run: read the lab's private index and records from R2 (bucket hf-lab), build the same report as
// `node scripts/retune-report.mjs --all --days=14`, and write it to R2 under private/retune/. It only writes a report;
// it never changes a game. The procedure that reads the report is docs/retune.md.
//
// R2 keys it reads:  private/linked-index/<day>.json         (one per receipt day, written by the human-framework Worker)
//                    linked/<player>/<id>.json.gz             (each record the index lists)
//                    private/retune/known-devices.json        (private, uploaded by hand; never in the repository)
// R2 keys it writes: private/retune/reports/<day>.md          (the report, counts only)
//                    private/retune/status.json               (the last run: ok or failed, counts, no ids)
// It lists nothing. A run fails (no report, status ok: false, console.error, and the invocation throws) when the known
// devices are missing or unreadable, when no index row was read, when any listed record is missing or unreadable, or
// when there are more rows than ROW_CAP. Never a partial report: exit 2 of the local script, in cloud form.
import { addDays, buildReport, dayOf, daysFrom } from '../../../scripts/retune-core.mjs';

const HEX = /^[a-f0-9]{32}$/;
export const FIRST_DAY = '2026-11-15'; // the local script's default --since
export const RETENTION_DAYS = 180; // linked records are deleted at 180 days (human-framework privacy page)
export const ROW_CAP = 60000; // a guard: about 180 days at today's traffic is under 40,000 rows
export const PREFIX = 'private/retune/';
const CONCURRENCY = 6;

async function bytes(obj) {
  const buf = new Uint8Array(await obj.arrayBuffer());
  if (buf[0] !== 0x1f || buf[1] !== 0x8b) return buf;
  return new Uint8Array(await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}
const text = async obj => new TextDecoder().decode(await bytes(obj));

async function pool(items, n, fn) {
  const out = new Array(items.length); let next = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (next < items.length) { const i = next++; out[i] = await fn(items[i], i); } }));
  return out;
}

// The report reads `player`, `session` and `runSource` of every record, and the body only of kit-lab run records (runs
// and between-runs). Other bodies (saves are most of the bytes) are dropped as soon as they are read.
export function slim(r) {
  if (!r || typeof r !== 'object') return null;
  if (r.kind === 'run' && r.data?.format === 'kit-lab/1') return r;
  return { id: r.id, game: r.game, kind: r.kind, player: r.player, session: r.session, runSource: r.runSource };
}

// bucket: an R2 binding (get, put, delete). frozenSource: async () => ({ frozen, from }), the `frozen` map of
// docs/retune-frozen.json and where it was read.
export async function runRetune({ bucket, now = Date.now(), days = 14, frozenSource, log = console }) {
  const t0 = Date.now(), to = dayOf(now);
  const oldest = addDays(to, -(RETENTION_DAYS - 1)), since = oldest > FIRST_DAY ? oldest : FIRST_DAY;
  const status = { ok: false, to, since, days, startedAt: new Date(now).toISOString() };
  try {
    const kd = await bucket.get(`${PREFIX}known-devices.json`);
    if (!kd) throw new Error(`${PREFIX}known-devices.json is missing: without it the owner's devices would count as new players`);
    let known;
    try { known = new Set(JSON.parse(await text(kd)).devices); } catch { throw new Error(`${PREFIX}known-devices.json is not {"devices": [...]}`); }
    if (![...known].every(s => typeof s === 'string')) throw new Error(`${PREFIX}known-devices.json is not {"devices": [...]}`);

    // { frozen: {...}, from: 'where it was read' }; the source says where in status.json, not in the report.
    const fz = await frozenSource();
    const frozen = fz.frozen ?? {};
    status.frozenFrom = fz.from;

    // Day indexes, oldest first; a day without an index had no records (the local script skips it the same way).
    const rows = [];
    let indexes = 0;
    for (const day of daysFrom(since, to)) {
      const obj = await bucket.get(`private/linked-index/${day}.json`);
      if (!obj) continue;
      indexes++;
      let list;
      try { list = JSON.parse(await text(obj)).records ?? []; } catch { throw new Error(`the index for ${day} is not JSON`); }
      for (const r of list) rows.push(r);
      if (rows.length > ROW_CAP) throw new Error(`more than ${ROW_CAP} index rows since ${since}: raise ROW_CAP and limits.subrequests together`);
    }
    if (!rows.length) throw new Error(`no index rows read for ${since} to ${to}`);
    const wanted = rows.filter(r => HEX.test(r.id) && HEX.test(r.player));
    let failed = 0;
    const records = await pool(wanted, CONCURRENCY, async row => {
      try {
        const obj = await bucket.get(row.key ?? `linked/${row.player}/${row.id}.json.gz`);
        if (!obj) { failed++; return null; }
        return slim(JSON.parse(await text(obj)));
      } catch { failed++; return null; }
    });
    if (failed) throw new Error(`${failed} of ${wanted.length} record(s) could not be read: no report, the numbers would be partial`);
    const built = buildReport({ records: records.filter(Boolean), to, days, since, rows: rows.length, fetched: wanted.length, known, frozen, all: true });
    const key = `${PREFIX}reports/${to}.md`;
    await bucket.put(key, built.text, { httpMetadata: { contentType: 'text/markdown; charset=utf-8' } });
    // Reports hold counts only, but they follow the records' 180 days: delete the ones that just passed it, by key.
    const expired = Array.from({ length: 10 }, (_, i) => `${PREFIX}reports/${addDays(to, -(RETENTION_DAYS + i))}.md`);
    await bucket.delete(expired);
    Object.assign(status, { ok: true, report: key, indexes, rows: rows.length, records: wanted.length, games: built.games, enough: built.enough,
      knownDevices: known.size, frozen: Object.keys(frozen).length, ms: Date.now() - t0 });
    log.log(JSON.stringify({ retune: 'ok', to, indexes, rows: rows.length, records: wanted.length, games: built.games, enough: built.enough, ms: status.ms }));
    await bucket.put(`${PREFIX}status.json`, JSON.stringify(status, null, 2), { httpMetadata: { contentType: 'application/json' } });
    return status;
  } catch (err) {
    status.error = String(err?.message ?? err);
    status.ms = Date.now() - t0;
    log.error(new Error(`retune run failed for ${to}: ${status.error}`));
    try { await bucket.put(`${PREFIX}status.json`, JSON.stringify(status, null, 2), { httpMetadata: { contentType: 'application/json' } }); } catch {}
    throw err;
  }
}

// One cloud retune run: read the lab's private index and records from R2 (bucket hf-lab), build the same report as
// `node scripts/retune-report.mjs --all --days=14`, and write it to R2 under private/retune/. It only writes a report;
// it never changes a game. The procedure that reads the report is docs/retune.md.
//
// R2 keys it reads:  private/linked-index/<day>.json         (one per receipt day, written by the human-framework Worker)
//                    linked/<player>/<id>.json.gz             (each record the index lists)
//                    private/retune/known-devices.json        (private, uploaded by hand; never in the repository)
//                    private/retune/days/<day>.json.gz        (its own digest of a finished day, below)
// R2 keys it writes: private/retune/reports/<day>.md          (the report, counts only)
//                    private/retune/status.json               (the run: running, ok or failed; counts, no ids)
//                    private/retune/days/<day>.json.gz
// It lists nothing.
//
// Digests: a receipt day older than DIGEST_AFTER days is finished (the local script trusts its cached index after three
// days the same way). The first run that reads such a day stores what the report needs from it, in index order, as one
// object, and later runs read that one object instead of the day's index and records. Without digests a run reads every
// record since the first day, and a run on Cloudflare served about 17 records a second (2026-12-08), so 180 days of
// play would pass the 15-minute cron limit. Digests hold player and session ids, so they are deleted by key before the
// records they copy reach 180 days, and the run reads no further back than they are kept.
//
// status.json says "running" before the first read, so a run the platform kills (time, CPU, memory) leaves ok: false.
// A run fails (no report, status ok: false with the cause, console.error, and the invocation throws) when the known
// devices are missing or unreadable, no index row is read, any listed record is missing or unreadable, or more records
// would be downloaded than FETCH_CAP (it then stores the digests of the oldest days it had time for first). Never a partial report: exit 2 of the local script, in cloud form.
import { addDays, buildReport, dayOf, daysFrom } from '../../../scripts/retune-core.mjs';

const HEX = /^[a-f0-9]{32}$/;
export const FIRST_DAY = '2026-11-15'; // the local script's default --since
// Linked records are deleted at 180 days (human-framework privacy page). Digests go two days earlier, since a run comes
// only every second day; the run reads the last KEEP_DAYS days.
export const KEEP_DAYS = 178;
export const DIGEST_AFTER = 3;
// Records downloaded one by one in a run: at about 17 a second this is about 12 minutes, inside the 15-minute limit.
// Digests keep a normal run near three days of records; a first run, or one after digests were lost, may need more.
export const FETCH_CAP = 12000;
export const PREFIX = 'private/retune/';
const CONCURRENCY = 6;
const DIGEST_VERSION = 1;
const digestKey = day => `${PREFIX}days/${day}.json.gz`;

async function bytes(obj) {
  const buf = new Uint8Array(await obj.arrayBuffer());
  if (buf[0] !== 0x1f || buf[1] !== 0x8b) return buf;
  return new Uint8Array(await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}
const text = async obj => new TextDecoder().decode(await bytes(obj));
const gzip = async s => new Uint8Array(await new Response(new Blob([s]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());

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
export async function runRetune({ bucket, now = Date.now(), days = 14, frozenSource, log = console, cap = FETCH_CAP }) {
  const t0 = Date.now(), to = dayOf(now);
  const oldest = addDays(to, -(KEEP_DAYS - 1)), since = oldest > FIRST_DAY ? oldest : FIRST_DAY;
  const finished = addDays(to, -DIGEST_AFTER); // days up to and including this one get a digest
  const status = { ok: false, state: 'running', to, since, days, startedAt: new Date(now).toISOString() };
  const putStatus = () => bucket.put(`${PREFIX}status.json`, JSON.stringify(status, null, 2), { httpMetadata: { contentType: 'application/json' } });
  try {
    await putStatus();
    const kd = await bucket.get(`${PREFIX}known-devices.json`);
    if (!kd) throw new Error(`${PREFIX}known-devices.json is missing: without it the owner's devices would count as new players`);
    let known;
    try { known = new Set(JSON.parse(await text(kd)).devices); } catch { throw new Error(`${PREFIX}known-devices.json is not {"devices": [...]}`); }
    if (![...known].every(s => typeof s === 'string')) throw new Error(`${PREFIX}known-devices.json is not {"devices": [...]}`);

    // { frozen: {...}, from: 'where it was read' }; the source says where in status.json, not in the report.
    const fz = await frozenSource();
    const frozen = fz.frozen ?? {};
    status.frozenFrom = fz.from;

    // Day by day, oldest first: a digest if there is one, else the index; a day without either had no records (the local
    // script skips it the same way).
    const plan = [];
    let rows = 0, digestsRead = 0, indexes = 0;
    for (const day of daysFrom(since, to)) {
      if (day <= finished) {
        const d = await bucket.get(digestKey(day));
        if (d) {
          try {
            const j = JSON.parse(await text(d));
            if (j.v === DIGEST_VERSION && Array.isArray(j.records) && Number.isInteger(j.rows)) { plan.push({ day, records: j.records }); rows += j.rows; digestsRead++; continue; }
          } catch {}
        }
      }
      const obj = await bucket.get(`private/linked-index/${day}.json`);
      if (!obj) continue;
      indexes++;
      let list;
      try { list = JSON.parse(await text(obj)).records ?? []; } catch { throw new Error(`the index for ${day} is not JSON`); }
      rows += list.length;
      plan.push({ day, rows: list.length, wanted: list.filter(r => HEX.test(r.id) && HEX.test(r.player)) });
    }
    if (!rows) throw new Error(`no index rows read for ${since} to ${to}`);
    // More to download than one run has time for (a first run, or digests lost): download finished days, oldest first,
    // up to the cap, store their digests, and fail; the next run starts where this one stopped.
    const need = plan.reduce((n, p) => n + (p.wanted?.length ?? 0), 0);
    if (need > cap) {
      let n = 0;
      for (const p of plan) if (p.wanted) { if (p.day > finished || n + p.wanted.length > cap) p.skip = true; else n += p.wanted.length; }
    }
    const toFetch = plan.flatMap(p => (p.skip ? [] : p.wanted ?? []));
    let failed = 0;
    const got = await pool(toFetch, CONCURRENCY, async row => {
      try {
        const obj = await bucket.get(row.key ?? `linked/${row.player}/${row.id}.json.gz`);
        if (!obj) { failed++; return null; }
        return slim(JSON.parse(await text(obj)));
      } catch { failed++; return null; }
    });
    if (failed) throw new Error(`${failed} of ${toFetch.length} record(s) could not be read: no report, the numbers would be partial`);
    let at = 0, digestsWritten = 0;
    for (const p of plan) {
      if (!p.wanted || p.skip) continue;
      p.records = got.slice(at, at + p.wanted.length); at += p.wanted.length;
      if (p.day <= finished) {
        await bucket.put(digestKey(p.day), await gzip(JSON.stringify({ v: DIGEST_VERSION, day: p.day, rows: p.rows, records: p.records })), { httpMetadata: { contentType: 'application/json' } });
        digestsWritten++;
      }
    }
    if (need > cap) throw new Error(`${need} records to download, more than the ${cap} one run has time for: ${digestsWritten} day digest(s) stored, the next run continues (docs/retune.md, "Cloud run")`);
    const records = plan.flatMap(p => p.records);
    const built = buildReport({ records, to, days, since, rows, fetched: toFetch.length, known, frozen, all: true });
    const key = `${PREFIX}reports/${to}.md`;
    await bucket.put(key, built.text, { httpMetadata: { contentType: 'text/markdown; charset=utf-8' } });
    // Digests leave before the records they copy reach 180 days; reports (counts only) follow the records' 180 days.
    // Ten days of each, by key, so a few missed runs leave nothing behind.
    const expired = Array.from({ length: 10 }, (_, i) => [digestKey(addDays(to, -(KEEP_DAYS + i))), `${PREFIX}reports/${addDays(to, -(180 + i))}.md`]).flat();
    await bucket.delete(expired);
    Object.assign(status, { ok: true, state: 'done', report: key, rows, records: records.length, downloaded: toFetch.length, indexes, digestsRead, digestsWritten,
      games: built.games, enough: built.enough, knownDevices: known.size, frozen: Object.keys(frozen).length, ms: Date.now() - t0 });
    log.log(JSON.stringify({ retune: 'ok', to, rows, downloaded: toFetch.length, digestsRead, digestsWritten, games: built.games, enough: built.enough, ms: status.ms }));
    await putStatus();
    return status;
  } catch (err) {
    Object.assign(status, { state: 'failed', error: String(err?.message ?? err), ms: Date.now() - t0 });
    log.error(new Error(`retune run failed for ${to}: ${status.error}`));
    try { await putStatus(); } catch {}
    throw err;
  }
}

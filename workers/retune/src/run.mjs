// One cloud retune run: read the lab's private index and records from R2 (bucket hf-lab), build the same report as
// `node scripts/retune-report.mjs --all --days=14`, and write it to R2 under private/retune/. It only writes a report;
// it never changes a game. The procedure that reads the report is docs/retune.md.
//
// R2 keys it reads:  private/linked-index/<day>.json         (one per receipt day, written by the human-framework Worker)
//                    linked/<player>/<id>.json.gz             (each run the index lists without a runSource)
//                    private/retune/known-devices.json        (private, uploaded by hand; never in the repository)
//                    private/retune/days/<day>.json.gz        (its own digest of a finished day, below)
// R2 keys it writes: private/retune/reports/<day>.md          (the report, counts only)
//                    private/retune/status.json               (the run: running, ok or failed; counts, no ids)
//                    private/retune/days/<day>.json.gz
//                    private/retune/agg-status.json, private/retune/agg-dry/v1/...  (weekly aggregates, dry run)
//                    stats/v1/...                             (the same, only with AGG_LONG_TERM "on"; see runAggregate)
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
import { ALGO, K, README, SCHEMA, SETTLE_DAYS, aggregate, keyOf, periods, validate } from '../../../scripts/agg-core.mjs';

const HEX = /^[a-f0-9]{32}$/;
export const FIRST_DAY = '2026-11-15'; // the local script's default --since
// Linked records are deleted at 180 days (human-framework privacy page). Digests go two days earlier, since a run comes
// only every second day; the run reads the last KEEP_DAYS days.
export const KEEP_DAYS = 178;
export const DIGEST_AFTER = 3;
// Records downloaded one by one in a run. A Worker has six connections at a time, and the rate depends on where the cron
// lands: about 17 a second on 2026-12-08, about 11 (Seoul, 0.5 s a read) on 2026-12-15. At 11 this is about 12 minutes,
// inside the 15-minute limit. Digests keep a normal run near three days of runs; a first run, or one after digests were
// lost, may need more.
export const FETCH_CAP = 8000;
// A slower run stops downloading here, so it can store digests and write its own failure before the platform ends it.
export const FETCH_MS = 13 * 60e3;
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
  return { id: r.id, game: r.game, kind: r.kind, player: r.player, session: r.session, runSource: r.runSource, known: r.known, at: r.at };
}

// What slim() would return for a record whose body the report never uses, taken from its index row: every record that is
// not a run, and every run with a runSource (the model leaves those out). Null for a record that must be downloaded.
export const fromIndex = row => (row.kind && (row.kind !== 'run' || row.runSource)
  ? { id: row.id, game: row.game, kind: row.kind, player: row.player, session: row.session, runSource: row.runSource, known: row.known, at: row.at } : null);

// The known-devices list (signatures of the owner's and testers' devices). Like everything under private/ it is deleted
// 180 days after it was last uploaded; it is never kept longer. So the run warns (status and console.error, which
// Cloudflare Issues picks up) from KNOWN_WARN_DAYS on, and fails with the re-upload command once it is gone.
export const KNOWN_WARN_DAYS = 150;
const KNOWN_PUT = 'npx wrangler r2 object put hf-lab/private/retune/known-devices.json --file ~/lab-mine/retune/known-devices.json --content-type application/json --remote';
export async function readKnown(bucket, status, log, now) {
  const kd = await bucket.get(`${PREFIX}known-devices.json`);
  if (!kd) throw new Error(`${PREFIX}known-devices.json is missing: without it the owner's devices would count as new players. Objects under private/ are deleted 180 days after upload, so it has probably expired. Upload it again: ${KNOWN_PUT}`);
  let known;
  try { known = new Set(JSON.parse(await text(kd)).devices); } catch { throw new Error(`${PREFIX}known-devices.json is not {"devices": [...]}`); }
  if (![...known].every(s => typeof s === 'string')) throw new Error(`${PREFIX}known-devices.json is not {"devices": [...]}`);
  const up = kd.uploaded instanceof Date ? kd.uploaded.getTime() : null;
  if (up !== null) {
    const age = Math.floor((now - up) / 864e5);
    status.knownDevicesExpire = dayOf(up + 180 * 864e5);
    if (age >= KNOWN_WARN_DAYS) {
      status.warning = `known-devices.json is ${age} days old and is deleted at 180 days (${status.knownDevicesExpire}): upload it again (${KNOWN_PUT})`;
      log.error(new Error(`retune: ${status.warning}`));
    }
  }
  return known;
}

// Every record since `since` (the later of FIRST_DAY and KEEP_DAYS back), in receipt order: from digests for finished
// days, else the day's index and records. Stores the digests of finished days it had to download. Throws on a partial
// read or past the download cap (after storing the oldest digests it had time for).
export async function loadRecords({ bucket, to, cap = FETCH_CAP, budgetMs = FETCH_MS }) {
  const deadline = Date.now() + budgetMs;
  const oldest = addDays(to, -(KEEP_DAYS - 1)), since = oldest > FIRST_DAY ? oldest : FIRST_DAY;
  const finished = addDays(to, -DIGEST_AFTER); // days up to and including this one get a digest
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
          if (j.v === DIGEST_VERSION && Array.isArray(j.records) && Number.isInteger(j.rows)) { plan.push({ day, rows: j.rows, records: j.records }); rows += j.rows; digestsRead++; continue; }
        } catch {}
      }
    }
    const obj = await bucket.get(`private/linked-index/${day}.json`);
    if (!obj) continue;
    indexes++;
    let list;
    try { list = JSON.parse(await text(obj)).records ?? []; } catch { throw new Error(`the index for ${day} is not JSON`); }
    rows += list.length;
    const listed = list.filter(r => HEX.test(r.id) && HEX.test(r.player)), known = listed.map(fromIndex);
    plan.push({ day, rows: list.length, known, wanted: listed.filter((_, i) => !known[i]) });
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
  let failed = 0, late = 0;
  const got = await pool(toFetch, CONCURRENCY, async row => {
    if (Date.now() >= deadline) { late++; return undefined; }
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
    const read = got.slice(at, at + p.wanted.length); at += p.wanted.length;
    if (read.includes(undefined)) continue; // out of time: no digest of a partly read day
    let i = 0;
    p.records = p.known.map(k => k ?? read[i++]); // index order
    if (p.day <= finished) {
      await bucket.put(digestKey(p.day), await gzip(JSON.stringify({ v: DIGEST_VERSION, day: p.day, rows: p.rows, records: p.records })), { httpMetadata: { contentType: 'application/json' } });
      digestsWritten++;
    }
  }
  if (late) throw new Error(`out of time after ${Math.round(budgetMs / 60e3)} minutes with ${late} of ${toFetch.length} record(s) left: ${digestsWritten} day digest(s) stored, no report (docs/retune.md, "Cloud run")`);
  if (need > cap) throw new Error(`${need} records to download, more than the ${cap} one run has time for: ${digestsWritten} day digest(s) stored, the next run continues (docs/retune.md, "Cloud run")`);
  return { records: plan.flatMap(p => p.records), rows, rowsByDay: new Map(plan.map(p => [p.day, p.rows])), since, finished, downloaded: toFetch.length, indexes, digestsRead, digestsWritten };
}

// bucket: an R2 binding (get, put, delete). frozenSource: async () => ({ frozen, sampleFrom, from }), the two
// maps of docs/retune-frozen.json and where they were read.
export async function runRetune({ bucket, now = Date.now(), days = 14, frozenSource, log = console, cap = FETCH_CAP, budgetMs = FETCH_MS }) {
  const t0 = Date.now(), to = dayOf(now);
  const oldest = addDays(to, -(KEEP_DAYS - 1)), since = oldest > FIRST_DAY ? oldest : FIRST_DAY;
  const status = { ok: false, state: 'running', to, since, days, startedAt: new Date(now).toISOString() };
  const putStatus = () => bucket.put(`${PREFIX}status.json`, JSON.stringify(status, null, 2), { httpMetadata: { contentType: 'application/json' } });
  try {
    await putStatus();
    const known = await readKnown(bucket, status, log, now);

    // { frozen: {...}, from: 'where it was read' }; the source says where in status.json, not in the report.
    const fz = await frozenSource();
    const frozen = fz.frozen ?? {}, sampleFrom = fz.sampleFrom ?? {};
    status.frozenFrom = fz.from;

    const { records, rows, downloaded, indexes, digestsRead, digestsWritten } = await loadRecords({ bucket, to, cap, budgetMs });
    const built = buildReport({ records, to, days, since, rows, fetched: downloaded, known, frozen, sampleFrom, all: true });
    const key = `${PREFIX}reports/${to}.md`;
    await bucket.put(key, built.text, { httpMetadata: { contentType: 'text/markdown; charset=utf-8' } });
    // Digests leave before the records they copy reach 180 days; reports (counts only) follow the records' 180 days.
    // Ten days of each, by key, so a few missed runs leave nothing behind.
    const expired = Array.from({ length: 10 }, (_, i) => [digestKey(addDays(to, -(KEEP_DAYS + i))), `${PREFIX}reports/${addDays(to, -(180 + i))}.md`]).flat();
    await bucket.delete(expired);
    Object.assign(status, { ok: true, state: 'done', report: key, rows, records: records.length, downloaded, indexes, digestsRead, digestsWritten,
      games: built.games, enough: built.enough, knownDevices: known.size, frozen: Object.keys(frozen).length, ms: Date.now() - t0 });
    log.log(JSON.stringify({ retune: 'ok', to, rows, downloaded, digestsRead, digestsWritten, games: built.games, enough: built.enough, ms: status.ms }));
    await putStatus();
    return status;
  } catch (err) {
    Object.assign(status, { state: 'failed', error: String(err?.message ?? err), ms: Date.now() - t0 });
    log.error(new Error(`retune run failed for ${to}: ${status.error}`));
    try { await putStatus(); } catch {}
    throw err;
  }
}

// ---- aggregates (docs/retune.md, "Aggregates") -------------------------------------------------------------------
// Weekly: de-identified statistics per game and period (scripts/agg-core.mjs), from the same records the report reads.
// Where they go depends on one switch, the Worker variable AGG_LONG_TERM:
//   anything but "on" (the default): a dry run under private/retune/agg-dry/v1/, which expires at 180 days like the rest
//     of private/, so the output can be checked before anything is kept longer;
//   "on": stats/v1/, a prefix with no expiry rule. Only after the privacy page says so (the owner's approval).
// A period is written when it has ended (all its days finished), and rewritten only from at least as many index rows,
// read with the same history start, while it is in its settle window or the code's ALGO went up. A period whose raw
// days have expired is never overwritten: its history start has moved, so the rule refuses it.
// Must match wrangler.jsonc triggers.crons (scripts/agg.test.mjs checks).
export const AGG_CRON = '47 10 * * TUE';
export const AGG_PREFIX = { on: 'stats/v1/', dry: `${PREFIX}agg-dry/v1/` };
export function shouldWrite(old, doc, last) {
  if (!old) return 'new';
  if (old.historyFrom !== doc.source.historyFrom) return null; // raw history has moved on: keep what was written
  if (doc.source.rows < old.rows) return null; // never with fewer rows
  if (doc.source.rows > old.rows) return 'more rows';
  if (doc.algo > (old.algo ?? 0)) return 'new algo';
  // Same rows, fewer browsers: one of them has since been marked as a known visitor (env.known).
  if (doc.total.browsers < (old.browsers ?? 0)) return 'known visitors';
  if (doc.to >= addDays(last, -SETTLE_DAYS) && doc.source.observedUntil > (old.observedUntil ?? '')) return 'settling';
  return null;
}
export async function runAggregate({ bucket, now = Date.now(), mode = 'dry', log = console, cap = FETCH_CAP, k = K }) {
  const t0 = Date.now(), to = dayOf(now), prefix = mode === 'on' ? AGG_PREFIX.on : AGG_PREFIX.dry;
  const status = { ok: false, state: 'running', to, mode: mode === 'on' ? 'on' : 'dry', prefix, k, startedAt: new Date(now).toISOString() };
  const putStatus = () => bucket.put(`${PREFIX}agg-status.json`, JSON.stringify(status, null, 2), { httpMetadata: { contentType: 'application/json' } });
  try {
    await putStatus();
    const known = await readKnown(bucket, status, log, now);
    const { records, rows, rowsByDay, since, finished, downloaded, digestsRead, digestsWritten } = await loadRecords({ bucket, to, cap });
    const { docs, left } = aggregate({ records, known, since, last: finished, k, rowsByDay });
    for (const d of docs) validate(d); // fail closed: nothing is written if one field is outside the schema
    const idxObj = await bucket.get(`${prefix}index.json`);
    let index = { schema: SCHEMA, written: {} };
    if (idxObj) { try { index = JSON.parse(await text(idxObj)); } catch { throw new Error(`${prefix}index.json is not JSON: fix or remove it before writing`); } }
    let written = 0, kept = 0;
    for (const d of docs) {
      const key = keyOf(prefix, d), why = shouldWrite(index.written[key], d, finished);
      if (!why) { kept++; continue; }
      await bucket.put(key, JSON.stringify(d), { httpMetadata: { contentType: 'application/json' } });
      index.written[key] = { rows: d.source.rows, historyFrom: d.source.historyFrom, observedUntil: d.source.observedUntil, algo: d.algo, browsers: d.total.browsers };
      written++;
    }
    // A stored period that this run no longer builds: browsers in it turned out to be known visitors (env.known), so it is
    // now under k or empty. Removed, or it would count them for good. Only when this run read the same history and no fewer
    // rows, so a period whose raw records have expired is never touched.
    const built = new Set(docs.map(d => keyOf(prefix, d))), gone = [];
    const rowsOf = new Map(periods(since, finished).map(p => [`${p.kind}/${p.id}`, daysFrom(p.from, p.to).reduce((a, d) => a + (rowsByDay.get(d) ?? 0), 0)]));
    for (const [key, old] of Object.entries(index.written)) {
      const now = rowsOf.get(key.slice(prefix.length, -'.json'.length).split('/').slice(1).join('/'));
      if (!built.has(key) && old.historyFrom === since && now !== undefined && now >= old.rows) gone.push(key);
    }
    if (gone.length) await bucket.delete(gone);
    for (const key of gone) delete index.written[key];
    index.schema = SCHEMA; index.k = k; index.algo = ALGO;
    await bucket.put(`${prefix}index.json`, JSON.stringify(index, null, 1), { httpMetadata: { contentType: 'application/json' } });
    await bucket.put(`${prefix}README.md`, README, { httpMetadata: { contentType: 'text/markdown; charset=utf-8' } });
    Object.assign(status, { ok: true, state: 'done', since, last: finished, rows, records: records.length, downloaded, digestsRead, digestsWritten,
      periods: docs.length, written, kept, removed: gone.length, suppressed: left.length, ms: Date.now() - t0 });
    log.log(JSON.stringify({ aggregates: 'ok', mode: status.mode, to, rows, periods: docs.length, written, kept, removed: gone.length, suppressed: left.length, ms: status.ms }));
    await putStatus();
    return status;
  } catch (err) {
    Object.assign(status, { state: 'failed', error: String(err?.message ?? err), ms: Date.now() - t0 });
    log.error(new Error(`aggregate run failed for ${to}: ${status.error}`));
    try { await putStatus(); } catch {}
    throw err;
  }
}

// The cloud retune Worker (workers/retune) and the local script (scripts/retune-report.mjs) print the same report from
// the same records, and the Worker writes no report on a partial read or without the known-devices list.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { FETCH_CAP, runRetune, slim } from '../workers/retune/src/run.mjs';

const SCRIPT = fileURLToPath(new URL('./retune-report.mjs', import.meta.url));
const FROZEN = JSON.parse(readFileSync(new URL('../docs/retune-frozen.json', import.meta.url), 'utf8'));
const hex = n => n.toString(16).padStart(32, '0');
const DAYMS = 864e5, NOW = Date.parse('2026-12-08T09:23:00Z');
let next = 1;
function run(p, s, t, game, { w = 390, h = 844, dpr = 3, start = { night: 1 }, outcome = 'dawn', runSource, trace = [], events = [] } = {}) {
  return { id: hex(next++), player: hex(p), session: hex(1000 + s), runId: hex(next++), game, kind: 'run', at: t, ...(runSource ? { runSource } : {}),
    data: { format: 'kit-lab/1', started: t, ended: t + 40000, outcome, start, summary: start, events, trace, env: { device: 'phone', w, h, dpr, touch: true } } };
}
// Three weeks of play in two games: new players on many devices, a known device, an agent run, saves, a between-runs
// record with a setting, a carried save, and one id that shares a tab session with another.
function fixture() {
  const out = [];
  for (let i = 0; i < 26; i++) {
    const t = NOW - (20 - (i % 20)) * DAYMS + i * 3600e3, game = i % 3 ? 'lantern' : 'sling';
    out.push(run(i + 1, i + 1, t, game, { w: 360 + (i % 7) * 10, trace: [[200, 'd', 10, 10, 't', 'b'], [900, 'b', 'Start'], [1500, 'p', 'Help']], start: i === 5 ? { night: 3 } : { night: 1 } }));
    if (i % 4 === 0) out.push(run(i + 1, i + 1, t + 60000, game, { outcome: 'dark' }));
    if (i % 5 === 0) out.push({ id: hex(next++), player: hex(i + 1), session: hex(1000 + i + 1), game, kind: 'save', at: t, data: { text: 'x'.repeat(500) } });
  }
  out.push(run(90, 90, NOW - 2 * DAYMS, 'lantern', { w: 414, h: 774, dpr: 2.5 })); // a known device
  out.push(run(91, 91, NOW - 3 * DAYMS, 'lantern', { runSource: 'agent' }));
  out.push({ id: hex(next++), player: hex(92), session: hex(1000 + 3), game: 'lantern', kind: 'events', at: NOW - DAYMS, data: {} }); // second id in session 3
  const b = run(4, 4, NOW - 4 * DAYMS, 'lantern', { outcome: 'between-runs', events: [{ type: 'setting', t: 0, data: { id: 'look', value: 'ink', def: 'paper' } }] });
  out.push(b);
  return out.sort((a, c) => a.at - c.at);
}
const dayOf = ms => new Date(ms).toISOString().slice(0, 10);
const byDay = records => { const m = new Map(); for (const r of records) { const d = dayOf(r.at); if (!m.has(d)) m.set(d, []); m.get(d).push(r); } return m; };
const indexRow = r => ({ id: r.id, player: r.player, session: r.session, runId: r.runId, game: r.game, kind: r.kind, at: r.at, build: {}, key: `linked/${r.player}/${r.id}.json.gz` });

function fakeBucket(records, { known = { devices: ['phone|414x774|2.5'] }, drop = null } = {}) {
  const store = new Map();
  for (const [day, list] of byDay(records)) store.set(`private/linked-index/${day}.json`, Buffer.from(JSON.stringify({ v: 1, records: list.map(indexRow) })));
  for (const r of records) if (r.id !== drop) store.set(`linked/${r.player}/${r.id}.json.gz`, gzipSync(JSON.stringify(r)));
  if (known) store.set('private/retune/known-devices.json', Buffer.from(JSON.stringify(known)));
  const ops = { get: 0, put: 0, delete: 0 }, states = [];
  return { store, ops, states,
    async get(k) { ops.get++; const v = store.get(k); return v ? { arrayBuffer: async () => v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength) } : null; },
    async put(k, v) { ops.put++; store.set(k, Buffer.from(v)); if (k.endsWith('status.json')) states.push(JSON.parse(v).state); return {}; },
    async delete(ks) { ops.delete++; for (const k of [].concat(ks)) store.delete(k); } };
}
const quiet = { log() {}, error() {} };
const frozenSource = async () => ({ frozen: FROZEN.frozen, from: 'test' });
// The header's "N downloaded now" differs by design: the local script counts only what it had not cached.
const body = s => s.replace(/, \d+ downloaded now\./, ', N downloaded now.');

test('the Worker and the local script print the same report from the same records', async () => {
  const records = fixture();
  const bucket = fakeBucket(records);
  const status = await runRetune({ bucket, now: NOW, frozenSource, log: quiet });
  assert.equal(status.ok, true);
  const cloud = bucket.store.get('private/retune/reports/2026-12-08.md').toString();

  const dir = mkdtempSync(join(tmpdir(), 'retune-cloud-'));
  try {
    mkdirSync(join(dir, 'cache'));
    for (const [day, list] of byDay(records)) writeFileSync(join(dir, 'cache', `index-${day}.json`), JSON.stringify({ v: 1, records: list.map(indexRow) }));
    for (const r of records) writeFileSync(join(dir, 'cache', `${r.id}.json`), JSON.stringify(r));
    writeFileSync(join(dir, 'known-devices.json'), JSON.stringify({ devices: ['phone|414x774|2.5'] }));
    const local = spawnSync(process.execPath, [SCRIPT, '--all', '--days=14', '--to=2026-12-08', '--offline', `--cache=${dir}`], { encoding: 'utf8' });
    assert.equal(local.status, 0, local.stderr);
    assert.equal(body(cloud), body(local.stdout.replace(/\n$/, '')));
  } finally { rmSync(dir, { recursive: true, force: true }); }
  // The fixture reaches the parts that matter: two games, a known device left out, a FROZEN banner.
  assert.match(cloud, /## lantern/);
  assert.match(cloud, /## sling/);
  assert.match(cloud, /1 more on known team devices left out/);
  assert.match(cloud, /FROZEN since 2026-12-07/);
  // Bounded, and no list: 24 days since 2026-11-15; days up to 2026-12-05 are finished and get a digest.
  const days = 24, finishedDays = 21, withRecords = [...byDay(records).keys()];
  const digested = withRecords.filter(d => d <= '2026-12-05').length;
  assert.equal(bucket.ops.get, 1 + finishedDays + days + records.length); // known devices, digest misses, indexes, records
  assert.equal(bucket.ops.put, 1 + digested + 1 + 1); // status running, digests, report, status done
  assert.equal(bucket.ops.delete, 1);

  // A second run reads the digests instead of those days' records and prints the same report.
  bucket.store.delete('private/retune/reports/2026-12-08.md');
  const before = { ...bucket.ops };
  const again = await runRetune({ bucket, now: NOW, frozenSource, log: quiet });
  assert.equal(again.digestsRead, digested);
  const recent = records.filter(r => dayOf(r.at) > '2026-12-05').length;
  assert.equal(again.downloaded, recent);
  assert.equal(bucket.ops.get - before.get, 1 + finishedDays + (finishedDays - digested) + (days - finishedDays) + recent);
  assert.equal(body(bucket.store.get('private/retune/reports/2026-12-08.md').toString()), body(cloud));
});

test('without the known-devices list the Worker writes no report and fails', async () => {
  const bucket = fakeBucket(fixture(), { known: null });
  await assert.rejects(runRetune({ bucket, now: NOW, frozenSource, log: quiet }), /known-devices\.json is missing/);
  assert.equal([...bucket.store.keys()].some(k => k.startsWith('private/retune/reports/')), false);
  assert.equal(JSON.parse(bucket.store.get('private/retune/status.json')).ok, false);
  // The first write says "running", so a run the platform kills before its catch still leaves ok: false.
  assert.deepEqual(bucket.states, ['running', 'failed']);
});

test('digests are deleted before the records they copy reach 180 days, and never read past that', async () => {
  const records = fixture();
  const bucket = fakeBucket(records);
  const later = Date.parse('2027-06-01T09:23:00Z'); // 2026-12-05 is 178 days back
  bucket.store.set('private/retune/days/2026-12-05.json.gz', gzipSync(JSON.stringify({ v: 1, day: '2026-12-05', rows: 0, records: [] })));
  bucket.store.set('private/retune/days/2026-12-06.json.gz', gzipSync(JSON.stringify({ v: 1, day: '2026-12-06', rows: 0, records: [] })));
  bucket.store.set('private/linked-index/2027-05-30.json', Buffer.from(JSON.stringify({ v: 1, records: [indexRow(records[0])] })));
  const status = await runRetune({ bucket, now: later, frozenSource, log: quiet });
  assert.equal(status.since, '2026-12-06');
  assert.equal(bucket.store.has('private/retune/days/2026-12-05.json.gz'), false);
  assert.equal(bucket.store.has('private/retune/days/2026-12-06.json.gz'), true);
});

test('one unreadable record means no report: the numbers would be partial', async () => {
  const records = fixture();
  const bucket = fakeBucket(records, { drop: records[7].id });
  await assert.rejects(runRetune({ bucket, now: NOW, frozenSource, log: quiet }), /1 of \d+ record\(s\) could not be read/);
  assert.equal([...bucket.store.keys()].some(k => k.startsWith('private/retune/reports/')), false);
  const status = JSON.parse(bucket.store.get('private/retune/status.json'));
  assert.equal(status.ok, false);
  assert.doesNotMatch(JSON.stringify(status), /[a-f0-9]{32}/); // no ids in the status
});

test('slim keeps kit-lab run bodies and drops every other body', () => {
  const r = run(1, 1, NOW, 'lantern');
  assert.equal(slim(r), r);
  assert.deepEqual(slim({ id: 'a', game: 'g', kind: 'save', player: 'p', session: 's', data: { text: 'big' } }), { id: 'a', game: 'g', kind: 'save', player: 'p', session: 's', runSource: undefined });
});

test('over the download cap a run stores the oldest digests it had time for, fails, and the next run finishes', async () => {
  const records = fixture();
  const bucket = fakeBucket(records);
  const want = await runRetune({ bucket: fakeBucket(records), now: NOW, frozenSource, log: quiet });
  // Cap at 10 downloads: the first run stores some old days and fails; later runs continue from the digests.
  const run = () => runRetune({ bucket, now: NOW, frozenSource, log: quiet, cap: 10 });
  await assert.rejects(run(), /more than the 10 one run has time for: [1-9]\d* day digest/);
  assert.equal([...bucket.store.keys()].some(k => k.startsWith('private/retune/reports/')), false);
  let ok = null;
  for (let i = 0; i < 10 && !ok; i++) ok = await run().catch(() => null);
  assert.ok(ok, 'a later run finished');
  assert.equal(ok.rows, want.rows);
  assert.ok(FETCH_CAP >= 10000);
});

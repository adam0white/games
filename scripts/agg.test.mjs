// The long-term aggregates (scripts/agg-core.mjs, docs/retune.md "Aggregates"): the retune report's numbers that need no
// id can be rebuilt from them alone; small groups are suppressed without a way back by subtraction; no id, free text or
// other field outside the schema can reach them; and the Worker job writes each period once, never with less data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { K, OTHER, aggregate, binOf, isoWeek, month, quantileBin, validate } from './agg-core.mjs';
import { summarize } from './agg-report.mjs';
import { model, windowStats } from './retune-core.mjs';
import { AGG_PREFIX, runAggregate, shouldWrite } from '../workers/retune/src/run.mjs';

const hex = n => n.toString(16).padStart(32, '0');
const DAYMS = 864e5, MON = Date.parse('2026-11-16T00:00:00Z'); // Monday of 2026-W47
let next = 1;
function run(p, s, t, game, { w = 390, dpr = 3, night = 1, outcome = 'dawn', len = 40000, first = 300, build = '1.2.0', src, runSource, events = [] } = {}) {
  const trace = [[-900, 'd', 5, 5, 't', 'b'], [first, 'd', 10, 10, 't', 'g'], [first + 700, 'k', 'Space'], [first + 1900, 'd', 12, 12, 't', 'g'], [first + 2500, 'b', 'Start'], [5000, 'fps', 1000 / 50, 30, 40, 60]];
  return { id: hex(next++), player: hex(p), session: hex(5000 + s), runId: hex(next++), game, kind: 'run', at: t, build: { a: build }, ...(runSource ? { runSource } : {}),
    data: { format: 'kit-lab/1', started: t, ended: t + len, outcome, start: { night }, summary: { night }, events, trace,
      env: { device: 'phone', w, h: 844, dpr, touch: true, ...(src ? { src } : {}) } } };
}
// Three weeks (2026-W47 to W49) of two games: 42 browsers on distinct phones, two builds, one channel, retries, a carried
// save, a player who comes back after eight days, a known device, an agent run and an end question with typed text.
function fixture() {
  next = 1;
  const out = [];
  for (let i = 0; i < 42; i++) {
    const game = i % 3 ? 'lantern' : 'sling', t = MON + (i % 21) * DAYMS + (i % 5) * 3600e3, o = { w: 320 + i * 3, first: 200 + i * 137, build: i % 2 ? '1.2.0' : '1.3.0', src: i % 4 ? undefined : 'hn' };
    out.push(run(i + 1, i + 1, t, game, { ...o, night: i === 5 ? 3 : i % 9 === 3 ? null : 1, outcome: ['dawn', 'dark', null, 'quit'][i % 4], len: 5000 + i * 9000 }));
    if (i % 3 === 1) out.push(run(i + 1, i + 1, t + 120000, game, { ...o, night: 2, outcome: 'dark', len: 70000 }));
    if (i % 7 === 2) out.push(run(i + 1, 100 + i, t + 8 * DAYMS, game, { ...o, outcome: 'dawn' })); // came back
    if (i % 5 === 0) out.push({ id: hex(next++), player: hex(i + 1), session: hex(5000 + i + 1), game, kind: 'save', at: t, data: { text: 'x'.repeat(50) } });
  }
  out.push(run(90, 90, MON + 9 * DAYMS, 'lantern', { w: 414, dpr: 2.5 })); // a known device
  out.push(run(91, 91, MON + 9 * DAYMS, 'lantern', { runSource: 'agent' }));
  const ask = run(4, 4, MON + 3 * DAYMS + 60000, 'lantern', { outcome: 'between-runs', events: [{ type: 'ask', t: 0, data: { q: 'almostStop', a: 'my name is Sam and I quit', skipped: false, after: 'dawn', lang: 'en' } }] });
  out.push(ask);
  return out.sort((a, b) => a.at - b.at);
}
const KNOWN = new Set(['phone|414x844|2.5']);
// The retune report's numbers on the population the aggregates count: known devices and agent runs out before anything.
const retuneStats = (records, game, from, to) => windowStats(model(records.filter(r => r.player !== hex(90))).get(game), from, to);
const sortMap = pairs => Object.fromEntries([...pairs].sort((a, b) => String(a[0]).localeCompare(String(b[0]))));

test('ISO weeks and months', () => {
  assert.deepEqual(isoWeek('2026-11-16'), { kind: 'week', id: '2026-W47', from: '2026-11-16', to: '2026-11-22' });
  assert.equal(isoWeek('2026-12-06').id, '2026-W49');
  assert.equal(isoWeek('2027-01-01').id, '2026-W53'); // a Friday: still the last week of 2026
  assert.equal(isoWeek('2027-01-04').id, '2027-W01');
  assert.deepEqual(month('2026-02-11'), { kind: 'month', id: '2026-02', from: '2026-02-01', to: '2026-02-28' });
});

test('sufficiency: the retune numbers that need no id are rebuilt from week aggregates alone', () => {
  const records = fixture();
  const { docs } = aggregate({ records, known: KNOWN, since: '2026-11-15', last: '2026-12-06', k: 1 });
  for (const game of ['lantern', 'sling']) {
    // A 14-day retune window that is exactly two ISO weeks, W48 and W49.
    const from = Date.parse('2026-11-23T00:00:00Z'), to = Date.parse('2026-12-07T00:00:00Z');
    const want = retuneStats(records, game, from, to);
    const got = summarize(docs.filter(d => d.game === game && d.kind === 'week' && ['2026-W48', '2026-W49'].includes(d.period)));
    assert.equal(got.weeks, 2);
    for (const k of ['runs', 'sessions', 'first', 'fresh', 'freshOneRun']) assert.equal(got[k], want[k], `${game} ${k}`);
    assert.deepEqual(sortMap(Object.entries(got.endAt)), sortMap(want.ends.at), `${game} where fresh first sessions end`);
    assert.deepEqual(sortMap(Object.entries(got.endLength)), sortMap(want.ends.long), `${game} first-session length`);
    assert.deepEqual(sortMap(Object.entries(got.outcomesReached)), sortMap(want.outcomesReached), `${game} outcomes reached`);
    assert.deepEqual(got.confusion, want.confusion, `${game} signs of confusion`);
    // Medians come back as the bin that holds them.
    assert.equal(quantileBin('firstInput', got.hist.firstInput, 0.5), binOf('firstInput', want.firstInput), `${game} first input`);
    assert.equal(quantileBin('inputGap', got.hist.inputGap, 0.5), binOf('inputGap', want.inputGap), `${game} input gap`);
    assert.ok(want.runs > 5 && want.fresh > 3, 'the fixture reaches the numbers');
  }
  // The month holds the distinct counts that weeks cannot add: browsers in November for lantern.
  const nov = docs.find(d => d.game === 'lantern' && d.kind === 'month' && d.period === '2026-11');
  const wantNov = retuneStats(records, 'lantern', Date.parse('2026-11-01T00:00:00Z'), Date.parse('2026-12-01T00:00:00Z'));
  assert.equal(nov.total.browsers, wantNov.browsers);
  assert.equal(nov.total.devices, wantNov.devices);
  // Came back: the fixture has players returning eight days later.
  assert.ok(docs.some(d => d.kind === 'week' && d.total.freshDetail.returned.after7d > 0));
  // A month holds distinct counts only: nothing that adds up over weeks.
  assert.deepEqual(Object.keys(nov.total).sort(), ['browsers', 'devices']);
  assert.equal(nov.cells, undefined);
});

test('suppression: cells under k merge into "(other)", which is never left under k', () => {
  next = 1;
  const t = Date.parse('2026-11-24T10:00:00Z'), recs = [];
  const add = (n, build, src, base) => { for (let i = 0; i < n; i++) recs.push(run(base + i, base + i, t + i * 60000, 'lantern', { w: 300 + base + i, build, src })); };
  add(7, '1.0.0', 'hn', 100); add(5, '1.1.0', undefined, 200); add(2, '1.2.0', undefined, 300);
  const { docs } = aggregate({ records: recs, since: '2026-11-15', last: '2026-11-30', k: 5 });
  const week = docs.find(d => d.kind === 'week');
  // 1.2.0 (2) is under k; alone it could be read off the total, so the smallest published cell (1.1.0, 5) joins it.
  assert.deepEqual(week.cells.map(c => [c.build, c.browsers]), [['1.0.0', 7], [OTHER, 7]]);
  for (const c of week.cells) assert.ok(Math.min(c.browsers, c.devices) >= 5);
  assert.equal(week.cells.reduce((a, c) => a + c.runs, 0), week.total.runs);

  // A period whose total is under k is not written at all.
  const small = aggregate({ records: recs.filter(r => r.build.a === '1.2.0'), since: '2026-11-15', last: '2026-11-30', k: 5 });
  assert.equal(small.docs.length, 0);
  assert.ok(small.left.length >= 1);
  // Several ids on one phone are one device: below k however many ids it made.
  const onePhone = Array.from({ length: 8 }, (_, i) => run(400 + i, 400 + i, t + i * 60000, 'lantern', { w: 390 }));
  assert.equal(aggregate({ records: onePhone, since: '2026-11-15', last: '2026-11-30', k: 5 }).docs.length, 0);
  assert.equal(K, 3);
  // The default k: three browsers on three phones are kept, two are not, and three ids on one phone are not.
  const three = Array.from({ length: 3 }, (_, i) => run(500 + i, 500 + i, t + i * 60000, 'lantern', { w: 500 + i }));
  assert.ok(aggregate({ records: three, since: '2026-11-15', last: '2026-11-30' }).docs.some(d => d.kind === 'week'));
  assert.equal(aggregate({ records: three.slice(0, 2), since: '2026-11-15', last: '2026-11-30' }).docs.length, 0);
  assert.equal(aggregate({ records: onePhone.slice(0, 3), since: '2026-11-15', last: '2026-11-30' }).docs.length, 0);
});

test('no id, free text or field outside the schema reaches an aggregate', () => {
  const records = fixture();
  const ID = hex(77), FREE = 'my name is Sam';
  // Ids and text pushed into every string a record can carry into an aggregate.
  records.push(run(77, 77, MON + 15 * DAYMS, 'lantern', { outcome: ID, build: ID.slice(0, 20), src: 'abc', night: 1,
    events: [{ type: 'setting', t: 0, data: { id: ID, value: FREE, def: 'paper' } }, { type: 'ask', t: 1, data: { q: ID, a: FREE, after: ID } }] }));
  records.at(-1).data.start = { mode: ID, night: 1 };
  // Typed-looking text in fields that are otherwise valid: a real setting name, an outcome, a mode, an end-question moment.
  records.push(run(78, 78, MON + 15 * DAYMS, 'lantern', { outcome: FREE, night: 1,
    events: [{ type: 'setting', t: 0, data: { id: 'nickname', value: FREE, def: 'none' } }, { type: 'ask', t: 1, data: { q: 'almostStop', a: FREE, after: FREE } }] }));
  records.at(-1).data.start = { mode: FREE, night: 2 };
  const { docs } = aggregate({ records, known: KNOWN, since: '2026-11-15', last: '2026-12-06', k: 1 });
  assert.ok(docs.length > 4);
  const all = JSON.stringify(docs);
  for (const r of records) for (const id of [r.player, r.session, r.runId, r.id]) assert.ok(!all.includes(id), 'no record id');
  assert.ok(!all.includes(FREE) && !all.includes('Sam'), 'no typed text');
  assert.doesNotMatch(all, /[a-f0-9]{12,}/, 'nothing id-shaped');
  assert.doesNotMatch(all, /\d{10,}/, 'no millisecond times');
  assert.match(all, /"answered":1/, 'the end question is counted');
  for (const d of docs) validate(d);

  // The schema is an allowlist: a field it does not name fails, wherever it is.
  const d = structuredClone(docs.find(x => x.game === 'lantern' && x.kind === 'week' && x.total.freshDetail));
  validate(d);
  const bad = [
    x => { x.player = ID; }, x => { x.total.session = 'a'; }, x => { x.cells[0].runIds = []; },
    x => { x.total.hist.runLength['<3s'] = 1; }, x => { x.total.outcomes[ID] = 1; }, x => { x.total.freshDetail.endAt['x'.repeat(60)] = 1; }, x => { x.total.outcomes[FREE] = 1; },
    x => { x.cells[0].freshDetail = null; }, x => { x.total.freshDetail.returned.who = 1; }, x => { x.total.browsers = undefined; },
    x => { x.source.at = 1765000000000; }, x => { x.total.runs = 1.5; }, x => { x.total.settings.look = { browsers: 1, offDefault: 0, def: 'a', picks: {}, value: FREE }; },
  ];
  for (const f of bad) { const x = structuredClone(d); f(x); assert.throws(() => validate(x), /aggregate schema/); }
});

function fakeBucket(records, { known = { devices: [...KNOWN] }, uploaded = new Date('2026-12-08T00:00:00Z') } = {}) {
  const store = new Map(), dayOf = ms => new Date(ms).toISOString().slice(0, 10), days = new Map();
  for (const r of records) { const d = dayOf(r.at); if (!days.has(d)) days.set(d, []); days.get(d).push(r); }
  for (const [day, list] of days) store.set(`private/linked-index/${day}.json`, Buffer.from(JSON.stringify({ v: 1, records: list.map(r => ({ id: r.id, player: r.player, key: `linked/${r.player}/${r.id}.json.gz` })) })));
  for (const r of records) store.set(`linked/${r.player}/${r.id}.json.gz`, gzipSync(JSON.stringify(r)));
  if (known) store.set('private/retune/known-devices.json', Buffer.from(JSON.stringify(known)));
  const puts = [];
  return { store, puts,
    async get(k) { const v = store.get(k); return v ? { uploaded, arrayBuffer: async () => v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength) } : null; },
    async put(k, v) { puts.push(k); store.set(k, Buffer.from(v)); return {}; },
    async delete(ks) { for (const k of [].concat(ks)) store.delete(k); } };
}
const quiet = { log() {}, error() {} }, NOW = Date.parse('2026-12-09T10:47:00Z');

test('the Worker job: dry by default, each period written once, never overwritten with less', async () => {
  const records = fixture();
  const bucket = fakeBucket(records);
  const s1 = await runAggregate({ bucket, now: NOW, log: quiet, k: 1 });
  assert.equal(s1.ok, true); assert.equal(s1.mode, 'dry');
  const keys = [...bucket.store.keys()];
  assert.ok(keys.some(k => k.startsWith(`${AGG_PREFIX.dry}lantern/week/2026-W49`)));
  assert.ok(!keys.some(k => k.startsWith(AGG_PREFIX.on)), 'nothing outside private/ unless switched on');
  assert.ok(bucket.store.has(`${AGG_PREFIX.dry}README.md`) && bucket.store.has(`${AGG_PREFIX.dry}index.json`));
  // From the bucket alone, the reader rebuilds the same numbers.
  const docs = keys.filter(k => k.startsWith(AGG_PREFIX.dry) && k.includes('/week/') && k.includes('/lantern/')).map(k => JSON.parse(bucket.store.get(k)));
  const want = retuneStats(records, 'lantern', Date.parse('2026-11-16T00:00:00Z'), Date.parse('2026-12-07T00:00:00Z'));
  assert.equal(summarize(docs).runs, want.runs);
  assert.equal(summarize(docs).fresh, want.fresh);

  // Run again the same day: same rows, same week: nothing rewritten.
  bucket.puts.length = 0;
  const s2 = await runAggregate({ bucket, now: NOW, log: quiet, k: 1 });
  assert.equal(s2.written, 0);
  // A week later the settling periods may be rewritten ("came back" can still change); nothing else.
  const s3 = await runAggregate({ bucket, now: NOW + 7 * DAYMS, log: quiet, k: 1 });
  assert.ok(s3.written > 0);

  // Half a year on, the raw history has moved: old periods are kept as they are, never rewritten from less.
  const w47 = `${AGG_PREFIX.dry}lantern/week/2026-W47.json`, before = bucket.store.get(w47).toString();
  bucket.store.set('private/linked-index/2027-05-30.json', Buffer.from(JSON.stringify({ v: 1, records: [] })));
  bucket.store.set('private/linked-index/2027-05-31.json', Buffer.from(JSON.stringify({ v: 1, records: [{ id: records[0].id, player: records[0].player }] })));
  await runAggregate({ bucket, now: Date.parse('2027-06-02T10:47:00Z'), log: quiet, k: 1 }).catch(() => {});
  assert.equal(bucket.store.get(w47).toString(), before);

  // Switched on, the same job writes to the long-term prefix.
  const on = fakeBucket(records);
  await runAggregate({ bucket: on, now: NOW, mode: 'on', log: quiet, k: 1 });
  assert.ok([...on.store.keys()].some(k => k.startsWith(`${AGG_PREFIX.on}lantern/week/`)));
});

test('shouldWrite: more rows or a new algorithm rewrite; fewer rows or moved history never do', () => {
  const doc = (rows, historyFrom = '2026-11-15', observedUntil = '2026-W50', to = '2026-12-06', algo = 1, browsers = 5) => ({ algo, to, source: { rows, historyFrom, observedUntil }, total: { browsers } });
  const old = { rows: 10, historyFrom: '2026-11-15', observedUntil: '2026-W49', algo: 1 };
  // Long settled (2027-03): only a browser marked as a known visitor since then rewrites it.
  const settled = { ...old, browsers: 5 };
  assert.equal(shouldWrite(settled, doc(10), '2027-03-01'), null);
  assert.equal(shouldWrite(settled, doc(10, undefined, undefined, undefined, 1, 4), '2027-03-01'), 'known visitors');
  assert.equal(shouldWrite(settled, doc(10, '2026-12-01', undefined, undefined, 1, 4), '2027-03-01'), null);
  assert.equal(shouldWrite(null, doc(1), '2026-12-09'), 'new');
  assert.equal(shouldWrite(old, doc(9), '2026-12-09'), null);
  assert.equal(shouldWrite(old, doc(20, '2026-11-20'), '2026-12-09'), null);
  assert.equal(shouldWrite(old, doc(11), '2026-12-09'), 'more rows');
  assert.equal(shouldWrite(old, doc(10, undefined, undefined, undefined, 2), '2026-12-09'), 'new algo');
  assert.equal(shouldWrite(old, doc(10), '2026-12-09'), 'settling');
  assert.equal(shouldWrite(old, doc(10), '2027-03-01'), null); // past the settle window: frozen
});

test('known devices: a loud warning before they expire, and a failure that says how to fix it', async () => {
  const errors = [];
  const old = fakeBucket(fixture(), { uploaded: new Date(NOW - 160 * DAYMS) });
  const s = await runAggregate({ bucket: old, now: NOW, log: { log() {}, error: e => errors.push(String(e)) }, k: 1 });
  assert.match(s.warning, /160 days old .* upload it again/);
  assert.ok(errors.some(e => /known-devices\.json is 160 days old/.test(e)));
  const gone = fakeBucket(fixture(), { known: null });
  await assert.rejects(runAggregate({ bucket: gone, now: NOW, log: quiet }), /probably expired\. Upload it again: npx wrangler r2 object put/);
  assert.ok(![...gone.store.keys()].some(k => k.includes('agg-dry/v1/lantern')));
});

test('the aggregate cron is wired and keeping is on (the owner approved the privacy wording, 2026-12-08)', () => {
  const cfg = readFileSync(new URL('../workers/retune/wrangler.jsonc', import.meta.url), 'utf8');
  const src = readFileSync(new URL('../workers/retune/src/run.mjs', import.meta.url), 'utf8');
  const cron = /AGG_CRON = '([^']+)'/.exec(src)[1];
  assert.ok(cfg.includes(`"${cron}"`), 'AGG_CRON is a configured trigger');
  assert.doesNotMatch(cron, /^\d+ 0 /, 'not at midnight UTC');
  assert.ok(!cfg.includes(`"${cron}"]`) || cfg.includes('"23 9 */2 * *"'), 'the retune cron stays');
  assert.match(cfg, /"AGG_LONG_TERM": "on"/);
});

test('subgroup details: fresh first sessions, settings and end-question answers appear only in the total, at k or more', () => {
  next = 1;
  const t = Date.parse('2026-11-24T10:00:00Z'), recs = [];
  // Eight browsers on eight phones; only two are fresh first sessions (the rest carry a save: night 3).
  for (let i = 0; i < 8; i++) recs.push(run(600 + i, 600 + i, t + i * 60000, 'lantern', { w: 300 + i, night: i < 2 ? 1 : 3,
    events: i < 3 ? [{ type: 'setting', t: 0, data: { id: 'look', value: 'ink', def: 'paper' } }] : [] }));
  const { docs } = aggregate({ records: recs, since: '2026-11-15', last: '2026-11-30', k: 5 });
  const week = docs.find(d => d.kind === 'week');
  assert.equal(week.total.fresh, 2);
  assert.equal(week.total.freshDetail, null, 'two fresh first sessions: no detail about them');
  assert.deepEqual(week.total.settings, {}, 'three browsers changed a setting: under k');
  for (const c of week.cells) assert.equal(c.freshDetail, undefined);
  validate(week);
  const lower = aggregate({ records: recs, since: '2026-11-15', last: '2026-11-30', k: 2 }).docs.find(d => d.kind === 'week');
  assert.ok(lower.total.freshDetail && lower.total.settings.look.browsers === 3);
});

test('a browser marked as a known visitor is in no aggregate, earlier play included', () => {
  const base = [1, 2, 3, 4].map(p => run(p, p, MON + p * 3600e3, 'lantern', { w: 380 + p }));
  const later = run(4, 40, MON + 10 * 3600e3, 'lantern', { w: 384 }); later.data.env.known = true;
  const total = records => aggregate({ records, since: '2026-11-15', last: '2026-12-06', k: 1 }).docs.find(d => d.kind === 'week').total;
  assert.equal(total(base).browsers, 4);
  assert.equal(total([...base, later]).browsers, 3); assert.equal(total([...base, later]).runs, 3);
});

test('a stored period that a known visitor brings under k is removed; one whose raw history has moved is kept', async () => {
  const base = [1, 2, 3].map(p => run(p, p, MON + p * 3600e3, 'lantern', { w: 380 + p }));
  const later = run(3, 40, NOW - DAYMS, 'lantern', { w: 383 }); later.data.env.known = true;
  const week = `${AGG_PREFIX.on}lantern/week/`, weeks = b => [...b.store.keys()].filter(k => k.startsWith(week));
  const before = fakeBucket(base);
  await runAggregate({ bucket: before, now: NOW, mode: 'on', log: quiet, k: 3 });
  assert.equal(weeks(before).length, 1);
  const after = moved => {
    const b = fakeBucket([...base, later]);
    for (const [k, v] of before.store) if (k.startsWith(AGG_PREFIX.on)) b.store.set(k, v);
    if (moved) { const k = `${AGG_PREFIX.on}index.json`, i = JSON.parse(b.store.get(k)); for (const w of Object.values(i.written)) w.historyFrom = '2026-11-01'; b.store.set(k, Buffer.from(JSON.stringify(i))); }
    return b;
  };
  const b = after(false), s = await runAggregate({ bucket: b, now: NOW, mode: 'on', log: quiet, k: 3 });
  assert.ok(s.removed >= 1); assert.equal(weeks(b).length, 0);
  assert.ok(!Object.keys(JSON.parse(b.store.get(`${AGG_PREFIX.on}index.json`)).written).some(k => k.startsWith(week)), 'and from the index');
  const m = after(true), t = await runAggregate({ bucket: m, now: NOW, mode: 'on', log: quiet, k: 3 });
  assert.equal(t.removed, 0); assert.equal(weeks(m).length, 1);
});

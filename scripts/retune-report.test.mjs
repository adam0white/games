import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { model, storyStats, windowStats, sampleVerdict, signature, stageOf, rageTaps, bucket, buildReport, RULE } from './retune-report.mjs';

const SCRIPT = fileURLToPath(new URL('./retune-report.mjs', import.meta.url));
const hex = n => n.toString(16).padStart(32, '0');
let next = 1;
// One run record (one-record shape) for player p in session s, started at t, on a screen w x h.
function rec(p, s, t, { w = 390, h = 844, outcome = 'dawn', start = { night: 1 }, summary = { night: 1 }, trace = [], events = [], env = {} } = {}) {
  return { id: hex(next++), player: hex(p), session: hex(1000 + s), runId: hex(next++), game: 'lantern', kind: 'run', at: t,
    data: { format: 'kit-lab/1', started: t, ended: t + 30000, outcome, start, summary, events, trace, env: { device: 'phone', w, h, dpr: 3, ...env } } };
}
const DAYMS = 864e5, T0 = Date.parse('2026-12-01T00:00:00Z');

test('one heavy device under many ids is not enough data, however many first sessions it makes', () => {
  // Twelve ids, twelve sessions, one phone: the churn case of 2026-12-01.
  const records = Array.from({ length: 12 }, (_, i) => rec(i + 1, i + 1, T0 + i * 3600e3));
  const st = windowStats(model(records).get('lantern'), T0, T0 + DAYMS);
  assert.equal(st.fresh, 12);
  assert.equal(st.freshDevices, 1);
  assert.equal(st.sample.enough, false);
  assert.match(st.sample.why.join(' '), /1 distinct device/);
});

test('ten fresh first sessions on five devices, two each, is enough', () => {
  const records = Array.from({ length: 10 }, (_, i) => rec(i + 1, i + 1, T0 + i * 3600e3, { w: 360 + Math.floor(i / 2) * 10 }));
  const st = windowStats(model(records).get('lantern'), T0, T0 + DAYMS);
  assert.equal(st.fresh, 10); assert.equal(st.freshDevices, 5);
  assert.equal(st.sample.enough, true);
});

test('the sample adds up past the window, and starts again at the day a game has in sampleFrom', () => {
  // One first session every third day, ten in all on five devices: no 14-day window holds more than five.
  const records = Array.from({ length: 10 }, (_, i) => rec(i + 1, i + 1, T0 + i * 3 * DAYMS, { w: 360 + Math.floor(i / 2) * 10 }));
  const opts = { records, to: '2026-12-28', days: 14, since: '2026-11-15', rows: 10, fetched: 0, all: true };
  const whole = buildReport(opts);
  assert.equal(whole.enough, 1);
  assert.match(whole.text, /Play: 5 \(was 5\) runs/); // the window
  assert.match(whole.text, /\n10 from 5 device\(s\), one device holds 20%/); // the whole sample
  assert.match(whole.text, /By week starting: 2026-11-30 ×2, /);
  const later = buildReport({ ...opts, to: '2027-01-31' });
  assert.equal(later.enough, 1, 'a game with enough sample is listed even when nobody played it in the window');
  const again = buildReport({ ...opts, sampleFrom: { lantern: { since: '2026-12-04', why: 'PR 1' } } });
  assert.equal(again.enough, 0);
  assert.match(again.text, /Sample 2026-12-04 to 2026-12-28\./);
  assert.match(again.text, /9 fresh first session\(s\), need 10/);
});

test('a device over the share cap blocks tuning even with enough devices', () => {
  assert.equal(sampleVerdict({ fresh: 10, devices: 6, topShare: 0.5 }).enough, false);
  assert.equal(sampleVerdict({ fresh: 10, devices: 5, topShare: RULE.MAX_SHARE }).enough, true);
  assert.equal(sampleVerdict({ fresh: 9, devices: 9, topShare: 0.11 }).enough, false);
});

test('a browser seen before the window, a carried save, and a switched id are not fresh first sessions', () => {
  const records = [
    rec(1, 1, T0 - 2 * DAYMS), rec(1, 2, T0 + 1000),                      // returning browser
    rec(2, 3, T0 + 2000, { start: { night: 4 }, summary: { night: 4 } }),   // carried save
    rec(3, 4, T0 + 3000, { env: { idFrom: 'switch' } }),                    // recording switched back on
    rec(4, 5, T0 + 4000), rec(5, 5, T0 + 5000),                             // two ids in one tab: one browser
  ];
  const st = windowStats(model(records).get('lantern'), T0, T0 + DAYMS);
  assert.equal(st.first, 2);  // carried save and the merged pair
  assert.equal(st.fresh, 1);
  assert.equal(st.browsers, 4);
});

test('runs without env and emulated phones each count as one device, never many', () => {
  const records = Array.from({ length: 12 }, (_, i) => rec(i + 1, i + 1, T0 + i * 3600e3, i < 6 ? { env: undefined } : { w: 390, h: 844 + i, env: { dpr: 1, touch: true } }));
  for (const r of records.slice(0, 6)) delete r.data.env;
  const st = windowStats(model(records).get('lantern'), T0, T0 + DAYMS);
  assert.equal(st.freshDevices, 2); assert.equal(st.sample.enough, false);
});

test('first sessions on a known team device are left out of the sample', () => {
  const records = Array.from({ length: 10 }, (_, i) => rec(i + 1, i + 1, T0 + i * 3600e3, { w: 360 + Math.floor(i / 2) * 10 }));
  const st = windowStats(model(records).get('lantern'), T0, T0 + DAYMS, { known: new Set(['phone|360x844|3']) });
  assert.equal(st.fresh, 8); assert.equal(st.knownLeft, 2); assert.equal(st.sample.enough, false);
});

test('a browser that signed in to the notes page is known for all its play, under any id it shared a tab with', () => {
  const records = Array.from({ length: 10 }, (_, i) => rec(i + 1, i + 1, T0 + i * 3600e3, { w: 360 + Math.floor(i / 2) * 10 }));
  records.push(rec(1, 50, T0 + 11 * 3600e3, { env: { known: true } }));                                // marked only in a later run
  records.push(rec(2, 51, T0 + 12 * 3600e3), rec(60, 51, T0 + 12.5 * 3600e3, { env: { known: true } })); // marked under a second id
  const g = model(records).get('lantern'), st = windowStats(g, T0, T0 + DAYMS);
  assert.equal(st.fresh, 8); assert.equal(st.knownLeft, 2); assert.equal(st.sample.enough, false);
  assert.equal(st.knownBrowsers, 2); assert.equal(st.knownRuns, 5); assert.equal(st.runs, 13);
  assert.ok(g.runs.filter(r => r.known).length < g.runs.length, 'unmarked browsers stay unmarked');
});

test('story games: sessions and browsers from the envelope, known visitors counted; a mark there also marks kit play', () => {
  const story = (p, sess, extra = {}) => ({ id: String(p * 100 + sess).padStart(32, '0'), player: String(p).padStart(32, '0'), session: String(sess).padStart(32, '0'), runId: '1'.padStart(32, '0'), game: 'glance', kind: 'save', at: T0 + 1000, data: {}, ...extra });
  const records = [rec(1, 1, T0), rec(2, 2, T0 + 3600e3, { w: 400 }), story(1, 10, { known: true }), story(1, 11), story(3, 12), story(4, 13, { runSource: 'agent' }), story(5, 14, { at: T0 - DAYMS })];
  const M = model(records), st = windowStats(M.get('lantern'), T0, T0 + DAYMS);
  assert.deepEqual(storyStats(records, M, T0, T0 + DAYMS), [['glance', 3, 2, 1]]);
  assert.equal(st.knownBrowsers, 1); assert.equal(st.fresh, 1); assert.equal(st.knownLeft, 1);
});

test('agent rows are left out', () => {
  const r = rec(1, 1, T0); r.runSource = 'agent';
  assert.equal(model([r]).size, 0);
});

test('helpers: signature ignores orientation, stage, buckets, piled-up taps', () => {
  assert.equal(signature({ device: 'phone', w: 844, h: 390, dpr: 3 }), signature({ device: 'phone', w: 390, h: 844, dpr: 3 }));
  assert.equal(signature(null), 'unknown');
  assert.equal(signature({ device: 'phone', w: 390, h: 844, dpr: 1, touch: true }), 'emulated');
  assert.equal(stageOf({ data: { start: { mode: 'night' }, summary: { night: 2 } } }), 'night 2');
  assert.equal(stageOf({ data: { start: { how: 'fresh', level: 3 }, summary: { level: 5 } } }), 'level 5');
  assert.equal(stageOf({ data: { start: null, summary: null } }), '-');
  assert.equal(bucket(10e3), 'under 30 s'); assert.equal(bucket(60e3), '30 s to 2 min');
  assert.equal(rageTaps([[0, 'd', 100, 100, 't', 'b'], [300, 'd', 110, 100, 't', 'b'], [600, 'd', 105, 95, 't', 'b'], [5000, 'd', 100, 100, 't', 'b']]), 1);
  assert.equal(rageTaps([[0, 'd', 100, 100], [300, 'd', 400, 100], [600, 'd', 700, 95]]), 0);
  assert.equal(rageTaps([[0, 'd', 100, 100, 't', 'c'], [300, 'd', 110, 100, 't', 'c'], [600, 'd', 105, 95, 't', 'c']]), 0);
});

test('report: drop-off, first action and confusion come from the first sessions and the window', () => {
  const records = [
    rec(1, 1, T0, { outcome: 'bank', trace: [[-5000, 'b', 'Play'], [1200, 'd', 500, 500], [1500, 'd', 500, 520], [9000, 'b', 'How to play']], events: [{ t: 2000, type: 'catch' }] }),
    rec(2, 2, T0 + 1000, { outcome: 'quit', trace: [[800, 'k', 'ArrowLeft']] }),
  ];
  records[1].data.ended = records[1].data.started + 4000;
  const st = windowStats(model(records).get('lantern'), T0, T0 + DAYMS);
  assert.deepEqual(Object.fromEntries(st.ends.at), { 'night 1, bank': 1, 'night 1, quit': 1 });
  assert.equal(st.firstInput, 1200);
  assert.equal(st.confusion.helpSess, 1);
  assert.equal(st.confusion.quickQuits, 1);
  assert.equal(st.menuFloor, 5000);
});

test('the command exits 2, not "not enough data", when Wrangler is signed out or every fetch fails', () => {
  const dir = mkdtempSync(join(tmpdir(), 'retune-'));
  try {
    const out = spawnSync(process.execPath, [SCRIPT, '--game=lantern', `--cache=${dir}`, `--hf=${dir}`, '--since=2026-12-01', '--to=2026-12-02'],
      { env: { ...process.env, LAB_WRANGLER: 'false' }, encoding: 'utf8' });
    assert.equal(out.status, 2); assert.doesNotMatch(out.stdout, /not enough data/i);
    const fake = join(dir, 'fake.mjs');
    writeFileSync(fake, "if (process.argv[2] === 'whoami') { console.log('You are logged in'); } else process.exit(1);\n");
    const out2 = spawnSync(process.execPath, [SCRIPT, '--game=lantern', `--cache=${dir}`, `--hf=${dir}`, '--since=2026-12-01', '--to=2026-12-02'],
      { env: { ...process.env, LAB_WRANGLER: `${process.execPath} ${fake}` }, encoding: 'utf8' });
    assert.equal(out2.status, 2); assert.doesNotMatch(out2.stdout, /not enough data/i);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

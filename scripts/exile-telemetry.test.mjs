import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../experiments/exile/telemetry.mjs', import.meta.url));
const at = Date.UTC(2026, 11, 27);
const event = (type, data = {}) => ({ type, data });
const setting = (name, from, to) => event('setting', { name, from, to });
const record = (runId, version, data, extra = {}) => ({
  kind: 'run', game: 'exile', runId, at, player: 'abcdef123456', build: { a: version }, ...extra,
  data: { format: 'kit-lab/1', started: at, ended: at + 60000, outcome: 'left', events: [], ...data },
});

function report(records, ...args) {
  const dir = mkdtempSync(join(tmpdir(), 'exile-report-'));
  try {
    mkdirSync(join(dir, 'linked'));
    const html = join(dir, 'report.html'), csv = join(dir, 'report.csv');
    writeFileSync(join(dir, 'linked', 'test-exile-records.json'), JSON.stringify(records));
    const text = execFileSync(process.execPath, [cli, dir, '--html=' + html, '--csv=' + csv, ...args], { encoding: 'utf8' });
    const sheet = readFileSync(csv, 'utf8'), page = readFileSync(html, 'utf8');
    // The synthetic cells in these tests contain no commas or newlines.
    const [header, ...lines] = sheet.trim().split('\n'), keys = header.split(',');
    const rows = lines.map(line => Object.fromEntries(line.split(',').map((cell, i) => [keys[i], JSON.parse(cell)])));
    return { text, page, rows, all: [text, page, sheet].join('\n') };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('Exile CLI joins a split journey once, keeps Convoy’s map and limits Alder fields', () => {
  const start = { mode: 'party', difficulty: 'road', camera: 'follow', look: 'river', learning: 'tree', touch: 'auto', name: 'SECRET' };
  const summary = { level: 4, days: 7, places: 9, generation: 2, charters: 3, trades: 8, wins: 1, works: 6, crafts: 12, note: 'SECRET' };
  const first = record('journey', '1.0.0', { part: 0, outcome: null, events: [event('action', { kind: 'SECRET' })] }, { player: 'SECRET-account' });
  const last = record('journey', '1.0.0', { part: 1, final: true, parts: 2, start, summary,
    events: [event('milestone', { outcome: 'charter' }), setting('learning', 'tree', 'list'), event('error', { msg: 'SECRET' })] },
    { player: 'SECRET-account' });
  const convoy = record('old', '0.6-hf', { start: { build: '0.9.0', touch: true },
    events: [event('snap', { phase: 'Raid', t: 20, path: [2, 5, 8, 9], fps: 40, fpsMin: 25 }), event('raid')] });
  const r = report([last, first, convoy, first]);
  assert.doesNotMatch(r.all, /SECRET|\bperson\b/);
  assert.equal(r.rows.length, 2);
  const journey = r.rows.find(v => v.edition === 'Alder Valley');
  assert.equal(journey.who, 'unattributed');
  assert.equal(journey.actions, 1);
  assert.equal(journey.phase, '');
  for (const k of ['mode', 'camera', 'look', 'learning', 'touch']) assert.equal(journey[k], start[k]);
  for (const k of ['level', 'days', 'places', 'generation', 'charters', 'trades', 'wins', 'works', 'crafts']) assert.equal(journey[k], summary[k]);
  assert.match(journey.settings, /learning.*tree.*list/);
  const old = r.rows.find(v => v.edition === 'Convoy');
  assert.equal(old.phase, 'Raid');
  assert.equal(old.raid, true);
  assert.equal(old.build, '0.9.0');
  assert.match(r.page, /<polyline/);
  for (const output of [r.text, r.page]) {
    assert.match(output, /Alder Valley/);
    assert.match(output, /Convoy/);
    assert.match(output, /raid began\s+1 \(100%\)/);
    assert.match(output, /learning.*tree.*list/);
  }
});

test('load failures and preference changes survive a day with no runs', () => {
  const between = (...events) => ({ outcome: 'between-runs', events });
  const r = report([
    record('broken', '0.6', between(event('loadFailed'))),
    record('prefs', '1.0.0', between(setting('camera', 'follow', 'eyes'), setting('music', 1, 0), event('SECRET', { what: 'SECRET' }))),
    record('bot', '0.6', between(event('loaded')), { runSource: 'agent' }),
  ]);
  for (const output of [r.text, r.page]) {
    assert.match(output, /0 runs/);
    assert.match(output, /loadFailed\s+1/);
    assert.match(output, /camera.*follow.*eyes/);
    assert.match(output, /music.*1.*0/);
  }
  assert.doesNotMatch(r.all, /SECRET|loaded/);
  assert.ok(r.rows.some(v => v.edition === 'Convoy' && v.event === 'loadFailed'));
  assert.ok(r.rows.some(v => v.edition === 'Alder Valley' && v.setting === 'camera' && v.to === 'eyes'));
});

test('hidden sofar progress stays partial and bot flags apply to whole runs', () => {
  const sofar = { start: { mode: 'solo', camera: 'eyes', look: 'SECRET', difficulty: 'SECRET' },
    events: [event('milestone', { outcome: 'challenge', level: 5, days: 3, trades: 'SECRET' }), setting('SECRET', 'SECRET', 'SECRET')] };
  const inputs = [
    record('open', undefined, { outcome: null, part: 0, sofar }),
    record('agent', '1.0.0', { part: 0, outcome: null }, { runSource: 'agent' }),
    record('agent', '1.0.0', { part: 1, parts: 2, final: true, start: { mode: 'party' } }),
    record('autoplay', undefined, { start: { bot: true, build: '0.4' } }),
  ];
  const r = report(inputs);
  assert.equal(r.rows.length, 1);
  assert.equal(r.rows[0].level, 5);
  assert.equal(r.rows[0].complete, false);
  assert.doesNotMatch(r.all, /SECRET|\bCamp\b|<svg/);
  const included = report(inputs, '--agents');
  assert.equal(included.rows.filter(v => v.who === 'agent').length, 2);
});

test('older exports without build tags retain the right metrics and camera settings', () => {
  const r = report([
    record('village', undefined, { start: { camera: 'eyes', look: 'river', touch: 'off' },
      summary: { generation: 3, days: 9 }, outcome: 'SECRET' }, { player: 'SECRET-account' }),
    record('keep', undefined, { events: [event('snap', { phase: 'Free', t: 30 }), setting('camera', 'mouse', 'fixed')] }),
  ]);
  assert.doesNotMatch(r.all, /SECRET/);
  assert.equal(r.rows.find(v => v.edition === 'Alder Valley').generation, 3);
  const convoy = r.rows.find(v => v.edition === 'Convoy');
  assert.equal(convoy.phase, 'Free');
  assert.match(convoy.settings, /camera.*mouse.*fixed/);
  assert.match(r.text, /camera.*mouse.*fixed/);
});

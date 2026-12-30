#!/usr/bin/env node
// Reads Exile play records from the lab inbox and prints what happened in each run.
//
//   node experiments/exile/telemetry.mjs .exile-records --fetch=7
//
// --fetch=DAYS downloads only Exile's records for the last DAYS days from the lab's private bucket (hf-lab) into the
// folder, with Wrangler and your own Cloudflare login, and keeps them, so a later run downloads only what is new.
// Without --fetch the folder is read as it is; a human-framework `.lab-inbox` (from `npm run lab:inbox`) works too.
// --agents includes bot and agent runs. --csv=FILE writes runs, between-run events and anonymous tutorial totals.
// --html=FILE writes the same tables and a map of Convoy paths and falls.
// See CONVOY.md under "Play records".
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fetchRecords } from '../../scripts/lab-mine.mjs';
import { join } from 'node:path';
import { observePlay, playReport } from '../../scripts/exile-play.mjs';
import { joinRuns } from '../../scripts/lab-join.mjs';
import { rideStages, rideStageKey, workKeys, workReport } from './frontier/signals.js';

const args = process.argv.slice(2), dir = args.find(a => !a.startsWith('--'));
const opt = n => args.find(a => a.startsWith(`--${n}=`))?.slice(n.length + 3);
if (!dir) { console.error('usage: node telemetry.mjs <path to .lab-inbox> [--fetch=DAYS] [--agents] [--csv=FILE] [--html=FILE]'); process.exit(1); }
const agents = args.includes('--agents');

const days = Number(opt('fetch'));
if (opt('fetch') !== undefined && (!Number.isSafeInteger(days) || days < 1)) {
  console.error('Use a positive whole number for --fetch=DAYS.'); process.exit(1);
}
if (days > 0) {
  const raw = join(dir, 'raw'), linked = join(dir, 'linked');
  const now = Date.now(), day = i => new Date(now - i * 864e5).toISOString().slice(0, 10);
  const groups = new Map(), stats = { quiet: true };
  try {
    await fetchRecords({
      from: day(days - 1), to: day(0), hf: join(import.meta.dirname, '../../lab'), cache: raw,
      keep: row => row.game === 'exile', stats,
    });
    if (stats.failed) throw Error();
    // Include earlier parts already here, even if the run crossed midnight.
    for (const file of readdirSync(raw).filter(f => /^[a-f0-9]{32}\.json$/.test(f))) {
      const r = JSON.parse(readFileSync(join(raw, file), 'utf8'));
      if (r.game !== 'exile') continue;
      const key = [r.player, 'exile', r.session, r.runId, r.runSource ?? 'unattributed'].map(encodeURIComponent).join('-');
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(r);
    }
  } catch {
    console.error('Incomplete Exile inbox. Check the Lab connection and cached files, then retry. The previous report is unchanged.');
    process.exit(1);
  }
  mkdirSync(linked, { recursive: true, mode: 0o700 });
  for (const [key, records] of groups) writeFileSync(join(linked, key + '.json'), JSON.stringify(records));
  console.error(`Fetched ${stats.fetched} new records.`);
}

// Keep all copies and numbered parts together before asking the kit to join.
// A hidden part may carry the only start or the only indication of autoplay.
const runs = [], between = [], groups = new Map(), betweenGroups = new Map();
const isAgent = r => r.runSource === 'agent' || r.data.start?.bot === true || r.data.sofar?.start?.bot === true;
let files = []; try { files = readdirSync(join(dir, 'linked')).filter(f => f.includes('-exile-') && f.endsWith('.json')); } catch {}
for (const f of files) {
  let records; try { records = JSON.parse(readFileSync(join(dir, 'linked', f), 'utf8')); } catch { continue; }
  for (const r of Array.isArray(records) ? records : [records]) {
    if (r?.game !== 'exile' || r.kind !== 'run' || r.data?.format !== 'kit-lab/1') continue;
    const destination = r.data.outcome === 'between-runs' ? betweenGroups : groups;
    const key = JSON.stringify([r.player, r.runId]);
    if (!destination.has(key)) destination.set(key, []);
    destination.get(key).push(r);
  }
}
// Each between-run event has its own run ID. Copies of that envelope
// must count once, even when a second copy supplies its agent label.
for (const copies of betweenGroups.values()) {
  const agent = copies.some(isAgent);
  if (agent && !agents) continue;
  between.push(agent ? {...copies[0], runSource: 'agent'} : copies[0]);
}
for (const parts of groups.values()) {
  const agent = parts.some(isAgent);
  if (agent && !agents) continue;
  const [r] = joinRuns(parts);
  // Look at this run only. The active part can predate the last flush.
  r.notes = parts.some(p => p.data.env?.known === true) ? 'known' : '';
  if (agent) r.runSource = 'agent';
  if (!r.build?.a) r.build = parts.find(p => p.build?.a)?.build;
  runs.push(r);
}
runs.sort((a, b) => a.data.started - b.data.started);

const ALDER = 'Alder Valley', CONVOY = 'Convoy';
const counters = ['level', 'days', 'places', 'generation', 'charters', 'trades', 'wins', 'works', 'crafts'];
function edition(r) {
  // kit/lab.js puts its version on every envelope. Some older exports have
  // only the start snapshot, or the events retained when the tab was hidden.
  const { start, summary } = r.data, events = r.data.events ?? [];
  const version = r.build?.a ?? start?.build;
  if (typeof version === 'string' && /^[12]\./.test(version)) return ALDER;
  if (typeof version === 'string' && /^0\./.test(version)) return CONVOY;
  if (start?.mode === 'party' || start?.mode === 'solo' || start?.learning || start?.talkFrame ||
      options.look.includes(start?.look) || options.touch.includes(start?.touch) ||
      summary?.places != null || summary?.charters != null || summary?.generation != null) return ALDER;
  if (summary?.phase != null || events.some(e => e?.type === 'snap')) return CONVOY;
  return events.some(e => ['action', 'milestone', 'setting'].includes(e?.type) ||
    e?.type === 'ride' && rideStageKey(e.data?.stage)) ? ALDER : CONVOY;
}
function common(r) {
  const { started, ended } = r.data;
  const valid = Number.isFinite(started) && Math.abs(started) <= 8.64e15;
  return {
    edition: edition(r), record: 'run', who: isAgent(r) ? 'agent' : 'unattributed', notes: r.notes, _started: valid ? started : 0,
    when: valid ? new Date(started).toISOString().slice(0, 16).replace('T', ' ') : '',
    minutes: valid && Number.isFinite(ended) && ended >= started ? +((ended - started) / 60000).toFixed(1) : '',
  };
}

// The Alder report is an allow-list. Even a damaged record must never copy
// a room code, account, player name, message or private choice into an export.
const toggle = ['0', '1'];
const sharedOptions = {
  talkFrame: ['close', 'medium'], learning: ['tree', 'list'], camera: ['follow', 'high', 'eyes'], look: ['river', 'north', 'ember'],
  display: ['auto', 'map'], mapScale: ['follow', 'high', 'eyes'], quality: ['auto', 'full', 'light', 'high'], packView: ['icons', 'list', 'paid'], motion: ['full', 'reduced'], scale: ['1', '1.18'], touch: ['auto', 'on', 'off'],
  sound: toggle, stereo: toggle, music: toggle, gain: ['.65', '1', '1.55'], invert: toggle, follow: toggle, hints: toggle, warnings: toggle,
  keyboardRun: ['hold', 'toggle'],
};
const options = {
  ...sharedOptions,
  resolution: ['65', '70', '75', '80', '85', '90', '95', '100'], dynamic: toggle, distant: toggle,
};
const convoyOptions = { ...sharedOptions, camera: ['follow', 'mouse', 'fixed'], look: ['a', 'b', 'c', 'd'] };
const allowed = (values, value) => values.includes(value) ? value : '';
const option = (key, value, choices = options) => allowed(choices[key], typeof value === 'number' ? String(value) : value);
function change(data, edition) {
  const key = data?.name;
  const choices = edition === CONVOY ? convoyOptions : options;
  if (typeof key !== 'string' || !Object.hasOwn(choices, key)) return { setting: 'unknown', from: '', to: '' };
  return { setting: key, from: option(key, data.from, choices), to: option(key, data.to, choices) };
}
function runSettings(events, edition) {
  const list = events.filter(e => e?.type === 'setting').map(e => change(e.data, edition));
  return { settings: list.map(c => [c.setting, c.from, '→', c.to].join(' ')).join(' | '), _changes: list };
}
const versionOf = r => {
  const v = r.build?.a ?? r.data.start?.build;
  return typeof v === 'string' && /^[012]\.\d{1,3}(?:\.\d{1,3})?(?:-hf2?)?$/.test(v) ? v : '';
};
const renderers = ['three', 'unity', 'map'];
function alderRun(r) {
  const d = r.data, start = d.start ?? {}, events = d.events ?? [];
  const markers = events.filter(e => e?.type === 'milestone');
  const last = d.summary ?? markers.at(-1)?.data ?? {};
  const done = d.joined.complete && !d.truncated ? workReport(d.summary) : {};
  return {
    ...common(r), build: versionOf(r), mode: allowed(['solo', 'party'], start.mode),
    firstRenderer: allowed(renderers, start.renderer), lastRenderer: allowed(renderers, last.renderer),
    difficulty: allowed(['hearth', 'winter', 'road', 'iron'], start.difficulty),
    outcome: d.outcome == null ? 'unfinished' : allowed(['left', 'charter', 'challenge'], d.outcome) || 'other',
    complete: d.joined.complete, truncated: !!d.truncated,
    ...Object.fromEntries(counters.map(k => [k, Number.isSafeInteger(last[k]) && last[k] >= 0 ? last[k] : ''])),
    ...Object.fromEntries(workKeys.map(k => [k, done[k] ?? ''])),
    ...observePlay(d),
    charterEvents: markers.filter(e => e.data?.outcome === 'charter').length,
    challengeEvents: markers.filter(e => e.data?.outcome === 'challenge').length,
    ...Object.fromEntries(Object.keys(options).map(k => [k, option(k, start[k])])),
    ...runSettings(events, ALDER),
  };
}

const outside = between.flatMap(r => {
  const { edition, when, who, _started } = common(r);
  // Tutorial events appear only in the aggregate table, even in CSV.
  return (r.data.events ?? []).filter(e => e?.type !== 'ride').map(e => {
    const event = allowed(['setting', 'loaded', 'loadFailed', 'pageError', 'error', 'between-dropped'], e?.type) ||
      (edition === CONVOY && typeof e?.type === 'string' ? e.type : 'other');
    return { edition, record: 'between-runs', when, who, _started, build: versionOf(r), outcome: 'between-runs', event,
      _detail: edition === CONVOY ? e?.data?.page ?? e?.data?.what : '',
      ...(event === 'setting' ? change(e.data, edition) : {}) };
  });
});
const journeys = runs.filter(r => edition(r) === ALDER).map(alderRun);

const tutorial = [];
for (const [context, records] of [['title', between], ['in-game', runs]]) {
  const counts = new Map();
  for (const r of records) {
    if (edition(r) !== ALDER) continue;
    const who = isAgent(r) ? 'agent' : 'unattributed';
    for (const event of r.data.events ?? []) {
      const stage = event?.type === 'ride' && rideStageKey(event.data?.stage);
      if (!stage) continue;
      const key = who + '/' + stage;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  for (const who of ['unattributed', 'agent']) {
    for (const stage of rideStages) {
      const events = counts.get(who + '/' + stage);
      if (events) tutorial.push({ edition: ALDER, record: 'tutorial-total', context, who, stage, events });
    }
  }
}

const PHASES = ['Camp', 'Raid', 'Free', 'Judge', 'Won', 'Lost'];
const rows = runs.filter(r => edition(r) === CONVOY).map(r => {
  const d = r.data, ev = d.events ?? [], of = t => ev.filter(e => e.type === t).map(e => e.data ?? {});
  const snaps = of('snap'), last = d.summary ?? snaps.at(-1) ?? {};
  const path = snaps.flatMap(s => s.path ?? []).concat(d.summary?.path ?? []);
  return {
    ...common(r), ...runSettings(ev, CONVOY), complete: d.joined.complete,
    build: d.start?.build ?? versionOf(r), touch: d.start?.touch ? 'touch' : 'keys', outcome: d.outcome ?? 'left',
    gameT: last.t ?? 0, phase: last.phase ?? 'Camp', level: last.level ?? 1, falls: last.falls ?? 0, buildings: last.buildings ?? 0,
    followers: last.followers ?? 0, soldiers: last.soldiers ?? 0, founded: !!last.founded, raid: of('raid').length > 0, raidWon: of('raidWon').length > 0,
    witness: !!last.witness, brotherDown: of('brotherDown').length > 0, crowned: of('crowned').length > 0, season: last.season ?? 0, difficulty: d.start?.difficulty ?? '',
    petitions: of('petition').map(p => p.answer).join(', '), crises: of('crisis').map(c => c.kind).join(' '), swings: last.swings ?? 0, hits: last.hits ?? 0, rolls: last.rolls ?? 0,
    parries: last.parries ?? 0, blocks: last.blocks ?? 0, locks: last.locks ?? 0, potions: last.potions ?? 0, mounts: last.mounts ?? 0, ride: last.ride ?? 0,
    kills: (last.kills ?? []).reduce((a, b) => a + b, 0), dmgOut: last.dmgOut ?? 0, dmgIn: last.dmgIn ?? 0, coins: last.coins ?? 0,
    stats: (last.stats ?? []).join('/'), cam: (last.camTime ?? []).map(Math.round).join('/'),
    fps: snaps.length ? Math.round(snaps.reduce((a, s) => a + (s.fps ?? 0), 0) / snaps.length) : last.fps ?? 0,
    fpsMin: Math.min(...snaps.map(s => s.fpsMin ?? 999), last.fpsMin ?? 999),
    strangers: of('stranger').map(s => s.choice).join(' '), builds: of('build').map(b => b.what).join(', '),
    panels: of('panel').length, errors: of('error').length + of('pageError').length, truncated: !!d.truncated,
    _falls: of('fall'), _path: path, _strangers: of('stranger'), _errors: of('error').concat(of('pageError')), _stat: of('stat'), _ev: ev,
  };
});

const of2 = (r, t) => r._ev.filter(e => e.type === t).map(e => e.data ?? {});
const count = (list, key) => { const m = new Map(); for (const x of list) { const k = key(x); m.set(k, (m.get(k) ?? 0) + 1); } return [...m].sort((a, b) => b[1] - a[1]); };
const table = (head, lines) => {
  const widths = head.map(h => h.length);
  for (const line of lines) line.forEach((cell, i) => { widths[i] = Math.max(widths[i], String(cell).length); });
  return [head, ...lines].map(row => row.map((cell, i) => String(cell).padEnd(widths[i])).join('  ').trimEnd()).join('\n');
};
const pct = (n, of) => of ? `${n} (${Math.round(100 * n / of)}%)` : '0';
const median = xs => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };

const n = rows.length, out = [];
const loaded = outside.filter(e => e.event === 'loaded').length, loadFailed = outside.filter(e => e.event === 'loadFailed').length;
const players = new Set(runs.map(r => r.player).filter(Boolean));
const total = (n, label) => n + ' ' + label + (n === 1 ? '' : 's');
const titleTutorialEvents = tutorial.filter(row => row.context === 'title').reduce((sum, row) => sum + row.events, 0);
out.push(['Exile play records', total(runs.length, 'run'), total(players.size, 'distinct player ID'), total(outside.length + titleTutorialEvents, 'event') + ' outside a run'].join(' · '));
out.push('Missing source labels mean unattributed activity. ' + (agents ? 'Agent runs included.' : 'Agent runs excluded.'));
out.push('In the notes column, known means the browser reported a private Notes marker during that run. It does not identify the player. A blank gives no evidence either way.');
if (loaded || loadFailed) out.push('Recorded page loads · ' + loaded + ' finished · ' + loadFailed + ' failed');
if (!runs.length) out.push('No runs yet. Use --fetch=7 to download records. Agent runs need --agents.');

function changes(title, events) {
  if (!events.length) return;
  out.push('\n' + title);
  out.push(table(['setting', 'from', 'to', 'changes'], count(events, e => [e.setting, e.from, e.to].join('|'))
    .map(([key, times]) => [...key.split('|'), times])));
}

if (journeys.length) {
  out.push('\nAlder Valley · ' + total(journeys.length, 'run'));
  out.push('Times are UTC. Complete means every part arrived. Blanks mean unavailable. Elapsed minutes include hidden tabs. Visible time includes idle time.');
  const columns = [
    ['when', 'who', 'notes', 'build', 'mode', 'difficulty', 'firstRenderer', 'lastRenderer', 'camera', 'look', 'learning', 'touch', 'outcome', 'complete', 'minutes', 'visibleMinutes', 'menuMinutes'],
    [...counters, 'actions', 'visits', 'refused', 'charterEvents', 'challengeEvents', 'errors', 'truncated'],
  ];
  const journeyTable = cols => table(['run', ...cols], journeys.map((r, i) => [i + 1, ...cols.map(k => r[k])]));
  out.push(journeyTable(columns[0]));
  out.push('\nHousehold totals come from the last snapshot. Action and milestone counts cover only this run.');
  out.push(journeyTable(columns[1]));
  if (journeys.some(r => r.harvests !== '')) {
    out.push('\nThis run only. Harvests include catches. Batches count recipes, including gear. Only household crafts include orb fittings. Works count each completed building rank and each Marsh Bell stage. A walk can finish in a later visit.');
    out.push(journeyTable(workKeys));
  }
  out.push(...playReport(journeys, table));
  const starts = journeys.flatMap(r => Object.keys(options).filter(k => r[k]).map(k => k + '|' + r[k]));
  if (starts.length) {
    out.push('\nAlder Valley settings at start');
    out.push(table(['setting', 'value', 'runs'], count(starts, s => s).map(([key, times]) => [...key.split('|'), times])));
  }
  changes('Alder Valley settings during play', journeys.flatMap(r => r._changes));
}
for (const game of [ALDER, CONVOY]) {
  const events = outside.filter(e => e.edition === game);
  if (!events.length) continue;
  out.push('\n' + game + ' · outside a run');
  out.push(table(['event', 'times'], count(events, e => e.event + (e._detail ? ' ' + e._detail : ''))));
  changes(game + ' settings between runs', events.filter(e => e.event === 'setting'));
}
if (tutorial.length) {
  out.push('\nMara’s errand · recorded stage events');
  out.push('Retries can add another occurrence of a stage. Consent and missing records can limit coverage.');
  out.push(table(['context', 'source', 'stage', 'events'], tutorial.map(row => [row.context, row.who, row.stage, row.events])));
}

if (n) {
  out.push('\nConvoy · ' + total(n, 'run'));
  changes('Convoy settings during play', rows.flatMap(r => r._changes));
  out.push('\nHow far runs got');
  const steps = [['started', () => true], ['placed a building', r => r.buildings > 0], ['founded the kingdom', r => r.founded], ['raid began', r => r.raid], ['raid won', r => r.raidWon],
    ['freed the witness', r => r.witness], ['brother beaten', r => r.brotherDown], ['took the crown', r => r.crowned || r.outcome.startsWith('won')], ['reign: season 4', r => r.season >= 4 || r.outcome.startsWith('reign-held')], ['held the kingdom', r => r.outcome.startsWith('reign-held')]];
  out.push(table(['step', 'runs'], steps.map(([name, f]) => [name, pct(rows.filter(f).length, n)])));
  out.push('\nOutcomes'); out.push(table(['outcome', 'runs'], count(rows, r => r.outcome)));
  const left = rows.filter(r => r.outcome === 'left');
  if (left.length) { out.push('\nWhere unfinished runs stopped (last snapshot; a snapshot is sent every 20 s)'); out.push(table(['phase', 'runs', 'median game seconds'], PHASES.filter(p => left.some(r => r.phase === p)).map(p => [p, left.filter(r => r.phase === p).length, median(left.filter(r => r.phase === p).map(r => r.gameT))]))); }
  const falls = rows.flatMap(r => r._falls);
  if (falls.length) { out.push(`\nFalls: ${falls.length}`); out.push(table(['phase', 'nearest enemy', 'falls'], count(falls, f => `${f.phase}|${f.near}`).map(([k, c]) => [...k.split('|'), c]))); }
  const str = rows.flatMap(r => r._strangers);
  if (str.length) { out.push('\nStranger choices'); out.push(table(['choice', 'times'], count(str, s => s.choice))); }
  const pet = rows.flatMap(r => of2(r, 'petition'));
  if (pet.length) { out.push('\nPetitions answered'); out.push(table(['who', 'answer', 'times'], count(pet, p => `${p.who}|${p.answer}`).map(([k, c]) => [...k.split('|'), c]))); }
  const cr = rows.flatMap(r => of2(r, 'crisis'));
  if (cr.length) { out.push('\nCrises'); out.push(table(['kind', 'times'], count(cr, c => c.kind))); }
  const st = rows.flatMap(r => r._stat);
  if (st.length) { out.push('\nStat points spent'); out.push(table(['stat', 'points'], count(st, s => s.stat))); }
  const builds = rows.flatMap(r => r.builds.split(', ').filter(Boolean));
  if (builds.length) { out.push('\nBuildings placed'); out.push(table(['building', 'times'], count(builds, b => b))); }
  const cam = [0, 1, 2].map(i => rows.reduce((a, r) => a + (+r.cam.split('/')[i] || 0), 0)), camAll = cam.reduce((a, b) => a + b, 0);
  if (camAll) out.push(`\nCamera time: follow ${Math.round(100 * cam[0] / camAll)}%, mouse ${Math.round(100 * cam[1] / camAll)}%, fixed ${Math.round(100 * cam[2] / camAll)}%`);
  out.push(`Combat per run (median): ${median(rows.map(r => r.swings))} swings, ${median(rows.map(r => r.hits))} that hit, ${median(rows.map(r => r.rolls))} rolls, ${median(rows.map(r => r.parries))} parries, ${median(rows.map(r => r.blocks))} blocks, ${median(rows.map(r => r.locks))} lock-ons, ${median(rows.map(r => r.mounts))} mounts`);
  out.push(`Frame rate: median ${median(rows.map(r => r.fps))}, lowest ${Math.min(...rows.map(r => r.fpsMin))}`);
  const errs = rows.flatMap(r => r._errors);
  if (errs.length) { out.push('\nErrors'); out.push(table(['message', 'times'], count(errs, e => String(e.msg).slice(0, 90)))); }

  out.push('\nRuns');
  const cols = ['when', 'who', 'notes', 'build', 'difficulty', 'touch', 'outcome', 'season', 'minutes', 'phase', 'level', 'falls', 'buildings', 'followers', 'kills', 'fps', 'strangers'];
  out.push(table(cols, rows.map(r => cols.map(c => r[c]))));
}
console.log(out.join('\n'));

const csv = opt('csv');
if (csv) {
  // Convoy and Alder have different metrics. Include every public column,
  // even when the first record belongs to the other game or has no run.
  const all = [...rows, ...journeys, ...outside].sort((a, b) => a._started - b._started).concat(tutorial);
  const fields = new Set(['edition', 'record', 'when', 'who', 'build', 'outcome']);
  for (const row of all) for (const key of Object.keys(row)) if (!key.startsWith('_')) fields.add(key);
  const pub = [...fields];
  const cell = value => typeof value === 'number' || typeof value === 'boolean' ? String(value) : '"' + String(value ?? '').replaceAll('"', '""') + '"';
  writeFileSync(csv, [pub.join(','), ...all.map(r => pub.map(k => cell(r[k])).join(','))].join('\n') + '\n');
  console.log('\nWrote ' + csv);
}
const html = opt('html');
if (html) {
  // The map: x across, z up the page from the camp (z 0) to the keep (z about 150).
  const X = x => 200 + x * 2.2, Z = z => 520 - z * 2.6, esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  const lines = rows.map(r => { const p = []; for (let i = 0; i + 1 < r._path.length; i += 2) p.push(`${X(r._path[i]).toFixed(0)},${Z(r._path[i + 1]).toFixed(0)}`); return p.length > 1 ? `<polyline points="${p.join(' ')}" fill="none" stroke="${r.who === 'agent' ? '#6aa0d8' : '#d9b24a'}" stroke-opacity=".55" stroke-width="1.5"/>` : ''; }).join('');
  const dots = rows.flatMap(r => r._falls).map(f => `<circle cx="${X(f.x)}" cy="${Z(f.z)}" r="5" fill="#d8504a"><title>fall at ${esc(f.t)} s, ${esc(f.phase)}, near ${esc(f.near)}</title></circle>`).join('');
  const map = rows.length ? `<h2>Convoy paths</h2><p>Each point marks five seconds. Gold marks unattributed runs. Blue marks agents. Red dots mark falls.</p>
<svg width="400" height="600" viewBox="0 0 400 600"><text x="200" y="${Z(0) + 28}" fill="#8a9" text-anchor="middle" font-size="12">camp</text><text x="200" y="${Z(150) - 14}" fill="#8a9" text-anchor="middle" font-size="12">keep</text>${lines}${dots}</svg>` : '';
  writeFileSync(html, `<!doctype html><meta charset="utf-8"><title>Exile play records</title><style>body{font:14px/1.45 system-ui,sans-serif;background:#0e1418;color:#e8e4d8;margin:24px}pre{overflow:auto}svg{background:#172026;border-radius:8px}</style>
<h1>Exile play records</h1>${map}
<pre>${esc(out.join('\n'))}</pre>`);
  console.log(`Wrote ${html}`);
}

#!/usr/bin/env node
// Retune report: what the lab records say about how new players get on in one game, in one window of days, beside the
// window before it. The procedure that reads it is docs/retune.md; each pass is logged in docs/retune-log.md.
//
//   node scripts/retune-report.mjs --game=lantern                 the last 14 UTC days against the 14 before
//   node scripts/retune-report.mjs --all                          every game with play in the window, plus a drop-off table
//   options: --days=N        window length in days (default 14)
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
import { fetchRecords, freshStart, silentPresses } from './lab-mine.mjs';
import { joinRuns } from './lab-join.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DAY = /^\d{4}-\d{2}-\d{2}$/, HEX = /^[a-f0-9]{32}$/;

// ---- the minimum sample ------------------------------------------------------------------------------------------
// Tune nothing unless the window holds at least MIN_FIRST fresh first sessions from at least MIN_DEVICES distinct
// devices, and no one device holds more than MAX_SHARE of those first sessions. A device here is a coarse signature
// (device class, screen size with the long side last, pixel ratio), because player ids churn: on 2026-12-01 one phone
// made five ids in sequence and 43% of all runs. Signatures undercount (two phones of one model look alike), which is
// the safe side. MIN_FIRST matches the first stage of the stranger gate in docs/publishing.md (10 new browsers).
export const RULE = { MIN_FIRST: 10, MIN_DEVICES: 5, MAX_SHARE: 0.3 };
export function sampleVerdict({ fresh, devices, topShare }) {
  const why = [];
  if (fresh < RULE.MIN_FIRST) why.push(`${fresh} fresh first session(s), need ${RULE.MIN_FIRST}`);
  if (devices < RULE.MIN_DEVICES) why.push(`${devices} distinct device(s), need ${RULE.MIN_DEVICES}`);
  if (fresh && topShare > RULE.MAX_SHARE) why.push(`one device holds ${pct(topShare)} of them, at most ${pct(RULE.MAX_SHARE)} allowed`);
  return { enough: !why.length, why };
}

// ---- small helpers -----------------------------------------------------------------------------------------------
const q = (xs, p) => { const s = xs.filter(Number.isFinite).sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : null; };
const pct = x => (x === null || x === undefined || !Number.isFinite(x) ? '-' : `${Math.round(100 * x)}%`);
const secs = ms => (ms === null || ms === undefined ? '-' : ms < 60000 ? `${(ms / 1000).toFixed(1)} s` : `${(ms / 60000).toFixed(1)} min`);
const count = xs => { const m = new Map(); for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1); return [...m].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]))); };
const table = (head, rows) => rows.length ? [`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`, ...rows.map(r => `| ${r.map(c => String(c ?? '').replace(/\|/g, '/')).join(' | ')} |`)].join('\n') : '_none_';
const dayOf = ms => new Date(ms).toISOString().slice(0, 10);
const addDays = (day, n) => dayOf(Date.parse(`${day}T00:00:00Z`) + n * 864e5);
const daysFrom = (a, b) => { const out = []; for (let d = a; d <= b; d = addDays(d, 1)) out.push(d); return out; };

// A coarse device signature from a run's env. Orientation does not split a device. Both fallbacks err on the safe side
// (they make fewer devices, never more): every run without env (before 2026-11-26) is one device, 'unknown'; and every
// touch phone or tablet reporting pixel ratio 1 is one device, 'emulated', since real phones are 2 or more and an
// emulated phone in a test browser is 1 (four such first sessions in six minutes on 2026-12-01 were untagged automation).
export function signature(env) {
  if (!env || !Number.isFinite(env.w) || !Number.isFinite(env.h)) return 'unknown';
  if (env.device !== 'desktop' && env.touch && Number(env.dpr) === 1) return 'emulated';
  const [a, b] = [env.w, env.h].sort((x, y) => x - y);
  return `${env.device ?? '?'}|${a}x${b}|${env.dpr ?? '?'}`;
}
// Where a run stands: the first of these keys found in its summary, then its start (with the mode when there is one).
const STAGE_KEYS = ['night', 'level', 'wave', 'floor', 'day', 'tier', 'stage', 'round', 'step'];
export function stageOf(run) {
  const d = run.data, mode = d.start?.mode ?? d.summary?.mode;
  for (const src of [d.summary, d.start]) {
    if (!src || typeof src !== 'object') continue;
    for (const k of STAGE_KEYS) if (Number.isFinite(Number(src[k])) && src[k] !== null && src[k] !== '') return `${mode && mode !== k ? mode + ' ' : ''}${k} ${Number(src[k])}`;
  }
  return mode ? String(mode) : '-';
}
const BUCKETS = [[30e3, 'under 30 s'], [120e3, '30 s to 2 min'], [300e3, '2 to 5 min'], [900e3, '5 to 15 min'], [Infinity, '15 min or more']];
export const bucket = ms => BUCKETS.find(([lim]) => ms < lim)[1];
const QUIT = /^(left|quit|quitted|abandon(ed)?|exit|menu|gave-?up|restart(ed)?)$/i;
const HELP = /help|how to|how it works|how to play|rules|tutorial|lesson|guide|\?|nasıl|yardım|kural|ders/i;
const HELP_EVENT = /help|howto|how-to|tutorial|lesson|hint|guide|rules/i;
const isInput = x => x[1] === 'd' || x[1] === 'k';
const playEvent = e => e && e.type !== 'setting' && !/^(ms|between-dropped)$/.test(e.type);

// Taps that pile up on a button: three or more presses on buttons within 1 s, all within 50 thousandths of the screen of the first.
export function rageTaps(trace) {
  const downs = trace.filter(x => x[1] === 'd' && Number.isFinite(x[2]) && x[5] === 'b'); // presses on the play area or page are steering, not confusion
  let n = 0;
  for (let i = 0; i + 2 < downs.length; i++) {
    const a = downs[i], near = downs.slice(i + 1).filter(b => b[0] - a[0] <= 1000 && Math.hypot(b[2] - a[2], b[3] - a[3]) <= 50);
    if (near.length >= 2) { n++; i += near.length; }
  }
  return n;
}

// ---- the model ---------------------------------------------------------------------------------------------------
// From every record read (all games, all history): runs per game, browsers (ids that shared a tab session are one
// browser, across games, since a player id is per device on the lab's origin), and each browser's first session per game.
export function model(records) {
  const keepRec = records.filter(r => r && HEX.test(r.player ?? '') && !r.runSource);
  const root = new Map(), find = x => { while (root.get(x) !== x) { root.set(x, root.get(root.get(x))); x = root.get(x); } return x; };
  const add = x => { if (!root.has(x)) root.set(x, x); };
  const bySession = new Map();
  for (const r of keepRec) { add(r.player); if (!bySession.has(r.session)) bySession.set(r.session, new Set()); bySession.get(r.session).add(r.player); }
  for (const ids of bySession.values()) { const [a, ...rest] = [...ids]; for (const b of rest) root.set(find(b), find(a)); }
  const runs = joinRuns(keepRec).filter(r => Number.isFinite(r.data.started));
  const between = keepRec.filter(r => r.kind === 'run' && r.data?.format === 'kit-lab/1' && r.data.outcome === 'between-runs');
  const games = new Map();
  const of = g => { if (!games.has(g)) games.set(g, { runs: [], between: [] }); return games.get(g); };
  for (const r of runs) of(r.game).runs.push({ ...r, browser: find(r.player), sig: signature(r.data.env) });
  for (const r of between) of(r.game).between.push({ ...r, browser: find(r.player) });
  // A browser's signature: the first one seen on any of its runs.
  const sigOf = new Map();
  for (const g of games.values()) for (const r of g.runs) if (r.sig && !sigOf.has(r.browser)) sigOf.set(r.browser, r.sig);
  for (const g of games.values()) {
    const sessions = new Map();
    for (const r of g.runs) { if (!sessions.has(r.session)) sessions.set(r.session, { browser: r.browser, runs: [] }); sessions.get(r.session).runs.push(r); }
    for (const s of sessions.values()) s.runs.sort((a, b) => a.data.started - b.data.started);
    g.sessions = [...sessions.values()].sort((a, b) => a.runs[0].data.started - b.runs[0].data.started);
    const first = new Map();
    for (const s of g.sessions) if (!first.has(s.browser)) first.set(s.browser, s);
    g.first = [...first.values()].map(s => ({ ...s, sig: sigOf.get(s.browser) ?? null,
      switched: s.runs[0].data.env?.idFrom === 'switch', fresh: freshStart(s.runs[0].data.start) }));
  }
  return games;
}

// The numbers for one game in one window [from, to) of ms.
export function windowStats(g, from, to, { known = new Set() } = {}) {
  const inWin = t => t >= from && t < to;
  const runs = g.runs.filter(r => inWin(r.data.started));
  const sessions = g.sessions.filter(s => inWin(s.runs[0].data.started));
  const browsers = new Set(runs.map(r => r.browser)), ids = new Set(runs.map(r => r.player)), sigs = new Set(runs.map(r => r.sig));
  const byBrowser = count(runs.map(r => r.browser));
  // First sessions that begin in this window. Left out: ids made by switching recording back on (a browser seen before).
  // Also left out of the sample: first sessions on a device listed as the owner's or a tester's in the private known-devices
  // file (see main); they are counted apart.
  const first = g.first.filter(s => inWin(s.runs[0].data.started) && !s.switched), fresh0 = first.filter(s => s.fresh);
  const fresh = fresh0.filter(s => !known.has(s.sig)), knownLeft = fresh0.length - fresh.length;
  const freshSigs = count(fresh.map(s => s.sig ?? 'unknown'));
  const sample = sampleVerdict({ fresh: fresh.length, devices: freshSigs.length, topShare: fresh.length ? freshSigs[0][1] / fresh.length : 0 });

  // Where fresh first sessions end: the stage and outcome of their last run, how long the session lasted, the last button.
  const lastTap = r => (r.data.trace ?? []).filter(x => x[1] === 'b' || x[1] === 'p').at(-1)?.[2];
  const ends = fresh.map(s => { const last = s.runs.at(-1); return {
    at: `${stageOf(last)}, ${last.data.outcome ?? 'unfinished'}`, long: last.data.ended - s.runs[0].data.started, tap: lastTap(last) ?? '(none)' }; });

  // Time to first action in a first session's first run: first press or key, first game event (play, not settings).
  const firstRuns = fresh.map(s => s.runs[0]);
  const firstInput = firstRuns.map(r => (r.data.trace ?? []).find(x => x[0] >= 0 && isInput(x))?.[0]).filter(Number.isFinite);
  const firstEvent = firstRuns.map(r => (r.data.events ?? []).find(e => playEvent(e) && (e.t ?? 0) > 0)?.t).filter(Number.isFinite);
  // Menu input carried into the first run (negative times): bounded and may be cut, so a floor on menu time, not page open.
  const menuFloor = firstRuns.map(r => { const t = (r.data.trace ?? []).filter(x => x[0] < 0).map(x => -x[0]); return t.length ? Math.max(...t) : null; }).filter(Number.isFinite);

  // Pacing over all runs in the window: gaps between presses/keys, and between play events, ignoring time hidden.
  const runGaps = (r, pick) => {
    const pts = pick(r), out = []; let hidden = false, last = null;
    const tr = (r.data.trace ?? []).filter(x => x[1] === 'hide' || x[1] === 'show').map(x => ({ t: x[0], h: x[1] }));
    const all = [...pts.map(t => ({ t })), ...tr].sort((a, b) => a.t - b.t);
    for (const p of all) { if (p.h) { hidden = p.h === 'hide'; last = null; continue; } if (hidden || p.t < 0) continue; if (last !== null) out.push(p.t - last); last = p.t; }
    return out;
  };
  const inputGapMed = runs.map(r => q(runGaps(r, r => (r.data.trace ?? []).filter(isInput).map(x => x[0])), 0.5)).filter(Number.isFinite);
  const eventGapMed = runs.map(r => q(runGaps(r, r => (r.data.events ?? []).filter(playEvent).map(e => e.t ?? 0)), 0.5)).filter(Number.isFinite);

  // Confusion, per session in the window.
  const sessRuns = sessions.map(s => s.runs.filter(r => inWin(r.data.started)));
  const helpSess = sessRuns.filter(rs => rs.some(r => (r.data.trace ?? []).some(x => x[1] === 'b' && HELP.test(String(x[2] ?? ''))) || (r.data.events ?? []).some(e => HELP_EVENT.test(e.type)))).length;
  const rage = runs.reduce((a, r) => a + rageTaps(r.data.trace ?? []), 0);
  const silent = silentPresses(runs).reduce((a, [, n]) => a + n, 0);
  let quickRestarts = 0;
  for (const rs of sessRuns) for (let i = 1; i < rs.length; i++) { const p = rs[i - 1], gap = rs[i].data.started - p.data.ended; if (gap >= 0 && gap <= 120e3 && p.data.ended - p.data.started < 15e3) quickRestarts++; }
  const quickQuits = runs.filter(r => (r.data.outcome === null || QUIT.test(String(r.data.outcome))) && r.data.ended - r.data.started < 10e3).length;
  const shortSessions = sessRuns.filter(rs => rs.length && rs.at(-1).data.ended - rs[0].data.started < 10e3).length;

  // Settings changed from their default, by browser (last pick per browser).
  const setEvents = [...runs, ...g.between.filter(r => inWin(r.at))].flatMap(r => (r.data.events ?? []).flatMap(e => {
    const d = e.data ?? {};
    if (e.type === 'setting' && (d.id ?? d.name)) return [{ b: r.browser, at: (r.data.started ?? r.at) + (e.t ?? 0), name: d.id ?? d.name, to: String(d.value ?? d.to), def: d.def === undefined ? null : String(d.def) }];
    if (d.changed && typeof d.changed === 'object' && !Array.isArray(d.changed)) return Object.entries(d.changed).filter(([, v]) => Array.isArray(v)).map(([name, v]) => ({ b: r.browser, at: (r.data.started ?? r.at) + (e.t ?? 0), name, to: String(v[1]), def: null }));
    return [];
  })).sort((a, b) => a.at - b.at);
  const settings = [...new Set(setEvents.map(e => e.name))].sort().map(name => {
    const last = new Map(), def = setEvents.find(e => e.name === name && e.def !== null)?.def ?? null;
    for (const e of setEvents.filter(e => e.name === name)) last.set(e.b, e.to);
    const picks = [...last.values()];
    return { name, browsers: last.size, offDefault: def === null ? null : picks.filter(v => v !== def).length, def, picks: count(picks).slice(0, 3) };
  }).sort((a, b) => b.browsers - a.browsers || a.name.localeCompare(b.name));

  return {
    runs: runs.length, sessions: sessions.length, ids: ids.size, browsers: browsers.size, devices: sigs.size,
    topBrowserShare: runs.length ? byBrowser[0][1] / runs.length : null, browserShares: byBrowser.slice(0, 3).map(([, n]) => n / runs.length),
    first: first.length, fresh: fresh.length, knownLeft, freshDevices: freshSigs.length, topFreshShare: fresh.length ? freshSigs[0][1] / fresh.length : null, sample,
    freshOneRun: fresh.filter(s => s.runs.length === 1).length,
    outcomesReached: count(fresh.flatMap(s => [...new Set(s.runs.map(r => String(r.data.outcome ?? 'unfinished')))])),
    ends: { at: count(ends.map(e => e.at)), long: BUCKETS.map(([, name]) => [name, ends.filter(e => bucket(e.long) === name).length]).filter(([, n]) => n), tap: count(ends.map(e => e.tap)).slice(0, 5) },
    firstInput: q(firstInput, 0.5), firstEvent: q(firstEvent, 0.5), menuFloor: q(menuFloor, 0.5), firstN: firstRuns.length,
    inputGap: q(inputGapMed, 0.5), inputGapP90: q(inputGapMed, 0.9), eventGap: q(eventGapMed, 0.5),
    confusion: { helpSess, rage, silent, quickRestarts, quickQuits, shortSessions },
    settings,
  };
}

// ---- writing -----------------------------------------------------------------------------------------------------
const delta = (a, b, fmt = x => x) => (b === null || b === undefined ? fmt(a) : `${fmt(a)} (was ${fmt(b)})`);
const rate = (n, d) => (d ? `${n} (${pct(n / d)})` : `${n}`);
export function report(game, cur, prev, { label, prevLabel, frozen }) {
  const L = [`## ${game}`, ''];
  if (frozen) L.push(`**FROZEN since ${frozen.since ?? '?'}: report only, change nothing.** ${frozen.why ?? ''}`.trim(), '');
  L.push(`Window ${label}; previous ${prevLabel}.`, '');
  L.push(cur.sample.enough ? '**Sample: enough to tune** (by the rule in docs/retune.md).' : `**Not enough data: ${cur.sample.why.join('; ')}.** Tune nothing from this window; the numbers below are for the log.`, '');
  L.push(`- Play: ${delta(cur.runs, prev.runs)} runs in ${delta(cur.sessions, prev.sessions)} sessions; ${delta(cur.ids, prev.ids)} player ids, ${delta(cur.browsers, prev.browsers)} browsers after merging ids that shared a tab, ${delta(cur.devices, prev.devices)} distinct device signatures.`);
  L.push(`- Churn caveat: ids overcount people (one phone made 43% of all runs on 2026-12-01 under five ids). Browser A holds ${pct(cur.topBrowserShare)} of runs${cur.browserShares.length > 1 ? `, B ${pct(cur.browserShares[1])}` : ''}${cur.browserShares.length > 2 ? `, C ${pct(cur.browserShares[2])}` : ''}${prev.topBrowserShare !== null ? ` (previous window: A ${pct(prev.topBrowserShare)})` : ''}. Owner, testers and outsiders are not told apart.`);
  L.push(`- First sessions starting in the window: ${delta(cur.first, prev.first)}; fresh (first run starts at the beginning, not a carried save): ${delta(cur.fresh, prev.fresh)} from ${delta(cur.freshDevices, prev.freshDevices)} device(s), one device holds ${pct(cur.topFreshShare)}${cur.knownLeft ? `; ${cur.knownLeft} more on known team devices left out` : ''}. Played one run and left: ${rate(cur.freshOneRun, cur.fresh)}.`);
  L.push('', '### Where fresh first sessions end', '');
  L.push(table(['last run: stage, outcome', 'sessions'], cur.ends.at.slice(0, 8)));
  L.push('', `Session length: ${cur.ends.long.map(([k, n]) => `${k} ×${n}`).join(', ') || '-'}. Last button before leaving: ${cur.ends.tap.map(([k, n]) => `"${k}" ×${n}`).join(', ') || '-'}.`);
  L.push(`Outcomes reached at least once: ${cur.outcomesReached.map(([k, n]) => `${k} ×${n}`).join(', ') || '-'}${prev.outcomesReached.length ? ` (previous: ${prev.outcomesReached.map(([k, n]) => `${k} ×${n}`).join(', ')})` : ''}.`);
  L.push('', '### First action and pacing', '');
  L.push(`- First run of a fresh first session (${cur.firstN}): first press or key after ${delta(cur.firstInput, prev.firstInput, secs)}, first play event after ${delta(cur.firstEvent, prev.firstEvent, secs)}. Menu time before it, at least ${delta(cur.menuFloor, prev.menuFloor, secs)} (menu input is bounded and can be cut, so this is a floor).`);
  L.push(`- All runs: median gap between presses or keys ${delta(cur.inputGap, prev.inputGap, secs)} (p90 of runs ${secs(cur.inputGapP90)}); median gap between play events ${delta(cur.eventGap, prev.eventGap, secs)}. Time hidden is not counted.`);
  const c = cur.confusion, p = prev.confusion;
  L.push('', '### Signs of confusion', '');
  L.push(table(['sign', 'this window', 'previous'], [
    ['sessions that opened help, rules or a lesson', rate(c.helpSess, cur.sessions), rate(p.helpSess, prev.sessions)],
    ['piled-up taps on a button (3+ within 1 s, same spot)', c.rage, p.rage],
    ['button presses with no click after (disabled, or acts on press)', c.silent, p.silent],
    ['restarts within 2 min after a run under 15 s', c.quickRestarts, p.quickRestarts],
    ['runs quit within 10 s', c.quickQuits, p.quickQuits],
    ['sessions over within 10 s', rate(c.shortSessions, cur.sessions), rate(p.shortSessions, prev.sessions)],
  ]));
  L.push('', '### Settings changed (browsers; last pick per browser)', '');
  const prevSet = new Map(prev.settings.map(s => [s.name, s]));
  L.push(table(['setting', 'browsers', 'off default', 'default', 'top picks', 'previous browsers'], cur.settings.slice(0, 15).map(s => [s.name, s.browsers, s.offDefault ?? '?', s.def ?? '?',
    s.picks.map(([k, n]) => `${k} ×${n}`).join(', '), prevSet.get(s.name)?.browsers ?? 0])));
  return L.join('\n') + '\n';
}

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
function frozenList() {
  try { return JSON.parse(readFileSync(join(ROOT, 'docs', 'retune-frozen.json'), 'utf8')).frozen ?? {}; } catch { return {}; }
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
  const winEnd = Date.parse(`${addDays(to, 1)}T00:00:00Z`), winStart = winEnd - days * 864e5, prevStart = winStart - days * 864e5;
  const label = `${dayOf(winStart)} to ${to} (${days} days)`, prevLabel = `${dayOf(prevStart)} to ${dayOf(winStart - 1)}`;
  const M = model(records), frozen = frozenList();
  // Private list of device signatures known to be the owner's or a tester's (kept beside the cache, never in this repository):
  // { "devices": ["phone|414x774|2.5", ...] }. Their first sessions are not new players.
  let known = new Set();
  try { known = new Set(JSON.parse(readFileSync(join(cache, 'known-devices.json'), 'utf8')).devices ?? []); } catch {}
  const pick = all ? [...M.keys()].filter(g => M.get(g).runs.some(r => r.data.started >= winStart && r.data.started < winEnd)).sort() : games;
  const out = [`# Retune report, ${label}`, '', `${stats.rows} index rows read since ${since}, ${stats.fetched} downloaded now. Rows without runSource only. Rule: tune only on ${RULE.MIN_FIRST}+ fresh first sessions from ${RULE.MIN_DEVICES}+ devices, no device over ${pct(RULE.MAX_SHARE)}.`, ''];
  const summary = [];
  for (const game of pick) {
    const g = M.get(game);
    if (!g) { out.push(`## ${game}`, '', '**Not enough data: no records for this game.**', ''); summary.push([game, 0, 0, '-', '-', 'not enough data']); continue; }
    const cur = windowStats(g, winStart, winEnd, { known }), prev = windowStats(g, prevStart, winStart, { known });
    out.push(report(game, cur, prev, { label, prevLabel, frozen: frozen[game] }));
    const top = cur.ends.at[0];
    summary.push([game, cur.runs, cur.fresh, cur.freshDevices, top ? `${top[0]} (${top[1]} of ${cur.fresh})` : '-', frozen[game] ? 'FROZEN' : cur.sample.enough ? 'enough' : 'not enough data']);
  }
  if (pick.length > 1) out.splice(4, 0, '## All games', '', table(['game', 'runs', 'fresh first sessions', 'devices', 'most common end of a fresh first session', 'sample'], summary.sort((a, b) => b[2] - a[2] || b[1] - a[1])), '');
  const text = out.join('\n');
  console.log(text);
  if (opt('out')) writeFileSync(opt('out'), text);
}
if (import.meta.url === `file://${process.argv[1]}`) main().catch(e => { console.error(e); process.exit(2); });

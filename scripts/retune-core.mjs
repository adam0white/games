// The retune report's numbers and text, with no Node imports, so that the local script (scripts/retune-report.mjs) and
// the cloud Worker (workers/retune) bundle the same code and print the same report from the same records. The procedure
// that reads the report is docs/retune.md. scripts/retune-cloud.test.mjs checks that both entry points agree.
import { freshStart, silentPresses } from './lab-measure.mjs';
import { joinRuns } from './lab-join.mjs';

export const DAY = /^\d{4}-\d{2}-\d{2}$/;
const HEX = /^[a-f0-9]{32}$/;

// ---- the minimum sample ------------------------------------------------------------------------------------------
// The sample is not limited to the report's window (the owner, 2026-12-19): it adds up from the first day of history,
// or from the game's `sampleFrom` day in docs/retune-frozen.json, set when a retune change ships in that game.
// Tune nothing unless that sample holds at least MIN_FIRST fresh first sessions from at least MIN_DEVICES distinct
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
export const dayOf = ms => new Date(ms).toISOString().slice(0, 10);
export const addDays = (day, n) => dayOf(Date.parse(`${day}T00:00:00Z`) + n * 864e5);
export const daysFrom = (a, b) => { const out = []; for (let d = a; d <= b; d = addDays(d, 1)) out.push(d); return out; };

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
export const BUCKETS = [[30e3, 'under 30 s'], [120e3, '30 s to 2 min'], [300e3, '2 to 5 min'], [900e3, '5 to 15 min'], [Infinity, '15 min or more']];
export const bucket = ms => BUCKETS.find(([lim]) => ms < lim)[1];
export const QUIT = /^(left|quit|quitted|abandon(ed)?|exit|menu|gave-?up|restart(ed)?)$/i;
const HELP = /help|how to|how it works|how to play|rules|tutorial|lesson|guide|\?|nasıl|yardım|kural|ders/i;
const HELP_EVENT = /help|howto|how-to|tutorial|lesson|hint|guide|rules/i;
export const isInput = x => x[1] === 'd' || x[1] === 'k';
export const playEvent = e => e && e.type !== 'setting' && !/^(ms|between-dropped)$/.test(e.type);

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
  // Known visitors: a browser is known for all its play once any of its runs carries env.known (kit/lab.js: it has signed in
  // to the private notes page). Marking started 2026-12-15; a browser last seen before that stays unmarked.
  const knownBy = new Set();
  for (const g of games.values()) for (const r of g.runs) if (r.data.env?.known === true) knownBy.add(r.browser);
  for (const r of keepRec) if (r.known === true) knownBy.add(find(r.player)); // the story games' recorder marks the record itself
  for (const g of games.values()) for (const r of g.runs) r.known = knownBy.has(r.browser);
  for (const g of games.values()) {
    const sessions = new Map();
    for (const r of g.runs) { if (!sessions.has(r.session)) sessions.set(r.session, { browser: r.browser, runs: [] }); sessions.get(r.session).runs.push(r); }
    for (const s of sessions.values()) s.runs.sort((a, b) => a.data.started - b.data.started);
    g.sessions = [...sessions.values()].sort((a, b) => a.runs[0].data.started - b.runs[0].data.started);
    const first = new Map();
    for (const s of g.sessions) if (!first.has(s.browser)) first.set(s.browser, s);
    g.first = [...first.values()].map(s => ({ ...s, sig: sigOf.get(s.browser) ?? null, known: knownBy.has(s.browser),
      switched: s.runs[0].data.env?.idFrom === 'switch', fresh: freshStart(s.runs[0].data.start) }));
  }
  return games;
}

// The story games record in their own format (whole saves and replays), which this report does not read. What it can say
// comes from each record's envelope: sessions and browsers in the window, and how many are known visitors.
export function storyStats(records, M, from, to) {
  const keep = records.filter(r => r && HEX.test(r.player ?? '') && !r.runSource && r.game && !M.has(r.game));
  const root = new Map(), find = x => { while (root.get(x) !== x) x = root.get(x); return x; }, bySession = new Map(), marked = new Set(), out = new Map();
  for (const r of records) {
    if (!r || !HEX.test(r.player ?? '') || r.runSource) continue;
    if (!root.has(r.player)) root.set(r.player, r.player);
    if (bySession.has(r.session)) root.set(find(r.player), find(bySession.get(r.session))); else bySession.set(r.session, r.player);
  }
  for (const r of records) if (r && !r.runSource && root.has(r.player) && (r.known === true || r.data?.env?.known === true)) marked.add(find(r.player));
  for (const r of keep) {
    if (!(r.at >= from && r.at < to)) continue;
    if (!out.has(r.game)) out.set(r.game, { sessions: new Set(), browsers: new Set(), known: new Set() });
    const g = out.get(r.game), b = find(r.player);
    g.sessions.add(r.session); g.browsers.add(b); if (marked.has(b)) g.known.add(b);
  }
  return [...out].map(([game, g]) => [game, g.sessions.size, g.browsers.size, g.known.size]).sort((a, b) => b[2] - a[2] || b[1] - a[1] || a[0].localeCompare(b[0]));
}

// The numbers for one game in one window [from, to) of ms.
export function windowStats(g, from, to, { known = new Set() } = {}) {
  const inWin = t => t >= from && t < to;
  const runs = g.runs.filter(r => inWin(r.data.started));
  const sessions = g.sessions.filter(s => inWin(s.runs[0].data.started));
  const browsers = new Set(runs.map(r => r.browser)), ids = new Set(runs.map(r => r.player)), sigs = new Set(runs.map(r => r.sig));
  const byBrowser = count(runs.map(r => r.browser));
  // First sessions that begin in this window. Left out: ids made by switching recording back on (a browser seen before).
  // Also left out of the sample: first sessions of a known visitor's browser (env.known), or on a device listed as the
  // owner's or a tester's in the private known-devices file (see main); they are counted apart.
  const first = g.first.filter(s => inWin(s.runs[0].data.started) && !s.switched), fresh0 = first.filter(s => s.fresh);
  const fresh = fresh0.filter(s => !s.known && !known.has(s.sig)), knownLeft = fresh0.length - fresh.length;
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
    first: first.length, fresh: fresh.length, knownLeft, knownRuns: runs.filter(r => r.known).length, knownBrowsers: new Set(runs.filter(r => r.known).map(r => r.browser)).size, freshDevices: freshSigs.length, topFreshShare: fresh.length ? freshSigs[0][1] / fresh.length : null, sample,
    freshOneRun: fresh.filter(s => s.runs.length === 1).length,
    freshWeeks: count(fresh.map(s => { const t = s.runs[0].data.started; return dayOf(t - ((new Date(t).getUTCDay() + 6) % 7) * 864e5); })).sort((a, b) => a[0].localeCompare(b[0])),
    freshBuilds: count(fresh.map(s => String(s.runs[0].build?.a ?? 'none'))),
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
// cur and prev: the window and the one before it. acc: everything since the game's sample start; the sample rule and the
// numbers about fresh first sessions come from it.
export function report(game, cur, prev, acc, { label, prevLabel, sampleLabel, frozen }) {
  const L = [`## ${game}`, ''];
  if (frozen) L.push(`**FROZEN since ${frozen.since ?? '?'}: report only, change nothing.** ${frozen.why ?? ''}`.trim(), '');
  L.push(`Sample ${sampleLabel}. Window ${label}; previous ${prevLabel}.`, '');
  L.push(acc.sample.enough ? '**Sample: enough to tune** (by the rule in docs/retune.md).' : `**Not enough data: ${acc.sample.why.join('; ')}.** Tune nothing yet; the numbers below are for the log.`, '');
  L.push(`- Play: ${delta(cur.runs, prev.runs)} runs in ${delta(cur.sessions, prev.sessions)} sessions; ${delta(cur.ids, prev.ids)} player ids, ${delta(cur.browsers, prev.browsers)} browsers after merging ids that shared a tab, ${delta(cur.devices, prev.devices)} distinct device signatures.`);
  L.push(`- Churn caveat: ids overcount people (one phone made 43% of all runs on 2026-12-01 under five ids). Browser A holds ${pct(cur.topBrowserShare)} of runs${cur.browserShares.length > 1 ? `, B ${pct(cur.browserShares[1])}` : ''}${cur.browserShares.length > 2 ? `, C ${pct(cur.browserShares[2])}` : ''}${prev.topBrowserShare !== null ? ` (previous window: A ${pct(prev.topBrowserShare)})` : ''}.`);
  L.push(`- Known visitors (browsers that have signed in to the notes page): ${cur.knownRuns} of ${cur.runs} runs (${pct(cur.runs ? cur.knownRuns / cur.runs : null)}), ${cur.knownBrowsers} of ${cur.browsers} browsers. The rest is unmarked, not proven outside: marking began 2026-12-15, and a tester's browser that never opened the notes page carries no mark.`);
  L.push(`- First sessions starting in the window: ${delta(cur.first, prev.first)}; fresh (first run starts at the beginning, not a carried save): ${delta(cur.fresh, prev.fresh)} from ${delta(cur.freshDevices, prev.freshDevices)} device(s), one device holds ${pct(cur.topFreshShare)}${cur.knownLeft ? `; ${cur.knownLeft} more by known visitors or on known team devices left out` : ''}.`);
  L.push('', `### Where fresh first sessions end (whole sample, ${sampleLabel})`, '');
  L.push(`${acc.fresh} from ${acc.freshDevices} device(s), one device holds ${pct(acc.topFreshShare)}${acc.knownLeft ? `; ${acc.knownLeft} more by known visitors or on known team devices left out` : ''}. Played one run and left: ${rate(acc.freshOneRun, acc.fresh)}.`);
  if (acc.fresh) L.push(`By week starting: ${acc.freshWeeks.map(([k, n]) => `${k} ×${n}`).join(', ')}. By build: ${acc.freshBuilds.map(([k, n]) => `${k} ×${n}`).join(', ')}. Before tuning, check that the game still has the screen these sessions ended on.`);
  L.push('', table(['last run: stage, outcome', 'sessions'], acc.ends.at.slice(0, 8)));
  L.push('', `Session length: ${acc.ends.long.map(([k, n]) => `${k} ×${n}`).join(', ') || '-'}. Last button before leaving: ${acc.ends.tap.map(([k, n]) => `"${k}" ×${n}`).join(', ') || '-'}.`);
  L.push(`Outcomes reached at least once: ${acc.outcomesReached.map(([k, n]) => `${k} ×${n}`).join(', ') || '-'}.`);
  L.push('', '### First action and pacing', '');
  L.push(`- First run of a fresh first session (whole sample, ${acc.firstN}): first press or key after ${secs(acc.firstInput)}, first play event after ${secs(acc.firstEvent)}. Menu time before it, at least ${secs(acc.menuFloor)} (menu input is bounded and can be cut, so this is a floor).`);
  L.push(`- All runs in the window: median gap between presses or keys ${delta(cur.inputGap, prev.inputGap, secs)} (p90 of runs ${secs(cur.inputGapP90)}); median gap between play events ${delta(cur.eventGap, prev.eventGap, secs)}. Time hidden is not counted.`);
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

// ---- the whole report --------------------------------------------------------------------------------------------
// records: every record read since `since`, in receipt-day order and index order within a day (the browser merge and
// joinRuns keep the first copy they meet, so order matters). rows: index rows read; fetched: records downloaded by this
// run. known: device signatures of the owner and testers. frozen, sampleFrom: the maps of docs/retune-frozen.json.
export function buildReport({ records, to, days = 14, since, rows, fetched, known = new Set(), frozen = {}, sampleFrom = {}, games = [], all = false }) {
  const winEnd = Date.parse(`${addDays(to, 1)}T00:00:00Z`), winStart = winEnd - days * 864e5, prevStart = winStart - days * 864e5;
  const label = `${dayOf(winStart)} to ${to} (${days} days)`, prevLabel = `${dayOf(prevStart)} to ${dayOf(winStart - 1)}`;
  const M = model(records);
  const fromOf = game => { const s = sampleFrom[game]?.since; return s && s > since ? s : since; };
  const accOf = game => windowStats(M.get(game), Date.parse(`${fromOf(game)}T00:00:00Z`), winEnd, { known });
  // With --all: every game played in the window, and any other game whose sample is enough.
  const pick = all ? [...M.keys()].filter(g => M.get(g).runs.some(r => r.data.started >= winStart && r.data.started < winEnd) || accOf(g).sample.enough).sort() : games;
  const out = [`# Retune report, ${label}`, '', `${rows} index rows read since ${since}, ${fetched} downloaded now. Rows without runSource only. Rule: tune only on ${RULE.MIN_FIRST}+ fresh first sessions, added up since ${since} or the game's own sample start, from ${RULE.MIN_DEVICES}+ devices, no device over ${pct(RULE.MAX_SHARE)}.`, ''];
  const summary = [];
  for (const game of pick) {
    const g = M.get(game);
    if (!g) { out.push(`## ${game}`, '', '**Not enough data: no records for this game.**', ''); summary.push([game, 0, 0, '-', '-', 'not enough data']); continue; }
    const cur = windowStats(g, winStart, winEnd, { known }), prev = windowStats(g, prevStart, winStart, { known }), acc = accOf(game);
    out.push(report(game, cur, prev, acc, { label, prevLabel, sampleLabel: `${fromOf(game)} to ${to}`, frozen: frozen[game] }));
    const top = acc.ends.at[0];
    summary.push([game, cur.runs, acc.fresh, acc.freshDevices, top ? `${top[0]} (${top[1]} of ${acc.fresh})` : '-', frozen[game] ? 'FROZEN' : acc.sample.enough ? 'enough' : 'not enough data']);
  }
  if (pick.length > 1) out.splice(4, 0, '## All games', '', table(['game', 'runs in window', 'fresh first sessions (whole sample)', 'devices (whole sample)', 'most common end of a fresh first session', 'sample'], summary.sort((a, b) => b[2] - a[2] || b[1] - a[1])), '');
  const story = all ? storyStats(records, M, winStart, winEnd) : [];
  if (story.length) out.push('## Story games', '', 'From record envelopes only: their saves and replays are in their own format. Agent runs left out; automated play without the agent label is not. Finished days before 2026-12-13 hold no time and are not counted.', '',
    table(['game', 'sessions', 'browsers', 'of them known visitors'], story), '');
  return { text: out.join('\n'), games: pick.length, enough: summary.filter(s => s[5] === 'enough').length };
}

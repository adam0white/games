#!/usr/bin/env node
// The stranger-playtest gate, counted per channel (docs/playtest/README.md, docs/publishing.md "The gate"). A local tool:
// it reads the lab's private play records with your own Wrangler login, like scripts/lab-mine.mjs, and prints a table.
// It is a script and not a page because the numbers come from private records; nothing here is served.
//
//   node scripts/playtest-gate.mjs                     uses ~/lab-mine/playtest/config.json (below)
//   node scripts/playtest-gate.mjs --offline           only what an earlier run downloaded
//   node scripts/playtest-gate.mjs --answers           also print the end-of-run answers (private: read them, never paste them)
//   node scripts/playtest-gate.mjs --json
//   options: --config=<file> --hf=<dir> --out=<cache dir> --game=lantern --agent (count agent runs only: a dry run)
//   Wrangler runs in --hf, $HF_DIR or this checkout's lab/, in that order.
//
// The config is private and stays outside the repository (default ~/lab-mine/playtest/config.json):
//   { "opens": "2026-12-15T00:00:00Z",          when the first invite went out; browsers first seen before it are not new
//     "sent": { "fw": 6, "pmg": 1 },             invitations sent per channel, entered by hand (a post counts 1)
//     "exclude": ["<player id>", ...],          ids of the owner's and known testers' browsers seen since (never commit these)
//     "build": "pt1" }                          optional: count only first sessions on the frozen build (lab version pt1 or pt1.N;
//                                                docs/playtest/lantern-freeze.md); others are reported as a count
//
// Who counts as a new browser (the unit of the gate):
//   - its first run record arrived at or after `opens`, from a link that carried a channel tag (env.src from kit/lab.js);
//     a browser that opened an untagged address is not counted on any channel, so the owner's and testers' usual devices
//     stay out even when their ids churn (lab-data analysis 2026-12-01: one phone made five ids);
//   - ids seen in one tab session are one browser (as lab-mine.mjs firstSessions), and that browser's first record is the
//     earliest of any of its ids, so an id that churned in a known tab is not new;
//   - a first record tagged src=home (a launch from the home screen, kit/lab.js HOME_SRC) is a returning player: not counted;
//   - not an agent run (runSource 'agent': any automated browser, or ?labRunSource=agent), not an id made by switching
//     recording back on (env.idFrom 'switch'), not in `exclude`;
//   - arrivals by a friend's link (src=friend) are recommendations, counted for the channel in their via, not as starts;
//     arrivals whose first run is a dare (mode 'dare') are counted apart, as publishing.md says: a dare has no dawn.
// What each column means:
//   sent      invitations entered by hand
//   starts    new browsers from the channel's own links whose first run starts fresh (night 1 or the practice)
//   dawn1     of those, how many reached a dawn in their first session (the tab session of their first run)
//   shares    of the channel's new browsers, how many sent a dare or passed the flame (dare_send, pass_send) at any time
//   recs      new browsers that arrived by a friend's link with via=<channel> within 7 days of a sharer's first session
//   recBy     distinct sharers those arrivals can be tied to: a dare arrival is tied to the sharer whose run had the same seed;
//             an arrival that cannot be tied (a race or flame link) counts as one more possible sharer, so recBy is an
//             upper bound on recommending players when some arrivals are untied ("<=")
//   asked     new browsers who answered or skipped "What almost made you stop?" (kit/ask.js); answers only with --answers
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fetchRecords, freshStart } from './lab-mine.mjs';
import { joinRuns } from './lab-join.mjs';

export const HOME_SRC = 'home'; // kit/lab.js HOME_SRC: the manifest's start_url tag
export const CHANNELS = ['fw', 'itch', 'itb', 'pmg', 'wg', 'dmg', 'cg', 'jam'];
const WEEK = 7 * 864e5, SHARES = new Set(['dare_send', 'pass_send']);

// records: linked records of one game (already downloaded). Returns { browsers, rows, total, verdict, answers }.
export function gate(records, { opens, sent = {}, exclude = [], build = '' }) {
  const opensAt = Date.parse(opens);
  if (!Number.isFinite(opensAt)) throw new Error('config.opens must be a date');
  const skip = new Set(exclude);
  // One browser per group of ids that shared a tab session.
  const root = new Map(), find = x => { while (root.get(x) !== x) { root.set(x, root.get(root.get(x))); x = root.get(x); } return x; };
  const add = x => { if (!root.has(x)) root.set(x, x); };
  const bySession = new Map();
  for (const r of records) { add(r.player); if (!bySession.has(r.session)) bySession.set(r.session, r.player); else root.set(find(r.player), find(bySession.get(r.session))); }
  const runs = joinRuns(records), firstSeen = new Map(), ids = new Map();
  for (const r of records) { const b = find(r.player); firstSeen.set(b, Math.min(firstSeen.get(b) ?? Infinity, r.at)); if (!ids.has(b)) ids.set(b, new Set()); ids.get(b).add(r.player); }
  const runsOf = new Map(); for (const run of runs) { const b = find(run.player); if (!runsOf.has(b)) runsOf.set(b, []); runsOf.get(b).push(run); }
  const eventsOf = new Map();
  for (const r of records) for (const e of (r.kind === 'run' ? r.data?.events ?? [] : [])) { const b = find(r.player); if (!eventsOf.has(b)) eventsOf.set(b, []); eventsOf.get(b).push({ ...e, at: r.at }); }
  const browsers = []; let otherBuild = 0;
  for (const [b, list] of runsOf) {
    const first = list[0], env = first.data.env ?? {}, start = first.data.start ?? {};
    if ([...ids.get(b)].some(id => skip.has(id))) continue;
    if (firstSeen.get(b) < opensAt || env.idFrom === 'switch' || !env.src || env.src === HOME_SRC) continue; // a home-screen launch is a player coming back, never a channel's new browser
    if (build && first.build?.a !== build && !String(first.build?.a ?? '').startsWith(`${build}.`)) { otherBuild++; continue; } // a first session on another build than the frozen one
    const friend = env.src === 'friend', channel = friend ? env.via ?? '' : env.src;
    const session = list.filter(r => r.session === first.session);
    const events = eventsOf.get(b) ?? [];
    const ask = events.find(e => e.type === 'ask');
    browsers.push({
      id: b, at: first.data.started, channel, friend, dare: start.mode === 'dare', seed: start.seed, fresh: freshStart(start) && start.mode !== 'dare',
      dawn1: session.some(r => r.data.outcome === 'dawn'), seeds: new Set(list.map(r => r.data.start?.seed).filter(Number.isInteger)),
      shared: events.filter(e => SHARES.has(e.type)).map(e => e.at), ask: ask ? { skipped: !!ask.data?.skipped, a: ask.data?.a ?? null, after: ask.data?.after } : null,
    });
  }
  browsers.sort((a, b) => a.at - b.at);
  const own = browsers.filter(x => !x.friend);
  // Recommendations: a friend's-link arrival for channel C, within 7 days of a sharer's first session, after that share.
  const recs = browsers.filter(x => x.friend).map(x => {
    const sharers = own.filter(s => s.channel === x.channel && s.shared.some(t => t <= x.at) && x.at - s.at <= WEEK);
    const tied = x.dare ? sharers.find(s => s.seeds.has(x.seed)) : null;
    return { ...x, counts: sharers.length > 0, tied: tied?.id ?? null };
  }).filter(x => x.counts);
  const row = (name, set, recSet) => {
    const starts = set.filter(x => x.fresh), tied = new Set(recSet.map(x => x.tied).filter(Boolean)), untied = recSet.filter(x => !x.tied).length;
    return { channel: name, sent: name === 'all' ? Object.values(sent).reduce((a, n) => a + n, 0) : sent[name] ?? 0, starts: starts.length, dawn1: starts.filter(x => x.dawn1).length,
      dares: set.filter(x => x.dare).length, shares: set.filter(x => x.shared.length).length, recs: recSet.length, recBy: tied.size + untied, recByUpper: untied > 0,
      asked: set.filter(x => x.ask).length };
  };
  const names = [...new Set([...CHANNELS, ...Object.keys(sent), ...own.map(x => x.channel)])];
  const rows = names.map(c => row(c, own.filter(x => x.channel === c), recs.filter(x => x.channel === c)));
  const total = row('all', own, recs);
  return { browsers, rows, total, otherBuild, verdict: verdict(own, recs), answers: own.filter(x => x.ask && x.ask.a).map(x => ({ channel: x.channel, after: x.ask.after, a: x.ask.a })) };
}

// docs/publishing.md: two stages over new browsers in arrival order. Finish: after 10, stop if 1 or fewer reached dawn in their
// first session, else go on to 29 and pass at 6 or more. Recommend: stop if 0 of the first 10 shared, else go on to 29 and pass
// at 4 or more recommending players (recBy, an upper bound when arrivals are untied).
export function verdict(own, recs) {
  const starts = own.filter(x => x.fresh), first10 = starts.slice(0, 10), first29 = starts.slice(0, 29);
  const finish = starts.length < 10 ? `waiting: ${starts.length} of 10 new browsers`
    : first10.filter(x => x.dawn1).length <= 1 ? `STOP at 10: ${first10.filter(x => x.dawn1).length} of 10 reached dawn in their first session; rework the first session`
    : starts.length < 29 ? `continue: ${first10.filter(x => x.dawn1).length} of the first 10 reached dawn; ${starts.length} of 29`
    : first29.filter(x => x.dawn1).length >= 6 ? `PASS at 29: ${first29.filter(x => x.dawn1).length} of 29 reached dawn` : `FAIL at 29: ${first29.filter(x => x.dawn1).length} of 29 reached dawn (pass is 6)`;
  const ids29 = new Set(first29.map(x => x.id)), recBy = new Set(recs.filter(x => !x.tied || ids29.has(x.tied)).map(x => x.tied ?? `untied-${x.id}`));
  const untied = recs.some(x => !x.tied);
  const recommend = starts.length < 10 ? `waiting: ${starts.length} of 10 new browsers`
    : first10.filter(x => x.shared.length).length === 0 ? 'STOP at 10: none of the first 10 shared a link'
    : starts.length < 29 ? `continue: ${first10.filter(x => x.shared.length).length} of the first 10 shared; ${starts.length} of 29`
    : recBy.size >= 4 ? `PASS at 29: ${untied ? 'at most ' : ''}${recBy.size} recommending players${untied ? ' (some arrivals cannot be tied to a sharer; check by hand)' : ''}` : `FAIL at 29: ${untied ? 'at most ' : ''}${recBy.size} recommending players (pass is 4)`;
  return { finish, recommend };
}

export function table(rows) {
  const cols = ['channel', 'sent', 'starts', 'dawn1', 'dares', 'shares', 'recs', 'recBy', 'asked'];
  const cell = (r, c) => c === 'recBy' ? `${r.recByUpper ? '<=' : ''}${r.recBy}` : String(r[c]);
  const w = cols.map(c => Math.max(c.length, ...rows.map(r => cell(r, c).length)));
  return [cols.map((c, i) => c.padEnd(w[i])).join('  '), ...rows.map(r => cols.map((c, i) => cell(r, c).padStart(i ? w[i] : 0).padEnd(i ? 0 : w[i])).join('  '))].join('\n');
}

async function main() {
  const args = process.argv.slice(2), opt = (n, d) => args.find(a => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d;
  const dir = join(homedir(), 'lab-mine', 'playtest'), file = opt('config', join(dir, 'config.json'));
  if (!existsSync(file)) { console.error(`No config at ${file}. Write { "opens": "<ISO time of the first invite>", "sent": {}, "exclude": [] } there (it is private; never commit it).`); process.exit(1); }
  const cfg = JSON.parse(readFileSync(file, 'utf8')), game = opt('game', 'lantern'), agent = args.includes('--agent');
  // Records from 30 days before the gate opened, so a browser seen before then is not taken as new.
  const day = t => new Date(t).toISOString().slice(0, 10);
  const from = day(Date.parse(cfg.opens) - 30 * 864e5), to = day(Date.now());
  const records = await fetchRecords({ from, to, hf: opt('hf', process.env.HF_DIR ?? join(import.meta.dirname, '../lab')), out: opt('out', dir), offline: args.includes('--offline'),
    keep: r => r.game === game && (agent ? r.runSource === 'agent' : r.runSource !== 'agent') });
  const g = gate(records, cfg);
  if (args.includes('--json')) { console.log(JSON.stringify({ rows: g.rows, total: g.total, verdict: g.verdict }, null, 1)); return; }
  console.log(`Stranger playtest gate, ${game}, new browsers since ${cfg.opens}${agent ? ' (AGENT RUNS: a dry run, not the gate)' : ''}\n`);
  console.log(table([...g.rows, g.total]));
  console.log(`\nFinish:    ${g.verdict.finish}\nRecommend: ${g.verdict.recommend}`);
  if (cfg.build) console.log(`\nLeft out: ${g.otherBuild} new browser(s) whose first session ran a build other than ${cfg.build}.`);
  console.log('\nDare arrivals (column dares) are counted apart and are not in starts. A channel with sent > 0 and starts 0 brought nobody yet.');
  if (args.includes('--answers')) { console.log('\n"What almost made you stop?" (private):'); for (const a of g.answers) console.log(`  [${a.channel}, after ${a.after}] ${a.a}`); }
}
if (import.meta.url === `file://${process.argv[1]}`) main().catch(e => { console.error(e); process.exit(1); });

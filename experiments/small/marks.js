// What the home knows: today's pick, tonight's three, each game's progress (read from the game's own save, never
// written), the results a game reports through kit/home.js, and the streak. The home's own keys all start with `hub:`;
// the names are the ones the three draft homes (/lab/hub-a/, hub-b/, hub-c/) used, so marks and a streak made there
// carry over:
//   hub:opened     { <slug>: 'YYYY-MM-DD' }                 the last day the player opened a game from the home
//   hub:c:night    { day, stops: { <slug>: { before, at } } } tonight's stops opened, the game's progress then, and when
//   hub:c:streak   { last, run, best }                      nights with all three opened
//   hub:results    written by kit/home.js when a wired game ends a run
//   hub:small:intro '1' on devices that dismissed the first-visit card (gone 2026-12-16; nothing reads it)
//   hub:small:three { day, three: [slug, slug, slug] }       tonight's three as drawn when the first stop was opened
import { read, readJson, readNumber, write, writeJson } from '../kit/save.js';
import { SMALL, LEFT } from './catalog.js';
import { askedDay, seeded } from '../kit/seed.js';
import * as camp from '../defence/campaign.js';
import { ORDER } from '../defence/sites.js';
import { saveSummary as foxSummary } from '../fox/compact.js';

// ---------- days ----------
// Seeded by the UTC date so everyone has the same pick and the same three; ?day=YYYY-MM-DD for checks.
// An override that is not a real calendar day (2026-02-30, 2026-99-99) is ignored: the home shows the real day.
let asked = null;
try { asked = new URLSearchParams(location.search).get('day'); } catch { /* not a page */ }
export const calendarDay = day => { const at = Date.parse(day + 'T12:00:00Z'); return /^\d{4}-\d{2}-\d{2}$/.test(day || '') && Number.isFinite(at) && new Date(at).toISOString().slice(0, 10) === day; };
export const dayAsked = calendarDay(asked);
export const today = askedDay(dayAsked ? asked : null);
export const dayBefore = day => new Date(Date.parse(day + 'T12:00:00Z') - 864e5).toISOString().slice(0, 10);
const localDay = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export { seeded }; // FNV-1a hash into mulberry32 (kit/seed.js)
export const KINDS = ['quick', 'think', 'calm'];
// Stable picks (owner, 2026-12-03: "not changing the daily selection and data when adding new games"). Two eras:
// - Before RANK_FROM: the old draw (an index into the list), over LEGACY, the catalogue as it stood, each game from its
//   join day. It gives what players saw on 2026-12-03 and on the days before; LEGACY never changes again.
// - From RANK_FROM: each game eligible that day (joined on or before it) gets its own number from the day and its slug;
//   the lowest wins. A game added later only takes part from its join day, and then it either wins or changes nothing,
//   because no other game's number depends on the list.
// The deck's pick of the day is left out of tonight's three, so the two do not start on the same game.
export const RANK_FROM = '2026-12-07';
// 'slug kind joined', in the catalogue's order on 2026-12-03. Frozen: the old draw depends on this exact list.
// Body Defense and Intern to CEO left SMALL on 2026-12-04 UTC. Neither wins in this era, but both keep their places
// here so the historical draw indexes into the same lists.
const LEGACY = `night-bells q 11-24, wild-pour q 11-24, night-podwire q 11-24, wild2-face-shift q 11-24, night-channels t 11-24,
  night-sand t 11-24, night-splitlight t 11-24, ring t 11-24, pitch t 11-24, night-saltplate c 11-24, night-rubbing c 11-24,
  thankful c 11-24, fixit q 11-29, ducklings q 11-29, harvest q 11-29, duel q 11-29, alibi t 11-29, grapevine t 11-29,
  borrowed t 11-29, flock t 11-29, advisors t 12-02, defence t 12-03, pair q 12-03, intern c 12-03, sling c 11-29, vine t 11-29`
  .split(',').map(e => { const [slug, k, d] = e.trim().split(' '); return { slug, kind: KINDS.find(kind => kind[0] === k), joined: '2026-' + d }; });
const FIRST = '2026-11-24';   // a ?day= before any game joined draws from the first twelve
// A game with no join day (a catalogue cached from before 2026-12-03) counts as joined from the start, never as absent.
const pool = (list, day) => list.filter(game => !(game.joined > (day < FIRST ? FIRST : day)));
const lowest = (games, key) => { let best = null, low = Infinity; for (const game of games) { const v = seeded(key + game.slug)(); if (v < low) { low = v; best = game; } } return best; };
// The catalogue entry for a slug the old draw names; a game that has since left the catalogue gives way to the rank draw.
// Every game a day can draw: the list, and the games that left it later than that day (catalog.js LEFT).
const drawn = day => [...SMALL, ...LEFT.filter(game => day < game.left)];
const entry = (slug, day) => drawn(day).find(game => game.slug === slug) ?? null;
function legacy(day) {
  const list = pool(LEGACY, day), pick = list[Math.floor(seeded('pocket ' + day)() * list.length)], rand = seeded('tonight ' + day);
  return { pick, three: KINDS.map(kind => { const p = list.filter(game => game.kind === kind && game !== pick); return p[Math.floor(rand() * p.length)]; }) };
}
const rankPick = day => lowest(pool(drawn(day), day), 'pocket ' + day + ' ');
const rankThree = (day, pick) => KINDS.map(kind => lowest(pool(drawn(day), day).filter(game => game.kind === kind && game !== pick), 'tonight ' + day + ' '));
export const pickFor = day => (day < RANK_FROM && entry(legacy(day).pick.slug, day)) || rankPick(day);
export function threeFor(day) {
  const pick = pickFor(day), ranked = rankThree(day, pick);
  if (day >= RANK_FROM) return ranked;
  return legacy(day).three.map((old, i) => { const game = entry(old.slug, day); return game && game.kind === KINDS[i] && game !== pick ? game : ranked[i]; });
}

// ---------- progress, read-only ----------
// { score, of, finished, today }: score only grows with play, so the home compares it before and after a visit.
// A key that exists says little (some games write defaults on load), so it is never read as "played".
// A redraw reads each key once (batch, below): every card, tile and row count asks for the same few records.
let memo = null;
const once = (k, f) => { if (!memo) return f(); if (!memo.has(k)) memo.set(k, f()); return memo.get(k); };
const R = k => once('r ' + k, () => read(k));
const J = k => once('j ' + k, () => readJson(k, null));
// Runs fn with each key read at most once; the reads come fresh again for the next call.
export function batch(fn) { const outer = memo; memo ??= new Map(); try { return fn(); } finally { memo = outer; } }
const count = a => (Array.isArray(a) ? a.filter(n => Number(n) > 0).length : 0);
const num = (v, max) => (Number.isFinite(v) ? Math.max(0, Math.min(max, Math.trunc(v))) : 0);
// Totals come from the catalogue (`of`), which a test keeps equal to each game's own level count.
const OF = Object.fromEntries([...SMALL, ...LEFT].filter(game => game.of).map(game => [game.slug, game.of]));
// How many of levels 1..of (from: 0 for a list counted from 0) pass ok, in an object or array keyed by level number.
const won = (saved, of, ok = v => Number(v) > 0, from = 1) => { let k = 0; if (saved && typeof saved === 'object') for (let n = from; n < from + of; n++) if (ok(saved[n])) k++; return k; };
const levels = (slug, n) => { const of = OF[slug]; const score = num(n, of); return { score, of, finished: score >= of }; };
const P = {
  // Three for each day with flowers, plus the flowers of the last such day (three at most). On the day of the
  // last flower that is the same number as before 2026-12-08 (when it counted the local day's flowers, so the score fell
  // at local midnight and a stop opened before it read as unmoved), and it never falls without a flower taken away.
  thankful() { const d = J('thankful:v1')?.days || {}; const days = Object.keys(d).filter(k => Array.isArray(d[k]) && d[k].length).sort(); const last = days.length ? d[days[days.length - 1]].length : 0; const now = d[localDay()]?.length || 0; return { score: days.length * 3 + Math.min(3, last), today: now >= 3 }; },
  pitch() { const s = J('pitch:v1') || {}; return { score: num(s.played, 1e6) + Object.keys(s.daily || {}).length }; },
  // `completed` (garden 10 flowered, from before gardens 11-30), the next garden open, and the fewest cuts kept per garden
  'night-channels'() { const of = OF['night-channels'], s = J('night-channels:save') || {}, g = J('night-channels:gardens') || {}; const n = Math.max(s.completed === true ? 10 : 0, num(s.unlocked, of) - 1, Object.keys(g).length); const done = g[of] !== undefined; return { score: done ? of : Math.min(of, n), of, finished: done }; },
  ring() { const s = J('ring:v1') || {}; return { score: num(s.nights, 1e6), finished: num(s.dawns, 1e6) > 0 }; },
  // A garden score (best) is play too, but not a bed: the count stays the beds cleared.
  'night-sand'() { const s = J('night-sand:save'); return { ...levels('night-sand', s?.completed), ...(Number(s?.best) > 0 ? { played: true } : {}) }; },
  // nights 1-8 keep their stars in night-bells:save, nights 9 on in night-bells:more (2026-11-24)
  'night-bells'() { return levels('night-bells', count(J('night-bells:save')?.stars) + count(J('night-bells:more')?.stars)); },
  'night-podwire'() { const of = OF['night-podwire'], s = J('night-podwire:progress') || {}, b = J('night-podwire:book') || {}; const six = s.complete === true ? 6 : Math.max(0, num(s.next, 6) - 1); return levels('night-podwire', b.done === true ? of : Math.max(six, num(b.reached, of) - 1)); },
  'night-saltplate'() { return levels('night-saltplate', J('night-saltplate:save')?.cleared); },
  // the highest plate reached, a plain number; since 2026-11-24 the last plate's clear writes night-splitlight:done. A
  // fewest-turns record for the last plate (night-splitlight:best { <plate>: turns }) is a clear too, when :done failed to save.
  'night-splitlight'() {
    const of = OF['night-splitlight'], best = J('night-splitlight:best');
    const last = R('night-splitlight:done') === '1' || Number(best?.[of]) > 0;
    const reached = last ? of : num(once('n night-splitlight:plate', () => readNumber('night-splitlight:plate', 1)), of) - 1;
    const skipped = J('night-splitlight:skipped');
    const gaps = Array.isArray(skipped) ? new Set(skipped.filter(n => Number.isInteger(n) && n >= 1 && n <= reached && !Number.isFinite(best?.[n]))).size : 0;
    return levels('night-splitlight', reached - gaps);
  },
  'wild-pour'() { return levels('wild-pour', count(J('wild-pour:save')?.stars)); },
  // classic rounds keep wild2-face-shift:save; booth runs (the default game since 2026-11-24) count in wild2-face-shift:booth
  'wild2-face-shift'() { const s = J('wild2-face-shift:save') || {}, b = J('wild2-face-shift:booth') || {}; return { score: num(s.runs, 1e6) + num(b.runs, 1e6), finished: count(s.stars) >= 4 }; },
  // a filed print keeps its pigment under night-rubbing:proof:<n>, so the last print's filing shows too. The deeper sheet
  // (deep.js, the default page since 2026-11-26) keeps night-rubbing:save at plate 6 at most, opens later plates in
  // night-rubbing:more, and keeps each lifted plate in night-rubbing:deep by way (survey, name, craft), counted from 0;
  // it writes a proof only when the print would file on the classic page too.
  'night-rubbing'() {
    // The plates done, as one set of plate numbers 1..of, whichever way each was done: a filed proof, a plate lifted in
    // any way, or the plates below the one open. Prints (night-rubbing:print:<n>[:<way>]) are pictures, not progress.
    const of = OF['night-rubbing'], done = new Set(); for (let n = 1; n <= of; n++) if (R('night-rubbing:proof:' + n) !== null) done.add(n);
    const d = J('night-rubbing:deep');
    if (d && typeof d === 'object') for (const way of ['survey', 'name', 'craft']) for (const k of Object.keys(d[way] && typeof d[way] === 'object' ? d[way] : {})) { const n = Number(k); if (Number.isInteger(n) && n >= 0 && n < of) done.add(n + 1); }
    const open = Math.max(num(J('night-rubbing:save')?.unlocked, of), num(J('night-rubbing:more')?.unlocked, of)) - 1;
    for (let n = 1; n <= open; n++) done.add(n);
    return levels('night-rubbing', done.size);
  },
  // The ten that joined on 2026-11-29, read 2026-11-29 from each game's code. A level counts when it was won, never
  // when it is only open. Stars are 1..3 per level number unless said otherwise.
  fixit() { return levels('fixit', won(J('fixit-save')?.levels, OF.fixit)); },
  ducklings() { return levels('ducklings', won(J('ducklings-save')?.stars, OF.ducklings)); }, // stages 1..40; 0 is no stage
  alibi() { return levels('alibi', won(J('alibi-save')?.stars, OF.alibi)); },
  borrowed() { return levels('borrowed', won(J('borrowed-save')?.book?.stars, OF.borrowed)); }, // the case book; 0 stars is unsolved
  // best stars per level won (there since the first version); opened is not read: a ?level= link can win a later level
  // and raise it past levels never played
  grapevine() { return levels('grapevine', won(J('grapevine-save')?.best, OF.grapevine)); },
  harvest() { return levels('harvest', count(J('harvest-save')?.stars)); }, // fields 1..12 as an array; later fields are endless
  // The ladder's ranks 0..7 in their own key; a rank counts once a match against it was won. A first-version player
  // starts above rank 0 (ladder.js topFromOld) and never plays the ranks under it; winning the final (rank 7) finishes.
  duel() { const of = OF.duel, r = J('duel-ladder')?.ranks || {}, ok = o => Number(o?.won) > 0; return levels('duel', ok(r[of - 1]) ? of : won(r, of, ok, 0)); },
  // unlocked stops at 20, so the last evening shows only in the stars key: { <n>: bit mask }, written on a win (0 is a win
  // with no star)
  flock() { const of = OF.flock, st = J('night-flock-2:stars') || {}, ok = v => Number.isInteger(v); return levels('flock', ok(st[of]) ? of : Math.max(won(st, of, ok), num(J('night-flock-2:save')?.unlocked, of) - 1)); },
  // night-vine:save is the first version's ten beds; night-vine:garden the fifteen. A bed is through at 2 stars (one star
  // reaches the window but does not open the next bed); unlocked stops at 15.
  vine() { const of = OF.vine, g = J('night-vine:garden') || {}, ok = v => Number(v) >= 2; return levels('vine', ok(g.stars?.[of]) ? of : Math.max(won(g.stars, of, ok), num(g.unlocked, of) - 1, num(J('night-vine:save')?.unlocked, 10) - 1)); },
  sling() {
    const old = J('sling-save');
    const garden = levels('sling', won(J('sling-gardens')?.g, OF.sling, undefined, 0));
    // Old lessons count as play without filling in the gardens.
    return !garden.score && (num(old?.level, 14) > 0 || num(old?.best, 1e9) > 0 || count(old?.stars) > 0) ? { ...garden, played: true } : garden;
  },
  // fires maps each won fire's id to the goals met (progress.js); a win with no goal is an empty list, still a win.
  bucketline() { const of = OF.bucketline, f = J('bucketline:brigade')?.fires; return levels('bucketline', f && typeof f === 'object' ? Math.min(of, Object.values(f).filter(Array.isArray).length) : 0); },
  // Two Advisors: advisors:prefs `seasons` counts every season finished, in any village (index.html finishSeason); a new
  // village starts the season save over but not this count. The season save (advisors:season:v3, else the older v2, v1;
  // sim.js SAVE_KEY, OLD_KEYS) lists the seasons begun, so a save with n seasons has finished n - 1, for a player from
  // before the count. Whether the last season is done needs a replay of the sim, so the card never says Finished.
  advisors() { const save = ['advisors:season:v3', 'advisors:season:v2', 'advisors:season:v1'].map(J).find(s => s && typeof s === 'object'), begun = Array.isArray(save?.seasons) ? save.seasons.length : 0; return { score: Math.max(num(J('advisors:prefs')?.seasons, 1e6), num(begun - 1, 8)) }; },
  // Body Defense counts three campaign marks per place. Adding the eye in 0.5.0 brings the total to 15, so a complete
  // 0.4.0 campaign reads 12 of 15. See CAMPAIGN_KEY and MARKS in defence/campaign.js and ORDER in defence/sites.js.
  // The game migrates a round 2 win into campaign marks and joins independent award keys.
  defence() {
    const raw = read(camp.CAMPAIGN_KEY), prefs = () => J('defence:prefs');
    const c = camp.readProgress(raw, prefs, read);
    const score = camp.marksTotal(c), of = ORDER.length * camp.MARKS.length;
    if (score > 0) return { score, of, finished: score === of };
    return { score: raw === null || raw === 'null' ? num(prefs()?.runs, 1e6) : 0, finished: false };
  },
  // Know Each Other: pair:prefs `games` counts games played to the end (main.js); a game has no level to finish.
  pair() { return { score: num(J('pair:prefs')?.games, 1e6) }; },
  // The Fox Ate the Moon counts recorded parts, including the two after the first ending (fox/sim.js dawn).
  fox() {
    const save = foxSummary(J('fox:run:v1'));
    return save ? { score: save.completed, of: 9, finished: save.completed === 9, played: true } : { score: 0 };
  },
};
export function progress(slug) { try { return { score: 0, of: null, ...P[slug]?.() }; } catch { return { score: 0, of: null }; } }
export const results = () => { const r = J('hub:results'); return r && typeof r === 'object' ? r : {}; };
export const openedOn = slug => (J('hub:opened') || {})[slug] || null;

// A card's mark: { cls: new | opened | played | finished, key, n?, of? } (key is a word in words.js)
export function mark(slug, earned = false) {
  const p = progress(slug), r = results()[slug];
  if (p.today) return { cls: 'finished', key: 'todayDone' };
  if (p.finished) return { cls: 'finished', key: 'finished' };
  if (p.score > 0 && p.of) return { cls: 'played', key: 'of', n: p.score, of: p.of };
  if (p.score > 0 || p.played || r?.runs > 0 || earned) return { cls: 'played', key: 'played' };
  if (openedOn(slug)) return { cls: 'opened', key: 'opened' };
  return { cls: 'new', key: 'new' };
}

// Save evidence from Pocket games, and from the games that left it: their stickers and their share of a badge stay. Party adds its story saves to the same evidence.
export function pocketProgress() {
  return batch(() => [...SMALL, ...LEFT].filter(({ slug }) => ['played', 'finished'].includes(mark(slug).cls)).map(({ slug }) => slug));
}

// ---------- tonight ----------
const NIGHT = 'hub:c:night', STREAK = 'hub:c:streak';
export const night = () => { const n = readJson(NIGHT, null); return n && n.day === today && n.stops && typeof n.stops === 'object' ? n : { day: today, stops: {} }; };
export function markOpened(slug) { const o = readJson('hub:opened', {}) || {}; o[slug] = today; writeJson('hub:opened', o); }
// The player opens a stop: remember the game's progress now, once per night.
// A tab left open since an earlier UTC day never writes over a later night's record (another tab's, or this one's after
// midnight): the page reloads instead (main.js), and these writes refuse.
const later = key => { const kept = readJson(key, null); return typeof kept?.day === 'string' && kept.day > today; };
export function openStop(slug) {
  if (later(NIGHT)) return;
  const n = night();
  if (!n.stops[slug]) n.stops[slug] = { before: progress(slug).score, at: Date.now() };
  writeJson(NIGHT, n); markOpened(slug);
}
// won: the game reported a win (kit/home.js) after the stop was opened; moved: its progress grew; opened: neither.
export function status(slug) {
  const s = night().stops[slug], r = results()[slug], on = at => Number(at) > 0 && new Date(Number(at)).toISOString().slice(0, 10) === today;
  if (on(r?.wonAt)) return 'won'; // also when played from its own address (2026-12-15)
  if (!s) return on(r?.at) ? 'opened' : null;
  if (r && Number(r.wonAt) >= (Number(s.at) || 0) && Number(r.wonAt) > 0 && s.at) return 'won';
  if (progress(slug).score > (Number(s.before) || 0)) return 'moved';
  return 'opened';
}
export const SIGN = { won: '★', moved: '✦', opened: '○' };
export const signs = set => set.map(game => SIGN[status(game.slug)] ?? '·').join('');
// Counts a night once, when all three are opened, and says whether this call is the one that completed the night.
// The home shows no streak and no day count (no-compulsion rule, docs/community.md); the record stays for the lab
// event and the first-visit check, in its existing format.
export function streak(set) {
  const s = readJson(STREAK, null) || { last: null, run: 0, best: 0 };
  let completed = false;
  if (set.every(game => status(game.slug)) && s.last !== today) {
    s.run = s.last === dayBefore(today) ? (Number(s.run) || 0) + 1 : 1; s.best = Math.max(Number(s.best) || 0, s.run); s.last = today;
    writeJson(STREAK, s); completed = true;
  }
  const alive = s.last === today || s.last === dayBefore(today);
  return { run: alive ? Number(s.run) || 0 : 0, best: Number(s.best) || 0, last: s.last, completed };
}
// Tonight's three as the player first saw them. Adding a game no longer changes a day's draw (stable picks, above), but a
// removed game or a changed kind still can, and a night already begun keeps its games. A kept game that has left the catalogue gives way to tonight's new draw for its kind.
const THREE = 'hub:small:three';
export function tonightFor(day) {
  const now = threeFor(day), kept = readJson(THREE, null);
  if (!kept || kept.day !== day || !Array.isArray(kept.three) || kept.three.length !== KINDS.length) return now;
  return kept.three.map((slug, i) => drawn(day).find(game => game.slug === slug && game.kind === KINDS[i]) ?? now[i]);
}
export function keepTonight(day, set) { const kept = readJson(THREE, null); if (kept?.day !== day && !(typeof kept?.day === 'string' && kept.day > day)) writeJson(THREE, { day, three: set.map(game => game.slug) }); }

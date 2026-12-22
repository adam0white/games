// Body Defence: one site of the campaign as a pure seeded simulation. No window, no clock, no Math.random: it runs the
// same in the page and in Node (bots.mjs, check.mjs). The page calls step() at a fixed rate and draws the state.
//
// Inputs are only what a player can do (act):
//   { t: 'open', n, kind }   open a pool of kind 'eat' | 'rush' | 'mark' | 'help' at spot n (the kinds the site offers)
//   { t: 'grow', n, br }     grow the pool at spot n (two times at most); where the site has branches the second
//                            growth takes br: 'a' | 'b'
//   { t: 'signal', n }       cytokine signal at the pool at spot n (once every 20 s per pool)
//   { t: 'aim', x, y }       where the collector rests
//   { t: 'call' }            between waves: call the next wave now, for a little protein (more the earlier)
//   { t: 'sell', n }         0.3.3: close the pool at spot n; half of what it cost comes back (rounded down)
//   { t: 'swap', n, kind }   0.3.3: change the pool at spot n into another kind at the same size, for the new pool's
//                            price less what a sale would give back
// retry(s) gives a lost run back as it was when its last calm began (the second chance).
// The whole state is plain JSON (the random source is a number in it), so a save is the state itself.
import { gradient } from '../kit/curve.js';
import { share } from '../kit/econ.js';
import { follow } from '../kit/feel.js';
import { fnv1a, mulberry32 as rng } from '../kit/seed.js';
import { SITES, CLASSIC_WAVES, ORDER, siteOf, WILD_SITES } from './sites.js';

export { SITES, ORDER, siteOf };
export const SAVE_KEY = 'defence:run:v1';   // rounds 1 and 2: read, never written with a new shape
export const SAVE_VERSION = 1;
export const RUN_KEY = 'defence:run:v2';    // campaign runs
export const RUN_VERSION = 2;
export const DT = 0.05;                 // seconds per tick
export const TPS = 20;                  // ticks per second
export const WORLD = { w: 360, h: 600 };
export const HOME = { x: 180, y: 548, r: 26 };
export const VITALITY = 22; // rounds 1 and 2
export const START_PROTEIN = SITES.gut.prot;
export const FIRST_WAVE_AT = SITES.gut.firstAt; // seconds after the run begins
export const CALM = SITES.gut.calm;             // seconds between waves
export const SIGNAL_FROM = 3; // the wave from which signalling is offered on site 1 (1-based)

// The gut's map and its round 2 waves under their old names (exports only grow).
export const LANES = SITES.gut.lanes;
export const NICHES = SITES.gut.niches;
export const NICHE_R = 26;
export const HOSTS = SITES.gut.hosts;
export const WAVES = CLASSIC_WAVES;

export const KINDS = ['eat', 'rush', 'mark'];
export const ALL_KINDS = ['eat', 'rush', 'mark', 'help'];
export const COST = { eat: 5, rush: 4, mark: 5, help: 6 };
export const GROW = [6, 9];             // the first and second growth
export const RANGE = [72, 90, 108];     // by level
const EAT = { cap: [1, 1, 2], speed: 36, dps: 7, rest: 2, regen: 8, cleanse: 3, glut: 2, vsCluster: 3 };
const RUSH = { cap: [3, 4, 6], speed: 112, burst: 22, regen: [3.6, 2.8, 2.0], vsFungus: 0.3, netCap: 4, netRegen: 2.6 };
const MARK = { every: [1.3, 1.0, 0.8], speed: 150, hit: 3, touch: 0.5, tag: 3, slow: 0.5, amp: 1.5, cloudEvery: 1.1, cloudR: 28, cloudTag: 5 };
const HELP = { rate: [1.35, 1.5, 1.65], range: [125, 140, 155] };
// How far a pool reaches: a helper's ring is wider (it reaches pools, not pathogens).
export const rangeOf = p => p.kind === 'help' ? HELP.range[p.lv] : RANGE[p.lv];
const NET = { r: 24, secs: 3, slow: 0.5 };
const HOT = { r: 100, secs: 12, cd: 20, rate: 2.0, move: 1.5, hold: 0.6, burn: 0.045 };
export const SIGNAL = HOT;
export const BREATH = { secs: 12, swing: 0.55 };
export const TEARS = { clear: 20 };
const GATHER = 40;                      // rounds 1 to 3.0: the collector picks up drops this near its resting spot
const RING = 110;                        // 0.3.1: it gathers everything inside this ring around its resting spot, and walks home by itself
export const REST = [180, 404];         // where it rests before the player says otherwise
export const FIRST_AFTER = 12, FIRST_CAP = 75; // the first wave comes this long after the first pool; with no pool, after the cap
const RETRY_CALM = 20;                  // a second chance begins this long before its wave (0.3.3: 20 s, time to sell and change; before: 8)
const DROP_LIFE = 30, CARRY = 3, COLLECTOR_RATE = 1.6, COLLECTOR_TOP = 50;
const FUNGUS_DRAG = 0.5;               // a held fungus moves at this share of its speed
const HOST_EVERY = 16, INCUBATE = 7, SHED_EVERY = 6, SHEDS = 5, SCAR = 2;
// 0.4.0 Mend: protein repairs tissue. Tap a tissue cell that no pathogen sits on and pay. A whole cell gives back 1
// tissue (only while tissue is missing); a scarred cell is whole again and gives back up to what its scar cost. Paid in
// a wave, the tissue is back when that wave is over (`stats.owed`); paid between waves, at once. The mended cell skips
// its next gift of protein (`skip` on the cell). The price is 12, then 3 more with each mend in the place, at most 21.
// From wave 1. A whole-cell mend changes nothing else in the run: the random stream and the ids go on as they would.
// Known bad, for check.mjs and bots.mjs: `mendFree` (price 0), `mendFlat` (always the first price), `noMend` (the
// rule off), `mendAny` (also a cell a pathogen holds), `mendNow` (tissue at once in a wave), `mendFeeds` (no gift skipped).
// 0.4.0 Sent ahead: protein left unspent when the place before was held, 1 for every 5 and at most 6 (campaign.js
// counts it), is starting protein here beside the marks' supply. Known bad: `sendAll` (every unspent protein, at most 60).
export const SENT_MAX = 6;
const sentIn = opts => opts.classic ? 0 : Math.max(0, Math.min(opts.sendAll ? 60 : SENT_MAX, opts.sent | 0));
export const MEND = { base: 12, step: 3, cap: 21, skip: 1, gain: 1 }; // the price: 12, 15, 18, then 21 for every later mend in the place
export const mendCost = s => s.opts.mendFree ? 0 : Math.min(MEND.cap, MEND.base + MEND.step * (s.opts.mendFlat ? 0 : s.stats.mends ?? 0));
export const mendGain = (s, h) => { const q = s.hosts[h]; return q ? Math.max(0, Math.min(q.inf === 3 ? SCAR : MEND.gain, siteFor(s).vit - s.vit - (s.stats.owed ?? 0))) : 0; };
export function mendable(s, h) { const q = Number.isInteger(h) ? s.hosts[h] : null; return !done(s) && modern(s) && !s.opts.noMend && (s.wave >= 1 || !!s.opts.mendWave0) && !!q && (q.inf === 0 || q.inf === 3 || !!s.opts.mendAny) && (q.inf === 3 || mendGain(s, h) >= MEND.gain - 1e-9); }
// tissue mended during a wave is owed until that wave is over (stats.owed: an optional field, like `cool`)
export const owedOf = s => s.stats.owed ?? 0;
function settle(s, quiet = false) { const n = owedOf(s); if (n > 0) { s.vit += n; s.stats.owed = 0; s.stats.mended = (s.stats.mended ?? 0) + n; if (!quiet) s.ev.push({ e: 'mended', n }); } }
export const canMend = (s, h) => mendable(s, h) && s.prot >= mendCost(s);
// A fully grown board can spend on a short patrol at the vessel. The patrol can prevent one point of leak damage.
export const GUARD = { cost: 4, secs: 14, cooldown: 20 };
// 0.6.1: when the Shield unlocks is a setting, stored in the run as opts.shield so a run keeps the rule it began with.
// `full` (and a run without the field, every run before 0.6.1): every spot has a pool and every pool is fully grown.
// `one`: any one pool is fully grown. `wave`: from wave SHIELD_WAVE on, whatever stands.
export const SHIELD_RULES = ['full', 'one', 'wave'];
export const SHIELD_WAVE = 3;
export const shieldRule = s => SHIELD_RULES.includes(s.opts?.shield) ? s.opts.shield : 'full';
export const shieldUnlocked = s => {
  const rule = shieldRule(s);
  return rule === 'wave' ? s.wave >= SHIELD_WAVE : rule === 'one' ? s.pools.some(p => p?.lv === 2) : s.pools.every(p => p?.lv === 2);
};
export const guardReady = s => modern(s) && !s.opts.noGuard && s.phase === 'wave' && shieldUnlocked(s);
export const guardWait = s => s.guard ? Math.max(0, (s.guard.at + GUARD.cooldown * TPS - s.tick) / TPS) : 0;
export const guardLeft = s => s.guard && !s.guard.used ? Math.max(0, (s.guard.at + GUARD.secs * TPS - s.tick) / TPS) : 0;
export const canGuard = s => guardReady(s) && !guardWait(s) && s.prot >= GUARD.cost;
export const TRAITS = ['quick', 'patient', 'keen', 'cool', 'deep'];
const TRAIT = { quick: 1.25, patient: 0.5, keen: 5, cool: 0.6, deep: 4 };
export const WHOLE = 0.6;               // the Whole mark: tissue kept
export const LEAN = 5;                  // the Lean mark: pools opened at most
export const CALM_BURN = 1;             // the Calm mark: tissue lost to inflammation at most

// Pathogen kinds: health, speed, radius, cost on reaching the vessel, protein dropped when cleared.
export const FOES = {
  bac: { hp: 30, speed: 22, r: 9, leak: 1, drop: 1 },
  vir: { hp: 6, speed: 32, r: 4.5, leak: 1, drop: 0 },
  fun: { hp: 220, speed: 10, r: 19, leak: 3, drop: 4 },
  cap: { hp: 44, speed: 20, r: 9.5, leak: 1, drop: 1 },   // a slick coat until a marker's puff strips it
  clu: { hp: 32, speed: 19, r: 12, leak: 2, drop: 2 },    // a rusher's burst breaks it into three small ones
  coc: { hp: 7, speed: 34, r: 5, leak: 1, drop: 0 },      // one of the small ones
};
const SPLIT = 3;
const memKind = k => k === 'coc' ? 'clu' : k;
// What each kind of pool can do about each kind of pathogen: 2 its job, 1 it helps, 0 it cannot. The page's cards, the
// wave preview and the end card's advice all read this one table, and check.mjs holds it against the rules below.
export const VERSUS = {
  eat: { bac: 1, vir: 0, fun: 2, cap: 0, clu: 2, coc: 1 },
  rush: { bac: 2, vir: 0, fun: 0, cap: 0, clu: 1, coc: 2 },
  mark: { bac: 0, vir: 2, fun: 0, cap: 2, clu: 0, coc: 1 },   // 0.3.1: a puff kills a virus and strips a coat; anything bigger it only tags
  help: { bac: 1, vir: 1, fun: 1, cap: 1, clu: 1, coc: 1 },
};

// One gradient for every scalar difficulty touches (principles §1): pathogen health and speed, read at the site's
// base plus the wave (0-based). A later site starts further along; late steps are small on purpose.
export const GRADE = gradient({ half: 2 }, {
  hp: { start: 1, limit: 2.4, rate: 1, hard: [1, 2.6] },
  speed: { start: 1, limit: 1.3, rate: 1, hard: [1, 1.4] },
});

// ---------------------------------------------------------------- randomness
export { rng }; // kit/seed.js
function rand(s) { s.r = (s.r + 0x6d2b79f5) >>> 0; let t = s.r; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }

// ---------------------------------------------------------------- geometry, per site
const GEO = new Map();
function geo(id) {
  if (!GEO.has(id)) {
    const site = siteOf(id);
    const paths = site.lanes.map(pts => { const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return { pts, cum, len: cum.at(-1) }; });
    const g = { site, paths, hostD: [] };
    GEO.set(id, g);
    g.hostD = site.hosts.map(([x, y, lane]) => nearestD(g, lane, x, y));
  }
  return GEO.get(id);
}
function atG(g, lane, d) {
  const { pts, cum } = g.paths[lane];
  let i = 1; while (i < pts.length - 1 && cum[i] < d) i++;
  const u = Math.max(0, Math.min(1, (d - cum[i - 1]) / (cum[i] - cum[i - 1])));
  return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * u, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * u];
}
function nearestD(g, lane, x, y) { let best = 0, bd = Infinity; for (let d = 0; d <= g.paths[lane].len; d += 4) { const [px, py] = atG(g, lane, d); const q = (px - x) ** 2 + (py - y) ** 2; if (q < bd) { bd = q; best = d; } } return best; }
export const laneLength = (lane, id = 'gut') => geo(id).paths[lane].len;
export const at = (lane, d, id = 'gut') => atG(geo(id), lane, d);
// A run begun under rounds 1 and 2 keeps the gut exactly as it was then (22 tissue, signal from wave 3, the old waves).
const CLASSIC = { ...SITES.gut, vit: 22, signalFrom: 3, waves: CLASSIC_WAVES, ring: undefined, feed: undefined, rest: undefined, col: undefined };
export const wildRun = s => s?.opts?.wild === true && !s.opts.classic;
export const siteFor = s => s.opts?.classic ? CLASSIC : (wildRun(s) && s.opts.noWild !== s.site ? WILD_SITES[s.site] : null) ?? siteOf(s.site);
export const wavesOf = s => siteFor(s).waves;
export const waveCount = s => wavesOf(s).length;
// 0.3.1 rules: every run but one continued from rounds 1 and 2. `noEase` is the known-bad switch for the first-minute changes.
const modern = s => !s.opts.classic;
export const feedOf = s => (eased(s) && siteFor(s).feed) || HOST_EVERY; // seconds between a tissue cell's gifts of protein
const eased = s => modern(s) && !s.opts.noEase;
// 0.3.1 (C1): each trait is a trade. What it costs (off with noTrade; classic runs keep the round 2 traits):
// quick: eaters rest x1.5; patient: rushers regrow x0.85 as fast; keen: markers puff x0.75 as often;
// cool: signalled cells work x1.3, not x2; deep: the run starts with 3 more protein, and the collector walks x0.9 as fast.
export const TRADE = { quick: 1.3, patient: 0.85, keen: 0.82, cool: 1.3, deep: 3, deepWalk: 0.9 };
const costs = (s, trait) => has(s, trait) && modern(s) && !s.opts.noTrade;
export const signalSecs = () => HOT.secs;
export const signalRate = s => hotRate(s);
const hotRate = s => costs(s, 'cool') ? TRADE.cool : HOT.rate;
const has = (s, trait) => !!s.opts.traits && !s.opts.noTraits && s.opts.traits.includes(trait);

// ---------------------------------------------------------------- a new run
// The page used unsigned 32-bit seeds. Reserve the next range for independent waves
// so a recorded seed, save or retry identifies its rules without another save field.
const INDEPENDENT_WAVES = 2 ** 32;
export function newRun(seed = 1, opts = {}, siteId = 'gut') {
  return runFromSeed(opts.classic ? seed : INDEPENDENT_WAVES + (seed >>> 0), opts, siteId);
}

// Use the exact seed recorded by the page, including for pre-split replays.
export function runFromSeed(seed, opts = {}, siteId = 'gut') {
  const site = siteFor({ site: siteId, opts });
  return {
    v: RUN_VERSION, site: site.id, seed, r: ((seed >>> 0) * 2654435761) >>> 0, opts: { ...opts }, tick: 0, id: 1,
    phase: 'calm', wave: 0, next: site.firstAt * TPS, queue: [],
    vit: site.vit, prot: site.prot + Math.max(0, Math.min(3, opts.supply | 0)) + sentIn(opts) + (!opts.classic && !opts.noTraits && !opts.noTrade && opts.traits?.includes('deep') ? TRADE.deep : 0),
    pools: site.niches.map(() => null),
    cells: [], foes: [], puffs: [], drops: [], nets: [],
    hosts: site.hosts.map(([x, y, lane], i) => ({ x, y, lane, inf: 0, timer: HOST_EVERY * TPS * (0.4 + 0.15 * i), shed: 0, cleanse: 0 })),
    col: opts.classic || opts.noEase ? { x: HOME.x, y: HOME.y - 30, ax: HOME.x, ay: HOME.y - 30, carry: 0 } : { x: HOME.x, y: HOME.y - 30, ax: ((!opts.oldLand && site.rest) || REST)[0], ay: ((!opts.oldLand && site.rest) || REST)[1], carry: 0 },
    mem: { bac: 0, vir: 0, fun: 0, cap: 0, clu: 0 },
    stats: { gathered: 0, spent: 0, bound: 0, leaks: 0, burned: 0, signals: 0, infectedSecs: 0, leakBy: { bac: 0, vir: 0, fun: 0 }, scars: 0, called: 0, cleansed: 0, cleared: 0, opened: 0, grown: 0, firstOpen: null, waveAt: [], leakLane: [], leakWave: [], faded: 0, retries: 0, split: 0 },
    cp: null, ev: [],
    ...(!opts.classic && site.films ? { films: site.films.map(f => ({ up: f.from === 0, t: 0 })) } : {}),
  };
}
export const done = s => s.phase === 'won' || s.phase === 'lost';
export const vitOf = s => siteFor(s).vit;

// ---------------------------------------------------------------- inputs
export function canOpen(s, n, kind) { const site = siteFor(s); return !done(s) && (Number.isInteger(n) || !!s.opts.anySpot) && n >= 0 && n < site.niches.length && !s.pools[n] && site.kinds.includes(kind) && s.prot >= COST[kind]; }
export const branching = s => !!siteFor(s).branches && !s.opts.classic && !s.opts.noBranch;
// The cheapest thing the board still offers: a rusher pool while a spot is empty, else (0.3.2) the smallest growth. Null when nothing is left.
export function cheapest(s) { if (s.pools.some(p => !p)) return COST.rush; if (s.opts.aidSpots || !siteFor(s).aid?.[2]) return null; const g = s.pools.filter(p => p && p.lv < 2).map(p => GROW[p.lv]); return g.length ? Math.min(...g) : null; }
export function canGrow(s, n) { const p = s.pools[n]; return !done(s) && !!p && p.lv < 2 && s.prot >= GROW[p.lv]; }
// 0.3.3: a pool can be sold or changed, at any time. A sale gives back SELL of what the pool cost (opening and
// growths), rounded down. A change costs what the same pool of the new kind would, less that refund; the size stays.
// A run begun under rounds 1 and 2 has neither (it keeps the rules it began on).
export const SELL = 0.5;
export const worth = p => COST[p.kind] + (p.lv >= 1 ? GROW[0] : 0) + (p.lv >= 2 ? GROW[1] : 0);
export const sellFor = p => Math.floor(worth(p) * SELL);
export const swapCost = (p, kind) => worth({ kind, lv: p.lv }) - sellFor(p);
export function canSell(s, n) { return !done(s) && modern(s) && !s.opts.noSell && Number.isInteger(n) && !!s.pools[n]; }
export function canSwap(s, n, kind) { const p = s.pools[n]; return canSell(s, n) && kind !== p.kind && siteFor(s).kinds.includes(kind) && s.prot >= swapCost(p, kind); }
// Its cells leave with it: what they held walks on, and puffs in the air are lost.
function clear(s, n) {
  const mine = new Set(s.cells.filter(c => c.n === n).map(c => c.id));
  for (const f of s.foes) if (f.held && mine.has(f.held)) { f.held = 0; f.grip = false; }
  s.cells = s.cells.filter(c => c.n !== n); s.puffs = s.puffs.filter(q => q.n !== n);
}
export const PILE = 4; // protein for calling the next wave on top of the one on the board
// 0.3.1: once every pathogen of a wave has walked in, the next wave can be called on top of it (a real risk, well paid).
export const piling = s => modern(s) && !s.opts.noPile && !!siteFor(s).pile && !s.early && s.phase === 'wave' && !s.queue.length && s.foes.length > 0 && s.wave < waveCount(s);
export const callBonus = s => piling(s) ? PILE : s.stats.legacyPaidCall === s.wave ? 0 : Math.min(3, Math.floor((s.next - s.tick) / TPS / 4));
export function canCall(s) { return !done(s) && !s.early && s.wave > 0 && s.wave < waveCount(s) && (s.phase === 'calm' || piling(s)); }
export function signalOpen(s) { return s.wave >= siteFor(s).signalFrom; }
export function canSignal(s, n) { const p = s.pools[n]; return !done(s) && !!p && signalOpen(s) && s.tick >= p.cd; }
export function act(s, a) {
  if (done(s)) return false;
  const site = siteFor(s);
  if (a.t === 'aim') { if (!s.opts.looseAim && (!Number.isFinite(+a.x) || !Number.isFinite(+a.y))) return false; s.col.ax = Math.max(8, Math.min(WORLD.w - 8, +a.x)); s.col.ay = Math.max(40, Math.min(WORLD.h - 8, +a.y)); return true; }
  if (a.t === 'call') {
    if (!canCall(s)) return false;
    const bonus = Math.max(0, callBonus(s)), over = piling(s);
    s.next = s.tick;
    if (modern(s) && !wildRun(s)) saveBeforeWave(s);
    s.early = true;
    if (over) s.stats.piled = (s.stats.piled ?? 0) + 1;
    s.prot += bonus;
    s.stats.called = (s.stats.called ?? 0) + 1;
    s.ev.push({ e: 'call', bonus, over });
    return true;
  }
  if (a.t === 'open') {
    if (!canOpen(s, a.n, a.kind)) { s.ev.push({ e: 'refuse', n: a.n, why: s.pools[a.n] ? 'taken' : 'protein', need: COST[a.kind] ?? 0 }); return false; }
    s.prot -= COST[a.kind]; s.stats.spent += COST[a.kind]; s.stats.opened++;
    if (s.stats.firstOpen === null) s.stats.firstOpen = s.tick;
    const [x, y] = site.niches[a.n];
    const hot = Math.max(0, ...zonesNow(s).filter(z => Math.hypot(z.x - x, z.y - y) <= HOT.r).map(z => z.until));
    s.pools[a.n] = { kind: a.kind, lv: 0, x, y, regen: 0, fire: 0, hot, cd: s.cool?.[a.n] ?? 0 }; // a spot's signal wait outlives a sale
    if (a.kind === 'eat') addCell(s, a.n, 'eat');
    if (a.kind === 'rush') for (let i = 0; i < 2; i++) addCell(s, a.n, 'rush');
    s.ev.push({ e: 'open', n: a.n, kind: a.kind });
    return true;
  }
  if (a.t === 'grow') {
    if (!canGrow(s, a.n)) { s.ev.push({ e: 'refuse', n: a.n, why: s.pools[a.n]?.lv >= 2 ? 'full' : 'protein', need: s.pools[a.n] ? GROW[s.pools[a.n].lv] ?? 0 : 0 }); return false; }
    const p = s.pools[a.n]; s.prot -= GROW[p.lv]; s.stats.spent += GROW[p.lv]; p.lv++; s.stats.grown++;
    if (p.lv === 2) p.br = branching(s) && a.br === 'b' && p.kind !== 'help' ? 'b' : 'a';
    if (p.kind === 'eat' && count(s, a.n) < eatCap(p)) addCell(s, a.n, 'eat');
    s.ev.push({ e: 'grow', n: a.n, lv: p.lv, br: p.br ?? null, kind: p.kind });
    return true;
  }
  if (a.t === 'mend') {
    if (!canMend(s, a.h)) { s.ev.push({ e: 'refuse', h: a.h, why: mendable(s, a.h) ? 'protein' : 'mend', need: mendCost(s) }); return false; }
    const q = s.hosts[a.h], cost = mendCost(s), gain = mendGain(s, a.h), scar = q.inf === 3;
    s.prot -= cost; s.stats.spent += cost; s.stats.mends = (s.stats.mends ?? 0) + 1; s.stats.owed = (s.stats.owed ?? 0) + gain; if (s.phase === 'calm' || s.opts.mendNow) settle(s, true); // in a wave the tissue is back when that wave is over
    if (scar) { q.inf = 0; q.cleanse = 0; q.shed = 0; q.timer = feedOf(s) * TPS; } q.skip = (q.skip ?? 0) + MEND.skip;
    s.ev.push({ e: 'mend', h: a.h, gain, cost, scar, now: s.phase === 'calm' || !!s.opts.mendNow }); return true;
  }
  if (a.t === 'sell') {
    if (!canSell(s, a.n)) { s.ev.push({ e: 'refuse', n: a.n, why: 'sell' }); return false; }
    const p = s.pools[a.n], back = s.opts.sellAll ? worth(p) : sellFor(p);
    clear(s, a.n); if (!s.opts.sellCool) (s.cool ??= {})[a.n] = p.cd; s.pools[a.n] = null;
    s.prot += back; s.stats.sold = (s.stats.sold ?? 0) + 1; s.stats.back = (s.stats.back ?? 0) + back; (s.stats.soldBy ??= {})[p.kind] = (s.stats.soldBy[p.kind] ?? 0) + 1;
    s.ev.push({ e: 'sell', n: a.n, kind: p.kind, back });
    return true;
  }
  if (a.t === 'guard') {
    if (!canGuard(s)) return false;
    s.prot -= GUARD.cost; s.stats.spent += GUARD.cost;
    s.guard = { at: s.tick, used: false };
    s.ev.push({ e: 'guard', cost: GUARD.cost });
    return true;
  }
  if (a.t === 'swap') {
    if (!canSwap(s, a.n, a.kind)) { s.ev.push({ e: 'refuse', n: a.n, why: s.pools[a.n] && s.pools[a.n].kind !== a.kind && site.kinds.includes(a.kind) && canSell(s, a.n) ? 'protein' : 'swap', need: s.pools[a.n] ? swapCost(s.pools[a.n], a.kind) : 0 }); return false; }
    const p = s.pools[a.n], cost = s.opts.swapFree ? 0 : swapCost(p, a.kind), from = p.kind; // swapFree, swapOpens, shortRetry: known-bad rules for check.mjs
    s.prot -= cost; s.stats.spent += cost; s.stats.swapped = (s.stats.swapped ?? 0) + 1; if (s.opts.swapOpens) s.stats.opened++;
    clear(s, a.n); p.kind = a.kind; p.regen = 0; p.fire = 0; if (p.lv === 2) p.br = a.kind === 'help' ? 'a' : p.br ?? 'a';
    if (a.kind === 'eat') addCell(s, a.n, 'eat');
    if (a.kind === 'rush') for (let i = 0; i < 2; i++) addCell(s, a.n, 'rush');
    s.ev.push({ e: 'swap', n: a.n, kind: a.kind, from, cost });
    return true;
  }
  if (a.t === 'signal') {
    if (!canSignal(s, a.n)) { s.ev.push({ e: 'refuse', n: a.n, why: 'signal' }); return false; }
    const src = s.pools[a.n]; src.cd = s.tick + HOT.cd * TPS; s.stats.signals++;
    for (const p of s.pools) if (p && Math.hypot(p.x - src.x, p.y - src.y) <= HOT.r) p.hot = s.tick + signalSecs(s) * TPS;
    s.zones = (s.zones ?? []).filter(z => z.until > s.tick);
    const free = !!s.opts.teach && modern(s) && s.stats.signals === 1; // the first signal of a player who has never signalled costs nothing
    s.zones.push({ x: src.x, y: src.y, until: s.tick + signalSecs(s) * TPS, n: a.n, ...(free ? { free: true } : {}) });
    s.ev.push({ e: 'signal', n: a.n });
    return true;
  }
  return false;
}
const isB = p => p.lv >= 2 && p.br === 'b';
const eatCap = p => isB(p) ? 1 : EAT.cap[p.lv];
const rushCap = p => isB(p) ? RUSH.netCap : RUSH.cap[p.lv];
const rushRegen = p => isB(p) ? RUSH.netRegen : RUSH.regen[p.lv];
const markEvery = p => isB(p) ? MARK.cloudEvery : MARK.every[p.lv];
function addCell(s, n, kind) { const p = s.pools[n]; s.cells.push({ id: s.id++, kind, n, x: p.x + (rand(s) - 0.5) * 10, y: p.y + (rand(s) - 0.5) * 10, tgt: null, hold: 0 }); }
const count = (s, n) => s.cells.reduce((k, c) => k + (c.n === n), 0);
export const zonesNow = s => (s.zones ?? []).filter(z => z.until > s.tick);
const hotAt = (s, n) => { const p = s.pools[n]; return !!p && p.hot > s.tick; };
const inZone = (s, x, y) => zonesNow(s).some(z => Math.hypot(z.x - x, z.y - y) <= HOT.r);
// A helper pool makes the other pools inside its ring act faster (the largest boost counts once).
// 0.3.1, the helper's blind spot: its help does not add to a signal. A pool in a hot zone works at the signal's rate.
const workRate = (s, hot, help) => modern(s) && !s.opts.helpAll ? (hot ? Math.max(hotRate(s), help) : help) : (hot ? hotRate(s) : 1) * help;
export function helpAt(s, n) {
  const p = s.pools[n]; let best = 1;
  if (!p || p.kind === 'help' || s.opts.noHelp) return 1;
  for (const h of s.pools) if (h && h.kind === 'help' && Math.hypot(h.x - p.x, h.y - p.y) <= HELP.range[h.lv]) best = Math.max(best, HELP.rate[h.lv]);
  return best;
}
// The breath (site rule): a slow sine on every pathogen's speed. Above 1 is the in-breath.
export const breathAt = s => siteFor(s).rule === 'breath' && !s.opts.noBreath ? 1 + BREATH.swing * Math.sin(s.tick / TPS / BREATH.secs * Math.PI * 2) : 1;
// The film (site rule, 0.4.0): a patch on the path. While it stands, nothing can target a pathogen under it. An eater
// pool whose ring reaches the patch peels it (FILM.peel seconds by the pool's level) and it never forms where an eater
// reaches; with no eater in reach it forms again in FILM.grow seconds. A patch with `from` > 0 first forms in the calm
// after that wave. s.films is one { up, t } per patch of the site; t counts toward the next change.
export const FILM = { peel: [9, 7, 5], grow: 20, reach: 10, bare: 30, heal: 0.15 }; // heal: share of full health a second, under a standing patch
export const filmsOf = s => (!s.opts?.classic && !s.opts?.noFilm && siteFor(s).films) || [];
export const filmDue = (s, i) => { const f = filmsOf(s)[i]; return !!f && (s.wave > f.from || (s.wave === f.from && (f.from === 0 || s.phase === 'calm' || !!s.opts.filmEarly))); };
export const peelers = (s, i) => { const f = filmsOf(s)[i]; return f && !s.opts.filmStays ? s.pools.map((p, n) => p && p.kind === 'eat' && Math.hypot(p.x - f.x, p.y - f.y) <= RANGE[p.lv] + FILM.reach ? n : -1).filter(n => n >= 0) : []; };
export const filmReach = (site, n, i, lv = 0) => Math.hypot(site.niches[n][0] - site.films[i].x, site.niches[n][1] - site.films[i].y) <= RANGE[lv] + FILM.reach;
export const under = (s, f) => { const fs = filmsOf(s); for (let i = 0; i < fs.length; i++) if (s.films?.[i]?.up && Math.hypot(f.x - fs[i].x, f.y - fs[i].y) <= fs[i].r) return true; return false; };
function films(s) {
  const fs = filmsOf(s); if (!fs.length || !s.films) return;
  for (let i = 0; i < fs.length; i++) {
    const m = s.films[i], by = peelers(s, i);
    if (m.up) {
      if (s.phase === 'wave') s.stats.filmSecs = (s.stats.filmSecs ?? 0) + DT;
      if (by.length) { m.t += DT; if (m.t >= FILM.peel[Math.max(...by.map(n => s.pools[n].lv))]) { m.up = false; m.t = 0; s.stats.peeled = (s.stats.peeled ?? 0) + 1; s.ev.push({ e: 'peel', i, n: by[0] }); } } else m.t = 0;
    } else if (by.length || !filmDue(s, i)) m.t = 0;
    else { m.t += DT; if (m.t >= FILM.grow) { m.up = true; m.t = 0; s.ev.push({ e: 'film', i }); } }
  }
  // what walks under a standing patch also recovers: hurt above it, it comes out whole
  if (!s.opts.noFilmHeal && s.films.some(m => m.up)) for (const f of s.foes) if (!f.dead && !f.gone && f.hp < f.max && under(s, f)) f.hp = Math.min(f.max, f.hp + f.max * FILM.heal * DT);
}
// Which gaps are open in wave w (0-based)?
export const openLanes = (s, w = Math.max(0, s.wave - (s.phase === 'wave' ? 1 : 0))) => { const site = siteFor(s); return (!s.opts.classic && site.open?.[Math.min(w, site.open.length - 1)]) || site.lanes.map((_, i) => i); };

// Damage against a kind, after memory: 1 + 0.6 × share(kills, 8) = 1 + 0.6 × kills / (kills + 8).
export const memoryOf = (s, kind) => s.opts.noMemory ? 1 : 1 + 0.6 * share(s.mem[memKind(kind)] ?? 0, 8);
function hurt(s, f, amount, by) {
  f.hp -= amount * memoryOf(s, f.k) * (f.tag > s.tick ? MARK.amp : 1);
  if (f.hp <= 0 && !f.dead) {
    f.dead = true; s.mem[memKind(f.k)] = (s.mem[memKind(f.k)] ?? 0) + 1; s.stats.cleared++;
    const split = f.k === 'clu' && by === 'rush' && !s.opts.noSplit;
    for (let i = 0; i < FOES[f.k].drop - (split ? 1 : 0); i++) s.drops.push({ id: s.id++, x: f.x + (rand(s) - 0.5) * 16 * (i > 0), y: f.y + (rand(s) - 0.5) * 16 * (i > 0), age: 0 });
    if (split) {
      const g = GRADE.at(siteFor(s).base + Math.max(0, s.wave - 1));
      for (let i = 0; i < SPLIT; i++) spawn(s, 'coc', f.lane, Math.max(0, f.d + (i - 1) * 9), FOES.coc.hp * g.hp, FOES.coc.speed * g.speed);
      s.stats.split = (s.stats.split ?? 0) + 1;
    }
    s.ev.push({ e: 'clear', k: f.k, x: f.x, y: f.y, split });
  }
}
export const foeRadius = f => FOES[f.k].r * Math.max(0.42, Math.sqrt(Math.max(0, f.hp) / f.max));

// ---------------------------------------------------------------- one tick
export function step(s) {
  if (done(s)) return;
  s.tick++;
  if (s.guard && !s.guard.used && s.tick === s.guard.at + GUARD.secs * TPS) s.ev.push({ e: 'guardExpired' });
  waves(s);
  // the teaching place never leaves a newcomer with nothing to do: in its first waves, a stretch of `aid[1]` seconds
  // with an empty spot and less than the cheapest pool costs ends with the marrow making the protein up to that cost
  // First aid (sites.js `aid`: [last wave, seconds]): in a place's early waves, after that long with nothing affordable
  // (no spot to open, no pool to grow), protein is topped up to the cheapest of them. 0.3.2: it counts growths too.
  { const aid = eased(s) && !s.opts.noAid && !oldLand(s) && siteFor(s).aid, least = aid && s.wave >= 1 && s.wave <= aid[0] ? cheapest(s) : null;
    if (least !== null && s.prot < least) { s.dry = (s.dry ?? 0) + 1; if (s.dry >= aid[1] * TPS) { s.ev.push({ e: 'aid', n: least - s.prot }); s.stats.aid = (s.stats.aid ?? 0) + least - s.prot; s.prot = least; s.dry = 0; } } else if (s.dry) s.dry = 0; }
  const finalWaveCleared = s.phase === 'wave' && s.wave >= waveCount(s) && !s.queue.length && !s.foes.length;
  hosts(s);
  foes(s);
  films(s);
  cells(s);
  puffs(s);
  collector(s);
  // inflammation: each burning zone costs tissue
  const zs = zonesNow(s);
  const paid = zs.filter(z => !z.free).length;
  if (paid && !s.opts.noInflame) { const burn = HOT.burn * (has(s, 'cool') ? TRAIT.cool : 1) * DT * paid; s.vit -= burn; s.stats.burned += burn; }
  s.foes = s.foes.filter(f => !f.dead && !f.gone);
  if (s.nets?.length) s.nets = s.nets.filter(q => q.until > s.tick);
  { const before = s.drops.length; s.drops = s.drops.filter(d => d.age < DROP_LIFE * TPS); if (s.stats.faded !== undefined) s.stats.faded += before - s.drops.length - (s._picked ?? 0); s._picked = 0; }
  if (s.vit <= 0) { s.vit = 0; s.phase = 'lost'; s.ev.push({ e: 'lost', wave: s.wave }); }
  else if (finalWaveCleared && !s.foes.length) {
    if (!s.opts.noWonSettle) settle(s); s.phase = 'won'; s.ev.push({ e: 'won' }); // tissue mended in the last wave arrives at the win
  }
}
export function runFor(s, seconds) { for (let i = 0; i < seconds * TPS && !done(s); i++) step(s); }

// The next wave, for the preview: [{ k, n, lanes }] in the order it arrives, or null after the last.
export function nextWave(s) {
  const w = wavesOf(s)[s.wave]; if (!w || s.phase !== 'calm') return null;
  const open = openLanes(s, s.wave), by = new Map();
  for (const [k, n, lane] of w) { const e = by.get(k) ?? { k, n: 0, lanes: new Set() }; e.n += n; for (const l of lane === 'a' ? open : [lane]) e.lanes.add(l); by.set(k, e); }
  return [...by.values()].map(e => ({ k: e.k, n: e.n, lanes: [...e.lanes].sort() }));
}

// A wave has its own stream. Only legacy runs draw from the live cursor, or a copy for previews.
function waveRandom(s, cursor = s) {
  return s.seed >= INDEPENDENT_WAVES && !s.opts.classic
    ? rng(fnv1a(`${s.seed}:${s.site}:${s.wave}`))
    : () => rand(cursor);
}

// Per-gap forecast for Call now. On legacy runs the split may change while waiting.
export function nextByLane(s) {
  if (s.phase !== 'calm' || s.wave >= waveCount(s)) return [];
  const by = new Map();
  for (const { k, lane } of waveQueue(s, s.tick + 1, waveRandom(s, { r: s.r }))) {
    const key = `${k}|${lane}`, entry = by.get(key) ?? { k, lane, n: 0 };
    entry.n++; by.set(key, entry);
  }
  return [...by.values()].sort((a, b) => a.lane - b.lane);
}

function waveQueue(s, tick, rnd) {
  const site = siteFor(s), w0 = wavesOf(s)[s.wave], w = s.opts.noSurge && site.surge && s.wave === waveCount(s) - 1 ? w0.slice(0, -1) : w0;
  const g = GRADE.at(site.base + s.wave, { pace: 1 }), open = openLanes(s, s.wave), queue = [];
  for (const [k, n, lane, gap, off, hpf = 1] of w) for (let i = 0; i < n; i++) {
    const jitter = (rnd() - 0.5) * gap * 0.4;
    queue.push({ at: tick + Math.round((off + i * gap + jitter + 0.5) * TPS), k, lane: lane === 'a' ? open[(i + (rnd() < 0.15)) % open.length] : lane, hp: FOES[k].hp * g.hp * hpf, speed: FOES[k].speed * g.speed });
  }
  return queue;
}

function saveBeforeWave(s, legacyOverlap = false) {
  const snap = toSave({ ...s, cp: null });
  if (legacyOverlap) {
    // A saved overlap from an earlier build paid the bonus already, without storing the pre-call state.
    snap.prot = s.opts.debtRetry ? snap.prot - PILE : Math.max(0, snap.prot - PILE);
    snap.stats.called--; snap.stats.piled--;
    if (snap.guard?.at === snap.tick - 1) delete snap.guard;
  }
  s.cp = JSON.stringify(snap);
}

function savedBeforeCall(s) {
  try {
    const cp = JSON.parse(s.cp);
    return cp?.tick === s.tick - 1 && cp.next === cp.tick && cp.wave === s.wave;
  } catch { return false; }
}

export const waiting = s => eased(s) && s.wave === 0 && s.phase === 'calm' && s.stats.opened === 0 && s.tick < FIRST_CAP * TPS;
function waves(s) {
  // the first wave waits for the first pool (a newcomer reads before anything walks in); with no pool it comes anyway
  if (waiting(s)) s.next = Math.max(s.next, s.tick + (s.opts.shortFirst ? 8 : FIRST_AFTER) * TPS);
  if ((s.phase === 'calm' && s.tick >= s.next) || s.early) {
    const called = !!s.early; delete s.early;
    // the second chance goes back to here: the moment before this wave, with the protein held then. A wave called on
    // top of another goes back to the moment before the call: the call's protein is not kept.
    if (modern(s) && !wildRun(s) && !(called && savedBeforeCall(s))) saveBeforeWave(s, called && s.phase === 'wave');
    s.queue = waveQueue(s, s.tick, waveRandom(s));
    s.queue.sort((a, b) => a.at - b.at);
    s.phase = 'wave'; s.wave++; s.stats.waveAt.push(s.tick);
    s.ev.push({ e: 'wave', wave: s.wave });
  }
  if (s.phase === 'wave') {
    while (s.queue.length && s.queue[0].at <= s.tick) { const q = s.queue.shift(); spawn(s, q.k, q.lane, 0, q.hp, q.speed); }
    if (s.wave < waveCount(s) && !s.queue.length && !s.foes.length) {
      settle(s); s.phase = 'calm'; s.next = s.tick + siteFor(s).calm * TPS; s.ev.push({ e: 'calm', wave: s.wave });
    }
  }
}
// For checks: a pathogen of kind k at distance d along a lane, at base health and speed.
export const spawnFoe = (s, k, lane, d) => spawn(s, k, lane, d, FOES[k].hp, FOES[k].speed);
function spawn(s, k, lane, d, hp, speed) {
  const [x, y] = atG(geo(s.site), lane, d);
  const f = { id: s.id++, k, lane, d, x, y, hp, max: hp, speed: speed * (siteFor(s).foeSpeed ?? 1), tag: 0, held: 0, seen: (s.mem[memKind(k)] ?? 0) > 0 };
  if (k === 'cap' && !s.opts.noCoat) f.coat = true;
  s.foes.push(f);
}

function hosts(s) {
  const G = geo(s.site);
  for (const [i, h] of s.hosts.entries()) {
    if (!h.inf) {
      if (waiting(s) && !s.opts.feedWait) { /* 0.3.2: nothing is fed while the first wave waits for the first pool */ }
      else if (--h.timer <= 0) {
        h.timer = feedOf(s) * TPS; const x = h.x + (rand(s) - 0.5) * 20;
        // 0.4.0: a mended cell skips its next gift (`skip`, an optional field). The random number is drawn all the same, so a mend changes nothing else in the run.
        if (h.skip > 0 && !s.opts.mendFeeds) { h.skip--; s.id++; s.ev.push({ e: 'rest', h: i }); }
        else { s.drops.push({ id: s.id++, x, y: h.y + 16, age: 0 }); s.ev.push({ e: 'feed', h: i }); }
      }
      continue;
    }
    s.stats.infectedSecs += DT; // a taken or scarred cell: lost cell-seconds
    if (h.inf === 3) continue; // scarred: lost for this run
    if (h.inf === 1 && --h.shed <= 0) { h.inf = 2; h.shed = 0; h.sheds = 0; s.ev.push({ e: 'burst', h: i }); }
    if (h.inf === 2 && --h.shed <= 0) {
      if (h.sheds >= (modern(s) ? siteFor(s).sheds ?? SHEDS : SHEDS)) { h.inf = 3; h.cleanse = 0; s.vit -= SCAR; s.stats.scars = (s.stats.scars ?? 0) + 1; s.ev.push({ e: 'scar', h: i }); continue; }
      h.shed = SHED_EVERY * TPS; h.sheds++;
      const g = GRADE.at(siteFor(s).base + Math.max(0, s.wave - 1));
      spawn(s, 'vir', h.lane, G.hostD[i] + 8, FOES.vir.hp * g.hp, FOES.vir.speed * g.speed);
      s.ev.push({ e: 'shed', h: i });
    }
  }
}

function foes(s) {
  const zs = zonesNow(s), G = geo(s.site), breath = breathAt(s), nets = s.nets ?? [], tear = siteFor(s).tear;
  for (const f of s.foes) {
    if (f.dead) continue;
    // held in an eater's grip: small pathogens stop; the fungus drags the eater along at half speed (a glutton stops it)
    if (f.held && (f.k !== 'fun' || f.grip)) continue;
    // a tag or a net halves its speed (the slower of the two counts); swelling in a hot zone holds it back as well
    const tagS = f.tag > s.tick ? MARK.slow : 1, netS = nets.length && nets.some(q => Math.hypot(q.x - f.x, q.y - f.y) <= NET.r) ? NET.slow : 1;
    const sticky = modern(s) && !s.opts.noStack ? tagS * netS : Math.min(tagS, netS); // 0.3.1: a net and a tag together slow to a quarter
    const slow = (f.held ? FUNGUS_DRAG : 1) * sticky * (zs.length && zs.some(z => Math.hypot(z.x - f.x, z.y - f.y) <= HOT.r) ? HOT.hold : 1);
    const d0 = f.d;
    f.d += f.speed * slow * breath * DT;
    if (tear && !s.opts.noTears && f.lane === 0 && f.k !== 'fun' && d0 < tear.d && f.d >= tear.d && f.tag <= s.tick) {
      f.lane = 1; s.stats.swept = (s.stats.swept ?? 0) + 1;
      s.ev.push({ e: 'tear', x: tear.x, y: tear.y });
    }
    [f.x, f.y] = atG(G, f.lane, f.d);
    if (f.k === 'vir') {
      for (const [i, h] of s.hosts.entries()) if (!h.inf && h.lane === f.lane && Math.abs(f.d - G.hostD[i]) < 6) {
        h.inf = 1; h.shed = INCUBATE * TPS; f.gone = true;
        s.ev.push({ e: 'infect', h: i, id: f.id, x: f.x, y: f.y, r: foeRadius(f), known: s.mem.vir > 0 });
        break;
      }
    }
    if (!f.gone && f.d >= G.paths[f.lane].len) {
      let leak = FOES[f.k].leak;
      f.gone = true;
      if (guardLeft(s)) {
        s.guard.used = true; leak--;
        s.stats.guardSaved = (s.stats.guardSaved ?? 0) + 1;
        s.ev.push({ e: 'guarded', k: f.k, lane: f.lane, x: f.x });
      }
      if (!leak) continue;
      s.vit -= leak; s.stats.leaks += leak; s.stats.leakBy ??= {}; s.stats.leakBy[f.k] = (s.stats.leakBy[f.k] ?? 0) + leak;
      if (s.stats.leakLane) { s.stats.leakLane[f.lane] = (s.stats.leakLane[f.lane] ?? 0) + leak; s.stats.leakWave[s.wave] = (s.stats.leakWave[s.wave] ?? 0) + leak; const kl = `${f.k === 'coc' ? 'clu' : f.k}|${f.lane}`; (s.stats.leakAt ??= {})[kl] = (s.stats.leakAt[kl] ?? 0) + leak; }
      s.stats.lastLeak = f.k === 'coc' ? 'clu' : f.k;
      s.ev.push({ e: 'leak', k: f.k, lane: f.lane });
    }
  }
}

function targetsIn(s, p, range) { return s.foes.filter(f => !f.dead && !f.gone && Math.hypot(f.x - p.x, f.y - p.y) <= range && !(s.films && under(s, f))); }
// Free virus particles are too small for eaters and rushers to catch: only the markers' antibodies neutralise them.
// A capsule's coat is too slick to hold until a puff has stripped it.
const catchable = f => f.k !== 'vir' && !f.coat;
const taken = h => h?.inf === 1 || h?.inf === 2;
const EATER_TOUCH = 12;
const EATER_GRIP = 8;
export const eaterCanReach = (p, h) => p?.kind === 'eat' && Math.hypot(p.x - h.x, p.y - h.y) <= rangeOf(p) + 10;
const nextHost = (s, c, p) => s.hosts.findIndex((h, i) => taken(h) && eaterCanReach(p, h) && !s.cells.some(o => o !== c && o.host === i));
const eaterSpeed = (s, c) => EAT.speed * (hotAt(s, c.n) ? HOT.move : 1);

// Forecast the next walk from the current board. An awake Eater can change targets before the next step.
export function eaterForHost(s, i) {
  const h = s.hosts[i];
  if (!taken(h)) return null;
  let best = null;
  for (const c of s.cells) {
    const p = s.pools[c.n];
    if (c.kind !== 'eat' || c.spent || c.tgt || !eaterCanReach(p, h)) continue;
    const assigned = c.host === i;
    if (!assigned && (c.host != null || (c.rest ?? 0) > s.tick || nextHost(s, c, p) !== i
      || targetsIn(s, p, rangeOf(p)).some(f => catchable(f) && (!f.held || f.held === c.id)))) continue;
    const { x, y } = c;
    const secs = Math.max(0, Math.hypot(x - h.x, y - h.y) - EATER_TOUCH) / eaterSpeed(s, c);
    const answer = { x, y, secs, state: assigned ? 'assigned' : 'awake' };
    if (assigned) return answer;
    if (!best || secs < best.secs) best = answer;
  }
  return best;
}

function cells(s) {
  for (const [n, p] of s.pools.entries()) {
    if (!p || p.kind === 'help') continue;
    const hot = hotAt(s, n), rate = workRate(s, hot, helpAt(s, n)), range = RANGE[p.lv];
    if (p.kind === 'rush') {
      if (count(s, n) < rushCap(p)) { p.regen += DT * rate * (has(s, 'quick') ? TRAIT.quick : 1) * (costs(s, 'patient') ? TRADE.patient : 1); if (p.regen >= rushRegen(p)) { p.regen = 0; addCell(s, n, 'rush'); s.ev.push({ e: 'regrow', n }); } }
      else p.regen = 0;
    }
    if (p.kind === 'eat' && count(s, n) < eatCap(p)) { p.regen += DT; if (p.regen >= EAT.regen) { p.regen = 0; addCell(s, n, 'eat'); } }
    if (p.kind === 'mark') {
      p.fire -= DT * rate * (costs(s, 'keen') ? TRADE.keen : 1);
      if (p.fire <= 0) {
        const ts = targetsIn(s, p, range);
        if (ts.length) {
          // the unmarked one furthest along, else the one furthest along
          // 0.3.1: first what only a puff can stop (a virus, a coated capsule), then the unmarked, then the furthest along
          const job = f => modern(s) && (f.k === 'vir' || f.coat) ? 1e6 : 0;
          ts.sort((a, b) => (job(b) + (b.tag > s.tick ? 0 : 1000) + b.d / 1000) - (job(a) + (a.tag > s.tick ? 0 : 1000) + a.d / 1000) || b.d - a.d);
          s.puffs.push({ x: p.x, y: p.y, to: ts[0].id, life: 3 * TPS, n });
          p.fire = markEvery(p); s.ev.push({ e: 'puff', n });
        } else p.fire = 0;
      }
    }
  }
  const byId = new Map(s.foes.map(f => [f.id, f]));
  const near = new Map(), nearOf = (n, p, range) => { if (!near.has(n)) near.set(n, targetsIn(s, p, range)); return near.get(n).filter(f => !f.dead); };
  const claimed = new Set(); for (const c of s.cells) if (c.kind === 'rush' && c.tgt) claimed.add(c.tgt);
  for (const c of s.cells) {
    if (c.spent) continue;
    const p = s.pools[c.n], hot = hotAt(s, c.n), range = RANGE[p.lv], boost = helpAt(s, c.n);
    let tgt = c.tgt && byId.get(c.tgt);
    if (tgt && (tgt.dead || tgt.gone || Math.hypot(tgt.x - p.x, tgt.y - p.y) > range * 1.3 || (s.films && !s.opts.noRetarget && tgt.held !== c.id && under(s, tgt)))) { if (tgt.held === c.id) { tgt.held = 0; tgt.grip = false; } tgt = null; c.tgt = null; }
    if (c.kind === 'rush') {
      if (!tgt) { const ts = nearOf(c.n, p, range).filter(f => catchable(f) && !(claimed.has(f.id) && f.hp <= RUSH.burst)); ts.sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y)); tgt = ts[0]; c.tgt = tgt?.id ?? null; if (tgt) claimed.add(tgt.id); }
      const sp = RUSH.speed * (hot ? HOT.move : 1);
      if (tgt) {
        if (moveTo(c, tgt.x, tgt.y, sp) <= foeRadius(tgt) + 3) {
          hurt(s, tgt, RUSH.burst * (tgt.k === 'fun' ? RUSH.vsFungus : 1), 'rush');
          if (isB(p)) (s.nets ??= []).push({ x: c.x, y: c.y, until: s.tick + NET.secs * TPS });
          if (!s.opts.noBind) { c.spent = true; s.stats.bound++; }
          else c.tgt = null;
          s.ev.push({ e: 'bind', n: c.n, x: c.x, y: c.y, net: isB(p) });
        }
      } else home(c, p, sp);
    } else if (c.kind === 'eat') {
      const sp = eaterSpeed(s, c), rate = workRate(s, hot, boost), glut = isB(p);
      if (tgt?.held && tgt.held !== c.id) { tgt = null; c.tgt = null; c.hold = 0; }
      // an infected tissue cell in range is cleaned when nothing walks nearer
      if (c.host != null && !taken(s.hosts[c.host])) c.host = null;
      const resting = (c.rest ?? 0) > s.tick;
      if (!tgt && c.host == null && !resting) {
        const ts = nearOf(c.n, p, range).filter(f => catchable(f) && (!f.held || f.held === c.id));
        ts.sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y));
        tgt = ts[0]; c.tgt = tgt?.id ?? null;
        if (!tgt) { const hi = nextHost(s, c, p); if (hi >= 0) c.host = hi; }
      }
      if (tgt) {
        if (moveTo(c, tgt.x, tgt.y, sp) <= foeRadius(tgt) + EATER_GRIP) {
          tgt.held = c.id; tgt.grip = glut; c.hold = 1; hurt(s, tgt, EAT.dps * (glut ? EAT.glut : 1) * (tgt.k === 'clu' ? EAT.vsCluster : 1) * rate * DT, 'eat');
          if (tgt.dead) { c.tgt = null; c.hold = 0; c.rest = glut ? 0 : s.tick + Math.round(EAT.rest * (has(s, 'patient') ? TRAIT.patient : 1) * (costs(s, 'quick') ? TRADE.quick : 1) / rate * TPS); }
        }
      } else if (c.host != null) {
        const h = s.hosts[c.host];
        if (moveTo(c, h.x, h.y, sp) <= EATER_TOUCH) {
          h.cleanse += DT * rate;
          if (h.cleanse >= EAT.cleanse) { h.inf = 0; h.cleanse = 0; h.timer = feedOf(s) * TPS; s.stats.cleansed++; s.drops.push({ id: s.id++, x: h.x, y: h.y + 14, age: 0 }); s.ev.push({ e: 'cleanse', h: c.host }); c.host = null; }
        }
      } else { c.hold = 0; home(c, p, sp); }
    }
  }
  s.cells = s.cells.filter(c => !c.spent);
}
function moveTo(c, x, y, sp) {
  const dx = x - c.x, dy = y - c.y, d = Math.hypot(dx, dy), stepLen = sp * DT;
  if (d > stepLen) { c.x += dx / d * stepLen; c.y += dy / d * stepLen; return d - stepLen; }
  c.x = x; c.y = y; return 0;
}
function home(c, p, sp) { const k = c.id % 6, a = k / 6 * Math.PI * 2; moveTo(c, p.x + Math.cos(a) * 9, p.y + Math.sin(a) * 9, sp * 0.6); }

function puffs(s) {
  const byId = new Map(s.foes.map(f => [f.id, f])), tagTime = siteFor(s).tagTime ?? 1;
  for (const q of s.puffs) {
    const f = byId.get(q.to);
    if (!f || f.dead || f.gone) { q.life = 0; continue; }
    const hot = hotAt(s, q.n), p = s.pools[q.n], cloud = !!p && p.kind === 'mark' && isB(p);
    const dx = f.x - q.x, dy = f.y - q.y, d = Math.hypot(dx, dy), sp = MARK.speed * (hot ? HOT.move : 1) * DT;
    if (d <= sp + foeRadius(f)) {
      const tag = (cloud ? MARK.cloudTag : has(s, 'keen') ? TRAIT.keen : MARK.tag) * TPS * tagTime;
      const stick = o => { o.tag = s.tick + tag; if (o.coat) { o.coat = false; s.ev.push({ e: 'strip', x: o.x, y: o.y }); } };
      stick(f);
      hurt(s, f, f.k === 'vir' ? f.max * 2 : modern(s) && !s.opts.markHit && f.k !== 'coc' ? MARK.touch : MARK.hit, 'mark');
      if (cloud) for (const o of s.foes) if (o !== f && !o.dead && !o.gone && Math.hypot(o.x - f.x, o.y - f.y) <= MARK.cloudR) { stick(o); if (o.k === 'vir') hurt(s, o, o.max * 2, 'mark'); }
      q.life = 0; s.ev.push({ e: 'mark', x: f.x, y: f.y, cloud });
    } else { q.x += dx / d * sp; q.y += dy / d * sp; q.life--; }
  }
  s.puffs = s.puffs.filter(q => q.life > 0);
}

function collector(s) {
  const c = s.col, slow = inZone(s, c.x, c.y) && !s.opts.noInflame ? 0.5 : 1, carry = carryOf(s);
  // Where it heads: home on its own once full; else a drop within GATHER of the spot you set, while it is near that
  // spot; else the spot. So a player sets a resting spot now and then instead of steering every second.
  let tx = c.ax, ty = c.ay;
  if (eased(s)) {
    // 0.3.1: it takes the nearest drop inside the ring around its resting spot; full, or carrying with nothing left in
    // the ring, it walks home; unloaded, it goes back to the spot. A tap only moves the spot.
    let bd = Infinity, any = false;
    if (c.carry < carry) for (const d0 of s.drops) { if (d0.age >= DROP_LIFE * TPS || Math.hypot(d0.x - c.ax, d0.y - c.ay) > ringOf(s)) continue; any = true; const dc = Math.hypot(d0.x - c.x, d0.y - c.y); if (dc < bd) { bd = dc; tx = d0.x; ty = d0.y; } }
    if (!any && c.carry > 0) { tx = HOME.x; ty = HOME.y; }
  } else if (c.carry >= carry) { tx = HOME.x; ty = HOME.y; }
  else if (Math.hypot(c.x - c.ax, c.y - c.ay) <= GATHER + 12) {
    let bd = Infinity;
    for (const d0 of s.drops) { if (d0.age >= DROP_LIFE * TPS) continue; const da = Math.hypot(d0.x - c.ax, d0.y - c.ay); if (da <= GATHER) { const dc = Math.hypot(d0.x - c.x, d0.y - c.y); if (dc < bd) { bd = dc; tx = d0.x; ty = d0.y; } } }
  }
  c.auto = tx !== c.ax || ty !== c.ay;
  // It drifts after the target (kit/feel.js follow), never faster than its top speed.
  const quick = (eased(s) ? colOf(s)[0] : 1) * (costs(s, 'deep') ? TRADE.deepWalk : 1); // 0.3.1: it walks faster, so a wait for protein is short
  const nx = follow(c.x, tx, DT, COLLECTOR_RATE * quick), ny = follow(c.y, ty, DT, COLLECTOR_RATE * quick);
  let dx = nx - c.x, dy = ny - c.y; const d = Math.hypot(dx, dy), top = COLLECTOR_TOP * quick * slow * DT;
  if (d > top) { dx *= top / d; dy *= top / d; }
  c.x += dx; c.y += dy;
  for (const d0 of s.drops) {
    d0.age++;
    if (c.carry < carry && Math.hypot(d0.x - c.x, d0.y - c.y) <= (eased(s) ? colOf(s)[2] : 16)) { d0.age = Infinity; c.carry++; s._picked = (s._picked ?? 0) + 1; s.ev.push({ e: 'pick', carry: c.carry }); }
  }
  if (c.carry && Math.hypot(c.x - HOME.x, c.y - HOME.y) <= HOME.r) { s.prot += c.carry; s.stats.gathered += c.carry; s.ev.push({ e: 'unload', n: c.carry }); c.carry = 0; }
}
// Speed factor, load and pick-up distance: the teaching place sets its own (sites.js `col`); elsewhere the round 3 numbers.
// (`oldLand`: a test switch, the later places as they were before 0.3.2: the small ring, the slow collector, no first aid.)
const oldLand = s => !!s.opts.oldLand && s.site !== 'gut';
const colOf = s => (!oldLand(s) && siteFor(s).col) || [1, CARRY, 16];
export const carryOf = s => eased(s) ? colOf(s)[1] + (has(s, 'deep') ? (colOf(s)[1] > CARRY ? 2 : 1) : 0) : has(s, 'deep') ? TRAIT.deep : CARRY;
export const COLLECTOR = { rate: COLLECTOR_RATE, top: COLLECTOR_TOP, carry: CARRY, dropLife: DROP_LIFE, gather: GATHER, ring: RING };
export const ringOf = s => eased(s) ? (!oldLand(s) && (s.opts.narrowRing ? Math.min(170, siteFor(s).ring ?? RING) : siteFor(s).ring)) || RING : GATHER; // narrowRing: the 0.3.2 ring, for measuring what the wide one adds

// What the page's cards show: the real numbers of a pool of this kind at this level and branch.
export function poolFacts(kind, lv = 0, br = 'a') {
  const p = { kind, lv, br }, range = RANGE[lv];
  if (kind === 'eat') return { range, cells: eatCap(p), dps: EAT.dps * (isB(p) ? EAT.glut : 1), rest: isB(p) ? 0 : EAT.rest };
  if (kind === 'rush') return { range, cells: rushCap(p), burst: RUSH.burst, regen: rushRegen(p) };
  if (kind === 'mark') return { range, every: markEvery(p), tag: isB(p) ? MARK.cloudTag : MARK.tag, cloud: isB(p) ? MARK.cloudR : 0 };
  return { range: HELP.range[lv], rate: HELP.rate[lv] };
}
// Seconds until a taken tissue cell scars (null when it is not taken): the rest of its incubation, then its sheds.
export function scarIn(s, h) { if (h.inf !== 1 && h.inf !== 2) return null; const all = modern(s) ? siteFor(s).sheds ?? SHEDS : SHEDS; return (h.shed + (h.inf === 1 ? all : Math.max(0, all - h.sheds)) * SHED_EVERY * TPS) / TPS; }
export const SCAR_COST = SCAR;
export const signalFree = s => !!s && !!s.opts.teach && modern(s) && s.stats.signals === 0;
export const signalCost = s => signalFree(s) ? 0 : HOT.burn * (s && has(s, 'cool') ? TRAIT.cool : 1) * signalSecs(s);

// ---------------------------------------------------------------- results and saves
export function marksOf(s) {
  const site = siteFor(s), won = s.phase === 'won', clean = won && !(s.stats.retries > 0), kept = Math.max(0, s.vit) / site.vit;
  if (wildRun(s)) return { held: false, whole: false, third: false, wild: clean };
  const third = { lean: s.stats.opened <= LEAN, calm: s.stats.burned <= CALM_BURN, clean: (s.stats.scars ?? 0) === 0, bare: (s.stats.filmSecs ?? 0) <= FILM.bare, clear: (s.stats.swept ?? 0) <= TEARS.clear }[site.third];
  return { held: won, whole: clean && kept >= WHOLE, third: clean && !!third };
}
export function result(s) {
  const site = siteFor(s);
  return {
    won: s.phase === 'won', lost: s.phase === 'lost', wave: s.wave, kept: Math.max(0, s.vit) / site.vit,
    seconds: s.tick / TPS, gathered: s.stats.gathered, spent: s.stats.spent, bound: s.stats.bound, burned: s.stats.burned,
    signals: s.stats.signals, leaks: s.stats.leaks, infectedSecs: s.stats.infectedSecs, cleansed: s.stats.cleansed,
    leakBy: { bac: 0, vir: 0, fun: 0, ...s.stats.leakBy }, scars: s.stats.scars ?? 0,
    learned: Object.entries(s.mem).filter(([, v]) => v > 0).map(([k]) => k), mem: { ...s.mem },
    site: site.id, waves: waveCount(s), marks: marksOf(s), opened: s.stats.opened, grown: s.stats.grown, called: s.stats.called ?? 0,
    retries: s.stats.retries ?? 0, faded: s.stats.faded ?? 0, leakLane: [...(s.stats.leakLane ?? [])].map(x => x ?? 0), leakWave: [...(s.stats.leakWave ?? [])].map(x => x ?? 0),
    pools: s.pools.map(p => p && { kind: p.kind, lv: p.lv, br: p.br ?? null }), leakAt: { ...(s.stats.leakAt ?? {}) },
    prot: s.prot, tissue: site.vit, left: Math.max(0, s.vit), sells: modern(s) && !s.opts.noSell, lastLeak: s.stats.lastLeak ?? null,
    from: s.stats.from ?? null, soldBy: { ...(s.stats.soldBy ?? {}) }, mends: s.stats.mends ?? 0, mended: s.stats.mended ?? 0, ...(site.films ? { filmSecs: s.stats.filmSecs ?? 0 } : {}),
    guardSaved: s.stats.guardSaved ?? 0,
    ...(site.tear ? { swept: s.stats.swept ?? 0 } : {}), ...(wildRun(s) ? { wild: true } : {}),
  };
}
// Older writers preserve unknown opts but continue under their own waves. Bind the current challenge rules and
// serialized checkpoint together so an old writer cannot move a stamped save forward under different rules.
function challengeProof(o) {
  const { ruleProof, ...opts } = o.opts;
  const challengeRule = o.seed >= INDEPENDENT_WAVES ? 'independent-waves' : '0.5.0';
  return fnv1a(JSON.stringify([challengeRule, WILD_SITES[o.site], { ...o, opts }]));
}
export function incompatibleChallengeSave(o) {
  const rules = o?.opts;
  if (!obj(rules) || (rules.wild !== true && !Object.hasOwn(rules, 'ruleProof'))) return false;
  const allowed = ['wild', 'traits', 'supply', 'sent', 'shield', 'ruleProof'];
  const smallInt = (n, max) => n === undefined || (Number.isInteger(n) && n >= 0 && n <= max);
  const traits = rules.traits;
  if (rules.wild !== true || !Object.hasOwn(WILD_SITES, o.site) || Object.keys(rules).some(key => !allowed.includes(key))
    || !smallInt(rules.supply, 3) || !smallInt(rules.sent, SENT_MAX) || o.cp != null
    || (rules.shield !== undefined && !SHIELD_RULES.includes(rules.shield))
    || (traits !== undefined && (!Array.isArray(traits) || traits.length > 2 || !traits.every(tr => TRAITS.includes(tr)) || new Set(traits).size !== traits.length))) return true;
  try { return rules.ruleProof !== challengeProof(o); } catch { return true; }
}
export function toSave(s) {
  const { ev, _picked, ...rest } = s;
  const saved = JSON.parse(JSON.stringify({ ...rest, ev: [] }, (k, v) => v === Infinity ? 1e9 : v));
  if (saved.opts?.wild === true) saved.opts.ruleProof = challengeProof(saved);
  return saved;
}
const obj = x => !!x && typeof x === 'object' && !Array.isArray(x), num = x => typeof x === 'number' && Number.isFinite(x);
function shape(o, site) {
  if (!num(o.tick) || !num(o.vit) || !num(o.prot) || !num(o.wave) || !num(o.next) || !num(o.r)) return false;
  if (!Array.isArray(o.pools) || o.pools.length !== site.niches.length || !o.pools.every(p => p === null || (obj(p) && site.kinds.includes(p.kind) && num(p.lv)))) return false;
  if (!Array.isArray(o.hosts) || o.hosts.length !== site.hosts.length || !o.hosts.every(obj)) return false;
  if (!['foes', 'cells', 'puffs', 'drops', 'queue'].every(k => Array.isArray(o[k]))) return false;
  if (!obj(o.col) || !num(o.col.x) || !num(o.col.y) || !obj(o.mem) || !obj(o.stats) || !obj(o.opts)) return false;
  if (!['calm', 'wave', 'won', 'lost'].includes(o.phase)) return false;
  return true;
}
// 0.4.0 fix round: the optional fields mend, film and the mended cell's rest added are made sane on load (a hand-edited
// save with negative mends paid protein; a string `owed` pushed tissue over the place's own). Absent fields stay absent.
const within = (v, lo, hi) => (num(v) ? Math.min(hi, Math.max(lo, v)) : lo);
function paidCalmCall(o) {
  const { called, piled } = o.stats;
  return modern(o) && !wildRun(o) && o.wave > 0 && o.wave < waveCount(o)
    && Number.isInteger(called) && called > (piled ?? 0);
}
function guardSaveLimit(o) {
  const { guard, stats: st } = o, spots = o.pools.length;
  const firstWave = num(st.waveAt?.[0]) ? st.waveAt[0] : 0;
  const rule = shieldRule(o), need = rule === 'full' ? spots : rule === 'one' ? 1 : 0;
  if (!guard || o.wave < 1 || o.opts.noGuard || guard.at < firstWave
    || !(st.opened >= need && st.grown >= 2 * need) || !num(st.spent)) return 0;
  // A later Guard overwrites the last one, so older blocks are bounded by cooldown time and total spend.
  const boardCost = need * Math.min(...siteFor(o).kinds.map(kind => worth({ kind, lv: 2 })));
  const paid = Math.floor((st.spent - boardCost) / GUARD.cost);
  const previous = Math.floor((guard.at - firstWave) / (GUARD.cooldown * TPS));
  return Math.max(0, Math.min(paid, previous + Number(guard.used && guard.at < o.tick)));
}
function sane(o) {
  if (o.opts?.looseLoad) return o; // known bad, for check.mjs
  const st = { ...o.stats }, full = SITES[o.site]?.vit ?? HOSTS.length;
  if ('mends' in st) st.mends = Math.floor(within(st.mends, 0, 1e6));
  if ('mended' in st) st.mended = within(st.mended, 0, 1e6);
  if ('filmSecs' in st) st.filmSecs = within(st.filmSecs, 0, 1e7);
  if ('swept' in st) st.swept = Math.floor(within(st.swept, 0, 1e7));
  if ('legacyPaidCall' in st && (!Number.isInteger(st.legacyPaidCall) || st.legacyPaidCall < 1 || st.legacyPaidCall > o.wave
    || !paidCalmCall(o) || !(st.retries > 0 && st.from?.called > 0 && st.from.called <= st.called))) delete st.legacyPaidCall;
  if ('guardSaved' in st && (!Number.isInteger(st.guardSaved) || st.guardSaved < 0)) delete st.guardSaved;
  if ('owed' in st) st.owed = within(st.owed, 0, Math.max(0, full - (num(o.vit) ? o.vit : 0)));
  const saved = { ...o, stats: st, hosts: o.hosts.map(h => ('skip' in h ? { ...h, skip: Math.floor(within(h.skip, 0, 8 * MEND.skip)) } : h)) };
  if (Object.hasOwn(o, 'guard')) {
    const g = o.guard;
    if (obj(g) && Number.isInteger(g.at) && g.at >= 0 && g.at <= o.tick && typeof g.used === 'boolean' && !o.opts.classic) saved.guard = { at: g.at, used: g.used };
    else delete saved.guard;
  }
  if ('guardSaved' in st) st.guardSaved = Math.min(st.guardSaved, guardSaveLimit(saved));
  return saved;
}
const mend = o => { const { x, y, ax, ay } = o.col; return sane({ ...o, col: { ...o.col, ax: num(ax) ? ax : x, ay: num(ay) ? ay : y }, ev: [] }); };
const waveGroups = [CLASSIC, ...Object.values(SITES), ...Object.values(WILD_SITES)].flatMap(site => site.waves.flat());
const slowestFoe = Math.min(...Object.values(FOES).map(f => f.speed));
// Give older wave tables room above today's authored maximum health and arrival delay.
const mostFoeHp = 3 * Math.max(...waveGroups.map(([k, , , , , hp = 1]) => FOES[k].hp * hp));
const lastArrival = 2 * TPS * Math.ceil(Math.max(...waveGroups.map(([, n, , gap, offset]) => offset + n * gap + 1)));
function restoreFoes(o) {
  const onLane = f => obj(f) && Object.hasOwn(FOES, f.k) && Number.isInteger(f.lane) && f.lane >= 0 && f.lane < SITES[o.site].lanes.length;
  // Live movement never spawns a slower foe. A positive subnormal speed can still make no progress.
  const mobile = f => num(f.speed) && f.speed >= slowestFoe;
  // A checkpoint with an unknown path before the first wave has no running wave to salvage.
  if (o.wave === 0 && o.foes.some(f => !onLane(f))) return null;
  const eaters = new Map(o.cells.filter(c => c?.kind === 'eat' && !c.spent && c.hold === 1 && Number.isSafeInteger(c.n)
    && o.pools[c.n]?.kind === 'eat' && num(c.x) && num(c.y)).map(c => [c.id, c]));
  const heldByEater = f => {
    if (f.held === 0) return true;
    const c = eaters.get(f.held);
    return Number.isSafeInteger(f.held) && f.held > 0 && c?.tgt === f.id
      && Math.hypot(c.x - f.x, c.y - f.y) <= FOES[f.k].r + EATER_GRIP + 1e-6;
  };
  const ids = new Set();
  const foes = o.foes.filter(f => {
    if (!(onLane(f) && Number.isSafeInteger(f.id) && f.id > 0 && !ids.has(f.id)
      && num(f.d) && f.d >= 0 && [f.x, f.y, f.hp, f.tag].every(num)
      && num(f.max) && f.max > 0 && f.max <= mostFoeHp && f.hp <= f.max && mobile(f)
      && heldByEater(f))) return false;
    ids.add(f.id);
    return true;
  });
  const queue = o.queue.filter(q => onLane(q) && num(q.at) && q.at <= o.tick + lastArrival
    && num(q.hp) && q.hp > 0 && q.hp <= mostFoeHp && mobile(q));
  return mend({ ...o, foes, queue });
}
// A campaign run (defence:run:v2).
export function fromSave(o) {
  if (!obj(o) || o.v !== RUN_VERSION || typeof o.site !== 'string' || !Object.hasOwn(SITES, o.site) || !shape(o, SITES[o.site])) return null;
  if (incompatibleChallengeSave(o)) return null;
  if (o.cp != null && typeof o.cp !== 'string') return null;
  { const fs = siteFor(o).films; if (fs && !(Array.isArray(o.films) && o.films.length === fs.length && o.films.every(m => obj(m) && typeof m.up === 'boolean' && num(m.t)))) return null; }
  return restoreFoes({ ...o, nets: Array.isArray(o.nets) ? o.nets : [] });
}
// A run saved by rounds 1 and 2 (defence:run:v1): checked exactly as it was then, and continued on the gut under the
// rules it was begun on (opts.classic: the round 2 waves, no branches, no second chance).
export function fromOldSave(o) {
  if (!obj(o) || o.v !== SAVE_VERSION || !shape(o, { niches: NICHES, hosts: HOSTS, kinds: KINDS })) return null;
  return restoreFoes({ ...o, v: RUN_VERSION, site: 'gut', opts: { ...o.opts, classic: true }, nets: [], cp: null });
}
// The second chance: a lost run as it stood when the calm before its last wave began. Null when there is none.
export function canRetry(s) { return !!s && s.phase === 'lost' && typeof s.cp === 'string' && !s.opts.classic && !wildRun(s) && !s.opts.noRetry; }
// A second chance that even the place's plan would lose: the tissue held when the lost wave began is under the
// place's floor for that wave (sites.js `floor`, measured by bots.mjs). The page then offers the place's start instead.
export function retryAt(s) { if (!canRetry(s)) return null; try { const o = JSON.parse(s.cp); return num(o.vit) && num(o.wave) ? { vit: o.vit, wave: o.wave } : null; } catch { return null; } }
export function hopeless(s) { const at = retryAt(s); if (!at || s.opts.noFloor) return false; const f = siteFor(s).floor?.[at.wave]; return num(f) && Math.ceil(at.vit) < f; }
export function retry(s) {
  if (!canRetry(s)) return null;
  let o = null; try { o = fromSave(JSON.parse(s.cp)); } catch { return null; }
  if (!o || done(o)) return null;
  // An older overlap captured the tick after Call. It could include a Guard bought with the Call's protein.
  if (o.phase === 'wave' && o.next === o.tick - 1 && o.guard?.at === o.next) delete o.guard;
  // Old calm checkpoints already included the payment. Its amount was never saved, so keep that balance but pay
  // nothing for calling the same wave again. New checkpoints restore the exact pre-payment balance instead.
  if (o.phase === 'calm' && o.next === o.tick - 1 && paidCalmCall(o)) o.stats.legacyPaidCall = o.wave;
  o.cp = s.cp; o.stats.retries = (s.stats.retries ?? 0) + 1;
  if (!s.opts.debtRetry) o.prot = Math.max(0, o.prot); // 0.3.2: a checkpoint stored by 0.3.1 after a piled call could hold less than nothing
  if (o.next <= o.tick + TPS) {
    const add = (s.opts.shortRetry ? 8 : RETRY_CALM) * TPS; o.next = o.tick + add; // time to sell and change before the wave comes again
    // That added calm feeds nothing: every tissue cell's next gift waits as long as the calm is long. Without this a
    // run lost on purpose and tried again earned the calm's protein each time round (`farmRetry`: known bad).
    if (!s.opts.farmRetry) for (const h of o.hosts) if (num(h.timer)) h.timer += add;
  }
  // where this try began, so the end card can say what this try cost (an optional field, like `cool`)
  o.stats.from = { vit: o.vit, mends: o.stats.mends ?? 0, mended: o.stats.mended ?? 0, burned: o.stats.burned, signals: o.stats.signals, scars: o.stats.scars ?? 0, gathered: o.stats.gathered, tick: o.tick, leakBy: { ...(o.stats.leakBy ?? {}) }, leakAt: { ...(o.stats.leakAt ?? {}) }, called: o.stats.called ?? 0, faded: o.stats.faded ?? 0, ...(o.stats.filmSecs !== undefined ? { filmSecs: o.stats.filmSecs } : {}) };
  return o;
}

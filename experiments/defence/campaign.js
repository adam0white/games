// Body Defence: the campaign between sites. Pure (no window): the page and check.mjs both use it.
// defence:campaign:v1 holds the sites, marks, marrow traits and field guide. Marks also have individual award keys
// so a writer that predates a mark cannot erase it. No campaign field depends on the clock.
import { SITES, ORDER } from './sites.js';

export const CAMPAIGN_KEY = 'defence:campaign:v1';
export const CAMPAIGN_VERSION = 1;
const AWARDS = 'defence:campaign:award:v1:';
export const UNREADABLE = 'defence:campaign:unreadable:v1:';
const CHALLENGE = 'defence:challenge:v1:';
export const MARKS = ['held', 'whole', 'third'];
export const TRAITS = ['quick', 'patient', 'keen', 'cool', 'deep'];
// What opens a trait: a held site, or a count of marks.
export const TRAIT_OPENS = { quick: { site: 'gut' }, patient: { site: 'gut' }, keen: { site: 'gut' }, cool: { site: 'airway' }, deep: { marks: 4 } };
export const SECOND_SLOT = 5;   // marks for a second trait
export const SUPPLY_MAX = 3;
// Sent ahead (0.4.0): protein left unspent when a place is held goes on to the next place, 1 for every 5, at most 6.
// The place keeps the most it has ever sent (an optional field, `sent`, only there when it is above 0), so a poorer
// replay never takes it back.
export const SEND = { per: 5, cap: 6 };
export const sendOf = (prot, all = false) => Math.max(0, all ? Math.min(60, Math.floor(prot)) : Math.min(SEND.cap, Math.floor((Number.isFinite(prot) ? prot : 0) / SEND.per)));
const sentIn = x => Number.isFinite(x?.sent) ? Math.max(0, Math.min(SEND.cap, Math.floor(x.sent))) : 0;
const withSent = (site, n) => { if (n > 0 && site.held) site.sent = n; else delete site.sent; return site; };
// Everything the field guide can hold, in its order.
export const GUIDE = ['eat', 'rush', 'mark', 'help', 'col', 'tissue', 'signal', 'memory', 'bac', 'vir', 'fun', 'cap', 'clu', 'breath', 'knit', 'branch', 'film', 'tear'];

// 0.4.0: what a place is remembered for on the map (the field guide entries first met there; the gut's cells and the
// body's own parts are left out of this short list).
export const MET = { gut: ['bac', 'vir', 'fun', 'signal'], airway: ['cap', 'breath', 'branch'], skin: ['clu', 'help', 'knit'], gum: ['film'], eye: ['tear'] };
export const fresh = () => ({ v: CAMPAIGN_VERSION, sites: {}, traits: [], seen: {}, runs: 0 });
const obj = x => !!x && typeof x === 'object' && !Array.isArray(x);
// A stored value: checked field by field; anything broken or of another version gives null (the page then starts fresh).
export function load(o) {
  if (!obj(o) || o.v !== CAMPAIGN_VERSION || !obj(o.sites) || !Array.isArray(o.traits) || !obj(o.seen)) return null;
  const c = fresh();
  for (const id of ORDER) {
    const x = o.sites[id]; if (x === undefined) continue;
    if (!obj(x) || typeof x.held !== 'boolean' || ['whole', 'third'].some(m => x[m] !== undefined && typeof x[m] !== 'boolean')) return null;
    c.sites[id] = withSent({ held: x.held, whole: x.held && x.whole === true, third: x.held && x.third === true, best: Number.isFinite(x.best) ? Math.max(0, Math.min(1, x.best)) : 0, plays: Number.isFinite(x.plays) ? Math.max(0, Math.floor(x.plays)) : 0 }, sentIn(x));
    if (x.held && x.wild === true) c.sites[id].wild = true;
  }
  for (const k of GUIDE) if (o.seen[k] === true) c.seen[k] = true;
  c.runs = Number.isFinite(o.runs) ? Math.max(0, Math.floor(o.runs)) : 0;
  c.traits = o.traits.filter(tr => TRAITS.includes(tr));
  c.traits = chosen(c);
  return c;
}
export function loadRaw(raw) { try { return load(JSON.parse(raw)); } catch { return null; } }
// Compare the saved fields without treating whitespace or property order as a change.
function sameFields(a, b) {
  if (a === b) return true;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false;
  const keys = Object.keys(a);
  return Array.isArray(a) === Array.isArray(b) && keys.length === Object.keys(b).length && keys.every(k => Object.hasOwn(b, k) && sameFields(a[k], b[k]));
}
export function needsArchive(raw, loaded = loadRaw(raw)) {
  return raw !== null && raw !== 'null' && (!loaded || !sameFields(JSON.parse(raw), loaded));
}
// A player of rounds 1 and 2 who won the gut there holds it here (their best run decides Whole).
export function fromOldPrefs(prefs) {
  const c = fresh();
  if (obj(prefs) && prefs.wins > 0) c.sites.gut = { held: true, whole: prefs.best >= 0.6, third: false, best: Math.max(0, Math.min(1, +prefs.best || 0)), plays: Math.max(1, prefs.runs | 0) };
  return c;
}
export const marksAt = (c, id) => MARKS.reduce((n, m) => n + (c.sites[id]?.[m] ? 1 : 0), 0);
export const marksTotal = c => ORDER.reduce((n, id) => n + marksAt(c, id), 0);
export const held = (c, id) => !!c.sites[id]?.held;
export const wildHeld = (c, id) => held(c, id) && c.sites[id].wild === true;
// A site is open when it is the first, or the one before it is held.
export const open = (c, id) => { const i = ORDER.indexOf(id); return i === 0 || (i > 0 && held(c, ORDER[i - 1])); };
// Where Play goes: the first site not yet held, or the last one when all are.
export const nextSite = c => ORDER.find(id => !held(c, id)) ?? ORDER.at(-1);
export const allHeld = c => ORDER.every(id => held(c, id));
// What the site before sends along: one starting protein per mark there.
export const supplyFor = (c, id) => { const i = ORDER.indexOf(id); return i > 0 ? Math.min(SUPPLY_MAX, marksAt(c, ORDER[i - 1])) : 0; };
// What the place before sent ahead from its unspent protein (0 to 6), beside the marks' supply.
export const sentFor = (c, id) => { const i = ORDER.indexOf(id); return i > 0 ? sentIn(c.sites[ORDER[i - 1]]) : 0; };
export const sentBy = (c, id) => sentIn(c.sites[id]);
export const slots = c => marksTotal(c) >= SECOND_SLOT ? 2 : 1;
export const traitOpen = (c, tr) => { const o = TRAIT_OPENS[tr]; return !!o && (o.site ? held(c, o.site) : marksTotal(c) >= o.marks); };
// The traits in use: those chosen that are open, at most as many as there are slots.
export const chosen = c => [...new Set(c.traits)].filter(tr => traitOpen(c, tr)).slice(0, slots(c));
// Tap a trait: off if it is on, on if a slot is free, else it takes the place of the oldest choice.
export function toggleTrait(c, tr) {
  if (!traitOpen(c, tr)) return false;
  const now = chosen(c);
  c.traits = now.includes(tr) ? now.filter(x => x !== tr) : [...now, tr].slice(-slots(c));
  return true;
}
// What another tab stored since this page loaded is kept (0.3.2): marks, plays, the guide and the run count only ever
// add, so the two are joined; the chosen traits are this page's, the ones the player is looking at.
export function merge(mine, theirs) {
  const c = fresh();
  for (const id of ORDER) {
    const a = mine.sites[id], b = theirs.sites[id]; if (!a && !b) continue;
    c.sites[id] = withSent({ held: !!(a?.held || b?.held), whole: !!(a?.whole || b?.whole), third: !!(a?.third || b?.third), best: Math.max(a?.best ?? 0, b?.best ?? 0), plays: Math.max(a?.plays ?? 0, b?.plays ?? 0) }, Math.max(sentIn(a), sentIn(b)));
    if (wildHeld(mine, id) || wildHeld(theirs, id)) c.sites[id].wild = true;
  }
  for (const k of GUIDE) if (mine.seen[k] || theirs.seen[k]) c.seen[k] = true;
  c.runs = Math.max(mine.runs, theirs.runs);
  c.traits = [...mine.traits]; c.traits = chosen(c);
  return c;
}

// Each storage call stands alone. Different tabs can earn different awards at once without replacing each other's
// awards, and older builds only write CAMPAIGN_KEY. On read, an award requires a matching Held mark.
const AWARD_MARKS = [...MARKS, 'wild'];
const awardKey = (id, mark) => `${AWARDS}${id}:${mark}`;
export const isAwardKey = key => key?.startsWith(AWARDS);
export const isChallengeKey = key => key?.startsWith(CHALLENGE);
export function keepAwards(c, read, write) {
  for (const id of ORDER) if (held(c, id)) {
    for (const mark of AWARD_MARKS) if (c.sites[id][mark] && read(awardKey(id, mark)) !== '1') write(awardKey(id, mark), '1');
  }
}
export function readAwards(c, read) {
  const awards = fresh();
  for (const id of ORDER) if (held(c, id) || read(awardKey(id, 'held')) === '1') {
    const has = mark => read(awardKey(id, mark)) === '1';
    awards.sites[id] = { held: true, whole: has('whole'), third: has('third'), best: 0, plays: 0 };
    if (has('wild')) awards.sites[id].wild = true;
  }
  return merge(c, awards);
}
export const readProgress = (raw, readPrefs, read) => readAwards(loadRaw(raw) ?? (raw === null || raw === 'null' ? fromOldPrefs(readPrefs()) : fresh()), read);

// A wave reached is also permanent. At most one entry per challenge wave is written, even across simultaneous runs.
const challengeKey = (id, wave) => `${CHALLENGE}${id}:${wave}`;
const challengeWaves = id => Object.hasOwn(SITES, id) ? SITES[id].waves.length : 0;
export function challengeBest(id, read) {
  for (let wave = challengeWaves(id); wave > 0; wave--) if (read(challengeKey(id, wave)) === '1') return wave;
  return 0;
}
export function rememberChallenge(r, read, write) {
  if (r.wild !== true || !Number.isInteger(r.wave) || r.wave <= challengeBest(r.site, read) || r.wave > challengeWaves(r.site)) return;
  write(challengeKey(r.site, r.wave), '1');
}

// A finished run. Marks only ever add. Returns the marks this run earned that were not held before.
export function record(c, r) {
  if (!Object.hasOwn(SITES, r.site)) return [];
  const was = c.sites[r.site] ?? { held: false, whole: false, third: false, best: 0, plays: 0 }, gained = [];
  const now = { ...was, plays: was.plays + 1 };
  if (r.wild === true) {
    if (r.won && r.marks?.wild === true && was.held && !wildHeld(c, r.site)) { now.wild = true; gained.push('wild'); }
  } else if (r.won) { for (const m of MARKS) if (r.marks[m] && !was[m]) { now[m] = true; gained.push(m); } now.best = Math.max(was.best, r.kept); withSent(now, Math.max(sentIn(was), sendOf(r.prot))); }
  c.sites[r.site] = now; c.runs++;
  return gained;
}
export function see(c, keys) { let any = false; for (const k of keys) if (GUIDE.includes(k) && !c.seen[k]) { c.seen[k] = true; any = true; } return any; }

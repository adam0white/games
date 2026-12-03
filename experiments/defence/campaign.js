// Body Defence: the campaign between sites. Pure (no window): the page and check.mjs both use it.
// One value under defence:campaign:v1: which sites are held and with which marks, the traits chosen in the marrow, and
// what the field guide has met. Nothing here is ever spent: marks only add, a trait can be changed at any time, and no
// field depends on the clock, so stepping away costs nothing.
import { SITES, ORDER } from './sites.js';

export const CAMPAIGN_KEY = 'defence:campaign:v1';
export const CAMPAIGN_VERSION = 1;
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
    if (!obj(x) || MARKS.some(m => typeof x[m] !== 'boolean')) return null;
    c.sites[id] = withSent({ held: x.held, whole: x.held && x.whole, third: x.held && x.third, best: Number.isFinite(x.best) ? Math.max(0, Math.min(1, x.best)) : 0, plays: Number.isFinite(x.plays) ? Math.max(0, Math.floor(x.plays)) : 0 }, sentIn(x));
    if (x.held && x.wild === true) c.sites[id].wild = true;
  }
  for (const k of GUIDE) if (o.seen[k] === true) c.seen[k] = true;
  c.runs = Number.isFinite(o.runs) ? Math.max(0, Math.floor(o.runs)) : 0;
  c.traits = o.traits.filter(tr => TRAITS.includes(tr));
  c.traits = chosen(c);
  return c;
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

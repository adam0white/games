// The save of version 3: one key, shared by every open tab. A change is a function of the whole save. It is written at once, and it
// is made again on whatever the storage holds later if another tab wrote over it or the device could not write (makeSave below).
import { readJson } from '../kit/save.js';
import * as v3 from './v3.js';

// The version of the rules a state was made with. States from before the field existed are version 3.
export const RULES = v3.RULES ?? 3, rulesOf = s => s?.rules ?? 3;

export const KEY = 'substitute:path', OLD = 'substitute:club';
export const CUPS = ['clean','four','agree','peace','moment','days','six','every'];
const OPEN_MAX = 80, FOUND_MAX = 200, OVER_MAX = 60, DAYS_MAX = 60, DAYS_KEPT = 2000, SEEDS_MAX = 60, OWED_MAX = 12, WON_MAX = 3;
const obj = x => x && typeof x === 'object' && !Array.isArray(x) ? x : {};
const list = (x, ok) => [...new Set(Array.isArray(x) ? x.filter(ok) : [])];
const word = x => typeof x === 'string' && x.length > 0 && x.length < 80;
const isDay = x => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) && !Number.isNaN(Date.parse(x + 'T00:00:00Z')) && new Date(x + 'T00:00:00Z').toISOString().slice(0, 10) === x;      // February 31 is no day

// A match or puzzle in progress: { uid, slot, kind, step, day, find, of, tries, from, moves, now, rev, at, send }. `from` is the whole state before
// the first play, `moves` is every play since, `now` is the state after the last of them. rev names the write: tab and number.
// send: every play so far was made while recording was on. Without it nothing about this run is ever sent.
export const stateOf = run => run.moves.reduce(v3.play, structuredClone(run.from));
const CORE = ['turn','limit','side','k','goals','pos','opp','on','bench','hearts','en','ran','sore','subs','outcome'];
const core = s => Object.fromEntries(CORE.map(f => [f, s[f]]));
// The state a saved run goes on from, or null when it was begun by other rules or today's do not lead to the position the player left.
export function resumed(run) {
  let s; try { s = stateOf(run); } catch { return null; }
  if (!Array.isArray(s?.pos) || !s.pos.length) return null;
  if (rulesOf(run.from) !== RULES) return null;      // the plays that come would go by other rules than the ones that are over
  return !run.now || JSON.stringify(core(s)) === JSON.stringify(core(run.now)) ? s : null;
}
const isRun = r => word(r?.uid) && word(r.slot) && ['step','daily','moment','find'].includes(r.kind) && (r.kind !== 'daily' || isDay(r.day) && r.slot === 'daily:' + r.day) && Array.isArray(r.moves) && Array.isArray(r.from?.pos);      // a day becomes a key of `days`, so it has to be one, and the one its slot names
function runs(x) {
  const out = {};
  for (const r of Object.values(obj(x)).filter(isRun)) if (!out[r.slot] || (r.at ?? 0) > (out[r.slot].at ?? 0)) out[r.slot] = r;
  return Object.fromEntries(Object.entries(out).sort((a, b) => (b[1].at ?? 0) - (a[1].at ?? 0)).slice(0, OPEN_MAX));
}
// days: the first result of every day played. The last DAYS_MAX keep the marks of each play, older ones only the result: a day that was played stays a day
// that was played, and its first result is never taken for a new one. won: up to three days that were won, for the trophy; no result is needed for it later.
const allDays = x => Object.entries(obj(x)).filter(([d, r]) => isDay(d) && Array.isArray(r?.goals) && ['won','lost','drew'].includes(r.outcome)).sort();
const days = x => Object.fromEntries(allDays(x).slice(-DAYS_KEPT).map(([d, r], i, all) => [d, i < all.length - DAYS_MAX ? { goals:r.goals, outcome:r.outcome, ...(r.won ? { won:true } : {}) } : r]));
const won = x => [...new Set([...list(x.won, isDay), ...allDays(x.days).filter(([, r]) => r.won || r.outcome === 'won').map(([d]) => d)])].sort().slice(0, WON_MAX);
// no: what was refused in a match before its first play, by slot ('person.cause'). Such a match is not in `open` yet; its first play takes them over.
const refused = x => Object.fromEntries(Object.entries(obj(x)).map(([slot, l]) => [slot, list(l, word).slice(0, 40)]).filter(([slot, l]) => word(slot) && l.length).slice(-SEEDS_MAX));
// owed: solved moments whose heart nobody has got yet, the oldest first. They wait next to the moment of a later match (`moment`), not in its place.
const owed = x => { const over = list(x.over, word), seen = new Set(), all = [...Array.isArray(x.owed) ? x.owed : [], ...x.moment?.solved ? [x.moment] : []]; return all.filter(m => m && word(m.uid) && word(m.step) && Array.isArray(m.state?.pos) && !over.includes(m.uid) && !seen.has(m.uid) && seen.add(m.uid)).slice(-OWED_MAX); };
// look: a match that has ended and has not been searched for its moment yet: { uid, step, tries, send, from, moves, outcome }. A reload during its last film searches it then.
const lookOf = x => x && word(x.uid) && word(x.step) && Array.isArray(x.moves) && Array.isArray(x.from?.pos) && ['won','lost','drew'].includes(x.outcome) ? x : null;

// seeds: the seed of a step that has been opened and not finished, by step. A reload before the first play, or another choice of the
// three who start, then gets the same kick-off and not a better one.
const seeds = x => Object.fromEntries(Object.entries(obj(x)).filter(([id, n]) => word(id) && Number.isInteger(n) && n > 0 && n <= 1e9).slice(-SEEDS_MAX));
// met: the people ('p4') and chapters ('bus') whose card the player has seen. A save from before these cards knows everybody who is already there.
const known = (path, p) => [...path.people(p).map(i => 'p' + i), ...path.CHAPTERS.filter(c => path.isOpen(p, c.steps[0])).map(c => c.id)];

// found: the ids of the solved positions of moments.js. Only ever added to, each by a change of its own, so what two tabs solve is all kept. An id this
// version does not know stays: it may come from a newer one.

// The number of the last change of each tab that this save contains.
const TABS = 12, tabs = x => Object.fromEntries(Object.entries(obj(x)).filter(([id, n]) => word(id) && Number.isInteger(n) && n > 0).slice(-TABS));

export function makeSave(path, { off = false, onStuck = () => {}, onRepair = () => {} } = {}) {
  const fresh = () => ({ v:1, p:path.fresh(), open:{}, over:[], moment:null, owed:[], look:null, days:{}, won:[], no:{}, cups:[], found:[], lineup:[], seeds:{}, met:known(path, path.fresh()), by:{} });
  const clean = x => x?.v !== 1 ? fresh() : { v:1, p:path.clean(x.p), seeds:seeds(x.seeds), met:Array.isArray(x.met) ? list(x.met, word).slice(0, 40) : known(path, path.clean(x.p)), open:runs(x.open), over:list(x.over, word).slice(-OVER_MAX),
    owed:owed(x), look:lookOf(x.look), won:won(x), no:refused(x.no),
    moment:x.moment && !x.moment.solved && word(x.moment.step) && Array.isArray(x.moment.state?.pos) && !list(x.over, word).includes(x.moment.uid) ? x.moment : null, days:days(x.days), cups:list(x.cups, c => CUPS.includes(c)), found:list(x.found, word).slice(0, FOUND_MAX),
    lineup:list(x.lineup, i => Number.isInteger(i) && i >= 0 && i < 5).slice(0, 3), by:tabs(x.by) };
  // The storage and the locks of this page, asked once: a late look must not read those of another page (coach-check.mjs opens many).
  const box = (() => { try { return globalThis.localStorage; } catch { return null; } })(), locks = globalThis.navigator?.locks;
  const read = () => { try { return JSON.parse(box.getItem(KEY)); } catch { return null; } };
  const write = () => { try { box.setItem(KEY, JSON.stringify(data)); return true; } catch { return false; } };
  const me = Math.random().toString(36).slice(2, 9) || 'tab';
  // mine: the changes of this tab, oldest first, kept until the storage has held them for KEEP ms.
  const KEEP = 10000; let data = clean(off ? null : read()), mine = [], count = 0, stuck = false, lost = false, waiting = 0;      // lost: the storage lacked one of them, and the page has not been told
  // Takes what the storage holds and makes the changes of this tab again that it does not contain.
  function sync() {
    if (off) return data;
    const now = read(); if (now?.v !== 1) return data;
    const d = clean(now), held = d.by[me] ?? 0, again = mine.filter(c => c.n > held);
    for (const c of again) c.change(d);
    if (again.length) { sign(d); lost = true; }
    data = d; mine = mine.filter(c => c.n > held || Date.now() - c.at < KEEP);
    return data;
  }
  const sign = d => { delete d.by[me]; d.by[me] = count; d.by = tabs(d.by); };
  function put() { const ok = write(); if (!ok || stuck) onStuck(!ok); stuck = !ok; return ok; }
  // change(d) works on the whole save and may run again later on a newer one: it asks for no time and no chance, and does nothing the second time.
  function update(change) {
    sync();
    const out = change(data);
    if (off) return out;
    mine.push({ n:++count, change, at:Date.now() }); sign(data); put(); later();
    return out;
  }
  // Two tabs can read the same save and write one after the other. So each looks again, in turn where the browser has locks.
  function check() { sync(); if (lost && put()) { lost = false; onRepair(); } }
  const look = () => { try { return locks?.request ? locks.request(KEY, check).catch(check) : check(); } catch { check(); } };
  function later() { if (waiting) return; waiting = 1; setTimeout(look, 60); setTimeout(() => { waiting = 0; look(); }, 700); }
  // Whether this page still has the newest position of a run: 'kept', 'over' (finished in another tab) or 'moved' (played on in another
  // tab, or another tab has its own match on the same step).
  const standing = (d, uid, slot, rev) => { const there = d.open[slot]; return d.over.includes(uid) ? 'over' : there && (there.uid !== uid || there.rev !== rev) ? 'moved' : 'kept'; };
  const next = () => `${me}.${count + 1}`;
  const shut = (d, uid, slot) => { d.over = [...d.over.filter(x => x !== uid), uid].slice(-OVER_MAX); if (d.open[slot]?.uid === uid) delete d.open[slot]; delete d.no[slot]; };
  const both = (...lists) => [...new Set(lists.flatMap(l => l ?? []))];
  return {
    get data() { return data; }, get stuck() { return stuck; }, sync, update, check,
    where(run) { sync(); return standing(data, run.uid, run.slot, run.rev); },
    // Keeps the match as it stands after a play. Anything but 'kept' writes nothing, and the page takes the stored one.
    keep(run, state) {
      const { moves, args, ...now } = state, was = run.rev, r = structuredClone({ ...run, moves, now, rev:next(), at:Date.now() });
      const how = update(d => { const h = standing(d, r.uid, r.slot, was); if (h !== 'kept') return h; r.no = both(r.no, d.open[r.slot]?.no, d.no[r.slot]); delete d.no[r.slot]; d.open = runs({ ...d.open, [r.slot]:structuredClone(r) }); return h; });      // what was refused in another tab meanwhile adds up
      if (how === 'kept') Object.assign(run, { moves:r.moves, now:r.now, rev:r.rev, at:r.at, no:r.no });
      return how;
    },
    // Somebody refused an order in this run. Kept at once, not only with the next play: a reload does not take a no back.
    refuse(run, no) {
      const { uid, slot } = run, before = !run.moves.length;
      update(d => { const x = d.open[slot]; if (x?.uid === uid) x.no = both(x.no, [no]); else if (before && !x && !d.over.includes(uid)) d.no[slot] = both(d.no[slot], [no]); });
    },
    // The run is over: it leaves the list, and credit(d, { no, again }) adds what it brought, all in the same write. `anew`: thrown away, so the next one gets another kick-off.
    // Whether this tab may end the run is asked once. When another tab writes over the end, it is made again whatever that tab has played meanwhile:
    // the player has seen the result. no: every order refused in this run, in any tab. again: another tab has ended the same run too, so what is counted is counted.
    close(run, credit = () => {}, { anew = true } = {}) {
      const { uid, slot, rev, kind, step } = run; let first = '', seed;
      return update(d => {
        if (!first) { first = standing(d, uid, slot, rev); seed = d.seeds[step]; }
        if (first !== 'kept') return first;
        const there = d.open[slot], no = both(run.no, there?.uid === uid ? there.no : null, there ? null : d.no[slot]), again = d.over.includes(uid);
        if (kind === 'step' && anew && d.seeds[step] === seed) delete d.seeds[step];
        shut(d, uid, slot); credit(d, { no, again }); return first;
      });
    },
    // The seed of a step: a new one the first time, then the same one until the step is closed.
    seed(id) { const s = 1 + Math.floor(Math.random() * 1e9); return update(d => d.seeds[id] ??= s); },
  };
}

// The first season's save, read only. The page never writes this key.
export function oldClub() {
  const d = readJson(OLD);
  if (d?.v !== 1) return null;
  const going = r => Boolean(r && Array.isArray(r.moves)), ids = ['sunday','bus','hounds','foxes','mirrors','crown'];
  // Before that season had an order of its own, `unlocked` counted beaten teams in the order of `ids`; club.js still reads it that way, and so does this.
  const count = Number.isInteger(d.unlocked) && d.unlocked > 0 ? d.unlocked : 0;
  return { beaten:[...new Set([...list(d.beaten, x => ids.includes(x)), ...ids.slice(0, count)])], stars:list(d.stars, x => ids.includes(x)), cups:list(d.cups, x => /^cup[A-Z]/.test(x)),
    solved:list(d.solved, Number.isInteger).length, open:['season','pieces','daily'].filter(m => going(d.open?.[m])).concat(going(d.current) ? ['season'] : []).slice(0, 1)[0] ?? '' };
}

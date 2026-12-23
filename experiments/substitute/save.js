// The save of version 3: one key, read again before every change, so two open tabs lose nothing.
// makeSave(path) gives every page its own copy; nothing is kept in this module.
import { readJson, writeJson } from '../kit/save.js';
import { play } from './v3.js';

export const KEY = 'substitute:path', OLD = 'substitute:club';
export const CUPS = ['clean','four','agree','peace','moment','days'];
const OPEN_MAX = 40, OVER_MAX = 60, DAYS_MAX = 60, SEEDS_MAX = 40;
const obj = x => x && typeof x === 'object' && !Array.isArray(x) ? x : {};
const list = (x, ok) => [...new Set(Array.isArray(x) ? x.filter(ok) : [])];
const word = x => typeof x === 'string' && x.length > 0 && x.length < 80;
const isDay = x => /^\d{4}-\d{2}-\d{2}$/.test(x);

// A match or puzzle in progress: { uid, slot, kind, step, day, tries, from, moves }. `from` is the whole state before the
// first play and `moves` is every play since, so the state after a reload is computed by the same rules and is the same.
export const stateOf = run => run.moves.reduce(play, structuredClone(run.from));
const isRun = r => word(r?.uid) && word(r.slot) && ['step','daily','moment'].includes(r.kind) && Array.isArray(r.moves) && r.from?.v === 3 && Array.isArray(r.from.pos);
function runs(x) {
  const out = {};
  for (const r of Object.values(obj(x)).filter(isRun)) if (!out[r.slot] || (r.at ?? 0) > (out[r.slot].at ?? 0)) out[r.slot] = r;
  return Object.fromEntries(Object.entries(out).sort((a, b) => (b[1].at ?? 0) - (a[1].at ?? 0)).slice(0, OPEN_MAX));
}
const days = x => Object.fromEntries(Object.entries(obj(x)).filter(([d, r]) => isDay(d) && Array.isArray(r?.goals) && ['won','lost','drew'].includes(r.outcome)).sort().slice(-DAYS_MAX));

// seeds: the seed of a step that has been opened and not finished, by step. A reload before the first play, or another choice of the
// three who start, then gets the same kick-off and not a better one.
const seeds = x => Object.fromEntries(Object.entries(obj(x)).filter(([id, n]) => word(id) && Number.isInteger(n) && n > 0 && n <= 1e9).slice(-SEEDS_MAX));
// met: the people ('p4') and chapters ('bus') whose card the player has seen. A save from before these cards knows everybody who is already there.
const known = (path, p) => [...path.people(p).map(i => 'p' + i), ...path.CHAPTERS.filter(c => path.isOpen(p, c.steps[0])).map(c => c.id)];

export function makeSave(path, { off = false, onStuck = () => {} } = {}) {
  const fresh = () => ({ v:1, p:path.fresh(), open:{}, over:[], moment:null, days:{}, cups:[], lineup:[], seeds:{}, met:known(path, path.fresh()) });
  const clean = x => x?.v !== 1 ? fresh() : { v:1, p:path.clean(x.p), seeds:seeds(x.seeds), met:Array.isArray(x.met) ? list(x.met, word).slice(0, 40) : known(path, path.clean(x.p)), open:runs(x.open), over:list(x.over, word).slice(-OVER_MAX),
    moment:x.moment && word(x.moment.step) && x.moment.state?.v === 3 && !list(x.over, word).includes(x.moment.uid) ? x.moment : null, days:days(x.days), cups:list(x.cups, c => CUPS.includes(c)),
    lineup:list(x.lineup, i => Number.isInteger(i) && i >= 0 && i < 5).slice(0, 3) };
  // Only needed when this device could not write: then the page holds changes the storage does not have.
  function merge(mine, now) {
    const over = list([...now.over, ...mine.over], word).slice(-OVER_MAX), open = runs([...Object.values(now.open), ...Object.values(mine.open)]);
    for (const [slot, r] of Object.entries(open)) if (over.includes(r.uid)) delete open[slot];
    const moment = mine.moment ?? now.moment;
    return { v:1, p:path.merge(mine.p, now.p), over, open, moment:moment && over.includes(moment.uid) ? null : moment, days:{ ...mine.days, ...now.days }, cups:list([...now.cups, ...mine.cups], word), lineup:mine.lineup, seeds:{ ...now.seeds, ...mine.seeds }, met:list([...now.met, ...mine.met], word) };
  }
  let data = clean(off ? null : readJson(KEY)), stuck = false;
  function sync() {
    if (off) return data;
    const now = readJson(KEY);
    if (now?.v === 1) data = stuck ? merge(data, clean(now)) : clean(now);
    return data;
  }
  function update(change) {
    sync();
    const out = change(data);
    if (!off) { stuck = !writeJson(KEY, data); if (stuck) onStuck(); }
    return out;
  }
  return {
    get data() { return data; }, sync, update,
    // Keeps the match as it stands: 'kept'. 'over' when another tab has finished this one, 'moved' when another tab has
    // played on in it since this tab last read it, or has its own match on the same step; then nothing is written and the page takes the stored one.
    keep(run, moves) { return update(d => {
      const there = d.open[run.slot];
      if (d.over.includes(run.uid)) return 'over';
      if (there && (there.uid !== run.uid || there.rev !== run.rev)) return 'moved';
      run.moves = moves.slice(); run.at = Date.now(); run.rev = (run.rev ?? 0) + 1;
      d.open = runs({ ...d.open, [run.slot]:structuredClone(run) });
      return 'kept';
    }); },
    // The seed of a step: a new one the first time, then the same one until the step is closed.
    seed(id) { return update(d => d.seeds[id] ??= 1 + Math.floor(Math.random() * 1e9)); },
    // Takes it off the list for good. False when another tab did so first.
    close(run) { return update(d => { if (d.over.includes(run.uid)) return false; if (run.kind === 'step') delete d.seeds[run.step]; d.over = [...d.over, run.uid].slice(-OVER_MAX); if (d.open[run.slot]?.uid === run.uid) delete d.open[run.slot]; return true; }); },
  };
}

// The first season's save, read only. The page never writes this key.
export function oldClub() {
  const d = readJson(OLD);
  if (d?.v !== 1) return null;
  const going = r => Boolean(r && Array.isArray(r.moves)), ids = ['sunday','bus','hounds','foxes','mirrors','crown'];
  return { beaten:list(d.beaten, x => ids.includes(x)), stars:list(d.stars, x => ids.includes(x)), cups:list(d.cups, x => /^cup[A-Z]/.test(x)),
    solved:list(d.solved, Number.isInteger).length, open:['season','pieces','daily'].filter(m => going(d.open?.[m])).concat(going(d.current) ? ['season'] : []).slice(0, 1)[0] ?? '' };
}

// Which save a tab plays, when it may write, and how much wall time it credits. No storage and no clock are read
// here: the page passes both in, so check.mjs runs the same decisions the page runs.
//   io: { raw(key) -> text or null, put(key, text) -> true when written }
export const SAVE = 'intern:run:v3';       // this build's run
export const V2 = 'intern:run:v2';         // a run from builds 2.0 to 2.2: read to continue it, never written
export const OLD = 'intern:run:v1';        // a round 1 run: read to continue it, never written
export const KEPT = 'intern:run:v3:kept';  // a save this build could not read, copied here untouched
export const LIVE = 5000;                  // a gap this short is a page that is open and ticking

const whole = n => Number.isSafeInteger(n) && n >= 0;
const KNOWN = ['state', 'at', 'revision', 'theme', 'owed', 'old'];
function parse(text) { try { return JSON.parse(text); } catch { return null; } }
// The rules read a save and say no by returning nothing. A save that makes them throw is unreadable too: it is never
// allowed to stop the page from starting.
function read(rule, data) { try { return rule(data); } catch { return null; } }

// The run an earlier build left: a v2 save when there is one (even an unreadable one: it is never skipped for the
// older v1), else a round 1 save. { kind: 'none' }, { kind: 'bad', text } or a run marked `migrated`.
function fromOld(io, rules, revision = -1) {
  const text = io.raw(V2);
  if (text !== null && text !== undefined) {
    const save = parse(text);
    const state = save && typeof save === 'object' ? read(rules.restore, save.state) : null;
    if (!state || !whole(save.at)) return { kind: 'bad', text };
    return { kind: 'run', state, at: save.at, revision, theme: save.theme ?? null, owed: whole(save.owed) ? save.owed : 0, old: save.at, migrated: true, extra: {} };
  }
  const save = parse(io.raw(OLD));
  const state = save && read(rules.migrate, save.state);
  if (!state || !whole(save.at)) return { kind: 'none' };
  return { kind: 'run', state, at: save.at, revision, theme: save.theme ?? null, owed: 0, old: save.at, migrated: true, extra: {} };
}

// The save as this build reads it: { kind: 'none' }, { kind: 'bad', text } or a run.
function current(io, rules) {
  const text = io.raw(SAVE);
  if (text === null || text === undefined) return { kind: 'none' };
  const save = parse(text);
  const state = save && typeof save === 'object' ? read(rules.restore, save.state) : null;
  if (!state || !whole(save.at)) return { kind: 'bad', text };
  const extra = {};
  for (const key of Object.keys(save)) if (!KNOWN.includes(key)) extra[key] = save[key];   // a later build's fields ride along
  return { kind: 'run', state, at: save.at, revision: whole(save.revision) ? save.revision : 0, theme: save.theme ?? null,
    owed: whole(save.owed) ? save.owed : 0, old: whole(save.old) ? save.old : null, migrated: false, extra };
}

// What a tab starts from.
//   v3 present and readable: play it. One exception (a tab still on an earlier build keeps writing v2 or v1): while
//     the v3 save is exactly as migration left it (no input stored since; it still carries `old`), a newer earlier
//     save is migrated again.
//   v3 present and unreadable: copy it aside, play nothing, write nothing ('blocked').
//   v3 absent: continue the v2 save, or with no v2 the round 1 save. An unreadable v2 blocks the same way.
export function load(io, rules) {
  const now = current(io, rules);
  if (now.kind === 'bad') { io.put(KEPT, now.text); return { kind: 'blocked' }; }
  if (now.kind === 'none') {
    const before = fromOld(io, rules);
    if (before.kind === 'bad') { io.put(KEPT, before.text); return { kind: 'blocked' }; }
    return before.kind === 'run' ? before : { kind: 'new' };
  }
  if (now.old !== null) {
    const again = fromOld(io, rules, now.revision);
    if (again.kind === 'run' && again.at > now.old) return again;
  }
  return now;
}

// Before a tab commits anything: 'keep' what it has, 'adopt' a newer save, or 'block' because the save in storage
// cannot be read by this build (this tab never wrote it, so it is someone else's and newer for all we can tell).
export function latest(io, rules, revision) {
  const now = current(io, rules);
  if (now.kind === 'bad') { io.put(KEPT, now.text); return { kind: 'block' }; }
  if (now.kind === 'none' || now.revision <= revision) return { kind: 'keep' };
  return { ...now, kind: 'adopt' };
}

// The text a tab writes. `pristine` is a migrated run with no input stored yet.
export function envelope({ state, at, revision, theme, owed = 0, old = null, pristine = false, extra = {} }) {
  const save = { ...extra, state, at, revision, theme };
  if (owed) save.owed = owed;
  if (pristine && old !== null) save.old = old;
  return JSON.stringify(save);
}

// Wall time to credit. A clock that moved backwards never freezes the run: the save follows the wall at once and the
// size of the jump is remembered. Each later away-sized gap (longer than LIVE) is shortened by what is still owed, and
// only the part it used is taken off the debt.
export function clock({ at, owed = 0 }, wall) {
  if (wall < at) return { at: wall, owed: owed + (at - wall), credit: 0, away: false };
  const gap = wall - at;
  // `away`: the page was not ticking through this gap (closed, hidden or paused). The Company's line reads it.
  if (gap <= LIVE || !owed) return { at: wall, owed, credit: gap, away: gap > LIVE };
  const used = Math.min(gap, owed);
  return { at: wall, owed: owed - used, credit: gap - used, away: true };
}

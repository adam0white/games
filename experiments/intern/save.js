// Which save a tab plays, when it may write, and how much wall time it credits. No storage and no clock are read
// here: the page passes both in, so check.mjs runs the same decisions the page runs.
//   io: { raw(key) -> text or null, put(key, text) -> true when written }
export const SAVE = 'intern:run:v2';       // this build's run
export const OLD = 'intern:run:v1';        // a round 1 run: read to continue it, never written
export const KEPT = 'intern:run:v2:kept';  // a v2 save this build could not read, copied here untouched
export const LIVE = 5000;                  // a gap this short is a page that is open and ticking

const whole = n => Number.isSafeInteger(n) && n >= 0;
const KNOWN = ['state', 'at', 'revision', 'theme', 'owed', 'old'];
function parse(text) { try { return JSON.parse(text); } catch { return null; } }

function fromOld(io, rules, revision = -1) {
  const save = parse(io.raw(OLD));
  const state = save && rules.migrate(save.state);
  if (!state || !whole(save.at)) return null;
  return { kind: 'run', state, at: save.at, revision, theme: save.theme ?? null, owed: 0, old: save.at, migrated: true, extra: {} };
}

// The save as this build reads it: { kind: 'none' }, { kind: 'bad', text } or a run.
function current(io, rules) {
  const text = io.raw(SAVE);
  if (text === null || text === undefined) return { kind: 'none' };
  const save = parse(text);
  const state = save && typeof save === 'object' ? rules.restore(save.state) : null;
  if (!state || !whole(save.at)) return { kind: 'bad', text };
  const extra = {};
  for (const key of Object.keys(save)) if (!KNOWN.includes(key)) extra[key] = save[key];   // a later build's fields ride along
  return { kind: 'run', state, at: save.at, revision: whole(save.revision) ? save.revision : 0, theme: save.theme ?? null,
    owed: whole(save.owed) ? save.owed : 0, old: whole(save.old) ? save.old : null, migrated: false, extra };
}

// What a tab starts from.
//   v2 present and readable: play it. One exception (a tab still on the round 1 build keeps writing v1): while the v2
//     save is exactly as migration left it (no input stored since; it still carries `old`), a newer v1 is migrated again.
//   v2 present and unreadable: copy it aside, play nothing, write nothing ('blocked').
//   v2 absent: continue a round 1 save if there is one.
export function load(io, rules) {
  const now = current(io, rules);
  if (now.kind === 'bad') { io.put(KEPT, now.text); return { kind: 'blocked' }; }
  if (now.kind === 'none') return fromOld(io, rules) ?? { kind: 'new' };
  if (now.old !== null) {
    const again = fromOld(io, rules, now.revision);
    if (again && again.at > now.old) return again;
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
  if (wall < at) return { at: wall, owed: owed + (at - wall), credit: 0 };
  const gap = wall - at;
  if (gap <= LIVE || !owed) return { at: wall, owed, credit: gap };
  const used = Math.min(gap, owed);
  return { at: wall, owed: owed - used, credit: gap - used };
}

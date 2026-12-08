// Pure measures shared by scripts/lab-mine.mjs (local) and scripts/retune-core.mjs (local report and the cloud Worker in
// workers/retune). No Node imports: the Worker bundles this file.

// Counts of each value, most common first (ties keep first-seen order). Values f maps to undefined or null are skipped.
export const count = (xs, f = x => x) => { const m = new Map(); for (const x of xs) { const k = f(x); if (k === undefined || k === null) continue; m.set(k, (m.get(k) ?? 0) + 1); } return [...m].sort((a, b) => b[1] - a[1]); };

// A first run that starts past the beginning (night, level, day or tier above 1, carried over from a save) is not a
// newcomer's first session.
const CARRY = ['night', 'level', 'day', 'tier'];
export const freshStart = start => !CARRY.some(k => Number.isFinite(Number(start?.[k])) && Number(start[k]) > 1);

// Button presses (trace 'p', since 2026-12-01) that no click on the same button followed within 1.5 s: the button was
// disabled, or it acts on pointerdown. Either way the trace said nothing about it before (lab-fsf).
export function silentPresses(runs) {
  const out = [];
  for (const r of runs) {
    const tr = r.data.trace ?? [];
    for (const [i, x] of tr.entries()) if (x[1] === 'p' && !tr.slice(i + 1).some(y => y[1] === 'b' && y[2] === x[2] && y[0] - x[0] <= 1500)) out.push(x[2]);
  }
  return count(out);
}

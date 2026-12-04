// Shared helpers for the modifiers (./index.js). Pure: no DOM, no clock, no Math.random, and never Lantern's random streams
// (s.r, s.q), so a seed lays the same river with or without a modifier before the modifier touches it.
export const clamp = (n, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));
export const smooth = n => { n = clamp(n); return n * n * (3 - 2 * n); };
// A fixed hash of a number, 0 to 1: the same answer for the same rock or ember on every phone.
export const frac = v => { const f = Math.sin(v) * 43758.5453; return f - Math.floor(f); };
// Keep a share of Lantern's own embers (not the opening and lesson embers, gifts or wisps), the same ones on every run of a seed.
const KEEP = new WeakMap();
export function thin(s, share) {
  if (share >= 1) return;
  s.embers = s.embers.filter(m => {
    if (m.got || m.kind !== 'ember' || m.opening || m.path) return true;
    let k = KEEP.get(m); if (k === undefined) { k = frac(m.x * 9301 + m.y * 4973) < share; KEEP.set(m, k); }
    return k;
  });
}
// A blow the layer deals itself (Duet's second boat and its rope), by sim.js's own rule: a shield left from an old save takes it,
// else a spare heart, else the run ends. Returns true when the run ended.
export function blow(s, cause, x, y) {
  s.impact = { x, y, cause };
  if (s.shield) { s.shield--; s.safe = 1.2; s.events.push('break'); return false; }
  if (s.hearts > 1) { s.hearts--; s.safe = s.grace ?? 1.6; s.events.push('hurt'); return false; }
  s.hearts = 0; s.over = cause; s.events.push('hit'); return true;
}

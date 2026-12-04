// Shared helpers for the modifiers (./index.js). Pure: no DOM, no clock, no Math.random, and never Lantern's random streams
// (s.r, s.q), so a seed lays the same river with or without a modifier before the modifier touches it.
export const clamp = (n, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));
export const smooth = n => { n = clamp(n); return n * n * (3 - 2 * n); };
// A fixed hash of a number, 0 to 1: the same answer for the same rock or ember on every phone.
export const frac = v => { const f = Math.sin(v) * 43758.5453; return f - Math.floor(f); };
// Lantern's own embers that a modifier may thin or copy: not the opening and lesson embers, gifts or wisps.
const own = m => !m.got && m.kind === 'ember' && !m.opening && !m.path && !m.copy;
// Keep a share of Lantern's own embers, the same ones on every run of a seed. Round seventeen: the array is rebuilt only on a tick that
// brings an ember not judged before (it used to be rebuilt every tick).
const KEEP = new WeakMap();
export function thin(s, share) {
  if (share >= 1) return;
  let fresh = false;
  for (const m of s.embers) if (own(m) && !KEEP.has(m)) { KEEP.set(m, frac(m.x * 9301 + m.y * 4973) < share); fresh = true; }
  if (fresh) s.embers = s.embers.filter(m => !own(m) || KEEP.get(m));
}
// Round seventeen: more embers. Each of Lantern's own embers brings (share - 1) more on average (a whole part always, the rest by a fixed
// hash), each a little further down the river and to one side, inside the reeds. The list stays in river order (step() drops embers from
// its front by distance).
const COPIED = new WeakSet();
export function enrich(s, share, centre, half) {
  if (share <= 1) return;
  let add = null;
  for (const m of s.embers) {
    if (!own(m) || COPIED.has(m)) continue;
    COPIED.add(m);
    const extra = Math.floor(share - 1) + (frac(m.x * 7127 + m.y * 3301) < share - 1 - Math.floor(share - 1) ? 1 : 0);
    for (let i = 1; i <= extra; i++) {
      const y = m.y + 0.11 * i, c = centre(s, y), h = half(s, y) - 0.05, side = i % 2 ? 1 : -1;
      (add ??= []).push({ ...m, x: clamp(m.x + side * 0.07 * Math.ceil(i / 2), c - h, c + h), y, copy: true });
    }
  }
  if (add) { s.embers.push(...add); s.embers.sort((a, b) => a.y - b.y); }
}
// A blow the layer deals itself (Duet's second boat and its rope), by sim.js's own rule: a shield left from an old save takes it,
// else a spare heart, else the run ends. Returns true when the run ended.
export function blow(s, cause, x, y) {
  s.impact = { x, y, cause };
  if (s.shield) { s.shield--; s.safe = 1.2; s.events.push('break'); return false; }
  if (s.hearts > 1) { s.hearts--; s.safe = s.grace ?? 1.6; s.events.push('hurt'); return false; }
  s.hearts = 0; s.over = cause; s.events.push('hit'); return true;
}

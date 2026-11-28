// A difficulty gradient for any game: easy at the start, comfortably hard soon, and harder for as long as the
// player keeps going (the owner, 2026-11-28). Two small functions, used together.
//
//   const D = grade(progress, half)        how far along the gradient: 0 at the start, then logarithmic, no ceiling
//   const v = toward(start, limit, D)      one scalar at that point: starts at `start`, nears `limit`, never reaches it
//
// `progress` is the game's one measure of how far the player has come (a rank, a day, a level; never negative).
// `half` is the progress at which D is ln 2, about 0.69; with rate 1 a scalar is then halfway from start to limit.
// Half of all the hardening happens by then; a small `half` front-loads the curve.
// Because a scalar only nears its limit, the limit is a promise in human units ("never under 200 ms") that holds at
// any progress. `rate` above 1 makes one scalar harden sooner than the others, under 1 later.
// A mode that should be faster throughout (a rush, a hard setting) multiplies the rates a scalar feeds, not D.
export const grade = (progress, half = 1) => Math.log1p(Math.max(0, +progress || 0) / half);
export const toward = (start, limit, D, rate = 1) => limit + (start - limit) * Math.exp(-rate * Math.max(0, D));

// ---- More of the same kit (2026-11-28). Principles, sources and what each one is for: docs/design/principles.md ----
// Everything here is pure (no window, no document, no clock, no random source of its own) and adds exports only.
// Not for a sim that two phones run in lockstep: Math.exp and Math.log1p may differ in the last bit between engines
// (see samemath.js). In such a game one side works the numbers out before the match and sends them.

// An upgrade eases one scalar. `minus` takes a fixed amount off D (the scalar sits where it sat some progress ago, and
// the gradient still wins in the end); `over` divides D (the scalar hardens more slowly for good). Neither can take a
// scalar past its easy start or make more progress easier than less.
export const relief = (D, { minus = 0, over = 1 } = {}) => Math.max(0, Math.max(0, +D || 0) - Math.max(0, minus)) / Math.max(1, over);

// A breather: progress that climbs, then drops back by `drop` at the start of each `period`, so a peak is followed by
// a rest and the trend still rises (keep drop under period). Feed the result to grade().
export function sawtooth(progress, period, drop) {
  const p = Math.max(0, +progress || 0); if (!(period > 0) || !(drop > 0)) return p;
  const into = p / period - Math.floor(p / period);          // 0 at the start of a period, nearly 1 at its peak
  return Math.max(0, p - drop * (1 - into));
}

// A timing window in human units. A person's release lands off the mark by a normal error (sd in ms, plus a steady
// bias if any); hitChance is the share that land inside a window of `width` ms centred on the mark.
// windowFor is the inverse: the width that gives a wanted share. Abramowitz and Stegun 7.1.26, error under 1.5e-7.
function erf(x) {
  const s = x < 0 ? -1 : 1, a = Math.abs(x), t = 1 / (1 + 0.3275911 * a);
  return s * (1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a));
}
const phi = z => 0.5 * (1 + erf(z / Math.SQRT2));
export function hitChance(width, sd, bias = 0) {
  if (!(width > 0)) return 0; if (!(sd > 0)) return Math.abs(bias) < width / 2 ? 1 : 0;
  return phi((width / 2 - bias) / sd) - phi((-width / 2 - bias) / sd);
}
export function windowFor(chance, sd, bias = 0) {
  const want = Math.min(0.999999, Math.max(0, chance)); let lo = 0, hi = 2 * Math.abs(bias) + 12 * sd;
  for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (hitChance(mid, sd, bias) < want) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}

// Help that follows the player, in the open. After each try, call nudge: a win moves the level up by step * (1 -
// target), a loss moves it down by step * target, so the level settles where the player wins `target` of the time
// (a weighted up-down staircase). `lo` and `hi` bound it. Rules for its use are in the principles doc: bounded, never
// tied to spending, and written where a player can read it.
export function nudge(level, won, { target = 0.8, step = 1, lo = -Infinity, hi = Infinity } = {}) {
  const next = level + (won ? step * (1 - target) : -step * target);
  return Math.min(hi, Math.max(lo, next));
}

// A bounded catch-up for whoever is behind by `gap`: 1 with no gap, halfway to `max` at gap = half, never past max.
export const catchUp = (gap, max = 1.25, half = 1) => { const g = Math.max(0, +gap || 0); return 1 + (max - 1) * g / (g + half); };

// Several scalars on one gradient, with their modes, upgrades and promises in one place.
//   const g = gradient({ half: 6 }, { fall: { start: 0.42, limit: 1.1, hard: [0, 1.25] }, fry: { start: 420, limit: 140, rate: 1.2, hard: [140, Infinity] } });
//   g.at(progress, { mode: { fall: 1.5 }, relief: { fry: { minus: 0.3 } }, pace: 1 })   ->  { D, fall, fry }
// Per scalar: start, limit, rate (as in toward), and `hard`, the promise in human units, which holds whatever a mode
// multiplies. Order: pace multiplies progress, relief eases D for one scalar, toward gives the value, mode multiplies
// the value, hard bounds it.
// g.problems(steps, mods) returns a list of broken promises (empty when all hold): a scalar that does not start at
// its start, steps the wrong way, hardens less early than late, or has stopped moving at the last step.
export function gradient({ half = 1 } = {}, scalars = {}) {
  const names = Object.keys(scalars);
  function at(progress, { mode = {}, relief: eased = {}, pace = 1 } = {}) {
    const D = grade(Math.max(0, +progress || 0) * pace, half), out = { D };
    for (const n of names) {
      const s = scalars[n], v = toward(s.start, s.limit, relief(D, eased[n]), s.rate ?? 1) * (mode[n] ?? 1);
      out[n] = s.hard ? Math.min(s.hard[1], Math.max(s.hard[0], v)) : v;
    }
    return out;
  }
  function problems(steps = [0, 1, 2, 3, 4, 6, 8, 10], mods) {
    const bad = [], rows = steps.map(p => at(p, mods));
    for (const n of names) {
      const s = scalars[n], dir = Math.sign(s.limit - s.start), v = rows.map(r => r[n]);
      if (steps[0] === 0 && !mods && Math.abs(v[0] - s.start) > 1e-9) bad.push(`${n}: does not start at its start`);
      for (let i = 1; i < v.length; i++) if ((v[i] - v[i - 1]) * dir < 0) bad.push(`${n}: easier at ${steps[i]} than at ${steps[i - 1]}`);
      if (v.length >= 3) {
        const first = Math.abs(v[1] - v[0]) / (steps[1] - steps[0]), last = Math.abs(v.at(-1) - v.at(-2)) / (steps.at(-1) - steps.at(-2));
        if (first < last) bad.push(`${n}: hardens less at the start than at the end`);
        if (last === 0 && !s.hard) bad.push(`${n}: has stopped hardening by ${steps.at(-1)}`);
      }
      if (s.hard) for (let i = 0; i < v.length; i++) if (v[i] < s.hard[0] || v[i] > s.hard[1]) bad.push(`${n}: past its promise at ${steps[i]}`);
    }
    return bad;
  }
  return { at, problems, table: (steps, mods) => steps.map(p => ({ progress: p, ...at(p, mods) })), names };
}

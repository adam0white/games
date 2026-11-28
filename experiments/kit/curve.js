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
// A mode that should be faster throughout (a rush, a hard setting) multiplies the value a scalar gives (the speeds and
// intervals it feeds), not D and not `rate`; gradient() below does this and bounds the result.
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
// a rest and the trend still rises (keep drop under period). Feed the result to grade(). This eases every scalar on
// the gradient at each edge on purpose, so run gradient().problems() on the progress before the sawtooth. The drop
// is one instant followed by a climb, not a held rest; a game that reads progress in whole steps should pick a
// period that is a whole number of them. The result never goes
// under 0, so the first part of the first period sits at the start of the gradient: the opening is the first rest.
export function sawtooth(progress, period, drop) {
  const p = Math.max(0, +progress || 0); if (!(period > 0) || !(drop > 0)) return p;
  const q = p / period, whole = Math.round(q);
  const into = Math.abs(q - whole) < 1e-9 ? 0 : q - Math.floor(q);   // 0 at the start of a period (43 * 0.1 / 0.1 is not quite 43), nearly 1 at its peak
  return Math.max(0, p - drop * (1 - into));
}

// A timing window in human units. A person's release lands off the mark by a normal error (sd in ms, plus a steady
// bias if any); hitChance is the share that land inside a window of `width` ms centred on the mark.
// windowFor is the inverse for the same sd and bias: the width that gives a wanted share (at most 0.999999; with
// no spread, the narrowest window that holds the bias). Both are a model, not a measurement: check them against
// the errors real players make. Abramowitz and Stegun 7.1.26, error under 1.5e-7.
function erf(x) {
  const s = x < 0 ? -1 : 1, a = Math.abs(x), t = 1 / (1 + 0.3275911 * a);
  return s * (1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a));
}
const phi = z => 0.5 * (1 + erf(z / Math.SQRT2));
export function hitChance(width, sd, bias = 0) {
  if (!(width > 0)) return 0; if (!(sd > 0)) return Math.abs(bias) <= width / 2 ? 1 : 0;
  return phi((width / 2 - bias) / sd) - phi((-width / 2 - bias) / sd);
}
export function windowFor(chance, sd, bias = 0) {
  if (!(sd > 0)) return 2 * Math.abs(bias);
  const want = Math.min(0.999999, Math.max(0, chance)); let lo = 0, hi = 2 * Math.abs(bias) + 12 * sd;
  for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (hitChance(mid, sd, bias) < want) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}

// Help that follows the player, in the open. After each try, call nudge: a win moves the level up by step * (1 -
// target), a loss moves it down by step * target, so the level stops drifting where the player wins `target` of the
// time (a weighted up-down staircase). That point is reached only if harder levels really are harder for this
// player and it lies between `lo` and `hi`: a player who wins 95% at `hi` stays at `hi`. Always pass `lo` and `hi`;
// `target` is the game's choice, and the default is a placeholder. Rules for its use are in the principles doc: bounded, never
// tied to spending, and written where a player can read it.
export function nudge(level, won, { target = 0.8, step = 1, lo = -Infinity, hi = Infinity } = {}) {
  const next = level + (won ? step * (1 - target) : -step * target);
  return Math.min(hi, Math.max(lo, next));
}

// A bounded catch-up for whoever is behind by `gap`: 1 with no gap, halfway to `max` at gap = half, never past max.
export const catchUp = (gap, max = 1.25, half = 1) => { const g = Math.max(0, +gap || 0); return g > 0 ? 1 + (max - 1) / (1 + half / g) : 1; };

// A geometric scalar, for a game that should run away from the player: start * ratio^(progress / per), so every
// `per` of progress multiplies it by `ratio`. Each step is then the same felt size (people judge change by ratio).
// It has no limit, so it can make no promise by itself: bound it (gradient's `hard`) and say in the game's notes why
// this scalar is geometric. The owner allowed it where it is the better fit (2026-11-28); the log gradient stays
// the default.
export const geometric = (start, ratio, progress, per = 1) => start * Math.pow(ratio, Math.max(0, +progress || 0) / per);

// Several scalars on one gradient, with their modes, upgrades and promises in one place.
//   const g = gradient({ half: 6 }, { fall: { start: 0.42, limit: 1.1, hard: [0, 1.25] }, fry: { start: 420, limit: 140, rate: 1.2, hard: [140, Infinity] } });
//   g.at(progress, { mode: { fall: 1.5 }, relief: { fry: { minus: 0.3 } }, pace: 1 })   ->  { D, fall, fry }
// Per scalar: start, limit, rate (as in toward), and `hard`, the promise in human units, which holds whatever a mode
// multiplies. Order: pace multiplies progress, relief eases D for one scalar, toward gives the value, mode multiplies
// the value, hard bounds it.
// g.problems(steps, mods) returns a list of findings (empty when all is well): a scalar that does not start at its
// start, steps the wrong way, hardens less early than late, has stopped moving at the last step, or is being held by
// its promise (the limit times the mode lies past `hard`, so the scalar would sit on the bound and stop hardening).
// It also reports a limit that a mode carries past `hard` even when no sample has got there yet, and any value that
// is not a number. It reads only the steps and the one set of mods it is given: run it with the worst mode a
// player can reach, with the strongest upgrades, and out to the furthest progress a player can reach. Under a mode
// the promise is `hard`; `limit` is where the scalar heads, and it moves with the mode. Scalars may not be named
// D or progress.
// A scalar given as { start, ratio, per, hard } is geometric (see above): it reads progress, not D; relief eases
// its progress / per the way it eases D; and `hard` is required, since nothing else bounds it. For such a scalar
// problems() does not ask that it hardens most early or keeps moving past its bound.
export function gradient({ half = 1 } = {}, scalars = {}) {
  const names = Object.keys(scalars);
  for (const n of names) if (n === 'D' || n === 'progress') throw new Error(`gradient: a scalar may not be named ${n}`);
  function at(progress, { mode = {}, relief: eased = {}, pace = 1 } = {}) {
    const D = grade(Math.max(0, +progress || 0) * pace, half), out = { D };
    for (const n of names) {
      const s = scalars[n], p = Math.max(0, +progress || 0) * pace;
      const v = (s.ratio != null ? geometric(s.start, s.ratio, relief(p / (s.per ?? 1), eased[n])) : toward(s.start, s.limit, relief(D, eased[n]), s.rate ?? 1)) * (mode[n] ?? 1);
      out[n] = s.hard ? Math.min(s.hard[1], Math.max(s.hard[0], v)) : v;
    }
    return out;
  }
  function problems(steps = [0, 1, 2, 3, 4, 6, 8, 10], mods = {}) {
    const bad = [], rows = steps.map(p => at(p, mods)), eased = mods.relief ?? {}, mode = mods.mode ?? {};
    for (const n of names) {
      const s = scalars[n], geo = s.ratio != null, dir = geo ? Math.sign((s.ratio - 1) * s.start) : Math.sign(s.limit - s.start), v = rows.map(r => r[n]);
      if (geo && !s.hard) bad.push(`${n}: a geometric scalar needs a hard bound`);
      // The value before the promise bounds it: a promise that has to step in is itself a finding.
      const m = mode[n] ?? 1, pace = mods.pace ?? 1;
      const rawAt = (p, e) => (geo ? geometric(s.start, s.ratio, relief(Math.max(0, p) * pace / (s.per ?? 1), e)) : toward(s.start, s.limit, relief(grade(Math.max(0, p) * pace, half), e), s.rate ?? 1)) * m;
      const raw = steps.map(p => rawAt(p, eased[n]));
      if (![...raw, ...v].every(Number.isFinite)) { bad.push(`${n}: is not a number at some step`); continue; }
      if (steps[0] === 0 && Math.abs(raw[0] - s.start * m) > 1e-9) bad.push(`${n}: does not start at its start`);
      if (s.hard) {
        const i = raw.findIndex(x => x < s.hard[0] || x > s.hard[1]), end = geo ? raw.at(-1) : s.limit * m;
        if (i >= 0) bad.push(`${n}: held by its promise from ${steps[i]} (${raw[i]} is outside ${s.hard[0]} to ${s.hard[1]})`);
        else if (end < s.hard[0] || end > s.hard[1]) bad.push(`${n}: will be held by its promise later (it heads for ${end}, outside ${s.hard[0]} to ${s.hard[1]})`);
      }
      for (let i = 1; i < v.length; i++) if ((v[i] - v[i - 1]) * dir < 0) bad.push(`${n}: easier at ${steps[i]} than at ${steps[i - 1]}`);
      if (raw.every(x => x === raw[0])) bad.push(`${n}: never moves`);
      else if (v.length >= 3 && !geo) {
        // The shape is read without an upgrade's `minus`, which only holds the first steps flat and shifts the rest.
        const bare = steps.map(p => rawAt(p, { over: eased[n]?.over })), slope = i => Math.abs(bare[i + 1] - bare[i]) / (steps[i + 1] - steps[i]);
        if (slope(0) < slope(v.length - 2)) bad.push(`${n}: hardens less at the start than at the end`);
        if (Math.abs(v.at(-1) - v.at(-2)) <= 1e-9 * Math.abs(v.at(-1))) bad.push(`${n}: has stopped hardening by ${steps.at(-1)}`);
      }
    }
    return bad;
  }
  return { at, problems, table: (steps, mods) => steps.map(p => ({ progress: p, ...at(p, mods) })), names };
}

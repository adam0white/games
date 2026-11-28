// Prices, levels, bonuses and luck: the handful of formulas most progression systems are built from.
// Pure (no window, no document); a game passes its own numbers and its own random source. Principles and sources:
// docs/design/principles.md. Not for a lockstep sim (Math.pow and Math.log differ between engines in the last bit).
//
//   cost(base, rate, owned)             the price of the next one: base * rate^owned
//   bulkCost(base, rate, owned, n)      the price of the next n
//   maxBuy(base, rate, owned, coins)    how many the coins buy
//   xpFor(level, base, power)           total points needed to reach a level: base * level^power
//   levelAt(xp, base, power)            the level those points reach (whole number)
//   share(x, k)                         diminishing returns: x / (x + k); half at x = k, never 1
//   stack(base, adds, muls)             base * (1 + sum of adds) * product of muls
//   fairC(p), fairChance(C, misses)     luck that cannot run cold for long: chance grows with each miss
//   bag(items, rand)                    a shuffled bag: every item once per refill, and no item twice running

export const cost = (base, rate, owned = 0) => base * Math.pow(rate, Math.max(0, owned));
export function bulkCost(base, rate, owned, n) {
  if (!(n > 0)) return 0;
  if (n === 1) return cost(base, rate, owned);               // one is the quoted price, to the last bit
  return rate === 1 ? base * n : base * Math.pow(rate, owned) * (Math.expm1(n * Math.log(rate)) / (rate - 1));
}
export function maxBuy(base, rate, owned, coins) {
  if (!(coins > 0) || !(base > 0) || !(rate >= 1) || !Number.isFinite(coins)) return 0;   // a price that grows, and a finite purse
  const lnx = Math.log(coins) + Math.log(rate - 1) - Math.log(base) - owned * Math.log(rate);   // in logs, so big numbers do not overflow
  let n = rate === 1 ? Math.floor(coins / base) : Math.floor((lnx > 700 ? lnx : Math.log1p(Math.exp(lnx))) / Math.log(rate));
  n = Math.min(SAFE, Math.max(0, n));                         // the estimate can land one off at a boundary: settle it by the price
  for (let i = 0; i < 8 && n > 0 && bulkCost(base, rate, owned, n) > coins; i++) n--;
  for (let i = 0; i < 8 && n < SAFE && bulkCost(base, rate, owned, n + 1) <= coins; i++) n++;
  return n;
}
const SAFE = Number.MAX_SAFE_INTEGER - 1;

export const xpFor = (level, base = 100, power = 2) => base * Math.pow(Math.max(0, level), power);
export function levelAt(xp, base = 100, power = 2) {
  if (!Number.isFinite(xp) || !(base > 0) || !(power > 0)) return 0;
  let n = Math.max(0, Math.floor(Math.pow(Math.max(0, xp) / base, 1 / power)));
  n = Math.min(SAFE, n);
  for (let i = 0; i < 8 && n > 0 && xpFor(n, base, power) > xp; i++) n--;
  for (let i = 0; i < 8 && n < SAFE && xpFor(n + 1, base, power) <= xp; i++) n++;
  return n;
}

export const share = (x, k = 1) => { const v = Math.max(0, +x || 0); return v > 0 ? 1 / (1 + k / v) : 0; };   // never over 1; past about 1e16 times k it rounds to 1
export const stack = (base, adds = [], muls = []) => base * (1 + adds.reduce((a, b) => a + b, 0)) * muls.reduce((a, b) => a * b, 1);

// Fair luck. A flat chance p can miss twenty times running; here the chance on a try is C * (misses + 1), reset by a
// hit and never over 1, so a long cold run cannot happen and the long-run rate is still p. fairC finds C for a
// wanted rate p; work it out once at setup, not every frame. The chance right after a hit is C, well under p (8.5%
// for a 25% rate): show a player "about 25%, rising after each miss", never a bare 25%. Count a miss only on a try
// that matters, or cheap tries can be spent to load the one that does.
export const fairChance = (C, misses = 0) => Math.min(1, C * (Math.max(0, misses) + 1));
function rateOf(C) {                                          // the long-run hit rate for a given C: 1 / expected tries per hit
  let stay = 1, tries = 0;
  for (let n = 1; n <= Math.ceil(1 / C); n++) { const p = Math.min(1, C * n); tries += n * stay * p; stay *= 1 - p; if (stay < 1e-15) break; }
  return 1 / tries;
}
export function fairC(p) {
  if (!(p > 0)) return 0; if (p >= 1) return 1;
  if (p < 0.001) return p * p * Math.PI / 2;                  // rare events: the small-p limit, within 2%; the sum below would be slow
  let lo = 0, hi = p;
  for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (rateOf(mid) < p) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}

export function bag(items, rand = Math.random) {
  let left = [], last;
  return () => {
    if (!left.length) {
      left = items.slice(); for (let i = left.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [left[i], left[j]] = [left[j], left[i]]; }
      const top = left.length - 1; if (top > 0 && left[top] === last) [left[top], left[0]] = [left[0], left[top]];   // a refill does not open with the item just dealt
    }
    return last = left.pop();
  };
}

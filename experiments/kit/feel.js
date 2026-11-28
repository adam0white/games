// The arithmetic of feel: following, lag, springs, forgiving input and shake. Pure (no window, no document, no clock
// of its own): the game passes time in seconds, so a sim and its bots can use the same code as the page.
// Principles and sources: docs/design/principles.md. Not for a lockstep sim (Math.exp differs between engines).
//
//   follow(now, target, dt, rate)       move toward a target, the same at any frame rate
//   lagMs(rate), rateForLag(ms)         how far behind a steadily moving target `follow` runs, in milliseconds
//   spring(x, v, target, dt, omega)     a critically damped spring: [x, v] after dt, no overshoot, any frame rate
//   forgive({ coyote, buffer })         a press a little early or a little late still counts
//   shake(trauma, power)                how hard to shake for a trauma of 0 to 1; cool(trauma, dt, per)

// follow closes the same share of the gap in the same time whatever the frame rate. (`a += (b - a) * 0.1` each
// frame does not: it is faster on a faster screen.) `rate` is in 1/s; against a target moving at a steady speed the
// follower runs 1/rate seconds behind, which is what lagMs reports (stepped once a frame, up to half a frame less;
// the screen and the touch panel add their own delay on top, which the game cannot see).
export const follow = (now, target, dt, rate) => target + (now - target) * Math.exp(-Math.max(0, rate) * Math.max(0, dt));
export const lagMs = rate => 1000 / rate;
export const rateForLag = ms => 1000 / ms;

export function spring(x, v, target, dt, omega) {
  const d = x - target, e = Math.exp(-omega * dt), k = v + omega * d;
  return [target + (d + k * dt) * e, (v - k * omega * dt) * e];
}

// Forgiving input. Each frame the action is allowed, call able(t). When the player presses, call press(t). take(t)
// is true once when a press and an allowed moment fall within the windows of each other: a press up to `buffer`
// seconds early waits for the moment, and a press up to `coyote` seconds late still gets it.
export function forgive({ coyote = 0.1, buffer = 0.1 } = {}) {
  let okUntil = -Infinity, wantUntil = -Infinity;
  return {
    able(t) { okUntil = t + coyote; },
    press(t) { wantUntil = t + buffer; },
    take(t) { if (t <= okUntil && t <= wantUntil) { okUntil = wantUntil = -Infinity; return true; } return false; },
    clear() { okUntil = wantUntil = -Infinity; },
  };
}

// Shake by trauma: events add trauma (0 to 1), the shake shown is trauma^power (2 or 3), and trauma cools at `per`
// a second. Small knocks then barely move the screen and big ones do. The page multiplies this by its own largest
// offset and by 0 when the player has asked for reduced motion.
export const shake = (trauma, power = 2) => Math.pow(Math.min(1, Math.max(0, trauma)), power);
export const cool = (trauma, dt, per = 1) => Math.max(0, trauma - per * dt);

// The arithmetic of feel: following, lag, springs, forgiving input and shake. Pure (no window, no document, no clock
// of its own): the game passes time in seconds, so a sim and its bots can use the same code as the page.
// Principles and sources: docs/design/principles.md. Not for a lockstep sim (Math.exp differs between engines).
//
//   follow(now, target, dt, rate)       move toward a target; a fixed target is reached the same at any frame rate
//   trail(now, target, dt, lag)        follow a moving target exactly `lag` seconds behind, at any frame rate
//   lagMs(rate), rateForLag(ms)         how far behind a steadily moving target `follow` runs, in milliseconds
//   spring(x, v, target, dt, omega)     a critically damped spring: [x, v] after dt; from rest it never passes the target
//   forgive({ coyote, buffer })         a press a little early or a little late still counts
//   shake(trauma, power)                how hard to shake for a trauma of 0 to 1; cool(trauma, dt, per)

// follow closes the same share of the gap in the same time whatever the frame rate. (`a += (b - a) * 0.1` each
// frame does not: it is faster on a faster screen.) `rate` is in 1/s; against a target moving at a steady speed the
// follower runs 1/rate seconds behind, which is what lagMs reports. Stepped once a frame against a moving target it
// runs up to half a frame less, so the same setting is not the same on every screen: 30 ms reads as about 16, 22
// and 26 ms at 30, 60 and 120 frames a second. This is smoothing, not a pure delay: it also rounds off starts and
// stops. The screen and the touch panel add their own delay on top, which the game cannot see.
export const follow = (now, target, dt, rate) => target + (now - target) * Math.exp(-Math.max(0, rate) * Math.max(0, dt));
// trail is for a lag the player is meant to feel (a difficulty scalar): against a target moving at a steady speed it
// settles exactly `lag` seconds behind whatever the frame rate, where follow runs up to half a frame less. Use
// follow for motion that should reach a resting target the same on every screen, trail for a stated lag.
export const trail = (now, target, dt, lag) => { const d = Math.max(0, dt); return lag > 0 ? now + (target - now) * d / (d + lag) : target; };
export const lagMs = rate => 1000 / rate;
export const rateForLag = ms => 1000 / ms;

// Exact for a fixed target at any frame rate. It does not swing back and forth, but a spring that arrives with speed
// toward the target (a camera that is retargeted while moving) passes it once.
export function spring(x, v, target, dt, omega) {
  const d = x - target, e = Math.exp(-omega * dt), k = v + omega * d;
  return [target + (d + k * dt) * e, (v - k * omega * dt) * e];
}

// Forgiving input. Each frame the action is allowed, call able(t). When the player presses, call press(t). take(t)
// is true once when a press and an allowed moment fell within the windows of each other: a press up to `buffer`
// seconds early waits for the moment, and a press up to `coyote` seconds late still gets it. The match is made when
// the press or the moment arrives and is kept until take() or clear(), so a game that polls on its next frame does
// not lose a press that was in time.
export function forgive({ coyote = 0.1, buffer = 0.1 } = {}) {
  let okUntil = -Infinity, wantUntil = -Infinity, met = false;
  const drop = () => { okUntil = wantUntil = -Infinity; met = false; };
  return {
    able(t) { okUntil = t + coyote; if (t <= wantUntil) met = true; },
    press(t) { wantUntil = t + buffer; if (t <= okUntil) met = true; },
    take(t) { if (met || (t <= okUntil && t <= wantUntil)) { drop(); return true; } return false; },
    clear: drop,
  };
}

// Shake by trauma: events add trauma (0 to 1), the shake shown is trauma^power (2 or 3), and trauma cools at `per`
// a second. Small knocks then barely move the screen and big ones do. The page multiplies this by its own largest
// offset and by 0 when the player has asked for reduced motion.
export const shake = (trauma, power = 2) => Math.pow(Math.min(1, Math.max(0, trauma)), power);
export const cool = (trauma, dt, per = 1) => Math.max(0, trauma - per * dt);

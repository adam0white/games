// Tide, as a knob (round sixteen made it a modifier; the mode was modes/tide.js). Its idea: the water itself has a shape you ride. A
// bright current winds from bank to bank; in it the boat runs faster and the flame barely burns, in slack water the flame burns faster,
// rocks squeeze fast water round their shoulders, and the quiet water behind a rock (its lee) relights the wick. The current slides with
// time (the turning tide of the mode's stage 4). On the main river it scales Lantern's own speed and flame each tick (factors) and adds
// the lee's relight after the step. Round seventeen: a knob, the tide's strength g (Off, ×0.5, ×1 = round sixteen's Tide, ×1.5, ×2):
// every effect is round sixteen's times g.
// Round seventeen, from the owner's night-50 runs ("make the speed up more gradual so it's not jumpy and have less rocks on it"):
// - the speed factor follows the water through a low-pass (time constant LAG s, both ways), so crossing the channel's edge eases in
//   and out over about a second instead of jumping x1.05 to x1.45 in 0.2 s;
// - rocks no longer throw an undrawn fast "shoulder" ring round themselves (it jolted speed by up to 0.8 in a tick); only the drawn channel
//   and the lees act;
// - about half the plain rocks whose centre sits in the channel's core (THIN at x1 and above, half that at x0.5) are taken out, the same
//   ones on every run of a seed (a fixed hash, as util.thin does); the core is read without the channel's slide in time.
import { centre, half, boat, DT } from '../sim.js?v=27';
import { smooth, frac } from './util.js?v=2';

export const GAIN = 0.55, CHANNEL_BURN = 0.15, SLACK_BURN = 1.6, RELIGHT = 0.45, LAG = 0.5, THIN = 0.5, CORE = 0.25;
// The share of a night's rocks Tide takes out at strength g, measured (scripts/lantern-round17.test.mjs recounts it): ROCKS_OUT * min(1, g).
export const ROCKS_OUT = 0.17; // 13% on night 1, 17-18% on nights 10-50 (40 seeds each, x1 and x2)
// Where the channel runs, as a share of the half-width from the centre: winding with distance and sliding with time.
export const jet = (s, y, t = s.t) => 0.46 * Math.sin(y * 0.72 + s.p1) + 0.28 * Math.sin(t * 0.46 + y * 0.31 + s.p2);
// The water at (x, y): rush 0 to 1 (the channel, or fast water round a rock) and lee 0 to 1. Round seventeen: `out` is filled in place
// (no new object a tick), and rocks well away from the point are skipped before any arithmetic.
export function water(s, x, y, t = s.t, out = { rush: 0, lee: 0 }) {
  const width = half(s, y), u = (x - centre(s, y)) / width, hull = boat(s);
  let rush = smooth(1 - Math.abs(u - jet(s, y, t)) / 0.5), lee = 0, blocked = (1 - Math.abs(u)) * width < hull + 0.012;
  for (const k of s.rocks) {
    if (!k.on) continue;
    const down = y - k.y; if (down < -0.46 || down > 0.66) continue;
    const across = x - k.x, room = k.rad + hull + 0.012;
    if (Math.abs(across) > k.rad + 0.16) continue; // too far to the side to shelter or block (every term below is 0 there)
    if (Math.abs(down) < room && Math.abs(across) < room) blocked ||= across * across + down * down < room * room;
    const wide = k.rad + 0.045;
    lee = Math.max(lee, smooth(1 - Math.abs(across) / wide) * smooth((down - k.rad - 0.03) / 0.1) * smooth((0.66 - down) / 0.2));
  }
  if (blocked) lee = 0;
  out.rush = rush * (1 - lee); out.lee = lee;
  return out;
}
const F = { speed: 1, drain: 1 }, EASE = 1 - Math.exp(-DT / LAG);
// A plain rock (not the opening's, not a log, geyser, spinner or other kind) whose centre is in the core of the channel as it lies at t = 0.
export const core = (s, y) => 0.46 * Math.sin(y * 0.72 + s.p1);
export const thinned = (s, k, share) => !k.kind && !k.opening && Math.abs((k.x0 - centre(s, k.y0)) / half(s, k.y0) - core(s, k.y0)) < CORE && frac(k.x0 * 7919 + k.y0 * 104729) < share;
// Round twenty-two: ext lists the steps Knob stretch adds past each end (mods/index.js steps); fine marks a knob whose neighbouring steps have a
// half step between them (Finer steps). The steps after round eighteen-A's go last in the link order (wire).
export default {
  id: 'tide', bit: 0, group: 'river', conflicts: [],
  name: { en: 'Tide', tr: 'Gelgit' },
  rule: { en: 'Ride the bright current: fast, and the flame barely burns. Slack water burns it.', tr: 'Parlak akıntıya bin: hızlısın, alev zor yanar. Durgun su alevi yakar.' },
  steps: [['off', 0], ['x0.5', 0.5], ['x1', 1], ['x1.5', 1.5], ['x2', 2], ['x3', 3]], def: 'off', legacy: 'x1',
  wire: ['off', 'x0.5', 'x1', 'x1.5', 'x2', 'x3'], fine: true, grow: 'add', bound: [0, 6],
  ext: { hi: [['x4.2', 4.2], ['x5', 5], ['x5.5', 5.5]] },
  k: g => ({ rocks: 1 - ROCKS_OUT * Math.min(1, g) }), // the night card's rock rows (mods/index.js nightCard)
  start(r) { r.tide = { rush: 0, lee: 0, speed: 1, judged: new WeakSet() }; },
  // Per tick: speed and flame drain against Lantern's own, from the water under the boat. The speed eases towards the water's (LAG).
  factors(r) {
    const g = r.v.tide, w = water(r.s, r.s.x, r.s.y, r.s.t, r.tide), want = 1 + g * (GAIN * w.rush - 0.3 * w.lee);
    r.tide.speed += (want - r.tide.speed) * EASE;
    F.speed = r.tide.speed; F.drain = Math.max(0, 1 + g * (SLACK_BURN - (SLACK_BURN - CHANNEL_BURN) * w.rush - 1));
    return F;
  },
  // Rocks in the channel's core: each new plain rock is judged once; half of those in the core leave the river.
  before(r, target) {
    const s = r.s, J = r.tide.judged, share = THIN * Math.min(1, r.v.tide);
    let out = false;
    for (const k of s.rocks) {
      if (J.has(k)) continue; J.add(k);
      if (thinned(s, k, share)) { k.tideOut = true; out = true; }
    }
    if (out) s.rocks = s.rocks.filter(k => !k.tideOut);
    return target;
  },
  after(r) { const s = r.s; if (!s.over && r.tide.lee) s.light = Math.min(1, s.light + RELIGHT * r.v.tide * r.tide.lee * DT); },
  nums: (s, g) => [['ncCurrent', `+${Math.round(GAIN * g * 100)}%`], ['ncTideRocks', `−${Math.round(ROCKS_OUT * Math.min(1, g) * 100)}%`], ['ncChannelFlame', `×${+(1 + g * (CHANNEL_BURN - 1)).toFixed(2)}`], ['ncSlackFlame', `×${+(1 + g * (SLACK_BURN - 1)).toFixed(2)}`]],
};

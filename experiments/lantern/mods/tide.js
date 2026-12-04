// Tide, as a knob (round sixteen made it a modifier; the mode was modes/tide.js). Its idea: the water itself has a shape you ride. A
// bright current winds from bank to bank; in it the boat runs faster and the flame barely burns, in slack water the flame burns faster,
// rocks squeeze fast water round their shoulders, and the quiet water behind a rock (its lee) relights the wick. The current slides with
// time (the turning tide of the mode's stage 4). On the main river it scales Lantern's own speed and flame each tick (factors) and adds
// the lee's relight after the step. Round seventeen: a knob, the tide's strength g (Off, ×0.5, ×1 = round sixteen's Tide, ×1.5, ×2):
// every effect is round sixteen's times g.
import { centre, half, boat, DT } from '../sim.js?v=24';
import { smooth } from './util.js?v=2';

export const GAIN = 0.55, CHANNEL_BURN = 0.15, SLACK_BURN = 1.6, RELIGHT = 0.45;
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
    if (Math.abs(across) > k.rad + 0.16) continue; // too far to the side to rush, shelter or block (every term below is 0 there)
    if (Math.abs(down) < room && Math.abs(across) < room) blocked ||= across * across + down * down < room * room;
    rush = Math.max(rush, 0.88 * smooth(1 - Math.abs(Math.abs(across) - k.rad - 0.042) / 0.11) * smooth(1 - Math.abs(down + 0.12) / 0.34));
    const wide = k.rad + 0.045;
    lee = Math.max(lee, smooth(1 - Math.abs(across) / wide) * smooth((down - k.rad - 0.03) / 0.1) * smooth((0.66 - down) / 0.2));
  }
  if (blocked) lee = 0;
  out.rush = rush * (1 - lee); out.lee = lee;
  return out;
}
const F = { speed: 1, drain: 1 };
export default {
  id: 'tide', bit: 0, group: 'river', conflicts: [],
  name: { en: 'Tide', tr: 'Gelgit' },
  rule: { en: 'Ride the bright current: fast, and the flame barely burns. Slack water burns it.', tr: 'Parlak akıntıya bin: hızlısın, alev zor yanar. Durgun su alevi yakar.' },
  steps: [['off', 0], ['x0.5', 0.5], ['x1', 1], ['x1.5', 1.5], ['x2', 2]], def: 'off', legacy: 'x1',
  k: () => ({}),
  start(r) { r.tide = { rush: 0, lee: 0 }; },
  // Per tick: speed and flame drain against Lantern's own, from the water under the boat.
  factors(r) {
    const g = r.v.tide, w = water(r.s, r.s.x, r.s.y, r.s.t, r.tide);
    F.speed = 1 + g * (GAIN * w.rush - 0.3 * w.lee); F.drain = Math.max(0, 1 + g * (SLACK_BURN - (SLACK_BURN - CHANNEL_BURN) * w.rush - 1));
    return F;
  },
  after(r) { const s = r.s; if (!s.over && r.tide.lee) s.light = Math.min(1, s.light + RELIGHT * r.v.tide * r.tide.lee * DT); },
  nums: (s, g) => [['ncCurrent', `+${Math.round(GAIN * g * 100)}%`], ['ncChannelFlame', `×${+(1 + g * (CHANNEL_BURN - 1)).toFixed(2)}`], ['ncSlackFlame', `×${+(1 + g * (SLACK_BURN - 1)).toFixed(2)}`]],
};

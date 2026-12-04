// Tide, as a modifier (round sixteen; the mode was modes/tide.js). Its idea: the water itself has a shape you ride. A bright current
// winds from bank to bank; in it the boat runs faster and the flame barely burns, in slack water the flame burns faster, rocks squeeze
// fast water round their shoulders, and the quiet water behind a rock (its lee) relights the wick. The current slides with time (the
// turning tide of the mode's stage 4). On the main river it scales Lantern's own speed and flame each tick (factors) and adds the lee's
// relight after the step. Lantern's embers stay as they are.
import { centre, half, boat, DT } from '../sim.js?v=24';
import { smooth } from './util.js';

export const GAIN = 0.55, CHANNEL_BURN = 0.15, SLACK_BURN = 1.6, RELIGHT = 0.45;
// Where the channel runs, as a share of the half-width from the centre: winding with distance and sliding with time.
export const jet = (s, y, t = s.t) => 0.46 * Math.sin(y * 0.72 + s.p1) + 0.28 * Math.sin(t * 0.46 + y * 0.31 + s.p2);
export function water(s, x, y, t = s.t) {
  const width = half(s, y), u = (x - centre(s, y)) / width, hull = boat(s);
  let rush = smooth(1 - Math.abs(u - jet(s, y, t)) / 0.5), lee = 0, blocked = (1 - Math.abs(u)) * width < hull + 0.012;
  for (const k of s.rocks) {
    if (!k.on) continue;
    const down = y - k.y; if (down < -0.46 || down > 0.66) continue;
    const across = x - k.x, room = k.rad + hull + 0.012;
    if (Math.abs(down) < room && Math.abs(across) < room) blocked ||= across * across + down * down < room * room;
    rush = Math.max(rush, 0.88 * smooth(1 - Math.abs(Math.abs(across) - k.rad - 0.042) / 0.11) * smooth(1 - Math.abs(down + 0.12) / 0.34));
    const wide = k.rad + 0.045;
    lee = Math.max(lee, smooth(1 - Math.abs(across) / wide) * smooth((down - k.rad - 0.03) / 0.1) * smooth((0.66 - down) / 0.2));
  }
  if (blocked) lee = 0;
  rush *= 1 - lee;
  return { rush, lee };
}
export default {
  id: 'tide', bit: 0, group: 'river', reward: 1.1, conflicts: [],
  name: { en: 'Tide', tr: 'Gelgit' },
  rule: { en: 'Ride the bright current: fast, and the flame barely burns. Slack water burns it.', tr: 'Parlak akıntıya bin: hızlısın, alev zor yanar. Durgun su alevi yakar.' },
  k: {},
  // Per tick: speed and flame drain against Lantern's own, from the water under the boat.
  factors(r) { const w = r.tide = water(r.s, r.s.x, r.s.y); return { speed: 1 + GAIN * w.rush - 0.3 * w.lee, drain: SLACK_BURN - (SLACK_BURN - CHANNEL_BURN) * w.rush }; },
  after(r) { const s = r.s; if (!s.over && r.tide?.lee) s.light = Math.min(1, s.light + RELIGHT * r.tide.lee * DT); },
  nums: () => [['ncCurrent', `+${Math.round(GAIN * 100)}%`], ['ncChannelFlame', `×${CHANNEL_BURN}`], ['ncSlackFlame', `×${SLACK_BURN}`]],
};

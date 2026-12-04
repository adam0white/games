// Duet, as a modifier (round sixteen; the mode was modes/duet.js). Its idea: two boats tied by a rope, one thumb each. The rope is a
// net: any ember it passes over is taken. A rock that comes between the boats catches the rope; bring both boats to one side of it
// within SNAG seconds or it costs a heart. On the main river the left boat is Lantern's own boat (the sim moves it, and its rocks, banks
// and embers count as ever); this module moves the right boat, ties the rope, checks the right hull against rocks and banks, and nets
// embers between the boats. The river runs at SLOW of its pace so two thumbs have time, as the mode's river did.
import { centre, half, boat, pace, DT } from '../sim.js?v=25';
import { blow } from './util.js?v=2';

export const SNAG = 0.5, ROPE = 0.45, MIN_GAP = 0.022 * 2.2, NET_Y = 0.045, NET_X = 0.025, SLOW = 0.85, START_GAP = 0.07;
export const ropeMax = s => ROPE * 2 * half(s, s.y);
export default {
  id: 'duet', bit: 2, group: 'boat', conflicts: ['ice'],
  name: { en: 'Duet', tr: 'Düet' },
  rule: { en: 'Two boats on one rope, a thumb each. The rope nets embers; a rock between the boats snags it.', tr: 'Bir ipe bağlı iki tekne, her birine bir başparmak. İp kor toplar; teknelerin arasına giren kaya ipe takılır.' },
  steps: [['off', 0], ['on', 1]], def: 'off', legacy: 'on', // a switch (round seventeen: the others are knobs)
  k: () => ({ speed: SLOW }),
  start(r) { const s = r.s; s.x -= START_GAP / 2; r.x2 = s.x + START_GAP; r.target2 = null; r.snag = null; r.snags = 0; r.netted = 0; },
  // Before the step: remember where the right boat should go (the page sets r.target2; without one it keeps its gap to the left boat).
  before(r, target) { r.gap = r.x2 - r.s.x; r.aim2 = r.target2 ?? Math.max(0, Math.min(1, target)) + r.gap; return target; },
  after(r) {
    const s = r.s; if (s.over) return;
    const max = 0.95 * pace(s) * DT;
    r.x2 += Math.max(-max, Math.min(max, r.aim2 - r.x2));
    r.x2 = Math.max(s.x + MIN_GAP, Math.min(s.x + Math.max(MIN_GAP, ropeMax(s)), r.x2));
    const c = centre(s, s.y), hull = boat(s), edge = half(s, s.y) - hull;
    if (r.x2 - c > edge) {
      r.x2 = c + edge;
      if (!s.safe && !s.field && !s.gentle) { if (blow(s, 'bank', c + half(s, s.y), s.y)) return; }
      if (r.x2 - s.x < MIN_GAP) { s.x = r.x2 - MIN_GAP; }
    }
    for (const k of s.rocks) {
      if (!k.on || k.spent2) continue;
      const d = Math.hypot(Math.max(0, Math.abs(k.x - r.x2) - k.len), k.y - s.y) - k.rad - hull;
      if (d < 0 && !s.safe && !s.field) { k.spent2 = true; if (blow(s, k.ice ? 'ice' : k.kind || 'rock', r.x2, k.y)) return; }
    }
    // The net: every ember the rope passes over, and any the right hull touches.
    for (const e of s.embers) {
      if (e.got || e.kind !== 'ember') continue;
      const net = Math.abs(e.y - s.y) < NET_Y && e.x > s.x - NET_X && e.x < r.x2 + NET_X, hull2 = Math.hypot(e.x - r.x2, e.y - s.y) < s.take;
      if (!net && !hull2) continue;
      e.got = true; s.taken++; r.netted++;
      const before = Math.max(0, s.light); s.light = Math.min(1, s.light + 0.3); s.warm = 2.5;
      s.emberPickup = { x: e.x, y: e.y, before, after: s.light }; s.events.push('ember');
    }
    // The rope: a rock between the boats snags it, until both boats are on one side or SNAG runs out.
    for (const k of s.rocks) {
      if (!k.on || k.len) continue;
      const between = s.x < k.x - k.rad && r.x2 > k.x + k.rad;
      if (!k.roped && !k.snagged && between && Math.abs(k.y - s.y) < k.rad + 0.018) { k.snagged = true; k.since = s.t; r.snags++; s.events.push('snag'); }
      if (!k.snagged) continue;
      if (s.x > k.x + k.rad || r.x2 < k.x - k.rad) { k.snagged = false; k.roped = true; s.events.push('free'); }
      else if (s.t - k.since >= SNAG) { k.snagged = false; k.roped = true; s.events.push('snap'); if (!s.safe && !s.field && blow(s, 'rope', (s.x + r.x2) / 2, s.y)) return; }
    }
    r.snag = s.rocks.find(k => k.snagged) || null;
  },
  nums: () => [['ncSpeed', `×${SLOW}`], ['ncRope', `${ROPE * 100 * 2 | 0}%`], ['ncSnag', `${SNAG} s`]],
};

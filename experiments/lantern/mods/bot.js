// The light-limited bot of mods-fit.mjs (round seventeen), moved here in round twenty-one unchanged so the page can load it (roll.js):
// mods-fit.mjs loads node's worker threads. Pure: it reads the river and a run (mods/index.js startRun) and returns where to steer.
import { sight, centre, half, speed } from '../sim.js?v=27';
import { slide } from './ice.js?v=6';
import { NEAR } from './skittish.js?v=6';

// The light-limited player. What the page shows (index.html draw(), view3d.js): a stone inside the lamp's circle is lit; with hazard
// outlines on (the default) a stone outside it still shows a glinting rim, dimmer; embers glow through the dark everywhere on screen.
// So this player reacts to a stone REACT seconds after it first comes into the lamp's circle, or RIM_REACT seconds after it first shows
// on screen as a rim, whichever is sooner (with --rim=0, only the lamp counts), and to an ember REACT seconds after it shows. It sees
// no further ahead than the screen (AHEAD river units). It knows the modifier it chose: on Thin ice it brakes ahead of the slide; with
// Skittish embers it aims where an ember will dart to; with Spark it strikes when the glow is nearly gone.
export const REACT = 0.2, RIM_REACT = 0.45, AHEAD = 1.2, ICE_LEAD = 0.25, ICE_GAIN = 4;
export function competent(r, mem, rim = true) {
  const s = r.s, L = sight(s), cy = s.y + 0.05, c = centre(s, s.y + 0.2), h = half(s, s.y + 0.2);
  const rocks = [], embers = [];
  for (const k of s.rocks) {
    const dy = k.y - s.y; if (dy < -0.05 || dy > AHEAD) continue;
    let m = mem.get(k); if (!m) { m = [Infinity, s.t]; mem.set(k, m); }
    if (m[0] === Infinity && Math.hypot(k.x - s.x, k.y - cy) < L + k.rad) m[0] = s.t;
    if (s.t - m[0] >= REACT || (rim && s.t - m[1] >= RIM_REACT)) rocks.push(k);
  }
  const v = Math.max(0.05, speed(s)), dart = s.magnet ? 0 : r.v.skittish ?? 0;
  for (const list of [s.embers, s.powers]) for (const e of list) {
    const dy = e.y - s.y; if (e.got || dy <= 0 || dy > AHEAD) continue;
    let m = mem.get(e); if (!m) { m = s.t; mem.set(e, m); }
    if (s.t - m < REACT) continue;
    let x = e.x;
    if (dart > 0 && e.kind === 'ember' && !e.opening && dy > 0.03) { // where it will be when the boat reaches its row
      const away = Math.sign(e.x - s.x) || 1, left = Math.min(dy, NEAR) - 0.03, ec = centre(s, e.y), eh = half(s, e.y) - 0.04;
      x = Math.max(ec - eh, Math.min(ec + eh, e.x + away * dart * left * left / (2 * NEAR * v)));
    }
    embers.push([x, dy, e.kind]);
  }
  let best = s.x, bestScore = -Infinity;
  for (let i = 0; i <= 24; i++) {
    const x = c - h + 0.04 + (2 * h - 0.08) * i / 24;
    let score = -Math.abs(x - s.x) * 0.6 - Math.abs(x - c) * 0.3;
    for (const k of rocks) { const dy = k.y - s.y, gap = Math.max(0, Math.abs(k.x - x) - k.len) - k.rad - 0.03; if (gap < 0.03) score -= (0.03 - gap) * 60 / (0.15 + Math.max(0, dy)); }
    for (const [ex, dy, kind] of embers) if (kind !== 'wisp') score += Math.max(0, 0.12 - Math.abs(ex - x)) * (4 + 6 * (1 - s.light)) / (0.3 + dy);
    if (score > bestScore) { bestScore = score; best = x; }
  }
  if (r.v.ice > 0) best = s.x + ICE_GAIN * (best - s.x - (r.vx ?? 0) * slide(s, r.v.ice) * ICE_LEAD);
  return best;
}

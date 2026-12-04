// The modifiers' marks on the river (round sixteen), for the flat view and the 3D and first-person views alike: the page passes a
// projection at(x, y) -> [px, py] (river units to canvas pixels; in 3D the overlay's) and the pixels of one river unit across at the
// boat's row. Only what the river itself does not already show is drawn here: Tide's channel and lees, Gale's wind, Duet's rope (the
// second hull is the page's: boatAt in 2D, view3d's twin in 3D). Spark and Moonless darken the river through the flame (s.light), which
// every view already draws; Restless rocks swing in the sim, so every view draws them.
import { centre, half } from '../sim.js?v=27';
import { jet, water } from './tide.js?v=6';
import { gust } from './gale.js?v=5';
import { frac } from './util.js?v=2';
import { NEAR } from './skittish.js?v=5';

// Round eighteen-B (a blind player: "Skittish ember darting is not visible"): an ember moves at most a few hundredths of a river width
// while the boat closes in, so each darting (or drifting) ember near the bow draws where it came from as a streak, and a chevron the way it
// goes, sized by how hard it is running. Where it entered the boat's reach is kept per ember (FROM), not in the river.
const FROM = new WeakMap();

// Round seventeen: the work a frame does here is counted (scripts/lantern-round17.test.mjs): the channel is one polygon with one
// gradient, the flecks and the wind streaks are one path each, and each lee is one drawImage of a sprite made once.
let leeSprite = null;
function lee() {
  if (leeSprite !== null) return leeSprite;
  const c = globalThis.OffscreenCanvas ? new OffscreenCanvas(32, 64) : globalThis.document?.createElement('canvas');
  if (!c) return (leeSprite = false);
  c.width = 32; c.height = 64;
  const x = c.getContext('2d'); x.scale(1, 2);
  const lg = x.createRadialGradient(16, 16, 0, 16, 16, 16); lg.addColorStop(0, 'rgba(255,210,130,.25)'); lg.addColorStop(1, 'rgba(255,210,130,0)');
  x.fillStyle = lg; x.fillRect(0, 0, 32, 32);
  return (leeSprite = c);
}

export function marks(g, r, at, unit, now, { bot, top, dpr = 1 }) {
  if (!r?.mods.length) return;
  const s = r.s, tt = now / 1000, on = id => r.ids.includes(id);
  g.save();
  if (on('tide')) {
    // The channel: a band of bright water that winds from bank to bank, fading out towards the top; flecks in it run ahead of the boat.
    g.globalCompositeOperation = 'lighter';
    // Round seventeen: drawn where it acts. The speed ramps from the channel's middle to ±0.5 of the half-width (tide.js water), so the
    // band is two layers: the whole ±0.5 faintly and the middle ±0.25 (where the rush is past one half) again on top, a soft edge.
    const edge = (y, side, w) => at(centre(s, y) + half(s, y) * Math.max(-1, Math.min(1, jet(s, y) + side * w)), y);
    const a = at(centre(s, top), top), b = at(centre(s, top), top - 0.6), fade = g.createLinearGradient(a[0], a[1], b[0], b[1]);
    fade.addColorStop(0, 'rgba(150,215,255,0)'); fade.addColorStop(1, 'rgba(150,215,255,0.09)');
    g.fillStyle = fade;
    for (const w of [0.5, 0.25]) {
      g.beginPath();
      for (let y = bot; y <= top + 0.03; y += 0.06) { const p = edge(Math.min(y, top), -1, w); g.lineTo(p[0], p[1]); }
      for (let y = top; y >= bot - 0.03; y -= 0.06) { const p = edge(Math.max(y, bot), 1, w); g.lineTo(p[0], p[1]); }
      g.closePath(); g.fill();
    }
    g.lineCap = 'round'; g.lineWidth = 2 * dpr; g.strokeStyle = 'rgba(225,245,255,.4)'; g.beginPath();
    for (let i = Math.floor(bot * 9); i < top * 9; i++) for (let lane = -0.18; lane < 0.19; lane += 0.18) {
      const y = i / 9 + ((tt * 0.45 + frac(i) * 0.3) % (1 / 9)), x = centre(s, y) + half(s, y) * (jet(s, y) + lane);
      const p = at(x, y), q = at(x, y - 0.05); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]);
    }
    g.stroke();
    // Lees: still, warm water behind each rock, which relights the wick.
    g.globalCompositeOperation = 'source-over';
    const sprite = lee();
    for (const k of s.rocks) {
      if (!k.on || k.y < bot - 0.7 || k.y > top) continue;
      const [X, Y] = at(k.x, k.y + k.rad + 0.2), R = Math.max(4 * dpr, (k.rad + 0.045) * unit);
      if (sprite) { g.drawImage(sprite, X - 2 * R, Y - 4 * R, 4 * R, 8 * R); continue; }
      const lg = g.createRadialGradient(X, Y, 0, X, Y, R * 2); lg.addColorStop(0, 'rgba(255,210,130,.25)'); lg.addColorStop(1, 'rgba(255,210,130,0)');
      g.fillStyle = lg; g.beginPath(); g.ellipse(X, Y, R, R * 2, 0, 0, 6.283); g.fill();
    }
    const w = r.tide ?? water(s, s.x, s.y);
    if (w.lee > 0.2) { const [X, Y] = at(s.x, s.y); g.strokeStyle = `rgba(255,220,150,${0.6 * w.lee})`; g.lineWidth = 2 * dpr; g.beginPath(); g.arc(X, Y, 0.06 * unit, 0, 6.283); g.stroke(); }
  }
  if (on('gale') && r.v.gale.gale) {
    // Wind: pale streaks blowing across the river the way the gust pushes, thicker as it blows harder (Calm draws nothing).
    const w = gust(s), n = Math.abs(w) * r.v.gale.gale / 0.3, dir = Math.sign(w || 1);
    g.strokeStyle = `rgba(220,235,255,${Math.min(0.5, 0.12 + 0.3 * n)})`; g.lineWidth = 1.5 * dpr; g.lineCap = 'round'; g.beginPath();
    for (let i = Math.floor(bot * 5); i < top * 5; i++) {
      const y = i / 5 + frac(i * 3.1) * 0.15, c = centre(s, y), h = half(s, y), u = ((frac(i * 7.7) + tt * 0.6 * dir) % 1 + 1) % 1;
      const x = c - h + 2 * h * u, len = 0.04 + 0.08 * Math.min(2, n), a = at(x, y), b = at(x + dir * len, y);
      g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]);
      const h1 = at(x + dir * (len - 0.025), y + 0.014), h2 = at(x + dir * (len - 0.025), y - 0.014); // an arrowhead: which way it blows (round seventeen, a blind phone player)
      g.moveTo(h1[0], h1[1]); g.lineTo(b[0], b[1]); g.lineTo(h2[0], h2[1]);
    }
    g.stroke();
  }
  if (on('skittish') && r.v.skittish && !s.magnet) {
    g.lineCap = 'round';
    for (const e of s.embers) {
      if (e.got || e.kind !== 'ember' || e.opening) continue;
      const dy = e.y - s.y; if (dy < 0.03 || dy > NEAR) { FROM.delete(e); continue; }
      if (!FROM.has(e)) FROM.set(e, e.x);
      const x0 = FROM.get(e), moved = e.x - x0; if (Math.abs(moved) < 0.002) continue;
      const [X, Y] = at(e.x, e.y), [X0] = at(x0, e.y), dir = Math.sign(moved), k = 1 - dy / NEAR, u = 0.025 * unit;
      g.strokeStyle = `rgba(255,190,110,${0.35 + 0.45 * k})`; g.lineWidth = 3 * dpr; g.beginPath(); g.moveTo(X0 - dir * u, Y); g.lineTo(X - dir * u * 0.6, Y); g.stroke();
      g.lineWidth = 2 * dpr; g.beginPath(); g.moveTo(X + dir * u * 0.9, Y - u * 0.7); g.lineTo(X + dir * u * (1.5 + k), Y); g.lineTo(X + dir * u * 0.9, Y + u * 0.7); g.stroke();
    }
    g.lineCap = 'butt';
  }
  if (on('duet') && r.x2 != null) {
    // The rope between the boats: a warm line, red and shaking while a rock snags it.
    const a = at(s.x, s.y), b = at(r.x2, s.y), shake = r.snag ? Math.sin(now / 30) * 2 * dpr : 0;
    g.strokeStyle = r.snag ? '#ff6a5a' : 'rgba(255,214,150,.9)'; g.lineWidth = 2.5 * dpr; g.beginPath(); g.moveTo(...a);
    g.quadraticCurveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 4 * dpr + shake, ...b); g.stroke();
  }
  g.restore();
}

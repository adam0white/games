// The modifiers' marks on the river (round sixteen), for the flat view and the 3D and first-person views alike: the page passes a
// projection at(x, y) -> [px, py] (river units to canvas pixels; in 3D the overlay's) and the pixels of one river unit across at the
// boat's row. Only what the river itself does not already show is drawn here: Tide's channel and lees, Gale's wind, Duet's rope (the
// second hull is the page's: boatAt in 2D, view3d's twin in 3D). Spark and Moonless darken the river through the flame (s.light), which
// every view already draws; Restless rocks swing in the sim, so every view draws them.
import { centre, half } from '../sim.js?v=24';
import { jet, water } from './tide.js?v=1';
import { gust } from './gale.js?v=1';
import { frac } from './util.js';

export function marks(g, r, at, unit, now, { bot, top, dpr = 1 }) {
  if (!r?.mods.length) return;
  const s = r.s, tt = now / 1000, on = id => r.ids.includes(id);
  g.save();
  if (on('tide')) {
    // The channel: a band of bright water that winds from bank to bank; flecks in it run ahead of the boat.
    g.globalCompositeOperation = 'lighter';
    const edge = (y, side) => at(centre(s, y) + half(s, y) * Math.max(-1, Math.min(1, jet(s, y) + side * 0.3)), y);
    for (let y = bot; y < top; y += 0.06) {
      const a = edge(y, -1), b = edge(y, 1), c = edge(y + 0.061, 1), d = edge(y + 0.061, -1), fade = Math.min(1, (top - y) / 0.6);
      g.fillStyle = `rgba(150,215,255,${0.16 * fade})`; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.lineTo(...c); g.lineTo(...d); g.closePath(); g.fill();
    }
    g.lineCap = 'round'; g.lineWidth = 2 * dpr;
    for (let i = Math.floor(bot * 9); i < top * 9; i++) for (const lane of [-0.18, 0, 0.18]) {
      const y = i / 9 + ((tt * 0.45 + frac(i) * 0.3) % (1 / 9)), x = centre(s, y) + half(s, y) * (jet(s, y) + lane);
      const p = at(x, y), q = at(x, y - 0.05); g.strokeStyle = 'rgba(225,245,255,.4)'; g.beginPath(); g.moveTo(...p); g.lineTo(...q); g.stroke();
    }
    // Lees: still, warm water behind each rock, which relights the wick.
    g.globalCompositeOperation = 'source-over';
    for (const k of s.rocks) {
      if (!k.on || k.y < bot - 0.7 || k.y > top) continue;
      const [X, Y] = at(k.x, k.y + k.rad + 0.2), R = Math.max(4 * dpr, (k.rad + 0.045) * unit);
      const lg = g.createRadialGradient(X, Y, 0, X, Y, R * 2); lg.addColorStop(0, 'rgba(255,210,130,.25)'); lg.addColorStop(1, 'rgba(255,210,130,0)');
      g.fillStyle = lg; g.beginPath(); g.ellipse(X, Y, R, R * 2, 0, 0, 6.283); g.fill();
    }
    const w = r.tide ?? water(s, s.x, s.y);
    if (w.lee > 0.2) { const [X, Y] = at(s.x, s.y); g.strokeStyle = `rgba(255,220,150,${0.6 * w.lee})`; g.lineWidth = 2 * dpr; g.beginPath(); g.arc(X, Y, 0.06 * unit, 0, 6.283); g.stroke(); }
  }
  if (on('gale')) {
    // Wind: pale streaks blowing across the river the way the gust pushes, thicker as it blows harder.
    const w = gust(s), n = Math.abs(w);
    g.strokeStyle = `rgba(220,235,255,${0.12 + 0.3 * n})`; g.lineWidth = 1.5 * dpr; g.lineCap = 'round';
    for (let i = Math.floor(bot * 5); i < top * 5; i++) {
      const y = i / 5 + frac(i * 3.1) * 0.15, c = centre(s, y), h = half(s, y), u = ((frac(i * 7.7) + tt * 0.6 * Math.sign(w || 1)) % 1 + 1) % 1;
      const x = c - h + 2 * h * u, len = 0.04 + 0.08 * n, a = at(x, y), b = at(x + Math.sign(w || 1) * len, y);
      g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke();
    }
  }
  if (on('duet') && r.x2 != null) {
    // The rope between the boats: a warm line, red and shaking while a rock snags it.
    const a = at(s.x, s.y), b = at(r.x2, s.y), shake = r.snag ? Math.sin(now / 30) * 2 * dpr : 0;
    g.strokeStyle = r.snag ? '#ff6a5a' : 'rgba(255,214,150,.9)'; g.lineWidth = 2.5 * dpr; g.beginPath(); g.moveTo(...a);
    g.quadraticCurveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 4 * dpr + shake, ...b); g.stroke();
  }
  g.restore();
}

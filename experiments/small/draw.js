// Drawing helpers for the live previews (art.js and arrivals.js): a 2D context already scaled to the 160 x 120 box.
export const TAU = Math.PI * 2;
export const clamp01 = x => (x < 0 ? 0 : x > 1 ? 1 : x);
export const seg = (p, a, b) => clamp01((p - a) / (b - a));
export const ease = x => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2);
export const out = x => 1 - (1 - x) ** 3;
export function rand(seed) { let s = seed >>> 0 || 1; return () => ((s = Math.imul(s ^ (s >>> 15), 2654435761) + 0x9e3779b9 >>> 0) % 100000) / 100000; }
export const circle = (g, x, y, r, fill) => { g.beginPath(); g.arc(x, y, Math.max(0, r), 0, TAU); g.fillStyle = fill; g.fill(); };
export const line = (g, pts, stroke, width, cap = 'round') => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.strokeStyle = stroke; g.lineWidth = width; g.lineCap = cap; g.lineJoin = 'round'; g.stroke(); };
// The ghost finger: a soft disc with a rim that reads on light and dark grounds; a ring while it presses.
export function finger(g, x, y, down, alpha = 1) {
  if (alpha <= 0) return;
  g.save(); g.globalAlpha = alpha;
  circle(g, x + 1.2, y + 1.6, 6.4, 'rgba(0,0,0,.18)');
  g.beginPath(); g.arc(x, y, down ? 5.4 : 6.4, 0, TAU); g.fillStyle = 'rgba(255,255,255,.72)'; g.fill();
  g.lineWidth = 1; g.strokeStyle = 'rgba(25,25,35,.45)'; g.stroke();
  if (down) { g.globalAlpha = alpha * 0.55; g.beginPath(); g.arc(x, y, 9.5, 0, TAU); g.strokeStyle = 'rgba(255,255,255,.9)'; g.stroke(); }
  g.restore();
}
// A point `d` along a polyline, and the polyline cut at `d`.
export function along(pts, d) {
  const outPts = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i], len = Math.hypot(bx - ax, by - ay);
    if (d <= len) { outPts.push([ax + (bx - ax) * d / len, ay + (by - ay) * d / len]); return outPts; }
    d -= len; outPts.push(pts[i]);
  }
  return outPts;
}
export const lengthOf = pts => pts.slice(1).reduce((s, [x, y], i) => s + Math.hypot(x - pts[i][0], y - pts[i][1]), 0);
export function sparks(g, x, y, k, color, n = 10, reach = 22) {
  if (k <= 0 || k >= 1) return;
  g.save(); g.globalAlpha = 1 - k; g.fillStyle = color;
  for (let i = 0; i < n; i++) { const a = i / n * TAU + 0.3, r = out(k) * reach; g.fillRect(x + Math.cos(a) * r - 1, y + Math.sin(a) * r - 1, 2, 2); }
  g.restore();
}

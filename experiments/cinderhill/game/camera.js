// The perspective camera in game/gl.js, in CSS pixels on both pages.
import { MAT } from '../sim/grid.js';

export function pose(c, lens, width, height, nestLift) {
  const f = lens.fk * height, dist = f / c.z, sin = Math.sin(lens.pitch), cos = Math.cos(lens.pitch);
  const y = c.y + nestLift / (c.z * Math.max(0.3, cos));
  return { ex: c.x, ey: y + dist * sin, ez: dist * cos, sin, cos, f, dist, width, height };
}

export function project(v, x, y, h = 0) {
  const dy = y - v.ey, dh = h - v.ez, z = -dy * v.sin - dh * v.cos;
  if (z < 0.05) return { x: -1e5, y: -1e5, s: 0 };
  return { x: v.width / 2 + v.f * (x - v.ex) / z, y: v.height / 2 - v.f * (-dy * v.cos + dh * v.sin) / z, s: v.f / z };
}

function ray(v, sx, sy, clampSky) {
  const qx = (sx - v.width / 2) / v.f;
  let qy = (sy - v.height / 2) / v.f;
  if (clampSky && v.sin > 0.05) qy = Math.max(qy, (0.05 - v.cos) / v.sin); // sky picks just below the horizon
  return { qx, dy: qy * v.cos - v.sin, dz: -qy * v.sin - v.cos };
}

// Garden draws food over terrain. Test the same 16 heaps in reverse paint order
// so a tap on overlapping heaps picks the one whose colour is visible.
export function pickGardenPile(v, sx, sy, piles) {
  const { qx, dy, dz } = ray(v, sx, sy, false);
  if (dz > -0.012) return null; // sky in garden.js
  // Stretch the vertical axis to turn each ellipsoid into a sphere of radius r.
  const z = v.ez / 0.85, vz = dz / 0.85, a = qx * qx + dy * dy + vz * vz;
  for (let i = Math.min(16, piles.length) - 1; i >= 0; i--) {
    const p = piles[i], r = 0.95 + 1.65 * Math.sqrt(p.amount / 120);
    const x = v.ex - p.x - 0.5, y = v.ey - p.y - 0.5;
    const b = x * qx + y * dy + z * vz, c = x * x + y * y + z * z - r * r;
    const d = b * b - a * c;
    if (d <= 0) continue;
    const t = (-b - Math.sqrt(d)) / a;
    if (t >= 0 && z + vz * t >= -0.04 * r) return p;
  }
  return null;
}

// An explicit height intersects one plane. Otherwise try the top and side samples
// from gl.js and garden.js, nearest first. Use the stone cells, ignoring cosmetic edge noise.
export function unproject(v, sx, sy, sim, garden, height) {
  const { qx, dy, dz } = ray(v, sx, sy, true);
  const at = h => {
    const t = (h - v.ez) / dz;
    return { x: v.ex + qx * t, y: v.ey + dy * t, h };
  };
  if (height != null) return at(height);
  const { sw, sh } = sim.L, top = garden ? 1.7 : 1.3, steps = garden ? 8 : 4;
  for (let j = steps; j > 0; j--) {
    const p = at(top * j / steps);
    if (p.x >= 0 && p.x < sw && p.y >= 0 && p.y < sh && sim.mat[Math.floor(p.y) * sw + Math.floor(p.x)] === MAT.STONE) return p;
  }
  return at(0);
}

// Hold the grabbed point at its own height, even if the next pixel falls on different terrain.
export function moveCamera(cam, { x, y, dx = 0, dy = 0, f = 1 }, toWorld, clampCam) {
  const grab = toWorld(x - dx, y - dy);
  cam.z *= f;
  clampCam();
  const target = toWorld(x, y, grab.h);
  cam.x += grab.x - target.x;
  cam.y += grab.y - target.y;
  clampCam();
}

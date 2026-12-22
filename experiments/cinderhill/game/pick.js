// Surface targets in CSS pixels. Keep the camera and stroke samples on the terrain.
import { project, unproject } from './camera.js';
import { onBadge } from './trails.js';

// Match camRay and the food passes in gl.js and garden.js. Unlike a ground pick,
// a ray above the horizon must miss. The glow and shadow don't count as food.
function hitsFood(v, x, y, pile, garden) {
  const dx = (x - v.width / 2) / v.f, q = (y - v.height / 2) / v.f;
  const dy = q * v.cos - v.sin, dz = -q * v.sin - v.cos;
  if (dz > -0.012) return false;
  const ox = v.ex - pile.x - 0.5, oy = v.ey - pile.y - 0.5;
  const size = Math.sqrt(pile.amount / 120);
  if (!garden) {
    const r = 0.7 + 1.5 * size, t = (0.3 * r - v.ez) / dz;
    return (ox + t * dx) ** 2 + (oy + t * dy) ** 2 < r * r;
  }
  // Stretch the vertical axis to turn the Garden ellipsoid into a sphere.
  const r = 0.95 + 1.65 * size, oz = v.ez / 0.85, vz = dz / 0.85;
  const a = dx * dx + dy * dy + vz * vz, b = ox * dx + oy * dy + oz * vz;
  const c = ox * ox + oy * oy + oz * oz - r * r, d = b * b - a * c;
  if (d <= 0) return false;
  const t = (-b - Math.sqrt(d)) / a;
  return t >= 0 && oz + t * vz >= -0.04 * r;
}

// First match wins. Pages supply only the targets active for this event.
// Priority | Target                    | Tie or scope
//        1 | Fight chip                | First, pointer down only
//        2 | Live friendly trail badge | Last drawn
//        3 | Rival banner or door      | Raid
//        4 | Live beetle or ant        | Raid beetle, nearest friendly colony ant
//        5 | Keyboard cell             | Exact pile before nearby Forage assistance
//        6 | Raised food               | Pointer only, last painted of 16 shader slots
//        7 | Terrain                   | Raid cell or nearby Forage pile, else none
export function hitTest(input, view, targets) {
  const { focus } = input;
  const { x, y, s } = focus ? project(view, focus.x + 0.5, focus.y + 0.5) : input;
  // All points behind the camera project to the same placeholder while the view catches up.
  const projected = s !== 0;
  const { chips = [], badges = [], ants = [], tool, door, beetle, terrain, garden, piles = [] } = targets;
  const chip = !focus && chips.find(p => Math.abs(p.x - x) < 44 && Math.abs(p.y - y) < 24);
  if (chip) return { type: 'chip', fight: chip.f };
  const badge = projected && badges.findLast(p => onBadge(p, x, y, p.label));
  if (badge) return { type: 'badge', slot: badge.slot };

  const w = focus ? { x: focus.x + 0.5, y: focus.y + 0.5 } : terrain && unproject(view, x, y, terrain, garden);
  if (tool === 'raid') {
    if (door) {
      // Keep the original target at 3.2 as well as the higher Garden banner.
      const banner = project(view, door.x, door.y, 3.2);
      const raised = garden && project(view, door.x, door.y, 4.6);
      if ((projected && Math.abs(banner.x - x) < 34 && Math.abs(banner.y - y) < 20) ||
          (projected && raised && Math.abs(raised.x - x) <= 26 && Math.abs(raised.y - y) <= 9) ||
          (Math.abs(w.x - door.x) <= 6 && Math.abs(w.y - door.y) <= 6)) {
        return { type: 'door', x: Math.floor(door.x), y: Math.floor(door.y) };
      }
    }
    if (beetle) {
      const center = project(view, beetle.x + 0.5, beetle.y + 0.5, 1);
      const onBody = beetle.body?.some(p => ((x - p.x) / p.a) ** 2 + ((y - p.y) / p.b) ** 2 <= 1);
      if ((projected && (onBody || Math.hypot(center.x - x, center.y - y) < 44)) ||
          (Math.abs(w.x - beetle.x) <= 4 && Math.abs(w.y - beetle.y) <= 4)) {
        return { type: 'beetle', x: beetle.x, y: beetle.y };
      }
    }
  }
  let nearest = null, distance = 34 ** 2;
  for (const ant of ants) {
    const d = (ant.x - x) ** 2 + (ant.y - y) ** 2;
    if (d < distance) { nearest = ant; distance = d; }
  }
  if (nearest) return { type: 'ant', index: nearest.index };
  if (tool !== 'raid' && tool !== 'trail') return null;

  const food = p => ({ type: 'food', x: p.x, y: p.y });
  if (focus) {
    const exact = piles.find(p => p.x === focus.x && p.y === focus.y);
    if (exact) return food(exact);
  } else {
    // Both fragment shaders overwrite the previous colour on every hit.
    for (let i = Math.min(16, piles.length) - 1; i >= 0; i--) {
      if (hitsFood(view, x, y, piles[i], garden)) return food(piles[i]);
    }
  }
  const cx = Math.floor(w.x), cy = Math.floor(w.y);
  if (tool === 'raid') return { type: 'ground', x: cx, y: cy };

  // Near a miss, prefer the carcass, then Manhattan distance, then the original pile slot.
  let best = null, score = Infinity;
  for (const p of piles) {
    const dx = Math.abs(p.x - cx), dy = Math.abs(p.y - cy);
    if (dx > 2 || dy > 2) continue;
    const d = p.fallen ? -1 : dx + dy;
    if (d < score || (d === score && p.slot < best.slot)) { best = p; score = d; }
  }
  return best && food(best);
}

// Extracted from origin/main (413a03ae), experiments/cinderhill/war/main.js
// lines 175, 206-207, 591-612 and 804. Return the selected target in place of
// queuing an order, playing sounds and updating the HUD.
import { MAX_PILES, TRAILS } from '../../war/sim.js';
import { project, unproject } from '../../game/camera.js';
import { onBadge } from '../../game/trails.js';

export function originalPick(input, eye, sim, ME, tool, garden, trailMid = new Map()) {
  const L0 = sim.L, FOE = 1 - ME;
  const doorXY = t => { const c = sim.door[t]; return { x: c % L0.sw + 0.5, y: Math.floor(c / L0.sw) + 0.5 }; };
  const toWorld = (x, y, h) => unproject(eye, x, y, sim, garden, h);
  const toScreen = (x, y, h) => project(eye, x, y, h);
  const ownsTrail = slot => Math.floor(slot / TRAILS) === ME;
  const badgeLabel = s => sim.trDry[s] ? 'dry' : sim.crew[s] >= sim.want[s] ? String(sim.crew[s]) : `${sim.crew[s]}/${sim.want[s]}`;
  const keyAt = input.focus;
  const { x: sx, y: sy } = keyAt ? toScreen(keyAt.x + 0.5, keyAt.y + 0.5) : input;
  let best = -1;
  for (const [k, m] of trailMid) { if (!ownsTrail(k) || !sim.trLive[k]) continue; if (onBadge(toScreen(m.x, m.y, 1.6), sx, sy, badgeLabel(k))) best = k; }
  if (best >= 0) return { type: 'badge', slot: best };

  const w = toWorld(sx, sy), x = Math.floor(w.x), y = Math.floor(w.y);
  const fd = doorXY(FOE), nearDoor = Math.abs(w.x - fd.x) <= 6 && Math.abs(w.y - fd.y) <= 6 || (() => { const b = toScreen(fd.x, fd.y, 3.2); return Math.abs(b.x - sx) < 34 && Math.abs(b.y - sy) < 20; })();
  if (tool === 'raid' && nearDoor) return { type: 'door', x: Math.floor(fd.x), y: Math.floor(fd.y) };
  else if (tool === 'raid' && sim.beast[0] > 0 && (() => { const bc = sim.beast[1], b = toScreen(bc % L0.sw + 0.5, Math.floor(bc / L0.sw) + 0.5, 1); return Math.abs(w.x - bc % L0.sw) <= 4 && Math.abs(w.y - Math.floor(bc / L0.sw)) <= 4 || Math.hypot(b.x - sx, b.y - sy) < 44; })()) { const bc = sim.beast[1]; return { type: 'beetle', x: bc % L0.sw, y: Math.floor(bc / L0.sw) }; }
  else if (tool === 'raid') return { type: 'ground', x, y };
  else if (tool === 'trail') {
    // The nearest pile to the tap, not the first in the list: beside the fallen beetle lies other meat, and only the beetle's own counts.
    let best = -1, bd = 99; const bc = sim.fallen ? sim.beast[1] : -1;
    for (let p = 0; p < MAX_PILES; p++) { if (sim.pileAmount[p] <= 0) continue; const c = sim.pileCell[p], px = c % L0.sw, py = Math.floor(c / L0.sw); if (Math.abs(px - x) > 2 || Math.abs(py - y) > 2) continue; const d = c === bc ? -1 : Math.abs(px - x) + Math.abs(py - y); if (d < bd) { bd = d; best = p; } }
    if (best >= 0) { const c = sim.pileCell[best], px = c % L0.sw, py = Math.floor(c / L0.sw); return { type: 'food', x: px, y: py }; }
  }
  return null;
}

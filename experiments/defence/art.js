// Drawing for Body Defence, on a 2D canvas, in world units (360 x 600) through a view { s, ox, oy }.
// Everything is drawn in code. Rules and visuals agree: a pathogen's size is its health (sim.foeRadius), a drop shrinks
// as it fades, a pool's ring is its range, the lining's colour is the tissue's health.
import { LANES, NICHES, HOME, RANGE, WORLD, SIGNAL, foeRadius, zonesNow, VITALITY, COLLECTOR } from './sim.js';

const TAU = Math.PI * 2;
export const C = {
  bg: '#3b1d2c', tissue: '#5a2a3c', tissueLit: '#6e3449', lane: '#2a1220', laneEdge: '#7a3a52',
  lumen: '#1d3a44', villus: '#2d5560', vessel: '#5b1730', vesselLit: '#8a2444',
  host: '#e7a09a', hostCore: '#9a4a52', infected: '#a77ae0', scar: '#8a7a80',
  bac: '#8fdc6a', bacDark: '#3f7a2e', vir: '#c39bff', virDark: '#6a3fb0', fun: '#ebc35a', funDark: '#8a6a22',
  eat: '#f6ecdc', eatCore: '#c9a98a', rush: '#8fd3ff', rushCore: '#3b7fb0', mark: '#ff9ac8', markCore: '#b0457a',
  drop: '#ffb347', col: '#ffd45a', colCore: '#c08a1e', home: '#ffd98a', hot: '#ff6a3a', known: '#ffffff',
};

export const view = (W, H, box) => {
  const s = Math.min(box.w / WORLD.w, box.h / WORLD.h);
  return { s, ox: box.x + (box.w - WORLD.w * s) / 2, oy: box.y + (box.h - WORLD.h * s) / 2, w: WORLD.w * s, h: WORLD.h * s };
};

function blob(g, x, y, r, t, wob = 0.08, k = 5, seed = 0) {
  g.beginPath();
  for (let i = 0; i <= 24; i++) {
    const a = i / 24 * TAU, rr = r * (1 + wob * Math.sin(a * k + t * 2 + seed));
    i ? g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) : g.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath();
}

// The field: lumen with villi at the top, tissue, the two paths, the vessel at the bottom, home.
export function field(g, s, t, vit) {
  const health = Math.max(0, vit / VITALITY);
  g.fillStyle = C.bg; g.fillRect(0, 0, WORLD.w, WORLD.h);
  // tissue cells in the background: soft polygons, paler as health falls
  g.globalAlpha = 0.25 + 0.35 * health;
  for (let i = 0; i < 70; i++) {
    const x = (i * 97) % 360, y = 70 + ((i * 53) % 500), r = 16 + (i % 5) * 3;
    g.fillStyle = i % 3 ? C.tissue : C.tissueLit; blob(g, x, y, r, 0, 0.12, 3, i); g.fill();
  }
  g.globalAlpha = 1;
  // lumen and lining
  g.fillStyle = C.lumen; g.fillRect(0, 0, WORLD.w, 46);
  g.fillStyle = mix('#8a8088', '#e48a8a', health);
  for (let x = 0; x < 360; x += 24) { g.beginPath(); g.ellipse(x + 12, 46, 11, 18 + 3 * Math.sin(t * 0.8 + x), 0, Math.PI, TAU); g.fill(); }
  g.fillRect(0, 44, 360, 10);
  // the two gaps
  for (const lane of LANES) { g.fillStyle = C.lane; g.beginPath(); g.ellipse(lane[0][0], 48, 15, 12, 0, 0, TAU); g.fill(); }
  // paths
  for (const lane of LANES) {
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.strokeStyle = C.laneEdge; g.lineWidth = 30; poly(g, lane); g.stroke();
    g.strokeStyle = C.lane; g.lineWidth = 24; poly(g, lane); g.stroke();
    g.setLineDash([3, 12]); g.lineDashOffset = -t * 14; g.strokeStyle = '#ffffff14'; g.lineWidth = 3; poly(g, lane); g.stroke(); g.setLineDash([]);
  }
  // vessel
  const vg = g.createLinearGradient(0, 572, 0, 600); vg.addColorStop(0, C.vessel); vg.addColorStop(1, C.vesselLit);
  g.fillStyle = vg; g.fillRect(0, 578, 360, 22);
  g.fillStyle = '#ffffff10'; for (let x = (t * 30) % 40 - 40; x < 360; x += 40) { g.beginPath(); g.ellipse(x, 590, 8, 4, 0, 0, TAU); g.fill(); }
  // home
  g.fillStyle = '#ffd98a22'; g.beginPath(); g.arc(HOME.x, HOME.y, HOME.r + 4 + 2 * Math.sin(t * 2), 0, TAU); g.fill();
  g.strokeStyle = C.home; g.lineWidth = 2; g.setLineDash([4, 5]); g.beginPath(); g.arc(HOME.x, HOME.y, HOME.r, 0, TAU); g.stroke(); g.setLineDash([]);
}
const poly = (g, pts) => { g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); };
export function mix(a, b, u) {
  const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), A = p(a), B = p(b);
  return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * Math.max(0, Math.min(1, u)))).join(',')})`;
}

export function hosts(g, s, t) {
  for (const [i, h] of s.hosts.entries()) {
    const swell = h.inf === 1 ? 1 + 0.25 * (1 - h.shed / 140) : h.inf === 2 ? 1.25 + 0.05 * Math.sin(t * 6) : 1;
    const r = 15 * swell;
    g.fillStyle = h.inf === 3 ? C.scar : h.inf ? C.infected : C.host;
    blob(g, h.x, h.y, r, t, h.inf === 2 ? 0.12 : 0.05, 6, i); g.fill();
    g.fillStyle = h.inf === 3 ? '#6a5a60' : h.inf ? C.virDark : C.hostCore;
    g.beginPath(); g.arc(h.x, h.y, r * 0.35, 0, TAU); g.fill();
    if (h.inf === 2) for (let k = 0; k < 5; k++) { const a = k / 5 * TAU + t; g.fillStyle = C.vir; g.beginPath(); g.arc(h.x + Math.cos(a) * r * 0.62, h.y + Math.sin(a) * r * 0.62, 2, 0, TAU); g.fill(); }
    // inflammation shows on your own tissue: a cell inside a hot zone pulses red
    if (h.inf !== 3 && zonesNow(s).some(z => Math.hypot(z.x - h.x, z.y - h.y) <= SIGNAL.r)) { g.strokeStyle = `rgba(255,70,50,${0.45 + 0.35 * Math.sin(t * 7)})`; g.lineWidth = 3; g.beginPath(); g.arc(h.x, h.y, r + 3, 0, TAU); g.stroke(); }
    if (h.cleanse > 0) { g.strokeStyle = C.eat; g.lineWidth = 3; g.beginPath(); g.arc(h.x, h.y, r + 5, -Math.PI / 2, -Math.PI / 2 + TAU * h.cleanse / 3); g.stroke(); }
  }
}

export function niches(g, s, t, sel, pulse) {
  for (const [n, [x, y]] of NICHES.entries()) {
    const p = s.pools[n];
    if (!p) {
      const glow = pulse ? 0.5 + 0.5 * Math.sin(t * 3 + n) : 0.3;
      g.strokeStyle = `rgba(255,217,138,${0.35 + 0.4 * glow})`; g.lineWidth = 2.5; g.setLineDash([5, 5]); g.lineDashOffset = t * 6;
      g.beginPath(); g.arc(x, y, 18, 0, TAU); g.stroke(); g.setLineDash([]);
      g.fillStyle = `rgba(255,217,138,${0.06 + 0.1 * glow})`; g.fill();
    } else {
      const hot = p.hot > s.tick, col = C[p.kind];
      // Range rings: the chosen pool's bright; the others faint, and only while some niche is chosen.
      if (sel !== null) {
        g.strokeStyle = sel === n ? (hot ? '#ff8a5aee' : col + 'dd') : col + '33'; g.lineWidth = sel === n ? 2 + p.lv : 1.2; g.setLineDash([6, 6]);
        g.beginPath(); g.arc(x, y, RANGE[p.lv], 0, TAU); g.stroke(); g.setLineDash([]);
      }
      g.fillStyle = col + '30'; blob(g, x, y, 19 + 3 * p.lv, t, 0.05, 4, n); g.fill();
      g.strokeStyle = col + 'aa'; g.lineWidth = 2; g.stroke();
      for (let k = 0; k < p.lv; k++) { g.fillStyle = col; g.beginPath(); g.arc(x - 6 + k * 12, y + 25 + 3 * p.lv, 3, 0, TAU); g.fill(); }
      if (p.kind === 'mark') { g.fillStyle = C.mark; blob(g, x, y, 9, t, 0.1, 3, n); g.fill(); g.fillStyle = C.markCore; g.beginPath(); g.arc(x, y, 3.5, 0, TAU); g.fill(); }
    }
    if (sel === n) { g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 24 + 2 * Math.sin(t * 5), 0, TAU); g.stroke(); }
  }
}

export function zones(g, s, t) {
  for (const z of zonesNow(s)) {
    const left = (z.until - s.tick) / (SIGNAL.secs * 20);
    const rg = g.createRadialGradient(z.x, z.y, 4, z.x, z.y, SIGNAL.r);
    rg.addColorStop(0, `rgba(255,106,58,${0.35 * left + 0.1})`); rg.addColorStop(1, 'rgba(255,106,58,0)');
    g.fillStyle = rg; g.beginPath(); g.arc(z.x, z.y, SIGNAL.r, 0, TAU); g.fill();
    g.strokeStyle = `rgba(255,140,90,${0.5 * left})`; g.lineWidth = 2;
    g.beginPath(); g.arc(z.x, z.y, SIGNAL.r * (0.9 + 0.1 * Math.sin(t * 4)), 0, TAU); g.stroke();
  }
}

export function drops(g, s, t) {
  for (const d of s.drops) {
    const u = 1 - d.age / (COLLECTOR.dropLife * 20), r = 2.5 + 3 * Math.max(0, u);
    g.fillStyle = C.drop; g.globalAlpha = 0.45 + 0.55 * u;
    g.beginPath(); g.arc(d.x, d.y + Math.sin(t * 3 + d.id) * 1.5, r, 0, TAU); g.fill();
    g.globalAlpha = 1;
  }
}

export function foes(g, s, t) {
  // before the first wave a bacterium already waits at the left gap, so the threat is seen before it is named
  if (s.wave === 0) { const k = Math.sin(t * 2); s = { ...s, foes: [{ k: 'bac', x: 90 + 3 * k, y: 40 + 4 * Math.sin(t * 1.3), d: t * 8, hp: 1, max: 1, tag: 0, id: 1 }, ...s.foes] }; }
  for (const f of s.foes) {
    const r = foeRadius(f), known = s.mem[f.k] > 0;
    g.save(); g.translate(f.x, f.y);
    if (f.k === 'bac') {
      g.rotate(Math.atan2(1, 0.3 * Math.sin(f.d * 0.05)) + 0.3 * Math.sin(t * 3 + f.id));
      g.strokeStyle = C.bacDark; g.lineWidth = 1; g.beginPath(); g.moveTo(-r * 1.5, 0); for (let k = 0; k < 6; k++) g.lineTo(-r * 1.5 - k * 2, Math.sin(t * 10 + k) * 2); g.stroke();
      g.fillStyle = C.bac; roundRect(g, -r * 1.4, -r * 0.6, r * 2.8, r * 1.2, r * 0.6); g.fill();
      g.strokeStyle = known ? C.known : C.bacDark; g.lineWidth = known ? 2 : 1; g.stroke();
    } else if (f.k === 'vir') {
      g.rotate(t * 2 + f.id);
      g.strokeStyle = C.virDark; g.lineWidth = 1.2;
      for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; g.beginPath(); g.moveTo(Math.cos(a) * r, Math.sin(a) * r); g.lineTo(Math.cos(a) * r * 1.6, Math.sin(a) * r * 1.6); g.stroke(); }
      g.fillStyle = C.vir; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
      if (known) { g.strokeStyle = C.known; g.lineWidth = 1.5; g.stroke(); }
    } else {
      g.fillStyle = C.fun;
      for (let k = 0; k < 7; k++) { const a = k / 7 * TAU + 0.2 * Math.sin(t + k); g.beginPath(); g.ellipse(Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8, r * 0.45, r * 0.3, a, 0, TAU); g.fill(); }
      blob(g, 0, 0, r * 0.8, t, 0.1, 5, f.id); g.fill(); g.strokeStyle = known ? C.known : C.funDark; g.lineWidth = known ? 2.5 : 1.5; g.stroke();
    }
    if (f.tag > s.tick) { g.fillStyle = C.mark; for (let k = 0; k < 3; k++) { const a = k / 3 * TAU + t; g.beginPath(); g.arc(Math.cos(a) * r, Math.sin(a) * r, 1.8, 0, TAU); g.fill(); } }
    g.restore();
  }
}
function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

export function cells(g, s, t) {
  for (const c of s.cells) {
    if (c.kind === 'eat') {
      const r = 11 + (c.hold ? 3 : 0);
      g.fillStyle = C.eat; blob(g, c.x, c.y, r, t, 0.14, 5, c.id); g.fill();
      g.fillStyle = C.eatCore; g.beginPath(); g.ellipse(c.x + 2, c.y - 1, 4, 3, 0.5, 0, TAU); g.fill();
    } else {
      g.fillStyle = C.rush; blob(g, c.x, c.y, 5.5, t * 1.5, 0.1, 4, c.id); g.fill();
      g.fillStyle = C.rushCore; for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(c.x - 2 + k * 2, c.y + (k % 2 ? 1 : -1), 1.3, 0, TAU); g.fill(); }
    }
  }
  for (const q of s.puffs) {
    g.strokeStyle = C.mark; g.lineWidth = 1.6; g.beginPath();
    g.moveTo(q.x, q.y + 3); g.lineTo(q.x, q.y); g.lineTo(q.x - 2.5, q.y - 3); g.moveTo(q.x, q.y); g.lineTo(q.x + 2.5, q.y - 3); g.stroke();
  }
}

export function collector(g, s, t) {
  const c = s.col;
  g.strokeStyle = '#ffd45a33'; g.lineWidth = 1.5; g.setLineDash([2, 6]); g.beginPath(); g.moveTo(c.x, c.y); g.lineTo(c.ax, c.ay); g.stroke(); g.setLineDash([]);
  g.fillStyle = C.col; blob(g, c.x, c.y, 12, t, 0.09, 4, 3); g.fill();
  g.fillStyle = C.colCore; g.beginPath(); g.arc(c.x, c.y, 4, 0, TAU); g.fill();
  for (let k = 0; k < c.carry; k++) { const a = -Math.PI / 2 + (k - 1) * 0.8; g.fillStyle = C.drop; g.beginPath(); g.arc(c.x + Math.cos(a) * 9, c.y + Math.sin(a) * 9, 4, 0, TAU); g.fill(); }
}

// Short-lived marks for events: bursts where a rusher binds, rings where a pathogen clears.
export function sparks(g, list, now) {
  for (const p of list) {
    const u = (now - p.t0) / p.life; if (u >= 1) continue;
    g.globalAlpha = 1 - u; g.strokeStyle = p.col; g.lineWidth = 2;
    g.beginPath(); g.arc(p.x, p.y, p.r0 + p.r1 * u, 0, TAU); g.stroke();
  }
  g.globalAlpha = 1;
}

// Small icons for the tray buttons and the top bar, drawn into a square canvas.
export function icon(g, kind, size, t = 0) {
  g.clearRect(0, 0, size, size); g.save(); g.translate(size / 2, size / 2); g.scale(size / 40, size / 40);
  if (kind === 'eat') { g.fillStyle = C.eat; blob(g, 0, 0, 14, t, 0.14, 5, 1); g.fill(); g.fillStyle = C.eatCore; g.beginPath(); g.ellipse(3, -1, 5, 4, 0.5, 0, TAU); g.fill(); }
  else if (kind === 'rush') { for (const [x, y] of [[-8, 5], [0, -6], [8, 5]]) { g.fillStyle = C.rush; g.beginPath(); g.arc(x, y, 6.5, 0, TAU); g.fill(); g.fillStyle = C.rushCore; g.beginPath(); g.arc(x, y, 2, 0, TAU); g.fill(); } }
  else if (kind === 'mark') { g.fillStyle = C.mark; blob(g, -4, 4, 10, t, 0.1, 3, 2); g.fill(); g.strokeStyle = C.mark; g.lineWidth = 2.5; for (const [x, y] of [[9, -8], [13, 3]]) { g.beginPath(); g.moveTo(x, y + 5); g.lineTo(x, y); g.lineTo(x - 3, y - 4); g.moveTo(x, y); g.lineTo(x + 3, y - 4); g.stroke(); } }
  else if (kind === 'grow') { g.strokeStyle = C.home; g.lineWidth = 2.5; g.setLineDash([4, 4]); g.beginPath(); g.arc(0, 0, 15, 0, TAU); g.stroke(); g.setLineDash([]); g.beginPath(); g.moveTo(0, -7); g.lineTo(0, 7); g.moveTo(-7, 0); g.lineTo(7, 0); g.stroke(); }
  else if (kind === 'signal') { for (let k = 0; k < 3; k++) { g.strokeStyle = `rgba(255,120,70,${1 - k * 0.3})`; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 5 + k * 6, 0, TAU); g.stroke(); } g.fillStyle = C.hot; g.beginPath(); g.arc(0, 0, 4, 0, TAU); g.fill(); }
  else if (kind === 'protein') { g.fillStyle = C.drop; g.beginPath(); g.arc(0, 0, 11, 0, TAU); g.fill(); g.fillStyle = '#fff6'; g.beginPath(); g.arc(-4, -4, 4, 0, TAU); g.fill(); }
  else if (kind === 'tissue') { g.fillStyle = C.host; blob(g, 0, 0, 13, 0, 0.06, 6, 0); g.fill(); g.fillStyle = C.hostCore; g.beginPath(); g.arc(0, 0, 4.5, 0, TAU); g.fill(); }
  else if (kind === 'bac' || kind === 'vir' || kind === 'fun') {
    g.fillStyle = C[kind];
    if (kind === 'bac') { roundRect(g, -13, -6, 26, 12, 6); g.fill(); }
    else if (kind === 'vir') { g.beginPath(); g.arc(0, 0, 8, 0, TAU); g.fill(); g.strokeStyle = C.vir; g.lineWidth = 2; for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; g.beginPath(); g.moveTo(Math.cos(a) * 8, Math.sin(a) * 8); g.lineTo(Math.cos(a) * 13, Math.sin(a) * 13); g.stroke(); } }
    else { blob(g, 0, 0, 12, 0, 0.15, 5, 0); g.fill(); }
  }
  g.restore();
}

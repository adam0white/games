// Drawing for Body Defence, on a 2D canvas, in world units (360 x 600) through a view { s, ox, oy }.
// Everything is drawn in code. Rules and visuals agree: a pathogen's size is its health (sim.foeRadius), a drop shrinks
// as it fades, a pool's ring is its reach, the lining's colour is the tissue's health, the path's flow is the breath.
import { HOME, WORLD, SIGNAL, BREATH, TPS, foeRadius, zonesNow, COLLECTOR, ringOf, siteFor, rangeOf, breathAt, openLanes, helpAt, nextWave, nextByLane, RANGE, scarIn, filmsOf, filmDue, peelers, FILM, guardLeft, at, eaterForHost } from './sim.js';
import { ORDER, PLANNED } from './sites.js';

const TAU = Math.PI * 2;
export const C = {
  bg: '#3b1d2c', tissue: '#5a2a3c', tissueLit: '#6e3449', lane: '#2a1220', laneEdge: '#7a3a52',
  lumen: '#1d3a44', villus: '#2d5560', vessel: '#5b1730', vesselLit: '#8a2444',
  host: '#e7a09a', hostCore: '#9a4a52', infected: '#a77ae0', scar: '#8a7a80',
  bac: '#8fdc6a', bacDark: '#3f7a2e', vir: '#c39bff', virDark: '#6a3fb0', fun: '#ebc35a', funDark: '#8a6a22',
  cap: '#6fd6c0', capDark: '#2c7a6a', coat: '#d8fff6', clu: '#f0a25e', cluDark: '#9a5422', coc: '#f0a25e',
  eat: '#f6ecdc', eatCore: '#c9a98a', rush: '#8fd3ff', rushCore: '#3b7fb0', mark: '#ff9ac8', markCore: '#b0457a',
  help: '#b7e58a', helpCore: '#5f9a3a',
  drop: '#ffb347', col: '#ffd45a', colCore: '#c08a1e', home: '#ffd98a', hot: '#ff6a3a', known: '#ffffff', tear: '#9be6f1',
};
// Each site's own colours: the gut is warm rose, the airway cool violet, the knee earth and scab.
const THEME = {
  gut: { bg: '#3b1d2c', tissue: '#5a2a3c', tissueLit: '#6e3449', lane: '#2a1220', laneEdge: '#7a3a52', lumen: '#1d3a44', lining: '#e48a8a' },
  airway: { bg: '#2c2238', tissue: '#463256', tissueLit: '#584068', lane: '#1c1628', laneEdge: '#6c5088', lumen: '#22394a', lining: '#d99ab8' },
  skin: { bg: '#3a2320', tissue: '#5c342c', tissueLit: '#704236', lane: '#24130f', laneEdge: '#8a5040', lumen: '#3a4650', lining: '#e2a184' },
  gum: { bg: '#3d1f27', tissue: '#63303c', tissueLit: '#7a3c49', lane: '#2a1218', laneEdge: '#8c4658', lumen: '#3c4a52', lining: '#f0a6a6' },
  eye: { bg: '#182b39', tissue: '#2c4656', tissueLit: '#3b5b69', lane: '#182733', laneEdge: '#5b899c', lumen: '#293d54', lining: '#a6d9e3' },
};
export const themeOf = id => THEME[id] ?? THEME.gut;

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
const poly = (g, pts) => { g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); };
export function mix(a, b, u) {
  const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), A = p(a), B = p(b);
  return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * Math.max(0, Math.min(1, u)))).join(',')})`;
}
// How far the flow on a path has run: the integral of the breath, so the dashes surge and stall with the pathogens.
const flowAt = s => { const sec = s.tick / TPS; return siteFor(s).rule === 'breath' ? sec - BREATH.swing * BREATH.secs / TAU * Math.cos(sec / BREATH.secs * TAU) : sec; };

// The field: the opening at the top with its gaps, tissue, the paths, the vessel at the bottom, home.
export function field(g, s, t) {
  const site = siteFor(s), th = themeOf(site.id), health = Math.max(0, s.vit / site.vit), open = openLanes(s, Math.min(s.wave, site.waves.length - 1));
  g.fillStyle = th.bg; g.fillRect(0, 0, WORLD.w, WORLD.h);
  // tissue cells in the background: soft polygons, paler as health falls
  g.globalAlpha = 0.25 + 0.35 * health;
  for (let i = 0; i < 70; i++) {
    const x = (i * 97) % 360, y = 70 + ((i * 53) % 500), r = 16 + (i % 5) * 3;
    g.fillStyle = i % 3 ? th.tissue : th.tissueLit; blob(g, x, y, r, 0, 0.12, 3, i); g.fill();
  }
  g.globalAlpha = 1;
  g.fillStyle = th.lumen; g.fillRect(0, 0, WORLD.w, 46);
  const lining = mix('#8a8088', th.lining, health);
  if (site.id === 'airway') {
    // cilia: fine hairs that lean with the breath
    const lean = (breathAt(s) - 1) / BREATH.swing;
    g.fillStyle = lining; g.fillRect(0, 40, 360, 14);
    g.strokeStyle = lining; g.lineWidth = 2; g.lineCap = 'round';
    for (let x = 4; x < 360; x += 9) { g.beginPath(); g.moveTo(x, 42); g.quadraticCurveTo(x + 5 * lean, 32, x + 9 * lean + 2 * Math.sin(t * 2 + x), 24); g.stroke(); }
    // the breath itself: streaks in the airway that blow in or drift back
    g.strokeStyle = '#ffffff22'; g.lineWidth = 1.5;
    for (let i = 0; i < 6; i++) { const y = 6 + i * 3.2, x = ((flowAt(s) * 46 + i * 67) % 420 + 420) % 420 - 30; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 18 + 8 * lean, y); g.stroke(); }
  } else if (site.id === 'skin') {
    // a scab over the scrape, with the gaps in it
    g.fillStyle = mix('#6a5a58', '#8a4a38', health); g.fillRect(0, 30, 360, 24);
    g.fillStyle = '#00000022'; for (let x = 6; x < 360; x += 17) { g.beginPath(); g.ellipse(x, 38 + (x % 3) * 3, 6, 3, 0.3, 0, TAU); g.fill(); }
    g.fillStyle = lining; g.fillRect(0, 50, 360, 5);
  } else {
    g.fillStyle = lining;
    for (let x = 0; x < 360; x += 24) { g.beginPath(); g.ellipse(x + 12, 46, 11, 18 + 3 * Math.sin(t * 0.8 + x), 0, Math.PI, TAU); g.fill(); }
    g.fillRect(0, 44, 360, 10);
  }
  // paths: a closed gap's path stays as a faint scar
  const order = site.lanes.map((_, i) => i).sort((a, b) => open.includes(a) - open.includes(b));
  for (const i of order) {
    const lane = site.lanes[i], on = open.includes(i);
    g.lineCap = 'round'; g.lineJoin = 'round'; g.globalAlpha = on ? 1 : 0.28;
    g.strokeStyle = th.laneEdge; g.lineWidth = 30; poly(g, lane); g.stroke();
    g.strokeStyle = th.lane; g.lineWidth = 24; poly(g, lane); g.stroke();
    if (on) { g.setLineDash([3, 12]); g.lineDashOffset = -(t ? flowAt(s) : 0) * 14; g.strokeStyle = site.rule === 'breath' ? `rgba(255,255,255,${0.07 + 0.09 * Math.max(0, breathAt(s) - 1) / BREATH.swing})` : '#ffffff14'; g.lineWidth = 3; poly(g, lane); g.stroke(); g.setLineDash([]); }
    g.globalAlpha = 1;
  }
  for (const [i, lane] of site.lanes.entries()) {
    const [x] = lane[0];
    if (open.includes(i)) { g.fillStyle = th.lane; g.beginPath(); g.ellipse(x, 48, 15, 12, 0, 0, TAU); g.fill(); }
    else { // knitted shut: new skin and a few stitches of fibre
      g.fillStyle = mix('#8a8088', th.lining, 0.8); g.beginPath(); g.ellipse(x, 48, 17, 12, 0, 0, TAU); g.fill();
      // healed: a smooth pale patch with one faint seam (0.3.1: the crossed stitches read as XXX)
      g.fillStyle = '#f2c9b455'; g.beginPath(); g.ellipse(x, 47, 12, 7, 0, 0, TAU); g.fill();
      g.strokeStyle = '#fff5'; g.lineWidth = 1.5; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - 9, 49); g.quadraticCurveTo(x, 44, x + 9, 49); g.stroke();
    }
  }
  if (site.tear && !s.opts.noTears) {
    const { x, y, d } = site.tear, start = at(0, d - 27, s.site), end = at(1, d + 54, s.site);
    g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(...start); g.quadraticCurveTo(x + 11, y, ...end);
    g.lineWidth = 11; g.strokeStyle = C.tear + '46'; g.stroke();
    if (t) { g.setLineDash([6, 8]); g.lineDashOffset = -t * 23; }
    g.lineWidth = 3; g.strokeStyle = C.tear; g.stroke(); g.setLineDash([]);
    const [a, b] = end;
    g.beginPath(); g.moveTo(a - 12, b - 5); g.lineTo(a, b); g.lineTo(a + 3, b - 13); g.stroke();
    g.restore();
  }
  // vessel
  const vg = g.createLinearGradient(0, 572, 0, 600); vg.addColorStop(0, C.vessel); vg.addColorStop(1, C.vesselLit);
  g.fillStyle = vg; g.fillRect(0, 578, 360, 22);
  g.fillStyle = '#ffffff10'; for (let x = (t * 30) % 40 - 40; x < 360; x += 40) { g.beginPath(); g.ellipse(x, 590, 8, 4, 0, 0, TAU); g.fill(); }
  if (guardLeft(s)) { g.fillStyle = '#8de7dc'; g.fillRect(0, 576, WORLD.w, 3); }
  // home
  // home: still and solid, so it is never taken for a spot to tap (0.3.1: it used to pulse inside a dashed ring)
  g.fillStyle = '#ffd98a1c'; g.beginPath(); g.arc(HOME.x, HOME.y, HOME.r + 3, 0, TAU); g.fill();
  g.strokeStyle = C.home + '88'; g.lineWidth = 1.5; g.beginPath(); g.arc(HOME.x, HOME.y, HOME.r, 0, TAU); g.stroke();
}

// Between waves, each gap shows what will come out of it: small pictures and a count.
// 0.3.2: `low` is where a card over the top of the field ends (world units): the preview is drawn below it. `warn`
// is a kind the board has no answer for: its picture is ringed.
// 0.3.3: `then` = { label, list: [{ k, n }] }: the kinds the wave after the next one adds, in a smaller plate set where
// it covers no gap plate and no spot.
// The film (gum): each patch as it stands. Standing: a pale, slimy sheet with a soft edge. Being peeled: it thins as
// the eater's seconds run. Forming: a faint dotted outline that fills. Peeled and kept away: only a dotted trace.
export function films(g, s, t) {
  const fs = filmsOf(s); if (!fs.length || !s.films) return;
  for (let i = 0; i < fs.length; i++) {
    const f = fs[i], m = s.films[i], by = peelers(s, i), due = filmDue(s, i);
    if (!m.up && !due) continue;
    const peel = m.up && by.length ? Math.min(1, m.t / FILM.peel[Math.max(...by.map(n => s.pools[n].lv))]) : 0, grow = !m.up && !by.length ? Math.min(1, m.t / FILM.grow) : 0;
    g.save();
    if (m.up) {
      g.globalAlpha = 0.5 * (1 - 0.7 * peel); g.fillStyle = '#e8e2b8'; blob(g, f.x, f.y, f.r, t * 0.3, 0.05, 7, i + 11); g.fill();
      g.globalAlpha = 0.28 * (1 - 0.7 * peel); g.fillStyle = '#fffbe0'; blob(g, f.x - f.r * 0.2, f.y - f.r * 0.2, f.r * 0.55, t * 0.2, 0.08, 5, i + 5); g.fill();
      g.globalAlpha = 0.8; g.strokeStyle = '#f4eec4'; g.lineWidth = 2; g.setLineDash(by.length ? [5, 6] : []); g.beginPath(); g.arc(f.x, f.y, f.r, 0, TAU); g.stroke();
      if (by.length) { g.setLineDash([]); g.strokeStyle = C.eat ?? '#ffffff'; g.lineWidth = 4; g.beginPath(); g.arc(f.x, f.y, f.r, -Math.PI / 2, -Math.PI / 2 + TAU * peel); g.stroke(); }
    } else {
      g.globalAlpha = by.length ? 0.25 : 0.35 + 0.3 * grow; g.strokeStyle = '#f4eec4'; g.lineWidth = 1.5; g.setLineDash([2, 6]); g.beginPath(); g.arc(f.x, f.y, f.r, 0, TAU); g.stroke();
      if (grow > 0) { g.globalAlpha = 0.3 * grow; g.fillStyle = '#e8e2b8'; g.beginPath(); g.arc(f.x, f.y, f.r * grow, 0, TAU); g.fill(); }
    }
    g.restore();
  }
}
export function coming(g, s, t, low = 0, warn = null, then = null, forecastLabel = null) {
  const next = nextWave(s); if (!next) return;
  const dy = Math.max(0, low + 8 - 54);
  const site = siteFor(s), at = site.lanes.map(() => []), plates = [];
  if (forecastLabel) {
    for (const e of nextByLane(s)) at[e.lane].push(e);
    g.fillStyle = '#fff1e6'; g.font = '700 11px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(forecastLabel, 180, 48 + dy);
  } else {
    for (const e of next) for (const l of e.lanes) at[l].push({ k: e.k, n: Math.max(1, Math.round(e.n / e.lanes.length)) });
  }
  for (const [l, list] of at.entries()) {
    if (!list.length) continue;
    const [x] = site.lanes[l][0], w = list.length * 30, x0 = Math.max(4, Math.min(356 - w, x - w / 2)), bob = 2 * Math.sin(t * 2 + l);
    g.fillStyle = '#1a0c14cc'; roundRect(g, x0 - 2, 60 + dy + bob, w + 4, 22, 9); g.fill();
    g.strokeStyle = '#ffd98a55'; g.lineWidth = 1; g.stroke();
    g.beginPath(); g.moveTo(x - 5, 60 + dy + bob); g.lineTo(x, 54 + dy + bob); g.lineTo(x + 5, 60 + dy + bob); g.fillStyle = '#1a0c14cc'; g.fill();
    for (const [i, e] of list.entries()) {
      // the fungus and the cluster are drawn wide: scaled so the picture ends before its count begins
      const sc = e.k === 'fun' || e.k === 'clu' ? 0.36 : 0.55;
      g.save(); g.translate(x0 + i * 30 + 9, 71 + dy + bob); g.scale(sc, sc); glyph(g, e.k, t); g.restore();
      if (e.k === warn) { g.strokeStyle = `rgba(255,120,70,${0.6 + 0.4 * Math.sin(t * 6)})`; g.lineWidth = 2; g.beginPath(); g.arc(x0 + i * 30 + 9, 71 + dy + bob, 8, 0, TAU); g.stroke(); }
      g.fillStyle = '#fff1e6'; g.font = '700 10px system-ui, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(String(e.n), x0 + i * 30 + 17, 72 + dy + bob);
    }
    plates.push([x0 - 2, x0 + w + 2]);
  }
  if (!then?.list.length) return;
  g.font = '700 10px system-ui, sans-serif';
  const lw = g.measureText(then.label).width + 8, w = lw + then.list.length * 30, hits = (cx, y) => plates.some(([a, b]) => y < 84 && cx - w / 2 < b + 4 && cx + w / 2 > a - 4) || site.niches.some(([nx, ny]) => Math.abs(nx - cx) < w / 2 + 22 && Math.abs(ny - (y + dy + 11)) < 33);
  const [cx, y] = [[180, 60], [262, 60], [98, 60], [180, 86], [262, 86], [98, 86], [180, 112]].find(([a, b]) => a - w / 2 >= 4 && a + w / 2 <= 356 && !hits(a, b)) ?? [180, 112];
  const x0 = cx - w / 2;
  g.fillStyle = '#1a0c14cc'; roundRect(g, x0 - 2, y + dy, w + 4, 22, 9); g.fill(); g.strokeStyle = '#ffd98a33'; g.lineWidth = 1; g.setLineDash([3, 3]); g.stroke(); g.setLineDash([]);
  g.fillStyle = '#ffd98a'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(then.label, x0 + 4, y + dy + 12);
  for (const [i, e] of then.list.entries()) {
    const sc = e.k === 'fun' || e.k === 'clu' ? 0.36 : 0.55;
    g.save(); g.translate(x0 + lw + i * 30 + 9, y + dy + 11); g.scale(sc, sc); glyph(g, e.k, t); g.restore();
    g.fillStyle = '#fff1e6'; g.fillText(String(e.n), x0 + lw + i * 30 + 17, y + dy + 12);
  }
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
    // Link a taken cell to its assigned Eater or an awake Eater that could go next. Red counts down without one.
    const left = scarIn(s, h);
    if (left !== null) {
      const eater = eaterForHost(s, i);
      if (eater) {
        g.strokeStyle = C.eat; g.lineWidth = 2;
        g.setLineDash(eater.state === 'assigned' ? [] : [4, 4]);
        g.beginPath(); g.moveTo(eater.x, eater.y); g.lineTo(h.x, h.y); g.stroke();
        g.beginPath(); g.arc(h.x, h.y, r + 5, 0, TAU); g.stroke(); g.setLineDash([]);
      }
      const label = String(Math.ceil(left)), by = h.y - r - 12;
      g.font = '700 11px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = eater ? '#1a0c14dd' : '#7a1420ee'; roundRect(g, h.x - 12, by - 8, 24, 16, 8); g.fill();
      g.fillStyle = eater ? '#fff1e6' : '#ffd0c0'; g.fillText(label, h.x, by);
    }
  }
}

// The pools and the empty spots. `ghost` previews a pool before it is paid for: { n, kind, lv }. `heat` previews a
// signal at spot n: the ring it would light and the tissue cells it would burn.
export function niches(g, s, t, sel, pulse, ghost = null, heat = null) {
  const site = siteFor(s);
  // helpers first: a soft line to every pool a helper speeds
  for (const h of s.pools) if (h && h.kind === 'help') for (const [n, p] of s.pools.entries()) if (p && p !== h && helpAt(s, n) > 1 && Math.hypot(p.x - h.x, p.y - h.y) <= rangeOf(h)) {
    g.strokeStyle = C.help + '66'; g.lineWidth = 2; g.setLineDash([2, 5]); g.lineDashOffset = -t * 10; g.beginPath(); g.moveTo(h.x, h.y); g.lineTo(p.x, p.y); g.stroke(); g.setLineDash([]);
  }
  for (const [n, [x, y]] of site.niches.entries()) {
    const p = s.pools[n];
    if (!p) {
      // pulse: true (every empty spot), or the number of the one spot to tap now; that one beats, the rest stay quiet
      const one = pulse === n, glow = pulse === true || one ? 0.5 + 0.5 * Math.sin(t * (one ? 5 : 3) + n) : 0.3;
      if (one) { g.strokeStyle = `rgba(255,236,170,${0.25 + 0.5 * glow})`; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 24 + 5 * glow, 0, TAU); g.stroke(); }
      g.strokeStyle = `rgba(255,217,138,${0.35 + 0.4 * glow})`; g.lineWidth = 2.5; g.setLineDash([5, 5]); g.lineDashOffset = t * 6;
      g.beginPath(); g.arc(x, y, 18, 0, TAU); g.stroke(); g.setLineDash([]);
      g.fillStyle = `rgba(255,217,138,${0.06 + 0.1 * glow})`; g.fill();
    } else {
      const hot = p.hot > s.tick, col = C[p.kind], b = p.lv >= 2 && p.br === 'b';
      // Reach rings: the chosen pool's bright; the others faint, and only while some spot is chosen.
      if (sel !== null) {
        g.strokeStyle = sel === n ? (hot ? '#ff8a5aee' : col + 'dd') : col + '33'; g.lineWidth = sel === n ? 2 + p.lv : 1.2; g.setLineDash([6, 6]);
        g.beginPath(); g.arc(x, y, rangeOf(p), 0, TAU); g.stroke(); g.setLineDash([]);
      }
      g.fillStyle = col + '30'; blob(g, x, y, 19 + 3 * p.lv, t, 0.05, 4, n); g.fill();
      g.strokeStyle = col + 'aa'; g.lineWidth = 2; g.stroke();
      // size pips; the second way to grow shows as a diamond
      for (let k = 0; k < p.lv; k++) { const px = x - 6 + k * 12, py = y + 25 + 3 * p.lv; g.fillStyle = col; g.beginPath(); if (b && k === 1) { g.moveTo(px, py - 4.5); g.lineTo(px + 4.5, py); g.lineTo(px, py + 4.5); g.lineTo(px - 4.5, py); } else g.arc(px, py, 3, 0, TAU); g.fill(); }
      if (p.kind === 'mark') { g.fillStyle = C.mark; blob(g, x, y, b ? 11 : 9, t, 0.1, 3, n); g.fill(); g.fillStyle = C.markCore; g.beginPath(); g.arc(x, y, 3.5, 0, TAU); g.fill(); if (b) { g.strokeStyle = C.mark + '88'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, 15 + 1.5 * Math.sin(t * 3), 0, TAU); g.stroke(); } }
      if (p.kind === 'help') helperCell(g, x, y, 10 + p.lv * 1.5, t);
      if (helpAt(s, n) > 1) { g.strokeStyle = C.help; g.lineWidth = 2; g.beginPath(); g.moveTo(x + 15, y - 21); g.lineTo(x + 23, y - 21); g.moveTo(x + 19, y - 25); g.lineTo(x + 19, y - 17); g.stroke(); }
    }
    if (sel === n) { g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 24 + 2 * Math.sin(t * 5), 0, TAU); g.stroke(); }
  }
  if (ghost) {
    const [x, y] = site.niches[ghost.n], r = rangeOf(ghost), col = C[ghost.kind];
    g.fillStyle = col + '1c'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    g.strokeStyle = col; g.lineWidth = 2.5; g.setLineDash([8, 6]); g.lineDashOffset = -t * 12; g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke(); g.setLineDash([]);
    // the stretch of path the ring covers, lit
    g.save(); g.beginPath(); g.arc(x, y, r, 0, TAU); g.clip(); g.strokeStyle = col + '55'; g.lineWidth = 22; g.lineCap = 'round'; g.lineJoin = 'round';
    for (const i of openLanes(s, Math.min(s.wave, site.waves.length - 1))) { poly(g, site.lanes[i]); g.stroke(); } g.restore();
    if (ghost.kind === 'help') for (const p of s.pools) if (p && p.kind !== 'help' && Math.hypot(p.x - x, p.y - y) <= r) { g.strokeStyle = C.help; g.lineWidth = 2.5; g.beginPath(); g.arc(p.x, p.y, 27, 0, TAU); g.stroke(); }
  }
  if (heat !== null && s.pools[heat]) {
    const { x, y } = s.pools[heat];
    g.strokeStyle = `rgba(255,106,58,${0.55 + 0.25 * Math.sin(t * 5)})`; g.lineWidth = 2; g.setLineDash([3, 5]); g.beginPath(); g.arc(x, y, SIGNAL.r, 0, TAU); g.stroke(); g.setLineDash([]);
    for (const h of s.hosts) if (h.inf !== 3 && Math.hypot(h.x - x, h.y - y) <= SIGNAL.r) { g.strokeStyle = `rgba(255,70,50,${0.5 + 0.4 * Math.sin(t * 7)})`; g.lineWidth = 2.5; g.beginPath(); g.arc(h.x, h.y, 19, 0, TAU); g.stroke(); }
    for (const p of s.pools) if (p && Math.hypot(p.x - x, p.y - y) <= SIGNAL.r) { g.strokeStyle = '#ffb38a'; g.lineWidth = 1.5; g.beginPath(); g.arc(p.x, p.y, 27, 0, TAU); g.stroke(); }
  }
}
function helperCell(g, x, y, r, t) {
  g.strokeStyle = C.help; g.lineWidth = 2.5; g.lineCap = 'round';
  for (let k = 0; k < 6; k++) { const a = k / 6 * TAU + 0.3 * Math.sin(t * 1.5 + k); g.beginPath(); g.moveTo(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8); g.lineTo(x + Math.cos(a) * r * 1.5, y + Math.sin(a) * r * 1.5); g.stroke(); }
  g.fillStyle = C.help; blob(g, x, y, r, t, 0.06, 6, 1); g.fill();
  g.fillStyle = C.helpCore; g.beginPath(); g.arc(x, y, r * 0.4, 0, TAU); g.fill();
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
  // nets left by rushers: a small web that fades
  for (const q of s.nets ?? []) {
    const u = Math.max(0, (q.until - s.tick) / 60);
    g.strokeStyle = `rgba(143,211,255,${0.5 * u})`; g.lineWidth = 1;
    for (let k = 0; k < 4; k++) { const a = k / 4 * Math.PI; g.beginPath(); g.moveTo(q.x - Math.cos(a) * 22, q.y - Math.sin(a) * 22); g.lineTo(q.x + Math.cos(a) * 22, q.y + Math.sin(a) * 22); g.stroke(); }
    for (const r of [9, 16, 22]) { g.beginPath(); g.arc(q.x, q.y, r, 0, TAU); g.stroke(); }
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

// One pathogen, drawn at the origin with radius r.
function body(g, k, r, t, id, known, coat) {
  if (k === 'bac' || k === 'cap') {
    const main = k === 'bac' ? C.bac : C.cap, dark = k === 'bac' ? C.bacDark : C.capDark;
    g.strokeStyle = dark; g.lineWidth = 1; g.beginPath(); g.moveTo(-r * 1.5, 0); for (let i = 0; i < 6; i++) g.lineTo(-r * 1.5 - i * 2, Math.sin(t * 10 + i) * 2); g.stroke();
    if (coat) { // the slick coat: a pale glossy shell with a moving shine
      g.fillStyle = C.coat + '55'; roundRect(g, -r * 1.75, -r * 0.95, r * 3.5, r * 1.9, r * 0.95); g.fill();
      g.strokeStyle = C.coat; g.lineWidth = 1.6; g.stroke();
      g.strokeStyle = '#ffffffcc'; g.lineWidth = 1.4; g.beginPath(); const a = t * 2 + id; g.arc(0, 0, r * 1.2, a, a + 0.9); g.stroke();
    }
    g.fillStyle = main; roundRect(g, -r * 1.4, -r * 0.6, r * 2.8, r * 1.2, r * 0.6); g.fill();
    g.strokeStyle = known ? C.known : dark; g.lineWidth = known ? 2 : 1; g.stroke();
  } else if (k === 'vir') {
    g.strokeStyle = C.virDark; g.lineWidth = 1.2;
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; g.beginPath(); g.moveTo(Math.cos(a) * r, Math.sin(a) * r); g.lineTo(Math.cos(a) * r * 1.6, Math.sin(a) * r * 1.6); g.stroke(); }
    g.fillStyle = C.vir; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
    if (known) { g.strokeStyle = C.known; g.lineWidth = 1.5; g.stroke(); }
  } else if (k === 'clu') {
    // a clump of small round ones, like a bunch of grapes
    const pts = [[0, 0], [0.62, 0.1], [-0.6, 0.18], [0.2, 0.62], [-0.3, -0.58], [0.45, -0.5], [-0.42, 0.66]];
    for (const [i, [px, py]] of pts.entries()) {
      const wob = 0.05 * Math.sin(t * 3 + i + id);
      g.fillStyle = i % 2 ? C.clu : mix(C.clu, '#ffffff', 0.18); g.beginPath(); g.arc((px + wob) * r, (py - wob) * r, r * 0.44, 0, TAU); g.fill();
      g.strokeStyle = known ? C.known : C.cluDark; g.lineWidth = known ? 1.4 : 0.8; g.stroke();
    }
  } else if (k === 'coc') {
    g.fillStyle = C.coc; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); g.strokeStyle = known ? C.known : C.cluDark; g.lineWidth = 1; g.stroke();
    g.fillStyle = '#fff5'; g.beginPath(); g.arc(-r * 0.3, -r * 0.3, r * 0.3, 0, TAU); g.fill();
  } else {
    g.fillStyle = C.fun;
    for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + 0.2 * Math.sin(t + i); g.beginPath(); g.ellipse(Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8, r * 0.45, r * 0.3, a, 0, TAU); g.fill(); }
    blob(g, 0, 0, r * 0.8, t, 0.1, 5, id); g.fill(); g.strokeStyle = known ? C.known : C.funDark; g.lineWidth = known ? 2.5 : 1.5; g.stroke();
  }
}
// A pathogen as a picture for the preview and the cards (about 40 units wide).
function glyph(g, k, t) { body(g, k, { bac: 9, cap: 9, vir: 8, fun: 17, clu: 15, coc: 8 }[k] ?? 9, t, 1, false, k === 'cap'); }

export function foes(g, s, t) {
  const site = siteFor(s);
  // before the first wave something already waits at the gap it will use, so the threat is seen before it is named
  if (s.wave === 0) { const first = site.waves[0][0], lane = first[2] === 'a' ? 0 : first[2], k = Math.sin(t * 2); s = { ...s, foes: [{ k: first[0], x: site.lanes[lane][0][0] + 3 * k, y: 40 + 4 * Math.sin(t * 1.3), d: t * 8, hp: 1, max: 1, tag: 0, id: 1 }, ...s.foes] }; }
  for (const f of s.foes) {
    const r = foeRadius(f), known = (s.mem[f.k === 'coc' ? 'clu' : f.k] ?? 0) > 0;
    g.save(); g.translate(f.x, f.y);
    if (f.k === 'bac' || f.k === 'cap') g.rotate(Math.atan2(1, 0.3 * Math.sin(f.d * 0.05)) + 0.3 * Math.sin(t * 3 + f.id));
    else if (f.k === 'vir') g.rotate(t * 2 + f.id);
    body(g, f.k, r, t, f.id, known, !!f.coat);
    g.restore();
    if (f.tag > s.tick) { g.fillStyle = C.mark; for (let k = 0; k < 3; k++) { const a = k / 3 * TAU + t; g.beginPath(); g.arc(f.x + Math.cos(a) * r, f.y + Math.sin(a) * r, 1.8, 0, TAU); g.fill(); } }
  }
}
function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

export function cells(g, s, t) {
  for (const c of s.cells) {
    if (c.kind === 'eat') {
      const p = s.pools[c.n], glut = p && p.lv >= 2 && p.br === 'b', r = (glut ? 15 : 11) + (c.hold ? 3 : 0);
      g.fillStyle = C.eat; blob(g, c.x, c.y, r, t, 0.14, 5, c.id); g.fill();
      if (glut) { g.strokeStyle = C.eatCore; g.lineWidth = 2; g.stroke(); }
      g.fillStyle = C.eatCore; g.beginPath(); g.ellipse(c.x + 2, c.y - 1, glut ? 6 : 4, glut ? 4.5 : 3, 0.5, 0, TAU); g.fill();
    } else {
      g.fillStyle = C.rush; blob(g, c.x, c.y, 5.5, t * 1.5, 0.1, 4, c.id); g.fill();
      g.fillStyle = C.rushCore; for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(c.x - 2 + k * 2, c.y + (k % 2 ? 1 : -1), 1.3, 0, TAU); g.fill(); }
    }
  }
  for (const q of s.puffs) {
    const p = s.pools[q.n], cloud = p && p.lv >= 2 && p.br === 'b';
    if (cloud) { g.fillStyle = C.mark + '44'; g.beginPath(); g.arc(q.x, q.y, 6, 0, TAU); g.fill(); }
    g.strokeStyle = C.mark; g.lineWidth = 1.6; g.beginPath();
    g.moveTo(q.x, q.y + 3); g.lineTo(q.x, q.y); g.lineTo(q.x - 2.5, q.y - 3); g.moveTo(q.x, q.y); g.lineTo(q.x + 2.5, q.y - 3); g.stroke();
  }
}

// 0.3.2: `ring` is where the ring is drawn while it moves to the resting spot; `label` names it on the board.
export function collector(g, s, t, beat = false, ring = null, label = null) {
  const c0 = s.col, c = ring ? { ...c0, ax: ring.x, ay: ring.y } : c0;
  if (beat) { g.strokeStyle = `rgba(255,212,90,${0.35 + 0.35 * Math.sin(t * 5)})`; g.lineWidth = 3; g.beginPath(); g.arc(c.ax, c.ay, ringOf(s), 0, TAU); g.stroke(); }
  if (label) { g.font = '700 11px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; const w = g.measureText(label).width + 12, y = Math.max(96, c.ay - 16); g.fillStyle = '#1a0c14cc'; roundRect(g, c.ax - w / 2, y - 9, w, 18, 9); g.fill(); g.fillStyle = '#ffd45a'; g.fillText(label, c.ax, y); }
  // the resting spot you set: a ring as wide as the collector gathers by itself
  g.strokeStyle = '#ffd45a55'; g.lineWidth = 1.5; g.setLineDash([3, 7]); g.lineDashOffset = t * 5; g.beginPath(); g.arc(c.ax, c.ay, ringOf(s), 0, TAU); g.stroke(); g.setLineDash([]);
  g.strokeStyle = '#ffd45a99'; g.lineWidth = 2; g.beginPath(); g.moveTo(c.ax - 5, c.ay); g.lineTo(c.ax + 5, c.ay); g.moveTo(c.ax, c.ay - 5); g.lineTo(c.ax, c.ay + 5); g.stroke();
  g.strokeStyle = '#ffd45a33'; g.lineWidth = 1.5; g.setLineDash([2, 6]); g.beginPath(); g.moveTo(c.x, c.y); g.lineTo(c.ax, c.ay); g.stroke(); g.setLineDash([]);
  g.fillStyle = C.col; blob(g, c.x, c.y, 12, t, 0.09, 4, 3); g.fill();
  g.fillStyle = C.colCore; g.beginPath(); g.arc(c.x, c.y, 4, 0, TAU); g.fill();
  for (let k = 0; k < c.carry; k++) { const a = -Math.PI / 2 + (k - 1.5) * 0.7; g.fillStyle = C.drop; g.beginPath(); g.arc(c.x + Math.cos(a) * 9, c.y + Math.sin(a) * 9, 4, 0, TAU); g.fill(); }
}

// A ring around whatever a held finger is asking about.
export function inspectRing(g, x, y, r, t) {
  g.strokeStyle = '#ffffff'; g.lineWidth = 2; g.setLineDash([4, 4]); g.lineDashOffset = -t * 10; g.beginPath(); g.arc(x, y, r + 6, 0, TAU); g.stroke(); g.setLineDash([]);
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

// Small pictures for the tray, the top bar, the cards, the guide and the marks, drawn into a square canvas.
export function icon(g, kind, size, t = 0) {
  g.clearRect(0, 0, size, size); g.save(); g.translate(size / 2, size / 2); g.scale(size / 40, size / 40);
  const eater = (x, y, r) => { g.fillStyle = C.eat; blob(g, x, y, r, t, 0.14, 5, 1); g.fill(); g.fillStyle = C.eatCore; g.beginPath(); g.ellipse(x + r * 0.2, y - 1, r * 0.36, r * 0.28, 0.5, 0, TAU); g.fill(); };
  const rusher = (x, y, r = 6.5) => { g.fillStyle = C.rush; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.fillStyle = C.rushCore; g.beginPath(); g.arc(x, y, r * 0.3, 0, TAU); g.fill(); };
  const puff = (x, y) => { g.strokeStyle = C.mark; g.lineWidth = 2.5; g.beginPath(); g.moveTo(x, y + 5); g.lineTo(x, y); g.lineTo(x - 3, y - 4); g.moveTo(x, y); g.lineTo(x + 3, y - 4); g.stroke(); };
  const star = (r, col) => { g.fillStyle = col; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i / 10 * TAU, rr = i % 2 ? r * 0.45 : r; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } g.closePath(); g.fill(); };
  switch (kind) {
    case 'eat': case 'eat_0': eater(0, 0, 14); break;
    case 'eat_a': eater(-7, 2, 10); eater(8, -2, 10); break;
    case 'eat_b': eater(0, 0, 16); g.strokeStyle = C.eatCore; g.lineWidth = 2.5; g.beginPath(); g.arc(0, 3, 8, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke(); break;
    case 'rush': case 'rush_0': for (const [x, y] of [[-8, 5], [0, -6], [8, 5]]) rusher(x, y); break;
    case 'rush_a': for (const [x, y] of [[-11, -7], [0, -9], [11, -7], [-11, 7], [0, 9], [11, 7]]) rusher(x, y, 5); break;
    case 'rush_b': g.strokeStyle = C.rush + 'aa'; g.lineWidth = 1.2; for (const r of [7, 13, 18]) { g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); } for (let k = 0; k < 4; k++) { const a = k / 4 * Math.PI; g.beginPath(); g.moveTo(-Math.cos(a) * 18, -Math.sin(a) * 18); g.lineTo(Math.cos(a) * 18, Math.sin(a) * 18); g.stroke(); } rusher(0, 0, 5.5); break;
    case 'mark': case 'mark_0': g.fillStyle = C.mark; blob(g, -4, 4, 10, t, 0.1, 3, 2); g.fill(); puff(9, -8); puff(13, 3); break;
    case 'mark_a': g.fillStyle = C.mark; blob(g, -7, 5, 8, t, 0.1, 3, 2); g.fill(); puff(3, -9); puff(10, -2); puff(14, 8); break;
    case 'mark_b': g.fillStyle = C.mark + '55'; for (const [x, y, r] of [[4, -4, 10], [-6, -2, 8], [10, 4, 7], [-1, 6, 8]]) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); } puff(2, 0); break;
    case 'help': case 'help_0': case 'help_a': helperCell(g, 0, 0, 10, t); break;
    case 'grow': g.strokeStyle = C.home; g.lineWidth = 2.5; g.setLineDash([4, 4]); g.beginPath(); g.arc(0, 0, 15, 0, TAU); g.stroke(); g.setLineDash([]); g.beginPath(); g.moveTo(0, -7); g.lineTo(0, 7); g.moveTo(-7, 0); g.lineTo(7, 0); g.stroke(); break;
    case 'signal': for (let k = 0; k < 3; k++) { g.strokeStyle = `rgba(255,120,70,${1 - k * 0.3})`; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 5 + k * 6, 0, TAU); g.stroke(); } g.fillStyle = C.hot; g.beginPath(); g.arc(0, 0, 4, 0, TAU); g.fill(); break;
    case 'protein': g.fillStyle = C.drop; g.beginPath(); g.arc(0, 0, 11, 0, TAU); g.fill(); g.fillStyle = '#fff6'; g.beginPath(); g.arc(-4, -4, 4, 0, TAU); g.fill(); break;
    case 'tissue': g.fillStyle = C.host; blob(g, 0, 0, 13, 0, 0.06, 6, 0); g.fill(); g.fillStyle = C.hostCore; g.beginPath(); g.arc(0, 0, 4.5, 0, TAU); g.fill(); break;
    case 'col': g.fillStyle = C.col; blob(g, 0, 2, 12, t, 0.09, 4, 3); g.fill(); g.fillStyle = C.colCore; g.beginPath(); g.arc(0, 2, 4, 0, TAU); g.fill(); for (const x of [-7, 0, 7]) { g.fillStyle = C.drop; g.beginPath(); g.arc(x, -9 + Math.abs(x) * 0.4, 3.5, 0, TAU); g.fill(); } break;
    case 'memory': body(g, 'bac', 8, t, 1, true, false); g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.setLineDash([2, 3]); g.beginPath(); g.arc(0, 0, 16, 0, TAU); g.stroke(); g.setLineDash([]); break;
    case 'breath': g.strokeStyle = '#cfe6ff'; g.lineWidth = 2.5; g.lineCap = 'round'; for (const [y, w] of [[-8, 12], [0, 16], [8, 10]]) { g.beginPath(); g.moveTo(-w, y); g.quadraticCurveTo(0, y - 5, w, y); g.stroke(); } g.beginPath(); g.moveTo(12, -3); g.lineTo(16, 0); g.lineTo(12, 3); g.stroke(); break;
    case 'knit': g.fillStyle = '#8a4a38'; roundRect(g, -16, -9, 32, 18, 7); g.fill(); g.fillStyle = '#f2c9b477'; g.beginPath(); g.ellipse(0, -1, 11, 5.5, 0, 0, TAU); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.lineCap = 'round'; g.beginPath(); g.moveTo(-9, 2); g.quadraticCurveTo(0, -4, 9, 2); g.stroke(); break;
    case 'film': g.fillStyle = '#e8e2b8aa'; blob(g, 0, 0, 15, t * 0.3, 0.08, 6, 2); g.fill(); g.strokeStyle = '#f4eec4'; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 15, 0, TAU); g.stroke(); body(g, 'bac', 6, t, 1, true, false); break;
    case 'tear': g.fillStyle = C.tear; g.beginPath(); g.moveTo(0, -16); g.bezierCurveTo(-6, -7, -12, -2, -12, 5); g.bezierCurveTo(-12, 20, 12, 20, 12, 5); g.bezierCurveTo(12, -2, 6, -7, 0, -16); g.fill(); g.strokeStyle = '#fff9'; g.lineWidth = 2; g.beginPath(); g.arc(-2, 4, 5, Math.PI, 1.4 * Math.PI); g.stroke(); break;
    case 'branch': g.strokeStyle = C.home; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, 14); g.lineTo(0, 0); g.lineTo(-10, -12); g.moveTo(0, 0); g.lineTo(10, -12); g.stroke(); g.fillStyle = C.home; g.beginPath(); g.arc(-10, -12, 3.5, 0, TAU); g.fill(); g.beginPath(); g.moveTo(10, -17); g.lineTo(15, -12); g.lineTo(10, -7); g.lineTo(5, -12); g.fill(); break;
    case 'bac': case 'vir': case 'fun': case 'cap': case 'clu': case 'coc': glyph(g, kind, t); break;
    case 'cap_bare': body(g, 'cap', 9, t, 1, false, false); break;
    // marks: a filled star when earned, an outline when not
    case 'mark_on': star(15, '#ffd45a'); break;
    case 'mark_off': g.strokeStyle = '#ffd98a66'; g.lineWidth = 2; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i / 10 * TAU, rr = i % 2 ? 6.5 : 14; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } g.closePath(); g.stroke(); break;
    case 'wild_on': case 'wild_off':
      g.beginPath(); g.moveTo(0, -15); g.lineTo(11, 0); g.lineTo(0, 15); g.lineTo(-11, 0); g.closePath();
      if (kind === 'wild_on') { g.fillStyle = '#91e2d6'; g.fill(); }
      else { g.strokeStyle = '#91e2d6'; g.lineWidth = 2; g.stroke(); }
      break;
    case 'lock': g.strokeStyle = '#ffd98a'; g.lineWidth = 3; g.beginPath(); g.arc(0, -4, 7, Math.PI, 0); g.stroke(); g.fillStyle = '#ffd98a'; roundRect(g, -10, -4, 20, 16, 3); g.fill(); break;
    case 'quick': for (const [x, y] of [[-9, 6], [1, -5], [10, 6]]) rusher(x, y, 5); g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(-15, -11); g.lineTo(-5, -11); g.moveTo(-13, -5); g.lineTo(-7, -5); g.stroke(); break;
    case 'patient': eater(0, 1, 13); g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(11, -11, 5, 0, TAU); g.moveTo(11, -14); g.lineTo(11, -11); g.lineTo(13, -10); g.stroke(); break;
    case 'keen': g.fillStyle = C.mark; blob(g, -5, 4, 9, t, 0.1, 3, 2); g.fill(); puff(8, -6); g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); g.arc(8, -5, 8, 0, TAU); g.stroke(); break;
    case 'cool': g.strokeStyle = '#9fdcff'; g.lineWidth = 2.5; g.lineCap = 'round'; for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI; g.beginPath(); g.moveTo(-Math.cos(a) * 13, -Math.sin(a) * 13); g.lineTo(Math.cos(a) * 13, Math.sin(a) * 13); g.stroke(); } break;
    case 'deep': g.fillStyle = C.col; blob(g, 0, 4, 11, t, 0.09, 4, 3); g.fill(); for (const [x, y] of [[-9, -7], [-3, -11], [3, -11], [9, -7]]) { g.fillStyle = C.drop; g.beginPath(); g.arc(x, y, 3.2, 0, TAU); g.fill(); } break;
  }
  g.restore();
}

// The map: one small body with the places on it. w x h in CSS pixels; `state` = { sites: { id: { open, held, marks } },
// sel, supply: { id: n } }. The figure is drawn in a 200 x 300 box.
export const BODY_AT = { eye: [124, 42], gum: [100, 62], tonsil: [100, 78], airway: [100, 112], gut: [100, 168], skin: [80, 246], node: [124, 132] };
export function bodyMap(g, w, h, t, state) {
  g.clearRect(0, 0, w, h);
  const k = Math.min(w / 200, h / 300); g.save(); g.translate((w - 200 * k) / 2, (h - 300 * k) / 2); g.scale(k, k);
  // the figure: head, body, arms, legs, as soft rounded shapes
  g.fillStyle = '#5a2a3c'; g.strokeStyle = '#ffd98a55'; g.lineWidth = 2;
  const part = draw => { g.beginPath(); draw(); g.fill(); g.stroke(); };
  part(() => roundRect(g, 38, 96, 22, 92, 11));   // arms
  part(() => roundRect(g, 140, 96, 22, 92, 11));
  part(() => roundRect(g, 68, 196, 28, 98, 13));  // legs
  part(() => roundRect(g, 104, 196, 28, 98, 13));
  part(() => roundRect(g, 60, 88, 80, 122, 26));  // body
  part(() => g.arc(100, 50, 34, 0, TAU));         // head
  g.fillStyle = '#3b1d2c'; g.beginPath(); g.arc(88, 44, 3, 0, TAU); g.arc(112, 44, 3, 0, TAU); g.fill();
  g.strokeStyle = '#3b1d2c'; g.lineWidth = 2; g.beginPath(); g.arc(100, 56, 9, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
  // hair: two small bunches
  g.fillStyle = '#3b1d2c'; g.beginPath(); g.arc(70, 26, 9, 0, TAU); g.arc(130, 26, 9, 0, TAU); g.fill();
  // the supply line between the built places
  g.strokeStyle = '#ffb34799'; g.lineWidth = 3; g.setLineDash([2, 6]); g.lineDashOffset = -t * 8; g.lineCap = 'round';
  g.beginPath(); ORDER.forEach((id, i) => { const [x, y] = BODY_AT[id]; i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); g.setLineDash([]);
  // the rung above: one lymph node, locked
  { const [x, y] = BODY_AT.node; g.fillStyle = '#2b1422'; g.strokeStyle = '#ffd98a88'; g.setLineDash([3, 3]); g.lineWidth = 1.5; g.beginPath(); g.ellipse(x, y, 9, 6, 0.5, 0, TAU); g.fill(); g.stroke(); g.setLineDash([]); }
  for (const id of PLANNED) { const [x, y] = BODY_AT[id]; g.fillStyle = '#2b1422'; g.strokeStyle = '#ffd98a55'; g.lineWidth = 1.5; g.setLineDash([2, 3]); g.beginPath(); g.arc(x, y, 5, 0, TAU); g.fill(); g.stroke(); g.setLineDash([]); }
  for (const id of ORDER) {
    const [x, y] = BODY_AT[id], st = state.sites[id], th = themeOf(id), sel = state.sel === id;
    if (sel) { g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.beginPath(); g.arc(x, y, 17 + 1.5 * Math.sin(t * 4), 0, TAU); g.stroke(); }
    g.fillStyle = st.open ? th.lining : '#4a3a42'; g.beginPath(); g.arc(x, y, 12, 0, TAU); g.fill();
    g.strokeStyle = st.held ? '#ffd45a' : '#ffd98a66'; g.lineWidth = st.held ? 3 : 1.5; g.stroke();
    // 0.4.0: a held place is drawn recovering. One mark: a sore spot. Two: it has shrunk. Three: healed, with a slow glow.
    if (st.held && st.marks < 3) { g.fillStyle = '#7a1f2fcc'; g.beginPath(); g.arc(x + 3, y - 2, st.marks < 2 ? 6 : 3, 0, TAU); g.fill(); }
    if (st.held && st.marks >= 3) { g.strokeStyle = `rgba(255,212,90,${0.25 + 0.2 * Math.sin(t * 2)})`; g.lineWidth = 4; g.beginPath(); g.arc(x, y, 15, 0, TAU); g.stroke(); g.fillStyle = '#fff6'; g.beginPath(); g.arc(x - 4, y - 4, 3, 0, TAU); g.fill(); }
    if (!st.open) { g.save(); g.translate(x, y); g.scale(0.4, 0.4); g.strokeStyle = '#ffd98a'; g.lineWidth = 3; g.beginPath(); g.arc(0, -4, 7, Math.PI, 0); g.stroke(); g.fillStyle = '#ffd98a'; roundRect(g, -10, -4, 20, 16, 3); g.fill(); g.restore(); }
    for (let m = 0; m < 3; m++) { g.fillStyle = m < st.marks ? '#ffd45a' : '#00000055'; g.beginPath(); g.arc(x - 8 + m * 8, y + 19, 3, 0, TAU); g.fill(); }
    const n = state.supply?.[id] ?? 0;
    for (let i = 0; i < n; i++) { g.fillStyle = C.drop; g.beginPath(); g.arc(x + 20 + i * 7, y - 8, 3, 0, TAU); g.fill(); }
  }
  g.restore();
}
export { RANGE };

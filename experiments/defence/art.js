// Drawing for Body Defense, on a 2D canvas, in world units (360 x 600) through a view { s, ox, oy }.
// Everything is drawn in code. Rules and visuals agree: a pathogen's size is its health (sim.foeRadius), a drop shrinks
// as it fades, a pool's ring is its reach, the lining's colour is the tissue's health, the path's flow is the breath.
import { HOME, WORLD, SIGNAL, BREATH, TPS, foeRadius, zonesNow, COLLECTOR, ringOf, siteFor, rangeOf, breathAt, openLanes, helpAt, nextWave, nextByLane, RANGE, scarIn, filmsOf, filmDue, peelers, FILM, GUARD, guardLeft, at, eaterForHost } from './sim.js';
import { ORDER, SITES } from './sites.js';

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
const TISSUE = { cells: 66, innerCells: 26, motes: 14, drift: 4, glint: '#ffe5cb', shade: '#170f20' };
const SHIELD = { line: '#acfff0', glow: '#58cbbc', y: 574, width: 38, timer: 11, fade: 0.9, block: 1.2 };
const FEEDBACK = { sparks: 32, wave: 1.65, end: 1.6, win: '#ffe3a5', loss: '#ffb5a6' };
const MAP = { w: 200, h: 300, organ: 19, figure: '#934e68', face: '#e3a594', hair: '#2e1a2f', seam: '#f1b4a9', route: '#dfb386', held: '#ffd98a', next: '#aff4d9' };
const STORY = { w: 360, h: 160, dark: '#20182b', light: '#ffe3a5', dusk: '#598a9a', fruit: '#9572c2', leaf: '#98c487' };
const CLUSTER = [[0, 0], [0.62, 0.1], [-0.6, 0.18], [0.2, 0.62], [-0.3, -0.58], [0.45, -0.5], [-0.42, 0.66]];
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
const circle = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, TAU); };
const oval = (g, x, y, a, b, angle = 0) => { g.beginPath(); g.ellipse(x, y, a, b, angle, 0, TAU); };
export function mix(a, b, u) {
  const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), A = p(a), B = p(b);
  return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * Math.max(0, Math.min(1, u)))).join(',')})`;
}
// How far the flow on a path has run: the integral of the breath, so the dashes surge and stall with the pathogens.
const flowAt = s => { const sec = s.tick / TPS; return siteFor(s).rule === 'breath' ? sec - BREATH.swing * BREATH.secs / TAU * Math.cos(sec / BREATH.secs * TAU) : sec; };

// Static canvas layers use logical pixels. One small bitmap per palette avoids rebuilding the membranes each frame.
const tissueLayers = new Map(), mapLayers = new Map();
function layer(g, cache, id, w, h, paint) {
  let image = cache.get(id);
  if (!image) {
    const canvas = g.canvas?.ownerDocument?.createElement('canvas');
    if (!canvas) { paint(g); return; }
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) { paint(g); return; }
    paint(ctx);
    image = canvas;
    cache.set(id, image);
  }
  g.drawImage(image, 0, 0);
}

function tissue(g, th) {
  g.fillStyle = th.bg; g.fillRect(0, 0, WORLD.w, WORLD.h);
  const light = g.createRadialGradient(120, 158, 24, 166, 254, 410);
  light.addColorStop(0, th.tissueLit); light.addColorStop(1, th.bg);
  g.fillStyle = light; g.fillRect(0, 0, WORLD.w, WORLD.h);
  for (let i = 0; i < TISSUE.cells; i++) {
    const x = (i * 97) % 386 - 13, y = 67 + (i * 53) % 524, r = 12 + (i % 5) * 4;
    oval(g, x, y, r, r * 0.62, Math.sin(i) * 2);
    g.fillStyle = (i % 3 ? th.tissue : th.tissueLit) + 'cf'; g.fill();
    g.strokeStyle = th.lining + '25'; g.lineWidth = 1; g.stroke();
    if (i < TISSUE.innerCells) {
      oval(g, x - 2, y - 1, r * 0.33, r * 0.2, Math.sin(i));
      g.fillStyle = th.lining + '25'; g.fill();
    }
  }
}

// The field: the opening at the top with its gaps, tissue, the paths, the vessel at the bottom, home.
export function field(g, s, t) {
  const site = siteFor(s), th = themeOf(site.id), health = Math.max(0, s.vit / site.vit), open = openLanes(s, Math.min(s.wave, site.waves.length - 1));
  layer(g, tissueLayers, site.id, WORLD.w, WORLD.h, ctx => tissue(ctx, th));
  g.globalAlpha = (1 - Math.min(1, health)) * 0.58;
  g.fillStyle = TISSUE.shade; g.fillRect(0, 47, WORLD.w, 531);
  g.globalAlpha = 0.28 + 0.12 * health;
  g.fillStyle = TISSUE.glint; g.beginPath();
  for (let i = 0; i < TISSUE.motes; i++) {
    const x = (i * 73 + 16) % WORLD.w + (t ? Math.sin(t * 0.25 + i) * TISSUE.drift : 0);
    const y = 67 + i * 47 % 490 + (t ? Math.cos(t * 0.31 + i) * TISSUE.drift : 0), r = i % 3 ? 1 : 1.5;
    g.moveTo(x + r, y); g.arc(x, y, r, 0, TAU);
  }
  g.fill();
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
  g.fillStyle = C.vessel; g.fillRect(0, 577, WORLD.w, 23);
  g.fillStyle = C.vesselLit; g.fillRect(0, 582, WORLD.w, 16);
  g.fillStyle = '#ffffff10'; for (let x = (t * 30) % 40 - 40; x < 360; x += 40) { g.beginPath(); g.ellipse(x, 590, 8, 4, 0, 0, TAU); g.fill(); }
  const shieldLeft = guardLeft(s);
  if (shieldLeft > 0) for (const x of outlets(site, open)) shield(g, x, shieldLeft / GUARD.secs);
  // home
  // home: still and solid, so it is never taken for a spot to tap (0.3.1: it used to pulse inside a dashed ring)
  g.fillStyle = '#ffd98a1c'; g.beginPath(); g.arc(HOME.x, HOME.y, HOME.r + 3, 0, TAU); g.fill();
  g.strokeStyle = C.home + '88'; g.lineWidth = 1.5; g.beginPath(); g.arc(HOME.x, HOME.y, HOME.r, 0, TAU); g.stroke();
}

function outlets(site, open) {
  return new Set(open.map(i => site.lanes[i].at(-1)[0]));
}

function shield(g, x, left, alpha = 1, flash = false) {
  g.save();
  g.globalAlpha = alpha;
  g.lineCap = 'round';
  g.beginPath(); g.ellipse(x, SHIELD.y + 6, SHIELD.width, 27, 0, Math.PI, TAU);
  g.fillStyle = SHIELD.glow + (flash ? '77' : '28'); g.fill();
  g.strokeStyle = SHIELD.glow + '88'; g.lineWidth = flash ? 13 : 8; g.stroke();
  g.strokeStyle = SHIELD.line; g.lineWidth = flash ? 5 : 2.5; g.stroke();
  circle(g, x, SHIELD.y, SHIELD.timer);
  g.fillStyle = '#17333c'; g.fill();
  g.strokeStyle = SHIELD.glow + '66'; g.lineWidth = 2.5; g.stroke();
  if (left > 0) {
    g.strokeStyle = SHIELD.line;
    g.beginPath(); g.arc(x, SHIELD.y, SHIELD.timer, -Math.PI / 2, TAU * left - Math.PI / 2); g.stroke();
  }
  g.beginPath(); g.moveTo(x - 4, SHIELD.y - 3); g.lineTo(x + 4, SHIELD.y - 3);
  g.lineTo(x + 3, SHIELD.y + 3); g.lineTo(x, SHIELD.y + 6); g.lineTo(x - 3, SHIELD.y + 3); g.closePath();
  g.fillStyle = SHIELD.line; g.fill();
  g.restore();
}

export function guardFx(g, cue, reduced, s) {
  if (!cue) return;
  const block = cue.kind === 'block', duration = block ? SHIELD.block : SHIELD.fade;
  if (cue.age < 0 || cue.age >= duration) return;
  const x = cue.x ?? HOME.x, u = reduced ? 0 : cue.age / duration;
  if (block || !s) shield(g, x, 0, 1 - u, block && !reduced && u < 0.25);
  else {
    const site = siteFor(s);
    const open = openLanes(s, Math.min(s.wave, site.waves.length - 1));
    for (const endX of outlets(site, open)) shield(g, endX, 0, 0.6 * (1 - u));
  }
  if (!block || !cue.text) return;
  g.save(); g.globalAlpha = 1 - u * 0.65;
  g.font = '800 15px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const y = SHIELD.y - 48 - u * 20, w = Math.min(132, g.measureText(cue.text).width + 18);
  const labelX = Math.max(w / 2 + 4, Math.min(WORLD.w - w / 2 - 4, x));
  roundRect(g, labelX - w / 2, y - 12, w, 24, 9);
  g.fillStyle = '#17333c'; g.fill(); g.strokeStyle = SHIELD.line; g.lineWidth = 1.5; g.stroke();
  g.fillStyle = SHIELD.line; g.fillText(cue.text, labelX, y, w - 10);
  g.restore();
}

export function moment(g, cue, reduced) {
  if (!cue?.text) return;
  const wave = cue.kind === 'wave', length = wave ? FEEDBACK.wave : FEEDBACK.end;
  if (cue.age < 0 || cue.age >= length) return;
  const u = reduced ? 0 : cue.age / length, x = WORLD.w / 2, y = wave ? 21 : WORLD.h / 2;
  const color = cue.kind === 'lost' ? FEEDBACK.loss : FEEDBACK.win;
  g.save(); g.globalAlpha = Math.min(1, 4 * (1 - u));
  g.font = `800 ${wave ? 21 : 29}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  const w = Math.min(WORLD.w - 42, Math.max(104, g.measureText(cue.text).width + 36));
  roundRect(g, x - w / 2, y - 17, w, 34, 12);
  g.fillStyle = '#201421'; g.fill(); g.strokeStyle = color; g.lineWidth = 1.5; g.stroke();
  g.fillStyle = color; g.fillText(cue.text, x, y + 1, w - 18);
  g.restore();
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
    g.strokeStyle = h.inf === 3 ? '#c19c9d' : '#ffe6daaa'; g.lineWidth = 1.4; g.stroke();
    oval(g, h.x - r * 0.25, h.y - r * 0.25, r * 0.5, r * 0.3, -0.6); g.fillStyle = '#ffefda33'; g.fill();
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
export function niches(g, s, t, sel, pulse, ghost = null, heat = null, hover = null, numbers = false) {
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
      // 0.6.1: a pool under the mouse with nothing chosen shows its own ring, softer than a chosen one
      if (sel === null && hover === n) { g.strokeStyle = col + '99'; g.lineWidth = 2; g.setLineDash([6, 6]); g.beginPath(); g.arc(x, y, rangeOf(p), 0, TAU); g.stroke(); g.setLineDash([]); }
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
  // While someone plays by keys, each spot carries the number that chooses it.
  if (numbers) for (const [n, [x, y]] of site.niches.entries()) {
    g.fillStyle = 'rgba(20,8,14,0.85)'; g.beginPath(); g.arc(x - 19, y - 19, 9, 0, TAU); g.fill();
    g.fillStyle = '#fff'; g.font = '700 13px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n + 1), x - 19, y - 18.5);
    g.textAlign = 'start'; g.textBaseline = 'alphabetic';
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
    const y = d.y + (t ? Math.sin(t * 3 + d.id) * 1.5 : 0);
    g.fillStyle = C.drop; g.globalAlpha = 0.45 + 0.55 * u;
    g.beginPath(); g.moveTo(d.x, y - r); g.lineTo(d.x + r, y); g.lineTo(d.x, y + r); g.lineTo(d.x - r, y); g.closePath(); g.fill();
    g.fillStyle = '#ffe7a3'; g.beginPath(); g.moveTo(d.x, y - r + 1); g.lineTo(d.x, y); g.lineTo(d.x - r + 1, y); g.fill();
    g.globalAlpha = 1;
  }
}

// One pathogen, drawn at the origin with radius r.
function body(g, k, r, t, id, known, coat) {
  if (k === 'bac' || k === 'cap') {
    const main = k === 'bac' ? C.bac : C.cap, dark = k === 'bac' ? C.bacDark : C.capDark;
    if (k === 'bac') {
      g.strokeStyle = C.bac; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-r * 1.3, 0);
      g.quadraticCurveTo(-r * 1.9, -r * 1.05, -r * 2.45, Math.sin(t * 10 + id) * r * 0.45); g.stroke();
    }
    if (coat) { // the slick coat: a pale glossy shell with a moving shine
      g.fillStyle = C.coat + '55'; roundRect(g, -r * 1.75, -r * 0.95, r * 3.5, r * 1.9, r * 0.95); g.fill();
      g.strokeStyle = C.coat; g.lineWidth = 1.6; g.stroke();
      g.strokeStyle = '#ffffffcc'; g.lineWidth = 1.4; g.beginPath(); const a = t * 2 + id; g.arc(0, 0, r * 1.2, a, a + 0.9); g.stroke();
    }
    g.fillStyle = main;
    if (k === 'bac') roundRect(g, -r * 1.4, -r * 0.6, r * 2.8, r * 1.2, r * 0.6);
    else oval(g, 0, 0, r * 1.25, r * 0.68);
    g.fill();
    g.strokeStyle = known ? C.known : dark; g.lineWidth = known ? 2 : 1; g.stroke();
    g.strokeStyle = dark; g.lineWidth = 1; g.beginPath(); g.moveTo(-r * 0.55, r * 0.24);
    if (k === 'bac') g.quadraticCurveTo(0, -r * 0.55, r * 0.72, -r * 0.05);
    else { g.lineTo(-r * 0.2, -r * 0.4); g.moveTo(r * 0.22, r * 0.32); g.lineTo(r * 0.57, -r * 0.32); }
    g.stroke();
  } else if (k === 'vir') {
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * TAU, length = r * (i % 2 ? 0.88 : 1.65), x = Math.cos(a) * length, y = Math.sin(a) * length;
      if (i === 0) { g.beginPath(); g.moveTo(x, y); } else g.lineTo(x, y);
    }
    g.closePath(); g.fillStyle = C.vir; g.fill();
    g.strokeStyle = known ? C.known : C.virDark; g.lineWidth = 1.2; g.stroke();
    circle(g, 0, 0, r * 0.48); g.fillStyle = C.virDark; g.fill();
  } else if (k === 'clu') {
    // a clump of small round ones, like a bunch of grapes
    for (const [i, [px, py]] of CLUSTER.entries()) {
      const wob = 0.05 * Math.sin(t * 3 + i + id);
      g.fillStyle = i % 2 ? C.clu : '#ffc18a'; circle(g, (px + wob) * r, (py - wob) * r, r * 0.44); g.fill();
      g.strokeStyle = known ? C.known : C.cluDark; g.lineWidth = known ? 1.4 : 0.8; g.stroke();
    }
  } else if (k === 'coc') {
    g.fillStyle = C.coc; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); g.strokeStyle = known ? C.known : C.cluDark; g.lineWidth = 1; g.stroke();
    g.fillStyle = '#fff5'; g.beginPath(); g.arc(-r * 0.3, -r * 0.3, r * 0.3, 0, TAU); g.fill();
  } else {
    g.fillStyle = C.fun;
    for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + 0.2 * Math.sin(t + i); g.beginPath(); g.ellipse(Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8, r * 0.45, r * 0.3, a, 0, TAU); g.fill(); }
    blob(g, 0, 0, r * 0.8, t, 0.1, 5, id); g.fill(); g.strokeStyle = known ? C.known : C.funDark; g.lineWidth = known ? 2.5 : 1.5; g.stroke();
    g.strokeStyle = C.funDark; g.lineWidth = 1.1;
    for (const [x, y] of [[-0.32, -0.3], [0.32, -0.18], [0.04, 0.3]]) { circle(g, x * r, y * r, r * 0.14); g.stroke(); }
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
      g.fillStyle = C.eat; blob(g, c.x, c.y, r, t, 0.22, 3, c.id); g.fill();
      g.strokeStyle = C.eatCore; g.lineWidth = glut ? 2 : 1.2; g.stroke();
      if (c.hold) {
        // A gripping Eater folds its membrane around the prey. The pose is static with reduced motion.
        const pulse = t ? 1 + 0.1 * Math.sin(t * 15 + c.id) : 1;
        g.strokeStyle = '#fff3cf'; g.lineWidth = 2.4;
        g.beginPath(); g.arc(c.x, c.y, r * pulse, -0.2, 1.9); g.stroke();
        g.beginPath(); g.arc(c.x, c.y, r * pulse, 2.9, 4.8); g.stroke();
      }
      g.fillStyle = C.eatCore; g.beginPath(); g.ellipse(c.x + 2, c.y - 1, glut ? 6 : 4, glut ? 4.5 : 3, 0.5, 0, TAU); g.fill();
    } else {
      g.fillStyle = C.rush; oval(g, c.x, c.y, 5.2, 7.2, (c.id % 3 - 1) * 0.75); g.fill();
      g.strokeStyle = '#e3f3ff'; g.lineWidth = 0.8; g.stroke();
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
  g.save();
  for (let i = Math.max(0, list.length - FEEDBACK.sparks); i < list.length; i++) {
    const p = list[i], u = (now - p.t0) / p.life;
    if (u < 0 || u >= 1) continue;
    const r = p.r0 + p.r1 * u;
    g.globalAlpha = 1 - u; g.strokeStyle = p.col; g.lineWidth = 2;
    if (p.style === 'hit') {
      g.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = k * TAU / 6, x = Math.cos(a), y = Math.sin(a);
        g.moveTo(p.x + x * r * 0.55, p.y + y * r * 0.55); g.lineTo(p.x + x * r, p.y + y * r);
      }
      g.stroke();
    } else if (p.style === 'eat') {
      g.beginPath(); g.arc(p.x, p.y, r, 0.1, 2.9); g.stroke();
      g.beginPath(); g.arc(p.x, p.y, r, 3.3, 6.15); g.stroke();
    } else { circle(g, p.x, p.y, r); g.stroke(); }
  }
  g.restore();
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

// Map positions and artwork share the same 200 × 300 coordinate system as map hit testing.
export const BODY_AT = { eye: [143, 37], gum: [99, 68], tonsil: [100, 78], airway: [122, 111], gut: [89, 167], skin: [83, 243], node: [124, 132] };
const BODY_LEADS = { eye: [112, 43], gum: [98, 63], airway: [98, 114], gut: [106, 166], skin: [83, 241] };
const ROUTE_BENDS = [[120, 151], [154, 196], [16, 166], [91, 12]];

function portrait(g) {
  g.fillStyle = MAP.figure; g.strokeStyle = MAP.seam + '65'; g.lineWidth = 1.2;
  g.beginPath(); g.moveTo(99, 76); g.bezierCurveTo(60, 77, 48, 100, 43, 126);
  g.lineTo(33, 174); g.quadraticCurveTo(30, 189, 43, 191); g.quadraticCurveTo(53, 193, 58, 178);
  g.lineTo(67, 145); g.lineTo(65, 196); g.lineTo(68, 277);
  g.quadraticCurveTo(68, 291, 83, 291); g.quadraticCurveTo(98, 291, 98, 278); g.lineTo(100, 212);
  g.lineTo(106, 278); g.quadraticCurveTo(106, 291, 123, 291); g.quadraticCurveTo(136, 291, 137, 278);
  g.lineTo(139, 198); g.lineTo(135, 145); g.lineTo(146, 181); g.quadraticCurveTo(150, 193, 163, 189);
  g.quadraticCurveTo(171, 186, 168, 175); g.lineTo(156, 120); g.quadraticCurveTo(149, 80, 111, 77); g.closePath();
  g.fill(); g.stroke();
  g.fillStyle = MAP.hair;
  for (const [x, y, a, b, angle] of [[72, 35, 13, 21, 0.38], [128, 35, 13, 21, -0.38], [100, 47, 31, 37, 0]]) {
    oval(g, x, y, a, b, angle); g.fill();
  }
  oval(g, 99, 51, 24, 30); g.fillStyle = MAP.face; g.fill();
  g.fillStyle = MAP.hair;
  g.beginPath(); g.moveTo(76, 45); g.quadraticCurveTo(80, 15, 104, 20); g.quadraticCurveTo(122, 20, 124, 48);
  g.quadraticCurveTo(106, 43, 101, 29); g.quadraticCurveTo(94, 44, 76, 45); g.fill();
  for (const x of [90, 110]) { oval(g, x, 46, 2.4, 2.9); g.fill(); }
  g.strokeStyle = '#744858'; g.lineCap = 'round'; g.lineWidth = 1.4;
  g.beginPath(); g.moveTo(93, 64); g.quadraticCurveTo(99, 68, 106, 63); g.stroke();
  g.strokeStyle = MAP.seam + '70'; g.lineWidth = 1.3;
  g.beginPath(); g.moveTo(74, 93); g.quadraticCurveTo(101, 106, 127, 93); g.moveTo(69, 194); g.quadraticCurveTo(103, 204, 135, 194); g.stroke();
}

// Each vignette reads at its map size. The same paths fill a full scene on a place's story card.
function organ(g, id) {
  const th = themeOf(id);
  g.lineCap = 'round'; g.lineJoin = 'round';
  if (id === 'eye') {
    g.beginPath(); g.moveTo(-16, 0); g.quadraticCurveTo(0, -19, 16, 0); g.quadraticCurveTo(0, 19, -16, 0);
    g.fillStyle = '#dbf5f4'; g.fill(); g.strokeStyle = th.laneEdge; g.lineWidth = 1.3; g.stroke();
    circle(g, 1, 0, 6.5); g.fillStyle = '#76b9c9'; g.fill();
    circle(g, 1, 0, 3.5); g.fillStyle = th.lane; g.fill();
    circle(g, 3, -2, 1.6); g.fillStyle = '#f5ffff'; g.fill();
  } else if (id === 'gum') {
    g.fillStyle = '#fff0d9';
    for (const [x, y] of [[-13, -7], [-5, -10], [3, -10], [11, -7]]) { roundRect(g, x - 3, y, 6.8, 15, 2.5); g.fill(); }
    g.beginPath(); g.moveTo(-16, 2); g.quadraticCurveTo(-7, -2, 0, 2); g.quadraticCurveTo(7, -2, 16, 2);
    g.quadraticCurveTo(15, 14, 0, 14); g.quadraticCurveTo(-15, 14, -16, 2);
    g.fillStyle = th.lining; g.fill(); g.strokeStyle = '#bd5a74'; g.lineWidth = 1.4; g.stroke();
  } else if (id === 'airway') {
    for (const side of [-1, 1]) {
      oval(g, side * 8, 2, 6.5, 11.5, side * -0.4); g.fillStyle = th.lining; g.fill();
      g.beginPath(); g.moveTo(0, -3); g.quadraticCurveTo(side * 7, -3, side * 11, 8);
      g.strokeStyle = '#f5cce7'; g.lineWidth = 1.5; g.stroke();
    }
    g.beginPath(); g.moveTo(0, -14); g.lineTo(0, -3); g.strokeStyle = '#f5cce7'; g.lineWidth = 3; g.stroke();
  } else if (id === 'gut') {
    roundRect(g, -14, -13, 28, 25, 8); g.strokeStyle = th.laneEdge; g.lineWidth = 5; g.stroke();
    g.beginPath(); g.moveTo(-7, -7); g.lineTo(7, -7); g.quadraticCurveTo(11, -3, 6, -2);
    g.lineTo(-7, -2); g.quadraticCurveTo(-11, 2, -6, 3); g.lineTo(5, 3); g.quadraticCurveTo(10, 7, 4, 10); g.lineTo(2, 15);
    g.strokeStyle = th.lining; g.lineWidth = 4; g.stroke();
    g.strokeStyle = '#fad1b9'; g.lineWidth = 1; g.stroke();
  } else if (id === 'skin') {
    g.save(); g.rotate(-0.39); g.fillStyle = th.lining;
    roundRect(g, -9, -15, 18, 30, 6); g.fill();
    g.strokeStyle = '#a95255'; g.lineWidth = 2.4;
    poly(g, [[-6, -1], [-2, -5], [1, -1], [5, -4]]); g.stroke();
    g.strokeStyle = '#ffded1'; g.lineWidth = 1.2; g.beginPath();
    g.moveTo(-6, 5); g.lineTo(-2, 3); g.moveTo(1, 5); g.lineTo(5, 2); g.stroke();
    g.restore();
  }
}

function mapBase(g) {
  const light = g.createRadialGradient(98, 119, 24, 98, 155, 172);
  light.addColorStop(0, '#6d405d'); light.addColorStop(1, '#29192d');
  roundRect(g, 1, 1, MAP.w - 2, MAP.h - 2, 18); g.fillStyle = light; g.fill();
  g.strokeStyle = '#ffdfb923'; g.lineWidth = 1.2; g.stroke();
  portrait(g);
  g.strokeStyle = '#ffe4cc66'; g.lineWidth = 1.1;
  for (const id of ORDER) { poly(g, [BODY_LEADS[id], BODY_AT[id]]); g.stroke(); }
  g.strokeStyle = MAP.route; g.lineWidth = 1.8; g.setLineDash([3, 4]);
  g.beginPath(); g.moveTo(...BODY_AT[ORDER[0]]);
  for (let i = 1; i < ORDER.length; i++) g.quadraticCurveTo(...ROUTE_BENDS[i - 1], ...BODY_AT[ORDER[i]]);
  g.stroke(); g.setLineDash([]);
  for (const id of ORDER) {
    const [x, y] = BODY_AT[id], th = themeOf(id);
    circle(g, x, y, MAP.organ); g.fillStyle = th.bg; g.fill();
    g.strokeStyle = th.lining; g.lineWidth = 1.1; g.stroke();
    g.save(); g.translate(x, y); organ(g, id); g.restore();
  }
}

export function bodyMap(g, w, h, t, state) {
  g.clearRect(0, 0, w, h);
  const k = Math.min(w / MAP.w, h / MAP.h);
  g.save(); g.translate((w - MAP.w * k) / 2, (h - MAP.h * k) / 2); g.scale(k, k);
  layer(g, mapLayers, 'body', MAP.w, MAP.h, mapBase);
  const next = state.next ?? ORDER.find(id => state.sites[id]?.open && !state.sites[id]?.held);
  for (const id of ORDER) {
    const [x, y] = BODY_AT[id], st = state.sites[id];
    if (!st) continue;
    if (!st.open) { circle(g, x, y, MAP.organ); g.fillStyle = '#20192569'; g.fill(); }
    if (st.held) {
      circle(g, x, y, MAP.organ + 3); g.strokeStyle = MAP.held + '55'; g.lineWidth = 5; g.stroke();
      g.strokeStyle = MAP.held; g.lineWidth = 1.8; g.stroke();
    } else if (id === next && st.open) {
      const u = t ? 0.5 + 0.5 * Math.sin(t * 3) : 0.5;
      circle(g, x, y, MAP.organ + 2 + 5 * u); g.strokeStyle = MAP.next;
      g.globalAlpha = 0.9 - 0.45 * u; g.lineWidth = 2.5; g.stroke(); g.globalAlpha = 1;
    }
    if (state.sel === id) { circle(g, x, y, MAP.organ + 1); g.strokeStyle = '#fffaf3'; g.lineWidth = 2; g.stroke(); }
    if (!st.open) {
      const lx = x + 14, ly = y + 13;
      circle(g, lx, ly, 7); g.fillStyle = '#2e1c2b'; g.fill();
      g.strokeStyle = MAP.held; g.lineWidth = 1.25;
      g.beginPath(); g.arc(lx, ly - 1, 2.4, Math.PI, TAU); g.stroke();
      g.fillStyle = MAP.held; roundRect(g, lx - 3.4, ly - 1, 6.8, 5.4, 1); g.fill();
    }
    if (st.open) for (let m = 0; m < 3; m++) {
      g.fillStyle = m < st.marks ? MAP.held : '#3b253b'; circle(g, x - 7 + m * 7, y + MAP.organ + 8, 2.6); g.fill();
    }
    const n = state.supply?.[id] ?? 0;
    for (let i = 0; i < n; i++) { g.fillStyle = C.drop; circle(g, x + MAP.organ + 7 + i * 5, y - 6, 2.2); g.fill(); }
    // Match the numbered list. Keep clear of the lock, marks and supply dots.
    const bx = id === 'gum' ? x - 22 : x + (x > MAP.w / 2 ? 17 : -17), by = id === 'gum' ? y : y - 16;
    circle(g, bx, by, 11); g.fillStyle = '#fff1d3'; g.fill();
    g.fillStyle = '#2e1c2b'; g.font = 'bold 17px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(SITES[id].n), bx, by);
  }
  g.restore();
}

export function story(g, w, h, kind, t = 0, tone = '') {
  const site = ORDER.includes(kind), th = themeOf(kind);
  const gradient = g.createLinearGradient(0, 0, w, h);
  gradient.addColorStop(0, site ? th.tissueLit : kind === 'ending' ? STORY.dusk : '#6b4865');
  gradient.addColorStop(1, STORY.dark);
  g.fillStyle = gradient; g.fillRect(0, 0, w, h);
  const k = Math.min(w / STORY.w, h / STORY.h);
  g.save(); g.translate((w - STORY.w * k) / 2, (h - STORY.h * k) / 2); g.scale(k, k);
  g.fillStyle = (tone === 'held' ? STORY.light : '#fff4ef') + '35'; g.beginPath();
  for (let i = 0; i < 24; i++) {
    const x = 33 + i * 71 % 294, y = 13 + i * 37 % 132 + (t ? 2 * Math.sin(t + i) : 0), r = 0.7 + i % 3 * 0.65;
    g.moveTo(x + r, y); g.arc(x, y, r, 0, TAU);
  }
  g.fill();
  if (site) {
    for (const [x, y, a, b] of [[55, 60, 44, 22], [288, 69, 49, 26], [82, 131, 55, 21], [261, 123, 44, 18]]) {
      oval(g, x, y, a, b, -0.3); g.fillStyle = th.lining + '27'; g.fill();
      g.strokeStyle = th.lining + '55'; g.lineWidth = 1; g.stroke();
    }
    circle(g, 180, 79, 60); g.fillStyle = th.bg; g.fill();
    g.strokeStyle = tone === 'held' ? STORY.light : th.lining; g.lineWidth = 2; g.stroke();
    g.save(); g.translate(180, 79); g.scale(3.15, 3.15); organ(g, kind); g.restore();
  } else if (kind === 'mira' || kind === 'ending' || kind === 'loss') {
    g.fillStyle = kind === 'mira' ? '#e8ad79' : '#8dc1c8';
    roundRect(g, 216, 16, 88, 105, 7); g.fill();
    g.strokeStyle = STORY.dark + '99'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(260, 17); g.lineTo(260, 119); g.moveTo(217, 61); g.lineTo(303, 61); g.stroke();
    g.save(); g.translate(81, 12); g.scale(0.86, 0.86); portrait(g); g.restore();
    if (kind === 'mira') {
      g.strokeStyle = '#e0b186'; g.lineWidth = 3;
      g.beginPath(); g.arc(226, 108, 8, Math.PI, TAU); g.stroke();
      roundRect(g, 210, 106, 33, 34, 7); g.fillStyle = '#875853'; g.fill();
      roundRect(g, 211, 107, 31, 16, 6); g.fillStyle = '#d09373'; g.fill();
      roundRect(g, 223, 119, 7, 7, 1.5); g.fillStyle = STORY.light; g.fill();
    } else if (kind === 'ending') {
      g.beginPath(); g.arc(280, 39, 13, 0.2, Math.PI * 1.63); g.quadraticCurveTo(273, 45, 293, 42);
      g.fillStyle = STORY.light; g.fill();
    }
  } else if (kind === 'plum') {
    g.strokeStyle = '#d495724d'; g.lineWidth = 12;
    for (const x of [30, 80, 130, 180, 230, 280, 330]) { poly(g, [[x + 38, 14], [x - 28, 146]]); g.stroke(); }
    oval(g, 180, 94, 57, 46, -0.35); g.fillStyle = STORY.fruit; g.fill();
    oval(g, 166, 77, 38, 27, -0.6); g.fillStyle = '#c8a1df66'; g.fill();
    g.strokeStyle = STORY.leaf; g.lineWidth = 4; g.beginPath(); g.moveTo(181, 55); g.quadraticCurveTo(179, 37, 194, 23); g.stroke();
    oval(g, 204, 37, 21, 7, -0.3); g.fillStyle = STORY.leaf; g.fill();
    for (const [x, y] of [[160, 79], [143, 89], [164, 103]]) { circle(g, x, y, 3.5); g.fillStyle = '#d9cded'; g.fill(); }
  } else if (kind === 'vessel') {
    g.strokeStyle = '#c77483'; g.lineCap = 'round';
    for (const [x, y, a] of [[120, 44, 105], [223, 36, 247]]) {
      g.lineWidth = 16; g.beginPath(); g.moveTo(a, y); g.quadraticCurveTo(x, 69, x + 3, 117); g.stroke();
    }
    roundRect(g, 42, 95, 276, 34, 17); g.fillStyle = '#bb647b'; g.fill();
    roundRect(g, 49, 101, 262, 22, 11); g.fillStyle = '#682d54'; g.fill();
    for (const x of [78, 111, 158, 198, 240, 283]) { oval(g, x, 112, 10, 4, -0.16); g.fillStyle = '#ed8291'; g.fill(); }
  } else if (kind === 'memory') {
    const places = [[103, 58, 'rush'], [252, 54, 'mark'], [236, 122, 'eat'], [113, 118, 'col']];
    g.lineWidth = 1.3; g.strokeStyle = STORY.light + 'aa';
    for (const [x, y] of places) { poly(g, [[180, 79], [x, y]]); g.stroke(); }
    circle(g, 180, 79, 33); g.fillStyle = '#442d52'; g.fill();
    g.strokeStyle = STORY.light; g.lineWidth = 2; g.stroke();
    for (const [x, y, cell] of [...places, [180, 79, 'memory']]) {
      g.save(); g.translate(x, y);
      if (cell === 'memory') body(g, 'bac', 12, 0, 1, true, false);
      else { const color = C[cell]; blob(g, 0, 0, 14, 0, 0.1, 4, 2); g.fillStyle = color; g.fill(); circle(g, 0, 0, 4); g.fillStyle = STORY.dark + '99'; g.fill(); }
      g.restore();
    }
  } else {
    g.save(); g.translate(128, 4); g.scale(0.52, 0.52);
    layer(g, mapLayers, 'body', MAP.w, MAP.h, mapBase); g.restore();
  }
  g.restore();
}
export { RANGE };

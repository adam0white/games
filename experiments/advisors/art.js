// Two Advisors: everything drawn in code. Pure drawing on a 2D context; no state of its own.
// Warm dusk palette to match the lab: deep violet sky, rose horizon, amber lamps.
export const INK = '#170f2a', CREAM = '#fff3dc', GOLD = '#ffd98a', ROSE = '#e98b6a', PLUM = '#3a2350';
export const WARM = [255, 179, 71];   // the warm light: amber
export const COOL = [138, 196, 255];  // the cool light: clear sky blue
export const BLURRED = [214, 176, 190]; // where both drift at full blur: a dusty rose that is neither
const TAU = Math.PI * 2;

export const mixRGB = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k));
export const rgba = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
// The colour of an advisor at blur b (0 clear, 1 alike).
export const lightColour = (who, b) => mixRGB(who === 'w' ? WARM : COOL, BLURRED, Math.min(1, b)); // at full blur the two are one colour

export function roundRect(g, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
function hash(n) { n = Math.imul(n ^ 0x27d4eb2d, 0x165667b1); return ((n ^ (n >>> 15)) >>> 0) / 4294967296; }

// ---------------------------------------------------------------- sky and land
// k: how far the day has gone (0 morning glow, 1 deep dusk); glow: the heart's light in the garden.
export function sky(g, w, h, t, k = 0.6, stars = true) {
  const top = mixRGB([70, 52, 110], [22, 14, 42], k), mid = mixRGB([196, 112, 140], [74, 40, 92], k), low = mixRGB([255, 196, 130], [233, 139, 106], k);
  const gr = g.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, rgba(top)); gr.addColorStop(0.55, rgba(mid)); gr.addColorStop(1, rgba(low));
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  if (stars) {
    for (let i = 0; i < 70; i++) {
      const x = hash(i * 3 + 1) * w, y = hash(i * 7 + 2) * h * 0.55, tw = 0.5 + 0.5 * Math.sin(t * (0.8 + hash(i) * 1.6) + i);
      g.fillStyle = `rgba(255,240,220,${(0.15 + 0.5 * tw) * k * (1 - y / (h * 0.6))})`;
      g.fillRect(x, y, 1.6, 1.6);
    }
  }
}
export function hills(g, x, y, w, h, colour, seed = 1, amp = 0.35) {
  g.fillStyle = colour; g.beginPath(); g.moveTo(x, y + h);
  for (let i = 0; i <= 24; i++) {
    const u = i / 24, yy = y + h * (amp + (1 - amp) * (0.5 + 0.5 * Math.sin(u * 5.3 + seed) * 0.6 + 0.2 * Math.sin(u * 13 + seed * 2)) * 0.6);
    g.lineTo(x + u * w, yy);
  }
  g.lineTo(x + w, y + h); g.closePath(); g.fill();
}

// ---------------------------------------------------------------- people and things
export function figure(g, x, y, s, colour = '#6b4a7a', o = {}) {
  const bob = o.bob ?? 0;
  g.save(); g.translate(x, y + bob);
  g.fillStyle = 'rgba(0,0,0,.22)'; g.beginPath(); g.ellipse(0, 0, s * 0.42, s * 0.12, 0, 0, TAU); g.fill();
  g.fillStyle = colour;
  g.beginPath(); g.moveTo(-s * 0.32, 0); g.quadraticCurveTo(-s * 0.36, -s * 0.72, 0, -s * 0.78); g.quadraticCurveTo(s * 0.36, -s * 0.72, s * 0.32, 0); g.closePath(); g.fill();
  g.fillStyle = o.skin ?? '#f2c9a0'; g.beginPath(); g.arc(0, -s * 0.95, s * 0.2, 0, TAU); g.fill();
  if (o.hair) { g.fillStyle = o.hair; g.beginPath(); g.arc(0, -s * 1.0, s * 0.2, Math.PI, TAU); g.fill(); }
  if (o.small) { /* a child: nothing more */ }
  g.restore();
}
export function house(g, x, y, s, lit = 1, colour = '#7a4e5e') {
  g.fillStyle = colour; g.fillRect(x - s * 0.5, y - s * 0.6, s, s * 0.6);
  g.fillStyle = '#4a2c44'; g.beginPath(); g.moveTo(x - s * 0.62, y - s * 0.58); g.lineTo(x, y - s * 1.05); g.lineTo(x + s * 0.62, y - s * 0.58); g.closePath(); g.fill();
  g.fillStyle = `rgba(255,200,110,${0.35 + 0.6 * lit})`; g.fillRect(x - s * 0.2, y - s * 0.42, s * 0.18, s * 0.16); g.fillRect(x + s * 0.06, y - s * 0.42, s * 0.18, s * 0.16);
}
export function sack(g, x, y, s) {
  g.fillStyle = '#d9b27a'; g.beginPath(); g.moveTo(x - s * 0.4, y); g.quadraticCurveTo(x - s * 0.5, y - s * 0.7, x - s * 0.15, y - s * 0.8);
  g.lineTo(x + s * 0.15, y - s * 0.8); g.quadraticCurveTo(x + s * 0.5, y - s * 0.7, x + s * 0.4, y); g.closePath(); g.fill();
  g.strokeStyle = '#8a6438'; g.lineWidth = Math.max(1, s * 0.07); g.beginPath(); g.moveTo(x - s * 0.18, y - s * 0.74); g.lineTo(x + s * 0.18, y - s * 0.74); g.stroke();
}
export function coin(g, x, y, s) {
  g.fillStyle = '#f2c14e'; g.beginPath(); g.ellipse(x, y, s * 0.42, s * 0.42, 0, 0, TAU); g.fill();
  g.strokeStyle = '#a8761c'; g.lineWidth = Math.max(1, s * 0.08); g.beginPath(); g.arc(x, y, s * 0.26, 0, TAU); g.stroke();
}
// o.seed places the fruit and blossom: a tree keeps its own apples wherever the camera puts it on screen
export function tree(g, x, y, s, o = {}) {
  const k = o.seed ?? 0;
  const sway = Math.sin((o.t ?? 0) * 0.8 + k * 0.37) * s * 0.03;
  g.fillStyle = '#5a3a2e'; g.fillRect(x - s * 0.07, y - s * 0.55, s * 0.14, s * 0.55);
  g.fillStyle = o.leaf ?? '#4f7a4a';
  for (const [dx, dy, r] of [[0, -0.85, 0.42], [-0.28, -0.66, 0.3], [0.3, -0.68, 0.3], [0, -1.12, 0.3]]) { g.beginPath(); g.arc(x + dx * s + sway, y + dy * s, r * s, 0, TAU); g.fill(); }
  if (o.fruit) { g.fillStyle = o.fruit; for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(x + (hash(i + k * 131) - 0.5) * s * 0.7 + sway, y - s * (0.6 + hash(i * 5 + k * 977 + 3) * 0.55), s * 0.06, 0, TAU); g.fill(); } }
  if (o.bloom) { g.fillStyle = '#ffd6e6'; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(x + (hash(i * 3 + k * 131 + 1) - 0.5) * s * 0.8 + sway, y - s * (0.55 + hash(i * 11 + k * 977 + 5) * 0.75), s * 0.05, 0, TAU); g.fill(); } }
}
function star4(g, x, y, r) { g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, rr = i % 2 ? r * 0.3 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); g.fill(); }

// ---------------------------------------------------------------- the two advisors
// who 'w' or 'c'; b blur 0..1; t seconds; lit 0..1 (flare when chosen); dim 0..1.
export function orb(g, x, y, r, who, b, t, lit = 0, dim = 0) {
  const col = lightColour(who, b), a = 1 - 0.55 * dim;
  const pulse = 1 + 0.05 * Math.sin(t * ((who === 'w' ? 1.6 : 2.6) * (1 - Math.min(1, b)) + 2.1 * Math.min(1, b))) + 0.35 * lit;
  const halo = g.createRadialGradient(x, y, 0, x, y, r * 3.2 * pulse);
  halo.addColorStop(0, rgba(col, 0.55 * a)); halo.addColorStop(0.4, rgba(col, 0.18 * a)); halo.addColorStop(1, rgba(col, 0));
  g.fillStyle = halo; g.beginPath(); g.arc(x, y, r * 3.2 * pulse, 0, TAU); g.fill();
  const core = g.createRadialGradient(x - r * 0.25, y - r * 0.3, r * 0.1, x, y, r * pulse);
  core.addColorStop(0, rgba([255, 252, 240], a)); core.addColorStop(0.55, rgba(col, a)); core.addColorStop(1, rgba(mixRGB(col, [60, 30, 70], 0.35), a));
  g.fillStyle = core; g.beginPath(); g.arc(x, y, r * pulse, 0, TAU); g.fill();
  // the warm light breathes in slow rays; the cool light glitters with orbiting sparks. Both fade toward the same shimmer.
  const own = 1 - Math.min(1, b);
  g.save(); g.globalAlpha = a;
  // at full blur the rays are gone and both lights glitter alike, so shape is no tell either
  if (who === 'w' && own > 0) {
    g.strokeStyle = rgba(col, 0.6 * own); g.lineWidth = 1.5;
    for (let i = 0; i < 8; i++) { const ang = i * TAU / 8 + t * 0.15, l1 = r * 1.35, l2 = r * (1.8 + 0.25 * Math.sin(t * 1.3 + i)); g.beginPath(); g.moveTo(x + Math.cos(ang) * l1, y + Math.sin(ang) * l1); g.lineTo(x + Math.cos(ang) * l2, y + Math.sin(ang) * l2); g.stroke(); }
  }
  const sparks = who === 'c' ? 5 : Math.round(5 * (1 - own));
  g.fillStyle = rgba([255, 255, 255], 0.75);
  for (let i = 0; i < sparks; i++) { const ang = t * (1.1 + i * 0.17) + i * 1.3, rr = r * (1.5 + 0.4 * Math.sin(t * 2 + i)); star4(g, x + Math.cos(ang) * rr, y + Math.sin(ang) * rr * 0.8, r * 0.22 * (0.6 + 0.4 * Math.sin(t * 5 + i))); }
  g.restore();
}

// ---------------------------------------------------------------- the heart lantern
// state: light, calm, uneasy, heavy. Drawn as a small hanging lantern whose flame tells how the keeper feels.
// level: sim.js lanternLevel (0.1 to 1.36); state: heartState, for the flicker and the smoke
export function lantern(g, x, y, s, state, t, pulse = 0, level = null) {
  const H = level ?? { light: 1.0, calm: 0.78, uneasy: 0.6, heavy: 0.38 }[state] ?? 0.7, A = Math.min(1, H);
  const flick = state === 'uneasy' ? 0.18 * Math.sin(t * 17) * Math.sin(t * 5.3) : state === 'heavy' ? 0.06 * Math.sin(t * 3) : 0.04 * Math.sin(t * 4);
  const glow = g.createRadialGradient(x, y, 0, x, y, s * (1.3 + H) * (1 + pulse * 0.4));
  glow.addColorStop(0, `rgba(255,190,90,${0.42 * A})`); glow.addColorStop(1, 'rgba(255,190,90,0)');
  g.fillStyle = glow; g.beginPath(); g.arc(x, y, s * (1.3 + H) * (1 + pulse * 0.4), 0, TAU); g.fill();
  g.strokeStyle = '#c99a5a'; g.lineWidth = Math.max(1.2, s * 0.06);
  g.beginPath(); g.arc(x, y - s * 0.62, s * 0.14, Math.PI, TAU); g.stroke();
  g.fillStyle = '#6b4130'; roundRect(g, x - s * 0.34, y - s * 0.5, s * 0.68, s * 0.12, 3); g.fill(); roundRect(g, x - s * 0.36, y + s * 0.4, s * 0.72, s * 0.12, 3); g.fill();
  g.fillStyle = `rgba(255,226,170,${0.15 + 0.25 * A})`; roundRect(g, x - s * 0.3, y - s * 0.4, s * 0.6, s * 0.82, 6); g.fill();
  g.strokeStyle = '#8a5a3a'; g.lineWidth = 1; g.stroke();
  const fh = s * 0.5 * (H + flick), fw = s * 0.16 * (0.6 + A * 0.5);
  const fl = g.createLinearGradient(x, y + s * 0.3, x, y + s * 0.3 - fh);
  fl.addColorStop(0, '#ff8a3a'); fl.addColorStop(0.6, '#ffd36a'); fl.addColorStop(1, '#fff6d8');
  g.fillStyle = fl; g.beginPath(); g.moveTo(x - fw, y + s * 0.3); g.quadraticCurveTo(x - fw * 1.1, y + s * 0.3 - fh * 0.5, x + flick * s * 0.3, y + s * 0.3 - fh);
  g.quadraticCurveTo(x + fw * 1.1, y + s * 0.3 - fh * 0.5, x + fw, y + s * 0.3); g.closePath(); g.fill();
  if (state === 'heavy') { g.fillStyle = 'rgba(200,190,210,.25)'; for (let i = 0; i < 3; i++) { const k = (t * 0.4 + i / 3) % 1; g.beginPath(); g.arc(x + Math.sin(k * 6 + i) * s * 0.1, y - s * 0.3 - k * s * 0.9, s * 0.07 * (1 + k), 0, TAU); g.fill(); } }
}

// ---------------------------------------------------------------- small effect icons for a course
// kind: g grain, c coins, f folk, ch cheer, later+ (something will come back), later- (a cost will come)
export function icon(g, kind, x, y, s, a = 1) {
  g.save(); g.globalAlpha *= a;
  if (kind === 'g') sack(g, x, y + s * 0.4, s);
  else if (kind === 'c') coin(g, x, y, s * 0.9);
  else if (kind === 'f') figure(g, x, y + s * 0.5, s * 0.75, '#c58fb0');
  else if (kind === 'ch') { g.fillStyle = '#ffd98a'; g.beginPath(); g.ellipse(x - s * 0.12, y + s * 0.22, s * 0.16, s * 0.12, -0.4, 0, TAU); g.fill(); g.fillRect(x + s * 0.02, y - s * 0.4, s * 0.07, s * 0.62); g.beginPath(); g.moveTo(x + s * 0.09, y - s * 0.4); g.quadraticCurveTo(x + s * 0.4, y - s * 0.3, x + s * 0.3, y - s * 0.05); g.lineWidth = s * 0.07; g.strokeStyle = '#ffd98a'; g.stroke(); }
  else if (kind === 'later+') { g.strokeStyle = '#9ad08a'; g.lineWidth = Math.max(1.5, s * 0.1); g.beginPath(); g.moveTo(x, y + s * 0.4); g.lineTo(x, y - s * 0.1); g.stroke(); g.fillStyle = '#9ad08a'; g.beginPath(); g.ellipse(x - s * 0.18, y - s * 0.12, s * 0.2, s * 0.1, -0.6, 0, TAU); g.fill(); g.beginPath(); g.ellipse(x + s * 0.18, y - s * 0.22, s * 0.2, s * 0.1, 0.6, 0, TAU); g.fill(); }
  else if (kind === 'later-') { g.strokeStyle = '#c7a3d8'; g.lineWidth = Math.max(1.5, s * 0.09); g.beginPath(); g.moveTo(x - s * 0.05, y - s * 0.42); g.lineTo(x + s * 0.12, y - s * 0.12); g.lineTo(x - s * 0.1, y + s * 0.08); g.lineTo(x + s * 0.06, y + s * 0.4); g.stroke(); }
  g.restore();
}
export function sign(g, x, y, s, plus, a = 1) {
  g.save(); g.globalAlpha *= a; g.strokeStyle = plus ? '#ffe9a8' : '#f0b0b8'; g.lineWidth = Math.max(1.6, s * 0.14); g.lineCap = 'round';
  g.beginPath(); g.moveTo(x - s * 0.3, y); g.lineTo(x + s * 0.3, y); if (plus) { g.moveTo(x, y - s * 0.3); g.lineTo(x, y + s * 0.3); } g.stroke(); g.restore();
}

// ---------------------------------------------------------------- the situation pictures
// Each fills rect {x, y, w, h} with a small dusk scene. id is the scene name from sim.js.
export function scene(g, id, r, t, o = {}) {
  g.save(); roundRect(g, r.x, r.y, r.w, r.h, 14); g.clip();
  const gr = g.createLinearGradient(0, r.y, 0, r.y + r.h);
  const k = o.late ? 0.85 : 0.5;
  gr.addColorStop(0, rgba(mixRGB([86, 60, 120], [30, 18, 52], k))); gr.addColorStop(0.6, rgba(mixRGB([210, 120, 140], [90, 50, 100], k))); gr.addColorStop(1, rgba(mixRGB([255, 200, 140], [210, 120, 100], k)));
  g.fillStyle = gr; g.fillRect(r.x, r.y, r.w, r.h);
  const sunY = r.y + r.h * 0.62, sunX = r.x + r.w * 0.72;
  const sun = g.createRadialGradient(sunX, sunY, 0, sunX, sunY, r.h * 0.4); sun.addColorStop(0, 'rgba(255,220,150,.9)'); sun.addColorStop(0.2, 'rgba(255,190,120,.5)'); sun.addColorStop(1, 'rgba(255,190,120,0)');
  g.fillStyle = sun; g.fillRect(r.x, r.y, r.w, r.h);
  hills(g, r.x, r.y + r.h * 0.5, r.w, r.h * 0.3, '#6a3f62', 2);
  hills(g, r.x, r.y + r.h * 0.62, r.w, r.h * 0.4, '#4a2c4c', 5, 0.5);
  const s = Math.min(r.w, r.h * 1.4), cx = r.x + r.w / 2, gy = r.y + r.h * 0.9;
  g.fillStyle = '#3a2240'; g.fillRect(r.x, gy, r.w, r.h - (gy - r.y));
  (SCENES[id] ?? SCENES.gate)(g, cx, gy, s * 0.5, t);
  if (o.late) { g.fillStyle = 'rgba(20,10,40,.25)'; g.fillRect(r.x, r.y, r.w, r.h); }
  g.restore();
}
const bob = (t, k = 1) => Math.sin(t * 2 * k) * 1.2;
const SCENES = {
  gate(g, x, y, s, t) {
    g.fillStyle = '#7a5a4a'; g.fillRect(x - s * 0.62, y - s * 0.75, s * 0.1, s * 0.75); g.fillRect(x - s * 0.06, y - s * 0.75, s * 0.1, s * 0.75);
    g.strokeStyle = '#9a7a5a'; g.lineWidth = s * 0.04; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(x - s * 0.52, y - s * (0.15 + i * 0.16)); g.lineTo(x - s * 0.06, y - s * (0.15 + i * 0.16)); g.stroke(); }
    g.fillStyle = 'rgba(255,200,110,.85)'; g.beginPath(); g.arc(x - s * 0.57, y - s * 0.82, s * 0.05, 0, TAU); g.fill();
    figure(g, x + s * 0.3, y, s * 0.55, '#5a4a6a', { bob: bob(t), hair: '#2a1a2a' });
    g.strokeStyle = '#8a6a4a'; g.lineWidth = s * 0.03; g.beginPath(); g.moveTo(x + s * 0.48, y); g.lineTo(x + s * 0.5, y - s * 0.62); g.stroke();
  },
  scale(g, x, y, s, t) {
    const tip = 0.12 + 0.03 * Math.sin(t * 1.5);
    g.fillStyle = '#7a5a4a'; g.fillRect(x - s * 0.04, y - s * 0.7, s * 0.08, s * 0.7);
    g.save(); g.translate(x, y - s * 0.68); g.rotate(tip); g.strokeStyle = '#d9b27a'; g.lineWidth = s * 0.04; g.beginPath(); g.moveTo(-s * 0.5, 0); g.lineTo(s * 0.5, 0); g.stroke();
    for (const d of [-1, 1]) { g.beginPath(); g.moveTo(d * s * 0.48, 0); g.lineTo(d * s * 0.48, s * 0.25); g.stroke(); g.fillStyle = '#d9b27a'; g.beginPath(); g.ellipse(d * s * 0.48, s * 0.27, s * 0.17, s * 0.05, 0, 0, TAU); g.fill(); }
    sack(g, s * 0.48, s * 0.24, s * 0.22); g.restore();
    figure(g, x - s * 0.75, y, s * 0.5, '#6a5a7a', { bob: bob(t) });
  },
  fence(g, x, y, s, t) {
    g.fillStyle = '#c9a65a'; g.fillRect(x - s, y - s * 0.05, s * 2, s * 0.05);
    g.save(); g.translate(x - s * 0.1, y); g.rotate(0.28 + 0.02 * Math.sin(t)); g.fillStyle = '#8a6a4a';
    for (let i = 0; i < 5; i++) g.fillRect(-s * 0.7 + i * s * 0.3, -s * 0.55, s * 0.06, s * 0.55);
    g.fillRect(-s * 0.7, -s * 0.45, s * 1.26, s * 0.05); g.fillRect(-s * 0.7, -s * 0.22, s * 1.26, s * 0.05); g.restore();
    figure(g, x + s * 0.7, y, s * 0.5, '#5a6a7a', { bob: bob(t) });
  },
  toy(g, x, y, s, t) {
    g.fillStyle = '#6a6070'; g.beginPath(); g.ellipse(x - s * 0.4, y - s * 0.12, s * 0.35, s * 0.12, 0, 0, TAU); g.fill(); g.fillRect(x - s * 0.75, y - s * 0.12, s * 0.7, s * 0.12);
    g.fillStyle = '#7a5a4a'; g.fillRect(x - s * 0.72, y - s * 0.7, s * 0.06, s * 0.58); g.fillRect(x - s * 0.14, y - s * 0.7, s * 0.06, s * 0.58); g.fillRect(x - s * 0.75, y - s * 0.72, s * 0.7, s * 0.06);
    const bx = x + s * 0.35, by = y - s * 0.1 + Math.sin(t * 2) * 1.5;
    g.fillStyle = '#e0b070'; g.beginPath(); g.ellipse(bx, by, s * 0.16, s * 0.1, -0.2, 0, TAU); g.fill();
    g.beginPath(); g.arc(bx + s * 0.13, by - s * 0.08, s * 0.07, 0, TAU); g.fill(); g.fillStyle = '#c0703a'; g.beginPath(); g.moveTo(bx + s * 0.19, by - s * 0.09); g.lineTo(bx + s * 0.27, by - s * 0.06); g.lineTo(bx + s * 0.19, by - s * 0.04); g.fill();
    g.fillStyle = '#c99050'; g.beginPath(); g.moveTo(bx - s * 0.05, by - s * 0.05); g.lineTo(bx - s * 0.2, by - s * 0.22); g.lineTo(bx + s * 0.06, by - s * 0.06); g.fill();
    g.fillStyle = 'rgba(255,240,200,.6)'; star4(g, bx - s * 0.2, by - s * 0.3, s * 0.05 * (1 + Math.sin(t * 4)));
  },
  sacks(g, x, y, s, t) {
    sack(g, x - s * 0.55, y, s * 0.4); sack(g, x - s * 0.28, y, s * 0.4); sack(g, x - s * 0.42, y - s * 0.3, s * 0.4);
    house(g, x + s * 0.55, y, s * 0.7, 0.6);
    figure(g, x + s * 0.1, y, s * 0.5, '#4a3a5a', { bob: bob(t, 0.7), hair: '#d8d0d8' });
  },
  well(g, x, y, s, t) {
    g.fillStyle = '#6a6070'; g.beginPath(); g.ellipse(x, y - s * 0.15, s * 0.42, s * 0.12, 0, 0, TAU); g.fill(); g.fillRect(x - s * 0.42, y - s * 0.15, s * 0.84, s * 0.15);
    g.fillStyle = '#2a3a5a'; g.beginPath(); g.ellipse(x, y - s * 0.16, s * 0.32, s * 0.07, 0, 0, TAU); g.fill();
    for (let i = 0; i < 4; i++) { const jx = x - s * 0.95 + i * s * 0.18; g.fillStyle = i === 0 ? '#c8785a' : '#a8684a'; g.beginPath(); g.ellipse(jx, y - s * 0.12, s * 0.07, s * 0.12, 0, 0, TAU); g.fill(); }
    figure(g, x + s * 0.7, y, s * 0.45, '#6a5a6a', { bob: bob(t), hair: '#ccc' });
  },
  school(g, x, y, s, t) {
    g.fillStyle = '#8a6a6a'; g.fillRect(x - s * 0.8, y - s * 0.55, s * 0.8, s * 0.55);
    g.fillStyle = '#4a2c44'; g.beginPath(); g.moveTo(x - s * 0.9, y - s * 0.52); g.lineTo(x - s * 0.4, y - s * 0.9); g.lineTo(x + s * 0.1, y - s * 0.52); g.closePath(); g.fill();
    g.fillStyle = '#2a1a2a'; g.fillRect(x - s * 0.5, y - s * 0.86, s * 0.14, s * 0.12);
    g.fillStyle = '#ffd98a'; for (let i = 0; i < 6; i++) { const k = (t * 0.5 + i / 6) % 1; g.globalAlpha = 1 - k; g.fillRect(x + s * 0.35 + Math.sin(i * 2) * s * 0.3, y - s * (0.3 + k * 0.6), s * 0.05, s * 0.05); } g.globalAlpha = 1;
    g.fillStyle = '#7a4a3a'; g.fillRect(x + s * 0.2, y - s * 0.18, s * 0.7, s * 0.06);
    coin(g, x + s * 0.4, y - s * 0.24, s * 0.12); coin(g, x + s * 0.55, y - s * 0.24, s * 0.12); coin(g, x + s * 0.7, y - s * 0.24, s * 0.12);
  },
  tree(g, x, y, s, t) {
    tree(g, x - s * 0.3, y, s * 1.0, { fruit: '#e05a4a', t });
    figure(g, x + s * 0.45, y, s * 0.38, '#7a6a4a', { bob: bob(t, 1.4), small: true });
    g.fillStyle = '#e05a4a'; g.beginPath(); g.arc(x + s * 0.55, y - s * 0.3, s * 0.06, 0, TAU); g.fill();
  },
  bridge(g, x, y, s, t) {
    g.fillStyle = '#3a4a7a'; g.fillRect(x - s, y - s * 0.12, s * 2, s * 0.14);
    g.strokeStyle = '#8a6a4a'; g.lineWidth = s * 0.06; g.beginPath(); g.moveTo(x - s, y - s * 0.12); g.quadraticCurveTo(x, y - s * 0.4, x + s, y - s * 0.12); g.stroke();
    g.lineWidth = s * 0.035; g.beginPath(); g.moveTo(x - s * 0.8, y - s * 0.38); g.lineTo(x - s * 0.1, y - s * 0.52); g.moveTo(x + s * 0.05, y - s * 0.44); g.lineTo(x + s * 0.8, y - s * 0.38); g.stroke();
    for (const px of [-0.8, -0.4, 0.4, 0.8]) { g.beginPath(); g.moveTo(x + px * s, y - s * 0.22); g.lineTo(x + px * s, y - s * 0.42); g.stroke(); }
    figure(g, x - s * 0.55, y - s * 0.22, s * 0.42, '#5a4a6a', { bob: bob(t) }); figure(g, x + s * 0.55, y - s * 0.22, s * 0.46, '#6a3a3a', { bob: bob(t, 0.8), hair: '#888' });
  },
  sheep(g, x, y, s, t) {
    for (let i = 0; i < 5; i++) {
      const sx = x - s * 0.8 + i * s * 0.35 + Math.sin(t * 0.6 + i) * s * 0.05, sy = y - s * 0.05 - (i % 2) * s * 0.12;
      g.fillStyle = '#efe6dc'; g.beginPath(); g.ellipse(sx, sy - s * 0.1, s * 0.14, s * 0.09, 0, 0, TAU); g.fill();
      g.fillStyle = '#3a2a2a'; g.beginPath(); g.arc(sx + s * 0.13, sy - s * 0.13, s * 0.04, 0, TAU); g.fill();
    }
    g.strokeStyle = '#8a6a4a'; g.lineWidth = s * 0.03; g.beginPath(); g.moveTo(x + s * 0.8, y); g.lineTo(x + s * 0.8, y - s * 0.5); g.arc(x + s * 0.75, y - s * 0.5, s * 0.05, 0, Math.PI, true); g.stroke();
  },
  ember(g, x, y, s, t) {
    house(g, x, y, s * 1.0, 0, '#5a3a3a');
    g.fillStyle = '#2a1a1a'; g.beginPath(); g.moveTo(x - s * 0.62, y - s * 0.58); g.lineTo(x - s * 0.1, y - s * 0.95); g.lineTo(x + s * 0.1, y - s * 0.7); g.lineTo(x + s * 0.3, y - s * 0.85); g.lineTo(x + s * 0.62, y - s * 0.58); g.closePath(); g.fill();
    for (let i = 0; i < 8; i++) { const k = (t * 0.6 + i / 8) % 1; g.fillStyle = `rgba(255,${140 + i * 10},60,${1 - k})`; g.fillRect(x - s * 0.2 + Math.sin(i * 3 + t) * s * 0.3, y - s * (0.7 + k * 0.5), s * 0.03, s * 0.03); }
    figure(g, x - s * 0.8, y, s * 0.45, '#5a5a7a', { bob: bob(t) }); figure(g, x - s * 0.62, y, s * 0.3, '#7a5a6a', { bob: bob(t, 1.3) });
  },
  clay(g, x, y, s, t) {
    g.fillStyle = '#a85a3a'; g.beginPath(); g.moveTo(x - s, y); g.quadraticCurveTo(x - s * 0.6, y - s * 0.6, x - s * 0.1, y - s * 0.5); g.lineTo(x - s * 0.1, y); g.closePath(); g.fill();
    g.strokeStyle = '#c8a070'; g.lineWidth = s * 0.03; g.beginPath(); g.moveTo(x - s * 0.3, y - s * 0.2); g.lineTo(x - s * 0.45, y - s * 0.55); g.stroke();
    for (const [px, h] of [[0.4, 0.3], [0.62, 0.22], [0.82, 0.34]]) { g.fillStyle = '#c87a5a'; g.beginPath(); g.ellipse(x + px * s, y - h * s * 0.5, s * 0.09, h * s * 0.5, 0, 0, TAU); g.fill(); }
    figure(g, x + s * 0.12, y, s * 0.46, '#6a5a5a', { bob: bob(t) });
  },
  pair(g, x, y, s, t) {
    figure(g, x - s * 0.4, y, s * 0.5, '#8a4a6a', { bob: bob(t, 1.5), hair: '#3a2a2a' }); figure(g, x + s * 0.4, y, s * 0.5, '#4a6a8a', { bob: bob(t, 1.7), hair: '#6a4a2a' });
    g.strokeStyle = 'rgba(255,230,200,.7)'; g.lineWidth = s * 0.025; for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(x, y - s * 0.6, s * (0.06 + i * 0.06) * (1 + 0.2 * Math.sin(t * 6)), -0.8, 0.8); g.stroke(); g.beginPath(); g.arc(x, y - s * 0.6, s * (0.06 + i * 0.06) * (1 + 0.2 * Math.sin(t * 6)), Math.PI - 0.8, Math.PI + 0.8); g.stroke(); }
  },
  purse(g, x, y, s, t) {
    g.fillStyle = '#8a6a5a'; g.beginPath(); g.moveTo(x - s, y); g.lineTo(x - s * 0.2, y - s * 0.2); g.lineTo(x + s * 0.2, y - s * 0.2); g.lineTo(x + s, y); g.closePath(); g.fill();
    g.fillStyle = '#8a3a4a'; g.beginPath(); g.ellipse(x, y - s * 0.14, s * 0.13, s * 0.1, 0, 0, TAU); g.fill(); g.strokeStyle = '#ffd98a'; g.lineWidth = s * 0.02; g.beginPath(); g.moveTo(x - s * 0.06, y - s * 0.24); g.lineTo(x + s * 0.06, y - s * 0.24); g.stroke();
    g.fillStyle = 'rgba(255,230,160,.8)'; star4(g, x + s * 0.12, y - s * 0.28, s * 0.05 * (1 + Math.sin(t * 3)));
    g.strokeStyle = '#5a4a3a'; g.lineWidth = s * 0.03; g.beginPath(); g.arc(x + s * 0.75, y - s * 0.12, s * 0.12, 0, TAU); g.stroke();
  },
  hives(g, x, y, s, t) {
    g.fillStyle = '#5a4a4a'; g.beginPath(); g.moveTo(x - s, y); g.quadraticCurveTo(x, y - s * 0.9, x + s, y - s * 0.4); g.lineTo(x + s, y); g.closePath(); g.fill();
    for (const [px, py] of [[0.2, 0.55], [0.5, 0.52]]) { g.fillStyle = '#d9a64a'; roundRect(g, x + px * s - s * 0.1, y - py * s - s * 0.18, s * 0.2, s * 0.18, s * 0.06); g.fill(); }
    g.fillStyle = '#ffd36a'; for (let i = 0; i < 6; i++) g.fillRect(x + s * 0.35 + Math.sin(t * 3 + i * 2) * s * 0.25, y - s * 0.8 + Math.cos(t * 2.4 + i) * s * 0.1, s * 0.025, s * 0.025);
    figure(g, x - s * 0.6, y, s * 0.45, '#6a5a4a', { bob: bob(t, 0.5), hair: '#ddd' });
  },
  barn(g, x, y, s, t) {
    g.fillStyle = '#2a3a6a'; g.fillRect(x - s, y - s * 0.1, s * 2, s * 0.1);
    house(g, x + s * 0.5, y - s * 0.1, s * 0.7, 0, '#5a3030');
    const fl = g.createRadialGradient(x + s * 0.5, y - s * 0.6, 0, x + s * 0.5, y - s * 0.6, s * 0.6); fl.addColorStop(0, 'rgba(255,170,70,.85)'); fl.addColorStop(1, 'rgba(255,120,40,0)');
    g.fillStyle = fl; g.beginPath(); g.arc(x + s * 0.5, y - s * 0.6, s * (0.55 + 0.05 * Math.sin(t * 7)), 0, TAU); g.fill();
    figure(g, x - s * 0.6, y - s * 0.1, s * 0.45, '#4a4a6a', { bob: bob(t) });
  },
};

// ---------------------------------------------------------------- garden pieces
export function wall(g, x, y, w, h, kind, t, light = 1) {
  g.fillStyle = '#8a7a8a'; g.fillRect(x - w / 2, y - h, w, h);
  g.strokeStyle = 'rgba(40,20,50,.35)'; g.lineWidth = 1;
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) { g.strokeRect(x - w / 2 + c * w / 4 + (r % 2) * w / 8, y - h + r * h / 4, w / 4, h / 4); }
  g.fillStyle = '#6a5a6a'; g.fillRect(x - w / 2 - 2, y - h - 4, w + 4, 5);
  if (kind === 'gate') {
    g.fillStyle = `rgba(255,220,150,${0.5 + 0.3 * light})`; g.beginPath(); g.moveTo(x - w * 0.2, y); g.lineTo(x - w * 0.2, y - h * 0.55); g.arc(x, y - h * 0.55, w * 0.2, Math.PI, TAU); g.lineTo(x + w * 0.2, y); g.closePath(); g.fill();
    g.save(); g.translate(x + w * 0.2, y); g.scale(-0.35, 1); g.fillStyle = '#9a6a3a'; g.fillRect(0, -h * 0.72, w * 0.4, h * 0.72); g.restore();
  } else if (kind === 'door') {
    g.fillStyle = '#5a3424'; g.beginPath(); g.moveTo(x - w * 0.2, y); g.lineTo(x - w * 0.2, y - h * 0.55); g.arc(x, y - h * 0.55, w * 0.2, Math.PI, TAU); g.lineTo(x + w * 0.2, y); g.closePath(); g.fill();
    g.fillStyle = '#c9a050'; g.beginPath(); g.arc(x + w * 0.1, y - h * 0.35, 2, 0, TAU); g.fill();
  }
}
export function ornament(g, kind, x, y, s, t) {
  const glow = (r, a = 0.45) => { const gr = g.createRadialGradient(x, y - s * 0.6, 0, x, y - s * 0.6, r); gr.addColorStop(0, `rgba(255,200,110,${a})`); gr.addColorStop(1, 'rgba(255,200,110,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y - s * 0.6, r, 0, TAU); g.fill(); };
  if (kind === 'lamp' || kind === 'bolt' || kind === 'lock') {
    glow(s * 1.2 * (1 + 0.05 * Math.sin(t * 3)));
    g.fillStyle = '#3a2a3a'; g.fillRect(x - s * 0.04, y - s * 0.8, s * 0.08, s * 0.8);
    g.fillStyle = '#ffcf7a'; roundRect(g, x - s * 0.14, y - s * 1.05, s * 0.28, s * 0.3, 4); g.fill();
  } else if (kind === 'chest' || kind === 'coins' || kind === 'scales') {
    glow(s * 0.9, 0.3);
    g.fillStyle = '#7a4a2a'; g.fillRect(x - s * 0.3, y - s * 0.3, s * 0.6, s * 0.3); g.fillStyle = '#c99a3a'; g.fillRect(x - s * 0.3, y - s * 0.34, s * 0.6, s * 0.06);
    for (let i = 0; i < 4; i++) coin(g, x - s * 0.2 + i * s * 0.13, y - s * 0.38 - (i % 2) * s * 0.05, s * 0.14);
  } else if (kind === 'table') {
    glow(s * 1.4, 0.35);
    g.fillStyle = '#7a4a2a'; g.fillRect(x - s * 0.7, y - s * 0.34, s * 1.4, s * 0.08); g.fillRect(x - s * 0.62, y - s * 0.3, s * 0.06, s * 0.3); g.fillRect(x + s * 0.56, y - s * 0.3, s * 0.06, s * 0.3);
    for (let i = 0; i < 5; i++) { g.fillStyle = ['#e05a4a', '#f2c14e', '#9ad08a', '#e8a0c0', '#ffd98a'][i]; g.beginPath(); g.arc(x - s * 0.5 + i * s * 0.25, y - s * 0.4, s * 0.06, 0, TAU); g.fill(); }
  } else if (kind === 'urn' || kind === 'jar' || kind === 'honey' || kind === 'bricks') {
    glow(s * 0.8, 0.25);
    g.fillStyle = kind === 'honey' ? '#e0a03a' : kind === 'bricks' ? '#a8584a' : '#c8885a'; g.beginPath(); g.ellipse(x, y - s * 0.3, s * 0.22, s * 0.3, 0, 0, TAU); g.fill();
    g.fillStyle = '#ffd98a'; g.fillRect(x - s * 0.22, y - s * 0.38, s * 0.44, s * 0.05);
  } else { // banner, bird, post, fleece, cushion: a silk awning on a pole
    glow(s, 0.3);
    g.fillStyle = '#5a3a4a'; g.fillRect(x - s * 0.03, y - s, s * 0.06, s);
    g.fillStyle = { banner: '#c8485a', bird: '#e0b070', post: '#8a6a9a', fleece: '#efe6dc', cushion: '#d07aa0' }[kind] ?? '#c8485a';
    g.beginPath(); g.moveTo(x + s * 0.03, y - s); g.quadraticCurveTo(x + s * 0.4, y - s * (0.92 + 0.04 * Math.sin(t * 2)), x + s * 0.5, y - s * 0.7); g.lineTo(x + s * 0.03, y - s * 0.66); g.closePath(); g.fill();
  }
}
export function weed(g, x, y, s, t) {
  g.strokeStyle = '#4a6a3a'; g.lineWidth = Math.max(1.2, s * 0.06);
  for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i - 2) * 0.35 + Math.sin(t + i + x) * 0.08; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * s * 0.3, y + Math.sin(a) * s * 0.5, x + Math.cos(a) * s * 0.6, y + Math.sin(a) * s * 0.8); g.stroke(); }
  g.fillStyle = '#6a3a4a'; g.beginPath(); g.arc(x + s * 0.2, y - s * 0.6, s * 0.06, 0, TAU); g.fill();
}
export function fountain(g, x, y, s, t) {
  const gr = g.createRadialGradient(x, y - s * 0.4, 0, x, y - s * 0.4, s * 1.6); gr.addColorStop(0, 'rgba(255,210,120,.45)'); gr.addColorStop(1, 'rgba(255,210,120,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y - s * 0.4, s * 1.6, 0, TAU); g.fill();
  g.fillStyle = '#c9a050'; g.beginPath(); g.ellipse(x, y, s * 0.8, s * 0.22, 0, 0, TAU); g.fill(); g.fillStyle = '#e8c070'; g.beginPath(); g.ellipse(x, y - s * 0.04, s * 0.66, s * 0.15, 0, 0, TAU); g.fill();
  g.fillStyle = '#c9a050'; g.fillRect(x - s * 0.06, y - s * 0.7, s * 0.12, s * 0.66);
  g.fillStyle = 'rgba(220,240,255,.7)'; for (let i = 0; i < 10; i++) { const k = (t * 0.7 + i / 10) % 1, a = i * TAU / 10; g.beginPath(); g.arc(x + Math.cos(a) * s * 0.5 * k, y - s * 0.7 + s * (k * k * 0.7 - k * 0.15), s * 0.03, 0, TAU); g.fill(); }
}

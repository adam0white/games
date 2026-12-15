// The animals of the Garden look: every species as one faceted solid, built in code from the same data art.js draws from
// (kind, colours and the flags in F.f). +x is forward, y is up, the body radius is 1. The part helpers, the enamel shells
// and the faces come from the Hillfall experiment (models.js there). aMove says how the shader moves a vertex:
// -1 and 1 are the two leg sets, 2 a wing, 3 a tail, 4 a snake's body.
import * as THREE from '../kitchen/vendor/r187/three.module.js';
import { mergeGeometries } from '../kitchen/vendor/r187/BufferGeometryUtils.js';

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const ball = new THREE.SphereGeometry(1, 9, 6), big = new THREE.SphereGeometry(1, 14, 9), bead = new THREE.SphereGeometry(1, 6, 4), gem = new THREE.OctahedronGeometry(1);
const INK = '#21172b', CREAM = '#fff3c4', WHITE = '#ffffff', SIDES = [-1, 1];
const hsl = {}, tint = new THREE.Color();
// The flat looks use many near-black and grey-brown colours. Lit enamel needs more colour in the dark ones to show its facets.
export function vivid(hex, lift = 0) {
  tint.set(hex).getHSL(hsl, THREE.SRGBColorSpace);
  const s = hsl.s < 0.08 ? hsl.s : Math.min(0.95, hsl.s * 1.3 + 0.04), l = hsl.l < 0.34 ? 0.15 + hsl.l * 0.56 : hsl.l;
  return tint.setHSL(hsl.h, s, Math.min(0.97, Math.max(0.04, l + lift)), THREE.SRGBColorSpace).getStyle();
}
// paint(x, y, z) may give a triangle its own colour: stripes, a pale belly.
function part(geo, color, { p = [0, 0, 0], r = [0, 0, 0], s = 1, move = 0, paint = null } = {}) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone(); g.deleteAttribute('uv');
  const n = g.attributes.position.count, rgb = new Float32Array(n * 3), at = g.attributes.position, base = new THREE.Color(color), c = new THREE.Color();
  for (let i = 0; i < n; i += 3) {
    const own = paint?.((at.getX(i) + at.getX(i + 1) + at.getX(i + 2)) / 3, (at.getY(i) + at.getY(i + 1) + at.getY(i + 2)) / 3, (at.getZ(i) + at.getZ(i + 1) + at.getZ(i + 2)) / 3);
    if (own) c.set(own); else c.copy(base);
    for (let k = 0; k < 3; k++) c.toArray(rgb, (i + k) * 3);
  }
  M.compose(V.set(...p), Q.setFromEuler(E.set(...r)), typeof s === 'number' ? S.setScalar(s) : S.set(...s)); g.applyMatrix4(M);
  g.setAttribute('color', new THREE.BufferAttribute(rgb, 3)); g.setAttribute('aMove', new THREE.BufferAttribute(new Float32Array(n).fill(move), 1));
  return g;
}
function rod(a, b, r0, r1, color, move = 0) {
  const axis = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), g = new THREE.CylinderGeometry(r1, r0, axis.length(), 6, 1, false);
  g.applyQuaternion(Q.setFromUnitVectors(UP, axis.normalize())); return part(g, color, { p: a.map((v, i) => (v + b[i]) / 2), move });
}
function fin(pts, color, move = 0, thick = 0.05) { // a flat shape as a thin ridge: a fan over its middle, seen from both sides
  const n = pts.length, mid = [0, 1, 2].map(k => pts.reduce((v, p) => v + p[k], 0) / n), pos = [];
  for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; pos.push(...a, ...b, mid[0], mid[1] + thick, mid[2], ...b, ...a, mid[0], mid[1] - thick, mid[2]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length), 3));
  return part(g, color, { move });
}
// Big cream eyes, high on the head, so they read from the tilted camera as well as in a portrait.
function eyes(p, x, y, w, out = 0.5, size = 1, iris = '#100f22') {
  for (const d of SIDES) {
    p.push(part(bead, CREAM, { p: [x + w * 0.5, y + w * 0.42, d * w * out], s: [w * 0.34 * size, w * 0.42 * size, w * 0.34 * size] }));
    p.push(part(bead, iris, { p: [x + w * (0.5 + 0.2 * size), y + w * (0.42 + 0.08 * size), d * w * (out + 0.03)], s: [w * 0.2 * size, w * 0.29 * size, w * 0.23 * size] }));
    p.push(part(gem, WHITE, { p: [x + w * (0.5 + 0.36 * size), y + w * (0.42 + 0.26 * size), d * w * (out - 0.05)], s: w * 0.1 * size }));
  }
}

function bug(f, c, d, e, skin, C) {
  const p = [], legs = vivid(d, -0.06), pairs = (f.legs || 6) / 2, long = f.long ? 1.3 : 1, wide = f.wide ? 1.3 : 1, spider = f.bare && f.fat, y = 0.46;
  for (let i = 0; i < pairs; i++) for (const s of SIDES) {
    const x = -0.35 + 0.8 * i / (pairs - 1), lean = (i - (pairs - 1) / 2) * 0.42, move = i % 2 ? s : -s, knee = [x + lean * 0.6, spider ? 0.95 : 0.66, s * 0.72 * wide], foot = [x + lean * 1.3, 0.02, s * 1.2 * wide];
    p.push(rod([x * 0.6, y, s * 0.15], knee, 0.11, 0.085, legs, move), rod(knee, foot, 0.095, 0.035, legs, move));
  }
  const stripe = f.stripes ? x => Math.sin(x * 9 + 0.6) > 0.15 : null, band = skin?.p === 'stripes' ? x => Math.sin(x * 8) > 0.45 : null;
  const belly = vivid(c, -0.12), dark = vivid(d), fat = f.fat || f.round ? 1.2 : 1;
  const coat = (x, yy) => stripe?.(x) ? dark : band?.(x) && yy > -0.3 ? CREAM : yy < -0.35 ? belly : null;
  if (f.round) { // a beetle: twin shells with a seam, a pale spot on each shoulder
    p.push(part(ball, dark, { p: [-0.5, 0.5, 0], s: [0.86, 0.44, 0.6] }));
    for (const s of SIDES) p.push(part(ball, C, { p: [-0.56, 0.62, s * 0.29], s: [0.84, 0.5, 0.36] }), part(bead, vivid(e), { p: [-0.22, 1.02, s * 0.34], s: [0.15, 0.08, 0.12] }), part(bead, vivid(e), { p: [-0.78, 1.04, s * 0.36], s: [0.12, 0.07, 0.1] }));
    p.push(rod([0.75, 0.72, 0], [1.2, 1.12, 0], 0.13, 0.05, '#d48740'));
  } else {
    p.push(part(big, C, { p: [-0.75 * long, spider ? 0.68 : 0.56, 0], s: [0.64 * long, 0.5 * fat, 0.5 * fat], paint: coat }));
    if (!f.stripes && !f.wide) p.push(part(gem, f.long ? vivid(e) : spider ? vivid(e) : '#ffcd6a', { p: [-0.75 * long, (spider ? 0.68 : 0.56) + 0.47 * fat, 0], s: [0.2, 0.07, 0.13] }));
  }
  if (skin?.p === 'spots') for (const [x, z] of [[-1, -0.2], [-0.65, 0.25], [-0.75, -0.3], [-0.4, 0.05]]) p.push(part(bead, CREAM, { p: [x, 0.98, z], s: [0.11, 0.06, 0.11] }));
  p.push(part(ball, f.wide ? C : dark, { p: [0, 0.48, 0], s: f.wide ? [0.78, 0.42, 0.92] : [0.42 * long, 0.34, 0.36] }));
  if (!f.wide && !f.round) p.push(part(bead, C, { p: [0.02, 0.62, 0], s: [0.36 * long, 0.28, 0.33] }));
  const hx = f.wide ? 0.5 : 0.64 * long, w = f.wide ? 0.4 : 0.45;
  p.push(part(ball, f.long ? C : vivid(c, -0.05), { p: [hx, 0.66, 0], s: [w * 0.92, w * 0.86, w], paint: (x, yy) => yy < -0.45 ? belly : null }));
  eyes(p, hx - w * 0.04, 0.72, w, 0.52, 1.12);
  if (spider) for (const s of SIDES) p.push(part(bead, CREAM, { p: [hx + 0.36, 0.72, s * 0.1], s: 0.075 }), part(bead, INK, { p: [hx + 0.42, 0.73, s * 0.1], s: 0.05 }));
  if (!f.bare) for (const s of SIDES) { const a = [hx + 0.1, 1.02, s * 0.16], b = [hx + 0.36, 1.46, s * 0.36], t = [hx + 0.78, 1.42, s * 0.46]; p.push(rod(a, b, 0.045, 0.036, INK), rod(b, t, 0.036, 0.026, INK), part(bead, '#ffba41', { p: t, s: 0.085 })); }
  if (f.pin) for (const s of SIDES) p.push(rod([hx + 0.26, 0.5, s * 0.22], [hx + 0.6, 0.42, s * 0.28], 0.1, 0.07, '#eeac56'), rod([hx + 0.6, 0.42, s * 0.28], [hx + 0.8, 0.42, s * 0.07], 0.075, 0.01, CREAM));
  if (f.claws) for (const s of SIDES) { const el = [0.95 * long, 0.5, s * 0.82], at = [1.32 * long, 0.5, s * 0.6]; p.push(rod([0.35, 0.5, s * 0.24], el, 0.11, 0.1, dark), part(ball, C, { p: at, s: [0.36, 0.2, 0.22], r: [0, s * 0.5, 0] }), rod([at[0] + 0.2, 0.52, at[2] - s * 0.02], [at[0] + 0.58, 0.5, at[2] - s * 0.22], 0.1, 0.01, CREAM), rod([at[0] + 0.2, 0.52, at[2] + s * 0.14], [at[0] + 0.52, 0.5, at[2] + s * 0.02], 0.09, 0.01, vivid(c, 0.1))); }
  if (f.sting) { const t = [[-1.2, 0.6, 0], [-1.75, 0.95, 0], [-1.85, 1.5, 0], [-1.45, 1.9, 0]]; for (let i = 0; i < 3; i++) p.push(rod(t[i], t[i + 1], 0.2 - i * 0.02, 0.18 - i * 0.02, C), part(bead, C, { p: t[i + 1], s: 0.2 - i * 0.02 })); p.push(rod([-1.45, 1.9, 0], [-1.08, 1.75, 0], 0.15, 0.01, dark)); }
  if (f.wings) for (const s of SIDES) { p.push(fin([[0.1, 0.9, s * 0.15], [-0.15, 1, s * 1.35], [-0.6, 1, s * 1.5], [-0.75, 0.95, s * 0.8]], '#dcf6ff', 2), fin([[-0.1, 0.86, s * 0.12], [-0.75, 0.92, s * 0.95], [-1.15, 0.92, s * 0.75], [-0.7, 0.9, s * 0.2]], '#b9e9f2', 2)); p.push(rod([-1.35, 0.56, 0], [-1.75, 0.5, 0], 0.11, 0.01, INK)); }
  if (skin?.p === 'crown') for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283; p.push(rod([hx - 0.06 + Math.cos(a) * 0.17, 1.02, Math.sin(a) * 0.17], [hx - 0.06 + Math.cos(a) * 0.25, 1.34, Math.sin(a) * 0.25], 0.1, 0.015, '#ffd23a')); }
  return p;
}

function quad(f, c, d, e, skin, C) {
  const p = [], dark = vivid(d), light = vivid(e), belly = vivid(c, 0.12), up = f.liz && (f.bigHead || f.snout && f.tail === 'long'), low = !up && (f.liz || f.frog || f.shell), // up: T-Rex and Raptor stand on two legs
     wz = f.wide ? 0.78 : f.liz ? 0.46 : 0.6, by = low ? 0.5 : up ? 1.1 : 0.92, bx = f.liz ? 1.12 : 1;
  // tail
  if (f.tail === 'thin' || f.tail === 'tuft') { p.push(rod([-0.85, by + 0.2, 0], [-1.45, by + 0.1, 0], 0.09, 0.07, dark, 3), rod([-1.45, by + 0.1, 0], [-1.9, by + 0.35, 0], 0.07, 0.04, dark, 3)); if (f.tail === 'tuft') p.push(part(bead, light, { p: [-1.95, by + 0.4, 0], s: 0.2, move: 3 })); }
  if (f.tail === 'long') p.push(rod([-0.8, by + 0.1, 0], [-1.6, by, 0], f.liz ? 0.26 : 0.14, 0.12, C, 3), rod([-1.6, by, 0], [-2.3, by + (f.liz ? -0.2 : 0.35), 0], 0.12, f.liz ? 0.02 : 0.09, f.liz ? C : dark, 3));
  if (f.tail === 'bushy') p.push(part(ball, C, { p: [-1.4, by + 0.45, 0], s: [0.62, 0.32, 0.3], r: [0, 0, -0.6], move: 3 }), part(bead, f.neck ? CREAM : light, { p: [-1.8, by + 0.75, 0], s: 0.25, move: 3 }));
  if (f.tail === 'stub') p.push(part(bead, f.ears === 'long' ? WHITE : dark, { p: [-1 * bx, by + 0.22, 0], s: 0.2 }));
  if (f.tail === 'thick') p.push(rod([-0.7, by, 0], [-1.6, by - 0.05, 0], 0.42, 0.24, C, 3), rod([-1.6, by - 0.05, 0], [-2.45, by - 0.25, 0], 0.24, 0.02, C, 3));
  // legs
  for (const [x, s, move] of [[0.55, -1, 1], [0.55, 1, -1], [-0.58, -1, -1], [-0.58, 1, 1]]) {
    if (up) { if (x > 0) p.push(rod([0.8, by, s * 0.34], [1.12, by - 0.28, s * 0.42], 0.1, 0.07, dark), rod([1.12, by - 0.28, s * 0.42], [1.34, by - 0.2, s * 0.38], 0.07, 0.015, CREAM)); else p.push(part(ball, C, { p: [-0.12, by - 0.22, s * 0.42], s: [0.42, 0.44, 0.24] }), rod([-0.2, by - 0.45, s * 0.46], [-0.02, 0.1, s * 0.5], 0.2, 0.13, dark, move), part(bead, dark, { p: [0.14, 0.09, s * 0.5], s: [0.36, 0.1, 0.2], move })); }
    else if (low) { const reach = f.frog && x < 0 ? 1 : 0.92, z = s * reach * (f.shell ? 0.88 : 0.9); if (f.frog && x < 0) p.push(part(ball, C, { p: [-0.5, 0.42, s * 0.62], s: [0.5, 0.34, 0.24] })); p.push(rod([x, by, s * 0.3], [x + 0.08, 0.34, z * 0.8], 0.17, 0.13, dark, move), rod([x + 0.08, 0.34, z * 0.8], [x + 0.14, 0.05, z], 0.13, 0.1, dark, move), part(bead, dark, { p: [x + 0.24, 0.07, z], s: [0.24, 0.08, 0.17], move })); }
    else { const tall = f.neck ? 0.11 : f.wide ? 0.23 : 0.16; p.push(rod([x, by, s * wz * 0.6], [x, 0.1, s * wz * 0.72], tall * 1.25, tall, f.stripes && !f.tusks ? C : dark, move), part(bead, f.tusks || f.ears === 'long' ? C : INK, { p: [x + 0.06, 0.1, s * wz * 0.72], s: [tall * 1.45, 0.12, tall * 1.25], move })); }
  }
  if (f.arms) for (const s of SIDES) p.push(rod([0.5, by + 0.2, s * 0.6], [0.95, 0.3, s * 0.92], 0.28, 0.22, C, s), part(ball, f.snout ? light : dark, { p: [1.02, 0.2, s * 0.94], s: [0.3, 0.2, 0.25], move: s }));
  // body
  const stripes = f.stripes ? (x, y) => y > -0.35 && Math.sin(x * 11 + 1) > 0.35 : null;
  p.push(part(big, C, { p: [0, by, 0], s: [bx, low ? 0.46 : f.wide ? 0.7 : 0.58, wz], paint: (x, y, z) => stripes?.(x, y) ? dark : f.headStripe && y > 0.3 && Math.abs(z) < 0.34 ? light : y < -0.45 ? belly : null }));
  const top = by + (low ? 0.44 : f.wide ? 0.68 : 0.56);
  if (f.spots) for (const [x, z] of [[-0.6, -0.5], [-0.2, 0.45], [0.2, -0.5], [0.5, 0.4], [-0.65, 0.4], [-0.1, -0.05], [0.55, -0.15]]) { const k = Math.sqrt(Math.max(0, 1 - x * x - z * z)); p.push(part(bead, f.frog ? light : dark, { p: [x * bx, by + (top - by) * k + 0.02, z * wz], s: [0.15, 0.09, 0.13] })); }
  if (f.shell) { p.push(part(big, dark, { p: [-0.06, 0.62, 0], s: [0.98, 0.72, 0.86], paint: (x, y, z) => Math.sin(x * 6.5) * Math.cos(z * 6) > 0.25 && y > 0.1 ? light : null }), part(ball, light, { p: [-0.06, 0.42, 0], s: [1.06, 0.16, 0.95] })); }
  if (f.spikes) for (let i = 0; i < 26; i++) { const a = i * 2.4, k = Math.sqrt((i + 0.5) / 26), x = -0.15 + Math.cos(a) * k * 0.8, z = Math.sin(a) * k * 0.55, up = by + 0.5 * Math.sqrt(1 - k * k * 0.8); p.push(rod([x, up, z], [x * 1.25 - 0.42, up + 0.55, z * 1.75], 0.1, 0.012, i % 3 ? light : dark)); }
  // head
  const hr = (f.bigHead ? 0.6 : 0.48) * (f.liz ? 0.86 : 1), hx = f.neck ? 1.35 : up ? 1.08 : f.liz ? 1.22 : f.frog ? 0.82 : 1.05, hy = f.neck ? 2.35 : low ? by + 0.2 : up ? by + 0.72 : by + 0.42;
  if (up) p.push(rod([0.6, by + 0.05, 0], [hx - 0.06, hy, 0], 0.42, 0.3, C));
  if (f.neck) p.push(rod([0.65, by + 0.2, 0], [hx - 0.08, hy, 0], 0.3, 0.2, f.tail === 'bushy' ? light : C));
  if (f.mane === 2) for (let i = 0; i < 11; i++) { const a = i / 11 * 6.283; p.push(part(bead, i % 2 ? vivid(e, 0.06) : light, { p: [hx - 0.22, hy + Math.sin(a) * hr * 1.1, Math.cos(a) * hr * 1.15], s: [0.34, 0.33, 0.33] })); }
  else if (f.mane) for (let i = 0; i < 5; i++) p.push(part(gem, dark, { p: [hx - 0.25 - i * 0.28, Math.max(top, hy + hr * 0.85 - i * 0.13), 0], s: [0.22, 0.24, 0.11] }));
  p.push(part(ball, C, { p: [hx, hy, 0], s: [hr * 1.02, hr * 0.92, hr], paint: (x, y, z) => f.headStripe ? (Math.abs(z) < 0.35 || Math.abs(z) > 0.8 ? light : null) : stripes && y > 0.5 && Math.sin(x * 9) > 0.3 ? dark : null }));
  const nose = (x, y, s = 0.09) => p.push(part(bead, INK, { p: [x, y, 0], s }));
  if (f.liz) { const L = f.bigHead ? 0.7 : 0.62; p.push(part(ball, C, { p: [hx + hr * 0.95, hy - 0.06, 0], s: [L * hr / 0.5, hr * 0.48, hr * 0.62] }), part(ball, belly, { p: [hx + hr * 0.85, hy - hr * 0.42, 0], s: [L * hr / 0.54, hr * 0.22, hr * 0.55] })); if (f.bigHead || f.tail === 'thick') for (const s of SIDES) for (let i = 0; i < 4; i++) p.push(part(gem, CREAM, { p: [hx + hr * (0.9 + i * 0.32), hy - hr * 0.3, s * hr * (0.56 - i * 0.07)], s: [0.06, 0.12, 0.05] })); }
  else if (f.frog) p.push(part(ball, light, { p: [hx + 0.12, hy - hr * 0.42, 0], s: [hr * 0.98, hr * 0.35, hr * 1.02] }));
  else if (f.trunk) { const t = [[hx + hr * 0.7, hy - 0.05, 0], [hx + hr * 1.35, hy - 0.6, 0], [hx + hr * 1.6, 0.42, 0], [hx + hr * 2.15, 0.3, 0]]; for (let i = 0; i < 3; i++) p.push(rod(t[i], t[i + 1], 0.22 - i * 0.04, 0.18 - i * 0.04, C), part(bead, C, { p: t[i + 1], s: 0.18 - i * 0.04 })); }
  else if (f.neck && f.tail === 'bushy') p.push(rod([hx + hr * 0.7, hy - 0.02, 0], [hx + hr * 1.7, hy - 0.1, 0], 0.2, 0.05, '#f2b63a'));
  else { const m = f.snout || f.bigHead ? 1.25 : 0.95; p.push(part(ball, f.headStripe ? WHITE : f.arms && !f.snout ? vivid(e) : f.snout || f.bigHead || f.tusks ? light : belly, { p: [hx + hr * 0.82, hy - hr * 0.3, 0], s: [hr * 0.55 * m, hr * 0.42, hr * (f.bigHead ? 0.82 : 0.56)] })); nose(hx + hr * (0.82 + 0.5 * m), hy - hr * 0.1, f.bigHead ? 0.12 : 0.1); }
  // ears, horns, teeth
  if (f.bigEars) for (const s of SIDES) p.push(part(ball, dark, { p: [hx - 0.22, hy + 0.12, s * 0.75], s: [0.12, 0.52, 0.46], r: [0, s * 0.45, 0] }), part(ball, '#e8a6a0', { p: [hx - 0.13, hy + 0.1, s * 0.77], s: [0.08, 0.36, 0.3], r: [0, s * 0.45, 0] }));
  if (f.ears === 'long') for (const s of SIDES) p.push(part(ball, C, { p: [hx - 0.3, hy + 0.72, s * 0.24], s: [0.12, 0.56, 0.16], r: [0, 0, 0.35] }), part(ball, '#f2a6b0', { p: [hx - 0.2, hy + 0.7, s * 0.25], s: [0.08, 0.42, 0.09], r: [0, 0, 0.35] }));
  if (f.ears === 'flop') for (const s of SIDES) p.push(part(ball, dark, { p: [hx - 0.08, hy + 0.08, s * hr * 1.02], s: [0.22, 0.38, 0.1], r: [s * 0.25, 0, 0] }));
  if (f.ears === 'round') for (const s of SIDES) p.push(part(bead, dark, { p: [hx - 0.1, hy + hr * 0.82, s * hr * 0.74], s: [0.12, 0.2, 0.2] }), part(bead, '#e8a6a0', { p: [hx - 0.02, hy + hr * 0.82, s * hr * 0.74], s: [0.08, 0.13, 0.13] }));
  if (f.ears === 'point') for (const s of SIDES) p.push(rod([hx - 0.1, hy + hr * 0.6, s * hr * 0.58], [hx - 0.16, hy + hr * 1.65, s * hr * 0.85], 0.21, 0.01, dark), rod([hx - 0.02, hy + hr * 0.68, s * hr * 0.58], [hx - 0.07, hy + hr * 1.35, s * hr * 0.77], 0.13, 0.01, '#e8a6a0'));
  if (f.antlers) for (const s of SIDES) { const a = [hx - 0.1, hy + 0.35, s * 0.18], b = [hx - 0.25, hy + 0.95, s * 0.62], t = [hx + 0.08, hy + 1.45, s * 0.82]; p.push(rod(a, b, 0.085, 0.07, light), rod(b, t, 0.07, 0.02, light), rod(b, [hx - 0.65, hy + 1.35, s * 0.7], 0.065, 0.02, light), rod([hx - 0.18, hy + 0.65, s * 0.4], [hx + 0.25, hy + 0.95, s * 0.42], 0.06, 0.02, light)); }
  if (f.tusks) for (const s of SIDES) p.push(f.ears === 'round' ? rod([hx + hr * 0.95, hy - hr * 0.4, s * 0.16], [hx + hr * 0.98, hy - hr * 1.5, s * 0.15], 0.085, 0.01, CREAM) : rod([hx + hr * 0.7, hy - hr * 0.45, s * hr * 0.55], [hx + hr * 1.75, hy - hr * 0.1, s * hr * 0.7], 0.1, 0.015, CREAM));
  if (f.frog) { for (const s of SIDES) p.push(part(bead, C, { p: [hx - 0.02, hy + hr * 0.7, s * hr * 0.62], s: 0.23 })); eyes(p, hx - 0.06, hy + hr * 0.45, hr, 0.64, 1.1); }
  else eyes(p, hx - hr * 0.06, hy + hr * (f.trunk ? 0.15 : 0.08), hr, f.liz ? 0.6 : 0.5, f.arms && f.snout ? 0.6 : f.trunk || f.bigHead ? 0.85 : 1.02);
  return p;
}

function bird(f, c, d, e, skin, C) { // in the air: the body is at height 1.1 and the shadow stays on the ground
  const p = [], dark = vivid(d), light = vivid(e), y = 1.1, span = f.round ? 1.6 : 2.1, gold = '#f2b63a';
  if (f.longTail) p.push(rod([-0.6, y, 0], [-1.6, y, 0], 0.22, 0.14, C, 3), rod([-1.6, y, 0], [-2.5, y + 0.1, 0], 0.14, 0.05, C, 3), part(gem, light, { p: [-2.6, y + 0.1, 0], s: [0.3, 0.12, 0.22], move: 3 }));
  else p.push(fin([[-0.45, y, -0.2], [-1.5, y, -0.5], [-1.35, y, 0], [-1.5, y, 0.5], [-0.45, y, 0.2]], dark));
  if (f.four) for (const [x, s] of [[0.4, -1], [0.4, 1], [-0.5, -1], [-0.5, 1]]) p.push(rod([x, y, s * 0.35], [x - 0.15, y - 0.6, s * 0.5], 0.16, 0.12, C), part(bead, gold, { p: [x - 0.1, y - 0.62, s * 0.5], s: [0.18, 0.09, 0.13] }));
  for (const s of SIDES) {
    if (f.membrane) {
      p.push(fin([[0.45, y + 0.1, s * 0.15], [0.5, y + 0.15, s * span * 0.6], [0.1, y + 0.1, s * span], [-0.2, y + 0.1, s * span * 0.72], [-0.6, y + 0.1, s * span * 0.8], [-0.5, y + 0.1, s * span * 0.42], [-0.85, y + 0.1, s * span * 0.35], [-0.5, y + 0.05, s * 0.15]], dark, 2, 0.09));
      for (const t of [[0.1, span], [-0.6, span * 0.8], [-0.85, span * 0.35]]) p.push(rod([0.35, y + 0.14, s * 0.2], [t[0], y + 0.14, s * t[1]], 0.07, 0.025, light, 2));
    } else {
      p.push(fin([[0.45, y + 0.1, s * 0.15], [0.42, y + 0.15, s * span * 0.65], [0, y + 0.1, s * span], [-0.38, y + 0.1, s * span * 0.88], [-0.62, y + 0.1, s * span * 0.6], [-0.55, y + 0.05, s * 0.15]], dark, 2, 0.1));
      p.push(fin([[0.4, y + 0.2, s * 0.2], [0.36, y + 0.24, s * span * 0.55], [-0.05, y + 0.24, s * span * 0.6], [-0.2, y + 0.2, s * 0.2]], C, 2, 0.06));
      for (const k of [0.62, 0.8, 0.95]) p.push(fin([[0.02, y + 0.2, s * span * k], [-0.42, y + 0.16, s * span * (k + 0.02)], [-0.5, y + 0.16, s * span * (k - 0.1)], [-0.05, y + 0.2, s * span * (k - 0.08)]], light, 2, 0.03));
    }
  }
  p.push(part(big, C, { p: [0, y, 0], s: [f.four ? 1 : 0.88, f.round ? 0.62 : 0.46, f.round ? 0.62 : 0.46], paint: (x, yy) => yy < -0.2 ? light : null }));
  const hr = f.round ? 0.56 : 0.42, hx = 0.92, hy = y + 0.3, head = f.whiteHead ? light : C;
  p.push(part(ball, head, { p: [hx, hy, 0], s: [hr, hr * 0.94, hr] }));
  if (f.round) for (const s of SIDES) p.push(part(ball, light, { p: [hx + 0.24, hy + 0.06, s * 0.25], s: [0.3, 0.36, 0.3] }));
  if (f.horns) for (const s of SIDES) p.push(rod([hx - 0.05, hy + hr * 0.6, s * hr * 0.5], [hx - 0.7, hy + hr * 1.6, s * hr * 1.05], 0.12, 0.01, light));
  if (f.horns) for (let i = 0; i < 5; i++) p.push(part(gem, light, { p: [0.5 - i * 0.36, y + 0.5 - Math.abs(i - 1) * 0.04, 0], s: [0.15, 0.24, 0.06] }));
  if (f.ears) for (const s of SIDES) p.push(rod([hx - 0.05, hy + hr * 0.5, s * hr * 0.6], [hx - 0.1, hy + hr * 2, s * hr * 1], 0.2, 0.01, dark));
  if (f.crest) p.push(rod([hx - 0.1, hy + hr * 0.5, 0], [hx - hr * 2.5, hy + hr * 1.35, 0], 0.2, 0.01, light));
  if (f.membrane && !f.crest) p.push(part(ball, f.horns ? C : light, { p: [hx + hr * 0.82, hy - hr * 0.22, 0], s: [hr * (f.horns ? 0.75 : 0.45), hr * 0.42, hr * 0.52] }));
  else p.push(rod([hx + hr * 0.65, hy - 0.04, 0], [hx + hr * (f.crest && f.membrane ? 2.9 : 1.8), hy - 0.16, 0], hr * 0.42, 0.02, gold));
  eyes(p, hx - hr * 0.02, hy, hr, 0.52, f.round ? 1.3 : 1.05);
  for (const g of p) { const a = g.attributes.position, mv = g.attributes.aMove; for (let i = 0; i < a.count; i++) if (mv.getX(i) === 2) a.setY(i, a.getY(i) + Math.abs(a.getZ(i)) * 0.34); } // the wings rise to their tips, so they show from the side too
  return p;
}

function snake(f, c, d, e, skin, C) {
  const p = [], dark = vivid(d), light = vivid(e), belly = vivid(c, 0.14), n = f.grub ? 5 : f.long ? 18 : 13, gap = f.grub ? 0.36 : 0.32;
  for (let i = n - 1; i >= 1; i--) {
    const w = f.grub ? 0.5 : 0.44 * (1 - 0.7 * i / n), x = -i * gap + 0.5;
    p.push(part(ball, f.stripes && i % 3 === 0 || f.grub && i % 2 ? dark : C, { p: [x, w * 0.9, 0], s: [f.grub ? w * 0.8 : 0.3, w * 0.92, w], move: 4, paint: (a, y) => y < -0.5 ? belly : null }));
    if (f.crest && i < 10) p.push(part(gem, light, { p: [x, w * 1.85, 0], s: [0.15, 0.2, 0.05], move: 4 }));
    else if (!f.grub && i % 3 === 1 && i < n - 3) p.push(part(gem, light, { p: [x, w * 1.8, 0], s: [0.14, 0.05, w * 0.4], move: 4 }));
  }
  const heads = f.heads || 1;
  for (let h = 0; h < heads; h++) {
    const q = [], a = (h - (heads - 1) / 2) * 0.75, up = heads > 1 ? 1.15 : 0.62, x = heads > 1 ? 0.85 : 0.5;
    if (f.grub) q.push(part(ball, light, { p: [0.55, 0.48, 0], s: [0.34, 0.36, 0.38] }));
    else {
      q.push(rod([0, 0.38, 0], [x - 0.1, up, 0], 0.34, 0.26, C), part(ball, C, { p: [x, up, 0], s: [0.5, 0.36, 0.44] }), part(ball, belly, { p: [x + 0.14, up - 0.16, 0], s: [0.42, 0.18, 0.36] }));
      q.push(rod([x + 0.45, up - 0.1, 0], [x + 0.78, up - 0.12, 0], 0.035, 0.03, '#ff4a62')); for (const s of SIDES) q.push(rod([x + 0.78, up - 0.12, 0], [x + 0.95, up - 0.08, s * 0.1], 0.03, 0.01, '#ff4a62'));
      if (f.crest) q.push(rod([x - 0.05, up + 0.2, 0], [x - 0.5, up + 0.75, 0], 0.2, 0.01, light));
    }
    eyes(q, f.grub ? 0.5 : x - 0.02, f.grub ? 0.54 : up + 0.04, f.grub ? 0.32 : 0.42, 0.58, 1);
    for (const g of q) { if (a) g.rotateY(-a); p.push(g); }
  }
  return p;
}

const KINDS = { bug, quad, bird, snake }, made = new Map();
// The finished geometry of a species, made once. skin: the player's ant colour and pattern.
export function animalGeometry(F, skin = null) {
  const own = skin && F.role === 'ant' ? skin : null, key = F.name + (own ? own.c + own.p : '');
  let g = made.get(key);
  if (!g) { const c = own ? own.c : F.c, d = own ? '#1f1612' : F.d; g = mergeGeometries(KINDS[F.kind](F.f, c, d, F.e, own, vivid(c, F.kind === 'bug' ? 0.02 : 0))); g.computeVertexNormals(); g.computeBoundingBox(); made.set(key, g); }
  return { g, key };
}
// The enamel: flat facets, vertex colours, and the movement of legs, wings, tails and snakes. aAnim: x the walk phase, y a light flash, z how much it moves.
export function enamel(uTime) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.46, metalness: 0.04 });
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = uTime;
    sh.vertexShader = 'attribute float aMove;\nattribute vec3 aAnim;\nuniform float uTime;\n' + sh.vertexShader
      .replace('#include <color_vertex>', '#include <color_vertex>\n vColor.rgb += aAnim.y;')
      .replace('#include <begin_vertex>', MOVE);
  };
  return m;
}
const MOVE = `#include <begin_vertex>
 if (aMove > 3.5) { float k = clamp(0.5 - position.x, 0.0, 1.4); transformed.z += sin(aAnim.x * 4.0 + position.x * 2.2) * 0.3 * k; }
 else if (aMove > 2.5) { transformed.z += sin(aAnim.x * 5.0) * 0.24 * max(0.0, -position.x - 0.75); }
 else if (aMove > 1.5) { transformed.y += abs(position.z) * sin(uTime * 13.0 * aAnim.z + aAnim.x * 5.0) * 0.3; }
 else if (abs(aMove) > 0.5) { float sw = sin(aAnim.x * 6.0) * aMove; transformed.x += sw * 0.32 * max(0.0, 0.85 - position.y); transformed.y += max(0.0, sw) * 0.12 * step(position.y, 0.4); }`;
export { THREE, part, rod, ball, bead, gem };

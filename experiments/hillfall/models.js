// Hillfall models: every creature and prop is built here in code. No model files, no textures.
// Each creature is one merged geometry with three extra attributes the unit shader reads:
//   color  the painted colour,  aTeam  1 where the team colour shows,  aLeg  +1/-1 for legs (a walking pair), 2 for wings
import * as THREE from '../kitchen/vendor/r187/three.module.js';
import { mergeGeometries } from '../kitchen/vendor/r187/BufferGeometryUtils.js';

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3();
function part(geo, color, { p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1], team = 0, leg = 0 } = {}) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  g.deleteAttribute('uv');
  M.compose(V.set(...p), Q.setFromEuler(E.set(...r)), S.set(...(typeof s === 'number' ? [s, s, s] : s)));
  g.applyMatrix4(M);
  const n = g.attributes.position.count, c = new THREE.Color(color), col = new Float32Array(n * 3), tm = new Float32Array(n), lg = new Float32Array(n);
  for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; tm[i] = team; lg[i] = leg; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aTeam', new THREE.BufferAttribute(tm, 1)); g.setAttribute('aLeg', new THREE.BufferAttribute(lg, 1));
  return g;
}
const join = parts => { const g = mergeGeometries(parts); g.computeVertexNormals(); return g; };
const ball = (w = 8, h = 6) => new THREE.SphereGeometry(1, w, h);
const box = () => new THREE.BoxGeometry(1, 1, 1);
const cone = (seg = 6) => new THREE.ConeGeometry(1, 1, seg);
const cyl = (seg = 8, top = 1) => new THREE.CylinderGeometry(top, 1, 1, seg);

// six legs as bent sticks; alternate legs get opposite phase so the walk is a tripod gait
function legs(parts, color, { z = [0.28, 0, -0.28], reach = 0.5, y = 0.2, thick = 0.05 } = {}) {
  z.forEach((zz, i) => [-1, 1].forEach(side => {
    const leg = (i + (side > 0 ? 1 : 0)) % 2 ? 1 : -1;
    parts.push(part(box(), color, { p: [side * reach * 0.55, y, zz], r: [0, 0, side * -0.6], s: [reach * 0.75, thick, thick], leg }));
    parts.push(part(box(), color, { p: [side * reach * 1.0, y * 0.45, zz + (i - 1) * 0.06], r: [0, 0, side * 0.9], s: [reach * 0.6, thick, thick], leg }));
  }));
}
function ant({ dark = '#4a3226', scale = 1, head = 0.2, jaw = false, sac = null, stripe = true } = {}) {
  const p = [];
  p.push(part(ball(), dark, { p: [0, 0.3, -0.42], s: [0.26, 0.24, 0.36], team: sac ? 0 : 0.85 }));          // abdomen
  if (stripe && !sac) p.push(part(ball(), '#ffffff', { p: [0, 0.33, -0.5], s: [0.265, 0.2, 0.16], team: 1 }));
  p.push(part(ball(), dark, { p: [0, 0.27, 0], s: [0.17, 0.16, 0.24], team: 0.35 }));                          // thorax
  p.push(part(ball(), dark, { p: [0, 0.31, 0.36], s: [head, head * 0.9, head * 1.05], team: 0.2 }));           // head
  p.push(part(ball(6, 4), '#fff6d8', { p: [0.1, 0.38, 0.47], s: 0.05 }), part(ball(6, 4), '#fff6d8', { p: [-0.1, 0.38, 0.47], s: 0.05 }));
  p.push(part(box(), dark, { p: [0.08, 0.5, 0.52], r: [0.9, 0, 0.2], s: [0.025, 0.025, 0.3] }), part(box(), dark, { p: [-0.08, 0.5, 0.52], r: [0.9, 0, -0.2], s: [0.025, 0.025, 0.3] }));
  if (jaw) p.push(part(cone(4), '#e9d8b0', { p: [0.1, 0.27, 0.6], r: [1.57, 0, -0.5], s: [0.05, 0.24, 0.05] }), part(cone(4), '#e9d8b0', { p: [-0.1, 0.27, 0.6], r: [1.57, 0, 0.5], s: [0.05, 0.24, 0.05] }));
  if (sac) p.push(part(ball(), sac, { p: [0, 0.42, -0.5], s: [0.34, 0.33, 0.42] }), part(ball(6, 4), '#ffffff', { p: [0, 0.6, -0.42], s: [0.2, 0.1, 0.2], team: 1 }), part(cone(5), sac, { p: [0, 0.42, 0.56], r: [1.57, 0, 0], s: [0.07, 0.2, 0.07] }));
  legs(p, dark);
  const g = join(p); g.scale(scale, scale, scale); return g;
}
function beetle() {
  const p = [], dark = '#20181c';
  p.push(part(ball(10, 6), '#ffffff', { p: [0, 0.42, -0.1], s: [0.62, 0.5, 0.8], team: 0.9 }));      // shell
  p.push(part(box(), dark, { p: [0, 0.6, -0.1], s: [0.03, 0.62, 1.5] }));                             // wing seam
  p.push(part(ball(6, 4), '#ffe9a8', { p: [0.3, 0.72, -0.25], s: 0.1 }), part(ball(6, 4), '#ffe9a8', { p: [-0.3, 0.72, -0.25], s: 0.1 }), part(ball(6, 4), '#ffe9a8', { p: [0.26, 0.74, 0.25], s: 0.08 }), part(ball(6, 4), '#ffe9a8', { p: [-0.26, 0.74, 0.25], s: 0.08 }));
  p.push(part(ball(), dark, { p: [0, 0.36, 0.72], s: [0.34, 0.28, 0.3] }));                           // head
  p.push(part(cone(5), '#d9c9a0', { p: [0, 0.62, 1.02], r: [0.9, 0, 0], s: [0.09, 0.62, 0.09] }));    // horn
  p.push(part(cone(4), '#d9c9a0', { p: [0, 0.86, 1.2], r: [-0.3, 0, 0], s: [0.06, 0.22, 0.06] }));
  p.push(part(ball(6, 4), '#fff6d8', { p: [0.2, 0.44, 0.92], s: 0.06 }), part(ball(6, 4), '#fff6d8', { p: [-0.2, 0.44, 0.92], s: 0.06 }));
  legs(p, dark, { z: [0.5, 0, -0.5], reach: 0.8, y: 0.26, thick: 0.09 });
  return join(p);
}
function wasp(small = false) {
  const p = [], dark = '#1d1a16';
  if (small) { p.push(part(ball(6, 4), dark, { p: [0, 0, 0], s: [0.12, 0.1, 0.22], team: 0.6 })); }
  else {
    p.push(part(ball(), '#ffffff', { p: [0, 0, -0.45], s: [0.24, 0.22, 0.42], team: 1 }));
    p.push(part(cyl(8), dark, { p: [0, 0, -0.36], r: [1.57, 0, 0], s: [0.25, 0.09, 0.23] }), part(cyl(8), dark, { p: [0, 0, -0.6], r: [1.57, 0, 0], s: [0.2, 0.08, 0.19] }));
    p.push(part(cone(5), dark, { p: [0, -0.04, -0.98], r: [-1.57, 0, 0], s: [0.05, 0.3, 0.05] }));     // sting
    p.push(part(ball(), dark, { p: [0, 0.04, 0.02], s: [0.2, 0.19, 0.24], team: 0.3 }));
    p.push(part(ball(), '#f3b52e', { p: [0, 0.05, 0.36], s: [0.17, 0.16, 0.16] }));
    p.push(part(ball(6, 4), dark, { p: [0.11, 0.09, 0.44], s: [0.07, 0.09, 0.07] }), part(ball(6, 4), dark, { p: [-0.11, 0.09, 0.44], s: [0.07, 0.09, 0.07] }));
  }
  const w = small ? 0.3 : 0.75;
  for (const side of [-1, 1]) {
    p.push(part(ball(6, 3), '#eaf6ff', { p: [side * w * 0.62, 0.16, 0.02], r: [0, side * -0.35, 0], s: [w * 0.62, 0.012, w * 0.26], leg: 2 }));
    if (!small) p.push(part(ball(6, 3), '#eaf6ff', { p: [side * w * 0.45, 0.14, -0.22], r: [0, side * -0.8, 0], s: [w * 0.42, 0.012, w * 0.18], leg: 2 }));
  }
  return join(p);
}
export function unitGeometries() {
  return {
    worker: ant({ scale: 1.15, head: 0.17, dark: '#5a3c28' }),
    soldier: ant({ scale: 1.5, head: 0.26, jaw: true }),
    spitter: ant({ scale: 1.35, head: 0.18, sac: '#9be35a', dark: '#463826' }),
    beetle: beetle().scale(1.25, 1.25, 1.25), wasp: wasp(false).scale(1.4, 1.4, 1.4), gnat: wasp(true).scale(1.5, 1.5, 1.5),
  };
}

// ---- props. These use ordinary vertex colours (no team attribute) and are few, so each is a Group of meshes.
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0, flatShading: true, ...o });
const mesh = (geo, material, p = [0, 0, 0], s = [1, 1, 1], r = [0, 0, 0]) => { const m = new THREE.Mesh(geo, material); m.position.set(...p); m.scale.set(...(typeof s === 'number' ? [s, s, s] : s)); m.rotation.set(...r); m.castShadow = true; m.receiveShadow = true; return m; };

export function hillModel(teamColor, soil = '#8a5a34') {
  const g = new THREE.Group(), dirt = mat(soil), dark = mat(new THREE.Color(soil).multiplyScalar(0.72));
  // a lumpy mound: a lathe profile, then pushed about
  const pts = [[4.3, 0], [3.9, 0.14], [3.1, 0.6], [2.3, 1.3], [1.5, 2.1], [0.9, 2.75], [0.55, 3.05], [0.01, 3.1]].map(([x, y]) => new THREE.Vector2(x, y));
  const lathe = new THREE.LatheGeometry(pts, 14), pos = lathe.attributes.position;
  for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), n = Math.sin(x * 2.3 + z * 1.7) * 0.14 + Math.sin(z * 3.1 - y * 2) * 0.1; pos.setXYZ(i, x * (1 + n * 0.5), y * (1 + n * 0.3), z * (1 + n * 0.5)); }
  lathe.computeVertexNormals();
  g.add(mesh(lathe, dirt));
  g.add(mesh(new THREE.TorusGeometry(0.62, 0.22, 6, 12), dark, [0, 3.05, 0], 1, [Math.PI / 2, 0, 0]));
  const hole = mesh(new THREE.CircleGeometry(0.6, 12), new THREE.MeshBasicMaterial({ color: '#120a06' }), [0, 3.1, 0], 1, [-Math.PI / 2, 0, 0]); hole.castShadow = false; g.add(hole);
  for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 3.2 + (i % 3) * 0.5; g.add(mesh(new THREE.IcosahedronGeometry(0.28 + (i % 4) * 0.08, 0), dark, [Math.cos(a) * r, 0.15, Math.sin(a) * r])); }
  // banner: a twig and a leaf in the team colour
  const pole = mesh(new THREE.CylinderGeometry(0.05, 0.07, 2.6, 5), mat('#5b4028'), [1.2, 3.5, -0.4], 1, [0, 0, -0.08]);
  const leafGeo = new THREE.SphereGeometry(1, 8, 4); leafGeo.scale(0.9, 0.42, 0.06);
  const leaf = mesh(leafGeo, mat(teamColor, { roughness: 0.6, emissive: teamColor, emissiveIntensity: 0.25 }), [2.05, 4.4, -0.4]);
  g.add(pole, leaf); g.userData.leaf = leaf; g.userData.body = g.children[0];
  return g;
}

export function stumpModel() {
  const g = new THREE.Group(), bark = mat('#6b4a2f'), wood = mat('#d9b98a'), moss = mat('#6fae4b');
  g.add(mesh(new THREE.CylinderGeometry(1.25, 1.55, 1.5, 9), bark, [0, 0.75, 0]));
  g.add(mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.06, 9), wood, [0, 1.52, 0]));
  g.add(mesh(new THREE.TorusGeometry(0.7, 0.03, 4, 14), bark, [0, 1.56, 0], 1, [Math.PI / 2, 0, 0]), mesh(new THREE.TorusGeometry(0.35, 0.03, 4, 10), bark, [0, 1.56, 0], 1, [Math.PI / 2, 0, 0]));
  for (let i = 0; i < 5; i++) { const a = i * 1.26 + 0.3; g.add(mesh(new THREE.ConeGeometry(0.4, 1.5, 5), bark, [Math.cos(a) * 1.5, 0.25, Math.sin(a) * 1.5], 1, [Math.sin(a) * 1.2, 0, -Math.cos(a) * 1.2])); }
  g.add(mesh(new THREE.SphereGeometry(0.5, 6, 4), moss, [0.8, 1.45, 0.5], [1, 0.4, 1]), mesh(new THREE.SphereGeometry(0.35, 6, 4), moss, [-0.9, 1.0, 0.7], [1, 0.5, 1]));
  const flagMat = mat('#cfcfcf', { roughness: 0.6 });
  const pole = mesh(new THREE.CylinderGeometry(0.04, 0.05, 2.2, 5), mat('#5b4028'), [0, 2.6, 0]);
  const leafGeo = new THREE.SphereGeometry(1, 8, 4); leafGeo.scale(0.7, 0.34, 0.05);
  const flag = mesh(leafGeo, flagMat, [0.7, 3.35, 0]);
  g.add(pole, flag);
  // the thorn guard that grows once a stump has been held a while
  const thorn = new THREE.Group(), tm = mat('#3f7a3a');
  for (let i = 0; i < 7; i++) { const a = i * 0.9, r = 0.25 + (i % 2) * 0.2; thorn.add(mesh(new THREE.ConeGeometry(0.14, 1.3, 5), tm, [Math.cos(a) * r, 2.0, Math.sin(a) * r], 1, [Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6])); }
  const bud = mesh(new THREE.SphereGeometry(0.3, 8, 6), flagMat, [0, 2.2, 0]); thorn.add(bud);
  thorn.position.set(-0.3, -0.4, -0.2); thorn.visible = false; g.add(thorn);
  g.userData = { flagMat, flag, thorn };
  return g;
}

export function pileModel(kind) {
  const g = new THREE.Group(), bits = [];
  const palette = { crumb: ['#e8c88a', '#d9b06a', '#f2dba8'], sugar: ['#ffffff', '#f1f6ff', '#e6eefc'], berry: ['#c2305a', '#8e2a6e', '#e2496b'], fruit: ['#ff9a3c', '#ffb347', '#ff7f2a'] }[kind] ?? ['#e8c88a'];
  const n = kind === 'fruit' ? 1 : 16;
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996, r = Math.sqrt(i / n) * 1.5, y = (1 - i / n) * 0.9 + 0.2, col = palette[i % palette.length];
    let m;
    if (kind === 'sugar') m = mesh(new THREE.BoxGeometry(0.55, 0.55, 0.55), mat(col, { roughness: 0.35 }), [Math.cos(a) * r, y * 0.8, Math.sin(a) * r], 1, [a, a * 2, 0]);
    else if (kind === 'berry') m = mesh(new THREE.SphereGeometry(0.36, 8, 6), mat(col, { roughness: 0.3 }), [Math.cos(a) * r, y * 0.7 + 0.1, Math.sin(a) * r]);
    else if (kind === 'fruit') { m = new THREE.Group(); m.add(mesh(new THREE.SphereGeometry(1.5, 14, 10), mat(col, { roughness: 0.45 }), [0, 1.3, 0], [1, 0.92, 1]), mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.6, 5), mat('#5b4028'), [0, 2.85, 0]), mesh(new THREE.SphereGeometry(0.5, 6, 4), mat('#5fae3f'), [0.45, 2.9, 0], [1, 0.2, 0.5])); }
    else m = mesh(new THREE.IcosahedronGeometry(0.4 + (i % 3) * 0.12, 0), mat(col), [Math.cos(a) * r, y * 0.7, Math.sin(a) * r], 1, [a, a, a]);
    bits.push(m); g.add(m);
  }
  g.userData.bits = bits;
  return g;
}

export { THREE };

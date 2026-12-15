// The title picture's models: the ant and the mound as triangles made in code, copied from Hillfall (archive/experiments/hillfall/models.js)
// on 2026-12-15 and cut to what title-art.mjs draws. Not loaded by the game: the page shows the baked pictures beside this file.
import * as THREE from '../../kitchen/vendor/r187/three.module.js';
import { mergeGeometries } from '../../kitchen/vendor/r187/BufferGeometryUtils.js';

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
const V = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
function part(geo, color, { p = [0, 0, 0], r = [0, 0, 0], s = 1, team = 0, leg = 0 } = {}) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  g.deleteAttribute('uv');
  M.compose(V.set(...p), Q.setFromEuler(E.set(...r)), typeof s === 'number' ? S.setScalar(s) : S.set(...s));
  g.applyMatrix4(M);
  const n = g.attributes.position.count, c = new THREE.Color(color), rgb = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(rgb, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
  g.setAttribute('aTeam', new THREE.BufferAttribute(new Float32Array(n).fill(team), 1));
  g.setAttribute('aLeg', new THREE.BufferAttribute(new Float32Array(n).fill(leg), 1));
  return g;
}
function join(pieces) {
  const g = mergeGeometries(pieces);
  g.computeVertexNormals();
  return g;
}

const ball = new THREE.SphereGeometry(1, 8, 5), bead = new THREE.SphereGeometry(1, 6, 4);
const nut = new THREE.IcosahedronGeometry(1), gem = new THREE.OctahedronGeometry(1);
const cube = new THREE.BoxGeometry(1, 1, 1);
const ink = '#21172b', gold = '#ffba41', cream = '#fff3c4', white = '#ffffff';
const sides = [-1, 1], tau = Math.PI * 2;

function rod(from, to, base, tip, color, leg = 0) {
  const axis = new THREE.Vector3(...to).sub(new THREE.Vector3(...from));
  const g = new THREE.CylinderGeometry(tip, base, axis.length(), 5, 1, true);
  g.applyQuaternion(Q.setFromUnitVectors(UP, axis.normalize()));
  return part(g, color, { p: from.map((a, i) => (a + to[i]) / 2), leg });
}

// The knees flare out from the thorax. The feet taper to a point.
function legs(p, reach = 0.58, span = 0.32, y = 0.29, width = 0.046) {
  for (const side of sides) for (const row of [-1, 0, 1]) {
    const leg = row ? side : -side;
    const knee = [side * reach * (row ? 0.63 : 0.79), y * 1.12, row * span];
    const foot = [side * reach * (row ? 0.82 : 1), 0.01, row * span * 1.52];
    p.push(rod([side * 0.09, y * 0.83, row * span * 0.39], knee, width * 1.3, width, ink, leg));
    p.push(rod(knee, foot, width * 1.16, width * 0.48, ink, leg));
  }
}

// The eyes sit high enough to read from the overhead camera as well as in portraits.
function face(p, y, z, w, color, team, feelers = true) {
  p.push(part(ball, color, { p: [0, y, z], s: [w, w * 0.91, w * 0.89], team }));
  for (const d of sides) {
    const point = (a, b, c) => [a * w * d, y + b * w, z + c * w];
    p.push(part(bead, cream, { p: point(0.54, 0.24, 0.59), s: [w * 0.36, w * 0.43, w * 0.32] }));
    p.push(part(bead, '#100f22', { p: point(0.54, 0.29, 0.76), s: [w * 0.24, w * 0.31, w * 0.22] }));
    p.push(part(gem, white, { p: point(0.46, 0.45, 0.91), s: w * 0.103 }));
    if (feelers) {
      const a = point(0.38, 0.59, 0.03), b = point(0.8, 1.27, 0.29), c = point(1.19, 1.33, 0.83);
      p.push(rod(a, b, 0.029, 0.023, ink), rod(b, c, 0.023, 0.016, ink), part(nut, gold, { p: c, s: 0.046 }));
    }
  }
}

function ant(kind, scale) {
  const guard = kind === 'soldier', acid = kind === 'spitter', p = [];
  legs(p);
  p.push(part(ball, ink, { p: [0, 0.31, -0.02], s: [0.21, 0.19, 0.3] }));
  p.push(part(bead, white, { p: [0, 0.385, 0], s: [0.235, 0.18, 0.21], team: 1 }));
  if (acid) {
    // A high, lime-green reservoir with a pale vein and a trumpet-shaped mouth.
    p.push(part(ball, '#70de3b', { p: [0, 0.48, -0.48], s: [0.355, 0.405, 0.43], r: [0.4, 0, 0] }));
    p.push(part(bead, '#dcff71', { p: [0, 0.78, -0.48], s: [0.121, 0.11, 0.24], r: [0.25, 0, 0] }));
    p.push(rod([0, 0.3, 0.49], [0, 0.34, 0.78], 0.055, 0.116, '#b7ee45'));
    p.push(part(bead, '#296b44', { p: [0, 0.34, 0.78], s: [0.111, 0.111, 0.028] }));
  } else {
    p.push(part(ball, '#553041', { p: [0, 0.33, -0.48], s: [0.285, 0.26, 0.39], team: 0.64 }));
    p.push(part(ball, white, { p: [0, 0.4, -0.47], s: [0.288, 0.234, 0.316], team: 1 }));
    p.push(part(gem, guard ? cream : gold, { p: [0, 0.622, -0.47], s: [0.096, 0.036, 0.147] }));
  }
  const w = guard ? 0.325 : 0.251;
  face(p, 0.36, 0.375, w, guard ? '#583442' : '#803f26', 0.24);
  p.push(part(ball, kind === 'worker' ? gold : white, {
    p: [0, 0.36 + w * 0.47, 0.31], s: [w * 1.05, w * 0.65, w * 0.84], team: kind === 'worker' ? 0 : 1,
  }));
  if (guard) {
    p.push(part(gem, gold, { p: [0, 0.69, 0.33], s: [0.089, 0.157, 0.265] }));
    for (const d of sides) {
      const elbow = [0.28 * d, 0.25, 0.76];
      p.push(rod([0.14 * d, 0.28, 0.51], elbow, 0.107, 0.068, '#eeac56'));
      p.push(rod(elbow, [0.112 * d, 0.36, 0.91], 0.078, 0, cream));
    }
  }
  return join(p).scale(scale, scale, scale);
}

// Batch by what moves together. A hill takes two draws, a full food pile three.
function sculpture(parts, options = {}) {
  const g = join(parts);
  g.deleteAttribute('aTeam');
  g.deleteAttribute('aLeg');
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.77, flatShading: true, ...options });
  const m = new THREE.Mesh(g, mat);
  m.castShadow = m.receiveShadow = true;
  return m;
}

function lathe(profile, segments) {
  return new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), segments);
}

function leaf(length, width, color) {
  // The midrib is a ridge. The two faces slope down to the serrated edge.
  const p = [];
  const spine = [[0, 0, 0], [0.28, 0.17, 0.01], [0.61, 0.13, 0.02], [0.83, 0.04, 0.08], [1, 0.11, 0.14]];
  for (const d of sides) {
    const rim = spine.map(([x, y, z], i) => [x, y + d * [0, 0.4, 0.45, 0.24, 0][i], z - [0, 0.16, 0.23, 0.115, 0][i]]);
    const verts = [];
    for (let i = 0; i < 4; i++) {
      if (i) verts.push(...spine[i], ...rim[i], ...spine[i + 1]);
      if (i < 3) verts.push(...rim[i], ...rim[i + 1], ...spine[i + 1]);
    }
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    g.computeVertexNormals();
    p.push(part(g, d > 0 ? white : '#c2dfeb'));
  }
  p.push(rod([0, 0, 0.01], [0.28, 0.17, 0.022], 0.026, 0.02, white));
  p.push(rod([0.28, 0.17, 0.022], [0.61, 0.13, 0.03], 0.022, 0.013, white));
  const flag = sculpture(p, { color, emissive: color, emissiveIntensity: 0.18, side: THREE.DoubleSide });
  flag.geometry.scale(length, width, width);
  flag.rotation.x = -0.58;
  return flag;
}

export function hillModel(teamColor, soil = '#8a5a34') {
  const g = new THREE.Group(), p = [];
  const darker = new THREE.Color(soil).multiplyScalar(0.54);
  const hill = lathe([[4.32, -0.16], [4.18, 0.27], [3.22, 0.9], [2.97, 1.08], [2.25, 1.69],
    [1.78, 2.48], [1.18, 2.99], [0.94, 3.08], [0.73, 2.78], [0.62, 2.18], [0.01, 2.12]], 19);
  const pos = hill.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const warp = Math.sin(x * 2.3 + z * 1.7) * 0.071 + Math.sin(z * 3.1 - y * 2) * 0.053;
    pos.setXYZ(i, x * (1 + warp), y * (1 + warp * 0.39), z * (1 + warp));
  }
  const body = part(hill, soil), rgb = body.attributes.color;
  for (let i = 0; i < rgb.count; i++) {
    const v = V.fromBufferAttribute(body.attributes.position, i);
    const height = v.y, inside = v.x * v.x + v.z * v.z < 0.73;
    const shade = inside ? 0.063 : (0.63 + height * 0.33) * (1 + 0.14 * Math.sin(height * 10));
    rgb.setXYZ(i, rgb.getX(i) * shade, rgb.getY(i) * shade, rgb.getZ(i) * shade);
  }
  p.push(body);
  for (let i = 0; i < 23; i++) {
    const a = i * tau / 23, x = Math.cos(a), z = Math.sin(a);
    const r = 3.66 + Math.sin(a * 5.0) * 0.29;
    p.push(part(nut, i % 3 ? darker : '#c07949', { p: [x * r, 0.29, z * r], s: [0.51, 0.38, 0.49] }));
    if (i % 2) p.push(part(gem, i % 4 === 1 ? '#80ba4c' : '#45854d', { p: [x * 4.02, 0.52, z * 4.02], r: [0, -a, 0.28], s: [0.85, 0.16, 0.37] }));
  }
  for (let i = 0; i < 12; i++) {
    const a = i * tau / 12, x = Math.cos(a), z = Math.sin(a);
    // A collar of overlapping dyed scales and a pale rim of grains around the entrance.
    p.push(part(nut, teamColor, { p: [x * 2.23, 1.69, z * 2.23], r: [0, -a, -0.72], s: [0.82, 0.23, 0.69] }));
    p.push(part(nut, i % 3 ? '#e5a766' : '#f9d18d', { p: [x * 1.01, 3.02, z * 1.01], s: [0.32, 0.176, 0.28] }));
  }
  p.push(rod([1.37, 1.81, -0.67], [1.58, 4.9, -0.67], 0.124, 0.071, '#543133'));
  p.push(part(gem, gold, { p: [1.58, 4.97, -0.67], s: [0.155, 0.25, 0.155] }));
  const leafFlag = leaf(2.45, 1.57, teamColor);
  leafFlag.position.set(1.52, 4.28, -0.67);
  g.userData.body = sculpture(p);
  g.userData.leaf = leafFlag;
  g.add(g.userData.body, leafFlag);
  return g;
}

export { THREE, ant };

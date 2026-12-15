// A creature is one set of triangles, instanced by kind. +Z faces forward.
// aTeam masks the enamel. aLeg encodes the two tripods (-1, 1) and wings (2).
import * as THREE from '../kitchen/vendor/r187/three.module.js';
import { mergeGeometries } from '../kitchen/vendor/r187/BufferGeometryUtils.js';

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

function beetle() {
  const p = [];
  legs(p, 0.89, 0.54, 0.395, 0.085);
  p.push(part(ball, ink, { p: [0, 0.43, -0.17], s: [0.67, 0.49, 0.86] }));
  // Twin elytra, a pale spot on each shoulder, and a forked horn.
  for (const d of sides) {
    p.push(part(ball, white, { p: [d * 0.304, 0.538, -0.19], s: [0.33, 0.505, 0.79], team: 1 }));
    p.push(part(bead, cream, { p: [d * 0.34, 0.984, -0.24], s: [0.131, 0.07, 0.16] }));
    p.push(part(nut, gold, { p: [d * 0.32, 0.907, 0.177], s: 0.085 }));
  }
  face(p, 0.455, 0.65, 0.425, '#423056', 0.25, false);
  p.push(rod([0, 0.57, 0.87], [0, 0.85, 1.21], 0.187, 0.119, '#d48740'));
  for (const d of sides) p.push(rod([0, 0.806, 1.158], [0.185 * d, 1.295, 1.27], 0.113, 0, cream));
  return join(p).scale(1.27, 1.27, 1.27);
}

function wasp(small = false) {
  const p = [];
  if (small) {
    p.push(part(bead, white, { p: [0, 0, -0.06], s: [0.14, 0.13, 0.23], team: 1 }));
    p.push(part(nut, ink, { p: [0, 0.03, 0.155], s: 0.127 }));
  } else {
    p.push(part(ball, gold, { p: [0, 0, -0.48], s: [0.265, 0.235, 0.45] }));
    for (const z of [-0.36, -0.64]) p.push(part(bead, ink, { p: [0, 0, z], s: [0.278, 0.256, 0.122] }));
    p.push(rod([0, 0, -0.8], [0, -0.09, -1.13], 0.093, 0, ink));
    p.push(part(ball, white, { p: [0, 0.062, 0.016], s: [0.27, 0.255, 0.268], team: 1 }));
    face(p, 0.079, 0.4, 0.237, '#f4a022', 0.07);
    p.push(part(bead, white, { p: [0, 0.218, 0.357], s: [0.246, 0.13, 0.181], team: 1 }));
    legs(p, 0.36, 0.23, 0.02, 0.031);
  }
  for (const d of sides) {
    const w = small ? 0.37 : 1;
    p.push(part(bead, '#edffff', { p: [d * 0.58 * w, 0.13, 0.09], s: [0.56 * w, 0.033, 0.188 * w], r: [0, -0.23 * d, 0.12 * d], leg: 2 }));
    if (!small) p.push(part(bead, '#a8eafb', { p: [d * 0.47, 0.105, -0.283], s: [0.443, 0.025, 0.163], r: [0, d * 0.66, 0], leg: 2 }));
  }
  const scale = small ? 1.5 : 1.38;
  return join(p).scale(scale, scale, scale);
}

export function unitGeometries() {
  return {
    worker: ant('worker', 1.13), soldier: ant('soldier', 1.46), spitter: ant('spitter', 1.33),
    beetle: beetle(), wasp: wasp(), gnat: wasp(true),
  };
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

export function stumpModel() {
  const g = new THREE.Group(), p = [];
  p.push(part(lathe([[1.74, -0.06], [1.39, 0.66], [1.32, 1.52], [1.26, 1.66], [0.01, 1.66]], 13), '#79413a'));
  for (let i = 0; i < 11; i++) {
    const a = i * tau / 11;
    const length = 1.94 + 0.32 * Math.cos(5 * a);
    const root = [length * Math.cos(a), -0.14, length * Math.sin(a)];
    p.push(rod(root, [Math.cos(a), 1.59, Math.sin(a)], 0.34, 0.17, i % 2 ? '#945032' : '#572f30'));
  }
  p.push(part(new THREE.CylinderGeometry(1.18, 1.18, 0.068, 13), '#efb36e', { p: [0, 1.68, 0] }));
  for (const r of [0.36, 0.78, 1.02]) p.push(part(new THREE.TorusGeometry(r, 0.035, 3, 15), '#af673c', { p: [-0.045, 1.72, 0.028], r: [Math.PI / 2, 0, 0] }));
  for (let i = 0; i < 5; i++) {
    const a = i * 0.46;
    p.push(part(nut, i % 2 ? '#509440' : '#84b936', { p: [Math.cos(a) * 1.22, 1.59, Math.sin(a) * 1.22], s: [0.46, 0.233, 0.41] }));
  }
  for (const [y, z] of [[1.18, -0.28], [0.83, 0.32]]) {
    p.push(part(bead, '#ffeabb', { p: [-1.37, y, z], s: [0.51, 0.117, 0.431] }));
    p.push(part(bead, '#f07f43', { p: [-1.34, y + 0.088, z], s: [0.45, 0.155, 0.39] }));
  }
  p.push(rod([0, 1.64, 0], [0, 4.04, 0], 0.084, 0.054, '#52303a'));
  const flag = leaf(2.03, 1.3, '#dfdfcf');
  flag.position.set(0, 3.54, 0);

  const thorns = [];
  for (let i = 0; i < 7; i++) {
    const a = i * tau / 7;
    thorns.push(rod([0, 0.1, 0], [Math.cos(a) * 0.79, 1 + (i % 2) * 0.42, Math.sin(a) * 0.79], 0.235, 0, i % 2 ? '#388658' : '#9cc943'));
  }
  thorns.push(part(nut, '#ef5267', { p: [0, 0.69, 0], s: 0.42 }));
  const thorn = sculpture(thorns);
  thorn.position.set(-0.49, 1.64, 0.08);
  thorn.visible = false;
  g.add(sculpture(p), flag, thorn);
  g.userData = { flagMat: flag.material, flag, thorn };
  return g;
}

export function pileModel(kind) {
  const g = new THREE.Group(), bits = [];
  if (kind === 'fruit') {
    const p = [part(new THREE.SphereGeometry(1, 12, 8), '#ff8038', { p: [0, 1.39, 0], s: [1.68, 1.5, 1.68] })];
    p.push(rod([0, 2.72, 0], [0.135, 3.45, 0], 0.119, 0.096, '#58382a'));
    p.push(part(ball, '#5ea445', { p: [0.82, 3.24, 0], s: [0.9, 0.153, 0.41], r: [0, 0.35, 0.27] }));
    for (let i = 0; i < 14; i++) {
      const a = i * 2.4, y = i * 0.16 - 0.85, r = 1.67 * Math.sqrt(1 - (y / 1.5) ** 2);
      p.push(part(nut, '#ffbf56', { p: [r * Math.cos(a), 1.39 + y, r * Math.sin(a)], s: 0.066 }));
    }
    bits.push(sculpture(p, { roughness: 0.41 }));
  } else {
    // The view removes upper layers first as the workers clear a pile.
    for (let layer = 2; layer >= 0; layer--) {
      const p = [], n = [8, 5, 2][layer];
      for (let i = 0; i < n; i++) {
        const a = tau * i / n + layer * 0.63, r = [1.05, 0.67, 0.27][layer];
        const x = r * Math.cos(a), y = 0.38 + layer * 0.505, z = r * Math.sin(a);
        if (kind === 'sugar') {
          p.push(part(cube, i % 2 ? '#fffefa' : '#cee8ff', { p: [x, y, z], s: 0.624, r: [a * 0.16, a, a * 0.11] }));
        } else if (kind === 'berry') {
          p.push(part(bead, ['#d2285b', '#8b2359', '#ff4364'][i % 3], { p: [x, y, z], s: 0.419 }));
          p.push(part(gem, '#ffaf8e', { p: [x - 0.138, y + 0.325, z + 0.11], s: 0.081 }));
        } else {
          p.push(part(nut, ['#eba03a', '#ffcf67', '#cc6c31'][i % 3], { p: [x, y, z], s: [0.48, 0.37, 0.51], r: [a, a * 2, 0] }));
          p.push(part(gem, '#fff1a5', { p: [x, y + 0.31, z + 0.07], s: [0.18, 0.087, 0.118] }));
        }
      }
      bits.push(sculpture(p, { roughness: kind === 'crumb' ? 0.75 : 0.34 }));
    }
  }
  g.add(...bits);
  g.userData.bits = bits;
  return g;
}

export function honeyModel() {
  const g = new THREE.Group(), cup = [];
  for (let i = 0; i < 8; i++) {
    const a = tau * i / 8;
    cup.push(part(gem, i % 2 ? '#349461' : '#91cd45', {
      p: [0.86 * Math.cos(a), 0.31, 0.86 * Math.sin(a)], s: [0.94, 0.196, 0.48], r: [0, -a, 0.23],
    }));
  }
  const drop = part(lathe([[0.001, 0.14], [0.76, 0.235], [1.24, 0.67], [1.45, 1.23], [1.39, 1.65],
    [1.18, 2.1], [0.77, 2.55], [0.4, 3.01], [0.16, 3.42], [0.001, 3.81]], 11), white);
  const pos = drop.attributes.position, rgb = drop.attributes.color;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    pos.setX(i, pos.getX(i) + Math.max(0, y - 2.1) ** 2 * 0.254);
    const hot = Math.min(1, Math.abs(y - 1.72) * 0.89);
    rgb.setXYZ(i, 1, 0.238 + 0.64 * hot, 0.007 + 0.078 * hot);
  }
  const glints = [];
  for (const a of [0, 2.1, 4.2]) {
    const x = Math.sin(a), z = Math.cos(a);
    for (const s of [[0.39, 0.106, 0.145], [0.121, 0.56, 0.145]]) {
      glints.push(part(gem, '#fffcd2', { s }).rotateX(-0.65).rotateY(a).translate(1.14 * x, 2.14, 1.14 * z));
    }
    glints.push(part(nut, '#ffe990', { p: [1.395 * x, 1.55, 1.395 * z], s: 0.122 }));
  }
  g.add(sculpture(cup), sculpture([drop], { roughness: 0.17, emissive: '#ff7404', emissiveIntensity: 0.38 }),
    sculpture(glints, { emissive: '#ffe897', emissiveIntensity: 0.65, roughness: 0.22 }));
  return g;
}

export { THREE };

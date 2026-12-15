// The plants of the Garden look, as geometry made in code: petals, leaves, clover, reeds, lily pads and glints on water.
// They come from the Hillfall experiment (garden.js there), with its meadow colours only.
import { THREE } from './garden-animals.js';

const TAU = Math.PI * 2;
function point(a, r, h, w = 0) {
  const x = Math.cos(a), z = Math.sin(a);
  return [r * x - w * z, h, r * z + w * x];
}
function shape() {
  const positions = [], colors = [], tint = new THREE.Color();
  function face(a, b, c, color) {
    positions.push(...a, ...b, ...c);
    const { r, g, b: blue } = tint.set(color);
    colors.push(r, g, blue, r, g, blue, r, g, blue);
  }
  // Six faces bend around a raised rib. Pinching the tip makes a blade.
  function leaf(a, y, length, rise, width, dark, light, round = false) {
    const root = [0, y, 0], ridge = point(a, length * 0.58, y + rise * 0.78 + width * 0.39);
    const tip = point(a, length, y + rise);
    for (const side of [-1, 1]) {
      const edge = point(a, length * 0.52, y + rise * 0.65, width * side);
      const far = point(a, length * 0.87, y + rise, width * side * 0.8);
      const tri = (b, c, color) => side > 0 ? face(ridge, b, c, color) : face(ridge, c, b, color);
      tri(root, edge, dark);
      if (round) { tri(edge, far, light); tri(far, tip, light); }
      else tri(edge, tip, light);
    }
  }
  // Tapered stem, or a little dome with a narrow crown.
  function stem(y, h, radius, top, color, cap) {
    const n = cap ? 7 : 4;
    for (let k = 0; k < n; k++) {
      const a = k * TAU / n, b = (k + 1) * TAU / n;
      const p = point(a, radius, y), q = point(b, radius, y);
      const u = point(a, top, y + h), v = point(b, top, y + h);
      face(p, u, q, color); face(u, v, q, color);
      if (cap) face(u, [0, y + h * 1.17, 0], v, cap);
    }
  }
  function geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    g.computeVertexNormals();
    return g;
  }
  return { face, leaf, stem, geometry };
}

export function flowerGeometry(petal = '#fffdf2') {
  const s = shape();
  s.stem(0, 1, 0.037, 0.027, '#427a30');
  s.leaf(0.4, 0.34, 0.35, 0.21, 0.112, '#32622f', '#8fcb39');
  s.leaf(3.7, 0.55, 0.28, 0.16, 0.09, '#4d852b', '#aedf48');
  for (let i = 0; i < 9; i++) {
    s.leaf(i * TAU / 9, 0.978, 0.453 - (i % 2) * 0.033, 0.063 + 0.031 * Math.sin(4 * i), 0.108, '#ffe9ad', petal, true);
  }
  s.stem(1, 0.108, 0.157, 0.106, '#ff940e', '#ffdb37');
  return s.geometry();
}

export function foliage(small) {
  const s = shape(), base = small ? '#48883b' : '#23633e', ends = ['#b4da44', '#64c262'];
  const n = small ? 4 : 8;
  for (let i = 0; i < n; i++) {
    const length = (0.54 + 0.12 * (i % 3)) * (small ? 1 : 1.26);
    const rise = i % 2 ? 0.56 + i * 0.05 : 1.02 - i * 0.06;
    s.leaf(i * 2.4, 0, length, rise, small ? 0.14 : 0.26, base, ends[i % 2], !small);
  }
  return s.geometry();
}

export function clover() {
  const s = shape();
  s.stem(0, 0.54, 0.029, 0.019, '#337535');
  for (let k = 0; k < 3; k++) s.leaf(k * TAU / 3, 0.54, 0.44, 0.08, 0.205, '#afe557', '#399248', true);
  return s.geometry();
}

export function rush() {
  const s = shape();
  s.stem(0, 1.07, 0.039, 0.021, '#588249');
  s.stem(1, 0.46, 0.092, 0.091, '#a95833', '#ffb55f');
  for (let k = 0; k < 3; k++) s.leaf(k * TAU / 3, 0, 0.41, 0.78 - k * 0.1, 0.08, '#365b3c', '#82bf6b');
  return s.geometry();
}

export function pad() {
  const s = shape();
  for (let i = 1; i < 13; i++) {
    s.face([0, 0, 0], point((i + 1) * TAU / 13, 0.73, 0.054), point(i * TAU / 13, 0.73, 0.054), i % 2 ? '#69ae4a' : '#59a257');
  }
  return s.geometry();
}

export function glint() {
  const s = shape();
  for (let k = 0; k < 4; k++) {
    const a = k * TAU / 4;
    s.face(point(a, 0.46, 0), point(a, 0, 0, -0.07), point(a, 0, 0, 0.07), '#ecffff');
  }
  return s.geometry();
}

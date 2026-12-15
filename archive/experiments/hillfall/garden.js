// The garden grows in patches. Keep the clearings around game pieces open and
// put the tall silhouettes beyond the playable edge or on impassable banks.
import { THREE } from './models.js';
import { CELL } from './maps.js';
import { rng } from './sim.js';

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

function foliage(biome, small) {
  const s = shape(), snow = biome === 'frost', dry = biome === 'dunes';
  const base = snow ? '#26696e' : dry ? '#367262' : small ? '#48883b' : '#23633e';
  const ends = snow ? ['#a6d9ce', '#e0faf8'] : dry ? ['#9bcc84', '#b0dfb8'] : ['#b4da44', '#64c262'];
  const n = small ? 4 : 8;
  for (let i = 0; i < n; i++) {
    const length = (0.54 + 0.12 * (i % 3)) * (small ? 1 : 1.26);
    const rise = i % 2 ? 0.56 + i * 0.05 : 1.02 - i * 0.06;
    s.leaf(i * 2.4, 0, length, rise, small ? 0.14 : 0.26, base, ends[i % 2], !small && !dry);
  }
  return s.geometry();
}

function clover() {
  const s = shape();
  s.stem(0, 0.54, 0.029, 0.019, '#337535');
  for (let k = 0; k < 3; k++) s.leaf(k * TAU / 3, 0.54, 0.44, 0.08, 0.205, '#afe557', '#399248', true);
  return s.geometry();
}

function rush(snow) {
  const s = shape();
  s.stem(0, 1.07, 0.039, 0.021, '#588249');
  s.stem(1, snow ? 0.236 : 0.46, snow ? 0.14 : 0.092, 0.091, snow ? '#cf3659' : '#a95833', snow ? '#ffefea' : '#ffb55f');
  for (let k = 0; k < 3; k++) s.leaf(k * TAU / 3, 0, 0.41, 0.78 - k * 0.1, 0.08, '#365b3c', '#82bf6b');
  return s.geometry();
}

function pad() {
  const s = shape();
  for (let i = 1; i < 13; i++) {
    s.face([0, 0, 0], point((i + 1) * TAU / 13, 0.73, 0.054), point(i * TAU / 13, 0.73, 0.054), i % 2 ? '#69ae4a' : '#59a257');
  }
  return s.geometry();
}

function glint() {
  const s = shape();
  for (let k = 0; k < 4; k++) {
    const a = k * TAU / 4;
    s.face(point(a, 0.46, 0), point(a, 0, 0, -0.07), point(a, 0, 0, 0.07), '#ecffff');
  }
  return s.geometry();
}

export function plantGarden(world, m, B, rich, uTime) {
  const { W, H, gw, gh, block, biome } = m, random = rng(m.seed ^ 0x8fc54b);
  const picnic = biome === 'picnic', snow = biome === 'frost', dry = biome === 'dunes', creek = biome === 'creek';
  const grass = [], shrubs = [], blooms = [], leaves = [], buds = [], pads = [], sparks = [], drops = [];
  const plant = (list, x, z, size, y = 0.05, height = 1, color = '#ffffff') =>
    list.push({ x, y, z, size, height, color, yaw: random() * TAU });
  const wet = (x, z) => x >= 0 && z >= 0 && x < gw && z < gh && block[z * gw + x] === 2;
  const near = (points, x, z, r) => points.some(p => (p.x - x) ** 2 + (p.y - z) ** 2 < r * r);
  const clear = (x, z) => !near(m.hills, x, z, 6.5) && !near(m.stumps, x, z, 5) &&
    !near(m.piles, x, z, 3) && !near(m.windfall, x, z, 3.25);

  // The largest leaves grow outside the board. Vary the height in groups,
  // with gaps between them so a player can still tell where the map ends.
  for (const side of [-1, 1]) for (const vertical of [true, false]) {
    for (let i = -2; i < (vertical ? H : W) + 4; i += 4 + random() * 5) {
      const size = 2.5 + random() * 2.6;
      const at = side < 0 ? -size : (vertical ? W : H) + size;
      const x = vertical ? at : i, z = vertical ? i : at;
      plant(shrubs, x, z, size, -0.5);
      const gap = size * (0.27 + random() * 0.24);
      plant(shrubs, x + (vertical ? -side : 1) * gap, z + (vertical ? 1 : -side) * gap, size * 0.56, -0.5, 0.65);
      if (random() < 0.42) plant(snow ? buds : blooms, x + 1.15, z - 0.65, size * (0.86 + random() * 0.42), -0.5);
    }
  }

  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
    const x = (i + 0.23 + random() * 0.54) * CELL, z = (j + 0.23 + random() * 0.54) * CELL;
    if (wet(i, j)) {
      if (!snow && random() < 0.16) {
        plant(pads, x, z, 0.66 + random() * 0.56, -0.24);
        if (random() < 0.35) plant(blooms, x, z, 0.75, -0.23, 0.32, '#ffc5ea');
      } else if (random() < 0.29) plant(sparks, x, z, 0.36 + random() * 0.61, -0.22);
      continue;
    }
    if (block[j * gw + i] || !clear(x, z)) continue;
    if (picnic) {
      // Confetti of fallen petals along the hem of the blanket.
      if (Math.min(x, W - x, z, H - z) < 2 && random() < 0.19) plant(blooms, x, z, 1.21, 0.25, 0.24);
      continue;
    }
    const shore = wet(i + 1, j) || wet(i - 1, j) || wet(i, j + 1) || wet(i, j - 1);
    const patch = Math.sin(x * 0.52 + Math.sin(z * 0.8)) + Math.cos(z * 0.54 + Math.sin(x * 0.63));
    if (shore && random() < 0.61) {
      plant(shrubs, x, z, 0.89 + random() * 0.47, -0.09, 0.79);
      if (creek || snow) plant(buds, x + 0.26, z + 0.18, 0.74 + random() * 0.47);
    } else if (patch > 1.12 && random() < (rich ? 0.41 : 0.25)) {
      const kind = snow ? buds : dry ? shrubs : random() < 0.48 ? blooms : leaves;
      const a = random() * TAU, radius = 0.66 + random() * 0.49;
      const px = x + radius * Math.cos(a), pz = z + radius * Math.sin(a);
      const size = 0.82 + random() * 0.55;
      plant(kind, x, z, size);
      if (random() < 0.85) plant(kind, px, pz, 0.61 + random() * 0.35, 0.08, 1, kind === blooms && !creek ? '#ffe2be' : '#ffffff');
      if (rich && kind === leaves) plant(drops, x, z, 0.133, 0.05 + size * 0.64);
      if (dry && random() < 0.34) plant(blooms, x + 0.16, z, 1.15);
    } else if (patch > -0.41 && random() < (rich ? 0.43 : 0.25)) {
      const scale = 0.59 + random() * 0.45;
      plant(grass, x, z, scale, 0.04, dry || snow ? 0.62 : 0.84);
      if (random() < 0.4) plant(grass, x + 0.4, z + random() - 0.5, scale * 0.7, 0.06, 0.86, '#d8edb0');
    }
  }

  const leafMat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, vertexColors: true, flatShading: true });
  if (rich) leafMat.onBeforeCompile = shader => {
    shader.uniforms.uTime = uTime;
    shader.vertexShader = 'uniform float uTime;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n transformed.x += 0.06 * position.y * sin(uTime * 1.8 + dot(instanceMatrix[3].xz, vec2(0.3, 0.2)));');
  };
  const matrix = new THREE.Object3D(), color = new THREE.Color();
  function batch(list, make, material = leafMat, shadow = false) {
    if (!list.length) return;
    const mesh = new THREE.InstancedMesh(make(), material, list.length);
    list.forEach(({ x, y, z, size, height, yaw, color: c }, i) => {
      matrix.position.set(x, y, z);
      matrix.rotation.y = yaw;
      matrix.scale.set(size, size * height, size);
      matrix.updateMatrix();
      mesh.setMatrixAt(i, matrix.matrix);
      mesh.setColorAt(i, color.set(c));
    });
    mesh.receiveShadow = rich;
    mesh.castShadow = rich && shadow;
    world.add(mesh);
  }
  batch(grass, () => foliage(biome, true));
  batch(shrubs, () => foliage(biome, false), leafMat, true);
  batch(leaves, clover);
  batch(blooms, () => flowerGeometry(B.flowers[0]), leafMat, true);
  batch(buds, () => rush(snow));
  batch(pads, pad);
  if (drops.length) batch(drops, () => new THREE.IcosahedronGeometry(1), new THREE.MeshStandardMaterial({ color: '#adfaff', roughness: 0.1 }));
  if (sparks.length) {
    const gleam = new THREE.MeshBasicMaterial({ color: '#dbfbff', side: THREE.DoubleSide });
    gleam.onBeforeCompile = shader => {
      shader.uniforms.uTime = uTime;
      shader.vertexShader = 'uniform float uTime;\n' + shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n transformed *= pow(max(0.0, sin(uTime * 2.2 + instanceMatrix[3].x * 4.1)), 3.0);');
    };
    batch(sparks, glint, gleam);
  }
}

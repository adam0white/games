// The Garden look (look 5) and the menu's title scene, drawn with three.js. It offers the calls look3d.js offers (ball, rod, tri,
// ring, wedge, project), so the page draws the rules, the cover and every mark with the same code in both 3D looks, and animal()
// for the faceted bodies of garden-animals.js. It only reads what the page gives it. Light, plants, contact shadows, title
// staging and the honey drop come from the Hillfall experiment.
import { THREE as T, animalGeometry, enamel, part, bead, gem } from './garden-animals.js';
import { flowerGeometry, foliage, clover, rush, pad, glint } from './garden-plants.js';
import { CAMERA_PITCH } from './look3d.js';
import { mergeGeometries } from '../kitchen/vendor/r187/BufferGeometryUtils.js';

const rnd = (a, b = 0) => { let h = Math.imul(a + 11, 374761393) + Math.imul(b + 5, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
const M4 = new T.Matrix4(), O = new T.Object3D(), C = new T.Color(), V = new T.Vector4();
const BLADE = [[0.03, 0.2, 0.05], [0.05, 0.27, 0.05], [0.02, 0.16, 0.07]], TIP = [[0.2, 0.55, 0.07], [0.36, 0.66, 0.1], [0.12, 0.42, 0.1]];
const ANIMALS = 70, FOV = 0.5;

// Ground colour from the place in the world: two greens in soft patches with canopy shade, a sandy shore past the edge, then water.
const NOISE = `varying vec2 vXZ; uniform float uWorld; uniform float uT;
float h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float ns(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
`;
const GROUND = `#include <color_fragment>
 { vec2 p = vXZ; float n = ns(p / 120.0), n2 = ns(p / 34.0 + 40.0), shade = ns(vec2(p.x + p.y * 0.3, p.y * 1.5) / 250.0 + 9.0);
 vec3 c = mix(vec3(0.335, 0.560, 0.090), vec3(0.055, 0.290, 0.105), clamp(n * 1.35 - 0.2 + n2 * 0.35, 0.0, 1.0));
 c *= 0.50 + 0.46 * shade + 0.14 * n2; c *= 0.96 + 0.08 * h2(floor(p / 5.0));
 vec2 q = abs(p - uWorld * 0.5) - uWorld * 0.5; float out_ = max(q.x, q.y) + (n2 - 0.5) * 16.0;
 c = mix(c, vec3(0.50, 0.33, 0.13) * (0.8 + 0.4 * n2), smoothstep(-5.0, 6.0, out_));
 vec3 w = mix(vec3(0.03, 0.42, 0.40), vec3(0.01, 0.20, 0.27), smoothstep(90.0, 300.0, out_)); w += 0.10 * smoothstep(0.62, 0.9, ns(p / 26.0 + uT * 0.25) * ns(p / 17.0 - uT * 0.2) * 1.9);
 c = mix(c, vec3(0.75, 0.80, 0.55), 0.7 * smoothstep(62.0, 72.0, out_)); c = mix(c, w, smoothstep(72.0, 78.0, out_));
 diffuseColor.rgb = c; }`;

function honeyDrop() { // Hillfall's honey drop: a lathed drop in a leaf cup, with glints
  const cup = [], g = new T.Group();
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; cup.push(part(gem, i % 2 ? '#349461' : '#91cd45', { p: [0.86 * Math.cos(a), 0.31, 0.86 * Math.sin(a)], s: [0.94, 0.196, 0.48], r: [0, -a, 0.23] })); }
  const line = [[0.001, 0.14], [0.76, 0.235], [1.24, 0.67], [1.45, 1.23], [1.39, 1.65], [1.18, 2.1], [0.77, 2.55], [0.4, 3.01], [0.16, 3.42], [0.001, 3.81]].map(p => new T.Vector2(...p));
  const drop = part(new T.LatheGeometry(line, 11), '#ffffff'), pos = drop.attributes.position, col = drop.attributes.color;
  for (let i = 0; i < pos.count; i++) { const y = pos.getY(i), hot = Math.min(1, Math.abs(y - 1.72) * 0.89); pos.setX(i, pos.getX(i) + Math.max(0, y - 2.1) ** 2 * 0.254); col.setXYZ(i, 1, 0.238 + 0.64 * hot, 0.007 + 0.078 * hot); }
  const shine = [];
  for (const a of [0, 2.1, 4.2]) for (const s of [[0.39, 0.106, 0.145], [0.121, 0.56, 0.145]]) shine.push(part(gem, '#fffcd2', { s }).rotateX(-0.65).rotateY(a).translate(1.14 * Math.sin(a), 2.14, 1.14 * Math.cos(a)));
  for (const [list, more] of [[cup, {}], [[drop], { roughness: 0.17, emissive: '#ff7404', emissiveIntensity: 0.38 }], [shine, { emissive: '#ffe897', emissiveIntensity: 0.65 }]]) { const geo = mergeGeometries(list); geo.computeVertexNormals(); g.add(new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.5, ...more }))); }
  return g;
}

export function createGarden(canvas, WORLD, { calm = false } = {}) {
  const gl = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  gl.toneMapping = T.NeutralToneMapping; gl.toneMappingExposure = 1.04; gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFShadowMap;
  const uTime = { value: 0 }, uT = { value: 0 }, skin = enamel(uTime); let tier = 0; // 0 sun shadows and full sharpness, 1 contact shadows only, 2 fewer pixels too, 3 fewer again and no motes
  const inst = (scene, geo, mat, n, cast = false) => { const m = new T.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.count = 0; m.castShadow = cast; scene.add(m); return m; };
  const put = (m, x, y, z, sx, sy, sz, rx, ry, rz, color) => { O.position.set(x, y, z); O.scale.set(sx, sy, sz); O.rotation.set(rx, ry, rz); O.updateMatrix(); m.setMatrixAt(m.count, O.matrix); if (color) m.setColorAt(m.count, C.set(color)); m.count++; };
  const round = new Uint8Array(32 * 32 * 4).fill(255); // the soft contact patch under a body
  for (let i = 0; i < 1024; i++) { const x = (i % 32 + 0.5) / 16 - 1, y = (Math.floor(i / 32) + 0.5) / 16 - 1; round[i * 4 + 3] = 190 * Math.max(0, 1 - x * x - y * y) ** 1.6; }
  const soft = new T.DataTexture(round, 32, 32); soft.magFilter = T.LinearFilter; soft.needsUpdate = true;
  const blobs = (scene, n) => { const m = inst(scene, new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#0d1c20', transparent: true, depthWrite: false, map: soft }), n); m.renderOrder = 2; return m; };
  const crowd = (scene, store, F, look) => { // one mesh for each species, made when it is first seen
    const { g, key } = animalGeometry(F, look); let m = store.get(key);
    if (!m) { const geo = g.clone(); geo.setAttribute('aAnim', new T.InstancedBufferAttribute(new Float32Array(ANIMALS * 3), 3)); m = inst(scene, geo, skin, ANIMALS, true); m.receiveShadow = false; store.set(key, m); }
    return m;
  };
  const stand = (m, x, y, z, yaw, size, squash, phase, glow, go) => { if (m.count >= ANIMALS) return; O.position.set(x, y, z); O.rotation.set(0, yaw, 0); O.scale.set(size, size * squash, size); O.updateMatrix(); m.geometry.attributes.aAnim.setXYZ(m.count, phase, glow, go); m.setMatrixAt(m.count++, O.matrix); };
  const ready = m => { m.visible = m.count > 0; if (!m.count) return; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; if (m.geometry.attributes.aAnim) m.geometry.attributes.aAnim.needsUpdate = true; };

  // ---------- the meadow
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(FOV * 180 / Math.PI, 1, 10, 9000), store = new Map(); scene.background = new T.Color('#0b4c50');
  const sun = new T.DirectionalLight('#fff1d6', 2.5), rim = new T.DirectionalLight('#ffe8ae', 0.9); rim.position.set(200, 150, -430);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 1.2; sun.shadow.intensity = 0.62;
  scene.add(new T.HemisphereLight('#d8efff', '#d6b280', 1.5), sun, sun.target, rim, rim.target);
  const groundMat = new T.MeshStandardMaterial({ roughness: 1 });
  groundMat.onBeforeCompile = sh => { sh.uniforms.uWorld = { value: WORLD }; sh.uniforms.uT = uT; sh.vertexShader = 'varying vec2 vXZ;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vXZ = (modelMatrix * vec4(position, 1.0)).xz;'); sh.fragmentShader = NOISE + sh.fragmentShader.replace('#include <color_fragment>', GROUND); };
  const ground = new T.Mesh(new T.PlaneGeometry(WORLD + 6000, WORLD + 6000).rotateX(-Math.PI / 2), groundMat); ground.position.set(WORLD / 2, 0, WORLD / 2); ground.receiveShadow = true; scene.add(ground);
  const leafMat = new T.MeshStandardMaterial({ side: T.DoubleSide, vertexColors: true, flatShading: true, roughness: 0.85 });
  if (!calm) leafMat.onBeforeCompile = sh => { sh.uniforms.uTime = uTime; sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed.x += 0.07 * position.y * sin(uTime * 1.8 + dot(instanceMatrix[3].xz, vec2(0.02, 0.013)));'); };
  { // Plants stand still for the whole visit. Inside the meadow they stay low, so they never read as the tall grass that hides you or as a rock.
    const tuft = inst(scene, foliage(true), leafMat, 900), leaf = inst(scene, clover(), leafMat, 640), bloom = inst(scene, flowerGeometry(), leafMat, 640, true), shrub = inst(scene, foliage(false), leafMat, 460, true), reed = inst(scene, rush(), leafMat, 260), pads = inst(scene, pad(), leafMat, 260), petals = inst(scene, new T.CircleGeometry(1, 5).rotateX(-Math.PI / 2), leafMat2(), 260);
    const cell = 62, n = Math.floor(WORLD / cell), PETAL = ['#ffffff', '#ffffff', '#ffd9e6', '#ffc4d4', '#fff0a8'];
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const a = rnd(i, j), b = rnd(j + 77, i + 13), x = (i + 0.15 + a * 0.7) * cell, z = (j + 0.15 + b * 0.7) * cell, yaw = a * 40;
      const patch = Math.sin(x * 0.011 + Math.sin(z * 0.016)) + Math.cos(z * 0.012 + Math.sin(x * 0.013)), k = rnd(i * 3 + 1, j * 5 + 2);
      if (patch > 0.35 && k < 0.7) {
        const kind = k < 0.34 ? bloom : leaf, size = 15 + b * 8;
        for (let q = 0; q < 2; q++) if (kind.count < 560) put(kind, x + q * (10 + a * 9), 0, z + q * (b - 0.5) * 26, size * (1 - q * 0.25), size * 0.62 * (1 - q * 0.25), size * (1 - q * 0.25), 0, yaw + q * 2, 0, kind === bloom ? PETAL[Math.floor(b * 5)] : '#ffffff');
        if (kind === bloom && petals.count < 250) put(petals, x - 14, 0.4, z + 9, 2.6, 1, 1.7, 0, yaw, 0, PETAL[Math.floor(b * 5)]);
      } else if (k < 0.5 && tuft.count < 896) { const size = 12 + b * 8; put(tuft, x, 0, z, size, size * 0.8, size, 0, yaw, 0, '#ffffff'); if (a < 0.4) put(tuft, x + 8, 0, z + 5, size * 0.7, size * 0.6, size * 0.7, 0, yaw + 1, 0, '#d8edb0'); }
    }
    for (let side = 0; side < 4; side++) for (let t = -60, i = 0; t < WORLD + 60; t += 17 + rnd(i, side) * 15, i++) { // the shore: tall plants at the far side and the flanks, low ones on the near side, where they would stand in front of you
      const a = rnd(i, side + 40), b = rnd(i + 9, side + 70), near = side === 1, off = 22 + a * 44, x = side < 2 ? t : side === 2 ? -off : WORLD + off, z = side === 0 ? -off : near ? WORLD + off : t, size = near ? 13 + b * 9 : 30 + b * 44;
      if (b < 0.62 && shrub.count < 458) put(shrub, x, 0, z, size, size * 0.8, size, 0, a * 30, 0, b < 0.2 ? '#d6f0b4' : '#ffffff'); else if (b < 0.8 && bloom.count < 638) put(bloom, x, 0, z, size * 1.1, size, size * 1.1, near ? 0 : 0.3, a * 30, 0, PETAL[Math.floor(a * 5)]); else if (reed.count < 258) put(reed, x, 0, z, size * 0.9, size, size * 0.9, 0, a * 30, 0, '#ffffff');
      if (a < 0.5 && pads.count < 258) { const o = 100 + b * 150, px = side < 2 ? t : side === 2 ? -o : WORLD + o, pz = side === 0 ? -o : near ? WORLD + o : t, s = 16 + a * 34; put(pads, px, 0.8, pz, s, s, s, 0, b * 30, 0, '#ffffff'); if (a < 0.16 && bloom.count < 638) put(bloom, px, 0, pz, 20, 7, 20, 0, a, 0, '#ffc5ea'); }
    }
    for (const m of [tuft, leaf, bloom, shrub, reed, pads, petals]) { m.receiveShadow = m !== bloom; ready(m); m.computeBoundingSphere?.(); }
    function leafMat2() { return new T.MeshStandardMaterial({ roughness: 0.8 }); }
  }
  const gleam = inst(scene, glint(), new T.MeshBasicMaterial({ color: '#dbfbff', side: T.DoubleSide }), 40), motes = inst(scene, new T.OctahedronGeometry(1), new T.MeshBasicMaterial({ color: '#fff6a2', toneMapped: false }), 26);
  const solid = new T.MeshStandardMaterial({ flatShading: true, roughness: 0.55 });
  let balls = inst(scene, new T.IcosahedronGeometry(1, 1), solid, 1600, true), rods = inst(scene, new T.CylinderGeometry(0.5, 1, 1, 4, 1, true).translate(0, 0.5, 0), new T.MeshStandardMaterial({ flatShading: true, roughness: 0.8, side: T.DoubleSide }), 4200, true);
  for (const m of [balls, rods]) { m.setColorAt(0, C.set('#fff')); m.receiveShadow = false; }
  const shade = blobs(scene, 140);
  const flat = (size, opts) => { const g = new T.BufferGeometry(), p = new T.BufferAttribute(new Float32Array(size * 3), 3), c = new T.BufferAttribute(new Float32Array(size * 4), 4); p.setUsage(T.DynamicDrawUsage); c.setUsage(T.DynamicDrawUsage); g.setAttribute('position', p); g.setAttribute('color', c); const m = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, toneMapped: false, ...opts })); m.frustumCulled = false; scene.add(m); return { m, p, c, n: 0, size }; };
  const decals = flat(24000, { transparent: true, depthWrite: false }), plates = flat(3000, {}); decals.m.renderOrder = 1;

  // ---------- the title: a small, separately lit patch of the same garden
  const stage = new T.Scene(), eye = new T.PerspectiveCamera(32, 1, 0.1, 100), cast = new Map(); stage.background = new T.Color('#ffefb9'); stage.fog = new T.Fog('#ffdea6', 14, 33);
  const s1 = new T.DirectionalLight('#fff0ba', 3.1), s2 = new T.DirectionalLight('#ffce92', 2.8); s1.position.set(-5, 9, 6); s2.position.set(3, 4, -5); stage.add(s1, s2, new T.HemisphereLight('#fff5df', '#d0ad98', 1.7));
  const honey = honeyDrop(); honey.scale.setScalar(0.5); honey.position.set(0, 0.06, 0.5); stage.add(honey);
  const feet = blobs(stage, 4), pollen = inst(stage, new T.OctahedronGeometry(1), new T.MeshBasicMaterial({ color: '#fffbb5', toneMapped: false }), 56);
  {
    const r = i => ((Math.sin(i * 123.456) * 784) % 1 + 1) % 1, leaves = inst(stage, new T.IcosahedronGeometry(1, 1), new T.MeshStandardMaterial({ flatShading: true, roughness: 0.8 }), 110), daisies = inst(stage, flowerGeometry(), new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, side: T.DoubleSide }), 18);
    for (let i = 0; i < 96; i++) put(leaves, r(i + 31) * 32 - 16, -0.45, -3 - r(i + 4) * 15, 1.2, 1.5 + r(103 + i) * 4, 0.44, 0.42, 1.2 * r(i), (r(i + 2) - 0.5) * 1.7, ['#00625a', '#4aac54', '#84bf4b', '#187765'][i % 4]);
    for (let i = 0; i < 18; i++) { const size = 2.8 + r(i + 4) * 3; put(daisies, (i % 2 ? 1 : -1) * (3.6 + r(i + 13) * 10), -0.3, -1 - r(i) * 8, size, size, size, 0.4, i * 2.4, Math.sin(i) * 0.4, i % 3 ? '#fffbef' : '#ff9399'); }
    const floor = new T.Mesh(new T.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: '#448853' })); floor.position.y = -0.51; stage.add(floor);
    put(leaves, 0, -0.66, 0, 6, 0.75, 3.75, 0, 0.15, 0, '#95bf39');
    for (const side of [-1, 1]) for (let i = 0; i < 5; i++) put(leaves, side * (2.15 + i * 0.85), -0.6, 3.45 - i * 0.32, 1.25, 0.23, 2.7, -0.28, side * 0.78, side * 0.18, ['#246f51', '#39a55a', '#91b932'][i % 3]);
    ready(leaves); ready(daisies);
  }
  // ---------- a portrait: one animal on nothing, drawn into a corner of the canvas and copied out in the same task
  const booth = new T.Scene(), lens = new T.PerspectiveCamera(24, 1, 0.1, 60), posed = new Map(); { const a = new T.DirectionalLight('#fff3d2', 3), b = new T.DirectionalLight('#ffce92', 1.6); a.position.set(4, 8, 6); b.position.set(-5, 3, -5); booth.add(a, b, new T.HemisphereLight('#f4fbff', '#c9a98c', 1.7)); }

  const vp = new T.Matrix4(); let vw = 1, vh = 1, size = '', slow = 0, lastT = 0;
  const fit = (w, h) => { const ratio = Math.min(globalThis.devicePixelRatio || 1, [2, 1.6, 1.1, 0.75][tier]), key = w + 'x' + h + '@' + ratio; if (key !== size) { size = key; gl.setPixelRatio(ratio); gl.setSize(w, h, false); } vw = w; vh = h; };
  // A slow device steps down after about 1.5 s of slow frames, however few frames that is (a frame can take a whole
  // second). A gap over 2 s is a pause. A phone held at 30 frames a second by its battery saver loses only the sun
  // shadows: the later steps, which cost sharpness, need fewer than 25.
  const pace = now => {
    const dt = now - lastT; lastT = now; if (dt <= 0) return; if (dt > 2000) { slow = 0; return; }
    slow = dt > (tier ? 40 : 22) ? slow + Math.min(dt, 250) : Math.max(0, slow - dt * 0.6);
    if (slow > 1500 && tier < 3) { api.tier = tier + 1; slow = 0; }
  };
  const push = (buf, x0, h0, y0, x1, h1, y1, x2, h2, y2, c, a) => { if (buf.n + 3 > buf.size) return; const p = buf.p.array, q = buf.c.array; let o = buf.n * 3, k = buf.n * 4; buf.n += 3; p[o++] = x0; p[o++] = h0; p[o++] = y0; p[o++] = x1; p[o++] = h1; p[o++] = y1; p[o++] = x2; p[o++] = h2; p[o] = y2; for (let i = 0; i < 3; i++) { q[k++] = c[0]; q[k++] = c[1]; q[k++] = c[2]; q[k++] = a; } };
  const colours = new Map(), rgb = hex => { let v = colours.get(hex); if (!v) { C.set(hex.slice(0, 7)); colours.set(hex, v = [C.r, C.g, C.b]); } return v; };
  const more = m => { if (m.count < m.instanceMatrix.count) return m; const n = new T.InstancedMesh(m.geometry, m.material, m.count * 2); n.instanceMatrix.array.set(m.instanceMatrix.array); n.setColorAt(0, C); n.instanceColor.array.set(m.instanceColor.array); n.count = m.count; n.frustumCulled = false; n.castShadow = m.castShadow; scene.remove(m); m.dispose(); scene.add(n); return n; };
  const api = {
    garden: true, rgb, top: F => Math.min(2.7, animalGeometry(F).g.boundingBox.max.y) * F.r, // how high a number must sit to clear the body
    get tier() { return tier; }, set tier(n) { tier = n; sun.castShadow = tier === 0; },
    begin(w, h, dpr, tx, ty, span) { // the same camera as look3d.js, so as much of the meadow is on the screen
      fit(w, h); for (const m of store.values()) m.count = 0; balls.count = rods.count = shade.count = decals.n = plates.n = 0;
      const D = span / (2 * Math.tan(FOV / 2) * w / h); cam.aspect = w / h; cam.near = D * 0.2; cam.far = D * 4; cam.updateProjectionMatrix(); cam.position.set(tx, D * Math.sin(CAMERA_PITCH), ty + D * Math.cos(CAMERA_PITCH)); cam.lookAt(tx, 0, ty); cam.updateMatrixWorld(); vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
      const grid = 24, gx = Math.round(tx / grid) * grid, gy = Math.round(ty / grid) * grid, far = Math.max(span, span * h / w) * 0.72, sc = sun.shadow.camera; // the light moves in steps, so shadow edges do not crawl
      sun.target.position.set(gx, 0, gy); sun.position.set(gx - 340, 700, gy + 300); rim.target.position.set(gx, 0, gy); rim.position.set(gx + 200, 150, gy - 430); if (Math.abs(sc.right - far) > 30) { sc.left = sc.bottom = -far; sc.right = sc.top = far; sc.near = 50; sc.far = 1900; sc.updateProjectionMatrix(); }
      motes.count = gleam.count = 0; const t = uTime.value;
      if (!calm && tier < 3) for (let i = 0; i < 26; i++) { const wrap = (v, c, r) => c + ((v - c) % r + r * 1.5) % r - r / 2, k = 1.1 + 0.6 * Math.sin(t * 2 + i); put(motes, wrap(rnd(i) * 900 + t * 9, tx, span * 1.3), 22 + 16 * Math.sin(t * 0.7 + i * 2), wrap(rnd(i, 3) * 900 + Math.sin(t * 0.3 + i) * 40, ty, span * 1.3 * h / w), k, k, k, t, i, 0); }
      if (tx < 420 || ty < 520 || tx > WORLD - 420 || ty > WORLD - 520) for (let i = 0; i < 40; i++) { const side = i % 4, at = rnd(i, 8) * WORLD, o = 110 + rnd(i, 9) * 200, k = 11 * Math.max(0, Math.sin(t * 1.4 + i * 1.7)) ** 3; put(gleam, side < 2 ? at : side === 2 ? -o : WORLD + o, 1.2, side === 0 ? -o : side === 1 ? WORLD + o : at, k, k, k, 0, 0.6, 0); }
    },
    project(x, h, y, out = []) {
      V.set(x, h, y, 1).applyMatrix4(vp);
      out[0] = (V.x / V.w * 0.5 + 0.5) * vw;
      out[1] = (0.5 - V.y / V.w * 0.5) * vh;
      out[2] = V.w;
      return out;
    },
    ball(x, h, y, ux, uy, vx, vy, hz, c) { balls = more(balls); const i = balls.count++; M4.set(ux, 0, vx, x, 0, hz, 0, h, uy, 0, vy, y, 0, 0, 0, 1).toArray(balls.instanceMatrix.array, i * 16); balls.instanceColor.array.set(c, i * 3); },
    rod(x0, h0, y0, x1, h1, y1, rad, c) { rods = more(rods); const ax = x1 - x0, ay = h1 - h0, az = y1 - y0; let nx = -az, nz = ax, nl = Math.hypot(nx, nz); if (nl < 1e-4) { nx = 1; nz = 0; nl = 1; } nx *= rad / nl; nz *= rad / nl; let bx = ay * nz, by = az * nx - ax * nz, bz = -ay * nx; const bl = rad / (Math.hypot(bx, by, bz) || 1); const i = rods.count++; M4.set(nx, ax, bx * bl, x0, 0, ay, by * bl, h0, nz, az, bz * bl, y0, 0, 0, 0, 1).toArray(rods.instanceMatrix.array, i * 16); rods.instanceColor.array.set(c, i * 3); },
    blade(x, y, tx, h, ty, w, k) { const mx = (x + tx) / 2, my = (y + ty) / 2; api.rod(x, 0, y, mx, h * 0.6, my, w, BLADE[k]); api.rod(mx, h * 0.55, my, tx, h, ty, w * 0.62, TIP[k]); }, // tall grass: dark at the foot, bright at the tip
    tri(buf, x0, h0, y0, x1, h1, y1, x2, h2, y2, c, a = 1) { push(buf ? decals : plates, x0, h0, y0, x1, h1, y1, x2, h2, y2, c, a); },
    wedge(x, y, R, a0, a1, c, alpha) { const n = 18; for (let i = 0; i < n; i++) { const p = a0 + (a1 - a0) * i / n, q = a0 + (a1 - a0) * (i + 1) / n; push(decals, x, 0.6, y, x + Math.cos(p) * R, 0.6, y + Math.sin(p) * R, x + Math.cos(q) * R, 0.6, y + Math.sin(q) * R, c, alpha * 1.3); } },
    ring(x, y, r0, r1, c, alpha, dashes = 0, spin = 0) { const n = dashes ? dashes * 2 : 36; for (let i = 0; i < n; i++) { if (dashes && i % 2) continue; const p = spin + i / n * 6.2832, q = spin + (i + 1) / n * 6.2832, cp = Math.cos(p), sp = Math.sin(p), cq = Math.cos(q), sq = Math.sin(q); push(decals, x + cp * r0, 0.8, y + sp * r0, x + cp * r1, 0.8, y + sp * r1, x + cq * r1, 0.8, y + sq * r1, c, alpha); if (r0 > 0) push(decals, x + cp * r0, 0.8, y + sp * r0, x + cq * r1, 0.8, y + sq * r1, x + cq * r0, 0.8, y + sq * r0, c, alpha); } },
    animal(F, x, y, a, { phase = 0, look = null, glow = 0, squash = 1, lift = 0, size = 1 } = {}) { const r = F.r * size; stand(crowd(scene, store, F, look), x, lift, y, -a, r, squash, phase, glow, 1); if (shade.count < 138) put(shade, x, 0.45, y, r * (F.kind === 'snake' ? 1.9 : 1.5), 1, r * 1.15, 0, -a, 0); },
    end(now) {
      uTime.value = now / 1000; uT.value = calm ? 0 : now / 1000; for (const m of store.values()) ready(m); for (const m of [balls, rods, shade, motes, gleam]) ready(m);
      for (const b of [decals, plates]) { b.m.visible = b.n > 0; b.m.geometry.setDrawRange(0, b.n); for (const [at, k] of [[b.p, 3], [b.c, 4]]) { at.clearUpdateRanges(); at.addUpdateRange(0, b.n * k); at.needsUpdate = true; } }
      gl.render(scene, cam);
      pace(now);
    },
    title(now, w, h, hero, rival, look, extra) { // hero faces rival over the drop; extra flies behind them
      fit(w, h); const t = calm ? 2 : now / 1000, aspect = w / h, far = Math.max(9.8, 15.4 / aspect); uTime.value = t;
      eye.aspect = aspect; eye.updateProjectionMatrix(); eye.position.set(Math.sin(t * 0.3) * 0.68, 1.5 + far * 0.3, far); eye.lookAt(0, 1.95, 0); honey.rotation.y = t * 0.6; feet.count = pollen.count = 0; for (const m of cast.values()) m.count = 0;
      const act = (F, x, z, yaw, size, i, skin = null) => { const k = F.kind === 'snake' ? 0.82 : F.kind === 'bird' ? 0.85 : F.f.neck ? 0.72 : F.kind === 'quad' ? 0.92 : 1.08, beat = t * 2.7 + i; stand(crowd(stage, cast, F, skin), x, (F.kind === 'bird' ? 0.25 + 0.12 * Math.sin(beat) : 0.08) + (i === 3 ? 1.75 + 0.2 * Math.sin(beat) : 0), z, yaw + 0.08 * Math.sin(beat * 0.4), size * k, 1 + 0.035 * Math.sin(beat), Math.sin(beat * 0.5) * 0.12, 0, i === 3 ? 4 : 0.7); if (i !== 3) put(feet, x, 0.14, z, size * 1.7, 1, size * 1.35, 0, yaw, 0); };
      act(hero, -2.15, 0.55, -0.42, 1.12, 0, look); act(rival, 2.25, 0.1, Math.PI + 0.5, 1.34, 2); if (extra) act(extra, 3.3, -1.6, Math.PI + 0.35, 0.62, 3);
      for (let i = 0; i < 56; i++) { const r = 0.022 + 0.02 * Math.sin(i + t * 2); put(pollen, Math.sin(i * 3.6 + t * 0.06) * 7, (i * 2.34 + t * 0.35) % 7, 2 - rnd(i) * 9, r, r, r, t, i, 0); }
      for (const m of cast.values()) ready(m); ready(feet); ready(pollen); gl.render(stage, eye); pace(now);
    },
    portrait(out, F, look = null) {
      const g = out.getContext('2d'), ratio = gl.getPixelRatio(), el = gl.domElement, pw = Math.min(out.width, el.width), ph = Math.min(out.height, el.height); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, out.width, out.height); if (pw < 20 || ph < 20) return;
      for (const m of posed.values()) m.count = 0; const m = crowd(booth, posed, F, look), b = m.geometry.boundingBox; stand(m, 0, 0, 0, -0.75, 1, 1, 0.1, 0, 0); for (const q of posed.values()) ready(q);
      const wide = Math.min(2.3, Math.max(b.max.x, -b.min.x * 0.8, b.max.z * 0.85)), mid = (b.max.y + b.min.y) / 2, d = Math.max(wide * 0.94, (b.max.y - b.min.y) * 0.6 + 0.1) / Math.tan(0.2094) / Math.min(1, pw / ph); lens.aspect = pw / ph; lens.updateProjectionMatrix(); lens.position.set(0.1 * d, mid + d * 0.42, d * 0.92); lens.lookAt(0, mid * 0.95, 0);
      gl.setViewport(0, 0, pw / ratio, ph / ratio); gl.setScissor(0, 0, pw / ratio, ph / ratio); gl.setScissorTest(true); gl.setClearColor(0, 0); gl.render(booth, lens); g.drawImage(el, 0, el.height - ph, pw, ph, 0, 0, out.width, out.height);
      gl.setScissorTest(false); gl.setViewport(0, 0, el.width / ratio, el.height / ratio);
    },
  };
  return api;
}

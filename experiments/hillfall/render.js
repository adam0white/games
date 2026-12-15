// Hillfall view: draws a Sim with three.js. It reads the sim and its events and never changes them.
import { THREE, unitGeometries, hillModel, stumpModel, pileModel } from './models.js';
import { follow } from '../kit/feel.js';
import { honeyEffect, titleScene, shadows, insects, instances } from './spectacle.js';
import { plantGarden } from './garden.js';
import { CELL } from './maps.js';
import { HZ, C, UNITS, KINDS } from './sim.js';

export const TEAM_COLORS = ['#209dff', '#ff3e55'];
const BIOMES = {
  meadow: { a: '#a2c952', b: '#358957', soil: '#8a5a34', shore: '#c9b27a', water: '#28c8bf', rock: ['#8d8f94', '#a3a39c', '#77787e'], sky: '#bfe3ff', fog: '#a9d6a0', sun: '#fff1d6', flowers: ['#ffffff', '#ffd84a', '#ff8fb5'] },
  creek:  { a: '#8bbe57', b: '#258370', soil: '#7a5230', shore: '#b7a36c', water: '#26c1c2', rock: ['#7f8a8c', '#93a09c', '#6c777a'], sky: '#b6dcf2', fog: '#8fc4a4', sun: '#fff4dc', flowers: ['#8fb6ff', '#ffffff', '#c59bff'] },
  picnic: { a: '#f4f1ea', b: '#e2483f', soil: '#9a6a40', shore: '#f0d9b8', water: '#7fd0f0', rock: ['#ffc9de', '#bfe8c8', '#ffe3a3', '#c9d8ff'], sky: '#ffe9d2', fog: '#f3d9c4', sun: '#fff6e8', flowers: ['#ffd84a'] },
  dunes:  { a: '#f4ce82', b: '#ca8648', soil: '#a8743e', shore: '#bfa56a', water: '#36a7b8', rock: ['#c08a56', '#b17a48', '#d09a66'], sky: '#ffe2b0', fog: '#efd09a', sun: '#ffe7c2', flowers: ['#ff7a59', '#ffffff'] },
  frost:  { a: '#eef4fb', b: '#d6e4f2', soil: '#7d6a5a', shore: '#cfe0ee', water: '#a8d8f0', rock: ['#b9d7ec', '#d3e8f6', '#9cc3df'], sky: '#dcecff', fog: '#d5e6f5', sun: '#ffffff', flowers: ['#d2413f', '#ffffff'] },
};
const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpV = new THREE.Vector3(), tmpS = new THREE.Vector3(), tmpC = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0);
const hash2 = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const noise = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy); const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1); return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy; };

export class View {
  constructor(canvas, { rich = true, renderer } = {}) {
    this.canvas = canvas; this.rich = rich;
    const r = this.renderer = renderer ?? new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.04;
    r.shadowMap.enabled = rich; r.shadowMap.type = THREE.PCFShadowMap;
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(36, 1, 1, 400);
    this.target = new THREE.Vector3(); this.dist = 56; this.pitch = 1.0; this.yaw = 0; this.shakeAmt = 0; this.time = 0; this.orbit = false;
    this.reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    this.title = false; this.tracking = false;
    this.uTime = { value: 0 }; this.world = null; this.fogOn = true; this.viewTeam = 0;
    this.pos = new Map(); this.selected = new Set(); this.fx = []; this.shots = []; this.rings = []; this.parts = [];
    this.ray = new THREE.Raycaster(); this.ground = new THREE.Plane(UP, 0);
    this.geos = unitGeometries();
    this.unitMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.55, metalness: 0.05 });
    this.unitMat.onBeforeCompile = sh => {
      sh.uniforms.uTime = this.uTime;
      sh.vertexShader = 'attribute float aTeam;\nattribute float aLeg;\nattribute vec3 aTint;\nattribute vec3 aAnim;\nuniform float uTime;\n' + sh.vertexShader
        .replace('#include <color_vertex>', '#include <color_vertex>\n vColor.rgb = mix(vColor.rgb, aTint * (0.3 + 0.7 * vColor.r), aTeam) * 1.15 + aAnim.z;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n if (aLeg > 1.5) { transformed.y += abs(position.x) * sin(uTime * 55.0 + aAnim.y) * 0.6; } else if (abs(aLeg) > 0.5) { float sw = sin(uTime * 17.0 + aAnim.y) * aLeg * aAnim.x; transformed.z += sw * 0.17; transformed.y += max(0.0, sw) * 0.07; }');
    };
    this.resize();
  }

  resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    this.renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, this.rich ? 2 : 1.25)); this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.fov = w < h ? 44 : 34; this.camera.updateProjectionMatrix(); this.w = w; this.h = h;
  }

  dispose() {
    if (this.world) {
      this.scene.remove(this.world);
      const freed = new Set();
      const free = asset => {
        if (!asset || freed.has(asset) || asset === this.unitMat) return;
        asset.dispose?.(); freed.add(asset);
      };
      this.world.traverse(o => {
        if (o.isInstancedMesh) free(o);
        free(o.geometry); free(o.material?.map); free(o.material); free(o.shadow);
      });
      this.world = null;
    }
    this.pos.clear(); this.shots = []; this.rings = []; this.parts = []; this.selected.clear();
    this.shakeAmt = 0; this.tracking = false; this.lastDelivery = null;
  }

  // ---- build the world for a sim
  setMap(sim, { fog = true, viewTeam = 0 } = {}) {
    this.dispose(); this.sim = sim; this.fogOn = fog && !sim.mut.has('nofog'); this.viewTeam = viewTeam;
    const m = sim.map, B = this.biome = BIOMES[m.biome] ?? BIOMES.meadow, { W, H, gw, gh, block } = m, world = this.world = new THREE.Group();
    this.scene.add(world); this.scene.background = new THREE.Color(B.sky); this.scene.fog = new THREE.Fog(B.fog, 90, 240);
    const hemi = new THREE.HemisphereLight(B.sky, '#f4c590', 1.45), sun = this.sun = new THREE.DirectionalLight(B.sun, 2.05);
    sun.castShadow = this.rich; sun.shadow.mapSize.set(2048, 2048); const sc = sun.shadow.camera; sc.left = -46; sc.right = 46; sc.top = 46; sc.bottom = -46; sc.near = 10; sc.far = 220; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05;
    const rim = new THREE.DirectionalLight('#ffe8ae', 1.15);
    rim.position.set(12, 9, -26);
    world.add(hemi, sun, sun.target, rim);

    // ground
    const sx = gw * 2, sy = gh * 2, geo = new THREE.PlaneGeometry(W, H, sx, sy); geo.rotateX(-Math.PI / 2); geo.translate(W / 2, 0, H / 2);
    const pos = geo.attributes.position, col = new Float32Array(pos.count * 3), ca = new THREE.Color(B.a), cb = new THREE.Color(B.b), soil = new THREE.Color(B.soil), shore = new THREE.Color(B.shore), rockC = new THREE.Color(B.rock[0]);
    const at = (cx, cy) => (cx < 0 || cy < 0 || cx >= gw || cy >= gh) ? 0 : block[cy * gw + cx];
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), cx = x / CELL - 0.5, cy = z / CELL - 0.5, x0 = Math.floor(cx), y0 = Math.floor(cy), fx = cx - x0, fy = cy - y0;
      let wet = 0, rock = 0;
      for (let k = 0; k < 4; k++) { const b = at(x0 + (k & 1), y0 + (k >> 1)), w = ((k & 1) ? fx : 1 - fx) * ((k >> 1) ? fy : 1 - fy); if (b === 2) wet += w; else if (b === 1) rock += w; }
      const n = noise(x * 0.18, z * 0.18), n2 = noise(x * 0.6 + 40, z * 0.6);
      pos.setY(i, 0.055 + n * 0.12 + n2 * 0.065 - wet * 1.1 + rock * 0.24);
      if (m.biome === 'picnic') { const a = Math.floor(x / 4) % 2, b = Math.floor(z / 4) % 2; tmpC.copy(ca); if (a && b) tmpC.copy(cb); else if (a || b) tmpC.lerpColors(ca, cb, 0.45); tmpC.multiplyScalar(0.94 + n2 * 0.08); }
      else tmpC.lerpColors(ca, cb, Math.min(1, Math.max(0, n * 1.4 - 0.2 + n2 * 0.3)));
      let near = 1; for (const h of m.hills) near = Math.min(near, Math.sqrt((h.x - x) * (h.x - x) + (h.y - z) * (h.y - z)) / 7.5);
      if (near < 1) tmpC.lerp(soil, (1 - near) * 0.85);
      if (wet > 0.02) tmpC.lerp(shore, Math.min(1, wet * 2.2)); if (rock > 0.1) tmpC.lerp(rockC, Math.min(0.6, rock * 0.7));
      // Long patches of canopy shade and contact darkening under each prop.
      const canopy = noise(x * 0.075 + z * 0.023, z * 0.14);
      let light = 0.68 + 0.51 * canopy + 0.15 * n2;
      for (const props of [m.piles, m.stumps]) for (const p of props) {
        const d = (x - p.x) ** 2 + (z - p.y) ** 2;
        if (d < 12) light *= 0.38 + 0.62 * Math.min(1, d / 12);
      }
      tmpC.multiplyScalar(light);
      col[i * 3] = tmpC.r; col[i * 3 + 1] = tmpC.g; col[i * 3 + 2] = tmpC.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
    const groundMesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: m.biome !== 'picnic' })); groundMesh.receiveShadow = true; world.add(groundMesh);
    const around = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshStandardMaterial({ color: new THREE.Color(m.biome === 'picnic' ? '#6fb24a' : B.b).multiplyScalar(0.82), roughness: 1 })); around.rotation.x = -Math.PI / 2; around.position.set(W / 2, -0.5, H / 2); around.receiveShadow = true; world.add(around);
    const water = this.water = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshStandardMaterial({ color: B.water, roughness: m.biome === 'frost' ? 0.15 : 0.08, metalness: 0.2, transparent: true, opacity: m.biome === 'frost' ? 0.95 : 0.78 })); water.rotation.x = -Math.PI / 2; water.position.set(W / 2, -0.3, H / 2); world.add(water);

    // rocks and small things, instanced
    const rocks = [], decor = { pebble: [], shroom: [] };
    for (let cy = 0; cy < gh; cy++) for (let cx = 0; cx < gw; cx++) {
      const b = block[cy * gw + cx], x = (cx + 0.5) * CELL, z = (cy + 0.5) * CELL, h = hash2(cx * 7 + 3, cy * 13 + 1), h2 = hash2(cx + 91, cy + 17);
      if (b === 1) { rocks.push({ x: x + (h - 0.5) * 0.6, z: z + (h2 - 0.5) * 0.6, s: 0.95 + h * 0.75, r: h * 6, c: B.rock[Math.floor(h2 * B.rock.length)] }); continue; }
      if (b === 2) continue;
      if (m.hills.some(p => (p.x - x) * (p.x - x) + (p.y - z) * (p.y - z) < 30) || m.stumps.some(p => (p.x - x) * (p.x - x) + (p.y - z) * (p.y - z) < 9) || m.piles.some(p => (p.x - x) * (p.x - x) + (p.y - z) * (p.y - z) < 6)) continue;
      const px = x + (h - 0.5) * 1.6, pz = z + (h2 - 0.5) * 1.6;
      if (m.biome === 'picnic') { if (h < 0.08) decor.pebble.push({ x: px, z: pz, s: 0.12 + h2 * 0.1, c: '#e8c88a' }); continue; }
      if (h >= 0.5 && h < 0.56) decor.pebble.push({ x: px, z: pz, s: 0.15 + h2 * 0.25, c: m.biome === 'frost' ? '#ffffff' : B.rock[0] });
      else if (h >= 0.56 && h < 0.575 && m.biome !== 'dunes') decor.shroom.push({ x: px, z: pz, s: 0.7 + h2 * 0.7 });
    }
    const inst = (geo, material, list, fn, shadow = true) => {
      if (!list.length) return null; const im = new THREE.InstancedMesh(geo, material, list.length);
      list.forEach((d, i) => { fn(d); im.setMatrixAt(i, tmpM); if (d.c) im.setColorAt(i, tmpC.set(d.c)); });
      im.castShadow = shadow && this.rich; im.receiveShadow = true; world.add(im); return im;
    };
    const place = (d, y = 0, sy = 1) => tmpM.compose(tmpV.set(d.x, y, d.z), tmpQ.setFromAxisAngle(UP, d.r ?? 0), tmpS.set(d.s, d.s * sy, d.s));
    const rockGeo = m.biome === 'picnic' ? new THREE.CylinderGeometry(1, 1, 0.9, 10) : m.biome === 'frost' ? new THREE.ConeGeometry(0.9, 2.4, 5) : new THREE.IcosahedronGeometry(1, 0);
    inst(rockGeo, new THREE.MeshStandardMaterial({ flatShading: true, roughness: m.biome === 'frost' ? 0.2 : 0.85 }), rocks, d => place(d, m.biome === 'frost' ? 0.9 : 0.45, m.biome === 'picnic' ? 1 : 0.8 + (d.r % 1) * 0.5));
    plantGarden(world, m, B, this.rich, this.uTime);
    inst(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ flatShading: true }), decor.pebble, d => place(d, 0.12, 0.6));
    const cap = new THREE.SphereGeometry(0.32, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2); cap.translate(0, 0.42, 0);
    inst(cap, new THREE.MeshStandardMaterial({ color: m.biome === 'frost' ? '#d2413f' : '#d8493c', roughness: 0.5 }), decor.shroom, d => place(d, 0.1));
    const st2 = new THREE.CylinderGeometry(0.09, 0.12, 0.45, 6); st2.translate(0, 0.22, 0);
    inst(st2, new THREE.MeshStandardMaterial({ color: '#f3ead8' }), decor.shroom, d => place(d, 0.1));

    // hills, stumps, piles
    this.hillViews = sim.hills.map(h => { if (!h) return null; const g = hillModel(TEAM_COLORS[h.team], B.soil); g.position.set(h.x, 0, h.y); world.add(g); return g; });
    this.stumpViews = sim.stumps.map(s => {
      const g = stumpModel(); g.position.set(s.x, 0, s.y); g.rotation.y = hash2(s.i, 5) * 6; world.add(g);
      const ring = new THREE.Mesh(new THREE.RingGeometry(C.captureR - 0.25, C.captureR, 40), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.35, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.set(s.x, 0.5, s.y); world.add(ring);
      const fill = new THREE.Mesh(new THREE.CircleGeometry(C.captureR - 0.3, 40), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.0, depthWrite: false })); fill.rotation.x = -Math.PI / 2; fill.position.set(s.x, 0.48, s.y); world.add(fill);
      return { g, ring, fill, owner: -2, grown: false };
    });
    this.pileViews = []; this.syncPiles();

    // units: one instanced mesh per kind
    this.unitMeshes = {};
    for (const kind of KINDS) {
      this.unitMeshes[kind] = insects(world, this.geos[kind], this.unitMat, kind === 'gnat' ? 48 : 150, this.rich);
    }
    const mk = (geo, material, cap) => instances(world, geo, material, cap);
    this.shade = shadows(world, 240);
    this.drawHoney = sim.honey && honeyEffect(this, TEAM_COLORS);
    this.aim = null;
    const aiming = new THREE.RingGeometry(0.975, 1, 80).rotateX(-Math.PI / 2);
    this.reticle = new THREE.Mesh(aiming, new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false }));
    this.reticle.renderOrder = 19; this.reticle.visible = false; world.add(this.reticle);
    const ringGeo = new THREE.RingGeometry(0.78, 1, 20); ringGeo.rotateX(-Math.PI / 2);
    this.selMesh = mk(ringGeo, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, depthWrite: false }), 200);
    const barGeo = new THREE.PlaneGeometry(1, 0.14); barGeo.translate(0.5, 0, 0);
    this.barBack = mk(barGeo, new THREE.MeshBasicMaterial({ color: '#10151c', depthTest: false, transparent: true, opacity: 0.75 }), 260);
    this.barFill = mk(barGeo, new THREE.MeshBasicMaterial({ depthTest: false, transparent: true }), 260); this.barBack.renderOrder = 20; this.barFill.renderOrder = 21;
    this.carryMesh = mk(new THREE.IcosahedronGeometry(0.2, 0), new THREE.MeshStandardMaterial({ color: '#f2dba8', flatShading: true }), 120);
    this.shotMesh = mk(new THREE.SphereGeometry(0.2, 6, 5), new THREE.MeshBasicMaterial({ color: '#ffffff' }), 120);
    this.partMesh = mk(new THREE.IcosahedronGeometry(0.11, 0), new THREE.MeshBasicMaterial({ color: '#ffffff' }), 500);
    const fxGeo = new THREE.RingGeometry(0.86, 1, 48); fxGeo.rotateX(-Math.PI / 2);
    this.fxPool = Array.from({ length: 10 }, () => { const me = new THREE.Mesh(fxGeo, new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0, depthWrite: false, depthTest: false })); me.visible = false; me.renderOrder = 15; world.add(me); return me; });
    const discGeo = new THREE.CircleGeometry(1, 40); discGeo.rotateX(-Math.PI / 2);
    this.discPool = Array.from({ length: 4 }, () => { const me = new THREE.Mesh(discGeo, new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0, depthWrite: false })); me.visible = false; world.add(me); return me; });

    // drifting motes: pollen, or snow on the frost map
    const N = 90, mp = new Float32Array(N * 3); for (let i = 0; i < N; i++) { mp[i * 3] = hash2(i, 1) * W; mp[i * 3 + 1] = 1 + hash2(i, 2) * 9; mp[i * 3 + 2] = hash2(i, 3) * H; }
    const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(mp, 3));
    this.motes = new THREE.Points(mg, new THREE.PointsMaterial({ color: m.biome === 'frost' ? '#ffffff' : '#fff7c2', size: m.biome === 'frost' ? 0.28 : 0.2, transparent: true, opacity: 0.8, depthWrite: false })); world.add(this.motes);

    // fog of war: a dark sheet whose holes follow what the player's side can see
    this.vis = new Uint8Array(gw * gh); this.seen = new Uint8Array(gw * gh); this.fogData = new Uint8Array(gw * gh * 4); this.fogCur = new Float32Array(gw * gh).fill(this.fogOn ? 0.85 : 0);
    this.fogTex = new THREE.DataTexture(this.fogData, gw, gh, THREE.RGBAFormat); this.fogTex.magFilter = THREE.LinearFilter; this.fogTex.minFilter = THREE.LinearFilter; this.fogTex.flipY = false;
    const fg = new THREE.PlaneGeometry(W, H); fg.rotateX(-Math.PI / 2); fg.translate(W / 2, 0.02, H / 2);
    // PlaneGeometry uv v runs opposite to z after the rotation, so flip it to match grid rows
    const uv = fg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
    this.fogMesh = new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ map: this.fogTex, transparent: true, depthTest: false, depthWrite: false, color: '#131536' })); this.fogMesh.renderOrder = 10; this.fogMesh.visible = this.fogOn; world.add(this.fogMesh);
    this.fogTick = 0; this.updateFog(true);
    const home = sim.hills[viewTeam] ?? { x: W / 2, y: H / 2 }; this.target.set(home.x, 0, home.y - 6); this.dist = this.w < this.h ? 34 : 44; this.yaw = 0; this.pitch = 0.94;
  }

  syncPiles() {
    const sim = this.sim;
    for (let i = 0; i < sim.piles.length; i++) {
      const p = sim.piles[i]; let v = this.pileViews[i];
      if (!v) { const g = pileModel(p.kind); g.position.set(p.x, p.fresh ? 26 : 0, p.y); g.rotation.y = hash2(i, 9) * 6; this.world.add(g); v = this.pileViews[i] = { g, shown: -1, vy: 0 }; }
      if (v.g.position.y > 0) { v.vy -= 0.05; v.g.position.y = Math.max(0, v.g.position.y + v.vy); if (v.g.position.y === 0) { this.burst(p.x, p.y, '#ffb347', 26, 0.5); this.shake(0.7); } }
      const f = p.amount / p.max, bits = v.g.userData.bits, n = p.amount <= 0 ? 0 : Math.max(1, Math.ceil(f * bits.length));
      if (n !== v.shown) { v.shown = n; bits.forEach((b, k) => { b.visible = k >= bits.length - n; }); }
      if (bits.length === 1 && p.amount > 0) v.g.scale.setScalar(0.45 + f * 0.55);
    }
  }

  updateFog(force = false) {
    const sim = this.sim, { gw, gh } = sim, vis = this.vis; if (!this.fogOn) { vis.fill(1); return; }
    vis.fill(0);
    const see = (x, y, r) => { const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL), cr = Math.ceil(r / CELL); for (let dy = -cr; dy <= cr; dy++) for (let dx = -cr; dx <= cr; dx++) { if (dx * dx + dy * dy > cr * cr) continue; const nx = cx + dx, ny = cy + dy; if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue; vis[ny * gw + nx] = 1; } };
    for (const u of sim.units) if (u.team === this.viewTeam) see(u.x, u.y, u.fly ? 14 : 12);
    const h = sim.hills[this.viewTeam]; if (h) see(h.x, h.y, 20);
    for (const s of sim.stumps) if (s.owner === this.viewTeam) see(s.x, s.y, 14);
    // The prize and its immediate fight are public to both colonies.
    if (sim.honey) see(sim.honey.x, sim.honey.y, 9);
    for (let i = 0; i < vis.length; i++) if (vis[i]) this.seen[i] = 1;
    for (let i = 0; i < vis.length; i++) { const cx = i % gw, cy = (i - cx) / gw; let sum = 0, n = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const nx = cx + dx, ny = cy + dy; if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue; const j = ny * gw + nx; sum += vis[j] ? 0 : this.seen[j] ? 0.32 : 0.6; n++; } const want = sum / n; this.fogCur[i] = force ? want : this.fogCur[i] + (want - this.fogCur[i]) * 0.35; this.fogData[i * 4] = 255; this.fogData[i * 4 + 1] = 255; this.fogData[i * 4 + 2] = 255; this.fogData[i * 4 + 3] = this.fogCur[i] * 255; }
    this.fogTex.needsUpdate = true;
  }
  visibleAt(x, y) { return !this.fogOn || this.vis[this.sim.cellOf(x, y)] === 1; }

  // ---- effects from sim events
  burst(x, y, color, n = 8, speed = 0.25, h = 0.5) { for (let i = 0; i < n && this.parts.length < 480; i++) { const a = Math.random() * 6.283, s = speed * (0.4 + Math.random()); this.parts.push({ x, y: h, z: y, vx: Math.cos(a) * s, vy: 0.12 + Math.random() * 0.25, vz: Math.sin(a) * s, life: 1, c: new THREE.Color(color), s: 0.7 + Math.random() * 0.9 }); } }
  ring(x, y, color, r0, r1, dur = 0.6) { const me = this.fxPool.find(f => !f.visible); if (!me) return; me.visible = true; me.position.set(x, 0.3, y); me.material.color.set(color); this.rings.push({ me, r0, r1, t: 0, dur }); }
  disc(x, y, color, r, dur = 1.2) { const me = this.discPool.find(f => !f.visible); if (!me) return; me.visible = true; me.position.set(x, 0.35, y); me.scale.setScalar(r); me.material.color.set(color); this.rings.push({ me, disc: true, t: 0, dur }); }
  shake(a) { if (!this.reduced) this.shakeAmt = Math.min(1.6, this.shakeAmt + a); }
  handle(events) {
    for (const e of events) {
      const seen = e.x === undefined || this.visibleAt(e.x, e.y);
      if (e.type === 'lift' || e.type === 'drop' || e.type === 'honey') {
        this.ring(e.x, e.y, e.type === 'lift' ? TEAM_COLORS[e.team] : '#fff4a3', 0.8, 5);
        this.burst(e.x, e.y, '#ffcb28', 22, 0.19, 2.3);
      } else if (e.type === 'deliver' || e.type === 'swarm') {
        this.ring(e.x, e.y, '#ffdd56', 1, 13, 0.95);
        this.burst(e.x, e.y, '#ffbf20', 75, 0.47, 3);
        this.burst(e.x, e.y, TEAM_COLORS[e.team], 32, 0.33, 2);
        this.shake(e.type === 'deliver' ? 0.32 : 0.88);
      } else if (e.type === 'bite') {
        const p = this.pos.get(e.id);
        if (p) p.lunge = 1;
      } else if (e.type === 'shot') { if (seen) this.shots.push({ x: e.x, z: e.y, tx: e.tx, tz: e.ty, t: 0, dur: e.ticks / HZ, c: TEAM_COLORS[e.team], y0: e.high ? 2.6 : 0.8, y1: e.fly ? 2.6 : 0.5 }); }
      else if (e.type === 'hit') { const p = this.pos.get(e.id); if (p) p.flash = 1; if (seen) this.burst(e.x, e.y, '#fff2a8', 2, 0.12, e.fly ? 2.6 : 0.5); }
      else if (e.type === 'death') { if (seen && !e.quiet) { this.burst(e.x, e.y, TEAM_COLORS[e.team], e.kind === 'beetle' ? 22 : 10, 0.3, e.fly ? 2.6 : 0.5); this.burst(e.x, e.y, '#2a1c18', 5, 0.2); if (e.kind === 'beetle') this.shake(0.35); } }
      else if (e.type === 'hillhit') { this.burst(e.x + (Math.random() - 0.5) * 4, e.y + (Math.random() - 0.5) * 4, this.biome.soil, 4, 0.25, 1.5); if (e.team === this.viewTeam) this.shake(0.08); const hv = this.hillViews[e.team]; if (hv) hv.userData.hit = 1; }
      else if (e.type === 'capture') { this.ring(e.x, e.y, TEAM_COLORS[e.team], 1, 9, 0.9); this.burst(e.x, e.y, TEAM_COLORS[e.team], 24, 0.4, 2); }
      else if (e.type === 'power') { const c = e.kind === 'frenzy' ? '#ff9a3c' : e.kind === 'mend' ? '#7dffa0' : '#d8d8d8'; this.ring(e.x, e.y, c, 0.5, e.r, 0.7); this.disc(e.x, e.y, c, e.r, 1.4); this.burst(e.x, e.y, c, 30, 0.5, 1); }
      else if (e.type === 'deposit') { if (seen && e.team === this.viewTeam) this.burst(e.x, e.y, '#ffe08a', 3, 0.1, 1); }
      else if (e.type === 'spawn') { const p = this.pos.get(e.id); if (p) p.born = 0; }
      else if (e.type === 'tier') { this.ring(e.x, e.y, '#ffe08a', 1, 12, 1.2); this.burst(e.x, e.y, '#ffe08a', 40, 0.5, 3); }
      else if (e.type === 'over') { for (let i = 0; i < 6; i++) this.burst(e.x + (Math.random() - 0.5) * 5, e.y + (Math.random() - 0.5) * 5, this.biome.soil, 30, 0.7, 2); this.shake(1.6); const hv = this.hillViews[1 - e.winner]; if (hv) hv.userData.fall = 0.001; }
      else if (e.type === 'wave') { this.ring(e.x, e.y, TEAM_COLORS[1], 2, 14, 1.4); }
    }
  }
  marker(x, y, color = '#ffffff') { this.ring(x, y, color, 2.2, 0.4, 0.45); }

  // ---- every frame
  frame(dt) {
    const sim = this.sim; if (!sim) return;
    this.time += dt; this.uTime.value = this.time;
    if (this.title) {
      this.drawTitle ??= titleScene(this, TEAM_COLORS);
      this.drawTitle(this.reduced ? 0 : this.time, this.camera.aspect);
      return;
    }
    if (this.tracking && sim.honey) this.followHoney(dt);
    const k = 1 - Math.exp(-dt * 16), kr = 1 - Math.exp(-dt * 10);
    if (++this.fogTick % 6 === 0) this.updateFog();
    const counts = {}; for (const kind of KINDS) counts[kind] = 0;
    let nSel = 0, nBar = 0, nCarry = 0, nShade = 0; const alive = new Set(), camQ = this.camera.quaternion;
    for (const u of sim.units) {
      alive.add(u.id);
      let p = this.pos.get(u.id); if (!p) { p = { x: u.x, y: u.y, a: Math.atan2(u.fx, u.fy), born: 0, flash: 0, lunge: 0, phase: (u.id * 2.399) % 6.283 }; this.pos.set(u.id, p); }
      p.x += (u.x - p.x) * k; p.y += (u.y - p.y) * k; p.born = Math.min(1, p.born + dt * 3.5); p.flash = Math.max(0, p.flash - dt * 6);
      const want = Math.atan2(u.fx, u.fy); let da = want - p.a; while (da > Math.PI) da -= 6.283; while (da < -Math.PI) da += 6.283; p.a += da * kr;
      if (u.team !== this.viewTeam && !this.visibleAt(u.x, u.y)) continue;
      const im = this.unitMeshes[u.kind], i = counts[u.kind]; if (i >= im.instanceMatrix.count) continue; counts[u.kind]++;
      const st = UNITS[u.kind], big = (u.kind === 'beetle' && u.maxHp > 500 ? 1.3 : 1) * (0.3 + 0.7 * p.born) * (1 + p.flash * 0.12);
      const carrying = sim.honey?.carrier === u.id;
      const height = u.fly ? (carrying ? 0.86 : 2.5) + Math.sin(this.time * 3 + p.phase) * 0.18 : 0.17;
      const y = height + (u.moving ? Math.abs(Math.sin(this.time * 17 + p.phase)) * 0.06 : 0);
      p.lunge = Math.max(0, p.lunge - dt * 5);
      const thrust = this.reduced ? 0 : Math.sin(p.lunge * Math.PI) * 0.38;
      tmpM.compose(tmpV.set(p.x + u.fx * thrust, y + thrust * 0.35, p.y + u.fy * thrust),
        tmpQ.setFromAxisAngle(UP, p.a), tmpS.set(big, big - thrust * 0.25, big + thrust * 0.4));
      im.setMatrixAt(i, tmpM);
      if (nShade < this.shade.instanceMatrix.count) {
        const radius = (st.r + 0.48) * big;
        tmpM.compose(tmpV.set(p.x + 0.09, 0.255, p.y - 0.06), tmpQ, tmpS.set(radius, 1, radius * 1.42));
        this.shade.setMatrixAt(nShade++, tmpM);
      }
      const tint = im.geometry.attributes.aTint, anim = im.geometry.attributes.aAnim; tmpC.set(TEAM_COLORS[u.team]); if (u.buff > 0) tmpC.lerp(new THREE.Color('#ffb040'), 0.45 + 0.25 * Math.sin(this.time * 20));
      tint.setXYZ(i, tmpC.r, tmpC.g, tmpC.b); anim.setXYZ(i, u.moving ? 1 : (u.work > 0 ? 0.5 : 0), p.phase, p.flash * 0.7);
      if (this.selected.has(u.id) && nSel < 200) { tmpM.compose(tmpV.set(p.x, 0.32, p.y), tmpQ.identity(), tmpS.setScalar(st.r * 1.7 + 0.25)); this.selMesh.setMatrixAt(nSel++, tmpM); }
      if ((u.hp < u.maxHp || this.selected.has(u.id)) && nBar < 260) {
        const w = 0.9 + st.r * 1.2, f = Math.max(0, u.hp / u.maxHp); tmpV.set(-w / 2, 0, 0).applyQuaternion(camQ);
        const bx = p.x + tmpV.x, by = y + 1.0 + st.r + tmpV.y, bz = p.y + tmpV.z;
        tmpM.compose(tmpV.set(bx, by, bz), camQ, tmpS.set(w, 1, 1)); this.barBack.setMatrixAt(nBar, tmpM);
        tmpM.compose(tmpV.set(bx, by, bz), camQ, tmpS.set(w * f, 0.8, 1)); this.barFill.setMatrixAt(nBar, tmpM);
        this.barFill.setColorAt(nBar, tmpC.set(u.team === this.viewTeam ? (f > 0.5 ? '#58e36b' : f > 0.25 ? '#ffd23f' : '#ff5a4d') : '#ff6b6b')); nBar++;
      }
      if (u.carry > 0 && nCarry < 120) { tmpM.compose(tmpV.set(p.x + Math.sin(p.a) * 0.55, 0.62, p.y + Math.cos(p.a) * 0.55), tmpQ.identity(), tmpS.setScalar(1)); this.carryMesh.setMatrixAt(nCarry++, tmpM); }
    }
    for (const id of this.pos.keys()) if (!alive.has(id)) this.pos.delete(id);
    for (const kind of KINDS) { const im = this.unitMeshes[kind]; im.count = counts[kind]; im.instanceMatrix.needsUpdate = true; im.geometry.attributes.aTint.needsUpdate = true; im.geometry.attributes.aAnim.needsUpdate = true; }
    this.shade.count = nShade; this.shade.instanceMatrix.needsUpdate = true;
    this.drawHoney?.(this.time);
    this.reticle.visible = !!this.aim;
    if (this.aim) {
      this.reticle.material.color.set(this.aim.color);
      this.reticle.position.set(this.aim.point.x, 0.37, this.aim.point.y);
      this.reticle.scale.setScalar(this.aim.r);
    }
    // hills get a bar too
    for (const h of sim.hills) { if (!h || nBar >= 260) continue; const w = 7, f = Math.max(0, h.hp / h.maxHp); tmpV.set(-w / 2, 0, 0).applyQuaternion(camQ); const bx = h.x + tmpV.x, by = 5.6 + tmpV.y, bz = h.y + tmpV.z; tmpM.compose(tmpV.set(bx, by, bz), camQ, tmpS.set(w, 2.4, 1)); this.barBack.setMatrixAt(nBar, tmpM); tmpM.compose(tmpV.set(bx, by, bz), camQ, tmpS.set(w * f, 2, 1)); this.barFill.setMatrixAt(nBar, tmpM); this.barFill.setColorAt(nBar, tmpC.set(TEAM_COLORS[h.team])); nBar++; }
    this.selMesh.count = nSel; this.selMesh.instanceMatrix.needsUpdate = true; this.selMesh.rotation.y = 0;
    this.barBack.count = nBar; this.barFill.count = nBar; this.barBack.instanceMatrix.needsUpdate = true; this.barFill.instanceMatrix.needsUpdate = true; if (this.barFill.instanceColor) this.barFill.instanceColor.needsUpdate = true;
    this.carryMesh.count = nCarry; this.carryMesh.instanceMatrix.needsUpdate = true;

    // stumps and hills
    sim.stumps.forEach((s, i) => {
      const v = this.stumpViews[i];
      // Keep the carrier and its pursuers visible at a crowded crossing.
      const busy = sim.honey && (sim.honey.x - s.x) ** 2 + (sim.honey.y - s.y) ** 2 < 13;
      v.g.scale.y = follow(v.g.scale.y, busy ? 0.11 : 1, dt, 10);
      v.g.userData.flag.visible = !busy;
      v.ring.visible = !busy || s.owner >= 0 || s.cap > 0;
      if (v.owner !== s.owner) { v.owner = s.owner; const c = s.owner < 0 ? '#cfcfcf' : TEAM_COLORS[s.owner]; v.g.userData.flagMat.color.set(c); v.g.userData.flagMat.emissive.set(s.owner < 0 ? '#000000' : c); v.g.userData.flagMat.emissiveIntensity = 0.3; v.ring.material.color.set(c); }
      const grown = s.owner >= 0 && sim.tick - s.since >= C.thornGrow * HZ, th = v.g.userData.thorn; th.visible = s.owner >= 0; const want = grown ? 1 : s.owner >= 0 ? 0.25 + 0.5 * (sim.tick - s.since) / (C.thornGrow * HZ) : 0; th.scale.setScalar(th.scale.x + (want - th.scale.x) * 0.1 || 0.01);
      v.g.userData.flag.rotation.y = Math.sin(this.time * 2 + i) * 0.3;
      const capF = s.cap / (C.captureTime * HZ); v.fill.material.opacity = capF > 0 ? 0.25 + 0.2 * Math.sin(this.time * 8) : 0; if (capF > 0) { v.fill.material.color.set(TEAM_COLORS[s.capTeam] ?? '#fff'); v.fill.scale.setScalar(Math.max(0.05, capF)); }
      v.ring.material.opacity = s.contested ? 0.5 + 0.4 * Math.sin(this.time * 12) : 0.35;
    });
    sim.hills.forEach((h, i) => { const g = this.hillViews[i]; if (!g) return; const ud = g.userData; ud.leaf.rotation.y = Math.sin(this.time * 2.2 + i) * 0.35; if (ud.hit > 0) { ud.hit = Math.max(0, ud.hit - dt * 5); g.scale.setScalar(1 + ud.hit * 0.03); } if (ud.fall) { ud.fall = Math.min(1, ud.fall + dt * 0.9); g.scale.set(1 + ud.fall * 0.25, 1 - ud.fall * 0.8, 1 + ud.fall * 0.25); } });
    this.syncPiles();

    // shots fly in an arc
    let ns = 0; this.shots = this.shots.filter(s => { s.t += dt; const f = s.t / s.dur; if (f >= 1) { this.burst(s.tx, s.tz, '#c8ff7a', 3, 0.15, s.y1); return false; } if (ns < 120) { tmpM.compose(tmpV.set(s.x + (s.tx - s.x) * f, s.y0 + (s.y1 - s.y0) * f + Math.sin(f * Math.PI) * 1.6, s.z + (s.tz - s.z) * f), tmpQ.identity(), tmpS.setScalar(1)); this.shotMesh.setMatrixAt(ns, tmpM); this.shotMesh.setColorAt(ns, tmpC.set(s.c).lerp(new THREE.Color('#d8ff8a'), 0.6)); ns++; } return true; });
    this.shotMesh.count = ns; this.shotMesh.instanceMatrix.needsUpdate = true; if (this.shotMesh.instanceColor) this.shotMesh.instanceColor.needsUpdate = true;
    let np = 0; this.parts = this.parts.filter(p => { p.life -= dt * 1.6; if (p.life <= 0) return false; p.vy -= dt * 1.1; const frames = dt * 48, drag = 0.92 ** frames; p.x += p.vx * frames; p.y = Math.max(0.1, p.y + p.vy * frames); p.z += p.vz * frames; p.vx *= drag; p.vz *= drag; tmpM.compose(tmpV.set(p.x, p.y, p.z), tmpQ.identity(), tmpS.setScalar(p.s * p.life)); this.partMesh.setMatrixAt(np, tmpM); this.partMesh.setColorAt(np, p.c); np++; return true; });
    this.partMesh.count = np; this.partMesh.instanceMatrix.needsUpdate = true; if (this.partMesh.instanceColor) this.partMesh.instanceColor.needsUpdate = true;
    this.rings = this.rings.filter(r => { r.t += dt; const f = Math.min(1, r.t / r.dur); if (r.disc) r.me.material.opacity = 0.28 * (1 - f); else { r.me.scale.setScalar(r.r0 + (r.r1 - r.r0) * (1 - (1 - f) * (1 - f))); r.me.material.opacity = 0.95 * (1 - f); } if (f >= 1) { r.me.visible = false; return false; } return true; });
    const mp = this.motes.geometry.attributes.position; for (let i = 0; i < mp.count; i++) { let y = mp.getY(i) + (this.sim.map.biome === 'frost' ? -dt * 1.4 : Math.sin(this.time + i) * dt * 0.3); if (y < 0.3) y = 10; mp.setY(i, y); mp.setX(i, mp.getX(i) + Math.sin(this.time * 0.5 + i * 1.7) * dt * 0.5); } mp.needsUpdate = true;

    // camera
    if (this.orbit) this.yaw += dt * 0.06;
    this.shakeAmt = Math.max(0, this.shakeAmt - dt * 3.2);
    const sh = this.shakeAmt * this.shakeAmt * 0.6, cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    this.camera.position.set(this.target.x + Math.sin(this.yaw) * cp * this.dist + (Math.random() - 0.5) * sh, sp * this.dist + (Math.random() - 0.5) * sh, this.target.z + Math.cos(this.yaw) * cp * this.dist);
    this.camera.lookAt(this.target.x, 0, this.target.z);
    this.sun.position.set(this.target.x - 34, 70, this.target.z + 26); this.sun.target.position.set(this.target.x, 0, this.target.z - 6); this.sun.target.updateMatrixWorld();
    this.renderer.render(this.scene, this.camera);
  }

  // Follow the first wave out of the nest, then the drop, then the swarm.
  // A manual pan or a map tap releases the camera. Pinching keeps the zoom.
  followHoney(dt) {
    const s = this.sim, d = s.honey, h = s.hills[0];
    let x = d.x, y = d.y;
    if (s.tick < 5 * HZ) {
      const t = s.tick / (HZ * 5);
      x = h.x + (x - h.x) * t; y = h.y - 5 + (y - h.y + 5) * t;
    } else if (d.strike) {
      const a = s.hills[d.strike.team], b = s.hills[1 - d.strike.team];
      const t = 1 - (d.strike.at - s.tick) / (HZ * C.swarmFlight);
      x = a.x + (b.x - a.x) * t; y = a.y + (b.y - a.y) * t - 6 * Math.sin(Math.PI * t);
    } else if (this.lastDelivery !== null && d.round && d.ready - s.tick > (C.respawn - C.swarmFlight - 1) * HZ) {
      const target = s.hills[1 - this.lastDelivery];
      if (target) { x = target.x; y = target.y; }
    }
    if (d.strike) this.lastDelivery = d.strike.team;
    const rate = d.strike ? 8 : 3.4;
    this.target.x = follow(this.target.x, x, dt, rate);
    this.target.z = follow(this.target.z, y + this.dist * 0.035, dt, rate);
  }

  // ---- camera and picking
  groundAt(px, py) {
    const r = this.canvas.getBoundingClientRect(); this.ray.setFromCamera({ x: (px - r.left) / r.width * 2 - 1, y: -((py - r.top) / r.height * 2 - 1) }, this.camera);
    return this.ray.ray.intersectPlane(this.ground, tmpV) ? { x: tmpV.x, y: tmpV.z } : null;
  }
  screenOf(x, y, h = 0) { tmpV.set(x, h, y).project(this.camera); const r = this.canvas.getBoundingClientRect(); return { x: r.left + (tmpV.x + 1) / 2 * r.width, y: r.top + (1 - tmpV.y) / 2 * r.height, behind: tmpV.z > 1 }; }
  clamp() { const m = this.sim.map; this.target.x = Math.min(m.W + 4, Math.max(-4, this.target.x)); this.target.z = Math.min(m.H + 6, Math.max(-2, this.target.z)); this.dist = Math.min(110, Math.max(16, this.dist)); }
  panPixels(dx, dy) { this.tracking = false; const s = this.dist / this.h * 1.05; this.target.x -= dx * s; this.target.z -= dy * s / Math.sin(this.pitch); this.clamp(); }
  zoomBy(f) { this.dist *= f; this.clamp(); }
  focus(x, y) { this.tracking = false; this.target.set(x, 0, y); this.clamp(); }

  // small pictures of each creature for the buttons
  portraits(size = 112) {
    const out = {}, rt = new THREE.WebGLRenderTarget(size, size), sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 0.1, 50), buf = new Uint8Array(size * size * 4);
    rt.texture.colorSpace = THREE.SRGBColorSpace;
    sc.add(new THREE.HemisphereLight('#ffffff', '#667755', 1.6)); const d = new THREE.DirectionalLight('#fff', 2.2); d.position.set(2, 5, 3); sc.add(d);
    const prevTone = this.renderer.toneMapping;
    for (const kind of KINDS) {
      const g = this.geos[kind].clone(), n = 1; g.setAttribute('aTint', new THREE.InstancedBufferAttribute(new Float32Array([0.18, 0.61, 1]), 3)); g.setAttribute('aAnim', new THREE.InstancedBufferAttribute(new Float32Array(3), 3));
      const im = new THREE.InstancedMesh(g, this.unitMat, n); im.setMatrixAt(0, tmpM.makeRotationY(-0.7)); sc.add(im);
      g.computeBoundingSphere(); const { radius: R, center } = g.boundingSphere;
      cam.position.set(0, center.y + R * 1.7, R * 3.7); cam.lookAt(0, center.y, 0);
      this.renderer.setRenderTarget(rt); this.renderer.setClearColor(0x000000, 0); this.renderer.clear(); this.renderer.render(sc, cam); this.renderer.readRenderTargetPixels(rt, 0, 0, size, size, buf);
      const cv = document.createElement('canvas'); cv.width = cv.height = size; const cx = cv.getContext('2d'), img = cx.createImageData(size, size);
      for (let y = 0; y < size; y++) img.data.set(buf.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4);
      cx.putImageData(img, 0, 0); out[kind] = cv.toDataURL(); sc.remove(im); g.dispose();
    }
    this.renderer.setRenderTarget(null); this.renderer.toneMapping = prevTone; rt.dispose();
    return out;
  }
}

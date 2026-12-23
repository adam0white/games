import * as T from '../kitchen/vendor/r187/three.module.js';
import { W, H, N, WELL, NEED, near, joined, saved, whoAnswers, crowns, fewest, wordOwed } from './sim.js';

// The valley, all of it made here: instanced shapes, one stamp for every board, stone and bee.
// Everything is restamped each frame from the game state, so the picture cannot disagree with the rules.
// It reads the state and never changes it. The one thing it works out again for itself is `steps`, to mark who is too near.
const { sin, cos, PI, min, max, floor, abs, hypot, sign } = Math;
export const cloths = ['check', 'stripe', 'stars', 'flowers'];
export const looks = ['dusk', 'noon'];
export const kept = ['hens', 'bath', 'bees']; // what a home keeps, by people: Laddermen hens, Dampfeet a bath, the Late bees
const COAT = [0x2f9e52, 0x2f83e0, 0xa8449c], DARK = [0x1c6b38, 0x1c559c, 0x6d2a68], PALE = [0xd9f2c4, 0xcfe8ff, 0xf3d3ec];
const GOLD = 0xffc93c, WOOD = 0xc98d54, SKIN = [0xf0c39a, 0xd99c74, 0xf6d3b8], RED = 0xe5383b, PINK = 0xff5fa2;
const LOOK = {
  dusk: { back: 0x33406e, out: 0x4a7a63, earth: 0x4a4a44, grass: [0x7db083, 0x72a57b], lane: 0xe8d3a6, water: 0x2f6fb5, foam: 0x8fc6f0, rock: 0x9a94b4, leaf: [0x35755f, 0x478766, 0x2f6461],
    hemi: [0xb9c0ff, 0x6a4c66, 1.8], key: [0xffb87c, 2.4], sun: [-6, 7, 4], halo: 1, night: 1 },
  noon: { back: 0xa9d8ea, out: 0x9cc46a, earth: 0x86a052, grass: [0xc3dd84, 0xb7d577], lane: 0xf1deb0, water: 0x4fb0e8, foam: 0xe3f6ff, rock: 0xa9a5b0, leaf: [0x5c9e4c, 0x76b356, 0x4a8d55],
    hemi: [0xffffff, 0xb6b27c, 1.7], key: [0xfff0cf, 2.1], sun: [-4, 10, 5], halo: .28, night: 0 },
};
const TOP = .36, gx = c => c % W - (W - 1) / 2, gz = c => floor(c / W) - (H - 1) / 2;
const hash = n => { const v = sin(n * 127.1 + 11.7) * 43758.5453; return v - floor(v); };
const ease = u => { u = min(1, max(0, u)); return u * u * (3 - 2 * u); }, part = (u, a, b) => ease((u - a) / (b - a)), mix = (a, b, u) => a + (b - a) * u;
const pop = u => u <= 0 ? 0 : u >= 1 ? 1 : 1 + 2.7 * (u - 1) ** 3 + 1.7 * (u - 1) ** 2;

function soften(g, r = .13) { // a box with its corners taken off
  const p = g.attributes.position, n = g.attributes.normal, v = new T.Vector3(), q = new T.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); q.set(...[v.x, v.y, v.z].map(a => max(-.5 + r, min(.5 - r, a)))); v.sub(q).normalize(); n.setXYZ(i, v.x, v.y, v.z); p.setXYZ(i, q.x + v.x * r, q.y + v.y * r, q.z + v.z * r); }
  return g;
}
const facet = g => { g = g.index ? g.toNonIndexed() : g; g.computeVertexNormals(); return g; };
function gable() { const s = new T.Shape([[-.5, -.5], [.5, -.5], [0, .5]].map(a => new T.Vector2(...a))), g = new T.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }); g.translate(0, 0, -.5); g.rotateY(PI / 2); return g; }
const cask = () => new T.LatheGeometry([[0, -.5], [.38, -.5], [.48, -.2], [.5, 0], [.48, .2], [.38, .5], [.3, .5], [.3, .4], [0, .4]].map(a => new T.Vector2(...a)), 14);
const SHAPES = {
  box: () => soften(new T.BoxGeometry(1, 1, 1, 3, 3, 3)), slab: () => new T.BoxGeometry(1, 1, 1), pole: () => new T.CylinderGeometry(.5, .5, 1, 14), bell: () => new T.CylinderGeometry(.3, .5, 1, 14),
  cone: () => new T.ConeGeometry(.5, 1, 14), spire: () => facet(new T.ConeGeometry(.7071, 1, 4).rotateY(PI / 4)), gable, dome: () => new T.SphereGeometry(.5, 20, 8, 0, 2 * PI, 0, PI / 2),
  ball: () => new T.SphereGeometry(.5, 12, 8), rock: () => facet(new T.DodecahedronGeometry(.5)), hoop: () => new T.TorusGeometry(.46, .07, 6, 22).rotateX(PI / 2), cask,
};
const MAX = { slab: 3200, pole: 2200, ball: 2400, box: 900, cone: 1100 };

function clothMap(name) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d'), rect = (c, ...a) => { g.fillStyle = c; g.fillRect(...a); }, dot = (c, x, y, r) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  if (name === 'stripe') { rect('#fff6e4', 0, 0, 128, 128); for (const x of [6, 70]) { rect('#2f6fc4', x, 0, 26, 128); rect('#8fbcf0', x + 34, 0, 6, 128); } }
  else if (name === 'stars') { rect('#3a3f8f', 0, 0, 128, 128); g.fillStyle = '#ffd766'; for (const [x, y, r] of [[34, 34, 20], [98, 98, 20], [98, 30, 8], [32, 98, 8]]) { g.beginPath(); for (let i = 0; i < 10; i++) { const k = i % 2 ? r * .45 : r, a = i * PI / 5 - PI / 2; g.lineTo(x + cos(a) * k, y + sin(a) * k); } g.fill(); } }
  else if (name === 'flowers') { rect('#ffe9b0', 0, 0, 128, 128); for (const [x, y, c] of [[34, 34, '#ef6a5a'], [98, 96, '#7a6be0']]) { for (let i = 0; i < 5; i++) dot(c, x + cos(i * 1.257) * 13, y + sin(i * 1.257) * 13, 9); dot('#fff', x, y, 7); } for (const [x, y] of [[98, 30], [32, 98]]) dot('#5fae62', x, y, 8); }
  else { rect('#fff4e2', 0, 0, 128, 128); g.globalAlpha = .55; for (const k of [0, 64]) { rect('#e0342f', k, 0, 32, 128); rect('#e0342f', 0, k, 128, 32); } }
  const t = new T.CanvasTexture(cv); t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
}
function badgeMap(text, kind) { // round labels with digits: the only words in the picture
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d');
  const [fill, edge, ink] = { oven: ['#ff8a1f', '#fff1cf', '#3a1500'], rain: ['#2f7fe0', '#e6f4ff', '#ffffff'], ribbon: ['#f0408c', '#ffe6f1', '#ffffff'], plank: ['#8a5528', '#ffe2b0', '#fff6e4'], no: ['#d92d30', '#ffffff', '#ffffff'], ask: ['#ffffff', '#ffb020', '#7a4300'], yes: ['#37b35a', '#ffffff', '#ffffff'] }[kind];
  g.fillStyle = edge; g.strokeStyle = fill; g.lineWidth = 9; g.beginPath();
  if (kind === 'rain') { g.moveTo(64, 2); g.bezierCurveTo(78, 28, 118, 52, 118, 80); g.bezierCurveTo(118, 136, 10, 136, 10, 80); g.bezierCurveTo(10, 52, 50, 28, 64, 2); } else if (kind === 'plank') g.roundRect(4, 24, 120, 80, 18); else g.arc(64, 64, 60, 0, 7);
  g.fill(); g.save(); g.translate(64, 64); g.scale(.86, .86); g.translate(-64, -64); g.fillStyle = fill; g.fill(); g.restore();
  g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `900 ${text.length > 1 ? 84 : 94}px ui-rounded, "Arial Rounded MT Bold", Arial, sans-serif`; g.fillText(text, 64, kind === 'rain' ? 80 : text === '…' ? 46 : 70);
  const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; return t;
}
function haloMap() { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.3, 'rgba(255,255,255,.42)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new T.CanvasTexture(cv); }

export function table3d(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(22, 1, 1, 90), hemi = new T.HemisphereLight(), key = new T.DirectionalLight();
  key.castShadow = true; key.shadow.mapSize.set(1536, 1536); Object.assign(key.shadow.camera, { left: -6, right: 6, top: 6.5, bottom: -6.5, near: 1, far: 30 }); key.shadow.normalBias = .03; key.shadow.intensity = .7;
  scene.add(hemi, key, key.target); scene.fog = new T.Fog(0, 20, 40);

  // ---- batches ----
  const lit = new T.MeshLambertMaterial(), raw = new T.MeshBasicMaterial(), hint = new T.MeshLambertMaterial({ transparent: true, opacity: .8, emissive: 0x5a4a30 });
  const glowing = new T.MeshBasicMaterial({ map: haloMap(), transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false });
  const linen = new T.MeshLambertMaterial({ map: clothMap(cloths[0]) }), maps = { [cloths[0]]: linen.map };
  linen.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
    { vec3 w0 = (instanceMatrix * vec4(position, 1.)).xyz; vMapUv = abs(normal.y) > .5 ? w0.xz * 1.72 : vec2(w0.x + w0.z, w0.y) * 1.72; }`); };
  const geo = Object.fromEntries(Object.entries(SHAPES).map(([k, f]) => [k, f()])), solid = {}, ghost = {}, all = [];
  const make = (g, m, n, shadow, order = 0) => { const b = new T.InstancedMesh(g, m, n); b.frustumCulled = false; b.instanceMatrix.setUsage(T.DynamicDrawUsage); b.setColorAt(0, new T.Color()); b.instanceColor.setUsage(T.DynamicDrawUsage); b.castShadow = shadow; b.receiveShadow = shadow; b.renderOrder = order; b.room = n; scene.add(b); all.push(b); return b; };
  for (const k in geo) { solid[k] = make(geo[k], lit, MAX[k] || 500, true); ghost[k] = make(geo[k], hint, 260, false, 3); }
  const tileB = make(soften(new T.BoxGeometry(1, 1, 1, 4, 2, 4), .06), lit, 80, true); tileB.castShadow = false;
  const flat = make(new T.PlaneGeometry(60, 60).rotateX(-PI / 2), lit, 1, true); flat.castShadow = false;
  const clothB = make(geo.slab, linen, 420, true), lamp = make(new T.SphereGeometry(.5, 8, 6), raw, 700, false), pane = make(geo.slab, raw, 500, false), ringB = make(new T.RingGeometry(.44, .5, 40).rotateX(-PI / 2), new T.MeshBasicMaterial({ depthTest: false, transparent: true, fog: false }), 90, false, 5), halo = make(new T.PlaneGeometry(1, 1), glowing, 420, false, 4);
  const badges = {}, pool = []; let used = 0, unit = 45;

  // ---- stamping ----
  const at = new T.Object3D(), M = new T.Matrix4(), mood = new T.Color(), tint = new T.Color(), pal = new Map(), wash = new T.Color(); let glow = 1, G = null, soft = false, dull = 0, L = LOOK.dusk, night = 1;
  const color = c => { let v = pal.get(c); if (!v) pal.set(c, v = new T.Color(c)); return v; };
  function stamp(mesh, c) {
    if (mesh.count >= mesh.room) return;
    at.updateMatrix(); if (G) { M.multiplyMatrices(G, at.matrix); mesh.setMatrixAt(mesh.count, M); } else mesh.setMatrixAt(mesh.count, at.matrix);
    tint.copy(color(c)); if (dull) tint.lerp(wash, dull); mesh.setColorAt(mesh.count++, tint);
  }
  const place = (x, y, z, w, h, d, rx, ry, rz) => { at.position.set(x, y, z); at.rotation.set(rx, ry, rz); at.scale.set(w, h, d); };
  const put = (k, c, x, y, z, w, h = w, d = w, rx = 0, ry = 0, rz = 0) => { place(x, y, z, w, h, d, rx, ry, rz); stamp((soft ? ghost : solid)[k], c); };
  const box = (...a) => put('box', ...a), slab = (...a) => put('slab', ...a), pole = (...a) => put('pole', ...a), ball = (...a) => put('ball', ...a), cone = (...a) => put('cone', ...a);
  const bead = (c, x, y, z, w, h = w, d = w) => { if (soft) return ball(c, x, y, z, w, h, d); place(x, y, z, w, h, d, 0, 0, 0); stamp(lamp, c); };
  const light = (c, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) => { if (soft) return slab(c, x, y, z, w, h, d, rx, ry, rz); place(x, y, z, w, h, d, rx, ry, rz); stamp(pane, c); };
  const ring = (c, x, z, r, y = .05) => { place(x, y, z, r, 1, r, 0, 0, 0); stamp(ringB, c); };
  const shine = (c, x, y, z, w, k = 1) => { if (soft || k * L.halo <= 0) return; at.position.set(x, y, z); at.quaternion.copy(camera.quaternion); at.scale.setScalar(w); const n = halo.count; stamp(halo, c); if (halo.count > n) { halo.getColorAt(n, tint); halo.setColorAt(n, tint.multiplyScalar(k * L.halo * glow)); } };
  const pool2 = (c, x, z, w, k = 1, y = .03) => { place(x, y, z, w, w, 1, -PI / 2, 0, 0); const n = halo.count; stamp(halo, c); if (halo.count > n) { halo.getColorAt(n, tint); halo.setColorAt(n, tint.multiplyScalar(k)); } };
  const A = new T.Vector3(), Bv = new T.Vector3(), UP = new T.Vector3(0, 1, 0);
  const link = (k, c, a, b, w, d = w) => { A.set(...a); Bv.set(...b).sub(A); const n = Bv.length(); if (n < 1e-4) return; at.position.copy(A).addScaledVector(Bv, .5); at.quaternion.setFromUnitVectors(UP, Bv.divideScalar(n)); at.scale.set(w, n, d); stamp(k === 'pane' ? soft ? ghost.slab : pane : (soft ? ghost : solid)[k], c); };
  const local = new T.Object3D(), group = (x, y, z, k, ry, f, rx = 0, rz = 0) => { const old = G; local.position.set(x, y, z); local.rotation.set(rx, ry, rz); local.scale.setScalar(k); local.updateMatrix(); G = old ? old.clone().multiply(local.matrix) : local.matrix.clone(); f(); G = old; };
  const badge = (text, kind, x, y, z, size = .5) => { size = max(size, 21.5 / unit); // on a phone the digits stay at 14px or more
    const id = kind + text; badges[id] ||= new T.SpriteMaterial({ map: badgeMap(String(text), kind), depthTest: false, fog: false });
    const sp = pool[used] ||= (() => { const v = new T.Sprite(); v.renderOrder = 9; scene.add(v); return v; })(); used++; sp.visible = true; sp.material = badges[id]; sp.position.set(x, y, z); sp.scale.setScalar(size);
  };

  // ---- things ----
  function crown(x, y, z, k, turn = 0) { group(x, y, z, k, turn, () => {
    pole(GOLD, 0, 0, 0, .94, .3, .94); pole(0xa86a14, 0, .13, 0, .74, .06, .74); for (let i = 0; i < 5; i++) { const a = i * PI / 2.5 + PI / 2; cone(GOLD, cos(a) * .42, .36, sin(a) * .42, .36, .5, .3, 0, 0, -cos(a) * .25); bead(0xfff3b8, cos(a) * .5, .64, sin(a) * .46, .16); bead(i % 2 ? 0x5fd0ff : 0xff4a5c, cos(a) * .47, .02, sin(a) * .47, .15); } }, .25); }
  function person(p, x, y, z, k, yaw = 0, { king = 0, cheer = 0, hop = 0, t = 0, back = .42 } = {}) { group(x, y + abs(sin(hop * PI)) * .22, z, k * (king ? 1.28 : 1), yaw, () => {
    const c = COAT[p], tall = [.36, .2, .28][p], wide = [.2, .32, .23][p], head = tall + [.1, .13, .1][p];
    if (p === 1) { ball(c, 0, .16, 0, wide, .28, wide * .95); for (const s of [-1, 1]) box(0xffcf33, s * .07, .02, .05, .1, .1, .16); slab(0xeaf6ff, 0, .17, .148, .03, .18, .02); }
    else { put('bell', c, 0, tall / 2, 0, wide, tall, wide); if (p === 2) { pole(0xfff7df, .02, tall * .55, wide * .43, .11, .03, .11, PI / 2); pole(0x3a2438, .02, tall * .55, wide * .5, .03, .03, .03, PI / 2); } else pole(PALE[0], 0, tall * .62, 0, wide * .86, .04, wide * .86); }
    if (king) { put('bell', 0xb3242f, 0, tall * .45, -.05, wide * 1.35, tall * .9, wide * 1.1); pole(0xfff6ea, 0, tall * .92, 0, wide * 1.02, .07, wide); }
    ball(SKIN[p], 0, head, 0, [.18, .23, .19][p]); const f = [.082, .105, .088][p];
    for (const s of [-1, 1]) { ball(0x241a22, s * .042, head + .015, f, .032, .04, .02); link('pole', c, [s * wide * .36, tall * .82, .02], [s * (wide * .55 + .05), cheer ? tall + .1 + sin(t * 5 + x * 9 + s) * .04 : tall * .5, .13], .05); }
    ball(0xe58a78, 0, head - .015, f + .012, .045); if (cheer) { pole(0xf6e3b0, wide * .55 + .05, tall + .17 + sin(t * 5 + x * 9 + 1) * .04, .14, .07, .09, .07); }
    if (king) crown(0, head + .12, 0, .28); else if (p === 0) { cone(DARK[0], 0, head + .2, 0, .21, .32, .21); pole(DARK[0], 0, head + .055, 0, .29, .025, .29); ball(0xff6a4d, .07, head + .15, .06, .05); }
    else if (p === 1) { put('dome', DARK[1], 0, head + .04, -.02, .26, .24, .25); pole(COAT[1], 0, head + .05, -.05, .35, .03, .33, -.12); }
    else group(0, head + .07, 0, 1, 0, () => { pole(DARK[2], 0, 0, 0, .29, .03, .29); pole(DARK[2], 0, .12, 0, .19, .22, .19); pole(0xffc6ea, 0, .04, 0, .2, .04, .2); }, .06, .18); }, -back); } // leaning back a little, so that the face shows from above
  function chair(x, z, k = 1, yaw = -.5) { group(x, 0, z, k, yaw, () => { for (const a of [-.08, .08]) for (const b of [-.08, .08]) slab(0xe8b36a, a, .09, b, .03, .18, .03); box(0xffd58c, 0, .19, 0, .24, .05, .24); box(RED, 0, .225, .01, .19, .04, .18); for (const a of [-.09, .09]) slab(0xe8b36a, a, .33, -.1, .035, .3, .035); for (const b of [.32, .43]) slab(0xffd58c, 0, b, -.1, .22, .06, .03); }); }
  function hole(y, z, k, slope) { group(0, y, z, k, 0, () => { // a gap in the roof: dark, with broken battens round it
    put('ball', 0x120c18, 0, 0, 0, .36, .05, .3); for (const [x, d, r, l] of [[-.13, -.05, .5, .2], [.14, .02, -.4, .24], [-.03, .13, 1.4, .24], [.06, -.13, 1.8, .2]]) slab(0xffdf9e, x, .035, d, .045, .03, l, 0, r); }, slope); }
  const lit2 = on => on ? 0xffd873 : 0x53617a;
  function house(p, { roof = 0, on = 1, turn = 1, big = 0, t = 0 } = {}) {
    if (p === 0) {
      const b = big ? .18 : .34; for (const x of [-.19, .19]) for (const z of [-.17, .17]) link('pole', 0xa8703f, [x * 1.25, 0, z * 1.25], [x, b, z], .055);
      slab(0x8a5a34, 0, b, 0, .52, .045, .48); box(0xf7ecd0, 0, b + .15, 0, .42, .3, .38); slab(0x6b4128, 0, b + .12, .195, .13, .22, .02); for (const x of [-.14, .14]) light(lit2(on), x, b + .17, .194, .08, .1, .02);
      put('spire', COAT[0], 0, b + .54, 0, .6, .5, .56); ball(GOLD, 0, b + .8, 0, .07); if (roof) hole(b + .52, .165, 1, 1.06);
      for (const x of [-.06, .06]) link('slab', 0xf0c384, [x, 0, .42], [x, b + .04, .24], .03); for (let i = 0; i < 4; i++) slab(0xf0c384, 0, (b + .04) * (i + .5) / 4, .42 - .18 * (i + .5) / 4, .14, .022, .03);
    } else if (p === 1) {
      pole(0xf4ead8, 0, .1, 0, .7, .2, .7); pole(0x9fb4c8, 0, .02, 0, .78, .05, .78); put('dome', COAT[1], 0, .19, 0, .8, .74, .8); put('hoop', DARK[1], 0, .2, 0, .82, .7, .82); pole(0x8c6a58, -.16, .54, -.1, .11, .2, .11);
      put('dome', 0x7a4a30, 0, .02, .335, .2, .5, .08); bead(GOLD, .05, .14, .38, .03); for (const x of [-.2, .2]) { group(x, .12, .295, 1, x * 1.9, () => light(lit2(on), 0, 0, 0, .09, .09, .03)); }
      if (roof) hole(.475, .2, 1, .62); put('cask', 0xb8763f, .4, .15, -.14, .24, .32, .24); put('hoop', 0x4c5866, .4, .2, -.14, .25, .3, .25); pole(0x6fc4ff, .4, .29, -.14, .17, .02, .17);
      for (const z of [.0, .1]) { box(0xffcf33, .42, .05, .12 + z, .16, .06, .075); pole(0xffcf33, .39, .11, .12 + z, .07, .13, .07); }
    } else {
      group(0, 0, 0, 1, 0, () => { box(0xeadfe6, 0, .17, 0, .46, .36, .42); slab(0x4d2f4a, -.12, .12, .212, .13, .24, .02); light(lit2(on), .12, .13, .212, .09, .1, .02); }, 0, .07);
      group(-.03, .34, 0, 1, 0, () => { box(0xf6ecf2, 0, .15, .02, .52, .32, .46); put('gable', COAT[2], 0, .48, 0, .68, .4, .62); if (roof) hole(.49, .175, .95, .9);
        for (const x of [-.14, .14]) light(lit2(on), x, .14, .25, .09, .11, .02);
        box(0xeadfe6, .06, .62, -.1, .24, .34, .2); group(.06, .84, -.04, 1, 0, () => { pole(GOLD, 0, 0, 0, .46, .07, .46); pole(0x3b3566, 0, .02, 0, .38, .07, .38); pole(0xffe08a, 0, .055, 0, .27, .02, .27); pole(0x3b3566, .06, .066, -.03, .23, .02, .23); }, .85); // a moon: a clock face here was read as an oven clock
      }, 0, -.14);
    }
    if (night && on) shine(0xffb054, 0, .3, .4, .8, .3);
    if (on && !soft) for (let i = 0; i < 2; i++) { const u = (t * .22 + i / 2 + p * .3) % 1; ball(0xd7dcea, p === 2 ? .2 + u * .1 : -.16 + u * .1, [1.0, .72, 1.12][p] + u * .3, -.2, .05 + u * .07); }
  }
  function hall(p, { roof = 0, turn = 1, t = 0, seat = 0 } = {}) {
    box(0xcfc7d6, 0, .03, 0, .98, .12, .96); box(0xe6dfe9, 0, .1, 0, .84, .08, .82);
    group(0, .12, -.04, .96, 0, () => { house(p, { roof, turn, big: 1, t }); for (const s of [-1, 1]) { pole(0xf3ecdf, s * .38, .24, .16, .15, .52, .15); cone(COAT[p], s * .38, .62, .16, .22, .28, .22); slab(COAT[p], s * .38, .28, .245, .11, .28, .015); slab(GOLD, s * .38, .4, .25, .13, .03, .02); } });
    if (!seat) { crown([0, 0, -.12][p], [1.2, .98, 1.34][p] + sin(t * 1.6 + p) * .03, 0, .36, t * .5 + p); shine(0xffd45e, 0, [1.25, 1.03, 1.35][p], 0, 1.1, .4); }
  }
  function oven(t, hot) { put('dome', hot ? 0xd9724a : 0x9b7768, 0, 0, 0, .3, .42, .3); pole(0x7a4636, .06, .22, -.05, .07, .14, .07); if (hot) { put('dome', 0xffc04a, 0, .02, .105, .16, .2, .1); bead(0xfff0a0, 0, .05, .155, .07 + sin(t * 11) * .012); shine(0xff8a2a, 0, .1, .2, .8, .75 + sin(t * 9) * .1); } }
  function keepsake(kind, t, k = 1) { group(0, 0, 0, k, 0, () => {
    if (kind === 'bees') { box(0x9a6b42, 0, .1, 0, .4, .06, .36); for (const [y, w] of [[.18, .36], [.26, .34], [.34, .27], [.41, .16]]) put('ball', 0xf0b83c, 0, y, 0, w, .13, w); ball(0x3a2010, 0, .2, .165, .09, .09, .04); for (let i = 0; i < 6; i++) { const a = t * (1.5 + i * .13) + i * 1.05, r = .28 + .1 * sin(t * 2 + i); ball(i % 2 ? 0x2a1a08 : 0xffd21f, cos(a) * r, .3 + sin(t * 3 + i * 2) * .12, sin(a) * r, .055); ball(0xffffff, cos(a) * r, .335 + sin(t * 3 + i * 2) * .12, sin(a) * r, .05, .015, .03); } }
    else if (kind === 'bath') { box(0xffffff, 0, .16, 0, .62, .24, .4); box(0xf0f6fa, 0, .27, 0, .68, .05, .46); box(0x7fd0ff, 0, .285, 0, .56, .04, .34); for (const [x, z] of [[-.2, -.08], [-.12, .06], [-.22, .05], [.05, -.1]]) ball(0xffffff, x, .31, z, .11); ball(0xffd21f, .15, .34 + sin(t * 2) * .01, .03, .12, .09, .1); ball(0xffd21f, .19, .4 + sin(t * 2) * .01, .03, .075); cone(0xff7a1f, .235, .4 + sin(t * 2) * .01, .03, .03, .05, .03, 0, 0, -PI / 2); for (let i = 0; i < 3; i++) { const u = (t * .4 + i / 3) % 1; ball(0xf4f8ff, -.1 + i * .1, .38 + u * .3, -.05, .07 * (1 - u)); } }
    else { box(0xd9b56a, 0, .025, 0, .62, .05, .5); for (let i = 0; i < 3; i++) group([-.18, .16, .0][i], .05, [-.08, -.05, .14][i], 1.15, [.5, -2.4, .2][i] + sin(t * .7 + i * 2) * .5, () => { const q = max(0, sin(t * 4 + i * 2.2)) * .5; ball(i === 1 ? 0xc9793f : 0xfff8ec, 0, .11, 0, .16, .16, .22); cone(i === 1 ? 0xa85a2c : 0xf2e4d0, 0, .17, -.11, .1, .14, .08, -.7); ball(i === 1 ? 0xc9793f : 0xfff8ec, 0, .22 - q * .16, .09 + q * .06, .1); ball(RED, 0, .28 - q * .16, .09 + q * .06, .03, .06, .07); cone(0xffa51f, 0, .215 - q * .16, .155 + q * .06, .035, .06, .035, PI / 2); }); } }); }
  function curtain(x, z, across, k = 1) { group(x, 0, z, 1, across ? 0 : PI / 2, () => { // drapes on a rail, hung across the table
    for (const s of [-1, 1]) { pole(0x8a5a34, s * .46, .5 * k, 0, .06, 1 * k, .06); ball(GOLD, s * .46, 1.02 * k, 0, .1); } link('pole', 0x8a5a34, [-.46, .95 * k, 0], [.46, .95 * k, 0], .045);
    for (let i = 0; i < 9; i++) { const a = (i - 4) * .1; pole(i % 2 ? 0x138a8c : 0x22b0ac, a, .66 * k, .02 * (i % 2 ? 1 : -1), .12, .56 * k, .1); } for (let i = 0; i < 9; i++) ball(GOLD, (i - 4) * .1, .37 * k, .03, .06); for (let i = 0; i < 7; i++) slab(i % 2 ? 0xfff6e0 : 0x1fa7a4, (i - 3) * .135, 1 * k, 0, .135, .05, .34); }); }
  function pit(x, z, k = 1) { group(x, .012, z, k, 0, () => { pole(0x3a2c30, 0, 0, 0, .8, .03, .8); pole(0x120d14, 0, .012, 0, .62, .03, .62); for (let i = 0; i < 7; i++) { const a = i * .9 + .3; put('rock', 0x7a6a62, cos(a) * .39, .03, sin(a) * .39, .14, .1, .12, i, i); } slab(0x8a5a34, .06, .05, .04, .7, .03, .08, 0, .6, .05); slab(0x8a5a34, -.1, .06, -.1, .5, .03, .08, 0, -.9, -.06); }); }
  function tree(x, z, k, i) { if (i % 3) { pole(0x6a4a3a, x, .16 * k, z, .1 * k, .34 * k, .1 * k); for (let j = 0; j < 3; j++) cone(L.leaf[(i + j) % 3], x, (.42 + j * .27) * k, z, (.78 - j * .19) * k, .46 * k, (.78 - j * .19) * k); } else { pole(0x6a4a3a, x, .2 * k, z, .1 * k, .4 * k, .1 * k); ball(L.leaf[i % 2], x, .62 * k, z, .74 * k); ball(L.leaf[2], x + .2 * k, .48 * k, z + .12 * k, .5 * k); ball(L.leaf[1], x - .2 * k, .52 * k, z + .1 * k, .46 * k); } }
  const arc = (a, b, h, u) => [mix(a[0], b[0], u), mix(a[1], b[1], u) + 4 * h * u * (1 - u), mix(a[2], b[2], u)];
  const trail = (c, a, b, h, t) => { const n = 11; for (let i = 0; i < n; i++) { const u = (i + (t * .9 % 1)) / n; bead(c, ...arc(a, b, h, u), .075); } shine(c, ...arc(a, b, h, t * .45 % 1), .4, 1); };

  // ---- ground ----
  function ground(c, kind, k, tabled, wet, t) {
    const x = gx(c), z = gz(c), g = L.grass[(c % W + floor(c / W)) % 2];
    if (k <= 0) return;
    if (kind === 2) { // two stepping stones: two planks
      box(L.foam, x, -.035, z, .9 * k, .05, .9 * k); box(L.water, x, -.022, z, .86 * k, .05, .84 * k); for (let i = 0; i < 3; i++) slab(L.foam, x + sin(t * .7 + i * 2 + c) * .12, .006, z - .26 + i * .25, .3 * k, .008, .03);
      for (const s of [-1, 1]) if (!tabled) put('rock', L.rock, x + s * .2, .03, z + s * .1, .26 * k, .14 * k, .24 * k, 0, c + s); if (!tabled) for (const s of [-1, 1]) link('slab', 0x4f9a52, [x - .36, .0, z + s * .3], [x - .38, .22 * k, z + s * .3], .025);
      if (wet) for (let i = 0; i < 3; i++) { const u = (t * .9 + i / 3) % 1; ring(L.foam, x + [-.25, .28, .02][i], z + [-.2, .05, .3][i], .28 * u, .03); }
    } else if (kind === 3) { // three stones: three planks
      const far = tabled ? 1.32 : 1, q = tabled ? .74 : 1; for (const [a, b, w, h] of [[-.17, .1, .46, .5], [.2, .14, .4, .36], [.05, -.2, .5, .64]]) { put('rock', L.rock, x + a * far * k, .1 * q, z + b * far * k, w * q * k, h * q * k, w * .9 * q * k, c + a, c * 2 + b); } if (!tabled) for (const [a, b] of [[-.36, -.2], [.38, -.1]]) put('rock', L.rock, x + a, .03, z + b, .13 * k);
    } else if (kind === 0) { // a cleared lane: no planks
      box(L.lane, x, -.02, z, .97 * k, .06, .97 * k); if (!tabled) for (let i = 0; i < 5; i++) pole(night ? 0xb99468 : 0xd8bd86, x + (hash(c * 5 + i) - .5) * .7, .012, z + (hash(c * 9 + i) - .5) * .7, .13, .012, .1); for (const s of [-1, 1]) if (!tabled) for (const e of [-1, 1]) ball(0xfff4d8, x + s * .42 * k, .03, z + e * .42 * k, .08);
    } else if (!tabled) { const v = hash(c + 3); if (v < .75) for (let i = 0; i < 3; i++) { const a = x + (hash(c * 3 + i) - .5) * .74, b = z + (hash(c * 7 + i) - .5) * .74; if (v < .3) { ball([0xffffff, 0xffd84d, 0xff9fc0][c % 3], a, .06, b, .06); ball(L.leaf[1], a, .025, b, .06); } else { cone(L.leaf[1], a, .05, b, .05, .12, .05, 0, 0, .3); cone(L.leaf[1], a + .04, .04, b, .04, .1, .04, 0, 0, -.3); } } }
    return g;
  }
  function scenery(t, seed) {
    place(0, -.13, 0, 1, 1, 1, 0, 0, 0); stamp(flat, L.out); slab(L.earth, 0, -.13, 0, 7.2, .2, 9.2);
    for (let i = 0; i < 74; i++) { const a = hash(i + seed * 3), b = hash(i * 2 + 5 + seed), side = i % 5, k = .8 + hash(i * 7) * .7;
      const [x, z] = side < 2 ? [-4.35 - a * a * 7, b * 12 - 6.5] : side < 4 ? [4.35 + a * a * 7, b * 12 - 6.5] : [a * 18 - 9, -5.5 - b * 4]; tree(x, z, z > 3 ? k * .7 : k, i); }
    for (let i = 0; i < 26; i++) { const x = hash(i * 3 + seed) * 20 - 10, z = 5.1 + hash(i * 5) * 2.2; ball(L.leaf[i % 3], x, 0, z, .5, .4, .45); if (i % 2) ball([0xffd84d, 0xff8fb0, 0xffffff][i % 3], x + .1, .2, z + .1, .09); }
    for (let i = 0; i < 9; i++) put('dome', L.leaf[i % 3], -13 + i * 3.3, -.4, -12 - (i % 2) * 2, 6, 5 + i % 3, 5);
    for (const [x, z] of [[-3.95, -4.9], [3.95, -4.9], [-3.95, 4.8], [3.95, 4.8], [-3.95, 0], [3.95, 0]]) { pole(0x5b4334, x, .35, z, .06, .8, .06); box(0x3a2c30, x, .8, z, .17, .05, .17); bead(night ? 0xffd070 : 0xfff3cf, x, .69, z, .16, .19, .16); if (night) shine(0xffa844, x, .69, z, 1.5, .7); if (night) pool2(0xff9a3c, x, z, 2.6, .3, -.02); }
    if (night) for (let i = 0; i < 22; i++) { const a = i * 2.4, r = 2 + hash(i) * 4.5; bead(0xf4ff9a, cos(a + t * .1) * r + sin(t * .8 + i) * .3, .5 + sin(t + i * 1.7) * .3, sin(a + t * .1) * r * 1.1, .03 * (.6 + .4 * sin(t * 3 + i))); }
  }

  // ---- the table ----
  const PIECE = .6;
  function top(c, x, z, w, d, y, col) { place(x, y - .1, z, w, .2, d, 0, 0, 0); stamp(clothB, col); slab(dull ? 0x8f8a92 : 0xfffaf0, x, y - .2, z, w + .025, .035, d + .025); }
  function tableCell(c, on, live, k, t, cheer) { // on(n): is the neighbour table too
    const x = gx(c), z = gz(c); dull = live ? 0 : .55; wash.set(0x6d7180);
    if (k < 1) { const n = 3, u = k * 1.5; for (let i = 0; i < n; i++) { const v = part(u, i / n * .7, i / n * .7 + .3); if (u > i / n * .7) slab(WOOD, x + (1 - v) * .5, mix(1.6, TOP - .06, v), z - .19 + i * .19, .6, .05, .17, (1 - v) * 2, (1 - v) * 1.5, 0); } k = part(k, .66, 1); if (!k) { dull = 0; return; } }
    const y = TOP - (1 - k) * .1;
    if (c !== WELL) { top(c, x, z, PIECE * k, PIECE * k, y, 0xffffff); for (const s of [-1, 1]) link('slab', WOOD, [x + s * .2, 0, z + .2], [x + s * .14, .2, z], .05); }
    for (const n of near[c]) if (on(n)) { const dx = gx(n) - x, dz = gz(n) - z; // each cell lays its own half of the join
      const l = (1 - PIECE) / 2 + (c === WELL ? .06 : 0), m = .5 - l / 2; top(c, x + dx * m, z + dz * m, dx ? l * k : PIECE, dz ? l * k : PIECE, y - .001, 0xffffff); }
    if (c === WELL || k < 1) { dull = 0; return; }
    const v = floor(hash(c * 1.7 + 2) * 6), aside = v > 2 ? .17 : 0, plate = (a, b) => { pole(0xffffff, x + a, y + .012, z + b, .17, .024, .17); pole(0xdfe8f2, x + a, y + .026, z + b, .1, .01, .1); if ((c + v) % 2) ball([0xe07a3c, 0x7fb04a, 0xd9503f][(c + floor(a * 9)) % 3 & 3] || 0xe07a3c, x + a, y + .04, z + b, .08, .05, .08); };
    plate(-.18, .17); plate(.18, -.17); if (v % 2) plate(.18, .17);
    if (v < 3 || cheer) { const a = x - aside, b = z - aside; pole(0xd9a441, a, y + .02, b, .13, .03, .13); pole(0xfffbe8, a, y + .12, b, .055, .2, .055); if (live) { bead(0xffe680, a, y + .25 + sin(t * 9 + c) * .004, b, .055, .1, .055); shine(0xffa53c, a, y + .25, b, .85 + .06 * sin(t * 7 + c * 2), .8); } }
    if (v === 3) { ball(0xd08a3e, x, y + .06, z, .28, .15, .17); for (const s of [-1, 0, 1]) slab(0xf6d596, x + s * .07, y + .128, z, .02, .02, .1, 0, .4); }
    if (v === 4) { pole(0xc77b35, x, y + .04, z, .24, .07, .24); pole(0xf0b45c, x, y + .08, z, .2, .02, .2); for (const s of [0, PI / 2]) slab(0xd08a3e, x, y + .095, z, .2, .015, .03, 0, s + .4); }
    if (v === 5) { put('cask', 0x4e8ec4, x, y + .1, z, .14, .2, .14); for (const [a, b, q] of [[.1, .05, 0xd8362f], [.13, -.04, 0x8fc04a], [-.11, -.03, 0xd8362f]]) ball(q, x + a, y + .04, z + b, .08); }
    if (live && night) pool2(0xff9440, x, z, 1.9, .2, .02); dull = 0;
    if (cheer) for (let i = 0; i < 2; i++) { const u = (t * .5 + hash(c + i * 5)) % 1; bead([GOLD, PINK, 0x7fe0ff, 0xb6f07a][(c + i) % 4], x + sin(c * 3 + i * 4 + t) * .4, 1.7 * (1 - u) + .3, z + cos(c * 5 + i) * .4, .045, .06, .02); }
  }
  function garland(t, share = 1) { // lamps strung round the valley. Each crown who sits lights a share of them
    let n = 0; const total = 6 * 17 * share;
    for (const [a, b] of [[[-3.95, 1.5, 4.8], [-3.95, 1.5, 0]], [[-3.95, 1.5, 0], [-3.95, 1.5, -4.9]], [[-3.95, 1.5, -4.9], [0, 1.5, -5]], [[0, 1.5, -5], [3.95, 1.5, -4.9]], [[3.95, 1.5, -4.9], [3.95, 1.5, 0]], [[3.95, 1.5, 0], [3.95, 1.5, 4.8]]]) for (let i = 0; i <= 16; i++) { const p = arc(a, b, -.1, i / 16), on = n++ < total, c = on ? [0xffd86b, 0xff8fb8, 0x8fe3ff, 0xc5f58a][i % 4] : 0x5a5266; bead(c, ...p, on ? .09 : .06); if (i % 2 && on) shine(c, ...p, .42, .5 + .3 * sin(t * 2 + i)); if (i < 16) link('slab', 0x4a3a44, p, arc(a, b, -.1, (i + 1) / 16), .012); }
    for (const [x, z] of [[-3.95, -4.9], [3.95, -4.9], [-3.95, 0], [3.95, 0], [-3.95, 4.8], [3.95, 4.8], [0, -5]]) pole(0x5b4334, x, 1.15, z, .05, .75, .05);
  }
  function well(t) { pole(0x9aa0b2, 0, .13, 0, .72, .3, .72); for (let i = 0; i < 10; i++) { const a = i * PI / 5; put('rock', i % 2 ? 0xc3c7d4 : 0xaeb3c4, cos(a) * .32, .27, sin(a) * .32, .2, .15, .2, 0, i); } pole(0x3f94d8, 0, .29, 0, .46, .02, .46); shine(0x7fc8ff, 0, .3, 0, .7, .3);
    for (const s of [-1, 1]) pole(0x7a4f30, s * .3, .58, -.05, .05, .66, .05); link('pole', 0x7a4f30, [-.32, .74, -.05], [.32, .74, -.05], .05); put('gable', 0xd9583f, 0, .92, -.02, .72, .2, .3); link('pole', 0xf0dcb0, [.02, .74, -.05], [.02, .52, -.05], .02); put('cask', WOOD, .02, .46 + sin(t) * .012, -.05, .15, .16, .15); }

  // ---- reading the state for the marks ----
  function steps(s, from, line) { // sim.js counts the same way: table plus the new line, and never through a curtain
    const on = new Set([...s.table, ...line]), D = new Int16Array(N).fill(-1), P = new Int16Array(N).fill(-1), q = [from]; for (const c of s.curt) on.delete(c); D[from] = 0;
    for (const c of q) for (const n of near[c]) if (on.has(n) && D[n] < 0) { D[n] = D[c] + 1; P[n] = c; q.push(n); } return { D, P }; }
  const pos = c => [gx(c), 0, gz(c)];
  const around = (a, b, spot) => { // how far a thread must bow sideways so that it does not seem to touch a third house
    const d = hypot(a[0] - b[0], a[2] - b[2]) || 1, clear = k => min(...spot.filter(p => hypot(p[0] - a[0], p[2] - a[2]) > .4 && hypot(p[0] - b[0], p[2] - b[2]) > .4).flatMap(p => [.2, .35, .5, .65, .8].map(u => { const q = 4 * k * u * (1 - u); return hypot(mix(a[0], b[0], u) - (b[2] - a[2]) / d * q - p[0], mix(a[2], b[2], u) + (b[0] - a[0]) / d * q - p[2]); })), 9);
    let best = 0, n = clear(0); for (const k of [.45, -.45, .9, -.9]) if (n < .6 && clear(k) > n + .1) { n = clear(k); best = k; } return best; };
  function threads(a, b, firm, hot, t, bow = 0) { const d = hypot(a[0] - b[0], a[2] - b[2]) || 1, nx = -(b[2] - a[2]) / d * .055, nz = (b[0] - a[0]) / d * .055, n = 14, h = .1 + d * .05, c = hot ? 0xff2f3d : 0xd8303d;
    for (const s of firm ? [-1, 1] : [0]) for (let i = 0; i < n; i++) { const at = u => { const p = arc(a, b, h, u), k = 4 * bow * u * (1 - u) / .055; return [p[0] + nx * k, p[1], p[2] + nz * k]; }, p = at(i / n), q = at((i + 1) / n); link('pole', i % 2 ? 0xffe9dc : c, [p[0] + nx * s, p[1], p[2] + nz * s], [q[0] + nx * s, q[1], q[2] + nz * s], hot ? .06 : .045); }
    if (firm) for (const u of [.25, .5, .75]) { const m = arc(a, b, h, u), k = 4 * bow * u * (1 - u) / .055; ball(0x3a0d14, m[0] + nx * k, m[1], m[2] + nz * k, .13); } if (hot) for (let i = 0; i < 6; i++) shine(0xff3040, ...arc(a, b, h, (i + .5) / 6), .5, .5 + .3 * sin(t * 5)); }
  function satin(a, b, t, k = 1) { const n = 18, h = .35; for (let i = 0; i < n * k; i++) { const w = u => { const p = arc(a, b, h, u); p[1] += sin(u * 14 + t * 2) * .035; return p; }; link('pane', i % 2 ? PINK : 0xff93c4, w(i / n), w((i + 1) / n), .1, .025); } }
  const bow = (x, y, z) => { for (const s of [-1, 1]) { ball(PINK, x + s * .1, y, z, .18, .13, .07); link('slab', 0xff8fc0, [x, y, z], [x + s * .1, y - .2, z + .02], .05, .02); } ball(0xffd0e4, x, y, z + .02, .08); };

  // ---- camera ----
  const eye = { w: 0, h: 0, d: 0, z: 0 }, TILT = 58 * PI / 180, v3 = new T.Vector3(), dir = new T.Vector3(), aim = new T.Vector3(); let supperOn = 0;
  const FIT = [[-3.62, .0, -4.5], [3.62, .0, -4.5], [-3.3, 1.55, -4.6], [3.3, 1.55, -4.6], [-3.62, .3, 4.5], [3.62, .3, 4.5], [-3.62, -.2, 4.62], [3.62, -.2, 4.62]];
  const look = (x, y, z, d, tilt, yaw = 0) => { camera.position.set(x + sin(yaw) * cos(tilt) * d, y + sin(tilt) * d, z + cos(yaw) * cos(tilt) * d); camera.lookAt(x, y, z); camera.updateMatrixWorld(); };
  function fit() { // the whole board in view, whatever the shape of the canvas
    const w = canvas.clientWidth || 360, h = canvas.clientHeight || 420; if (w === eye.w && h === eye.h) return;
    camera.aspect = w / h; camera.updateProjectionMatrix(); let lo = 8, hi = 80, z = 0;
    for (let i = 0; i < 18; i++) { const d = (lo + hi) / 2; let a, b, m; for (let k = 0; k < 7; k++) { look(0, 0, z, d, TILT); a = 9; b = -9; m = 0; for (const p of FIT) { v3.set(...p).project(camera); a = min(a, v3.y); b = max(b, v3.y); m = max(m, abs(v3.x)); } z -= (a + b) / 2 * d * .2; } if (max(m, (b - a) / 2) > .985) lo = d; else hi = d; }
    look(0, 0, z, hi, TILT); unit = v3.set(1, .5, -4).project(camera).x / 2 * w; Object.assign(eye, { w, h, d: hi, z }); supperOn = 0;
  }
  let now = null, before = 0, slow = 0, cut = 0;
  function pace() { // a phone that cannot keep up gets a coarser picture, once and for good: first fewer pixels, then a smaller shadow
    const n = performance.now(), gap = n - before; before = n; if (gap > 400 || cut > 1) return; slow = max(0, slow + (gap > 55 ? 1 : -1)); if (slow < 45) return;
    slow = 0; cut++; if (cut > 1) { key.shadow.mapSize.set(768, 768); key.shadow.map?.dispose(); key.shadow.map = null; }
  }
  function feast(s, u) { // low along the lit table, from one crown to another by way of the well
    const seats = s.halls.filter(h => h.seat).map(h => h.c), { P } = steps({ table: s.table, curt: [] }, WELL, []), back = c => { const r = [c]; while (P[c] >= 0) r.push(c = P[c]); return r; };
    const a = back(seats[0] ?? WELL), b = back(seats.at(-1) ?? WELL).reverse(), way = [...a, ...b.slice(1)], q = part(u, .12, .82) * (way.length - 1); let x = 0, z = 0, n = 0;
    way.forEach((c, i) => { const g = Math.exp(-((i - q) ** 2) / 3); x += gx(c) * g; z += gz(c) * g; n += g; });
    const low = min(part(u, 0, .2), 1 - part(u, .84, 1)), asp = min(1, camera.aspect); look(x / n * low, .3 * low, mix(eye.z, z / n, low), mix(eye.d, 8.6 / asp ** .5, low), mix(TILT, .5, low), sin(u * PI * 1.6) * .5 * low); supperOn = 1;
  }

  // ---- one frame ----
  function draw(s, { time = 0, look: name = 'dusk', cloth = cloths[0], still = false, line = [], ask = null, preview = null, reach = null, friend = -1, pick = null, change = null, supper = null, bump = -1, show = null, last = 99, lamps = [0, 0], late = [0, 0], toast = false } = {}) {
    now = s; L = LOOK[name] || LOOK.dusk; night = L.night; const t = still ? 1.3 : time, beat = still ? .8 : .7 + .3 * sin(time * 4.5), from = change?.from, u = change ? min(1, change.u) : 1, feastOn = supper != null, cheer = feastOn || from && s.halls.some((h, p) => h.seat && !from.halls[p].seat) && u > .6 ? 1 : 0, up = cheer || toast ? 1 : 0; // everybody cheers when a crown sits down, and gets up when the last crown is asked
    const dark = night * mix(...late, u), lit = mix(...lamps, part(u, .45, .95)), won = from && s.out === 'won' && !feastOn;
    fit(); if (feastOn) feast(s, still ? 1 : supper); else if (supperOn) { look(0, 0, eye.z, eye.d, TILT); supperOn = 0; } // cellAt and screenOf go by the camera of the last frame drawn
    const w = canvas.clientWidth || 360, h = canvas.clientHeight || 420, dpr = min(cut ? 1.25 : 2, globalThis.devicePixelRatio || 1); pace(); if (canvas.width !== floor(w * dpr) || canvas.height !== floor(h * dpr)) { renderer.setPixelRatio(1); renderer.setSize(floor(w * dpr), floor(h * dpr), false); }
    if (linen.map !== (maps[cloth] ||= clothMap(cloths.includes(cloth) ? cloth : cloths[0]))) linen.map = maps[cloth];
    for (const m of all) m.count = 0; for (const p of pool) p.visible = false; used = 0; G = null; soft = false; dull = 0;
    scene.background = color(L.back); scene.fog.color.copy(color(L.back)); const far = camera.position.length(); scene.fog.near = far + 5; scene.fog.far = far + 17;
    hemi.color.set(L.hemi[0]); hemi.groundColor.set(L.hemi[1]); hemi.intensity = L.hemi[2]; key.color.set(L.key[0]); key.intensity = L.key[1]; key.position.set(...L.sun);
    if (dark) { // the last turns: the sun is gone and the candles do the work
      scene.background = mood.lerpColors(color(L.back), color(0x141838), dark); scene.fog.color.copy(mood); hemi.intensity *= 1 - .3 * dark; hemi.color.lerp(color(0x7f8cff), .5 * dark); key.color.lerp(color(0xa9b8ff), .85 * dark); key.intensity *= 1 - .45 * dark; glow = 1 + .5 * dark;
    } else { glow = 1; const low = mix(...late, u); if (low) { scene.background = mood.lerpColors(color(L.back), color(0xf2a878), .75 * low); scene.fog.color.copy(mood); key.color.lerp(color(0xff9a55), .8 * low); hemi.intensity *= 1 - .25 * low; } } // by day the sun goes down instead
    scenery(t, s.setup.seed % 50);

    // What is table, what is landing and what is leaving.
    const live = joined(s), T0 = new Set(from ? from.table : s.table), T1 = new Set(s.table), sat = new Set(), wetNow = s.L.rain >= s.turn;
    const sitting = [...s.halls, ...s.hs].filter(h => h.seat && T1.has(h.c)).map(h => h.c); for (const c of sitting) sat.add(c);
    const fresh = s.table.filter(c => !T0.has(c)), lost = from ? from.table.filter(c => !T1.has(c)) : [], landing = c => { const i = fresh.indexOf(c); return i < 0 ? 1 : part(u, .5 * i / fresh.length, .5 * i / fresh.length + .22); };
    const laid = new Set(line), whom = ask?.w || (line.length ? whoAnswers(s, line) : null), target = whom ? whom.kind === 'keep' ? s.hs[whom.i].keep : (whom.kind === 'hall' ? s.halls : s.hs)[whom.i].c : -1;
    const holds = c => near[c].some(n => s.hs.some(h => h.c === n && h.seat));

    // Ground.
    for (let c = 0; c < N; c++) {
      const now2 = s.t[c], was = from ? from.t[c] : now2, tabled = T1.has(c) || laid.has(c), g = L.grass[(c % W + floor(c / W)) % 2], k = part(u, .5, .75);
      const water = (k < .5 ? was : now2) === 2; place(gx(c), water ? -.16 : -.1, gz(c), .975, .2, .975, 0, 0, 0); stamp(tileB, water ? L.earth : g);
      if (was !== now2 && k < 1) ground(c, was, 1 - k, tabled, 0, t); ground(c, now2, was !== now2 ? k : 1, tabled || s.gone.includes(c) || s.hs.some(h => h.keep === c && !h.seat && !h.left), wetNow, t);
      if (bump === c) { pool2(0xff3030, gx(c), gz(c), 1.6, .9, .06); ring(RED, gx(c), gz(c), 1 - .1 * beat, .06); }
    }
    for (const c of s.gone) pit(gx(c), gz(c), from && !from.gone.includes(c) ? part(u, .85, 1) : 1);
    if (reach) for (const c of reach) if (!laid.has(c)) { pool2(0xffc65a, gx(c), gz(c), 1.15, .28 + .14 * beat, .05); ring(0xffe49a, gx(c), gz(c), (s.hs.some(h => h.c === c) || s.halls.some(h => h.c === c) ? .96 : .3) + .05 * beat, .06); }

    // The table itself, the well, what floats off.
    well(t); if (feastOn || lit > 0 || dark > 0) garland(t, feastOn ? 1 : lit);
    if (won) for (const [i, [x, z]] of [[-2.2, -2.6], [2.3, -1.2], [0, -4], [-1.6, 1.4], [1.8, 2.6]].entries()) { const k = (u - .56 - i * .07) / .2; if (k > 0 && k < 1) for (let j = 0; j < 14; j++) { const a = j * .449 + i, r = 1.05 * ease(min(1, k * 1.6)); bead([GOLD, PINK, 0x7fe0ff, 0xb6f07a][(i + j % 2) % 4], x + cos(a) * r, 1.9 + sin(a) * r * .75 - k * k * .5, z, .1 * (1 - k)); } if (k > 0 && k < 1) shine(0xffe0a0, x, 1.9, z, 2.2 * (1 - k), 1); }
    for (const c of s.table) { const k = landing(c); if (k > 0) tableCell(c, n => T1.has(n) && landing(n) >= .9, live[c] >= 0, k, t, cheer); }
    lost.forEach((c, i) => { const k = part(u, .72, 1); if (k < 1) { const x = gx(c) + k * .5 * (i % 2 ? 1 : -1), y = TOP + sin(k * 9) * .03 - k * k * .5; group(x, y - .1, gz(c) + k * .4, 1 - k * .4, k * 1.2, () => { slab(WOOD, 0, 0, 0, .6, .1, .6); slab(0xfff4e2, 0, .06, 0, .6, .03, .6); }, k * .5, k * .4); if (from.t[c] === 2) for (let j = 0; j < 5; j++) bead(0x9fd4ff, x + (j - 2) * .14, 1.4 - (t * 2 + j * .3) % 1.4, gz(c), .02, .14, .02); } });
    for (const c of s.curt) { const across = near[c].some(n => abs(n - c) === W && T1.has(n)) || !near[c].some(n => abs(n - c) === 1 && T1.has(n)); curtain(gx(c), gz(c), across, from && !from.curt.includes(c) ? pop(part(u, .5, .8)) || .01 : 1); }

    // The line in hand: bare boards, as many deep as the ground costs.
    line.forEach((c, i) => { if (c === target || T1.has(c)) return; const x = gx(c), z = gz(c), n = s.t[c], y = TOP - .05 + .015 * beat;
      for (let j = 0; j < max(1, n); j++) for (const b of [-.19, 0, .19]) slab(n ? j % 2 ? 0xffb347 : 0xffd98a : 0xfff0c8, x, y - (max(1, n) - 1 - j) * .075, z + b, .6 - j * .02, .055, .17);
      for (const m of near[c]) if ((T1.has(m) && live[m] >= 0 && i === 0) || line[i - 1] === m || line[i + 1] === m) { const dx = gx(m) - x, dz = gz(m) - z, long = m === target ? .12 : T1.has(m) ? .24 : .2; slab(0xffd98a, x + dx * (.3 + long / 2), y - .01, z + dz * (.3 + long / 2), dx ? long : .4, .05, dz ? long : .4); }
      pool2(0xffc04a, x, z, 1.5, .5, .07); ring(0xfff0b0, x, z, 1.02, .05); });

    // Homes and halls. A house on the move is carried in a hop; a seated one opens up and stands back from its table.
    const sideOf = c => { const free = [[0, -1], [-1, 0], [1, 0], [0, 1]].filter(([a, b]) => { const n = c + a + b * W, x = c % W + a; return x < 0 || x >= W || n < 0 || n >= N || !T1.has(n); }); return free[0] || null; };
    const spot = [];
    s.hs.forEach((h, i) => {
      const f = from?.hs[i], moved = f && f.c !== h.c, k = part(u, .5, .85), x = moved ? mix(gx(f.c), gx(h.c), k) : gx(h.c), z = moved ? mix(gz(f.c), gz(h.c), k) : gz(h.c), y = moved ? sin(k * PI) * .9 : 0;
      spot[i] = [x, y, z]; const seat = f && !f.seat && h.seat ? part(u, .5, .75) : f && f.seat && !h.seat ? 1 - part(u, .7, .95) : h.seat;
      if (h.left) { if (f && !f.left && u < 1) { const g = part(u, .72, 1), out = sign(x || 1); group(x, 0, z, 1 - g, 0, () => house(h.p, { on: 0, turn: s.turn })); person(h.p, x + out * g * 2.2, 0, z + .3, 1.1 * (1 - g * .6), out * PI / 2, { hop: g * 6 }); } return; }
      const on = live[h.c] >= 0 || !h.seat, busy = h.busy > s.turn && !h.seat && !saved(s, i), side = sideOf(h.c), cold = h.seat && !on;
      if (cold) { dull = .5; wash.set(0x6d7180); }
      if (seat > 0) { // seated: a small open house behind, its person at the table
        const bx = side && side[1] === -1 ? .33 : side?.[0] === -1 ? .33 : -.33, d = side && !side[1] ? side[0] * .42 : side ? -.06 : .4, dz = side ? side[1] * (side[1] > 0 ? .4 : .44) + (side[1] ? 0 : .02) : .38;
        group(mix(x, x + bx, seat), y, mix(z, z - .36, seat), mix(1, .46, seat), 0, () => house(h.p, { on, turn: s.turn, t }));
        person(h.p, mix(x, x + d, seat), side ? .02 : TOP - .05, mix(z + .45, z + dz, seat), 1.18, side && !side[1] ? -side[0] * .9 : side && side[1] > 0 ? .25 : 0, { cheer: up, t, hop: seat < 1 ? seat * 2 : up ? (t * 1.6 + i * .37) % 1 * .5 : 0 });
        if (!on) badge('?', 'ask', x, 1, z, .3);
      } else { const lift = pick?.kind === 'home' && pick.i === i || i === friend ? 1.06 + .03 * beat : 1;
        group(x, y, z, .93 * lift, 0, () => { house(h.p, { roof: h.want === 'roof', turn: s.turn, t }); if (h.want === 'chair') chair(-.36, .36, 1.05, .5);
          if (busy) group(.34, 0, .38, 1, 0, () => oven(t, 1)); });
        if (busy) badge(h.busy, 'oven', x + .34, .62, z + .42, .44); }
      dull = 0;
      const kp = f && f.keep >= 0 && !f.seat && (h.keep < 0 || h.seat) ? 1 - part(u, .5, .75) : h.keep >= 0 && !h.seat ? 1 : 0, kc = h.keep >= 0 ? h.keep : f?.keep;
      if (kp > 0) group(gx(kc), 0, gz(kc), 1.12 * kp, 0, () => keepsake(kept[h.p], t));
    });
    s.halls.forEach((h, p) => { const f = from?.halls[p], x = gx(h.c), z = gz(h.c), seat = f && f.seat !== h.seat ? h.seat ? part(u, .5, .78) : 1 - part(u, .7, .95) : h.seat, on = !h.seat || live[h.c] >= 0;
      if (h.seat && !on) { dull = .5; wash.set(0x6d7180); } const side = sideOf(h.c);
      if (seat > 0) { const bx = side && side[1] === -1 ? .34 : side?.[0] === -1 ? .34 : -.34; group(mix(x, x + bx, seat), 0, mix(z, z - .38, seat), mix(1, .46, seat), 0, () => hall(p, { turn: s.turn, t, seat: 1 }));
        const d = side && !side[1] ? side[0] * .42 : side ? -.06 : .4, dz = side ? side[1] * (side[1] > 0 ? .4 : .44) : .38; person(p, mix(x, x + d, seat), .02, mix(z + .4, z + dz, seat), 1.22, side && !side[1] ? -side[0] * .9 : side && side[1] > 0 ? .25 : 0, { king: 1, cheer: up, t, hop: seat < 1 ? seat * 2 : 0 }); shine(0xffcf4d, x + d, .95, z + dz - .2, 1, .3);
      } else group(x, 0, z, pick?.kind === 'hall' && pick.i === p ? 1.05 + .03 * beat : 1, 0, () => { hall(p, { roof: h.want === 'roof', turn: s.turn, t }); if (h.want === 'chair') group(0, .12, 0, 1, 0, () => chair(-.12, .5, 1.05, .3)); });
      dull = 0; });

    // Threads, ribbons, the forecast.
    const heads = i => [spot[i][0], spot[i][1] + (s.hs[i].seat ? .6 : [.62, .5, .62][s.hs[i].p]), spot[i][2] + (s.hs[i].seat ? 0 : .2)];
    const cross = ask?.why || [], hotHome = whom?.kind === 'home' && (cross.includes('tiff') || cross.includes('feud')) ? whom.i : -1;
    if (!feastOn) s.hs.forEach((h, i) => { if (h.foe > i && !h.left && !s.hs[h.foe].left && !(h.seat && s.hs[h.foe].seat)) threads(heads(i), heads(h.foe), h.feud, hotHome === i || hotHome === h.foe, t, around(heads(i), heads(h.foe), [...spot.filter((_, j) => !s.hs[j].left), ...s.halls.map(q => pos(q.c))])); });
    s.hs.forEach((h, i) => { if (h.due && !h.left) { const a = heads(i), b = heads(h.friend); satin(a, b, t, from && !from.hs[i].due ? part(u, .6, .95) : 1); bow(b[0], b[1], b[2] + .16); badge(min(h.due, last), 'ribbon', b[0] + .36, b[1] + .42, b[2], .5); } });
    if (friend >= 0) { const b = spot[friend]; ring(PINK, b[0], b[2], 1.1 + .1 * beat, .06); pool2(PINK, b[0], b[2], 1.9, .8 * beat, .05); if (ask?.replies.includes('promise') && s.hs[whom.i].friend === friend) satin(heads(whom.i), heads(friend), t); bow(b[0], heads(friend)[1] + .05, b[2] + .36); }
    if (s.L.rain >= s.turn && !s.out) { const pour = s.L.rain === s.turn; for (const c of [...s.table, ...line, ...preview?.cells || []]) if (s.t[c] === 2 && !holds(c)) { const x = gx(c), z = gz(c); for (const [a, b, q] of [[-.15, .0, .24], [.02, .05, .32], [.18, .0, .22]]) ball(pour ? 0x8093b8 : 0xcfdcf2, x + a, .98 + b, z - .1, q, q * .8, q * .8); for (let i = 0; i < 6; i++) bead(0x8fd0ff, x - .2 + i * .08, .84 - (t * (pour ? 1.6 : .8) + i * .37) % .5, z - .1 + (i % 2) * .1, .025, .1, .025); badge(s.L.rain, 'rain', x + .02, 1.04, z, .42); }
      if (pour) for (let i = 0; i < 130; i++) { const v = (t * 1.3 + i * .618) % 1; bead(0xb5d8ff, (i * 2.399 % 1) * 8 - 4, 3 * (1 - v), (i * 7.13 % 1) * 10 - 5, .014, .22, .014); } }
    if (pick) { const p = pick.kind === 'hall' ? pos(s.halls[pick.i].c) : spot[pick.i]; ring(0xffffff, p[0], p[2], 1.12 + .08 * beat, .07); pool2(0xffffff, p[0], p[2], 1.8, .35, .05); }

    if (show) { // how to draw: a light runs from the well to a door and leaves pale boards behind it
      const n = show.length - 1, v = still ? n : min(n, (t * .45 % 1.5) * n), i = min(n - 1, floor(v)), k = v - i, x = mix(gx(show[i]), gx(show[i + 1]), k), z = mix(gz(show[i]), gz(show[i + 1]), k);
      soft = true; show.forEach((c, j) => { if (j && j < n && v > j - .4) for (const b of [-.19, 0, .19]) slab(0xffe2a0, gx(c), TOP - .05, gz(c) + b, .6, .055, .17); }); soft = false;
      ring(0xffffff, gx(show[0]), gz(show[0]), 1 + .08 * beat, .07); ring(0xffffff, x, z, .5, .5); bead(0xffffff, x, .5, z, .24); shine(0xfff0c0, x, .5, z, 1.5, 1.6);
    }
    if (ask?.w) objection(s, ask, ask.way || line, target, spot, t, beat);
    if (preview) { soft = true; idea(s, preview, whom, line, spot, t, beat); soft = false; }

    for (const b of all) { b.visible = b.count > 0; b.instanceMatrix.needsUpdate = b.instanceColor.needsUpdate = b.visible; }
    renderer.render(scene, camera);
  }
  // What the person minds, marked where it is.
  function objection(s, a, line, target, spot, t, beat) {
    const { w, why } = a, x = gx(target), z = gz(target), mark = (c, col = RED) => { ring(col, gx(c), gz(c), 1.02 + .1 * beat, .08); pool2(col, gx(c), gz(c), 1.8, .7 * beat, .06); };
    const tone = a.verdict === 'assented' ? 0x5dea84 : a.verdict === 'refused' ? RED : 0xffa726; mark(target, tone); badge(a.verdict === 'assented' ? '✓' : a.verdict === 'refused' ? '✕' : '…', a.verdict === 'assented' ? 'yes' : a.verdict === 'refused' ? 'no' : 'ask', x - .36, w.kind === 'keep' ? .75 : w.kind === 'hall' ? 1.2 : 1.05, z, .44);
    const far = c => badge(D[c], 'no', gx(c) + .3, .95, gz(c), .4); // how many steps along the table, since the eye counts across the grass
    const path = (P, c, col) => { for (let q = P[c]; q >= 0 && P[q] >= 0; q = P[q]) bead(col, gx(q), TOP + .08, gz(q), .13); };
    const { D, P } = steps(s, target, line), seated = (ok, k) => s.hs.filter(g => g.seat && ok(g) && D[g.c] >= 0 && D[g.c] <= k), h = w.kind === 'home' ? s.hs[w.i] : null;
    for (const r of why) {
      if (r === 'keep') mark(s.hs[w.i].c, 0xffa726);
      if (r === 'busy') { ring(0xff8a1f, x + .34, z + .38, .5 + .06 * beat, .09); shine(0xff8a2a, x + .34, .2, z + .4, 1.4, beat); }
      if (r === 'tiff' || r === 'feud') { const c = s.hs[h.foe].c; mark(c); path(P, c, 0xff4d4d); far(c); }
      if (r === 'elbow') for (const g of seated(() => true, s.L.elbow)) { mark(g.c); path(P, g.c, 0xff4d4d); far(g.c); }
      if (r === 'draught') for (let i = 0; i < 4; i++) for (let j = 0; j < 9; j++) { const u = (t * .5 + i * .27 + j * .022) % 1; bead(0xe8f6ff, x + .75 - u * 1.5, .25 + i * .15 + sin(u * 9 + i) * .06, z + .5 + sin(u * 5 + i * 2) * .1, .085 * (.3 + j / 12)); }
      if (r === 'first') { const f = fewest(s, 2); s.hs.forEach((g, i) => { if (g.p === 2 && g.seat) mark(g.c); else if (g.p !== 2 && !g.seat && !g.left && s.hs.reduce((n, o) => n + (o.p === g.p && o.seat ? 1 : 0), 0) === f) { ring(0xffe08a, spot[i][0], spot[i][2], .95 + .08 * beat, .07); pool2(0xffd060, spot[i][0], spot[i][2], 1.5, .4 * beat, .05); } }); }
      if (r === 'word') for (const g of s.hs) if (g.left && g.p === h.p && wordOwed(s, h.p)) mark(g.c);
      if (r === 'alone' || r === 'proud') { // the seats still empty beside a crown
        const have = r === 'alone' ? s.hs.filter(g => g.seat && g.p === w.i && steps({ table: s.table, curt: [] }, WELL, line).D[g.c] >= 0) : seated(g => g.p !== w.i, s.L.court), need = (r === 'alone' ? NEED : crowns(s)) - have.length;
        for (const g of have) mark(g.c, 0x5dea84); if (r === 'proud') for (let c = 0; c < N; c++) if (D[c] > 0 && D[c] <= s.L.court) { ring(0xffa726, gx(c), gz(c), .8, .4); }
        if (r === 'alone') s.hs.forEach((g, i) => { if (g.p === w.i && !g.seat && !g.left) ring(PALE[w.i], spot[i][0], spot[i][2], 1.05 + .06 * beat, .07); });
        for (let i = 0; i < need; i++) { chair(x - .25 + i * .42, z + .62, 1.25, .2 - i * .4); badge('?', 'ask', x - .25 + i * .42, .72, z + .62, .27); }
      }
    }
  }
  // What their own idea would do, as a ghost.
  function idea(s, v, whom, line, spot, t, beat) {
    const lane = cells => { for (const c of cells) { box(L.lane, gx(c), .04, gz(c), .86, .07, .86); pool2(0xffe9a8, gx(c), gz(c), 1.4, .45 * beat, .1); badge('0', 'plank', gx(c), .16, gz(c), .36); } };
    const glow2 = i => { ring(GOLD, spot[i][0], spot[i][2], 1.08 + .08 * beat, .08); pool2(GOLD, spot[i][0], spot[i][2], 1.8, .6 * beat, .06); }, carry = (i, a, b, h, up = 0) => { const k = (up ? .8 : .9) + .03 * beat; group(gx(b), .03 + up, gz(b), k, 0, () => house(s.hs[i].p, { turn: s.turn, roof: s.hs[i].want === 'roof' })); soft = false; trail(GOLD, [gx(a), .7 + up, gz(a)], [gx(b), .8 + up, gz(b)], h, t); ring(GOLD, gx(b), gz(b), 1.05, .08); pool2(GOLD, gx(b), gz(b), 1.8, .5, .06); soft = true; };
    if (v.open) lane(v.open);
    if (v.own === 'alone') glow2(v.who);
    if (v.own === 'proud' || v.own === 'elbow') carry(v.who, v.from, v.to, .7);
    if (v.own === 'first') { carry(v.who, v.from, v.to, .9, .8); carry(whom.i, v.to, v.from, .5, .8); } // both houses still stand there, so the ghosts hang above them
    if (v.own === 'draught') for (const [i, c] of (v.cells || []).entries()) { const x = gx(c), z = gz(c), m = v.cells[i + 1], y = TOP - .06 + .03 * beat; soft = false; for (const b of [-.19, 0, .19]) slab(b ? 0x8fdcff : 0xbdebff, x, y, z + b, .62, .07, .17); if (m >= 0) slab(0x8fdcff, (x + gx(m)) / 2, y - .02, (z + gz(m)) / 2, .42, .06, .42); pool2(0x59c4ff, x, z, 1.5, .6, .07); ring(0xc9f0ff, x, z, 1.02, .08); soft = true; }
    if (v.curtain >= 0) { const c = v.curtain; soft = false; curtain(gx(c), gz(c), abs(line.at(-1) - c) === W, .86 + .14 * beat); soft = true; ring(GOLD, gx(c), gz(c), 1.05, .08); }
    if (v.own === 'word' && whom) for (let i = 0; i < 5; i++) { const u = (t * .4 + i / 5) % 1; bead(0xff9fc0, gx(line.at(-1)) + sin(i * 2 + t) * .25, .8 + u * .6, gz(line.at(-1)), .12 * (1 - u)); }
    if (v.planks) { const c = line.at(-1), x = gx(c) + .3, z = gz(c) + .1; badge('+' + v.planks, 'plank', x, 1.02, z, .5); if (v.own === 'busy') for (let i = 0; i < v.planks; i++) slab(0xffd98a, gx(c), .1 + i * .07, gz(c) + .62, .6, .05, .16, 0, i * .12); }
  }
  // Where a finger is. A house stands up from its cell, so the ray is tried against the houses first.
  const ray = new T.Raycaster(), ndc = new T.Vector2(), hit = new T.Vector3(), bounds = new T.Box3();
  function cellAt(clientX, clientY) {
    const r = canvas.getBoundingClientRect(); if (!r.width || !r.height) return -1; fit(); ndc.set((clientX - r.left) / r.width * 2 - 1, 1 - (clientY - r.top) / r.height * 2); ray.setFromCamera(ndc, camera); let best = -1, near0 = 1e9;
    if (now) for (const [h, top, half] of [...now.hs.filter(h => !h.seat && !h.left).map(h => [h, [.78, .55, .78][h.p], .24]), ...now.halls.filter(h => !h.seat).map(h => [h, .76, .3])] /* low enough that the middle of the cell behind can still be touched */) { bounds.min.set(gx(h.c) - half, 0, gz(h.c) - half); bounds.max.set(gx(h.c) + half, top, gz(h.c) + half); if (ray.ray.intersectBox(bounds, hit)) { const d = hit.distanceTo(camera.position); if (d < near0) { near0 = d; best = h.c; } } }
    if (best >= 0) return best;
    dir.copy(ray.ray.direction); if (dir.y >= 0) return -1; aim.copy(ray.ray.origin).addScaledVector(dir, (.1 - ray.ray.origin.y) / dir.y); const x = Math.round(aim.x + (W - 1) / 2), y = Math.round(aim.z + (H - 1) / 2); if (x >= 0 && y >= 0 && x < W && y < H) return y * W + x;
    const h = now?.hs.find(q => !q.seat && !q.left && q.busy > now.turn && hypot(gx(q.c) + .34 - aim.x, gz(q.c) + .3 - aim.z) < .75); return h ? h.c : -1; // the oven number of a house at the edge hangs off the board
  }
  function screenOf(cell) { fit(); v3.set(gx(cell), .1, gz(cell)).project(camera); return { x: (v3.x + 1) / 2 * eye.w, y: (1 - v3.y) / 2 * eye.h }; }
  return { draw, cellAt, screenOf, info: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, stamps: all.reduce((n, b) => n + b.count, 0), full: all.filter(b => b.count >= b.room && b !== flat).length }), dispose: () => renderer.dispose() };
}

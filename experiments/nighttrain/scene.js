import * as T from '../kitchen/vendor/r187/three.module.js';
import { seeded } from '../kit/seed.js';
import { done } from './sim.js';
import { coats, layout, frame, shiftOf, evening } from './night.js';
export { coats, layout };

// The valley at night in 3D, all of it made here: instanced boxes, poles and
// beads. Land is stamped once per line and weather; rails, crews and trains are
// stamped each frame from the state, so the picture cannot disagree with the rules.
const { sin, cos, tan, atan, PI, min, max, floor, round, abs } = Math;
const SPAN = 11, X0 = -SPAN / 2, X1 = SPAN / 2, clamp = (v, a, b) => max(a, min(b, v)), ease = u => u * u * (3 - 2 * u), fract = v => v - floor(v);
const looks = {
  moon: { sky: ['#060c22', '#12295a', '#4a76a8'], ground: 0x2f6f5c, front: 0x2a6353, far: [0x2b4d86, 0x233f70], hill: 0x23545a, rock: [0x7683a4, 0x5b6785, 0x8a96b4], tree: [0x1f5f55, 0x2a7562], water: 0x27679c, shine: 0x9fd4ff,
    hemi: [0xb9d0ff, 0x1d3a44, 1.7], key: [0xd6e4ff, 2.5], moon: '#f3f7ff', halo: '#9fc4ff', star: '#e6eeff' },
  ember: { sky: ['#150b24', '#44234a', '#b5614e'], ground: 0x7c5c42, front: 0x6b4e3b, far: [0x6a3a58, 0x4d2b4c], hill: 0x5a3c44, rock: [0x9a7a78, 0x7a5d62, 0xb08e84], tree: [0x3f3340, 0x574048], water: 0x9c5c60, shine: 0xffc49a,
    hemi: [0xffd2b0, 0x40262f, 1.55], key: [0xffd8a8, 2.4], moon: '#ffdca6', halo: '#ff9e5c', star: '#ffe9cf' },
};
const WIN = 0xffd98a, WOOD = 0x8f5d3b, RAIL = 0xd3dde8, SKIN = [0xe9b995, 0xd9a57e, 0xa8714c, 0xf0c9a8], HOME = [-1.4, -.52, .55, 1.42];
const lit = ['box', 'pole', 'rock', 'cone', 'ball'];

export function valley(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(12, 2, 1, 90);
  const hemi = new T.HemisphereLight(0xffffff, 0x000000, 1), key = new T.DirectionalLight(0xffffff, 1), fire = new T.PointLight(0xff8a3c, 0, 6, 1.1), beam = new T.SpotLight(0xffe2a0, 0, 7, .34, .7, 1.1);
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -.0006; key.shadow.normalBias = .025;
  Object.assign(key.shadow.camera, { left: -9, right: 9, top: 6, bottom: -6, near: 1, far: 30 });
  scene.add(camera, hemi, key, key.target, fire, beam, beam.target);

  const shapes = { box: new T.BoxGeometry(1, 1, 1), pole: new T.CylinderGeometry(.5, .5, 1, 9), rock: new T.DodecahedronGeometry(.5), cone: new T.ConeGeometry(.5, 1, 6), ball: new T.IcosahedronGeometry(.5, 2),
    glow: new T.BoxGeometry(1, 1, 1), bead: new T.IcosahedronGeometry(.5, 1), halo: new T.PlaneGeometry(1, 1) };
  const paper = (w, h, paint) => { const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d')); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; };
  const disc = paper(64, 64, g => { const f = g.createRadialGradient(32, 32, 0, 32, 32, 32); f.addColorStop(0, '#fff'); f.addColorStop(.3, '#777'); f.addColorStop(1, '#000'); g.fillStyle = f; g.fillRect(0, 0, 64, 64); });
  const solid = new T.MeshLambertMaterial({ flatShading: true }), plain = new T.MeshBasicMaterial(), shine = new T.MeshBasicMaterial({ map: disc, blending: T.AdditiveBlending, transparent: true, depthWrite: false });
  const batch = (kinds, room) => Object.fromEntries(kinds.map(kind => {
    const flat = !lit.includes(kind), mesh = new T.InstancedMesh(shapes[kind], kind === 'halo' ? shine : flat ? plain : solid, room);
    mesh.frustumCulled = false; mesh.count = 0; mesh.castShadow = mesh.receiveShadow = !flat; if (kind === 'halo') mesh.renderOrder = 5;
    scene.add(mesh); return [kind, mesh];
  }));
  const still = batch([...lit, 'glow'], 900), live = batch(Object.keys(shapes), 1500);
  let into = live, G = [0, 0, 0, 1];
  const stamp = new T.Object3D(), tint = new T.Color();
  function put(kind, c, x, y, z, w, h = w, d = w, rz = 0, ry = 0, rx = 0, a = 1) {
    const mesh = into[kind], k = G[3];
    if (mesh.count >= mesh.instanceMatrix.count) return;
    stamp.position.set(G[0] + x * k, G[1] + y * k, G[2] + z * k); stamp.scale.set(w * k, h * k, d * k);
    if (kind === 'halo') stamp.quaternion.copy(camera.quaternion); else stamp.rotation.set(rx, ry, rz);
    stamp.updateMatrix(); mesh.setMatrixAt(mesh.count, stamp.matrix); mesh.setColorAt(mesh.count++, tint.set(c).multiplyScalar(a));
  }
  const box = (...a) => put('box', ...a), pole = (...a) => put('pole', ...a), rock = (...a) => put('rock', ...a), cone = (...a) => put('cone', ...a), ball = (...a) => put('ball', ...a), glow = (...a) => put('glow', ...a), bead = (...a) => put('bead', ...a);
  const halo = (c, x, y, z, w, a = 1, h = w) => put('halo', c, x, y, z, w, h, 1, 0, 0, 0, a);
  const flush = set => { for (const m of Object.values(set)) for (const [a, n] of [[m.instanceMatrix, 16], [m.instanceColor, 3]]) if (a) { a.clearUpdateRanges(); a.addUpdateRange(0, m.count * n); a.needsUpdate = true; } };
  const at = (x, y, z, k) => { G[0] = x; G[1] = y; G[2] = z; G[3] = k; };

  // Dawn hangs behind the hills on its own sheet and fades in over the night sky.
  const morning = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, map: paper(256, 256, g => {
    const f = g.createLinearGradient(0, 0, 0, 170); f.addColorStop(0, '#5d7fb4'); f.addColorStop(.45, '#ee9f8a'); f.addColorStop(1, '#ffdf9c'); g.fillStyle = f; g.fillRect(0, 0, 256, 256);
    const s = g.createRadialGradient(80, 92, 0, 80, 92, 70); s.addColorStop(0, '#fff6d8'); s.addColorStop(.12, '#ffeab0cc'); s.addColorStop(1, '#ffd89000'); g.fillStyle = s; g.fillRect(0, 0, 256, 256);
  }) }));
  morning.renderOrder = -10; morning.position.z = -80; camera.add(morning);

  let landKey = '', skyKey = '', heaven = null;
  function paintSky(L, w, h, sky, look) {
    const k = [w, h, sky, look].join('/'); if (k === skyKey) return; skyKey = k;
    heaven?.dispose();
    const storm = sky === 'storm', rain = sky === 'rain', W = round(min(1600, w * 1.5)), H = round(W * h / w), u = H / 420, rnd = seeded('sky');
    heaven = scene.background = paper(W, H, g => {
      const f = g.createLinearGradient(0, 0, 0, H * .62); L.sky.forEach((c, i) => f.addColorStop(i / 2, c)); g.fillStyle = f; g.fillRect(0, 0, W, H);
      const soft = (c, x, y, rx, ry, a) => { g.save(); g.globalAlpha = a; g.translate(x, y); g.scale(1, ry / rx); const q = g.createRadialGradient(0, 0, 0, 0, 0, rx); q.addColorStop(0, c); q.addColorStop(.4, c + '88'); q.addColorStop(1, c + '00'); g.fillStyle = q; g.fillRect(-rx, -rx, rx * 2, rx * 2); g.restore(); };
      if (!storm) for (let i = 0; i < 190; i++) { g.globalAlpha = (.35 + rnd() * .65) * (rain ? .25 : 1); g.fillStyle = L.star; g.beginPath(); g.arc(rnd() * W, rnd() ** 1.3 * H * .5, (.5 + rnd() ** 4 * 1.7) * max(.8, u), 0, 7); g.fill(); }
      const x = W * .8, y = H * (w / h < 2.3 ? .1 : .15), r = 24 * u; g.globalAlpha = 1;
      if (!storm) { soft(L.halo, x, y, r * 6, r * 6, rain ? .4 : .6); g.globalAlpha = rain ? .5 : 1; g.fillStyle = L.moon; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.globalAlpha = .12; g.fillStyle = '#42506e'; for (const [a, b, c] of [[-.35, -.2, .24], [.3, .25, .3], [.1, -.5, .14], [-.3, .45, .16]]) { g.beginPath(); g.arc(x + a * r, y + b * r, c * r, 0, 7); g.fill(); } }
      if (storm) { g.globalAlpha = .6; g.fillStyle = '#070b18'; g.fillRect(0, 0, W, H); }
      for (let i = 0; i < (storm ? 60 : rain ? 34 : 7); i++) { const q = (80 + rnd() * 170) * u; soft(storm ? (i % 3 ? '#3c4664' : '#12182a') : look === 'ember' ? '#6b3f5c' : '#3a5688', rnd() * W, rnd() * H * .34, q, q * .24, storm ? .9 : rain ? .6 : .3); }
    });
  }

  function paintLand(s, L, parts, frost, look, tall) {
    const k = [s.setup.level, s.setup.puzzle, s.works.map(w => w.need), look, frost, tall].join('/'); if (k === landKey) return; landKey = k;
    into = still; at(0, 0, 0, 1); for (const m of Object.values(still)) m.count = 0;
    const rnd = seeded('valley' + s.setup.level), ground = frost ? 0xb9d3e2 : L.ground, front = frost ? 0xabc8d8 : L.front, NEAR = 1.75, BACK = -3.5;
    // Two rows of mountains with snow on them, then low wooded hills.
    for (let i = 0; i < 21; i++) { const x = -15 + i * 1.5 + rnd() * .8, t = tall ? 1.4 + rnd() * 1.4 : 1 + rnd() * .75, w = t * (tall ? 1.25 : 1.9), turn = rnd() * 3; cone(L.far[i % 2], x, t / 2 - .5, -7.4 - (i % 3) * .5, w, t, w, 0, turn); cone(frost ? 0xeaf4ff : 0xa9bde2, x, t * .86 - .5, -7.4 - (i % 3) * .5, w * .29, t * .285, w * .29, 0, turn); }
    for (let i = 0; i < 26; i++) ball(frost ? 0x7fa3b5 : L.hill, -15 + i * 1.2 + rnd(), -.1, -4.6 - rnd() * .8, 2.6 + rnd() * 1.6, (.9 + rnd() * 1.1) * (tall ? 1 : .62), 1.6);
    // Ground, parted where a river runs, with a near bank right across.
    let from = -20;
    const slab = (a, b) => { if (b > a) { box(ground, (a + b) / 2, -.5, (NEAR + BACK) / 2 - .6, b - a, 1, NEAR - BACK + 1.2); } };
    parts.forEach(([a, b], i) => {
      if (s.works[i].kind !== 'bridge') return;
      const c = a + .16, d = b - .16; slab(from, c); from = d;
      box(L.water, (c + d) / 2, -.48, -1.2, d - c, .2, 7);
      for (const [x, q] of [[c, 1], [d, -1]]) for (let z = BACK; z < NEAR; z += .42) rock(L.rock[floor(rnd() * 3)], x + q * rnd() * .1, -.3, z, .3 + rnd() * .24, .26 + rnd() * .2, .4);
      for (let j = 0; j < 9; j++) pole(L.tree[1], c + .1 + rnd() * (d - c - .2), -.1, NEAR - .12 - rnd() * .2, .025, .5 + rnd() * .2, .025, rnd() * .3 - .15);
    });
    slab(from, 20);
    box(front, 0, -.505, NEAR + 7, 40, 1, 14);
    const free = (x, pad) => !parts.some(([a, b], i) => s.works[i].kind !== 'plain' && x > a - pad && x < b + pad);
    const pine = (x, z, t) => { const c = L.tree[floor(rnd() * 2)]; pole(0x4a3328, x, t * .1, z, t * .09, t * .24); for (let j = 0; j < 3; j++) cone(c, x, t * (.32 + j * .24), z, t * (.52 - j * .12), t * .42, t * (.52 - j * .12), 0, j); if (frost) cone(0xf2f9ff, x, t * .93, z, t * .17, t * .2, t * .17); };
    for (let i = 0; i < 74; i++) { const x = -9.5 + rnd() * 19, z = -1.3 - rnd() * 2; if (free(x, .3)) pine(x, z, (.75 + rnd() * .75) * (tall ? 1 : .8)); }
    for (let i = 0; i < 46; i++) { const x = -9 + rnd() * 18, z = (tall ? 6.3 : 8.6) + rnd() * 4; pine(x, z, .4 + rnd() * .4); }
    for (let i = 0; i < 60; i++) { const x = -8 + rnd() * 16, z = NEAR + .15 + rnd() * (tall ? 6 : 8); if (i % 3 && (z < 2.7 || z > 5.5)) { const q = .1 + rnd() * .16; ball(L.tree[i % 2], x, q * .3, z, q * 1.6, q * 1.2, q * 1.3); if (frost) ball(0xeaf5fb, x, q * .52, z, q * 1.2, q * .9, q); } else rock(L.rock[i % 2], x, .03, z, .12 + rnd() * .16, .12, .16, 0, rnd() * 3); }
    for (let i = 0; i < 240; i++) { const x = -8 + rnd() * 16, z = 1 + rnd() * 8; if (z > NEAR || free(x, .1)) box(frost ? 0xdcebf3 : i % 7 ? L.tree[1] : [0xffe08a, 0xf7b7c8, 0xcfe3ff][i % 3], x, .05, z, .03, .09 + rnd() * .06, .03, rnd() * .6 - .3); }
    // Roadbed all the way, and the hill each tunnel runs through, open to the front.
    parts.forEach(([a, b], i) => {
      const kind = s.works[i].kind, m = (a + b) / 2, len = b - a;
      if (kind === 'plain') box(0x6b5a4b, m, .03, 0, len, .08, 1.05);
      if (kind !== 'tunnel') return;
      box(0x5d5650, m, .03, 0, len, .08, 1.1);
      const c = () => frost && rnd() > .45 ? 0xdbe8f2 : L.rock[floor(rnd() * 3)];
      for (let x = a - .1; x < b + .15; x += .34) { rock(c(), x, .7, -.95 - rnd() * .2, .85, 1.5, .8, rnd(), rnd() * 3); rock(c(), x, 1.62, .1 - rnd() * .3, .66, .6, 1.2, rnd() * .4, rnd() * .5); }
      for (let j = 0; j < 16; j++) { const u = rnd() * 2 - 1, t = (tall ? 1.5 : .75) * (1 - abs(u) ** 1.8); rock(c(), m + u * len * .56, 1.5 + t * .5, -.55 - rnd() * .7, .95 + rnd() * .4, .7 + t * .75, 1.1, rnd(), rnd() * 3); }
      for (const [x, q] of [[a - .32, -1], [b + .32, 1]]) for (let j = 0; j < 4; j++) rock(c(), x + q * j * .13, .2 + rnd() * .2, -.85 - rnd() * .9, .8 - j * .1, 1.5 - j * .3, .8, rnd(), rnd() * 3);
      for (let j = 0; j < 4; j++) { const x = m + (rnd() - .5) * len * .8; at(0, 1.9 + (tall ? .55 : .2) * (1 - abs(x - m) / len * 2), 0, 1); pine(x, -.3, .5 + rnd() * .3); at(0, 0, 0, 1); }
    });
    // Station at the start, a town at the end.
    const sx = X0 - .72; box(0x7a7480, sx, .08, -.95, 1.7, .16, .9); box(0xa85c46, sx, .62, -1.05, 1.25, .95, .7); cone(0x50323f, sx, 1.36, -1.05, 1.75, .55, 1.3, 0, PI / 4); box(0x7a7480, X0 - 4, .03, 0, 8, .08, 1.05);
    for (const d of [-.32, .32]) glow(WIN, sx + d, .64, -.69, .24, .34, .02); glow(0xf6f0dc, sx, .95, -.68, .15, .16, .02);
    pole(0x2a2d3a, X1 + .25, .62, .62, .05, 1.2, .05); box(0x1a1d28, X1 + .25, 1.2, .62, .17, .4, .14); box(0x7a7480, X1 + 6, .03, 0, 12, .08, 1.05);
    for (const [i, x, z, t] of [[0, .7, -1.1, .55], [1, 1.16, -1.35, .9], [2, 1.62, -1, .45], [3, .92, -2, .8], [0, 2.1, -1.3, .7], [2, 2.6, -1.1, .5]]) { box([0x8b6f6a, 0x6f7690, 0x9a7d63, 0x7c6f86][i], X1 + x, t / 2, z, .38, t, .38); cone(0x43303f, X1 + x, t + (i === 1 ? .22 : .11), z, .6, i === 1 ? .44 : .22, .6, 0, PI / 4); }
    flush(still); into = live;
  }

  // The nose stands at the origin of G. Wheels turn with the distance rolled.
  function train(x, k, t, moving, kind) {
    at(x, .17 - .02 * k, 0, k);
    const bob = moving ? sin(t * 24) * .006 : 0, night = kind === 'night', turn = x / (.09 * k), wheel = (c, y, r, spin) => { for (const z of [-.15, .15]) { pole(0x11131b, c, y, z, r * 2, .035, r * 2, 0, 0, PI / 2); box(0x9aa5b8, c, y, z * 1.15, r * 1.5, .022, .02, spin); } };
    box(0x1a1d28, -.33, .15, 0, .64, .06, .26); box(0xb23b38, .015, .1, 0, .1, .1, .3, -.5);
    pole(night ? 0x2f8576 : 0x4b5a80, -.27, .3 + bob, 0, .23, .42, .23, PI / 2); for (const d of [-.12, -.26, -.4]) pole(0xe0b65a, d, .3 + bob, 0, .24, .018, .24, PI / 2);
    pole(0x20242f, -.055, .3 + bob, 0, .24, .03, .24, PI / 2); pole(0x1a1d28, -.13, .49 + bob, 0, .075, .2, .075); cone(0x2a2f3d, -.13, .58 + bob, 0, .17, .12, .17, PI); ball(0xe0b65a, -.29, .43 + bob, 0, .12, .14, .12);
    box(night ? 0xc23f3a : 0xa3553b, -.56, .32 + bob, 0, .22, .34, .3); box(0x1a1d28, -.56, .515 + bob, 0, .3, .045, .38); glow(WIN, -.56, .39 + bob, .152, .12, .12, .01);
    glow(0xfff4cf, .0, .4 + bob, 0, .06, .08, .08); halo(0xffd98a, .04, .4, .05, .5, .8);
    wheel(-.52, .12, .085, turn); wheel(-.36, .12, .085, turn); wheel(-.2, .12, .085, turn); wheel(-.06, .085, .05, turn * 1.6); box(0xc9d2df, -.36 + cos(turn) * .035, .12 + sin(turn) * .035, .2, .34, .02, .015);
    box(0x242a3c, -.86, .24 + bob, 0, .28, .2, .28); box(0x0c0e15, -.86, .355 + bob, 0, .24, .05, .22); box(0xe0b65a, -.86, .3 + bob, .142, .28, .015, .005); wheel(-.95, .085, .05, turn * 1.6); wheel(-.78, .085, .05, turn * 1.6);
    for (let c = 1; c <= (night ? 4 : 2); c++) {
      const m = -.66 - c * .7;
      box(0x1a1d28, m, .135, 0, .66, .04, .26); for (const d of [-.23, -.12, .12, .23]) wheel(m + d, .085, .05, turn * 1.6);
      if (night) { box(0x27497a, m, .31 + bob, 0, .62, .3, .3); box(0xe0b65a, m, .215 + bob, .152, .62, .02, .005); box(0x16233c, m, .48 + bob, 0, .66, .05, .35); for (let j = 0; j < 5; j++) glow(WIN, m - .24 + j * .12, .345 + bob, .152, .08, .11, .01); halo(0xffa94a, m, .33, .2, .9, .22, .5); }
      else if (c === 1) { for (let j = 0; j < 4; j++) box(j % 2 ? 0x9fb0c2 : RAIL, m - .08, .175 + j * .025, 0, .42, .02, .2); box(0xc65a3a, m + .24, .26, 0, .12, .2, .24); box(0xd9963f, m + .12, .5, 0, .42, .03, .03, -.75); pole(0xd8dbe2, m - .03, .5, 0, .01, .26, .01); }
      else { box(0x96523d, m, .3 + bob, 0, .62, .28, .3); box(0x3a2530, m, .46 + bob, 0, .66, .05, .35); for (const d of [-.19, 0, .19]) glow(WIN, m + d, .33 + bob, .152, .1, .1, .01); halo(0xffa94a, m, .33, .2, .8, .2, .45); }
    }
    for (let j = 0; j < 11; j++) { const u = fract(t * (moving ? .8 : .3) + j / 11); halo(0xc3d0e4, -.13 - u * (moving ? 1.5 : .16) + sin(j * 7 + t) * .03, .66 + u ** .7 * .75, 0, .16 + u * (moving ? .5 : .34), (1 - u) * min(1, u * 4) * .3); }
    beam.position.set(x, .8, .1); beam.target.position.set(x + 4, 0, .3); at(0, 0, 0, 1);
  }

  // One worker about .5 tall, with the hat of the crew's foreman.
  function person(i, x, z, k, pose, t, dir, boss) {
    const sit = pose === 'sit' || pose === 'hurt', walk = pose === 'walk', step = walk ? sin(t * 17) * .5 : 0, low = sit ? -.13 : walk ? abs(sin(t * 17)) * .02 : 0, lean = (pose === 'work' ? .14 + sin(t * 9) * .1 : pose === 'push' ? .3 : pose === 'hurt' ? -.25 : 0) * -dir, bx = x - lean * .1 * k, y = low * k;
    if (sit) for (const d of [-.035, .035]) box(0x2b2d3e, x + d * k, .045 * k, z + .09 * k, .055 * k, .06 * k, .2 * k);
    else for (const [d, q] of [[-.035, 1], [.035, -1]]) box(q > 0 ? 0x2b2d3e : 0x363950, x + d * k + q * step * .07 * k, .085 * k, z, .055 * k, .19 * k, .07 * k, q * step);
    pole(coats[i], bx, .26 * k + y, z, .165 * k, .22 * k, .13 * k, lean); ball(SKIN[i], bx - lean * .14 * k, .425 * k + y, z, .135 * k);
    const hx = bx - lean * .16 * k, hy = .475 * k + y;
    if (pose === 'hurt') pole(0xffffff, hx, .45 * k + y, z, .145 * k, .035 * k, .145 * k);
    if (i === 0) { ball(0xd8403a, hx, hy, z - .01 * k, .155 * k, .1 * k, .155 * k); ball(0xd8403a, hx - dir * .07 * k, hy - .03 * k, z - .02 * k, .05 * k); }
    if (i === 1) { pole(0x99a2b1, hx, hy + .01 * k, z, .155 * k, .05 * k, .155 * k); box(0x7c8593, hx + dir * .06 * k, hy - .005 * k, z + .06 * k, .12 * k, .015 * k, .1 * k); }
    if (i === 2) pole(0x33559c, hx, hy - .01 * k, z, .145 * k, .06 * k, .145 * k);
    if (i === 3) { pole(0xd6a75a, hx, hy - .005 * k, z, .27 * k, .018 * k, .27 * k); pole(0xd6a75a, hx, hy + .035 * k, z, .13 * k, .07 * k, .13 * k); }
    const arm = (a, len = .15) => box(coats[i], bx + dir * (.075 + cos(a) * len * .45) * k, (.32 + sin(a) * len * .45) * k + y, z + .07 * k, len * k, .045 * k, .045 * k, a * dir);
    if (pose === 'work') { const a = .75 + sin(t * 9) * .9, c = cos(a), e = sin(a); arm(a); box(0xb98a5a, bx + dir * (.075 + c * .2) * k, (.32 + e * .2) * k, z + .07 * k, .26 * k, .02 * k, .02 * k, a * dir); box(0xe3ebf2, bx + dir * (.075 + c * .32) * k, (.32 + e * .32) * k, z + .07 * k, .025 * k, .18 * k, .03 * k, a * dir); }
    else if (pose === 'push') arm(-.1);
    else if (pose === 'wave') { const a = 1.2 + sin(t * 7 + i + x) * .35; arm(a, .2); if (boss) { const lx = bx + dir * (.1 + cos(a) * .2) * k, ly = (.34 + sin(a) * .2) * k; bead(0xffe6a0, lx, ly, z + .08 * k, .06 * k); halo(0xffb84f, lx, ly, z + .1 * k, .7 * k, .5); } }
    else { arm(sit ? -1 : -1.1, sit ? .12 : .15); if (boss && !sit) { const lx = bx + dir * .15 * k; bead(0xffe08a, lx, .17 * k + y, z + .09 * k, .06 * k); halo(0xffa84a, lx, .17 * k + y, z + .1 * k, .5 * k, .45); } else if (!sit) box(0xb98a5a, bx - dir * .07 * k, .34 * k + y, z - .07 * k, .018 * k, .36 * k, .018 * k, .3 * dir); }
  }
  function crew(i, x, y, z, k, pose, t, dir) { const g = G[1]; G[1] = y; person(i, x - .2 * k, z - .07 * k, k * .92, pose, t + .23, dir, false); person(i, x + .2 * k, z - .09 * k, k * .92, pose, t + .46, dir, false); person(i, x, z + .05 * k, k * 1.12, pose, t, dir, true); G[1] = g; }
  function rails(a, b, y) { if (b - a < .01) return; for (const z of [-.2, .2]) box(RAIL, (a + b) / 2, y + .055, z, b - a, .05, .045); for (let x = a + .06; x < b - .02; x += .2) box(0x5f3f2b, x, y + .015, 0, .09, .04, .72); }
  function cart(x, z, k, roll) { box(0x8a5b3a, x, .16 * k, z, .5 * k, .06 * k, .28 * k); for (let j = 0; j < 4; j++) box(j % 2 ? 0x9fb0c2 : RAIL, x, (.21 + j * .035) * k, z, .62 * k, .028 * k, .2 * k); for (const d of [-.15, .15]) { pole(0x11131b, x + d * k, .08 * k, z + .15 * k, .15 * k, .04 * k, .15 * k, 0, 0, PI / 2); box(0x9aa5b8, x + d * k, .08 * k, z + .175 * k, .12 * k, .02 * k, .01, roll / .08); } }

  // Floating words are sprites; each text is painted once.
  const inks = new Map(), signs = Array.from({ length: 10 }, () => { const s = new T.Sprite(new T.SpriteMaterial({ transparent: true, depthTest: false })); s.visible = false; s.renderOrder = 9; scene.add(s); return s; });
  let used = 0;
  function word(str, x, y, z, size, color, a) {
    const k = str + color;
    if (!inks.has(k)) inks.set(k, paper(192, 128, g => { g.font = '800 84px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.strokeStyle = '#0a0f20'; g.lineWidth = 22; g.strokeText(str, 96, 68); g.fillStyle = color; g.fillText(str, 96, 68); }));
    const s = signs[used++]; if (!s) return; s.visible = true; if (s.material.map !== inks.get(k)) { s.material.map = inks.get(k); s.material.needsUpdate = true; } s.material.opacity = a; s.position.set(x, y, z); s.scale.set(size * 1.5, size, 1);
  }

  let memo = null;
  const warm = new T.Color(0xffc590), cold = new T.Color(0xdcebff);
  return function draw(s, { time = 0, look = 'moon', replies = [], pick = -1, pass = null, run = null, ride = false, flash = 0 } = {}) {
    const name = looks[look] ? look : 'moon', L = looks[name], w = canvas.clientWidth || 360, h = canvas.clientHeight || 240, dpr = min(2, globalThis.devicePixelRatio || 1, max(1, Math.sqrt(1.8e6 / (w * h))));
    if (canvas.width !== floor(w * dpr) || canvas.height !== floor(h * dpr)) renderer.setSize(w * dpr, h * dpr, false);
    const sky = run ? 'clear' : s.sky[min(s.night, s.nights - 1)], storm = sky === 'storm', frost = sky === 'frost', follow = Boolean(ride && run), parts = layout(s, X0, SPAN);
    paintSky(L, w, h, sky, name); paintLand(s, L, parts, frost, name, w / h < 2.3);
    const plan = pass && shiftOf(s, pass), f = plan ? memo = frame(plan, pass.u * plan.length, memo) : evening(s, replies), sec = plan ? pass.u * plan.length : 0, X = u => X0 + u * SPAN;
    const light = run ? (run.won ? .1 : .5) + (ride ? 0 : .4 * flash) : max(f.light, flash * .5), bolt = storm && fract(time * .31) < .05 ? 1 - fract(time * .31) / .05 : 0;

    // The camera keeps the whole line in the width and tips down when the box is tall.
    const aspect = w / h, tall = clamp((2.9 - aspect) / 1.2, 0, 1), q = 1 + tall * .25, K = 1.6 * q, C = 1.42 * q;
    let nose = X(f.head) - .04, moving = f.rolling, old = null, fx = 0;
    if (run) {
      const u = clamp(run.u, 0, 1), e = ease(u); moving = u > 0 && u < 1;
      if (!run.won) nose += (X0 - nose) * e;
      else { if (!ride && u < .3) old = nose + (u / .3) ** 2 * (13 - nose); nose = follow ? X0 - .6 + (SPAN + 2.4) * e : -7.4 + 20 * u; }
      if (follow) fx = clamp(nose - 1.7, X0 + 2, X1 - 1.6);
    }
    const half = follow ? 4.3 - tall * .7 : 7.1 - tall * .25, tilt = follow ? .17 + tall * .1 : .175 + tall * .24, D = half / tan(.3), V = half / aspect, aim = V * (follow ? .4 - tall * .1 : .25 - tall * .03);
    camera.aspect = aspect; camera.fov = 2 * atan(tan(.3) / aspect) * 180 / PI; camera.near = max(1, D - 14); camera.far = D + 24;
    camera.position.set(fx, aim + D * sin(tilt), D * cos(tilt)); camera.lookAt(fx, aim, 0); camera.updateProjectionMatrix();
    morning.position.z = -(D + 20); morning.scale.set((D + 20) * tan(.3) * 2, (D + 20) * tan(.3) * 2 / aspect, 1); morning.material.opacity = min(1, light * .9);
    scene.backgroundIntensity = 1 + bolt * 1.6;
    hemi.color.set(L.hemi[0]).lerp(cold, frost ? .7 : 0).lerp(warm, light * .5); hemi.groundColor.set(L.hemi[1]); hemi.intensity = L.hemi[2] * (storm ? .8 : 1) + light * .9 + bolt * 3;
    key.color.set(L.key[0]).lerp(cold, frost ? .7 : 0).lerp(warm, light); key.intensity = L.key[1] * (storm ? .45 : sky === 'rain' ? .65 : 1); key.position.set(fx + 5 - light * 11, 9, 7.5); key.target.position.set(fx, 0, 0);
    for (const m of Object.values(live)) m.count = 0;
    for (const g of signs) g.visible = false; used = 0; into = live; at(0, 0, 0, 1);

    // The line, stretch by stretch.
    rails(follow ? X0 - 4 : X0 - 2.4, X0, .1); if (s.works.every(done)) rails(X1, X1 + 5, .1);
    parts.forEach(([a, b], i) => {
      const wk = f.works[i], u = clamp(wk.done / wk.need, 0, 1), len = b - a, e = a + len * u;
      if (wk.kind === 'plain') {
        rails(a, e, .1);
        for (let x = b - .1, j = 0; x > e + .1; x -= .36, j++) { pole(0xe9dcb4, x, .22, .4, .025, .34, .025); box(j % 2 ? 0xff8a6a : 0xffe08a, x + .06, .35, .4, .11, .07, .012); }
      } else if (wk.kind === 'bridge') {
        const n = max(2, round(len / .62)), g = len / n;
        for (let j = 1; j < n; j++) { const x = a + j * g; if (u >= (j - .5) / n) { box(0x9c9baa, x, -.17, 0, .2, .56, .82); box(0xb9b9c6, x, .07, 0, .27, .07, .94); } else { pole(0xd8c08a, x, -.18, .3, .04, .5, .04); bead(0xffcf70, x, .1, .3, .07); } }
        for (let j = 0; j < 8; j++) box(L.shine, a + len * (.2 + .6 * fract(j * .618)), -.375, -1.6 + j * .4 + sin(time * .8 + j) * .05, .16 + sin(time * 1.4 + j * 2) * .07, .008, .025);
        if (u > 0) {
          box(WOOD, (a + e) / 2, .09, 0, e - a, .07, .86); rails(a, e, .11);
          for (let j = 0; j < n; j++) { const x = a + j * g, y = min(g, e - x); if (y <= .02) break; for (const z of [-.44, .44]) { const r = z > 0 ? .3 : .62; box(0xb9784c, x + .02, .12 + r / 2, z, .05, r, .05); box(0xcf9160, x + y / 2, .12 + r, z, y, .05, .05); if (y > g * .9) { const m = atan(r / g); box(0x9c6440, x + g / 2, .12 + r / 2, z, g / cos(m), .035, .03, j % 2 ? m : -m); } } }
          if (u < 1) { box(0xd9963f, e + .02, .5, -.2, .05, .8, .05, -.5); pole(0xd8dbe2, e + .21, .55, -.2, .012, .5 + sin(time * 2) * .04, .012); }
        }
        if (s.lamps) for (const x of [a + .1, b - .1]) { pole(0x33363f, x, .5, .52, .04, .8, .04); bead(0xffedb0, x, .93, .52, .12); halo(0xffb04a, x, .93, .6, 1.1 + sin(time * 5 + x) * .04, .7); }
      } else {
        // Rock still in the way stands to the front; the cut part is open.
        for (let x = a + .16, j = 0; x < b + .05; x += .3, j++) if (x > e + .04) { const r = L.rock[j * 7 % 3]; rock(r, x, .3, .1, .52, .72, .95, j, j * 2); rock(L.rock[(j * 5 + 1) % 3], x + .05, .85, .06, .55, .78, .95, j * 2, j); }
        for (let x = a + .02; x < e - .05; x += .7) {
          if (wk.shored) { for (const z of [-.5, .56]) box(0xa06b43, x, .66, z, .055, 1.2, .055); box(0xb57c4e, x, 1.26, .03, .09, .08, 1.2); }
          bead(0xffe2a0, x + .35, 1.12, .2, .06); halo(0xff9a3c, x + .35, 1.05, .3, 1.15, .45);
        }
        if (wk.shored) { for (const z of [-.5, .56]) box(0xa06b43, a - .04, .68, z, .1, 1.28, .1); box(0xc08754, a - .04, 1.34, .03, .14, .12, 1.32); }
        else { pole(0xd9c27c, a - .22, .45, .62, .04, .8, .04); const on = sin(time * 5) > 0; bead(on ? 0xff5648 : 0x5a1c18, a - .22, .9, .62, .13); if (on) halo(0xff3a2a, a - .22, .9, .7, .8, .8); }
        if (u >= 1) rails(a, b, .1); else if (u > 0) box(0x8d8078, (a + e) / 2, .085, 0, e - a, .03, .5);
      }
    });
    const all = f.works.every(v => v.done >= v.need - 1e-6); bead(all ? 0x6dffa0 : 0xff5648, X1 + .25, 1.27, .7, .11); halo(all ? 0x3aff80 : 0xff3a2a, X1 + .25, 1.27, .8, .8, .8);
    for (const [x, z, t] of [[.7, -1.1, .55], [1.16, -1.35, .9], [1.62, -1, .45], [.92, -2, .8]]) for (const d of [-.08, .08]) for (let y = .18; y < t - .06; y += .22) if (all || fract(x * 7 + d + y * 3) < .3) glow(all ? WIN : 0xb98a4a, X1 + x + d, y, z + .195, .07, .1, .01);
    if (all) halo(0xffa94a, X1 + 1.4, .5, -.6, 3, .5, 1.6);
    halo(0xffa94a, X0 - .72, .62, -.6, 1.7, .35, 1.1);
    if (old !== null) train(old, K, time, true, 'work');
    train(nose, K, time, moving, run?.won ? 'night' : 'work'); beam.intensity = 9;

    // Camp, stores and crews.
    fire.intensity = 0;
    const cz = 4.5 - tall * .8, cx = clamp(X(f.camp) - .3, -5.9 + 2.3 * q, 5.9 - 2.85 * q);
    if (run?.won) {
      s.crews.forEach((c, i) => crew(i, X0 + SPAN * (.1 + i * .27), 0, follow ? 1.25 : 2.6, C * (follow ? .7 : 1.1), 'wave', time, 1));
      if (run.u > .3) for (let j = 0; j < 3; j++) {
        const u = fract(time * .55 + j / 3), n = floor(time * .55 + j / 3) + j * 7, r = follow ? .5 : 1; if (u > .8) continue;
        const x = fx + half * (-.7 + 1.4 * fract(n * .618)), y = aim + V * (.45 + .3 * fract(n * .377)), c = coats[n % 4]; halo(c, x, y, -2.5, r * (.8 + u * 2), (.8 - u) * .8);
        for (let m = 0; m < 14; m++) halo(c, x + cos(m / 7 * PI) * u * 1.1 * r, y + sin(m / 7 * PI) * u * 1.1 * r - u * u * .4 * r, -2.4, .17 * r, 1.6 - u * 2);
      }
    } else {
      const px = cx + 2.35 * q, pz = cz - .7, slots = [0, 0, 0, 0, 0, 0, 0], up = f.tents, burn = up > .4 && light < .85;
      for (let j = 0, n = min(24, round(f.rails)); j < n; j++) box(j % 2 ? 0x93a5b8 : RAIL, px, .03 + floor(j / 4) * .055, pz - .2 + (j % 4) * .11, .8, .045, .07);
      if (up > .05) for (const [x, z, on] of [[-1.85, -.55, 0], [-.95, -.95, 1], [.98, -.9, 0]]) { cone(on ? 0xf0d9a4 : 0xdccba2, cx + x * q, .4 * up * q, cz + z, 1.05 * q * up, .82 * q * up, 1.05 * q * up, 0, PI / 4); glow(on ? 0xffb95c : 0x33262e, cx + x * q, .15 * up * q, cz + z + .3 * q * up, .16 * q * up, .3 * q * up, .1, 0, 0, -.5); if (on) halo(0xff9d42, cx + x * q, .3, cz + z + .5, 1.3, .4); }
      if (burn) {
        for (const r of [.5, -.5, 1.6]) pole(0x5a3a26, cx, .05, cz + .1, .07, .42, .07, PI / 2, r);
        for (const [c, t, r] of [[0xff6a22, .4, .24], [0xffa733, .3, .17], [0xfff0a0, .19, .1]]) put('bead', c, cx + sin(time * 7 + t * 9) * .015, t * .48, cz + .1, r, t * (1 + sin(time * 11 + t * 30) * .14), r);
        halo(0xff7a2c, cx, .82, cz + .3, 2.9 + sin(time * 12) * .08, .4 * up, 1.6); for (let j = 0; j < 5; j++) { const u = fract(time * .5 + j / 5); bead(0xffc56a, cx + sin(j * 4 + time * 2) * .1, .3 + u * .8, cz + .1, .03 * (1 - u)); }
        fire.position.set(cx, .85, cz + 1); fire.intensity = (2.6 + sin(time * 12) * .3) * up;
      }
      f.crews.forEach((c, i) => {
        const b = c.beat, hurt = s.crews[i].hurt, goes = b ? b.kind !== 'camp' : c.goes !== 'camp', at_ = b ? b.site : c.site, wk = at_ >= 0 && f.works[at_], hx = cx + HOME[i] * q, hz = cz + (i % 3 ? .15 : .35);
        let x = hx, y = 0, z = hz, pose = hurt ? 'hurt' : goes ? 'stand' : 'sit', dir = goes && !b ? 1 : i % 2 ? 1 : -1, size = C, gx = px - .95 * q, gy = 0, gz = pz + .1;
        if (i > 1 && !goes) dir = -1;
        if (wk) {
          const [a, e] = parts[at_], slot = goes ? slots[at_]++ : 0; gx = a + (e - a) * clamp(wk.done / wk.need, 0, 1) - (.32 + slot * .85) * q; gz = .8 + slot * .1; gy = .02;
          if (wk.kind === 'bridge') { gx = max(gx, a - (.35 + slot * .85) * q); gy = .12; gz = .3; }
          if (wk.kind === 'tunnel') { gy = .06; gz = .42; if (!wk.done || b?.job === 'shore') gx = a - (.42 + slot * .85) * q; }
        }
        if (b && c.out > 0) {
          const back = sec > plan.dawn.from;
          if (b.kind === 'haul' && !back) { const roll = min(1, c.k / .8), from = max(-7.2, cx - 4.6); x = c.k > 0 ? from + (gx - from) * ease(roll) : hx + (from - hx) * c.out; z = c.k > 0 ? gz : hz + (gz - hz) * c.out; pose = c.busy && roll < 1 ? 'push' : c.walking ? 'walk' : 'stand'; dir = c.walking && !c.k ? -1 : 1; if (c.k > 0 && roll < 1) cart(x + .62 * q, gz, C, x); }
          else { x = hx + (gx - hx) * c.out; y = gy * c.out; z = hz + (gz - hz) * c.out; pose = c.walking ? 'walk' : b.kind === 'hurt' && c.k > .35 ? 'hurt' : c.busy && b.kind !== 'idle' ? 'work' : 'stand'; dir = c.walking && (gx < hx) !== back ? -1 : 1; }
        }
        // The stretch each crew agreed to carries a pennant in their colour.
        if (!plan && !run && goes && !hurt) { const tx = wk ? gx + .32 * q : px, t = (pick === i ? 1.25 + sin(time * 4) * .04 : .95) * q, y0 = wk ? gy : .1, z0 = wk ? .62 : pz; pole(0xf3ead0, tx, y0 + t / 2, z0, .035, t, .035); box(coats[i], tx + .19 * q, y0 + t - .1, z0, .36 * q, .2 * q, .015, sin(time * 5 + i) * .06); if (pick === i) halo(coats[i], tx + .15, y0 + t - .1, z0 + .1, 1, .6); }
        if (up < .5 && c.out <= 0) return; // aboard while the train rolls
        if (pick === i) for (let j = 0; j < 14; j++) bead(0xfff3c4, x + cos(j / 7 * PI + time * .6) * .5 * q, y + .03, z + sin(j / 7 * PI + time * .6) * .36 * q, .05);
        crew(i, x, y, z, size, pose, time + i * .37, dir);
        if (pose === 'work') { for (let j = 0; j < 8; j++) { const u = fract(time * 2.2 + j / 8); bead(0xffdc80, x + (.4 + (j - 3.5) * .09 * u) * q, y + .08 + u * (1 - u) * 1.6, z + .15, .05 * (1 - u)); } halo(0xffb84f, x + .2, y + .62, z + .3, 1.3, .35); }
      });
      if (plan) for (const b of plan.beats) floatUp(b, sec, plan, parts, px, pz, cx, cz, q);
    }

    // Weather in front of and behind the crews.
    if (sky === 'rain' || storm) for (let i = 0; i < (storm ? 420 : 240); i++) { const u = fract(time * (storm ? 2.1 : 1.4) + i * .618), x = fract(i * .7548) * 16 - 8, z = fract(i * .5698) * 9 - 3; glow(storm ? 0x7d9cc8 : 0x6d93c0, x - u * (storm ? 1.3 : .3), 5 + tall * 2.5 - u * (5.2 + tall * 2.5), z, .011, .34, .011, storm ? -.25 : -.06); }
    if (frost) for (let i = 0; i < 170; i++) { const u = fract(time * (.05 + fract(i * .37) * .05) + i * .618); bead(0xffffff, fract(i * .7548) * 16 - 8 + sin(time * .6 + i) * .2, 4.6 + tall * 2.5 - u * (4.6 + tall * 2.5), fract(i * .5698) * 9 - 3, .03 + fract(i * .23) * .03); }
    if (bolt) { const x = -4 + 8 * fract(floor(time * .31) * .618); [[0, 3.4, .25], [-.2, 2.8, -.5], [-.05, 2.2, .3], [-.3, 1.6, -.35]].forEach(([d, y, r]) => { glow(0xffffff, x + d, y, -5.6, .05, .72, .02, r); halo(0xaaccff, x + d, y, -5.5, 1.6, bolt); }); }
    flush(live); renderer.render(scene, camera);
  };

  // "+3" where the work happened, a star when a stretch is built, and the word given.
  function floatUp(b, t, plan, parts, px, pz, cx, cz, q) {
    const long = b.to - b.from, at_ = b.from + long * (b.kind === 'work' || b.kind === 'haul' || b.kind === 'brace' ? .55 : b.kind === 'hurt' || b.kind === 'idle' ? .3 : 0), u = (t - at_) / 1.05;
    if (u <= 0 || u >= 1 || b.kind === 'camp') return;
    const a = min(1, u * 8) * min(1, (1 - u) * 3), rise = (1 - (1 - u) ** 2) * .45, on = b.site >= 0, [p, e] = on ? parts[b.site] : [px, px], x = on ? p + (e - p) * b.after / plan.begin.works[b.site].need : px, y = (on ? 1.15 : .75) * q + rise, z = on ? .7 : pz, size = .42 * q, c = coats[b.crew];
    if (b.kind === 'work' || b.kind === 'haul') word('+' + b.out, x, y, z, size, c, a);
    else if (b.kind === 'brace') word('✓', x, y, z, size, c, a);
    else if (b.kind === 'idle') word('+0', x, y, z, size * .9, '#c3cad8', a);
    else if (b.kind === 'hurt') { word('!', x, y, z, size * 1.3, '#ff6a5a', a); halo(0xff3a2a, x, .4, z, 1.6, a * .7); }
    else if (b.kind === 'built') { const m = (p + e) / 2; word('★', m, y + .45, z, size * 1.6, '#ffe08a', a); halo(0xffc04a, m, y + .45, z, 1.9, a * .7); for (let j = 0; j < 12; j++) bead(0xffe9a8, m + cos(j / 6 * PI) * (.3 + u * .8), y + .45 + sin(j / 6 * PI) * (.25 + u * .6), z, .05 * a); }
    else word(b.kind === 'kept' ? '♥' : '💔', cx + HOME[b.crew] * q, .95 * q + rise, cz + .4, size * 1.1, '#ff9db0', a);
  }
}

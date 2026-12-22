import * as T from '../kitchen/vendor/r187/three.module.js';
import { seeded } from '../kit/seed.js';
import { done, site } from './sim.js';

// The valley at night, all of it made here: instanced boxes, poles and beads.
// Everything is restamped each frame from the game state, so the picture can
// never disagree with the rules.
const { sin, cos, PI, min, max, floor } = Math;
export const coats = ['#ffb14a', '#6fd3ff', '#ff7d6b', '#b9e36a'];
const SPAN = 11, X0 = -SPAN / 2;
const shapes = {
  box: new T.BoxGeometry(1, 1, 1), pole: new T.CylinderGeometry(.5, .5, 1, 10), rock: new T.DodecahedronGeometry(.5),
  cone: new T.ConeGeometry(.5, 1, 7), glow: new T.BoxGeometry(1, 1, 1), bead: new T.IcosahedronGeometry(.5, 1),
};
const looks = {
  moon: { sky: 0x0d1a3a, ground: 0x2a5a63, far: 0x24406a, hemi: [0xb4d0ff, 0x24384a, 2.1], key: [0xcfe0ff, 2.5] },
  ember: { sky: 0x1e1228, ground: 0x4a4038, far: 0x3a2638, hemi: [0xffd0a8, 0x33222c, 1.9], key: [0xffdcae, 2.4] },
};

export function layout(s) {
  const total = s.works.reduce((sum, w) => sum + w.need, 0);
  let x = X0;
  return s.works.map(w => { const a = x; x += w.need / total * SPAN; return [a, x]; });
}

export function valley(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
  const scene = new T.Scene(), camera = new T.OrthographicCamera(-6, 6, 4, -4, .1, 80);
  const hemi = new T.HemisphereLight(0xffffff, 0x000000, 1), key = new T.DirectionalLight(0xffffff, 1);
  key.position.set(-3, 7, 5);
  scene.add(hemi, key);
  const lit = new T.MeshStandardMaterial({ flatShading: true, roughness: 1 }), unlit = new T.MeshBasicMaterial();
  const batch = {};
  for (const [kind, geo] of Object.entries(shapes)) {
    const mesh = new T.InstancedMesh(geo, kind === 'glow' || kind === 'bead' ? unlit : lit, 2600);
    mesh.frustumCulled = false; mesh.instanceMatrix.setUsage(T.DynamicDrawUsage); mesh.count = 0;
    scene.add(mesh); batch[kind] = mesh;
  }
  const stamp = new T.Object3D(), tint = new T.Color();
  let G = [0, 0, 0, 1]; // a group's origin and scale, for the train and the gangs
  function put(kind, c, x, y, z, w, h = w, d = w, rz = 0, ry = 0, rx = 0) {
    const mesh = batch[kind];
    if (mesh.count >= 2600) return;
    const k = G[3];
    stamp.position.set(G[0] + x * k, G[1] + y * k, G[2] + z * k); stamp.rotation.set(rx, ry, rz); stamp.scale.set(w * k, h * k, d * k); stamp.updateMatrix();
    mesh.setMatrixAt(mesh.count, stamp.matrix); mesh.setColorAt(mesh.count++, tint.set(c));
  }
  const box = (...a) => put('box', ...a), pole = (...a) => put('pole', ...a), rock = (...a) => put('rock', ...a);
  const cone = (...a) => put('cone', ...a), glow = (...a) => put('glow', ...a), bead = (...a) => put('bead', ...a);

  function train(x, t, moving) {
    const y = .34, bob = moving ? sin(t * 22) * .012 : 0;
    box(0x2b2f3a, x, y + bob, 0, .62, .1, .34);
    pole(0x1f6a5c, x + .06, y + .2 + bob, 0, .26, .5, .26, PI / 2);
    box(0xb8433c, x - .2, y + .26 + bob, 0, .2, .36, .32);
    pole(0x20222b, x + .24, y + .42 + bob, 0, .08, .2, .08);
    glow(0xfff1b8, x + .33, y + .2 + bob, 0, .05, .1, .1);
    bead(0xfff6cf, x + .5, y + .16, 0, .09);
    for (const dx of [-.2, .02, .22]) for (const dz of [-.16, .16]) pole(0x15171d, x + dx, y - .06, dz, .14, .04, .14, 0, 0, PI / 2);
    for (const [k, c] of [[1, 0x7a5a3c], [2, 0x4a6b8a]]) {
      const cx = x - .28 - k * .52;
      box(c, cx, y + .12 + bob, 0, .44, .26, .32); box(0x23252d, cx, y - .02, 0, .46, .05, .3);
      glow(0xffd98a, cx, y + .14 + bob, .165, .1, .08, .01);
      for (const dx of [-.14, .14]) for (const dz of [-.16, .16]) pole(0x15171d, cx + dx, y - .06, dz, .12, .04, .12, 0, 0, PI / 2);
    }
    for (let i = 0; i < 5; i++) {
      const u = (t * (moving ? 1.6 : .45) + i / 5) % 1;
      bead(0xd9e2ee, x + .24 - u * (moving ? .9 : .12), y + .55 + u * .7, sin(i * 9 + t) * .05, .07 + u * .16);
    }
  }
  function gang(i, x, z, t, busy, chosen) {
    for (let k = 0; k < 3; k++) {
      const px = x + (k - 1) * .17, pz = z + (k % 2) * .12, swing = busy ? sin(t * 6 + k * 2 + i) * .5 : 0;
      pole(coats[i], px, .28, pz, .09, .2, .09);
      bead(0xf1c9a5, px, .43, pz, .09);
      if (busy) box(0x8a6b4a, px + .08, .34 + swing * .03, pz, .03, .2, .03, swing);
    }
    bead(0xffe08a, x + .3, .36 + sin(t * 3 + i) * .01, z + .08, .07);
    if (chosen) for (let k = 0; k < 10; k++) bead(0xfff3c4, x + cos(k / 10 * 2 * PI + t) * .42, .16, z + sin(k / 10 * 2 * PI + t) * .3, .035);
  }

  return function draw(s, { time = 0, look = 'moon', replies = [], pick = -1, pass = null, run = null, ride = false, flash = 0 } = {}) {
    const L = looks[look] || looks.moon, parts = layout(s), sky = s.sky[min(s.night, s.nights - 1)];
    const w = canvas.clientWidth || 360, h = canvas.clientHeight || 240, dpr = min(2, globalThis.devicePixelRatio || 1);
    if (canvas.width !== floor(w * dpr) || canvas.height !== floor(h * dpr)) renderer.setSize(w * dpr, h * dpr, false);
    for (const mesh of Object.values(batch)) mesh.count = 0;
    const storm = sky === 'storm' && !run, bolt = storm && (time * .37 % 1) < .035 ? 1 : 0;
    scene.background = tint.set(L.sky).clone().lerp(new T.Color(0xcfe0ff), bolt * .5 + flash * .25);
    hemi.color.set(L.hemi[0]); hemi.groundColor.set(L.hemi[1]); hemi.intensity = L.hemi[2] + bolt * 2;
    key.color.set(L.key[0]); key.intensity = L.key[1];

    // Ground, far hills, stars and moon.
    const frost = sky === 'frost' && !run;
    box(frost ? 0x4f6a78 : L.ground, 0, -.1, 0, 16, .2, 9);
    const rnd = seeded('valley' + s.setup.level);
    for (let i = 0; i < 16; i++) rock(L.far, -7.5 + i + rnd(), .2, -3.4 - rnd(), 1.6 + rnd() * 1.4, 1.2 + rnd() * 1.6, 1.4);
    for (let i = 0; i < 26; i++) { const x = rnd() * 14 - 7, z = rnd() > .5 ? 1.5 + rnd() * 2.3 : -1.4 - rnd() * 1.6; cone(0x2c6a58, x, .45, z, .42, .9 + rnd() * .5, .42); }
    for (let i = 0; i < 40; i++) bead(0xdfe9ff, rnd() * 15 - 7.5, 2.6 + rnd() * 3, -6, .03 + rnd() * .04 * (.6 + .4 * sin(time * 2 + i)));
    bead(look === 'ember' ? 0xffd9a0 : 0xf4f7ff, 4.2, 4.6, -6, .8);

    // The line, stretch by stretch.
    const progress = s.works.map((wk, i) => {
      const gain = pass ? (pass.next.works[i].done - wk.done) * pass.u : 0;
      return min(1, (wk.done + gain) / wk.need);
    });
    parts.forEach(([a, b], i) => {
      const wk = s.works[i], f = progress[i], len = b - a, mid = (a + b) / 2, built = a + len * f;
      if (pass && pass.next.works[i].done > wk.done) {
        for (let j = 0; j < 5; j++) {
          const u = (pass.u * 3 + j / 5) % 1;
          bead(0xffd87a, built + sin(j * 5) * u * .42, .3 + u * (1 - u) * 2, .45, .08 * (1 - u));
        }
      }
      if (wk.kind === 'plain') {
        box(0x5a4c40, mid, .03, 0, len, .08, .95);
        if (f > 0) { box(0x8d867e, a + len * f / 2, .08, 0, len * f, .06, .8); }
        for (let x = a + .08; x < built - .02; x += .22) box(0x5a3d2a, x, .13, 0, .08, .04, .7);
        if (f > 0) for (const z of [-.2, .2]) box(0xc9d3dd, a + len * f / 2, .15, z, len * f, .04, .05);
        for (let x = built + .2; x < b; x += .4) pole(0xd8c9a0, x, .16, .3, .025, .22, .025);
      } else if (wk.kind === 'bridge') {
        box(0x1c5d86, mid, -.02, 0, len * .82, .1, 9); box(0x3f8fb8, mid, .035, .4 + sin(time) * .2, len * .5, .012, .5);
        const piers = 3;
        for (let k = 0; k < piers; k++) if (f > k / piers * .8) pole(0xa39d98, a + len * (k + .5) / piers, .08, 0, .3, .4, .3);
        if (f > 0) { box(0x8a5a3c, a + len * f / 2, .26, 0, len * f, .07, .8); for (const z of [-.2, .2]) box(0xc9d3dd, a + len * f / 2, .31, z, len * f, .04, .05); }
        if (f >= 1) for (let x = a + .1; x < b; x += .3) { box(0xa56f4a, x, .5, -.4, .05, .42, .05, .5); box(0xa56f4a, x, .5, .4, .05, .42, .05, -.5); }
        if (s.lamps) for (const x of [a + .1, b - .1]) { pole(0x33363f, x, .45, .3, .03, .5, .03); bead(0xffe08a, x, .72, .3, .1); }
      } else {
        rock(0x66708a, mid, .7, -.3, len * 1.15, 2.3, 2.6); rock(0x545d76, mid + len * .18, .5, .6, len * .8, 1.4, 1.4);
        box(0x0a0c12, a + .02, .36, .05, .1, .7, .8);
        if (wk.shored) { for (const z of [-.2, .3]) box(0x8a5a3c, a - .02, .3, z, .06, .56, .06); box(0x8a5a3c, a - .02, .58, .05, .06, .06, .6); }
        else bead(sin(time * 5) > 0 ? 0xff5648 : 0x5a1c18, a - .05, .72, .05, .1);
        for (let k = 0; k < 6; k++) if (f > (k + .5) / 6) bead(0xffd98a, a + len * (k + .5) / 6, 1.42 - Math.abs(k - 2.5) * .08, -.2, .07);
        if (f >= 1) { box(0x0a0c12, b - .02, .3, .05, .08, .5, .5); box(0x77706a, mid, .08, 0, len, .05, .5); }
      }
    });
    // Station, terminus signal, camp.
    box(0x7a4b3a, X0 - .55, .3, -.6, .8, .5, .5); cone(0x3b2a33, X0 - .55, .7, -.6, 1.2, .34, .8, 0, PI / 4);
    glow(0xffd98a, X0 - .55, .3, -.34, .16, .2, .01); box(0x77706a, X0 - .5, .08, 0, 1, .05, .5);
    for (const z of [-.2, .2]) box(0xc9d3dd, X0 - .5, .15, z, 1, .04, .05);
    pole(0x33363f, -X0 + .25, .5, .4, .04, .9, .04); bead(s.works.every(done) ? 0x6dff9a : 0xff5648, -X0 + .25, .98, .4, .13);
    const cx = -3.6, cz = 2.5;
    for (const [dx, dz] of [[-.5, 0], [.05, -.25], [.55, .1]]) cone(0xe6d8ae, cx + dx, .3, cz + dz, .75, .62, .75, 0, PI / 4);
    bead(0xff9b4a, cx, .16 + sin(time * 9) * .01, cz + .6, .2 + sin(time * 13) * .03); bead(0xffd24a, cx, .28, cz + .6, .11);

    // A crew that said no stays at camp or braces the tunnel instead.
    s.crews.forEach((c, i) => {
      const job = replies[i]?.action || 'camp', w = job === 'camp' || job === 'haul' ? -1 : site(s, job === 'tunnel' && site(s, 'tunnel') < 0 ? 'shore' : job);
      let x = cx - .7 + i * .45, z = cz - .5 + (i % 2) * .5, busy = false;
      if (c.hurt) { x = cx + 1.2; z = cz + .2 + i * .1; }
      else if (job === 'haul') { const u = (sin(time * .7 + i) + 1) / 2; x = X0 + u * 1.6; z = .55; busy = true; box(0x7a5a3c, x - .35, .2, z, .34, .16, .24); }
      else if (w >= 0) {
        const [a, b] = parts[w], wk = s.works[w];
        x = min(b - .1, a + (b - a) * progress[w] + .12); z = (i % 2 ? -.5 : .5) * (1 + (i > 1 ? .5 : 0)); busy = true;
        if (wk.kind === 'tunnel') { x = a - .3 - (i > 1 ? .3 : 0); }
      }
      if (!run) { G = [x, 0, z, 1.7]; gang(i, 0, 0, time, busy, pick === i); G = [0, 0, 0, 1]; }
    });

    // Weather.
    if (!run && (sky === 'rain' || sky === 'storm')) for (let i = 0; i < (storm ? 220 : 120); i++) {
      const u = (time * (storm ? 2.6 : 1.7) + i * .618) % 1;
      glow(0x9cc6ff, (i * 2.399 % 1) * 14 - 7 + u * (storm ? -1.2 : -.3), 5 - u * 5.2, (i * 7.13 % 1) * 6 - 2.5, .012, .32, .012, storm ? -.25 : -.06);
    }
    if (frost) for (let i = 0; i < 70; i++) {
      const u = (time * .16 + i * .618) % 1;
      bead(0xffffff, (i * 2.399 % 1) * 14 - 7 + sin(time + i) * .2, 4.5 - u * 4.6, (i * 7.13 % 1) * 6 - 2.5, .05);
    }

    // The train waits at the station, or runs as far as the line allows.
    let tx = X0 - .35;
    if (run) {
      let reach = X0;
      for (const [i, [a, b]] of parts.entries()) { const wk = s.works[i]; if (done(wk)) reach = b; else { reach = a + (wk.kind === 'plain' ? (b - a) * wk.done / wk.need : 0); break; } }
      const goal = (run.won ? -X0 + 2.5 : reach - .5), ease = run.u * run.u * (3 - 2 * run.u);
      tx = X0 - .35 + (goal - X0 + .35) * ease;
      G = [tx, -.2, 0, 1.6]; train(0, time, run.u > 0 && run.u < 1); G = [0, 0, 0, 1];
    } else { G = [tx, -.2, 0, 1.6]; train(0, time, false); G = [0, 0, 0, 1]; }
    const zoom = ride && run ? 2.1 : 1, fx = ride && run ? max(X0 + 2, min(-X0 - 2, tx + 1)) : -.3;
    const aspect = w / h, half = 6 / zoom;
    camera.left = -half; camera.right = half; camera.top = half / aspect; camera.bottom = -half / aspect;
    camera.position.set(fx, ride && run ? 4.5 : 7, 12); camera.lookAt(fx, ride && run ? .6 : .2, .4); camera.updateProjectionMatrix();
    for (const mesh of Object.values(batch)) { mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; }
    renderer.render(scene, camera);
  };
}

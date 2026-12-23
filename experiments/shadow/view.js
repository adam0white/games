// The room as a small toy stage: a child, lamp light, and a shadow lying on
// the floor with her own eyes. Every model is made here in code.
import * as T from '../kitchen/vendor/r187/three.module.js';
import { follow } from '../kit/feel.js';
import { lit } from './sim.js';
import { LOOKS, PIECE } from './looks.js';

const C = {
  ...PIECE, hole: 0x0b0820, skin: 0xffcfa8, hair: 0x5b2e1f, eye: 0xffffff, ink: 0x8a7fb8,
};
const mat = (color, extra = {}) => new T.MeshStandardMaterial({ color, flatShading: true, roughness: .9, ...extra });
const glowMat = (color, opacity = 1) => new T.MeshBasicMaterial({ color, transparent: opacity < 1, opacity });
const box = (w, h, d, m) => new T.Mesh(new T.BoxGeometry(w, h, d), m);
const disc = (r, m, seg = 24) => { const d = new T.Mesh(new T.CircleGeometry(r, seg), m); d.rotation.x = -Math.PI / 2; return d; };

// The renderer can be handed in, so the models and the motion can be run in Node.
export function stage(canvas, renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true })) {
  renderer.setPixelRatio(Math.min(2, globalThis.devicePixelRatio || 1));
  const scene = new T.Scene(), camera = new T.OrthographicCamera(-4, 4, 4, -4, .1, 60);
  scene.add(new T.HemisphereLight(0xcfd6ff, 0x3a2a6a, 1.5));
  const moon = new T.DirectionalLight(0xbfd0ff, 1.6); moon.position.set(-3, 8, 5); scene.add(moon);
  let room, root, parts, state, shown = { k: null, s: null }, time = 0, still = false, hat = 'none', shake = 0, hop = 0, bump = 0, away = [0, 0], opened = 0, page = -1, held = false;

  function fit() {
    const w = canvas.clientWidth || 360, h = canvas.clientHeight || 360;
    renderer.setSize(w, h, false);
    if (!room) return;
    // Show the whole board from a steep angle; leave room for walls and the child's head.
    const bw = room.w + .5, bh = room.h * .72 + 1.7, aspect = w / h;
    const half = Math.max(bw / 2, bh / 2 * aspect);
    camera.left = -half; camera.right = half; camera.top = half / aspect; camera.bottom = -half / aspect;
    camera.position.set(0, 12, 11.5); camera.lookAt(0, .35, .1);
    camera.updateProjectionMatrix();
  }
  const px = i => i % room.w - (room.w - 1) / 2, pz = i => (i / room.w | 0) - (room.h - 1) / 2;

  function kidModel() {
    const g = new T.Group();
    const body = new T.Mesh(new T.CylinderGeometry(.2, .26, .42, 10), mat(C.kid)); body.position.y = .42;
    const head = new T.Mesh(new T.SphereGeometry(.21, 14, 10), mat(C.skin)); head.position.y = .82;
    const hair = new T.Mesh(new T.SphereGeometry(.225, 14, 8, 0, Math.PI * 2, 0, Math.PI * .55), mat(C.hair)); hair.position.y = .84; hair.rotation.x = -.55;
    const legL = box(.1, .22, .12, mat(0x2a8f9a)); legL.position.set(-.09, .11, 0);
    const legR = legL.clone(); legR.position.x = .09;
    const eyeL = new T.Mesh(new T.SphereGeometry(.03, 6, 6), glowMat(0x2a1a12)); eyeL.position.set(-.07, .83, .19);
    const eyeR = eyeL.clone(); eyeR.position.x = .07;
    g.add(body, head, hair, legL, legR, eyeL, eyeR);
    return g;
  }
  function shadeModel() {
    const g = new T.Group(), dark = glowMat(C.shade, .93);
    const edge = glowMat(C.rim, .95);
    const rimB = disc(.35, edge); rimB.scale.set(1, 1, 1.22); rimB.position.set(0, -.004, .12);
    const rimH = disc(.245, edge); rimH.position.set(0, -.003, -.3);
    g.add(rimB, rimH);
    const body = disc(.3, dark); body.scale.set(1, 1, 1.25); body.position.set(0, 0, .12);
    const head = disc(.2, dark); head.position.set(0, .002, -.3);
    const eyeL = disc(.05, glowMat(C.eye), 10); eyeL.position.set(-.08, .006, -.32);
    const eyeR = eyeL.clone(); eyeR.position.x = .08;
    const armL = disc(.09, dark, 10); armL.position.set(-.33, .001, .05);
    const armR = armL.clone(); armR.position.x = .33;
    const hats = {
      cap: (() => { const c = disc(.17, glowMat(0xff6b6b), 12); c.scale.set(1, 1, .55); c.position.set(0, .008, -.46); return c; })(),
      crown: (() => { const c = new T.Mesh(new T.CircleGeometry(.17, 5), glowMat(0xffd447)); c.rotation.x = -Math.PI / 2; c.scale.set(1, .6, 1); c.position.set(0, .008, -.5); return c; })(),
      bow: (() => { const c = new T.Group(); for (const s of [-1, 1]) { const t = new T.Mesh(new T.CircleGeometry(.1, 3), glowMat(0xff7ad9)); t.rotation.x = -Math.PI / 2; t.rotation.z = s * Math.PI / 2; t.position.set(s * .08, .008, -.5); c.add(t); } return c; })(),
      star: (() => { const c = new T.Mesh(new T.CircleGeometry(.12, 5), glowMat(0x9ff7ff)); c.rotation.x = -Math.PI / 2; c.position.set(0, .008, -.52); return c; })(),
    };
    for (const h of Object.values(hats)) { h.visible = false; g.add(h); }
    g.add(body, head, eyeL, eyeR, armL, armR);
    g.userData = { eyes: [eyeL, eyeR], hats, body };
    return g;
  }
  function wishModel(second) {
    const g = new T.Group(), m = glowMat(second ? C.gem : C.moth);
    if (!second) { const body = new T.Mesh(new T.CylinderGeometry(.035, .035, .26, 6), glowMat(0x6b4a1e)); g.add(body); }
    if (second) { const s = new T.Mesh(new T.OctahedronGeometry(.16), m); g.add(s); }
    else for (const s of [-1, 1]) { const wing = new T.Mesh(new T.CircleGeometry(.16, 3), new T.MeshBasicMaterial({ color: C.moth, side: T.DoubleSide })); wing.position.x = s * .1; wing.rotation.y = s * .5; g.userData[s] = wing; g.add(wing); }
    const halo = disc(.3, glowMat(second ? C.gem : C.moth, .22)); halo.position.y = -.43; g.add(halo);
    g.position.y = .45;
    return g;
  }

  // A sheet of the diary. It floats low, so it stays on its own square, and it is drawn last, over doors and blocks, so nothing can hide it.
  function paperModel() {
    const g = new T.Group(), sheet = new T.Group();
    const over = (m, n) => { m.material.depthTest = false; m.material.transparent = true; m.renderOrder = n; return m; };
    const flat = (w, h, color, n) => over(new T.Mesh(new T.PlaneGeometry(w, h), glowMat(color)), n);
    sheet.add(flat(.42, .5, 0x2a1650, 20), flat(.36, .44, C.paper, 21));
    for (const [n, w] of [.24, .24, .15].entries()) { const line = flat(w, .035, C.ink, 22); line.position.set((w - .24) / 2, .11 - n * .1, 0); sheet.add(line); }
    sheet.rotation.x = -.76; g.add(sheet);      // it faces the camera
    g.userData.sheet = sheet; return g;
  }

  // look: which colour set of looks.js. page: the square where a paper lies, or -1.
  function load(next, { look = 0, page: paper = -1 } = {}) {
    room = next; state = null; page = paper;
    const { floor, wall } = LOOKS[look] || LOOKS[0];
    shown = { k: null, s: null };
    if (root) { scene.remove(root); root.traverse(o => { o.geometry?.dispose(); }); }
    root = new T.Group(); scene.add(root);
    parts = { glow: [], gates: [], switches: {}, wishes: [], mirrors: [], tall: [], doors: {} };
    // A standing thing hides the square behind it, so it can fade.
    const seeThrough = (i, ...meshes) => { for (const m of meshes) m.material.transparent = true; parts.tall.push({ i, meshes }); };
    for (let i = 0; i < room.g.length; i++) {
      const c = room.g[i], x = px(i), z = pz(i);
      if (c === '#') {
        const hgt = .3 + ((i * 7) % 3) * .08, b = box(.9, hgt, .9, mat(wall[(i * 5 + (i / room.w | 0)) % wall.length]));
        b.position.set(x, hgt / 2, z); root.add(b);
        continue;
      }
      const tile = box(.95, .14, .95, mat((i % room.w + (i / room.w | 0)) % 2 ? floor[0] : floor[1])); tile.position.set(x, -.07, z); root.add(tile);
      if ('*ab123'.includes(c)) {
        const pane = disc(.47, glowMat(c === '*' ? C.glow : /[ab]/.test(c) ? C.lamp : C.beam, .8), 4);
        pane.rotation.z = Math.PI / 4; pane.scale.set(1.36, 1.36, 1); pane.position.set(x, .012, z); root.add(pane);
        const rim = disc(.12, glowMat(0xffffff, .5), 8); rim.position.set(x, .014, z); root.add(rim);
        parts.glow.push({ i, pane, rim });
        if ('ab'.includes(c)) {      // a small bulb: this light belongs to a switch
          const back = disc(.17, glowMat(0x4a2600), 16), bulb = disc(.12, glowMat(0xfff7d6), 16), foot = box(.1, .004, .1, glowMat(0x4a2600));
          back.position.set(x, .016, z); bulb.position.set(x, .018, z); foot.position.set(x, .018, z + .19); root.add(back, bulb, foot);
        }
      }
      if (c === 'D') {
        const slab = box(.66, .62, .08, mat(C.slab, { emissive: 0x8a4a00 })); slab.position.set(x, .31, z - .42); root.add(slab);
        const frame = box(.82, .72, .05, mat(C.door)); frame.position.set(x, .36, z - .46); root.add(frame);
        const knob = new T.Mesh(new T.SphereGeometry(.05, 8, 6), glowMat(0xfff7d6)); knob.position.set(x + .2, .3, z - .36); root.add(knob);
        parts.doors.kid = { slab, knob, x }; seeThrough(i, slab, frame, knob);
        const mark = disc(.38, glowMat(0xffe9a0, .75)); mark.position.set(x, .012, z); root.add(mark);
        const inner = disc(.24, glowMat(0xfff7d6, .9)); inner.position.set(x, .014, z); root.add(inner);
      }
      if (c === 'd') {
        const ring = disc(.42, glowMat(C.ring, .9)); ring.position.set(x, .011, z); root.add(ring);
        const hole = disc(.33, glowMat(C.hole)); hole.position.set(x, .013, z); root.add(hole);
        parts.doors.hers = ring; const eyes = disc(.05, glowMat(C.ring), 8); eyes.position.set(x, .015, z - .08); root.add(eyes);
      }
      if (c === 'w' || c === 'v') { const w = wishModel(c === 'v'); w.position.x = x; w.position.z = z; root.add(w); parts.wishes[room.wishes.indexOf(i)] = w; }
      if (c === 'A' || c === 'B') {
        const base = new T.Mesh(new T.CylinderGeometry(.34, .38, .08, 14), mat(0x39406e)); base.position.set(x, .04, z);
        const knob = new T.Mesh(new T.CylinderGeometry(.24, .24, .12, 14), mat(C.button, { emissive: 0x7a2408 })); knob.position.set(x, .12, z);
        root.add(base, knob); parts.switches[c] = knob;
      }
      if (c === 'g') { const bar = box(.9, .62, .16, mat(C.gate, { emissive: 0x0d4f66 })); bar.position.set(x, .31, z); root.add(bar); parts.gates.push(bar); }
      if (c === 'p') { const ring = disc(.4, glowMat(C.gate, .85)); ring.position.set(x, .011, z); const inner = disc(.3, glowMat(C.plate)); inner.position.set(x, .013, z); root.add(ring, inner); }
      if (c === 'm') {
        const glass = new T.Mesh(new T.CircleGeometry(.4, 4), glowMat(C.mirror, .8)); glass.rotation.x = -Math.PI / 2; glass.position.set(x, .012, z); root.add(glass);
        const frame = box(.7, .5, .06, mat(0xb8c8ff, { emissive: 0x334488 })); frame.position.set(x, .25, z - .42); root.add(frame); seeThrough(i, frame);
        parts.mirrors.push(glass);
      }
    }
    if (page >= 0) { parts.paper = paperModel(); parts.paper.position.set(px(page), .22, pz(page)); root.add(parts.paper); }
    parts.kid = kidModel(); parts.shade = shadeModel(); root.add(parts.shade, parts.kid);
    // The square the child stands on: the head reaches into the row above, the ring does not.
    parts.feet = new T.Mesh(new T.RingGeometry(.33, .43, 28), glowMat(0xffffff, .9)); parts.feet.rotation.x = -Math.PI / 2; root.add(parts.feet);
    // Hint's first press lights up to two squares.
    parts.marks = [0, 1].map(() => { const m = new T.Mesh(new T.RingGeometry(.36, .49, 4), glowMat(0xff4df0, .95)); m.rotation.set(-Math.PI / 2, 0, Math.PI / 4); m.position.y = .035; m.visible = false; root.add(m); return m; });
    opened = bump = shake = hop = 0;
    fit();
  }

  // Is there something to see on the square behind a door or a mirror? The child counts: the ring is under the feet.
  function hides(i) {
    const j = i - room.w, c = j < 0 ? '#' : room.g[j];
    return j >= 0 && (j === page && !held || state.s === j || state.k === j || (c === 'w' || c === 'v' ? !(state.done >> room.wishes.indexOf(j) & 1) : !'#.KS'.includes(c)));
  }
  // has: she picked the paper up in this run.
  function show(st, snap, has = false) {
    const fresh = st !== state && !snap;
    state = st; held = has;
    for (const { i, meshes } of parts.tall) { const thin = hides(i); for (const m of meshes) { m.material.opacity = thin ? .3 : 1; m.material.depthWrite = !thin; } }
    if (snap || shown.k === null) { shown = { k: [px(st.k), pz(st.k)], s: [px(st.s), pz(st.s)] }; }
    if (snap) bump = shake = hop = 0;
    if (!fresh) return;
    if (st.last?.act < 4 && !st.last.kidMoved) { bump = .3; away = [[0, -1], [1, 0], [0, 1], [-1, 0]][st.last.act]; }
    if (st.last?.pushed || st.last?.verdict === 'modified') shake = .5;
    if (st.last?.got >= 0) hop = .6;
  }

  function mark(cells) { parts?.marks.forEach((m, n) => { m.visible = n < cells.length; if (m.visible) { m.position.x = px(cells[n]); m.position.z = pz(cells[n]); } }); }

  function frame(dt) {
    if (!room || !state) return;
    time += dt;
    const k = [px(state.k), pz(state.k)], s = [px(state.s), pz(state.s)];
    for (const [key, to] of [['k', k], ['s', s]]) for (const a of [0, 1])
      shown[key][a] = still ? to[a] : follow(shown[key][a], to[a], 14, dt);
    // Won: the door swings open, the child goes through, she sinks into hers.
    opened = state.out === 'won' ? (still ? 1 : follow(opened, 1, 5, dt)) : 0;
    bump = Math.max(0, bump - dt);
    const push = still ? 0 : Math.sin(bump / .3 * Math.PI) * .2;
    const moving = Math.hypot(shown.k[0] - k[0], shown.k[1] - k[1]);
    parts.kid.position.set(shown.k[0] + away[0] * push, still ? 0 : Math.abs(Math.sin(time * 9)) * .1 * Math.min(1, moving * 3), shown.k[1] + away[1] * push - opened * .3);
    parts.kid.scale.setScalar(1 - opened * .35);
    parts.feet.position.set(shown.k[0], .02, shown.k[1]); parts.feet.material.color.setHex(bump > 0 ? 0xff5c7a : 0xffffff); parts.feet.visible = opened < .5;
    const door = parts.doors.kid; door.slab.scale.x = 1 - opened * .85; door.slab.position.x = door.x - opened * .28; door.knob.position.x = door.x + .2 - opened * .42;
    parts.doors.hers.scale.setScalar(1 + opened * .15);
    shake = Math.max(0, shake - dt); hop = Math.max(0, hop - dt);
    const sh = parts.shade;
    sh.position.set(shown.s[0] + (still ? 0 : Math.sin(time * 40) * shake * .12), .03, shown.s[1]);
    const breathe = still ? 1 : 1 + Math.sin(time * 2.2) * .03 + hop * .5, size = breathe * (1 - opened * .6);
    sh.scale.set(size, 1, size);
    const mood = state.bond === 0 ? .25 : state.bond === 1 ? .6 : 1;
    for (const e of sh.userData.eyes) e.scale.set(1, 1, mood * (!still && time % 4 > 3.85 ? .1 : 1));
    for (const [name, h] of Object.entries(sh.userData.hats)) h.visible = name === hat;
    sh.scale.x *= state.mir ? -1 : 1;
    const beamNext = parts.glow.some(({ i }) => /[123]/.test(room.g[i]) && lit(room, i, state.lamps, state.t + 1));
    for (const { i, pane, rim } of parts.glow) {
      const on = lit(room, i, state.lamps, state.t), c = room.g[i];
      const soon = /[123]/.test(c) && lit(room, i, state.lamps, state.t + 1);
      pane.material.opacity = on ? .78 + (still ? 0 : Math.sin(time * 3 + i) * .08) : soon ? .32 : .07;
      // White dot: the beam comes here next. Dark dot: it is here now and goes out next.
      const out = on && /[123]/.test(c) && !beamNext;
      rim.visible = (soon && !on) || out; rim.material.color.setHex(out ? 0x2a1650 : 0xffffff); rim.material.opacity = out ? .9 : .7;
    }
    parts.gates.forEach(g => { const to = state.gate ? -.22 : .31; g.position.y = still ? to : follow(g.position.y, to, 10, dt); });
    for (const [c, knob] of Object.entries(parts.switches)) { const on = state.lamps & (c === 'A' ? 1 : 2); knob.position.y = on ? .12 : .07; knob.material.emissive.setHex(on ? 0x7a2408 : 0x111111); }
    parts.wishes.forEach((w, i) => {
      w.visible = !(state.done >> i & 1);
      w.position.y = .45 + (still ? 0 : Math.sin(time * 2 + i) * .07);
      for (const s of [-1, 1]) if (w.userData[s]) w.userData[s].rotation.y = s * (.5 + (still ? 0 : Math.sin(time * 16) * .5));
      if (!w.userData[1]) w.rotation.y = time;
    });
    // Over the child's head when the child stands on its square.
    if (parts.paper) { parts.paper.visible = !held; parts.paper.position.y = (state.k === page ? 1.3 : .22) + (still ? 0 : Math.sin(time * 1.8) * .04); }
    for (const m of parts.marks) m.scale.setScalar(still ? 1.3 : 1.3 + Math.sin(time * 5) * .08);
    for (const m of parts.mirrors) m.material.opacity = .65 + (still ? 0 : Math.sin(time * 2.5) * .15);
    renderer.render(scene, camera);
  }
  // Where a cell is on the page, for the speech mark above her head.
  function spot(i) {
    const v = new T.Vector3(px(i), .3, pz(i)).project(camera);
    return [(v.x + 1) / 2 * canvas.clientWidth, (1 - v.y) / 2 * canvas.clientHeight];
  }
  function cellAt(x, y) {     // page point to the cell under it, on the floor plane
    const ray = new T.Raycaster();
    ray.setFromCamera(new T.Vector2(x / canvas.clientWidth * 2 - 1, 1 - y / canvas.clientHeight * 2), camera);
    const p = new T.Vector3();
    if (!ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), 0), p)) return -1;
    const cx = Math.round(p.x + (room.w - 1) / 2), cy = Math.round(p.z + (room.h - 1) / 2);
    return cx < 0 || cy < 0 || cx >= room.w || cy >= room.h ? -1 : cy * room.w + cx;
  }
  return { load, show, mark, frame, fit, spot, cellAt, set still(v) { still = v; }, set hat(v) { hat = v; } };
}

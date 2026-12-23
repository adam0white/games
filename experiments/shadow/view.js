// The room as a small stage: a child, lamp light, and the child's own shadow, come loose, with eyes.
// The models are in models.js, the scene behind the menu is in title.js.
//
//   load(room, { look, page })   build a room            show(state, snap, has)   go to a state (snap: without motion)
//   mark(cells)                  what Hint lights up      warn(cells)              squares she will refuse: a rose cross
//   react(name)                  refuse, joy, sulk, own, wave, look: she does it once; oops: the child does
//   title({ bond, hat })         the scene for the menu   place(host)              move the canvas into another element
import * as T from '../kitchen/vendor/r187/three.module.js';
import { follow } from '../kit/feel.js';
import { lit } from './sim.js';
import { LOOKS, PIECE } from './looks.js';
import { Pile, block, mat, glow, disc, mix, picture, softDot, kidModel, shadeModel, tieModel, dustModel, windowModel, furnish, floorTile, backdrop, face, MOODS } from './models.js';
import { titleScene } from './title.js';

const C = { ...PIECE, hole: 0x0b0820, eye: 0xffffff, ink: 0x8a7fb8, no: 0xff5c7a };
const STEP = [[0, -1], [1, 0], [0, 1], [-1, 0]], KID_Z = .17, SHE_Z = .3, NAP = 14;
const ease = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
const erf = x => Math.tanh(1.2 * x);      // near enough for a soft edge
const LAMPS = ['*', 'a', 'b', '1', '2', '3'];

// The renderer can be handed in, so the models and the motion can be run in Node.
export function stage(canvas, renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true })) {
  renderer.setPixelRatio(Math.min(2, globalThis.devicePixelRatio || 1));
  const scene = new T.Scene(), camera = new T.OrthographicCamera(-4, 4, 4, -4, .1, 80), dot = softDot();
  scene.add(new T.HemisphereLight(0xe4e6ff, 0x5a4a9a, 2.1));
  const moon = new T.DirectionalLight(0xdfe6ff, 1.7); moon.position.set(-4, 8, 5); scene.add(moon);
  let room, root, parts, state, menu = null, time = 0, still = false, hat = 'none', page = -1, held = false, pitch = 1, warned = [];
  let kid, she, opened = 0, bump = 0, away = [0, 0], act = { name: '', t: 0, dir: [0, 0] }, oops = 0, mood, aside = 0, cheer = 0;

  function fit() {
    const w = canvas.clientWidth || 360, h = canvas.clientHeight || 360;
    renderer.setSize(w, h, false);
    if (menu) menu.fit(w, h);
    if (!room) return;
    // Look from as high as the room needs to fill the picture. The squares stand near the bottom; the wall takes what is left on top.
    const wide = room.w + .5, top = 1.15, low = .42, aspect = w / h;
    const sin = Math.min(.88, Math.max(.78, (wide / aspect - top - low) / room.h)); pitch = Math.asin(sin);
    const half = Math.max(wide / aspect, room.h * sin + top + low) / 2, spare = half * 2 - room.h * sin - top - low;
    camera.left = -half * aspect; camera.right = half * aspect; camera.top = half; camera.bottom = -half;
    const cz = room.h / 2 - (half - low - spare * .3) / sin;
    camera.position.set(0, 20 * sin, cz + 20 * Math.cos(pitch)); camera.lookAt(0, 0, cz);
    camera.updateProjectionMatrix();
    if (parts.flames) parts.flames.material.size = h / half / 2 * .8 * Math.min(2, globalThis.devicePixelRatio || 1);
    // The window fills the wall that shows.
    const wall = (top + spare * .7) / Math.cos(pitch), size = Math.max(.85, Math.min(2.3, (wall - 1.15) * .5, room.w * .5, room.door < room.w ? 1.15 : 9));
    parts.window.scale.set(size, size * 1.4, size); parts.window.position.y = 1.02 + size * .16;
  }
  const px = i => i % room.w - (room.w - 1) / 2, pz = i => (i / room.w | 0) - (room.h - 1) / 2, at = i => [px(i), pz(i)];

  function wishModel(second) {
    const g = new T.Group(), body = new Pile(), hex = second ? C.gem : C.moth;
    if (second) { g.add(new T.Mesh(new T.OctahedronGeometry(.2), mat(C.gem, { emissive: 0x2f8fa8, flatShading: true }))); }
    else {
      body.add(new T.SphereGeometry(.05, 8, 6), 0x7a5528, 0, 0, 0, { sy: 2.4, smooth: true }); for (const s of [-1, 1]) body.add(block(.012, .13, .012, .002), 0x7a5528, s * .03, .1, 0, { rz: -s * .4 });
      g.add(body.mesh(glow(0xffffff)));
      for (const s of [-1, 1]) {
        const wing = new T.Group(), p = new Pile().add(new T.CircleGeometry(.15, 14), C.moth, s * .15, .06, 0, { sy: .85 }).add(new T.CircleGeometry(.095, 12), mix(C.moth, 0xffa95c, .45), s * .11, -.1, .001).add(new T.CircleGeometry(.04, 10), 0xff9f5c, s * .17, .07, .003);
        wing.add(p.mesh(new T.MeshBasicMaterial({ color: 0xffffff, side: T.DoubleSide }))); g.userData[s] = wing; g.add(wing);
      }
    }
    const halo = new T.Mesh(new T.PlaneGeometry(1.15, 1.15), new T.MeshBasicMaterial({ color: hex, map: dot, transparent: true, opacity: .5, blending: T.AdditiveBlending, depthWrite: false })); halo.rotation.x = -Math.PI / 4; halo.position.z = -.04; halo.renderOrder = 7; g.add(halo);
    const outer = new T.Group(); outer.userData = g.userData; g.rotation.x = second ? 0 : -.7; outer.add(g); return outer;
  }

  // A sheet of the diary. It floats low, so it stays on its own square, and it is drawn last, over doors and blocks, so nothing can hide it.
  function paperModel() {
    const g = new T.Group(), sheet = new T.Group();
    const over = (m, n) => { m.material.depthTest = false; m.material.transparent = true; m.renderOrder = n; return m; };
    const flat = (w, h, color, n) => over(new T.Mesh(new T.PlaneGeometry(w, h), glow(color)), n);
    sheet.add(flat(.42, .5, 0x2a1650, 20), flat(.36, .44, C.paper, 21));
    for (const [n, w] of [.24, .24, .15].entries()) { const line = flat(w, .035, C.ink, 22); line.position.set((w - .24) / 2, .11 - n * .1, 0); sheet.add(line); }
    sheet.rotation.x = -.9; g.add(sheet);      // it faces the camera
    g.userData.sheet = sheet; return g;
  }

  // Light on the floor. All squares of one lamp are one pool with a soft edge, painted once into a picture as big as the room.
  // It lies over the boards and lets them show, so a lit square never looks like a yellow tile.
  function pool(cells, cold, spots = cells) {
    const w = room.w + 1, h = room.h + 1, blur = (u, v, s) => { let f = 0; for (const [x, z] of cells) { const a = u - x, b = v - z; if (Math.abs(a) < 1.6 && Math.abs(b) < 1.6) f += (erf((a + .5) / s) - erf((a - .5) / s)) * (erf((b + .5) / s) - erf((b - .5) / s)) / 4; } return f; };
    const tex = picture(w * NAP, h * NAP, (a, b) => {
      const u = (a - .5) * w, v = (.5 - b) * h, f = ease((blur(u, v, .2) - .22) / .42), core = Math.min(1, blur(u, v, .55) * 1.15), out = blur(u, v, .5) ** 1.6 * .22, by = Math.exp(-Math.min(...spots.map(([x, z]) => Math.hypot(u - x, v - z))) * 1.5), k = f * (.4 + .3 * core + .38 * by) + out * (1 - f);
      return [k, k * (cold ? .7 : .55 + .12 * core * f + .2 * by), k * (cold ? .4 : .1 + .1 * core * f + .38 * by * by), f * (.42 + .3 * core)];
    });
    const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor }));
    m.rotation.x = -Math.PI / 2; m.position.y = .008; m.renderOrder = 2; return m;
  }
  // Where the light comes from: a small lantern in the corner of every second square of the pool.
  function lantern(p, cells) {
    const seen = new Set(), key = ([x, z]) => x + ' ' + z, all = new Map(cells.map(c => [key(c), c])), spots = [];
    for (const c of cells) { if (seen.has(key(c))) continue; const q = [c]; seen.add(key(c)); for (const [x, z] of q) for (const [a, b] of STEP) { const o = all.get(key([x + a, z + b])); if (o && !seen.has(key(o))) { seen.add(key(o)); q.push(o); } } q.forEach((s, n) => { if (n % 3 === 0) spots.push(s); }); }
    for (const [x, z] of spots) p.at(x - .33, 0, z - .33).add(new T.CylinderGeometry(.1, .12, .05, 12), 0x8a5524, 0, .025, 0).add(new T.CylinderGeometry(.055, .075, .13, 10), 0xfff0c0, 0, .11, 0).add(new T.SphereGeometry(.07, 10, 7), 0xffffff, 0, .19, 0, { sy: 1.25, smooth: true });
    p.at(0, 0, 0); return spots;
  }
  // Soft dark where furniture meets the floor, painted the same way.
  function contact() {
    const solid = [...room.g].flatMap((c, i) => (c === '#' ? [at(i)] : [])), w = room.w, h = room.h;
    const gap = (u, v) => { let d = 9; for (const [x, z] of solid) d = Math.min(d, Math.hypot(Math.max(0, Math.abs(u - x) - .4), Math.max(0, Math.abs(v - z) - .4))); return d; };
    const tex = picture(w * NAP, h * NAP, (a, b) => {
      const u = (a - .5) * w, v = (.5 - b) * h, near = Math.exp(-gap(u, v) * 9) * .5, cast = Math.exp(-gap(u - .13, v - .1) * 7) * .34, edge = Math.exp(-(v + h / 2) * 3.2) * .4;
      return [.03, .01, .1, 1 - (1 - near) * (1 - cast) * (1 - edge)];
    });
    const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.y = .006; m.renderOrder = 1; return m;
  }
  const corners = (p, x, z, hex, r = .42, l = .16, t = .035) => { for (const a of [-1, 1]) for (const b of [-1, 1]) p.add(block(l, .004, t, .001), hex, x + a * (r - l / 2), .012, z + b * r).add(block(t, .004, l, .001), hex, x + a * r, .012, z + b * (r - l / 2)); return p; };

  function clear() {
    if (!root) return;
    scene.remove(root); root.traverse(o => { o.geometry?.dispose(); for (const m of [o.material].flat()) if (m) { if (m.map && m.map !== dot) m.map.dispose(); m.dispose(); } });
  }
  // look: which colour set of looks.js. page: the square where a paper lies, or -1.
  function load(next, { look = 0, page: paper = -1 } = {}) {
    clear(); room = next; state = null; page = paper; menu = null; warned = [];
    const n = LOOKS[look] ? look : 0, set = LOOKS[n];
    root = new T.Group(); scene.add(root);
    parts = { lamps: [], dots: [], gates: [], switches: {}, wishes: [], mirrors: [], tall: [], doors: {} };
    // A standing thing hides the square behind it, so it can fade.
    const seeThrough = (i, ...meshes) => { for (const m of meshes) m.material.transparent = true; parts.tall.push({ i, meshes }); };
    const solid = new Pile(), floors = [new Pile(), new Pile()], deco = new Pile(), lamps = Object.fromEntries(LAMPS.map(c => [c, []]));      // deco: flat signs on the floor
    const door = room.door < room.w ? px(room.door) : null, hang = door === null ? -room.w * .06 : door + (door > 0 ? -1 : 1) * 1.3;      // beside a door that stands at the wall
    backdrop(solid, set, n, room.w, room.h, hang); furnish(solid, room, n, set, at);
    for (let i = 0; i < room.g.length; i++) {
      const c = room.g[i], x = px(i), z = pz(i);
      if (c === '#') continue;
      floorTile(floors[(i % room.w + (i / room.w | 0)) % 2 ? 0 : 1], set.tile, x, z, i);
      if (lamps[c]) {
        lamps[c].push([x, z]);
        if (c !== '*') corners(deco, x, z, /[ab]/.test(c) ? 0xb0742a : 0xa9803a);
        if (/[123]/.test(c)) { const d = disc(.1, glow(0xffffff, .7), 14); d.position.set(x, .02, z); d.renderOrder = 3; root.add(d); parts.dots.push({ c, d }); }
        if (/[ab]/.test(c)) {      // a glass lamp in the floor: this light belongs to a switch
          deco.add(new T.CylinderGeometry(.17, .19, .03, 18), 0x6b3d12, x, .015, z);
          const glass = disc(.125, glow(0xfff7d6), 18); glass.position.set(x, .034, z); root.add(glass); parts.dots.push({ c, d: glass, glass: true });
        }
      }
      if (c === 'D') {
        const slab = new T.Mesh(block(.56, .96, .06, .02).translate(.28, 0, 0), mat(C.slab, { emissive: 0x5a3000 })), hinge = new T.Group(), way = new T.Group(); hinge.position.set(-.28, 0, .03); hinge.add(slab); way.position.set(x, 0, z - .34); way.rotation.x = -.22; way.add(hinge); root.add(way);      // it leans back a little, so it looks like a door from above
        const knob = new Pile().add(new T.SphereGeometry(.045, 8, 6), 0xfff7d6, .47, .46, .05, { smooth: true }).add(block(.4, .32, .02, .005), 0xc9822a, .28, .1, .03).add(block(.4, .3, .02, .005), 0xffe6a8, .28, .56, .03).add(block(.03, .3, .025, .004), 0xc9822a, .28, .56, .032).mesh(mat(0xffffff)); hinge.add(knob);
        const frame = new Pile().add(block(.09, 1, .1, .02), C.door, -.335, 0, 0).add(block(.09, 1, .1, .02), C.door, .335, 0, 0).add(block(.84, .1, .14, .03), C.door, 0, .97, 0).mesh(mat(0xffffff)); way.add(frame);
        const glare = new T.Mesh(new T.PlaneGeometry(.58, .97), glow(0xffe9b0)); glare.position.set(0, .485, -.03); way.add(glare);
        parts.doors.kid = { hinge }; seeThrough(i, slab, frame, knob, glare);
        // The mat has the colour of the child: this door is the child's.
        deco.add(block(.74, .014, .5, .004), 0x1c7d78, x, 0, z + .13).add(block(.66, .018, .42, .004), C.kid, x, 0, z + .13).add(block(.5, .021, .05, .002), 0xd8fff8, x, 0, z + .03).add(block(.5, .021, .05, .002), 0xd8fff8, x, 0, z + .23);
      }
      if (c === 'd') {      // hers: a round hole into the dark, in the colour of her rim
        const hers = new T.Group(); hers.position.set(x, 0, z);
        const ring = new T.Mesh(new T.RingGeometry(.34, .44, 36), glow(C.ring)), hole = disc(.345, glow(C.hole), 36), swirl = new Pile(); ring.rotation.x = -Math.PI / 2; ring.position.y = .013; hole.position.y = .012;
        for (const [r, from, k] of [[.29, 0, .55], [.29, Math.PI, .55], [.21, 1.2, .4], [.21, 4.3, .4], [.12, 2.6, .3]]) swirl.add(new T.RingGeometry(r - .02, r + .012, 14, 1, from, 1.7), mix(C.hole, C.ring, k), 0, .016, 0, { rx: -Math.PI / 2 });
        const turn = swirl.mesh(glow(0xffffff)); hers.add(ring, hole, turn); root.add(hers); parts.doors.hers = hers; parts.doors.swirl = turn;
      }
      if (c === 'w' || c === 'v') { const w = wishModel(c === 'v'); w.position.set(x, 0, z + .1); root.add(w); parts.wishes[room.wishes.indexOf(i)] = w; }
      if (c === 'A' || c === 'B') {
        deco.add(new T.CylinderGeometry(.35, .39, .09, 20), 0x4a3f7e, x, .045, z).add(new T.CylinderGeometry(.29, .29, .02, 20), 0x231b4a, x, .095, z);
        const knob = new T.Mesh(new T.CylinderGeometry(.22, .25, .13, 18), mat(C.button, { emissive: 0x7a2408 })); knob.position.set(x, .14, z);
        root.add(knob); parts.switches[c] = knob;
      }
      if (c === 'g') {      // bars that sink into the floor
        const bars = new Pile(); for (let k = -2; k <= 2; k++) bars.add(block(.08, .6, .08, .035), C.gate, k * .19, 0, 0); for (const y of [.12, .42]) bars.add(block(.92, .06, .06, .01), mix(C.gate, 0x0d4f66, .35), 0, y, 0);
        const bar = bars.mesh(mat(0xffffff, { emissive: 0x0d3f55 })); bar.position.set(x, 0, z); root.add(bar); parts.gates.push(bar);
        deco.add(block(.96, .012, .2, .003), 0x123c52, x, 0, z); }
      if (c === 'p') {      // a plate for her: her two eyes are on it
        deco.add(new T.CylinderGeometry(.4, .42, .035, 26), C.gate, x, .017, z).add(new T.CylinderGeometry(.31, .31, .012, 26), C.plate, x, .038, z);
        for (const s of [-1, 1]) deco.add(new T.CircleGeometry(.055, 12), 0xeafcff, x + s * .09, .046, z, { rx: -Math.PI / 2, sy: 1.4 });
      }
      if (c === 'm') {
        const glass = new T.Mesh(new T.CircleGeometry(.37, 32), glow(C.mirror, .85)); glass.rotation.x = -Math.PI / 2; glass.position.set(x, .03, z); glass.renderOrder = 2; root.add(glass); parts.mirrors.push(glass);
        deco.add(new T.CylinderGeometry(.42, .45, .04, 28), 0x7f93d6, x, .006, z);
        for (const [o, w] of [[-.1, .07], [.04, .03]]) deco.add(block(w, .003, .5 - Math.abs(o), .001), 0xffffff, x + o, .033, z, { ry: -.6 });
      }
    }
    floors.forEach((p, k) => { const m = p.mesh(mat(set.floor[k])); root.add(m); });
    // Furniture near a lamp that is always on takes some of its light.
    solid.tint((x, y, z, nx, ny, nz) => { if (y < -.05) return null; let k = 0; for (const [a, b] of lamps['*']) { const d = Math.hypot(a - x, b - z, y * .7); if (d < 1.7) k = Math.max(k, (1 - d / 1.7) * Math.max(.25, .5 + .5 * ((a - x) * nx + (b - z) * nz - y * ny * .2) / (d || 1))); } return k ? [k * 1.1, k * .6, k * .05] : null; });
    const burning = new Pile(), flames = lantern(burning, lamps['*']);
    if (flames.length) {
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(flames.flatMap(([x, z]) => [x - .33, .2, z - .33]), 3));
      parts.flames = new T.Points(g, new T.PointsMaterial({ color: 0xffb050, map: dot, transparent: true, opacity: .6, blending: T.AdditiveBlending, depthWrite: false, depthTest: false, sizeAttenuation: false })); parts.flames.renderOrder = 9; root.add(burning.mesh(glow(0xffffff)), parts.flames);
    }
    root.add(solid.mesh(mat(0xffffff)), deco.mesh(mat(0xffffff, { emissive: 0x1a1430 })), contact());
    for (const c of LAMPS) if (lamps[c].length) { const floor = pool(lamps[c], /[123]/.test(c), c === '*' ? flames.map(([x, z]) => [x - .2, z - .2]) : lamps[c]); root.add(floor); parts.lamps.push({ c, floor, level: -1 }); }
    parts.window = windowModel(set, set.night, dot); parts.window.position.set(hang, 1, -room.h / 2 - .06); root.add(parts.window);
    parts.dust = dustModel(dot); parts.dust.material.size = 6 * Math.min(2, globalThis.devicePixelRatio || 1); root.add(parts.dust);
    if (page >= 0) { parts.paper = paperModel(); parts.paper.position.set(px(page), .22, pz(page)); root.add(parts.paper); }
    parts.kid = kidModel(); parts.kid.scale.setScalar(.98); parts.shade = shadeModel(); parts.tie = tieModel();
    // The dark under her feet; the child has none.
    parts.ink = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ color: 0x05020f, map: dot, transparent: true, depthWrite: false })); parts.ink.rotation.x = -Math.PI / 2; parts.ink.renderOrder = 3;
    root.add(parts.tie, parts.ink, parts.shade, parts.kid);
    // The square the child stands on: the head reaches into the row above, the ring does not.
    parts.feet = new T.Mesh(new T.RingGeometry(.36, .4, 40), glow(0xffffff, .85)); parts.feet.rotation.x = -Math.PI / 2; parts.feet.renderOrder = 3; root.add(parts.feet);
    // Hint's first press lights up to two squares.
    parts.marks = [0, 1].map(() => { const m = new T.Mesh(new T.RingGeometry(.36, .49, 4), glow(0xff4df0, .95)); m.rotation.set(-Math.PI / 2, 0, Math.PI / 4); m.position.y = .05; m.renderOrder = 5; m.visible = false; root.add(m); return m; });
    parts.warns = Array.from({ length: 4 }, () => {      // a cross on a dark round sign, over everything: her head may be in front of it
      const g = new T.Group(), sign = new Pile().add(new T.CircleGeometry(.23, 26), C.no).add(new T.CircleGeometry(.19, 26), 0x3b0b22, 0, 0, .002); for (const s of [-1, 1]) sign.add(new T.PlaneGeometry(.25, .065), 0xffc2cd, 0, 0, .004 + s * .001, { rz: s * Math.PI / 4 });
      const top = sign.mesh(glow(0xffffff, .999, { depthTest: false })); top.rotation.x = -.95; top.position.set(0, .1, -.14); top.renderOrder = 15;
      const edge = corners(new Pile(), 0, 0, C.no, .43, .24, .06).mesh(glow(0xffffff, .95)); edge.renderOrder = 5; g.add(top, edge); g.position.y = .02; g.visible = false; root.add(g); return g;
    });
    kid = { from: [0, 0], to: [0, 0], x: 0, z: 0, t: 1, dur: .2, yaw: 0 }; she = { from: [0, 0], to: [0, 0], x: 0, z: 0, t: 1, dur: .3, wait: 0 };
    opened = bump = oops = aside = cheer = 0; act = { name: '', t: 0, dir: [0, 0] }; mood = null;
    fit();
  }

  // Is there something to see on the square behind a door? The child counts: the ring is under the feet.
  function hides(i) {
    const j = i - room.w, c = j < 0 ? '#' : room.g[j];
    return j >= 0 && (j === page && !held || state.s === j || state.k === j || (c === 'w' || c === 'v' ? !(state.done >> room.wishes.indexOf(j) & 1) : !'#.KS'.includes(c)));
  }
  const go = (who, to, dur, wait = 0) => { if (who.to[0] === to[0] && who.to[1] === to[1]) return; Object.assign(who, { from: [who.x, who.z], to, t: 0, dur, wait }); };
  const put = (who, to) => Object.assign(who, { from: to, to, x: to[0], z: to[1], t: 1, wait: 0 });
  function react(name, dir = [0, 0]) { if (name === 'oops') oops = .7; else act = { name, t: 0, dir }; }
  // has: she picked the paper up in this run.
  function show(st, snap, has = false) {
    if (!room) return;
    if (menu) { menu = null; fit(); }
    const first = !state, was = state, fresh = st !== state && !snap && !first;
    state = st; held = has;
    for (const { i, meshes } of parts.tall) { const thin = hides(i); for (const m of meshes) { m.material.opacity = thin ? .3 : 1; m.material.depthWrite = !thin; } }
    if (snap || first) { put(kid, at(st.k)); put(she, at(st.s)); bump = oops = 0; act.name = ''; }
    if (!fresh) return;
    const l = st.last, dir = l?.act < 4 ? STEP[l.act] : [0, 0], hers = st.mir || was.mir ? [-dir[0], dir[1]] : dir;
    if (l?.act < 4) kid.yaw = Math.atan2(dir[0], dir[1]);
    go(kid, at(st.k), .19); go(she, at(st.s), .27, l?.kidMoved ? .09 : 0);      // she copies a beat later
    if (l?.act < 4 && !l.kidMoved) { bump = .3; away = dir; }
    if (l?.pushed || l?.verdict === 'refused') { react('refuse', hers); oops = .7; }
    else if (l?.verdict === 'modified') react('refuse');
    else if (l?.action === 'wish') react('own');
    if (l?.got >= 0) { react('joy'); parts.dust.userData.burst(px(st.s), .5, pz(st.s), room.g[st.s] === 'v' ? C.gem : C.moth, 16); }
    if (st.out === 'won') { react('joy'); cheer = 1; }
  }

  const place3 = (list, cells) => list?.forEach((m, n) => { m.visible = n < cells.length; if (m.visible) { m.position.x = px(cells[n]); m.position.z = pz(cells[n]); } });
  function mark(cells) { if (parts) place3(parts.marks, cells); }
  function warn(cells = []) { if (parts) place3(parts.warns, cells); }

  function walk(who, dt) {      // how far along the step is, 0 to 1; 1 at rest
    if (still) { put(who, who.to); return 1; }
    if (who.wait > 0) { who.wait -= dt; return 1; }
    who.t = Math.min(1, who.t + dt / who.dur); const e = ease(who.t);
    who.x = who.from[0] + (who.to[0] - who.from[0]) * e; who.z = who.from[1] + (who.to[1] - who.from[1]) * e; return who.t;
  }
  const near = (a, b, dt, rate = 9) => (still ? b : follow(a, b, rate, dt));

  function moveKid(dt) {
    const m = parts.kid, u = m.userData, t = walk(kid, dt), hop = Math.sin(t * Math.PI), going = t < 1;
    bump = Math.max(0, bump - dt); oops = Math.max(0, oops - dt); cheer = opened;
    const push = still ? 0 : Math.sin(bump / .3 * Math.PI) * .2, leave = ease(opened * 1.6 - .5);
    m.position.set(kid.x + away[0] * push - aside * .2, still ? 0 : hop * .16, kid.z + KID_Z + away[1] * push - leave * .5);
    const land = still || going ? 0 : Math.max(0, 1 - (kid.rest = (kid.rest ?? 1) + dt) / .16); if (going) kid.rest = 0;
    const breathe = still ? 0 : Math.sin(time * 2.4) * .012, tall = 1 + hop * .1 - Math.sin(land * Math.PI) * .13 + breathe, size = .98 * (1 - leave * .45);
    m.scale.set(size * (2 - tall), size * tall, size * (2 - tall)); m.visible = opened < .97;
    // The child turns to where the step goes, then half back to you, with an eye on her.
    const look = Math.max(-.55, Math.min(.55, (she.x - kid.x) * .22)), face = leave > 0 ? Math.PI : going || bump ? kid.yaw * .8 : look;
    let d = face - u.turn.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); u.turn.rotation.y += still ? d : d * (1 - Math.exp(-14 * dt));
    u.head.rotation.set(oops ? .12 : -.06, still || !oops ? 0 : Math.sin(time * 20) * .1, still ? 0 : Math.sin(time * 1.3) * .03);
    u.legs.forEach((l, n) => { l.rotation.x = still || !going ? 0 : Math.sin(t * Math.PI * 2 + n * Math.PI) * .75; });
    u.arms.forEach((a, n) => { const s = n ? 1 : -1; a.rotation.z = s * (.35 + hop * .5 + (opened && leave < .6 ? 2.1 * Math.min(1, opened * 5) : 0) + (oops ? .7 : 0)); a.rotation.x = still || !going ? 0 : Math.sin(t * Math.PI * 2 + n * Math.PI + Math.PI) * .7; });
    const warm = lit(room, state.k, state.lamps, state.t) ? 1 : 0; kid.warm = near(kid.warm ?? warm, warm, dt); u.skin.emissive.setRGB(.2 * kid.warm, .1 * kid.warm, .01 * kid.warm);
    parts.feet.position.set(kid.x, .024, kid.z + .06); parts.feet.material.color.setHex(bump > 0 ? C.no : 0xffffff); parts.feet.visible = opened < .3;
  }

  function moveShe(dt) {
    const m = parts.shade, u = m.userData, t = walk(she, dt), going = t < 1 && !(she.wait > 0), goal = MOODS[state.bond];
    mood ??= { ...goal, arms: [...goal.arms] };
    for (const k of ['lid', 'brow', 'tall', 'lean', 'sway']) mood[k] = near(mood[k], goal[k], dt);
    act.t += dt; const lasts = { refuse: .85, joy: .9, sulk: 1.2, own: .5, wave: 1.4, look: 1 }[act.name] || 0; if (act.t > lasts) act.name = '';
    const on = act.name ? Math.sin(Math.min(1, act.t / lasts) * Math.PI) : 0, no = act.name === 'refuse' ? Math.min(1, on * 1.7) : 0, joy = act.name === 'joy' ? on : 0, own = act.name === 'own' ? on : 0, wave = act.name === 'wave' ? on : 0, sulk = act.name === 'sulk' ? on : 0;
    const wig = still ? 0 : 1, sink = ease(opened * 1.5 - .5);
    // On the way she lies down on the floor and stretches; then she stands up again.
    const down = going ? Math.sin(Math.min(1, t * 1.15) * Math.PI) ** .6 : 0, dx = Math.abs(she.to[0] - she.from[0]), dz = Math.abs(she.to[1] - she.from[1]), far = Math.min(1, dx + dz);
    m.position.set(she.x + aside * .22 - act.dir[0] * no * .15 * wig, .03 + Math.abs(Math.sin(act.t * 9)) * joy * .22 * wig, she.z + SHE_Z - act.dir[1] * no * .12 * wig - sink * .18);
    u.stand.rotation.x = -(pitch * .7 + (Math.PI / 2 - pitch * .7 - .03) * Math.max(down, sink * .9));
    const breathe = wig * Math.sin(time * 2.1) * .018 * mood.sway, tall = (mood.tall + breathe) * (1 - no * .24 - sulk * .2 + joy * .1 + down * .3 * far * (dz > dx ? 1 : .1)) * (1 - sink * .85), broad = (1.04 - breathe) * (1 + no * .1 + down * .4 * far * (dx > dz ? 1 : 0)) * (1 - sink * .75) * (state.mir ? -1 : 1);
    u.up.scale.set(broad * .97, tall * .92, 1);
    u.up.rotation.z = mood.lean * (she.x > kid.x ? -1 : 1) + wig * (Math.sin(time * 1.5) * .025 * mood.sway + joy * Math.sin(act.t * 14) * .14);
    // No: the head goes from side to side. The face goes further than the head, so a flat head seems to turn.
    const side = still ? 0 : no * Math.sin(act.t * 21) * .05, wish = left(), aim = own || (state.pat < 2 && wish) ? wish : [kid.x, kid.z], gx = aim ? aim[0] - she.x : 0, gz = aim ? aim[1] - she.z : 0, gl = Math.hypot(gx, gz) || 1, shy = state.bond === 0 ? -1 : 1;
    u.head.position.x = side; u.head.rotation.z = -side * 1.6 + wig * Math.sin(time * 1.1) * .03;
    const lx = near(u.pupil.position.x, gx / gl * .03 * shy * (state.mir ? -1 : 1) + side * .6, dt, 12), ly = near(u.pupil.position.y, -gz / gl * .028 * shy, dt, 12); u.pupil.position.set(lx, ly, .006); u.eye.position.x = side * .7;
    const blink = wig && time % 3.7 > 3.58 ? .12 : 1, open = no ? 1.12 : joy ? .55 : 1; u.eye.scale.y = u.pupil.scale.y = blink * open;
    u.lids.forEach((l, n) => { const s = n ? 1 : -1; l.position.y = mood.lid + (no ? -.02 : 0) + (joy ? .1 : 0); l.position.x = s * .1 + side * .7; l.rotation.z = s * (no ? .45 : mood.brow); });
    u.arms.forEach((a, n) => { const s = n ? 1 : -1; a.rotation.z = near(a.rotation.z, no ? s * -.9 : joy ? s * 2.5 : wave && n ? 2.4 + Math.sin(act.t * 16) * .35 * wig : goal.arms[n] + wig * Math.sin(time * 1.8 + n * 2) * .06 * mood.sway + s * down * 1.1, dt, 18); });
    face(m, act.name === 'refuse' ? 0 : joy ? 3 : state.bond, hat); m.visible = sink < .98;
    parts.ink.position.set(m.position.x, .021, she.z + SHE_Z - .06); parts.ink.scale.set(1.15 * (1 - sink), .62 * (1 - sink), 1);
    // The stretch between them: firm when she trusts, a thin loose thread when she sulks.
    const near2 = Math.hypot(she.x - kid.x, she.z - kid.z), tie = parts.tie, slack = [.34, .22, .12, .05][state.bond]; tie.visible = near2 > .35 && opened < .4;
    if (tie.visible) { tie.userData.pull(parts.kid.position.x, kid.z + KID_Z + .03, m.position.x, she.z + SHE_Z, (slack + wig * Math.sin(time * 1.4) * .04) * Math.min(1, near2 / 2), [.5, .7, .9, 1.15][state.bond] * (1 + wig * no * .3)); tie.material.opacity = [.5, .65, .8, .9][state.bond]; }
  }
  function left() { let best = null, d = 99; room.wishes.forEach((w, i) => { const q = Math.hypot(px(w) - she.x, pz(w) - she.z); if (!(state.done >> i & 1) && q < d) { d = q; best = at(w); } }); return best; }

  function frame(dt) {
    if (menu) { time += dt; menu.frame(still ? 0 : dt, time, still); renderer.render(menu.scene, menu.camera); return; }
    if (!room || !state) return;
    time += dt;
    // Won: the door swings open, the child goes through, she sinks into hers.
    if (state.out === 'won') { if (!opened && !still) { parts.dust.userData.burst(px(room.door), .5, pz(room.door), 0xffe6a0, 14, 1.2); parts.dust.userData.burst(px(room.sdoor), .3, pz(room.sdoor), C.ring, 14, 1.2); } opened = still ? 1 : Math.min(1, opened + dt / .95); } else opened = 0;
    aside = near(aside, state.k === state.s ? 1 : 0, dt, 12);
    moveKid(dt); moveShe(dt);
    parts.doors.kid.hinge.rotation.y = -ease(opened * 2.6) * 1.9; parts.doors.hers.scale.setScalar(1 + Math.sin(ease(opened) * Math.PI) * .22); if (!still) parts.doors.swirl.rotation.y = time * .5 + opened * 5;
    const beamNext = ['1', '2', '3'].some(c => lamp(c, 1));
    for (const l of parts.lamps) {
      const on = lamp(l.c), soon = '123'.includes(l.c) && lamp(l.c, 1), want = on ? 1 : soon ? .16 : 0; l.level = l.level < 0 ? want : near(l.level, want, dt, 13);
      const k = l.level * (still ? 1 : 1 + Math.sin(time * 2.3 + l.c.charCodeAt()) * .025); l.floor.material.color.setScalar(k); l.floor.material.opacity = Math.min(1, k); l.floor.visible = k > .01;
    }
    for (const { c, d, glass } of parts.dots) {
      const on = lamp(c);
      if (glass) { d.material.color.setHex(on ? 0xfff7d6 : 0x3a2a4a); continue; }
      // White dot: the beam comes here next. Dark dot: it is here now and goes out next.
      const soon = lamp(c, 1), out = on && !beamNext;
      d.visible = (soon && !on) || out; d.material.color.setHex(out ? 0x2a1650 : 0xffffff); d.material.opacity = out ? .9 : .8;
    }
    parts.gates.forEach(g => { g.position.y = near(g.position.y, state.gate ? -.63 : 0, dt, 10); });
    for (const [c, knob] of Object.entries(parts.switches)) { const on = state.lamps & (c === 'A' ? 1 : 2); knob.position.y = near(knob.position.y, on ? .14 : .08, dt, 20); knob.material.emissive.setHex(on ? 0x7a2408 : 0x111111); }
    parts.wishes.forEach((w, i) => {
      w.visible = !(state.done >> i & 1); w.position.y = .34 + (still ? 0 : Math.sin(time * 2 + i) * .06);
      for (const s of [-1, 1]) if (w.userData[s]) w.userData[s].rotation.y = s * (.35 + (still ? 0 : Math.sin(time * 13) * .45));
      if (!w.userData[1]) w.children[0].children[0].rotation.y = still ? .5 : time;
    });
    // Over the child's head when the child stands on its square.
    if (parts.paper) { parts.paper.visible = !held; parts.paper.position.y = (state.k === page ? 1.3 : .22) + (still ? 0 : Math.sin(time * 1.8) * .04); }
    for (const m of parts.marks) m.scale.setScalar(still ? 1.3 : 1.3 + Math.sin(time * 5) * .08);
    for (const m of parts.warns) m.scale.setScalar(still ? 1 : 1 + Math.sin(time * 4) * .03);
    for (const m of parts.mirrors) m.material.opacity = .72 + (still ? 0 : Math.sin(time * 2.5) * .1);
    parts.dust.visible = !still; if (!still) parts.dust.userData.move(dt, time, room.w, room.h);
    renderer.render(scene, camera);
  }
  const lamp = (c, more = 0) => c === '*' || (c === 'a' ? !!(state.lamps & 1) : c === 'b' ? !!(state.lamps & 2) : (state.t + more) % 3 === +c - 1);

  function title(opts = {}) { menu ??= titleScene(dot); menu.set(opts); fit(); }
  function place(host) { if (host && canvas.parentNode !== host) host.prepend(canvas); fit(); }
  // Where a cell is on the page, for the speech mark above her head.
  function spot(i) {
    const v = new T.Vector3(px(i), .62, pz(i) - .1).project(camera);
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
  return { load, show, mark, warn, react, title, place, frame, fit, spot, cellAt, set still(v) { still = v; }, set hat(v) { hat = v; } };
}

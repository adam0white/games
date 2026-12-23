// Every model of the game, made from simple shapes: the child, Shade, the furniture, the wall behind the room.
// Things that do not move are piled into one mesh, so a whole room costs few draw calls.
import * as T from '../kitchen/vendor/r187/three.module.js';
import { PIECE } from './looks.js';

export const mat = (color, extra = {}) => new T.MeshLambertMaterial({ color, ...extra });
export const glow = (color, opacity = 1, extra = {}) => new T.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, ...extra });
export const disc = (r, m, seg = 28) => { const d = new T.Mesh(new T.CircleGeometry(r, seg), m); d.rotation.x = -Math.PI / 2; return d; };
const rgb = hex => { const c = new T.Color(hex); return [c.r, c.g, c.b]; };
export const shade = (hex, k) => new T.Color(hex).multiplyScalar(k).getHex();
export const mix = (a, b, k) => new T.Color(a).lerp(new T.Color(b), k).getHex();

// ---- one mesh out of many shapes ----
export class Pile {
  pos = []; nor = []; col = []; base = new T.Matrix4();
  at(x, y, z, turn = 0) { this.base.makeRotationY(turn).setPosition(x, y, z); return this; }
  // smooth: keep the round normals. Without it every face is flat.
  add(geo, hex, x = 0, y = 0, z = 0, { rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, smooth = false } = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.applyMatrix4(new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(sx, sy, sz)).premultiply(this.base));
    if (!smooth) g.computeVertexNormals();
    const c = rgb(hex), n = g.attributes.position.count;
    for (const v of g.attributes.position.array) this.pos.push(v);
    for (const v of g.attributes.normal.array) this.nor.push(v);
    for (let i = 0; i < n; i++) this.col.push(...c);
    return this;
  }
  quad(a, b, c, d, hexes, normal = [0, 0, 1]) {      // corners in turn; hexes: one colour, or one for each corner
    const v = [a, b, c, a, c, d], h = Array.isArray(hexes) ? hexes : [hexes, hexes, hexes, hexes], hs = [h[0], h[1], h[2], h[0], h[2], h[3]];
    v.forEach((q, i) => { this.pos.push(...q); this.nor.push(...normal); this.col.push(...rgb(hs[i])); });
    return this;
  }
  tint(f) {      // f(x, y, z, nx, ny, nz) gives light to add as [r, g, b]
    for (let i = 0; i < this.pos.length; i += 3) { const l = f(...this.pos.slice(i, i + 3), ...this.nor.slice(i, i + 3)); if (l) for (const n of [0, 1, 2]) this.col[i + n] *= 1 + l[n]; }
    return this;
  }
  mesh(material) {
    const g = new T.BufferGeometry();
    for (const [name, list] of [['position', this.pos], ['normal', this.nor], ['color', this.col]]) g.setAttribute(name, new T.Float32BufferAttribute(list, 3));
    material.vertexColors = true; return new T.Mesh(g, material);
  }
}
// A box with a cut top edge that catches the light. It stands on y = 0.
export function block(w, h, d, b = .035) {
  const x = w / 2, z = d / 2, t = [[-x, z], [x, z], [x, -z], [-x, -z]], p = [];
  const ring = (y, k) => t.map(([a, c]) => [a - Math.sign(a) * k, y, c - Math.sign(c) * k]);
  const low = ring(0, 0), mid = ring(h - b, 0), top = ring(h, b), face = (a, b, c, d) => p.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; face(low[i], low[j], mid[j], mid[i]); face(mid[i], mid[j], top[j], top[i]); }
  face(...top);
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return g;
}
const tube = (r1, r2, h, n = 10) => new T.CylinderGeometry(r1, r2, h, n).translate(0, h / 2, 0);
const ball = (r, w = 10, h = 7) => new T.SphereGeometry(r, w, h);

// ---- pictures made of numbers ----
export function picture(w, h, paint) {
  const data = new Uint8Array(w * h * 4);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) paint((i + .5) / w, (j + .5) / h).forEach((v, n) => { data[(j * w + i) * 4 + n] = Math.max(0, Math.min(255, v * 255)); });
  const tex = new T.DataTexture(data, w, h, T.RGBAFormat); tex.colorSpace = T.SRGBColorSpace; tex.magFilter = tex.minFilter = T.LinearFilter; tex.needsUpdate = true; return tex;
}
export const softDot = () => picture(48, 48, (u, v) => { const r = Math.hypot(u - .5, v - .5) * 2, a = Math.max(0, 1 - r); return [1, 1, 1, a * a]; });

// ---- the child ----
const SKIN = 0xffcfa8, HAIR = 0x6b3521, DARK = 0x2a1a12;
export function kidModel() {
  const skin = mat(0xffffff), g = new T.Group(), turn = new T.Group(), lean = new T.Group();
  // The camera looks down, so the child leans back a little and the face stays in view.
  lean.rotation.x = -.3; g.add(lean); lean.add(turn);
  const cloth = PIECE.kid, hem = mix(cloth, 0xffffff, .55), low = shade(cloth, .8);
  const body = new Pile().add(tube(.13, .27, .4, 14), cloth, 0, .14, 0, { smooth: true }).add(tube(.275, .285, .05, 14), hem, 0, .13, 0, { smooth: true }).add(tube(.1, .15, .05, 12), hem, 0, .52, 0, { smooth: true });
  for (const y of [.3, .42]) body.add(ball(.022, 6, 5), 0xfff7e0, 0, y, .245 - y * .13);
  body.add(block(.1, .09, .02, .005), low, .11, .24, .21, { rx: -.3 });
  const head = new Pile().add(ball(.235, 18, 13), SKIN, 0, 0, 0, { sy: .94, smooth: true });
  head.add(new T.SphereGeometry(.262, 18, 9, 0, Math.PI * 2, 0, Math.PI * .5), HAIR, 0, .01, -.015, { rx: -.42, smooth: true });
  for (const [x, y, z, r] of [[-.15, .13, .13, .085], [-.03, .17, .155, .09], [.1, .16, .145, .085], [-.215, .0, .02, .09], [.215, .0, .02, .09]]) head.add(ball(r), HAIR, x, y, z, { smooth: true });
  head.add(new T.ConeGeometry(.07, .2, 7), HAIR, .02, .31, -.02, { rz: -.35, rx: -.15, smooth: true }).add(new T.ConeGeometry(.05, .15, 7), HAIR, -.07, .29, -.02, { rz: .5, smooth: true });
  for (const s of [-1, 1]) head.add(ball(.034, 8, 6), DARK, s * .085, -.01, .212, { sy: 1.35, sz: .5, smooth: true }).add(ball(.011, 5, 4), 0xffffff, s * .085 + .011, .012, .232)
    .add(ball(.036, 8, 6), 0xff9d8f, s * .142, -.075, .176, { sz: .4, sy: .7, smooth: true });
  head.add(ball(.02, 6, 5), 0xf5b389, 0, -.045, .232, { smooth: true }).add(block(.06, .014, .012, .002), 0xa04a3a, 0, -.11, .213);
  const leg = s => { const m = new Pile().add(tube(.05, .055, .17, 8), SKIN, 0, -.17, 0, { smooth: true }).add(ball(.075, 9, 6), hem, 0, -.165, .03, { sy: .6, sz: 1.35, smooth: true }).mesh(skin); m.position.set(s * .09, .19, 0); return m; };
  const arm = s => { const m = new Pile().add(tube(.065, .042, .2, 8), cloth, 0, -.2, 0, { smooth: true }).add(ball(.05, 8, 6), SKIN, 0, -.22, 0, { smooth: true }).mesh(skin); m.position.set(s * .145, .5, 0); m.rotation.z = s * .35; return m; };
  const parts = { body: body.mesh(skin), head: head.mesh(skin), legs: [leg(-1), leg(1)], arms: [arm(-1), arm(1)] };
  parts.head.position.y = .74;
  turn.add(parts.body, parts.head, ...parts.legs, ...parts.arms);
  g.userData = { ...parts, turn, lean, skin }; return g;
}

// ---- Shade: the same outline as the child, flat, in ink with a pale rim ----
// She is drawn upright in her own plane with the feet at 0. The view lays her down and stands her up.
const INK = PIECE.shade, RIM = PIECE.rim;
function flat(shapes, { ink = INK, rim = RIM, edge = .032, z = 0 } = {}) {
  const p = new Pile();
  for (const [k, hex, at] of [[edge, rim, z - .003], [0, ink, z]]) { if (k && rim === null) continue; for (const [x, y, rx, ry = rx, rz = 0] of shapes) p.add(new T.CircleGeometry(1, 22), hex, x, y, at, { sx: rx + k, sy: ry + k, rz }); }
  return p;
}
const shapeOf = points => new T.ShapeGeometry(new T.Shape(points.map(([x, y]) => new T.Vector2(x, y))));
const hatModels = {
  cap: p => p.add(new T.CircleGeometry(.2, 18, 0, Math.PI), 0xff6b6b, 0, .1, 0).add(shapeOf([[0, .1], [.34, .1], [.32, .15], [0, .17]]), 0xd84a55, 0, 0, .001).add(new T.CircleGeometry(.03, 8), 0xffffff, 0, .3, .001),
  crown: p => p.add(shapeOf([[-.19, .1], [.19, .1], [.23, .34], [.1, .22], [0, .38], [-.1, .22], [-.23, .34]]), 0xffd447, 0, 0, 0).add(new T.CircleGeometry(.032, 8), 0xff6b9d, 0, .17, .002),
  bow: p => p.add(shapeOf([[0, .2], [.2, .32], [.2, .08]]), 0xff7ad9, 0, 0, 0).add(shapeOf([[0, .2], [-.2, .08], [-.2, .32]]), 0xff7ad9, 0, 0, 0).add(new T.CircleGeometry(.055, 12), 0xffb8ec, 0, .2, .002),
  star: p => p.add(shapeOf(Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? .085 : .2, a = i * Math.PI / 5; return [Math.sin(a) * r, .25 + Math.cos(a) * r]; })), 0x9ff7ff, 0, 0, 0),
};
export function shadeModel() {
  const line = new T.MeshBasicMaterial({ color: 0xffffff, side: T.DoubleSide }), g = new T.Group(), stand = new T.Group(), up = new T.Group(); g.add(stand); stand.add(up);
  const body = flat([[-.09, .1, .055, .1], [.09, .1, .055, .1], [0, .24, .25, .09], [0, .3, .215, .12], [0, .38, .17, .12], [0, .47, .125, .1]]).mesh(line);
  const head = new T.Group(); head.position.set(0, .74, .014);
  const skull = flat([[0, 0, .245, .225], [-.2, .02, .085, .1], [.2, .02, .085, .1], [0, .09, .22, .16], [.05, .29, .04, .11, -.45], [-.055, .265, .032, .085, .5]]).mesh(line);
  const eye = flat([[-.1, 0, .068, .086], [.1, 0, .068, .086]], { ink: 0xffffff, rim: null }).mesh(line); eye.position.set(0, .0, .004);
  const pupil = flat([[-.1, 0, .036, .05], [.1, 0, .036, .05]], { ink: 0x3b1a6b, rim: null }).mesh(line); pupil.position.set(0, 0, .006);
  const lids = [-1, 1].map(s => { const m = new Pile().add(new T.PlaneGeometry(.19, .12), INK).mesh(line); m.position.set(s * .1, .14, .008); return m; });
  const cheeks = flat([[-.175, -.085, .035, .022], [.175, -.085, .035, .022]], { ink: 0xff7ab8, rim: null }).mesh(line); cheeks.position.z = .007;
  const arc = (r, from, len, w = .02) => new Pile().add(new T.RingGeometry(r - w, r, 14, 1, from, len), 0xffb3dc).mesh(line);
  const mouths = [arc(.06, .35, Math.PI - .7), new Pile().add(new T.PlaneGeometry(.09, .02), 0xffb3dc).mesh(line), arc(.055, Math.PI + .35, Math.PI - .7), new Pile().add(new T.CircleGeometry(.065, 14, Math.PI, Math.PI), 0xffb3dc).mesh(line)];
  mouths.forEach((m, i) => { m.position.set(0, [-.17, -.13, -.09, -.085][i], .007); m.visible = false; });
  const hats = {}; for (const [name, make] of Object.entries(hatModels)) { hats[name] = make(new Pile()).mesh(line); hats[name].position.set(0, .06, .01); hats[name].visible = false; }
  head.add(skull, eye, pupil, ...lids, cheeks, ...mouths, ...Object.values(hats));
  const arms = [-1, 1].map(s => { const m = flat([[0, -.1, .042, .125]]).mesh(line); m.position.set(s * .15, .47, .007); return m; });
  up.add(body, ...arms, head);
  g.userData = { stand, up, head, skull, eye, pupil, lids, cheeks, mouths, hats, arms, line }; return g;
}
// How she looks at each level of trust: mouth, lids (how far down, how angry), arms, height, lean.
export const MOODS = [
  { lid: .075, brow: .5, arms: [.75, -.75], tall: .8, lean: .16, sway: .4 },      // sulking: small, turned away, a frown
  { lid: .055, brow: .06, arms: [-.95, .95], tall: .95, lean: .07, sway: .7 },     // stubborn: half shut eyes, hands out
  { lid: .115, brow: -.05, arms: [-.2, .2], tall: 1, lean: 0, sway: 1 },          // careful
  { lid: .2, brow: 0, arms: [-.75, .75], tall: 1.05, lean: -.03, sway: 1.7 },      // trusting: wide eyes, a big smile
];
export function face(model, bond, hat) {
  const u = model.userData; u.mouths.forEach((m, i) => { m.visible = i === bond; }); u.cheeks.visible = bond === 3;
  for (const [name, h] of Object.entries(u.hats)) h.visible = name === hat;
}

// The stretch of shadow between two pairs of feet: broad at both ends, thin in the middle.
export function tieModel() {
  const N = 22, geo = new T.BufferGeometry(), pos = new Float32Array((N + 1) * 9), col = [], idx = [], [rim, ink] = [rgb(RIM), rgb(INK)];
  for (let i = 0; i <= N; i++) { col.push(...rim, ...ink, ...rim); if (i < N) for (const o of [0, 1]) { const a = i * 3 + o; idx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); } }
  geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('color', new T.Float32BufferAttribute(col, 3)); geo.setIndex(idx);
  const m = new T.Mesh(geo, new T.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, transparent: true, opacity: .8, side: T.DoubleSide, depthWrite: false })); m.frustumCulled = false; m.renderOrder = 4;
  // bend: how far the middle hangs to the side. wide: a factor for the breadth.
  m.userData.pull = (ax, az, bx, bz, bend, wide, y = .022) => {
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz) || .001, nx = -dz / len, nz = dx / len;
    for (let i = 0; i <= N; i++) {
      const t = i / N, e = Math.abs(2 * t - 1) ** 3, w = (.026 + .13 * e) * wide * Math.min(1, len), s = Math.sin(t * Math.PI) * bend + Math.sin(t * Math.PI * 2) * bend * .5, x = ax + dx * t + nx * s, z = az + dz * t + nz * s;
      for (const [n, k] of [[0, 1], [1, 0], [2, -1]]) pos.set([x + nx * w * k, y, z + nz * w * k], (i * 3 + n) * 3);
    }
    geo.attributes.position.needsUpdate = true;
  };
  return m;
}

// ---- furniture: what stands on a blocked square ----
// f(p, w, d, c, n): p is set to the middle of the piece, w and d are its size in squares, c the colours, n a number that varies it.
const leg4 = (p, w, d, h, hex, r = .04) => { for (const x of [-1, 1]) for (const z of [-1, 1]) p.add(tube(r, r * .8, h, 6), hex, x * (w / 2 - .09), 0, z * (d / 2 - .09)); };
const F = {
  drawers(p, w, d, c) {
    p.add(block(w - .12, .44, d - .16), c.b, 0, .04, -.01).add(block(w - .06, .06, d - .08, .02), c.a, 0, .46, 0).add(block(w * .62, .012, d * .5, .003), c.t3, 0, .52, .02).add(tube(.1, .07, .15, 10), c.t1, -w * .16, .53, -.04, { smooth: true }).add(ball(.1, 8, 6), c.leaf, -w * .16, .73, -.04, { sy: .8 }).add(ball(.065, 7, 5), c.t2, -w * .16 + .06, .79, .02).add(block(.24, .05, .18, .01), c.t2, w * .17, .53, .06, { ry: .3 }).add(block(.2, .05, .16, .01), c.c, w * .17, .58, .06, { ry: -.1 });
    const n = Math.round(w); for (let i = 0; i < n; i++) for (const y of [.09, .27]) { const x = (i - (n - 1) / 2) * .88; p.add(block(.68, .15, .03, .01), c.a, x, y, d / 2 - .085).add(ball(.032, 7, 5), c.t2, x, y + .075, d / 2 - .05); }
  },
  toys(p, w, d, c, n) {
    p.add(block(.84, .36, .84), c.b).add(block(.88, .05, .88, .02), c.a, 0, .34, 0).add(block(.3, .27, .3, .03), c.t1, -.16, .38, .05, { ry: .4 }).add(ball(.16, 12, 8), c.t2, .2, .53, -.08 + n % 5 * .02, { smooth: true });
  },
  pouf(p, w, d, c) { p.add(tube(.43, .45, .2, 16), c.b, 0, 0, 0, { smooth: true }).add(tube(.4, .44, .16, 16), c.a, 0, .2, 0, { smooth: true }).add(tube(.12, .4, .06, 16), c.a, 0, .36, 0, { smooth: true }).add(ball(.05), c.t1, 0, .43, 0); },
  bed(p, w, d, c) {      // the head is at the back, or on the left when it lies across
    const across = w > d, L = Math.max(w, d) - .1, B = .88, put = (geo, hex, along, y, side = 0) => p.add(geo, hex, across ? along : side, y, across ? side : along);
    const bk = (l, h, b, r) => (across ? block(l, h, b, r) : block(b, h, l, r));
    put(bk(L, .22, B), c.c, 0, 0); put(bk(L - .08, .16, B - .08, .05), c.t3, 0, .2); put(bk(L * .62, .1, B + .02, .045), c.a, L * .17, .29); put(bk(.14, .12, B + .02, .05), c.t1, -L * .13, .29);
    put(bk(.34, .15, B - .3, .07), 0xf3e9ff, -L / 2 + .27, .34); put(bk(.09, .5, B + .02, .04), c.c, -L / 2 + .02, 0); put(bk(.07, .4, B + .02, .03), c.c, L / 2, 0);
  },
  bench(p, w, d, c) {
    p.add(block(w - .1, .28, d - .1), c.b, 0, 0, 0).add(block(w - .06, .06, d - .06, .02), c.c, 0, .28, 0);
    const n = w >= d ? Math.round(w) : 1, m = w >= d ? 1 : Math.round(d); for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) p.add(block(w / n - .16, .12, d / m - .16, .05), (i + j) % 2 ? c.t1 : c.a, (i - (n - 1) / 2) * w / n, .34, (j - (m - 1) / 2) * d / m);
  },
  plant(p, w, d, c, n) {
    p.add(block(.8, .16, .8), c.b).add(tube(.27, .2, .26, 12), c.t1, 0, .16, 0, { smooth: true }).add(tube(.29, .29, .05, 12), c.a, 0, .4, 0);
    for (let i = 0; i < 7; i++) { const a = i * 2.4 + n; p.add(new T.ConeGeometry(.085, .34, 5), i % 2 ? c.leaf : shade(c.leaf, .75), Math.cos(a) * .15, .54, Math.sin(a) * .15, { rx: Math.sin(a) * .7, rz: -Math.cos(a) * .7 }); }
  },
  umbrellas(p, w, d, c) { p.add(block(.84, .12, .84), c.b).add(tube(.24, .2, .4, 12), c.a, 0, .12, 0, { smooth: true }).add(tube(.25, .25, .05, 12), c.c, 0, .5, 0); for (const [x, z, h, r] of [[-.08, .04, .34, .25], [.09, -.05, .3, -.2], [.02, .1, .26, -.05]]) p.add(tube(.05, .03, h, 6), h > .32 ? c.t1 : c.t2, x, .46, z, { rz: r }).add(ball(.045, 7, 5), c.c, x - Math.sin(r) * h, .46 + h, z); },
  steps(p, w, d, c) { const n = 3, across = w > d; for (let i = 0; i < n; i++) p.add(across ? block((w - .08) * (1 - i / n), .17, d - .08, .02) : block(w - .08, .17, (d - .08) * (1 - i / n), .02), [c.b, c.a, c.b][i], across ? (w - .08) * i / n / 2 : 0, i * .165, across ? 0 : -(d - .08) * i / n / 2); for (let i = 0; i < n; i++) p.add(across ? block((w - .08) / n - .06, .015, d * .5, .003) : block(w * .5, .015, (d - .08) / n - .06, .003), c.t1, across ? -(w - .08) / 2 + (w - .08) * (i + .5) / n : 0, (across ? i : n - 1 - i) * .165 + .17, across ? 0 : -(d - .08) / 2 + (d - .08) * (i + .5) / n); },
  post(p, w, d, c, n) { p.add(block(.88, .14, .88), shade(c.b, .75)).add(block(.62, .28, .62, .05), c.a, 0, .14, 0).add(block(.8, .09, .8, .03), c.b, 0, .42, 0).add(block(.56, .02, .56, .01), shade(c.b, .7), 0, .505, 0); if (n % 2) p.add(ball(.23, 14, 9), c.a, 0, .7, 0, { smooth: true }).add(tube(.17, .2, .06, 14), c.t2, 0, .5, 0); else { p.add(tube(.2, .15, .18, 12), c.t1, 0, .51, 0, { smooth: true }); for (let i = 0; i < 6; i++) p.add(ball(.115, 8, 6), i % 2 ? c.leaf : shade(c.leaf, .7), Math.cos(i * 1.05) * .13, .74 + (i % 3) * .03, Math.sin(i * 1.05) * .13, { smooth: true }); } },
  sofa(p, w, d, c) {      // the back is at the back, or on the left when it stands deep
    const deep = d > w, L = Math.max(w, d) - .1, box = (l, h, b, r) => (deep ? block(b, h, l, r) : block(l, h, b, r)), put = (g, hex, along, y, out) => (deep ? p.add(g, hex, out, y, along) : p.add(g, hex, along, y, out));
    put(box(L, .24, .84), c.b, 0, 0, 0); put(box(L, .56, .24, .06), c.a, 0, 0, -.32); for (const s of [-1, 1]) put(box(.18, .4, .84, .06), c.a, s * (L / 2 - .08), 0, 0);
    const n = Math.max(1, Math.round(L)); for (let i = 0; i < n; i++) put(box((L - .4) / n - .02, .13, .54, .05), c.t1, (i - (n - 1) / 2) * (L - .4) / n, .23, .12);
  },
  table(p, w, d, c, n) { p.add(block(w - .1, .4, d - .1), c.b).add(block(w - .04, .06, d - .04, .02), c.c, 0, .4, 0); for (const [i, h] of [c.t1, c.t2, c.a].entries()) p.add(block(.4 - i * .04, .06, .3, .01), h, -.1, .46 + i * .06, .04, { ry: n + i * .25 }); p.add(tube(.07, .05, .12, 9), c.t3, .26, .46, -.18, { smooth: true }); },
  counter(p, w, d, c, n) {
    p.add(block(w - .08, .42, d - .1), c.b, 0, 0, -.01).add(block(w - .02, .07, d - .02, .02), c.t3, 0, .42, 0);
    const m = Math.round(w); for (let i = 0; i < m; i++) p.add(block(.7, .3, .03, .01), c.a, (i - (m - 1) / 2) * .92, .06, d / 2 - .065).add(block(.2, .03, .03, .005), c.c, (i - (m - 1) / 2) * .92, .27, d / 2 - .04);
    p.add(tube(.17, .13, .15, 14), c.t1, -w * .2, .49, -.05, { smooth: true }).add(tube(.14, .14, .012, 14), c.t2, -w * .2, .635, -.05); if (n % 2 || w > 1) p.add(ball(.085), c.t2, w * .24, .56, .1, { smooth: true }).add(ball(.085), c.a, w * .24 - .14, .56, 0, { smooth: true });
  },
  stove(p, w, d, c) { p.add(block(.9, .46, .88), c.a).add(block(.92, .04, .9, .01), c.c, 0, .46, 0).add(block(.6, .24, .03, .01), c.c, 0, .08, .44).add(block(.5, .03, .04, .005), c.t3, 0, .34, .45); for (const x of [-.2, .2]) for (const z of [-.2, .2]) p.add(tube(.13, .13, .02, 14), 0x23232b, x, .5, z); p.add(tube(.15, .14, .14, 14), c.t1, .2, .52, .2, { smooth: true }).add(block(.24, .03, .05, .005), c.c, .44, .6, .2); },
  crate(p, w, d, c, n) { p.add(block(w - .16, .4, d - .16), c.c); for (const y of [.03, .17, .31]) p.add(block(w - .08, .11, d - .08, .015), y === .17 ? c.a : c.b, 0, y, 0); for (let i = 0; i < 5 * w * d; i++) p.add(ball(.1, 8, 6), i % 3 ? c.t1 : c.t2, ((i * .37 + n * .1) % 1 - .5) * (w - .4), .44, ((i * .61) % 1 - .5) * (d - .4), { smooth: true }); },
  barrel(p, w, d, c) { const m = Math.round(w), k = Math.round(d); for (let i = 0; i < m; i++) for (let j = 0; j < k; j++) { const x = i - (m - 1) / 2, z = j - (k - 1) / 2; p.add(tube(.42, .38, .24, 14), c.a, x, 0, z).add(tube(.38, .42, .24, 14), c.b, x, .24, z); for (const y of [.06, .37]) p.add(tube(.415, .415, .05, 14), c.c, x, y, z); p.add(tube(.31, .31, .02, 14), shade(c.b, .75), x, .475, z); } },
  trunk(p, w, d, c) { p.add(block(w - .1, .3, d - .14), c.b).add(block(w - .06, .2, d - .1, .09), c.a, 0, .3, 0); const n = Math.max(2, Math.round(w * 2)); for (let i = 0; i < n; i++) p.add(block(.07, .515, d - .08, .09), c.c, (i - (n - 1) / 2) * (w - .3) / (n - 1), 0, 0); p.add(block(.13, .13, .04, .01), c.t2, 0, .24, d / 2 - .06); },
  boxes(p, w, d, c, n) { p.add(block(w - .12, .34, d - .12), c.a).add(block(w - .11, .015, .12, .002), c.t3, 0, .34, 0).add(block(.5, .24, .46), c.b, -w * .1, .345, -.02, { ry: .3 + n * .2 }).add(block(.1, .012, .47, .002), c.t3, -w * .1, .585, -.02, { ry: .3 + n * .2 }); },
  books(p, w, d, c, n) { p.add(block(w - .14, .1, d - .14), c.c); for (let i = 0; i < 6; i++) p.add(block((w - .34) - (i % 3) * .05, .075, d - .4 - (i % 2) * .08, .012), [c.a, c.t1, c.b, c.t2][(i + n) % 4], (i % 2) * .04, .1 + i * .075, 0, { ry: ((i * 7 + n) % 5 - 2) * .09 }); },
  roll(p, w, d, c) { const across = w >= d, L = Math.max(w, d) - .1; for (const [y, s, h] of [[.2, -.2, c.a], [.2, .2, c.b], [.46, 0, c.t1]]) { const t = new T.CylinderGeometry(.2, .2, L - (y > .3 ? .2 : 0), 12); p.add(t, h, across ? 0 : s, y, across ? s : 0, across ? { rz: Math.PI / 2 } : { rx: Math.PI / 2 }); if (!across) p.add(new T.CircleGeometry(.12, 12), c.t3, s, y, L / 2 + .004 - (y > .3 ? .1 : 0)); } },
  vase(p, w, d, c, n) { p.add(block(.82, .12, .82), c.b).add(block(.62, .22, .62, .03), c.a, 0, .12, 0).add(block(.76, .07, .76, .02), c.b, 0, .34, 0).add(ball(.17, 14, 9), n % 2 ? c.t1 : c.t2, 0, .55, 0, { smooth: true }).add(tube(.1, .06, .14, 12), n % 2 ? c.t1 : c.t2, 0, .68, 0, { smooth: true }); },
};
const SETS = [
  { one: ['drawers', 'toys', 'pouf'], wide: ['bed'], deep: ['bed'] }, { one: ['umbrellas', 'plant', 'drawers'], wide: ['bench', 'drawers'], deep: ['bench'] },
  { one: ['post'], wide: ['steps'], deep: ['steps'] }, { one: ['table', 'sofa', 'plant'], wide: ['sofa'], deep: ['sofa'] },
  { one: ['stove', 'counter', 'crate'], wide: ['counter'], deep: ['crate'] }, { one: ['barrel', 'plant', 'crate'], wide: ['bench'], deep: ['barrel'] },
  { one: ['vase', 'pouf'], wide: ['sofa'], deep: ['bench'] }, { one: ['boxes', 'books', 'trunk'], wide: ['trunk'], deep: ['roll'] },
];
export function colours(look) { const [a, b, c] = look.wall, [t1, t2, t3] = look.trim; return { a, b, c: shade(c, .62), t1, t2, t3, leaf: look.leaf || 0x4fa36a }; }
export const piece = (name, p, w, d, c, n = 0) => F[name](p, w, d, c, n);
export function furnish(p, room, n, look, at) {      // two blocked squares side by side share one piece
  const list = [], used = new Set(), c = colours(look), set = SETS[n], wall = i => room.g[i] === '#' && !used.has(i);
  for (let i = 0; i < room.g.length; i++) {
    if (!wall(i)) continue;
    const v = (i * 5 + (i / room.w | 0) * 3), right = (i + 1) % room.w && wall(i + 1), below = i + room.w < room.g.length && wall(i + room.w);
    const [x, z] = at(i), from = p.pos.length; used.add(i);
    if (right) { used.add(i + 1); p.at(x + .5, 0, z); F[set.wide[v % set.wide.length]](p, 2, 1, c, v); }
    else if (below) { used.add(i + room.w); p.at(x, 0, z + .5); F[set.deep[v % set.deep.length]](p, 1, 2, c, v); }
    else { p.at(x, 0, z); F[set.one[v % set.one.length]](p, 1, 1, c, v); }
    // Not so tall that it hides the square behind it: at most .15 of that square. The camera sees a height of 1 as .484 of a square.
    const back = at(i)[1] - .65; let low = 1; for (let j = from; j < p.pos.length; j += 3) low = Math.min(low, (p.pos[j + 2] - back) / (Math.max(.01, p.pos[j + 1]) * .484));
    for (let j = from; j < p.pos.length; j += 3) p.pos[j + 1] *= low;
    list.push({ cells: right ? [i, i + 1] : below ? [i, i + room.w] : [i], from, to: p.pos.length });
  }
  p.at(0, 0, 0); return list;      // which numbers of the pile belong to which squares
}

// ---- the floor of one square: one plain slab, light and dark in turn. No seams inside a square: every line on the floor is a border. ----
export function floorTile(p, x, z, dark) { p.add(block(.975, .1, .975, .012), dark ? 0xe0e0e0 : 0xffffff, x, -.1, z); }

// ---- the two doors ----
// Both lie flat on their own square, the same arch with a picture of the one who has to stand there. So nothing stands in front of the square behind.
// The arch ends a little above the front edge: what stands on the square in front can never reach it.
const arch = k => { const r = .4 - k, s = new T.Shape(); s.moveTo(-r, -.29 + k); s.lineTo(r, -.29 + k); s.lineTo(r, .05); s.absarc(0, .05, r, 0, Math.PI, false); s.closePath(); return new T.ShapeGeometry(s, 14); };
export function doorModel(hers) {
  const g = new T.Group(), rim = hers ? PIECE.ring : PIECE.kid, pane = hers ? 0x0b0820 : PIECE.door, fig = hers ? 0x2b1c5c : 0x17877f, low = { rx: -Math.PI / 2 };
  const flatOn = (p, geo, hex, y) => p.add(geo, hex, 0, y, 0, low), ring = flatOn(new Pile(), arch(0), 0xffffff, .013).mesh(glow(rim));
  const p = flatOn(flatOn(new Pile(), arch(.065), hers ? 0x3a1d6e : 0x1c7d78, .0145), arch(.085), pane, .016);
  const dot = (x, y, rx, ry, hex, up = .018, rz = 0) => p.add(new T.CircleGeometry(1, 20).scale(rx, ry, 1).rotateZ(rz), hex, x, up, -y, low);
  const him = (k, hex, up) => { dot(0, .1, .15 + k, .135 + k, hex, up); p.add(new T.ShapeGeometry(new T.Shape([[-.17 - k, -.19 - k], [.17 + k, -.19 - k], [.07 + k, .04], [-.07 - k, .04]].map(q => new T.Vector2(...q)))), hex, 0, up, 0, low); if (hers) { dot(.04, .27, .025 + k, .06 + k, hex, up, -.4); dot(-.045, .255, .02 + k, .05 + k, hex, up, .5); } else for (const [x, y] of [[-.09, .18], [0, .215], [.09, .18]]) dot(x, y, .06 + k, .06 + k, hex, up); };
  if (hers) him(.02, PIECE.rim, .018);
  him(0, fig, .02);
  if (hers) for (const s of [-1, 1]) dot(s * .06, .1, .036, .046, 0xffffff, .022);
  g.add(ring, p.mesh(glow(0xffffff))); g.userData = { ring, rim: new T.Color(rim) }; return g;
}
// At her feet when she will not follow: two bars, like the sign for a pause.
export function stayModel() {
  const p = new Pile().add(new T.CircleGeometry(.15, 24), 0xffffff).add(new T.CircleGeometry(.125, 24), 0x7a1f45, 0, 0, .001); for (const s of [-1, 1]) p.add(new T.PlaneGeometry(.045, .13), 0xffffff, s * .042, 0, .002);
  const m = p.mesh(glow(0xffffff, .999, { depthTest: false })); m.renderOrder = 14; return m;
}

// ---- the wall behind the room and the floor around it ----
// at: where the window hangs. Nothing else hangs on that side.
export function backdrop(all, look, n, w, h, at = 0) {
  let p = all;
  const zb = -h / 2 - .1, far = shade(look.far, .62), dim = (x, y) => Math.max(.1, 1.1 - Math.hypot(x / (w * .9), (y - 1.4) / 4.5) ** 1.6 * .75);
  if (n === 5) for (let i = 0; i < 26; i++) { const y = i * .3 - 2, k = y < .9 ? .3 + i * .035 : Math.max(.3, 1 - (y - .9) * .14); p.quad([-20, y, zb - .6], [20, y, zb - .6], [20, y + .3, zb - .6], [-20, y + .3, zb - .6], shade(y < .9 ? 0x2a78ac : mix(far, 0x8fb0ff, .15), Math.min(1, k + .2))); }
  else for (let i = -26; i < 26; i++) for (let j = 0; j < 8; j++) {      // paper in stripes, darker away from the window
    const x = i * .42, y = j, tone = q => shade(i & 1 ? far : mix(far, look.trim[2], .05), q);
    p.quad([x, y, zb], [x + .42, y, zb], [x + .42, y + 1, zb], [x, y + 1, zb], [tone(dim(x, y)), tone(dim(x + .42, y)), tone(dim(x + .42, y + 1)), tone(dim(x, y + 1))]);
  }
  for (let i = -14; i < 14; i++) for (let j = -1; j < 14; j++) {      // the floor outside the squares
    const x = i * 1.3 + (j & 1) * .65, z = zb + j * .5, q = Math.max(.05, .52 - Math.max(0, Math.hypot(Math.max(0, Math.abs(x) - w / 2), Math.max(0, z - h / 2)) - .1) * .2) * (.88 + ((i * 7 + j * 13) & 3) * .05);
    if (z >= zb - .01) p.quad([x, -.17, z + .48], [x + 1.28, -.17, z + .48], [x + 1.28, -.17, z], [x, -.17, z], shade(mix(look.floor[0], look.sky[1], .25), q), [0, 1, 0]);
  }
  p.add(block(w + .22, .15, h + .22, .02), shade(look.trim[0], .4), 0, -.17, 0).add(block(w + .06, .1, h + .06, .01), shade(look.floor[0], .3), 0, -.105, 0);      // the edge under the squares
  if (n !== 5) p.add(block(40, .2, .06, .02), shade(look.trim[0], .5), 0, -.17, zb + .02).add(block(40, .05, .05, .01), shade(look.trim[0], .45), 0, .78, zb + .02);
  if (Math.abs(at) > .5 && n < 5) p = { add(g, hex, x, ...rest) { if (x * at <= 0) all.add(g, hex, x, ...rest); return p; } };
  const quiet = all.col.length, c = colours(look), wide = w / 2, shelf = (x, y, l) => p.add(block(l, .06, .2, .01), c.c, x, y, zb + .1);
  const frame = (x, y, a, b, hex) => p.add(block(a, b, .05, .02), c.c, x, y, zb + .03).add(block(a - .12, b - .12, .06, .01), hex, x, y + .06, zb + .035);
  const side = wide * .72;
  if (n === 0) { shelf(side, 1.35, .9); for (const [i, h] of [c.t1, c.a, c.t2].entries()) p.add(block(.1, .3 - i * .04, .14, .01), h, side - .28 + i * .12, 1.41, zb + .1); p.add(ball(.12), c.t1, side + .22, 1.53, zb + .1, { smooth: true }); frame(-side, 1.3, .55, .65, c.t2); }
  if (n === 1) { frame(-side, 1.15, .6, .75, c.t1); frame(-side + .75, 1.35, .45, .5, c.t2); p.add(block(1.1, .08, .05, .01), c.c, side, 1.5, zb + .03); for (const [i, h] of [c.a, c.t1, c.t2].entries()) p.add(block(.26, .55, .1, .05), shade(h, .8), side - .36 + i * .36, .97, zb + .08); }
  if (n === 2) { frame(-side, 1.15, .62, .9, c.t1); frame(side, 1.2, .55, .7, c.t2); for (const x of [-side + .62, side - .62]) for (let i = 0; i < 5; i++) p.add(ball(.09, 6, 5), i % 2 ? c.leaf : shade(c.leaf, .7), x + (i % 2) * .06, 1.7 - i * .15, zb + .1); }
  if (n === 3) for (const s of [-1, 1]) { const x = s * side; p.add(block(1.1, 1.5, .14, .02), c.c, x, .95, zb + .05); for (const y of [1.05, 1.52, 1.99]) for (let i = 0; i < 7; i++) p.add(block(.1, .26 + (i * 5 + y * 10 | 0) % 3 * .05, .12, .01), [c.a, c.t1, c.b, c.t2][(i * 3 + (y * 9 | 0)) % 4], x - .42 + i * .14, y, zb + .13); }
  if (n === 4) { shelf(side, 1.2, 1.2); shelf(side, 1.75, 1.2); for (let i = 0; i < 4; i++) p.add(tube(.09, .09, .2, 9), [c.t1, c.a, c.t2, c.t3][i], side - .42 + i * .28, i % 2 ? 1.26 : 1.81, zb + .12).add(tube(.1, .1, .04, 9), c.c, side - .42 + i * .28, i % 2 ? 1.46 : 2.01, zb + .12); for (const [i, r] of [.17, .14, .11].entries()) p.add(new T.CylinderGeometry(r, r, .05, 14), [c.t1, c.t2, c.t1][i], -side - .3 + i * .36, 1.3, zb + .08, { rx: Math.PI / 2 }).add(block(.035, .26, .03, .005), c.c, -side - .3 + i * .36, 1.42, zb + .08); p.add(block(1.2, .04, .04, .01), c.c, -side + .05, 1.68, zb + .06); }
  if (n === 5) {
    for (let i = -14; i <= 14; i++) p.add(block(.09, .62, .09, .02), c.b, i * .55, -.17, zb - .02); p.add(block(40, .08, .16, .02), c.a, 0, .44, zb - .02).add(block(40, .06, .08, .02), c.b, 0, .1, zb - .02);
    const x = side * .9; p.add(ball(1.1, 12, 6), 0x10304a, x, .35, zb - .35, { sy: .55, sz: .1 }).add(tube(.17, .28, 1.35, 12), 0xc9d6e6, x, .8, zb - .4).add(tube(.215, .24, .28, 12), 0xc4574f, x, 1.25, zb - .39).add(tube(.24, .24, .05, 12), 0x24364d, x, 2.13, zb - .38).add(tube(.13, .13, .22, 10), 0xffe6a0, x, 2.18, zb - .38).add(new T.ConeGeometry(.22, .2, 12), 0xc4574f, x, 2.5, zb - .38);
  }
  if (n === 6) for (const s of [-1, 0, 1]) { const x = s * wide * .75; if (s) for (const [k, hex, z] of [[.36, c.t2, .03], [.29, 0x8fb4e6, .045]]) p.add(block(k * 2, 1.05, .04, .01), hex, x, 1.0 + (.36 - k), zb + z).add(new T.CylinderGeometry(k, k, .04, 20, 1, false, -Math.PI / 2, Math.PI), hex, x, 2.05, zb + z + .02, { rx: Math.PI / 2, rz: Math.PI }).add(block(.05, .8, .01, .002), k < .3 ? 0xc4daff : hex, x - .1, 1.15, zb + z + .03, { rz: -.3 }); }
  if (n === 7) for (const s of [-1, 1]) { p.add(block(.24, 6, .2, .03), c.c, s * (wide + .15), -.2, zb + .1, { rz: s * .34 }); p.add(block(.18, 1, .18, .02), c.b, s * wide * .72, -.1, zb + .1); for (let i = 0; i < 3; i++) p.add(block(.5 - i * .1, .24, .2, .02), [c.a, c.t1, c.b][i], s * wide * .62, .84 + i * .24, zb + .12); }
  for (let i = quiet; i < all.col.length; i++) all.col[i] *= .5;      // what hangs there is quieter than the room
}
// A window with the night in it: [x, sill height, width, height] and a kind. Its size is set when the screen is known.
export function windowModel(look, kind, dot) {
  const g = new T.Group(), p = new Pile(), c = colours(look), night = 0x243a86, deep = 0x0d1440, wood = mix(c.a, 0xffffff, .15);
  if (kind === 'sky') { for (let i = 0; i < 22; i++) p.add(new T.CircleGeometry(.018 + (i % 3) * .007, 6), 0xdfe9ff, ((i * .618) % 1 - .5) * 6, .3 + (i * .37) % 1 * 2.2, -.45); }
  else if (kind === 'round') p.add(new T.CylinderGeometry(.58, .58, .08, 28), wood, 0, .55, 0, { rx: Math.PI / 2 }).add(new T.CircleGeometry(.5, 28), night, 0, .55, .045);
  else {
    p.add(block(1.16, 1.12, .08, .02), wood, 0, -.06, 0).quad([-.5, 0, .045], [.5, 0, .045], [.5, 1, .045], [-.5, 1, .045], [night, night, deep, deep]);
    if (kind === 'arch') p.add(new T.CylinderGeometry(.58, .58, .08, 24, 1, false, -Math.PI / 2, Math.PI), wood, 0, 1.0, 0, { rx: Math.PI / 2, rz: Math.PI }).add(new T.CircleGeometry(.5, 24, 0, Math.PI), deep, 0, 1, .045);
    p.add(block(1.3, .07, .2, .02), wood, 0, -.1, .06);
  }
  if (kind !== 'sky') { for (let i = 0; i < 9; i++) p.add(new T.CircleGeometry(.009 + (i % 3) * .004, 6), 0xdfe9ff, ((i * .618 + .1) % 1 - .5) * .7, .24 + (i * .37) % 1 * .6, .05); p.add(block(.04, 1, .03, .005), wood, 0, .03, .06).add(block(.96, .04, .03, .005), wood, 0, .5, .06); }
  const [mx, my, mz, r] = kind === 'sky' ? [-1.3, 1.5, -.42, .26] : [.2, .72, .052, .13];
  p.add(new T.CircleGeometry(r, 24), 0xf4f6ff, mx, my, mz).add(new T.CircleGeometry(r * .22, 10), 0xd3dcf5, mx - r * .3, my + r * .2, mz + .001).add(new T.CircleGeometry(r * .15, 10), 0xd3dcf5, mx + r * .35, my - r * .3, mz + .001);
  if (kind === 'curtain') for (const s of [-1, 1]) for (let i = 0; i < 3; i++) p.add(tube(.075, .1 + i * .012, 1.28, 8), i % 2 ? c.a : c.b, s * (.68 - i * .11), -.14, .13, { smooth: true });
  if (kind === 'curtain') p.add(new T.CylinderGeometry(.025, .025, 1.75, 8), c.c, 0, 1.16, .13, { rz: Math.PI / 2 });
  g.add(p.mesh(new T.MeshBasicMaterial({ color: 0xffffff })));
  const halo = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ color: 0x8fb0ff, map: dot, transparent: true, opacity: .55, blending: T.AdditiveBlending, depthWrite: false })); halo.position.set(mx, my, mz + .01); halo.scale.setScalar(r * 9); g.add(halo);
  g.userData.halo = halo; return g;
}

// Specks: some hang in the air all the time, the rest are for a burst.
export function dustModel(dot, air = 20, spare = 36) {
  const n = air + spare, pos = new Float32Array(n * 3).fill(-50), col = new Float32Array(n * 3), bits = Array.from({ length: n }, () => ({ life: 0 })); let next = air;
  const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('color', new T.BufferAttribute(col, 3));
  const m = new T.Points(geo, new T.PointsMaterial({ color: 0xffffff, map: dot, vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false, sizeAttenuation: false, size: 7 })); m.frustumCulled = false; m.renderOrder = 12;
  m.userData = {
    burst(x, y, z, hex, count = 14, power = 1) { const c = rgb(hex); for (let i = 0; i < count; i++) { const a = i * 2.4, b = bits[next]; Object.assign(b, { life: 1, x, y, z, vx: Math.cos(a) * (.5 + i % 3 * .35) * power, vy: (1.3 + i % 4 * .35) * power, vz: Math.sin(a) * (.4 + i % 3 * .25) * power, c }); next = next + 1 < n ? next + 1 : air; } },
    move(dt, time, w, h) {
      for (let i = 0; i < n; i++) {
        const b = bits[i]; let k;
        if (i < air) { const s = i * 7.3; pos.set([((i * .618) % 1 - .5) * (w + 1) + Math.sin(time * .21 + s) * .35, .25 + ((i * .377 + time * .016) % 1) * 2.4, ((i * .271) % 1 - .5) * (h + .6) + Math.cos(time * .17 + s) * .3], i * 3); k = .16 + .14 * Math.sin(time * .9 + s); col.set([k * .8, k * .85, k], i * 3); }
        else if (b.life > 0) { b.life -= dt * 1.25; b.vy -= dt * 3.2; b.x += b.vx * dt; b.y = Math.max(.05, b.y + b.vy * dt); b.z += b.vz * dt; k = Math.max(0, b.life); pos.set([b.x, b.y, b.z], i * 3); col.set(b.c.map(v => v * k * 1.6), i * 3); if (!k) pos[i * 3 + 1] = -50; }
      }
      geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true;
    },
  };
  return m;
}

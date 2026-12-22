import * as T from '../kitchen/vendor/r187/three.module.js';

// The cage: three lanes across, four rows deep, seen from behind our goal.
// Everything is built from boxes, cylinders and spheres here; no files.
export const hair = ['#ff5a4e','#7b4bff','#1d2a44','#ff9a1f','#12b886'];   // one per squad member
export const kits = { sun:'#ffd23f', coral:'#ff7a6b', mint:'#5ff0c0', violet:'#b79bff', snow:'#f4f7ff' };
export const theirs = ['#e94f64','#5b6cff','#ff8a2a','#b25cff','#22c7d6','#20263a'];
const W = 900, H = 720, GAP = 1.75, LANE = 2.15;
export const spot = (lane, row, side = 0) => [(lane - 1) * LANE + (side ? .42 : -.42), (1.5 - row) * GAP];

export function pitch(canvas) {
  const gl = canvas.getContext('webgl2', { antialias:true, alpha:false });
  if (!gl) return null;
  const renderer = new T.WebGLRenderer({ canvas, context:gl, antialias:true });
  renderer.setSize(W, H, false);
  const scene = new T.Scene();
  scene.background = new T.Color('#15233f');
  const camera = new T.OrthographicCamera(-3.95, 3.95, 3.16, -3.16, .1, 60);
  camera.position.set(0, 9.4, 9.4);
  camera.lookAt(0, .25, -.1);
  scene.add(new T.HemisphereLight(0xffffff, 0x5b7fb0, 1.9));
  const sun = new T.DirectionalLight(0xfff1cf, 1.6);
  sun.position.set(-3, 8, 5);
  scene.add(sun);

  const flat = c => new T.MeshStandardMaterial({ color:c, roughness:1, flatShading:true });
  const lit = c => new T.MeshBasicMaterial({ color:c });
  const box = new T.BoxGeometry(1, 1, 1), ball = new T.IcosahedronGeometry(1, 1), tube = new T.CylinderGeometry(1, 1, 1, 14);
  const cone = new T.ConeGeometry(1, 1, 4), hoop = new T.TorusGeometry(1, .09, 6, 28);
  const put = (geo, mat, x, y, z, sx, sy = sx, sz = sx, parent = scene) => {
    const m = new T.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    parent.add(m);
    return m;
  };
  // Ground, stripes, lines, boards and two small goals.
  put(box, flat('#1d3260'), 0, -.2, 0, 12, .2, 12);
  for (let r = 0; r < 4; r++) put(box, flat(r % 2 ? '#3fc06d' : '#36ad62'), 0, -.05, (1.5 - r) * GAP, 6.9, .1, GAP);
  for (const z of [-2, 2]) put(box, flat('#2f9c58'), 0, -.05, z * GAP - Math.sign(z) * .07, 6.9, .1, .14);
  const line = lit('#f3fff6');
  for (const z of [-2 * GAP, 0, 2 * GAP]) put(box, line, 0, .012, z, 6.9, .012, .05);
  for (const x of [-3.45, 3.45]) put(box, line, x, .012, 0, .05, .012, 4 * GAP);
  for (const x of [-LANE / 2, LANE / 2]) for (let i = -7; i < 8; i++) put(box, lit('#8fe3a8'), x, .012, i * .46, .035, .012, .2);
  put(hoop, line, 0, .012, 0, .7, .7, .3).rotation.x = Math.PI / 2;
  for (const x of [-3.62, 3.62]) put(box, flat('#f4b63f'), x, .16, 0, .14, .42, 4 * GAP + .3);
  const goals = [];
  for (const end of [1, -1]) {
    const z = end * (2 * GAP + .22), g = new T.Group();
    scene.add(g);
    for (const x of [-.95, .95]) put(tube, lit('#ffffff'), x, .42, z, .055, .84, .055, g);
    put(tube, lit('#ffffff'), 0, .84, z, .055, 1.9, .055, g).rotation.z = Math.PI / 2;
    put(box, new T.MeshBasicMaterial({ color:'#dff1ff', transparent:true, opacity:.28 }), 0, .42, z + end * .2, 1.9, .84, .36, g);
    goals.push(g);
  }
  for (let i = 0; i < 26; i++) {   // a little crowd behind the far board
    const x = -3.3 + (i % 13) * .55 + (i > 12 ? .27 : 0), z = -2 * GAP - .95 - (i > 12 ? .45 : 0);
    put(ball, flat(['#ff7a6b','#ffd23f','#7fd6ff','#f4f7ff','#b79bff'][i % 5]), x, .32 + (i > 12 ? .25 : 0), z, .2);
  }

  function figure(shirt, top, skin) {
    const g = new T.Group();
    const body = flat(shirt), headTop = flat(top);
    put(box, flat('#1d2a44'), -.11, .16, 0, .15, .32, .17, g);
    put(box, flat('#1d2a44'), .11, .16, 0, .15, .32, .17, g);
    put(tube, body, 0, .56, 0, .25, .5, .2, g);
    put(box, body, -.31, .6, 0, .12, .34, .14, g);
    put(box, body, .31, .6, 0, .12, .34, .14, g);
    put(ball, flat(skin), 0, .99, 0, .2, .21, .2, g);
    put(ball, headTop, 0, 1.07, -.03, .205, .15, .205, g);
    g.userData = { body, headTop };
    scene.add(g);
    return g;
  }
  const skins = ['#f1c7a3','#c98d64','#e8b48c','#8d5a3b','#f6d7bd'];
  const us = [0, 1, 2].map(i => figure('#ffd23f', hair[i], skins[i]));
  const them = [0, 1, 2].map(i => figure('#e94f64', '#2a2238', skins[(i + 2) % 5]));
  const bal = put(ball, flat('#ffffff'), 0, .16, 0, .15);
  const shadow = put(tube, new T.MeshBasicMaterial({ color:'#0d3a22', transparent:true, opacity:.45 }), 0, .012, 0, .17, .01, .17);
  const rings = [0, 1, 2, 3, 4, 5, 6].map(() => {
    const m = put(hoop, new T.MeshBasicMaterial({ color:'#fff' }), 0, .03, 0, .46, .46, .5);
    m.rotation.x = Math.PI / 2;
    return m;
  });
  const arrows = [...Array(10)].map(() => {
    const g = new T.Group(), mat = new T.MeshBasicMaterial({ color:'#fff' });
    const shaft = put(box, mat, 0, 0, 0, 1, .02, .11, g), head = put(cone, mat, 0, 0, 0, .2, .3, .2, g);
    head.scale.set(.2, .34, .04);
    head.rotation.set(Math.PI / 2, 0, -Math.PI / 2);
    scene.add(g);
    return { g, mat, shaft, head };
  });

  const v = new T.Vector3();
  // view: { kit, team, on:[ids], mine:[[x,z]..], opp:[[x,z]..], ball:[x,y,z], rings:[{x,z,color}], arrows:[{from,to,color}], hop:[..6], time }
  function draw(view) {
    for (const [i, f] of us.entries()) {
      f.userData.body.color.set(view.kit);
      f.userData.headTop.color.set(hair[view.on[i]]);
      f.position.set(view.mine[i][0], Math.abs(Math.sin(view.time * 7 + i)) * (view.hop?.[i] || 0) * .16, view.mine[i][1]);
      f.rotation.y = Math.PI;
    }
    for (const [i, f] of them.entries()) {
      f.userData.body.color.set(view.team);
      f.position.set(view.opp[i][0], Math.abs(Math.sin(view.time * 7 + i + 2)) * (view.hop?.[i + 3] || 0) * .16, view.opp[i][1]);
    }
    bal.position.set(view.ball[0], .16 + view.ball[1], view.ball[2]);
    shadow.position.set(view.ball[0], .012, view.ball[2]);
    for (const [i, r] of rings.entries()) {
      const spec = view.rings[i];
      r.visible = Boolean(spec);
      if (spec) { r.position.set(spec.x, .03, spec.z); r.material.color.set(spec.color); r.scale.setScalar(spec.size || .46); }
    }
    for (const [i, a] of arrows.entries()) {
      const spec = view.arrows[i];
      a.g.visible = Boolean(spec);
      if (!spec) continue;
      const [x0, z0] = spec.from, [x1, z1] = spec.to, dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz) || .01;
      a.mat.color.set(spec.color);
      a.g.position.set((x0 + x1) / 2, .05 + i * .002, (z0 + z1) / 2);
      a.g.rotation.y = -Math.atan2(dz, dx);
      a.shaft.scale.set(Math.max(.01, len - .3), .02, spec.thin ? .06 : .11);
      a.shaft.position.x = -.15;
      a.head.position.x = len / 2 - .15;
    }
    renderer.render(scene, camera);
  }
  // Where a pitch point lands on the canvas, as fractions of its width and height.
  function at(x, y, z) {
    v.set(x, y, z).project(camera);
    return [(v.x + 1) / 2, (1 - v.y) / 2];
  }
  return { draw, at };
}

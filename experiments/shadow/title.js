// The scene behind the menu: a night lamp throws the child's shadow on the wall, and the shadow does what it likes.
// When the child looks round, she stands still like any shadow.
import * as T from '../kitchen/vendor/r187/three.module.js';
import { LOOKS, PIECE } from './looks.js';
import { Pile, block, mat, glow, mix, shade, kidModel, shadeModel, tieModel, dustModel, windowModel, piece, colours, floorTile, face } from './models.js';

const ease = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
const WALL = -1.15, HER = [.95, WALL + .1], KID = [-.35, .15], LAMP = [-1.35, .75];

export function titleScene(dot) {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(26, 1, 2, 30), look = LOOKS[0];
  scene.add(new T.HemisphereLight(0xc9ccff, 0x4a3a8a, 1.5));
  const lamp = new T.PointLight(0xffb45a, 14, 9, 1.6); lamp.position.set(LAMP[0], .75, LAMP[1] + .15); scene.add(lamp);
  const set = new Pile(), floor = new Pile(), c = colours(look);
  for (let i = -16; i < 16; i++) for (let j = 0; j < 7; j++) { const x = i * .4, hex = shade(i & 1 ? look.far : mix(look.far, look.trim[2], .1), .8); set.quad([x, j * .6, WALL], [x + .4, j * .6, WALL], [x + .4, j * .6 + .6, WALL], [x, j * .6 + .6, WALL], hex); }
  set.add(block(14, .16, .06, .02), mix(look.far, 0xffffff, .3), 0, 0, WALL + .03);
  for (let x = -6; x <= 6; x++) for (let z = -1; z <= 3; z++) floorTile(floor, 'board', x, z + .35, x * 5 + z);
  set.at(2.35, 0, -.35, 0); piece('toys', set, 1, 1, c, 1); set.at(-2.15, 0, -.6, 0); piece('drawers', set, 1, 1, c); set.at(0, 0, 0);
  // The lamp stands on the floor in front of the child.
  set.add(new T.CylinderGeometry(.13, .17, .06, 14), c.c, LAMP[0], .03, LAMP[1]).add(new T.CylinderGeometry(.03, .03, .4, 8), c.c, LAMP[0], .24, LAMP[1]);
  const paper = new T.Mesh(new T.CylinderGeometry(.15, .26, .3, 16, 1, true), glow(0xffd486)); paper.position.set(LAMP[0], .56, LAMP[1]);
  const bright = (w, h, x, y, z, hex, k, flat) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: hex, map: dot, transparent: true, opacity: k, blending: T.AdditiveBlending, depthWrite: false })); if (flat) m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); scene.add(m); return m; };
  const glows = [bright(4.6, 4.4, HER[0] - .15, 1.15, WALL + .02, 0xffa04a, 1), bright(4.2, 3, LAMP[0] + .5, .012, LAMP[1] - .1, 0xff9a3c, .6, true), bright(1.7, 1.7, LAMP[0], .56, LAMP[1] + .2, 0xffc070, .7)];
  const night = windowModel(look, 'curtain', dot); night.scale.setScalar(1.05); night.position.set(-1.35, 1.12, WALL + .04);
  const kid = kidModel(), she = shadeModel(), tie = tieModel(), dust = dustModel(dot, 18, 1); kid.position.set(KID[0], 0, KID[1]); kid.scale.setScalar(1.15); kid.userData.lean.rotation.x = -.08;
  she.position.set(HER[0], .02, HER[1]); she.scale.setScalar(1.95); tie.material.opacity = 1;
  scene.add(set.mesh(mat(0xffffff)), floor.mesh(mat(look.floor[1])), paper, night, kid, she, tie, dust);
  let bond = 2, hat = 'none', clock = 0;
  return {
    scene, camera,
    set(o) { bond = o.bond ?? bond; hat = o.hat ?? hat; dust.material.size = 7 * Math.min(2, globalThis.devicePixelRatio || 1); },
    fit(w, h) {      // the child, the lamp and Shade are always in the picture
      const a = w / h, tan = Math.tan(13 * Math.PI / 180), d = Math.max(1.28 / tan, 2.0 / (tan * a)); camera.aspect = a;
      camera.position.set(0, 1.55 + d * .1, d - .3); camera.lookAt(0, 1.02, -.4); camera.updateProjectionMatrix();
    },
    frame(dt, time, still) {
      clock = still ? 1.2 : (clock + dt) % 9; const caught = still ? 0 : ease((clock - 5.6) * 6) * (1 - ease((clock - 7.9) * 3)), free = 1 - caught, t = still ? 0 : time, u = she.userData, k = kid.userData;
      for (const [i, m] of glows.entries()) m.material.opacity = [1, .6, .7][i] * (1 + Math.sin(t * 7) * .012 + Math.sin(t * 2.9) * .02);
      k.turn.rotation.y = .12 + 1.75 * ease((clock - 5.3) * 5) * (1 - ease((clock - 7.6) * 4)); k.head.rotation.z = Math.sin(t * 1.3) * .03; k.arms.forEach((a, n) => { a.rotation.z = (n ? 1 : -1) * .35; }); k.body.scale.y = 1 + Math.sin(t * 2.4) * .012;
      const sway = Math.sin(t * 2.6) * free;
      u.up.rotation.z = sway * .07; u.up.position.x = sway * .05; u.up.scale.set(1, 1 + Math.sin(t * 5.2) * .02 * free, 1); u.head.rotation.z = -sway * .12; u.head.position.x = sway * .02;
      u.arms[1].rotation.z = .3 + free * (2.0 + Math.sin(t * 9) * .4); u.arms[0].rotation.z = -.3 - free * .5;
      const shut = time % 3.9 > 3.78 && !still ? .12 : 1; u.eye.scale.y = u.pupil.scale.y = shut; u.eye.visible = u.pupil.visible = true;
      u.pupil.position.x = -.028 * (1 - 2 * caught); u.pupil.position.y = -.02 * free; u.lids.forEach((l, n) => { l.position.y = .115 - caught * .05 + (bond > 2 ? .07 * free : 0); l.rotation.z = 0; });
      face(she, caught > .5 ? 1 : 3, hat);
      // From the child's feet over the floor to the foot of the wall.
      tie.userData.pull(KID[0], KID[1] + .02, HER[0] + u.up.position.x * 2, WALL + .05, .05 + Math.sin(t * 1.6) * .03, 1.9);
      dust.visible = !still; if (!still) dust.userData.move(dt, time, 4, 2);
    },
  };
}

import { lightView, surface } from '../../cast/light3d.js';
import { bird3d } from '../../cast/bird3d.js';
import { distance, depthAt } from './optics.js';

// The wick camera and the spectator camera see the same cloth. Place
// each cutout on the ray from the actual flame to the judged shadow.
// Reject a change of aspect ratio as a reason to change the hand game.
export function rig(frame, g, time, stage, backdrop, motion) {
  const { w, h, hud, set } = frame;
  const { px, py, unit, radius } = stage;
  if (!set.layers.size) {
    set.begin(w, h, time);
    bird3d(set, 0, 0, unit, .1, 1, 0, 0);
    for (const id of ['string', 'handle', 'stick']) set.bar(id, 0, 0, 1, 1, 1, .1);
    for (const part of ['tail', 'body', 'jaw', 'head'])
      set.paper(part, part, 0, 0, unit, .1, 0, { ax: 86, ay: 56 });
    set.paper('moon', 'moon', 0, 0, unit, .1);
  }
  set.begin(w, h, time);
  set.cloth(
    0,
    0,
    w,
    h,
    () =>
      surface(w * hud, h * hud, (c) => {
        c.scale(hud, hud);
        backdrop(c, w, h, false);
      }),
    motion ? 0.14 : 0,
    time
  );
  const d = distance(g.hand.y);
  set.candle(g.hand.x * w, g.hand.y * h - radius * 0.48, radius, 0, time, 1.1 - d * 0.4);
  const first = g.light.shadows[0];
  set.cone(px(first.x), py(first.y), unit * (g.light.solo ? 0.115 : 0.28));
  const wick = set.lamp.position,
    eye = set.camera.position;
  for (const a of g.light.shadows) {
    if (g.light.solo && a.id === 'bird') continue;
    const depth = depthAt(d, a.z);
    const z = (depth * wick.z) / eye.z;
    const screen = (value, centre, lamp, camera) =>
      centre + ((value - centre) * (1 - depth) + depth * lamp - z * camera) / (1 - z);
    const x = screen(px(a.x), w * 0.5, wick.x, eye.x);
    const y = screen(py(a.y), h * 0.5, -wick.y, -eye.y);
    const r = (a.r * unit * (1 - depth)) / (1 - z);
    if (a.id === 'moon') {
      if (g.p.kind !== 'bite') set.bar('stick', x, y, x + r * 0.4, h * 0.5, 0.092 * r, depth - 0.004);
      set.paper('moon', 'moon', x, y, r, depth + 0.004, a.angle);
    } else if (a.id === 'bird') {
      set.bar('string', x, y, x + a.thread * unit, 0.06 * h, 1.5, depth - 0.01);
      bird3d(set, x, y, r, depth, -a.dir, -a.dir * a.angle, stage.wing(a));
    } else {
      const flip = a.dir;
      set.bar('handle', x + r * flip, y, x, h * 0.51, r * 0.13, depth - 0.012);
      const hinge = { flip, ax: 86, ay: 56 };
      for (const [part, delta, angle] of [
        ['tail', -0.016, 0],
        ['body', -0.009, 0],
        ['jaw', -0.003, -0.68 * a.open],
        ['head', 0, 0.31 * a.open],
      ]) {
        set.paper(part, part, x + 0.11 * r * flip, y + 0.28 * r, r, depth + delta, angle, hinge);
      }
    }
  }
  set.paper('hand', 'hand', w * g.hand.x, h * g.hand.y + radius, radius * (g.copy ? 1.2 : 1.65), 0.94, 1.25, {
    casts: false,
  });
}

export function backstage(canvas, scene, renderer) {
  return lightView(canvas, (frame, g, t) => scene(frame.c, g, t, frame.w, frame.h, frame), renderer);
}

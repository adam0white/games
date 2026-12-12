import { lightView, surface } from '../../cast/light3d.js';
import { bird3d } from '../../cast/bird3d.js';
import { cloth, drum } from './theatre.js';

// The public cloth takes only the upper part of the frame. All distances
// here are in CSS pixels on that cloth, including the shared jaw hinge.
export function paintCall({ set, w, h, hud }, height, p, t, reduced) {
  const { x, y, r, open, mx, my, mr, bx, by, drumX: u, drumY: v } = p;
  set.begin(w, h, t);
  set.cloth(
    0,
    0,
    w,
    height,
    () =>
      surface(w * hud, height * hud, (c) => {
        c.scale(hud, hud);
        cloth(c, w, height, false);
      }),
    reduced ? 0 : 0.22,
    t
  );
  set.candle(w * 0.076, height * 0.758, r * 0.34, 0.14, t, 0.95 + p.glow * 0.17);
  const hinge = { ax: 86, ay: 56 };
  set.bar('fox rod', x + r * 1.2, y, x + r * 1.64, height, r * 0.11, 0.047);
  set.paper('tail', 'tail', x, y, r, 0.066);
  set.paper('body', 'body', x, y, r, 0.082);
  set.paper('jaw', 'jaw', x, y, r, 0.101, -0.68 * open, hinge);
  set.paper('head', 'head', x, y, r, 0.122, 0.31 * open, hinge);
  if (!p.listening) set.bar('moon rod', mx, my, mx - r * 0.66, height, r * 0.09, 0.051);
  set.paper('moon', 'moon', mx, my, mr, 0.144, p.tilt);
  set.bar('thread', bx, 0, bx, by, 1.5, 0.137);
  bird3d(set, bx, by, r * 0.64, 0.162, -1, 0, p.wing);
  set.paper('drum', 'drum', u, v, r * 0.68, 0.21, 0, {
    draw: () => ({
      x: -111,
      y: -42,
      w: 222,
      h: 160,
      sheet: surface(444, 320, (c) => {
        c.scale(2, 2);
        c.translate(111, 42);
        drum(c);
      }),
    }),
  });
  const end = v - (0.18 + p.stick) * r;
  set.bar('stick', u - r * 0.92, v - r * 0.66, u, end, r * 0.082, 0.227);
  set.bar('tip', u, end - r * 0.11, u, end + r * 0.11, r * 0.21, 0.236);
  set.paper('caller', 'hand', p.hx, p.hy, p.grip, 0.31, p.angle);
}
export function litCall(canvas, draw, renderer) {
  return lightView(canvas, (frame, g, t = 0) => draw(frame, g, t), renderer);
}

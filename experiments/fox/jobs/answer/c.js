import { lightView, surface } from '../../cast/light3d.js';
import { bird3d } from '../../cast/bird3d.js';

// The play marks stay on the front sheet. The same pivot and sprite
// names as cast.fox keep the four paper parts registered in depth.
export function backstage(canvas, reduced, art, createRenderer) {
  return lightView(
    canvas,
    ({ set, c, w, h, hud }, g, t = 0) => {
      const p = art.pose(w, h, g, reduced ? 0 : t);
      const { r, fx, fy, mx, my, bx, by, open, wing, time } = p;
      const scale = Math.min(1.5, hud);
      set.begin(w, h, time);
      set.cloth(
        0,
        0,
        w,
        h,
        () =>
          surface(w * scale, h * scale, (b) => {
            b.scale(scale, scale);
            art.backdrop(b, w, h, true);
          }),
        reduced ? 0 : 0.15,
        time
      );
      set.candle(0.5 * w, 0.352 * h, 0.32 * r, 0.16 * Math.sin(time * 2), time, 0.69);
      set.cone(mx, my, 2.05 * r);
      set.bar('moonRod', mx, my, mx - r * 0.6, h * 0.39, 2.6, 0.061);
      set.paper('moon', 'moon', mx, my, r, 0.075);
      set.bar('foxRod', fx + r, fy + 0.4 * r, fx + 1.2 * r, h * 0.4, 3, 0.093);
      for (const [i, part] of ['tail', 'body', 'jaw', 'head'].entries()) {
        const angle = part === 'jaw' ? -0.68 * open : part === 'head' ? 0.31 * open : 0;
        set.paper(part, part, fx, fy, r * 0.63, 0.108 + 0.008 * i, angle, { ax: 86, ay: 56 });
      }
      set.bar('thread', bx, by, bx + 0.4 * r, 0, 1, 0.14);
      bird3d(set, bx, by, 0.44 * r, 0.152, 1, 0, wing);
      set.paper('left', 'hand', mx - 0.57 * r, 0.38 * h, 0.53 * r, 0.24, 1.2);
      set.paper('right', 'hand', fx + 1.1 * r, 0.38 * h, 0.53 * r, 0.29, 1.1, { flip: -1 });
      art.overlay(c, g, p);
    },
    createRenderer
  );
}

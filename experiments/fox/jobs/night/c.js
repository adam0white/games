import { lightView, surface } from '../../cast/light3d.js';

// Same nose and moon in cloth coordinates. The wick follows the moon.
// Keep the lantern light on the front of the paper and the path behind it.
export function backstage(canvas, paint, harbour, scenery, marks, engine) {
  return lightView(
    canvas,
    ({ set, c, w, h, hud }, g, t = 0) => {
      const p = paint(g, w, h, t);
      const { x, y, r, mx, my, m, flip, open, time } = p;
      const density = Math.min(1.4, hud);
      set.begin(w, h, time);
      set.cloth(
        0,
        0,
        w,
        h,
        () =>
          surface(w * density, h * density, (b) => {
            b.scale(density, density);
            harbour(b, w, h, true);
          }),
        p.reduced ? 0 : 0.19,
        time
      );
      set.light(mx, my + m * 0.44, m, p.bob, time, 0.93);
      set.film('path', 0, 0, w, h * 0.8, 0.012, [w * density, h * 0.8 * density], (b) => scenery(b, g, p));
      if (!g.hatch) set.paper('moon', 'moon', mx, my, m, 0.067, g.drift * 0.12, { pale: true });
      const top = y + 0.91 * r;
      set.bar('stick', x + flip * 1.64 * r, top + r, x + flip * 0.9 * r, h, 0.105 * r, 0.109);
      for (const [i, name] of ['tail', 'body', 'jaw', 'head'].entries()) {
        const angle = name === 'jaw' ? -0.68 * open : name === 'head' ? 0.31 * open : 0;
        set.paper(name, name, x, top, r, 0.12 + 0.009 * i, angle, { flip, ax: 86, ay: 56 });
      }
      set.paper('grip', 'hand', x + flip * 0.99 * r, 0.813 * h, r * 0.8, 0.24, 0.22, { flip });
      marks(c, g, p);
    },
    engine
  );
}

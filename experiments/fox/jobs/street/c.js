// Backstage uses the house's wick camera, cloth shadow map and paper
// hinges. The old and new beam prints separate only during a double.
import { lightView, surface } from '../../cast/light3d.js';
import { crowd } from '../../cast/index.js';

function actor(set, id, x, y, r, tilt, open, gap, alpha) {
  const pivot = { flip: -1, ax: 86, ay: 56, opacity: alpha };
  for (const [j, name] of ['tail', 'body', 'jaw', 'head'].entries()) {
    const angle = name === 'jaw' ? -0.68 * open : name === 'head' ? 0.31 * open : 0;
    set.paper(id + name, name, x, y, r, gap + j * 0.008, angle - tilt, pivot);
  }
}

export function backstage(canvas, reduced, town, geometry, scenery, marks, sounds, createRenderer) {
  return lightView(
    canvas,
    ({ set, c, w, h, hud }, g, t = 0) => {
      const p = geometry(g, w, h, reduced, t);
      const { r, time, flame, lamps, foxes, scroll } = p;
      if (!set.layers.size) {
        set.begin(w, h, time);
        set.light(w/2, h/2, r, 0, time);
        set.cone(0, 0, r);
        set.paper('nell', 'nell', 0, 0, r, .33);
        for (let i = 0; i < 4; i++) {
          set.bar('staff' + i, 0, 0, 1, 1, 3, .31);
          set.paper('keeper' + i, 'hand', 0, 0, r, .34);
        }
        for (let i = 0; i < 2; i++) {
          set.bar('leg' + i + '01', 0, 0, 1, 1, 1, .08);
          actor(set, 'fox' + i, 0, 0, r, 0, 0, .08, 1);
        }
      }
      set.begin(w, h, time);
      const density = Math.min(hud, 1.3);
      const cloth = set.cloth(
        0,
        0,
        w,
        h,
        () =>
          surface(2 * w * density, h * density, (b) => {
            b.scale(density, density);
            town(b, w, h, true);
          }),
        reduced ? 0 : 0.13,
        time
      );
      // A double-width print scrolls by one copy without a texture seam.
      cloth.material.map.repeat.x = 0.5;
      cloth.material.map.offset.x = scroll * 0.5;
      const active = lamps[g.light >= 1 ? 1 : 0];
      set.light(active.x, active.y, r, flame, time, 0.45 + Math.max(g.old, g.light) * 0.63);
      if (g.shadows) set.cone(p.x, p.y, 3.6 * r);
      const low = 0.19 * h;
      set.film('walls', 0, low, w, 0.62 * h, 0.024, [w * density, 0.62 * h * density], (b) => {
        b.translate(0, -low);
        scenery(b, g, p);
      });
      for (const [i, fox] of foxes.entries()) {
        for (const [k, leg] of fox.legs.entries()) {
          for (let j = 1; j < 4; j++) {
            set.bar(
              'leg' + i + k + j,
              ...leg[j - 1],
              ...leg[j],
              r * (j === 1 ? 0.28 : 0.18),
              0.078 + 0.014 * i
            );
          }
        }
        actor(set, 'fox' + i, fox.x, fox.y, r, fox.tilt, p.open, 0.083 + 0.014 * i, fox.alpha);
      }
      if (foxes.length)
        set.bar('runner', p.x, p.y + r, p.x + 1.1 * r, 0.74 * h, Math.max(2, 0.07 * r), 0.078);
      const unit = Math.min(w / 33, h * 0.039);
      for (let i = 0; i < 4; i++) {
        set.card('row' + i, w * (0.035 + i * 0.25), h * 0.79, 6.7 * unit, 4 * unit, 0.22 + i * 0.012, () =>
          surface(335, 200, (b) => crowd(b, 56, 65, 50, 4, i))
        );
      }
      for (const [i, l] of lamps.entries()) {
        const dir = l.x > w / 2 ? 1 : -1;
        const radius = Math.min(26, p.size * 0.71);
        set.bar('staff' + i, l.x, l.y, l.x + dir * radius * 0.8, h * 0.895, 3, 0.31);
        set.paper('keeper' + i, 'hand', l.x, l.y + radius, radius * (g.copy ? 1.24 : 1.6), 0.34, 1.2, {
          flip: dir,
        });
      }
      if (g.answer) set.paper('nell', 'nell', w * 0.9, h * 0.59, 1.36 * r, 0.33, -0.12);
      marks(c, g, p, true);
      sounds(g);
    },
    createRenderer
  );
}

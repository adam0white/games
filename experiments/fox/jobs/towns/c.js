import { lightView, surface } from '../../cast/light3d.js';
import { bird3d } from '../../cast/bird3d.js';
import { bird } from '../../cast/index.js';

// Three real sets of rods at different depths, mounted on the same
// cloth. Only printed scenery is baked. The star always sits in HUD
// coordinates, on the ray through the corresponding paper nose.
export function backstage(canvas, paint, scenery, createRenderer) {
  return lightView(
    canvas,
    ({ set, c, w, h, hud }, g) => {
      if (w < 44 || h < 144) return;
      const { p, actors, finish } = paint(w, h, g);
      const { frames, time } = p;
      set.begin(w, h, time);
      const d = Math.min(hud, 1.4);
      const linen = set.cloth(0, 0, w, h, () => surface(w * d, h * d, () => {}), p.reduced ? 0 : 0.21, time);
      const ids = frames.map((b) => b.id).join('/');
      if (linen.userData.towns !== ids) {
        const map = linen.material.map,
          b = map.image.getContext('2d');
        b.setTransform(map.image.width / w, 0, 0, map.image.height / h, 0, 0);
        b.fillStyle = '#1c1226';
        b.fillRect(0, 0, w, h);
        for (const f of frames) scenery(b, f, true);
        map.needsUpdate = true;
        linen.userData.towns = ids;
      }
      set.light(w * 0.48, p.top * 0.86, w * 0.025, 0, time, 0.75);
      set.cone(actors[0].x, actors[0].y, 3.45 * actors[0].r);
      for (const [i, a] of actors.entries()) {
        const { x, y, r, flip, open, mx, my, radius, bx, by, wing } = a;
        const bottom = frames[i].y + frames[i].h;
        const gap = i ? 0.074 : 0.105;
        const id = 'stage' + i;
        set.bar(
          id + 'stick',
          mx,
          my + radius * 0.78,
          mx + radius * 0.4,
          bottom,
          Math.max(1, radius * 0.075),
          0.032
        );
        set.paper(id + 'moon', 'moon', mx, my, radius, 0.046, 0, { pale: true });
        if (i === 0) bird3d(set, bx, by, radius * 0.39, 0.078, 1, 0, wing);
        else
          set.card(
            id + 'bird',
            bx - 0.63 * radius,
            by - 0.5 * radius,
            1.26 * radius,
            radius,
            0.062,
            () => surface(240, 190, (b) => bird(b, 120, 96, 74, -0.4, true)),
            { lock: true, casts: true, transparent: true }
          );
        set.bar(
          id + 'rod',
          x + flip * 1.8 * r,
          y + r * 1.8,
          x + flip * r * 2.5,
          bottom,
          Math.max(1.6, r * 0.095),
          gap - 0.01
        );
        for (const [foot, leg] of a.legs.entries())
          for (let k = 1; k < 4; k++)
            set.bar(
              id + 'leg' + foot + k,
              ...leg[k - 1],
              ...leg[k],
              r * (k === 1 ? 0.29 : 0.18),
              gap - 0.005
            );
        for (const [j, name] of ['tail', 'body', 'jaw', 'head'].entries()) {
          const angle = name === 'jaw' ? -0.68 * open : name === 'head' ? 0.31 * open : 0;
          set.paper(id + name, name, x, y, r, gap + j * 0.008, angle, { flip, ax: 86, ay: 56 });
        }
      }
      finish(c);
    },
    createRenderer
  );
}

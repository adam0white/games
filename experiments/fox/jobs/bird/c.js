import { lightView, surface } from '../../cast/light3d.js';
import { bird3d } from '../../cast/bird3d.js';
import { crowd } from '../../cast/index.js';
import { clamp } from './flight.js';

function stage(frame, g, p, r, time, square, reduced) {
  const { set, w, h, hud } = frame;
  if (!set.layers.size) {
    set.begin(w, h, time);
    moonRig(set, 0, 0, 0, h, r, r, 0);
    for (const perched of [false, true]) bird3d(set, 0, 0, r, .1, 1, 0, 0, perched);
  }
  set.begin(w, h, time);
  set.cloth(
    0,
    0,
    w,
    h,
    () =>
      surface(w * hud, h * hud, (b) => {
        b.scale(hud, hud);
        square(b, w, h, r, false);
      }),
    reduced ? 0 : 0.19 + 4 * g.air,
    time
  );
  set.candle(0.074 * w, 0.785 * h, 0.58 * r, g.air * 6, time);
  const x = w * g.rod,
    y = 0.225 * h;
  const bx = w * g.bird,
    by = h * (g.height - g.rise);
  const gap = 0.105 + 0.055 * clamp(Math.abs(g.bird - g.rod) / 0.27);
  set.bar('thread', x, y, bx, by, Math.max(1.45, r * 0.044), gap - 0.005);
  set.bar('rod', x, y, x, y - 2.7 * r, Math.max(2, r * 0.13), 0.18);
  set.paper('hand', 'hand', x, y - 0.88 * r, (g.copy ? 0.76 : 0.96) * r, 0.235, g.copy ? -1.76 : -1.32);
  bird3d(set, bx, by, r, gap, -g.f.sign, -g.f.sign * p.angle, p.wing, g.seated);
  const unit = Math.min(w / 29, h * 0.042);
  for (let i = 0; i < 3; i++) {
    const top = 0.817 * h - unit * (1.3 + 0.08 * Math.sin(time + i));
    set.card(
      'crowd' + i,
      w * (0.17 + 0.29 * i) - 3.12 * unit,
      top,
      6.72 * unit,
      4 * unit,
      0.26 + 0.03 * i,
      () => surface(336, 200, (b) => crowd(b, 56, 65, 50, 4, i))
    );
  }
  set.paper('nell', 'nell', 0.963 * w, 0.724 * h, r * 0.98, 0.38, -0.045, { lock: false });
}

export function moonRig(set, x, y, hx, h, r, size, angle) {
  set.bar('moon rod', x, y, hx, 0.86 * h, Math.max(2, r * 0.085), 0.054);
  set.paper('grip', 'hand', hx, 0.826 * h, 0.78 * r, 0.226, 1.43);
  set.paper('moon', 'moon', x, y, size, 0.072, angle);
}

export function paintBird(frame, g, t, reduced, drawScene, square) {
  const { w, h, c, set, hud } = frame;
  const r = Math.min(w * 0.061, h * 0.066),
    time = reduced ? 0 : t;
  drawScene(c, null, w, h, r, false, reduced, g, time, {
    set,
    actors(p) {
      stage(frame, g, p, r, time, square, reduced);
    },
    scenery(draw) {
      const scale = Math.min(1.5, hud);
      set.film('washing', 0, 0.24 * h, w, 0.63 * h, 0.033, [w * scale, h * 0.63 * scale], (b) => {
        b.translate(0, -0.24 * h);
        draw(b);
      });
    },
  });
}

export function litBird(canvas, reduced, drawScene, square, cues, createRenderer) {
  return lightView(
    canvas,
    (frame, g, t = 0) => {
      paintBird(frame, g, t, reduced, drawScene, square);
      cues(g);
    },
    createRenderer
  );
}

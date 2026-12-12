import { lightView } from '../../cast/light3d.js';
import { bird3d } from '../../cast/bird3d.js';
import { backdrop, board } from './tent.js';

export function foxRig(set, g, p, h, grip) {
  const { x, y, r, dir, shut, rock } = p;
  const u = (dx) => x + dir * dx * r;
  set.bar('head rod', u(0.97), y + 0.84 * r, u(0.34), y + grip, 0.106 * r, 0.049);
  set.bar('jaw rod', u(-0.31), y + 0.54 * r, u(0.19), y + grip, 0.053 * r, 0.055);
  // Rotate the two head pieces about their shared hinge. Rock the entire
  // assembly around the catch, including that hinge, before mirroring.
  const open = 1.15 * (1 - shut);
  const ax = 0.97 * Math.cos(rock) - 0.84 * Math.sin(rock) - 0.86;
  const ay = 0.97 * Math.sin(rock) + 0.84 * Math.cos(rock) - 0.56;
  const hinge = { flip: dir, ax: 86, ay: 56 };
  set.paper('tail', 'tail', u(ax), y + r * ay, r, 0.068, rock, hinge);
  set.paper('body', 'body', u(ax), y + r * ay, r, 0.095, rock, hinge);
  set.paper('jaw', 'jaw', u(ax), y + r * ay, r, 0.119, rock - 0.68 * open, hinge);
  set.paper('head', 'head', u(ax), y + r * ay, r, 0.137, rock + 0.31 * open, hinge);
  if (g.copy) set.bar('arm', u(0.32), y + grip, u(2.28), h, 0.4 * r, 0.222);
  set.paper('grip', 'hand', u(0.25), y + grip, r * (g.copy ? 1.15 : 1.36), 0.29, 0.07 + 0.17 * shut, {
    flip: dir,
  });
}

export function hang(set, h, x, y, side, scale, angle, wing) {
  set.bar('bird thread', x, h * 0.08, x, y, 1.4, 0.064);
  bird3d(set, x, y, scale, 0.078, side, angle, wing);
}

export function tent({ set, w, h, hud }, g, p, time, reduced) {
  if (!set.layers.size) {
    set.begin(w, h, time);
    set.bar('arm', 0, 0, 1, 1, 1, .222);
  }
  set.begin(w, h, time);
  set.cloth(0, 0, w, h, () => backdrop(w, h, p.r, false, hud), reduced ? 0 : 0.22 + 2 * g.slide, time);
  const r = p.r * 0.236;
  set.candle(0.064 * w, 0.861 * h - 2 * r, r, 0.13 * Math.sin(2.2 * time), time);
  // The moving rail is behind the catch and carries no instructions.
  const top = 0.585 * h;
  set.film('rail', 0, top, w, 0.36 * h, 0.025, [w * hud, 0.36 * h * hud], (b) => {
    b.translate(0, -top);
    board(b, g, w, h, p.r);
  });
}

export function litBite(canvas, reduced, standalone, scene, cues, createRenderer) {
  return lightView(
    canvas,
    (frame, g, t = 0) => {
      scene(frame.c, g, t, frame.w, frame.h, false, reduced, standalone, frame);
      cues(g);
    },
    createRenderer
  );
}

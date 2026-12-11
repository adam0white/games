import { birdBody, birdWing, line, oval } from './index.js';
import { surface } from './light3d.js';

// The painted parts are the cast's two original paths. Hang the wing
// just above the body, rotating around the same rivet in both jobs.
export function bird3d(set, x, y, r, gap, flip, angle, wing, seated = null) {
  const body = () => ({
    x: -145,
    y: -92,
    w: 282,
    h: 155,
    sheet: surface(423, 233, (c) => {
      c.scale(1.5, 1.5);
      c.translate(145, 92);
      if (seated !== null) {
        for (const dx of [-17, 17]) {
          const v = seated ? 52 : 42;
          line(c, dx, 22, dx + 6, v, '#291522', 7.9);
          line(c, dx + 6, v, dx - 9, v, '#291522', 6);
        }
      }
      birdBody(c);
    }),
  });
  const feather = () => ({
    x: -22,
    y: -122,
    w: 132,
    h: 160,
    sheet: surface(198, 240, (c) => {
      c.scale(1.5, 1.5);
      c.translate(22, 122);
      birdWing(c, true);
      oval(c, 0, 0, 7.5, 7.5, '#ffca70');
      oval(c, 0, 0, 3, 3, '#291522');
    }),
  });
  const name = seated ? 'perched' : 'bird';
  set.paper(name, name, x, y, r, gap, angle, { flip, draw: body });
  set.paper('wing', 'wing', x, y, r, gap + 0.018, angle + wing, { flip, draw: feather });
}

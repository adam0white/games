// Static layers of the travelling tent. Rebuild the weave only at resize.
import * as cast from '../../cast/index.js';
export const ink = '#251322', cream = '#fff0bf', gold = '#ffbe61', rust = '#a23526', teal = '#10554f';
const { line, oval, star, cut } = cast;

export function backdrop(w, h, r, lit, density) {
  const sheet = document.createElement('canvas');
  sheet.width = Math.round(w * density);
  sheet.height = Math.round(h * density);
  const c = sheet.getContext('2d');
  c.scale(density, density);
  cast.cloth(c, w, h, r * 0.51, -w, h, lit);
  c.save();
  c.scale(w, h);
  // Panels stitched radially to a central pole. Light passes through the
  // alternating panels at two different intensities.
  for (let i = -7; i < 7; i++) {
    c.beginPath();
    c.moveTo(0.5, -0.22);
    c.lineTo(0.5 + i / 4, 0.86);
    c.lineTo(0.5 + (i + 1) / 4, 0.86);
    c.fillStyle = i % 2 ? '#fff4ac0f' : '#72162c0a';
    c.fill();
  }
  for (let side = 0; side < 2; side++) {
    c.save();
    c.translate(side, 0);
    if (side) c.scale(-1, 1);
    c.scale(0.001, 0.001);
    cut(c, 'M0 0 H234 Q129 98 75 593 L101 867 H0Z', lit ? '#19223b' : '#411623');
    cut(c, 'M0 0 H180 Q99 97 64 536 L37 398Z', lit ? '#32465a' : '#802538');
    cut(c, 'M0 0 H141 Q57 96 26 308Z', lit ? '#10152a' : '#2c1420');
    cut(c, 'M183 0 Q106 148 62 548', null, '#e59e51', 2);
    cut(c, 'M26 529 L77 555 L73 576 L21 547Z', '#cc7740');
    cut(c, 'M43 560 L12 808 L38 750 L55 844 L62 552Z', '#f494452e');
    c.restore();
  }
  c.restore();

  const bays = Math.max(7, Math.ceil(w / (r * 1.04)) | 1);
  const step = w / bays, hem = h * 0.078;
  c.fillStyle = ink;
  c.fillRect(0, 0, w, hem);
  for (let i = 0; i < bays; i++) {
    const x = step * i, u = x + step / 2;
    const y = hem + h * (0.022 + Math.abs(u / w - 0.5) * 0.105);
    c.beginPath();
    c.moveTo(x - 1, hem - 1);
    c.quadraticCurveTo(u, 2 * y - hem, x + step + 1, hem - 1);
    c.fillStyle = i % 2 ? '#772a31' : lit ? '#172b48' : '#47202c';
    c.fill();
    c.strokeStyle = gold;
    c.lineWidth = 1.2;
    c.stroke();
    if (Math.abs(u / w - 0.5) > 0.29) {
      line(c, u, y, u, y + r * 0.24, ink, 1.1);
      star(c, u, y + r * 0.28, r * 0.093, gold);
      oval(c, u, y, 2.5, 2.5, ink);
    }
  }
  // Three rows of twenty silhouettes along the stage apron.
  const size = Math.min(h * 0.022, w / 31);
  for (let i = 0; i < 5; i++) {
    cast.crowd(c, w * (i + 0.5) / 5 - 2.22 * size, h + size * 0.28, size, 12, 0.71 * i);
  }
  return sheet;
}

export function board(c, g, w, h, r) {
  const y = h * 0.858, center = (0.5 + g.slide) * w;
  const half = w * 0.366;
  for (const sign of [-1, 1]) {
    const x = center + sign * (half - r * 0.38);
    oval(c, x, y + r * 0.12, r * 0.19, r * 0.19, ink);
    star(c, x, y + r * 0.12, r * 0.13, gold, g.slide * 34);
  }
  c.fillStyle = '#48212a';
  c.fillRect(center - half, y - r * 0.12, half * 2, r * 0.21);
  line(c, center - half, y - 0.11*r, center + half, y - 0.11*r, gold, 2.6);
  for (let i = -3; i <= 3; i++) {
    star(c, center + half * i / 3.3, y, 0.063 * r, gold);
  }
  if (g.d.rail < 0.8) {
    const v = g.d.rail * h;
    line(c, 0.08 * w, v, 0.92 * w, v, '#391624ab', 4);
    line(c, 0.08 * w, v - 2, 0.92 * w, v - 2, '#ffea99', 1.2);
    for (const x of [0.09 * w, 0.91 * w]) {
      oval(c, x, v, 6, 6, ink);
      oval(c, x, v, 3, 3, gold);
    }
  }
}

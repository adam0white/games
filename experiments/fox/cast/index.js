export { typeSize } from './paper.js';
import { sprite, oval, line, star, cut } from './paper.js';
export { cloth, candle as lamp, windowScene } from './room.js';
export { oval, line, star, cut };
const sheets = new Map();
function puppet(name, c, x, y, r, angle = 0, lit = false) {
  const key = name + !!lit;
  if (!sheets.has(key)) sheets.set(key, sprite(name, 1, lit && name !== 'hand' && name !== 'nell' ? 2 : 0, lit));
  const image = sheets.get(key);
  c.save();
  c.translate(x, y);
  c.scale(r / 100, r / 100);
  c.rotate(angle);
  c.drawImage(image.sheet, image.x, image.y, image.w, image.h);
  c.restore();
}
export const moon = puppet.bind(null, 'moon');
export const nell = puppet.bind(null, 'nell');
export const hand = puppet.bind(null, 'hand');
export function rod(c, x, y, u, v, r) {
  line(c, x, y, u, v, '#28171d', Math.max(2, r * 0.13));
  line(c, x + 1, y, u + 1, v, '#97542d', 0.9);
}
export function fox(c, x, y, r, open = 0, lit = false) {
  for (const part of ['tail', 'body', 'jaw', 'head']) {
    const a = part === 'jaw' ? -0.68 * open : part === 'head' ? 0.31 * open : 0;
    c.save();
    c.translate(x + r * 0.86, y + r * 0.56);
    c.rotate(a);
    puppet(part, c, -r * 0.86, -r * 0.56, r, 0, lit);
    c.restore();
  }
}
export function bird(c, x, y, r, wing = 0, lit = false) {
  c.save();
  c.translate(x, y);
  c.scale(r / 100, r / 100);
  birdBody(c);
  c.rotate(wing);
  birdWing(c, lit);
  c.restore();
}
export function birdBody(c) {
  cut(
    c,
    'M-134 -18 L-81 -42 Q-63 -87 -18 -49 Q31 -10 119 -35 L81 -6 L116 7 Q29 78 -44 36 Q-73 19 -81 -9Z',
    '#20121b'
  );
  oval(c, -57, -32, 8, 8, '#ffc776');
}
export function birdWing(c, lit) {
  cut(c, 'M-8 -2 Q34 -103 94 -108 L75 -76 97 -83 Q59 -5 18 14Z', lit ? '#8e392c' : '#56222a');
  star(c, 26, -23, 9, '#efaa5c');
}
export function crowd(c, x, y, r, n, t = 0) {
  for (let i = 0; i < n; i++) {
    const dx = x + (i % 4) * 1.48 * r,
      dy = y - Math.floor(i / 4) * r * 1.77 + r * 0.12 * Math.sin(t + i * 3);
    const ink = ['#291522', '#45202b', '#190f1e'][i % 3];
    oval(c, dx, dy, r * 0.67, r * 0.78, ink, -0.14);
    oval(c, dx + r * 0.08, dy + r * 1.27, r, r * 0.97, ink);
    oval(c, dx - r * 0.62, dy + r * 0.04, 0.2 * r, 0.12 * r, ink);
    oval(c, dx - r * 0.42, dy - r * 0.11, 0.1 * r, 0.078 * r, '#ffe7a4');
    if (i % 3 === 1) oval(c, dx + 0.36 * r, dy - 0.65 * r, 0.43 * r, 0.37 * r, ink);
  }
}

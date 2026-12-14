import { cut, line, oval, random, star, typeSize } from './paper.js';
import { habit, clamp } from '../jobs/moon/lesson.js';
import { signature } from '../jobs/moon/marks.js';
import { words as W } from '../text.js';

function gradient(c, y, h, stops) {
  const g = c.createLinearGradient(0, y, 0, y + h);
  for (const [at, color] of stops) g.addColorStop(at, color);
  return g;
}

// The candle is the only warm light on this side. Cool spill from the
// window grazes the outer folds. Inside the hem the weave transmits both.
function linen(c, w, h, r, x, y) {
  const rng = random(616);
  c.save();
  c.scale(w, h);
  c.fillStyle = gradient(c, 0, 1, [[0, '#11172e'], [0.49, '#14536a'], [1, '#14182f']]);
  c.fillRect(0, 0, 1, 1);
  c.beginPath();
  c.moveTo(0.067, 0.045);
  c.quadraticCurveTo(0.53, 0.081, 0.933, 0.045);
  c.bezierCurveTo(0.917, 0.36, 0.98, 0.67, 0.966, 0.89);
  c.lineTo(0.036, 0.9);
  c.bezierCurveTo(0.03, 0.73, 0.085, 0.24, 0.067, 0.045);
  c.clip();
  const glow = c.createRadialGradient(0.35, 0.55, 0.05, 0.51, 0.43, 0.56);
  for (const [at, color] of [[0, '#fff3a8'], [0.28, '#ffc361'], [0.50, '#ffe8aa'],
    [0.66, '#f6e8c6'], [0.81, '#96c6bc'], [0.93, '#558ba1'], [1, '#34486c']]) glow.addColorStop(at, color);
  c.fillStyle = glow;
  c.fillRect(0, 0, 1, 1);
  // The stitched return at each edge is two layers thick.
  for (const s of [0, 1]) {
    c.save();
    c.translate(s, 0);
    if (s) c.scale(-1, 1);
    for (let i = 0; i < 3; i++) {
      const u = 0.071 + i * 0.009;
      c.beginPath();
      c.moveTo(u, 0.05);
      c.bezierCurveTo(u + 0.018, 0.3, u - 0.02, 0.6, u - 0.03, 0.87);
      c.lineWidth = i === 2 ? 0.003 : 0.006;
      c.strokeStyle = i === 2 ? '#f3dd997c' : '#14193463';
      c.stroke();
    }
    c.restore();
  }
  c.restore();
  for (let i = 0; i < 16; i++) {
    const u = (i + rng() * 0.6) / 16 * w, d = w * (0.035 + 0.05 * rng());
    const fold = c.createLinearGradient(u - d, 0, u + d, d * (rng() - 0.5));
    fold.addColorStop(0, '#15143500');
    fold.addColorStop(0.46, '#24234020');
    fold.addColorStop(0.61, '#fff5a838');
    fold.addColorStop(1, '#ffffff00');
    c.fillStyle = fold;
    c.fillRect(0, 0, w, h);
  }
  for (let v = 0; v < h; v += 2.5) line(c, 0, v, w, v + 1, '#43274514', 0.85);
  for (let u = 0; u < w; u += 2.5) line(c, u, 0, u + rng() * 8, h, '#fffad93a', 0.85);
  for (let i = 0; i < w * h / 58; i++) {
    c.fillStyle = rng() > 0.5 ? '#fffccd50' : '#462e4c28';
    c.fillRect(rng() * w, rng() * h, 0.85, rng() * 5);
  }
  for (const side of [0, 1]) {
    for (let i = 0; i < 45; i++) {
      const u = w * Math.abs(side - 0.082 + i * 0.00062), v = (0.075 + i * 0.017) * h;
      line(c, u, v, u + 1, v + 0.008 * h, '#fff5c487', 1.1);
    }
    for (let i = 0; i < 7; i++) {
      const u = Math.abs(side - 0.135 - rng() * 0.119) * w, v = (0.19 + i * 0.069) * h;
      star(c, u, v, (0.055 + rng() * 0.18) * r, '#fffaceab');
    }
  }
  const sill = 0.866 * h;
  c.fillStyle = gradient(c, 0, h * 0.104, [[0, '#0c1329'], [0.52, '#352136'], [0.55, '#bf7549'], [0.58, '#1f1a36'], [1, '#191b3000']]);
  c.fillRect(0, 0, w, h * 0.104);
  for (const u of [0.074, 0.205, 0.795, 0.926]) {
    const dy = h * (0.059 + 0.025 * Math.sin(u * Math.PI));
    line(c, u * w, 0, u * w, dy, '#1b182b', 0.25 * r);
    oval(c, u * w, dy - 1, r * 0.135, r * 0.135, '#1c1932');
    oval(c, u * w, dy - 1, r * 0.07, r * 0.07, '#f0ae67');
  }
  c.fillStyle = gradient(c, sill - 0.09*h, 0.23*h, [[0, '#25204400'], [0.39, '#261934a3'], [0.4, '#f69550'], [0.43, '#301b2c'], [1, '#0e1124']]);
  c.fillRect(0, sill - 0.09*h, w, h * 0.24);
  const base = y + 1.97*r;
  if (base < sill) {
    c.fillStyle = '#221a2c';
    c.fillRect(x - 1.47*r, base, 2.94*r, sill - base);
    line(c, x - 1.47*r, base, x + 1.47*r, base, '#ffb365', 3);
  }
}

export function cloth(c, w, h, r, x, y, lit) {
  if (lit) return linen(c, w, h, r, x, y);
  const rng = random(44);
  c.fillStyle = '#39191c';
  c.fillRect(0, 0, w, h);
  c.save();
  c.translate(0.49 * w, 0.44 * h);
  c.scale(w, h);
  const light = c.createRadialGradient(-0.05, 0.015, 0.03, 0, 0, 0.665);
  for (const [p, color] of [[0, '#fff0b6'], [0.32, '#ffdb8e'], [0.58, '#ed9751'], [0.78, '#bc552d'], [1, '#491b21']]) {
    light.addColorStop(p, color);
  }
  c.fillStyle = light;
  c.fillRect(-0.5, -0.45, 1.1, 1.1);
  c.restore();
  // Bias-cut seams and long creases. Fine weave and slubs baked at resize.
  for (let n = 0; n < 28; n++) {
    const u = rng() * w;
    const fold = c.createLinearGradient(u, 0, u + (0.03 + rng() * 0.08) * w, 0.013 * w);
    fold.addColorStop(0, '#6f170f00');
    fold.addColorStop(0.43, '#6f170f0a');
    fold.addColorStop(0.49, '#ffed9c0e');
    fold.addColorStop(1, '#ffed9c00');
    c.fillStyle = fold;
    c.fillRect(0, 0, w, h);
  }
  for (let j = 0; j < h; j += 2.2) line(c, 0, j, w, j + 2, '#7521110c', 0.72);
  for (let i = 0; i < w; i += 2.6) line(c, i, 0, i + 7, h, '#6527160d', 0.7);
  for (let i = 0; i < w * h / 8; i++) {
    c.fillStyle = rng() > 0.47 ? '#ffffdd29' : '#60251a1c';
    c.fillRect(rng() * w, rng() * h, rng() * 2 + 0.45, rng() + 0.6);
  }
  // Tiny pierced constellations stitched into the hem.
  for (const side of [1, -1]) {
    c.save();
    if (side < 0) { c.translate(w, 0); c.scale(-1, 1); }
    for (let i = 0; i < 22; i++) {
      const u = w * (0.06 + rng() * 0.25), v = h * (0.115 + rng() * 0.57);
      star(c, u, v, r * (0.04 + rng() ** 3 * 0.16), i % 4 ? '#fff2b884' : '#90361980', rng() * 0.6);
    }
    c.save();
    c.scale(w / 1000, h / 700);
    cut(c, 'M0 0 L265 0 Q97 53 46 356 L18 471 37 633 0 700Z', '#542023');
    cut(c, 'M0 0 L181 0 Q67 80 23 395 L12 306 0 369Z', '#933728');
    cut(c, 'M0 0 L126 0 Q59 51 0 260Z', '#341921');
    cut(c, 'M234 0 Q103 30 50 317', null, '#fcb35d91', 3);
    cut(c, 'M162 0 Q65 94 30 309', null, '#411924a3', 9);
    c.restore();
    // Hanging thread and brass weights at the folds.
    const a = 0.103 * w, b = h * (side > 0 ? 0.32 : 0.25);
    line(c, a, 0, a, b, '#602122', 1.1);
    oval(c, a, b, 0.09 * r, 0.11 * r, '#642227');
    star(c, a, b + 0.35 * r, 0.29 * r, '#94311e');
    star(c, a, b + 0.35 * r, 0.13 * r, '#ffcc78');
    c.restore();
  }
  // The underside of the table and two little wooden clothes pegs.
  c.fillStyle = gradient(c, 0, h * 0.11, [[0, '#1d1018'], [0.5, '#381620'], [0.52, '#6d291e'], [0.57, '#2b141a'], [1, '#230b1000']]);
  c.fillRect(0, 0, w, h * 0.11);
  for (const u of [0.21, 0.79]) {
    c.save();
    c.translate(u * w, h * 0.054);
    c.rotate(u - 0.5);
    c.scale(r / 100, r / 100);
    cut(c, 'M-17 -48 L13 -48 17 37 10 50 -14 51Z', '#512120');
    line(c, -11, -24, -10, 43, '#a74727', 4);
    oval(c, 0, 7, 5, 5, '#e99054');
    c.restore();
  }
  const sill = h * 0.865;
  c.fillStyle = gradient(c, sill - h * 0.12, h * 0.24, [[0, '#46212a00'], [0.5, '#45151bc2'], [0.51, '#af4826'], [0.54, '#421b21'], [0.64, '#23101a'], [1, '#160f17']]);
  c.fillRect(0, sill - h * 0.12, w, h * 0.3);
  for (let i = 0; i < 100; i++) {
    const u = w * rng(), v = sill + 0.035 * h * rng();
    line(c, u, v, u + r * 1.6 * rng(), v + 0.3, '#ffc27724', 0.7);
  }
  // On a tall cloth, set the saucer on an old wooden box.
  const box = y + 1.97 * r;
  if (sill - box > 0.4 * r) {
    c.fillStyle = '#612621';
    c.fillRect(x - 1.56 * r, box, 3.12 * r, sill - box);
    c.fillStyle = '#381820';
    c.fillRect(x - 1.64 * r, box, 3.28 * r, r * 0.28);
    line(c, x - 1.6 * r, box, x + 1.6 * r, box, '#ffad51', 2);
    star(c, x, (box + sill) / 2, 0.27 * r, '#d98038');
  }
  // The little door lets a sliver of light in behind the flame.
  c.save();
  c.translate(x, y);
  c.scale(r / 100, r / 100);
  cut(c, 'M-155 -149 L-105 -168 -99 148 -155 157Z', '#59202345');
  cut(c, 'M-128 -141 L-110 -152 -106 105 -128 135Z', '#f1e9b09e');
  for (let i = 0; i < 4; i++) line(c, -132, -84 + i * 13, -106, -88 + i * 13, '#692b2370', 4);
  c.restore();
}

export function wax(c) {
  cut(c, 'M-44 183 L-31 23 35 21 46 178Z', '#542224');
  cut(c, 'M-33 159 L-32 19 Q-21 12 -5 20 Q18 12 30 18 L30 162Z', gradient(c, 18, 140, [[0, '#ffeb98'], [1, '#913d22']]));
  cut(c, 'M-35 28 Q-29 4 0 20 L26 13 Q39 10 37 28 L36 62 Q25 77 22 57 L21 33 Q-6 32 -8 55 L-12 94 Q-21 112 -25 91 L-24 42Z', '#ffe295');
  oval(c, 1, 18, 21, 4, '#b25923');
  line(c, 1, 20, -3, -10, '#42191b', 4);
  cut(c, 'M-97 147 Q-165 107 -112 98 Q-68 93 -85 142 M-119 130 Q-147 101 -119 109 Q-91 105 -99 140Z M-121 130 Q-19 153 121 130 L94 162 49 179 61 197 -69 197 -51 178 -96 164Z', '#28151a');
  cut(c, 'M-105 140 Q-26 152 97 139 M-52 182 L33 182', null, '#ad532c', 4);
}

export function candle(c, px, py, r, tilt, time, still) {
  c.save();
  c.translate(px, py);
  c.scale(r / 100, r / 100);
  const flicker = still ? 1 : 1 + 0.047 * Math.sin(12 * time) + 0.029 * Math.sin(time * 21);
  const fire = c.createRadialGradient(tilt * 32, -48, 2, 0, -49, flicker * 239);
  fire.addColorStop(0, '#fffbb7e6');
  fire.addColorStop(0.24, '#ffba4bb0');
  fire.addColorStop(1, '#f6881b00');
  oval(c, 0, -49, 252, 252, fire);
  wax(c);
  c.transform(1, 0, -tilt * 0.83, flicker, 0, 0);
  cut(c, 'M-4 6 Q-49 -11 -17 -65 Q-6 -79 -1 -118 Q45 -47 24 -12 Q14 1 -4 6Z', '#d84d19', '#a63d1d', 3);
  cut(c, 'M-1 3 Q-35 -7 -12 -54 L1 -97 Q40 -12 -1 3Z', '#fff9b8');
  cut(c, 'M-3 2 Q-16 -9 1 -45 Q18 -12 5 1Z', '#fff');
  c.restore();
}

const skins = ['#df8356', '#f4b674', '#a75037', '#ffcf89', '#c36847'];
export function face(c, x, y, size, i, time, blink) {
  c.save();
  c.translate(x, y);
  c.rotate(i === 12 ? -0.09 : Math.sin(i * 8) * 0.16);
  c.scale(size / 100, size / 100);
  const skin = skins[i % skins.length], dark = '#30171e';
  const hair = ['#251520', '#703121', '#301717', '#bd5229'][i % 4];
  const coat = ['#a83222', '#35505a', '#62212a', '#b76828'][i % 4];
  oval(c, 0, 133, 138, 93, coat);
  oval(c, 0, -6, 101, 109, hair);
  if (i === 12 || i % 4 === 1) {
    for (const s of [-1, 1]) {
      oval(c, 94 * s, 39, 28, 69, hair, -0.25 * s);
      oval(c, 103 * s, 103, 20, 20, '#bf3721');
      oval(c, 106 * s, 130, 22, 23, hair);
    }
  }
  for (const s of [-1, 1]) oval(c, s * 84, 19, 17, 24, skin);
  oval(c, 0, 8, 87, 87, skin);
  oval(c, -23, -9, 60, 57, '#ffe4a228');
  cut(c, 'M-90 12 Q-95 -103 0 -94 Q99 -97 89 17 Q67 -45 53 -42 L47 -24 Q15 -31 10 -49 Q-12 -27 -57 -26 L-41 -43Z', hair);
  if (i % 3 === 0 && i !== 12) {
    oval(c, -14, -83, 93, 53, coat);
    oval(c, 1, -64, 109, 17, '#e19b58');
    star(c, 32, -95, 22, gold);
  } else if (i % 3 === 2) {
    for (let j = -2; j < 3; j++) oval(c, j * 32, -65 + j * j * 5, 32, 36, hair);
  } else {
    cut(c, 'M58 -79 L92 -133 108 -86 77 -68 124 -53 92 -27Z', '#cf422a');
    star(c, 75, -66, 18, '#ffcc70');
  }
  for (const s of [-1, 1]) {
    oval(c, 54 * s, 38, 22, 12, '#b82a253e');
    const ex = 35 * s;
    if (i === 12) {
      c.save(); c.translate(ex,-10 + s*3);
      cut(c,'M-13 2 Q0 -9 13 1',null,hair,4);
      c.restore();
      oval(c,55*s,41,19,10,'#e0474088');
    } else line(c, ex - 11, -10 + s * 2, ex + 10, -10 - s * 2, hair, 4);
    if (blink) line(c, ex - 10, 15, ex + 10, 15, dark, 4);
    else {
      oval(c, ex, 14, 10, 14, dark);
      oval(c, ex - 2, 9, 3.7, 4.2, '#ffedc4');
    }
    if (i === 4 || i === 9) oval(c, ex, 14, 22, 22, '#ffe4c141');
  }
  // Each listener keeps a recognisable silhouette or accessory at house scale.
  if(i===1) for(const side of [-1,1]) oval(c,side*55,-83,37,16,'#37735f',side*.5);
  if(i===2) for(const side of [-1,1]) {
    c.save(); c.scale(side,1);
    cut(c,'M22 -76 L74 -137 99 -47 Z',hair);
    cut(c,'M46 -80 L70 -115 80 -68 Z','#df8661');
    c.restore();
  }
  if(i===3) for(let j=0;j<4;j++) oval(c,42+15*Math.cos(j*1.57),-88+15*Math.sin(j*1.57),11,11,gold);
  if(i===4) {
    for(const sign of [-1,1]) {
      c.beginPath(); c.arc(sign*35,14,28,0,Math.PI*2); c.strokeStyle=dark;c.lineWidth=7;c.stroke();
      oval(c,sign*17,50,22,10,'#ece1b3',sign*.29);
    }
    line(c,-8,14,8,14,dark,6);
  }
  if(i===5) cut(c,'M-55 -49 Q-112 -103 -57 -136 Q-16 -91 -55 -49Z','#24766c');
  if(i===6) {
    cut(c,'M-67 -122 L-18 -127 -11 -87 -56 -79Z','#296259',gold,4);
    for(let j=0;j<3;j++) line(c,-63+j*16,-97,-60+j*16,-72,gold,4);
  }
  if(i===7) for(const sign of [-1,1]) oval(c,sign*51,40,19,13,'#e06535');
  cut(c, 'M-3 21 L-10 37 5 38', null, '#89402bd9', 3);
  if (i === 12) {
    cut(c,'M-26 51 Q-3 61 27 48 Q5 89 -26 51Z','#852136',dark,4);
    cut(c,'M-14 65 Q0 58 12 64 Q0 76 -14 65Z','#fb947a');
  } else if (i % 2) oval(c, 0, 63, 9, 11 + 3 * Math.sin(time * 2), dark);
  else cut(c, 'M-19 56 Q-3 75 21 55', null, dark, 5);
  star(c, 0, 131, 20, '#ffc476');
  c.restore();
}
const gold = '#ffcd73';

export function windowScene(c, w, h, t, reduced, time, g, margin = 0, height = h) {
  const zoom = reduced ? (t < 68 ? 0 : 1) : Math.min(1, Math.max(0, (t - 50) / 230));
  const width = w - margin, mid = margin + width / 2;
  const s = Math.min(width, height), size = s * 0.095;
  const x = margin + width * 0.34, y = height * 0.7;
  const z = Math.exp((1 - zoom * zoom * (3 - 2 * zoom)) * Math.log(s * 0.51 / size));
  c.save();
  c.translate(w * 0.5 + (x - w * 0.5) / z, h * 0.5 + (y - h * 0.5) / z);
  c.scale(z, z);
  c.translate(-x, -y);
  c.fillStyle = gradient(c, 0, h, [[0, '#361a20'], [0.7, '#bb5a32'], [1, '#29141d']]);
  c.fillRect(0, 0, w, h);
  const ww = Math.min(width * 0.91, height * 1.22), wh = Math.min(height * 0.48, ww * 0.73);
  const left = mid - ww / 2, top = 0.565 * height - wh;
  c.fillStyle = '#341720';
  c.fillRect(left - 10, top - 13, ww + 20, wh + 24);
  c.fillStyle = gradient(c, top, wh, [[0, '#162338'], [1, '#52737c']]);
  c.fillRect(left, top, ww, wh);
  for (let i = 0; i < 33; i++) {
    star(c, left + (i * 23 % 34) / 34 * ww, top + (i * 7 % 33) / 33 * wh, i % 3 ? 1.8 : 3.2, '#ffdea0');
  }
  c.save();
  c.beginPath();
  c.rect(left, top, ww, wh);
  c.clip();
  const r = Math.min(ww / 8.8, wh / 6.75);
  for (let i = 0; i < (g?.visitors ?? 12); i++) {
    const row = Math.floor(i / 4), col = i % 4;
    const u = mid + (col - 1.5) * r * 2.19;
    const v = top + wh - (2 - row) * r * 2.09 - 1.04 * r;
    const arrive = reduced ? 0 : Math.max(0, 1 - Math.max(0, t - 84 - i * 12) / 43);
    if (g?.glow && i === (g.glow.n - 1) % 12) oval(c, u, v + r * 8 * arrive ** 2, r * 1.15, r * 1.15, '#fff3bb');
    face(c, u, v + r * 8 * arrive ** 2, r * (0.94 + (i % 3) * 0.035), i, time,
      !reduced && Math.sin(time * 1.4 + i * 4.7) > 0.996);
    if (row === 2) {
      for (const side of [-1, 1]) {
        for (let j = 0; j < 4; j++) oval(c, u + r * side * (0.6 + 0.108 * j), top + wh - r * 0.05 + r * 8 * arrive ** 2, r * 0.067, r * (0.2 + j % 2 * 0.08), skins[i % 5]);
      }
    }
  }
  c.restore();
  line(c, mid, top, mid, top + wh, '#351921', r * 0.12);
  line(c, left - 14, top + wh + 3, left + ww + 14, top + wh + 3, '#ed9448', 5);
  // Nell hears the sound before the camera finds the crowd.
  face(c, x, y, size, 12, time, !reduced && t > 27 && t < 35);
  // Restage the same marked fault under the window, using the take
  // just previewed even when a stronger earlier take will be kept.
  const style = g ? habit(g.current) : 'centre', timed = style === 'early' || style === 'late';
  const drop = style === 'leftDrop' || style === 'rightDrop';
  const at = drop ? g.copy.path.length - 1 : g?.current.peak;
  const offset = g?.copy.path[at]?.[3] ?? 0;
  const target = mid + size * 1.55, level = height * 0.721, disc = size * 0.6;
  const when = 228 + (timed ? clamp(g.copy.lift, -48, 48) : 0);
  const u = reduced ? 1 : clamp((t - when) / 26);
  const slide = offset / (0.46 + Math.abs(offset));
  const mx = target + (timed || style === 'centre' ? 0 : size * 1.95 * u * slide);
  const my = level + (timed ? size * 1.4 * u * u : 0);
  c.beginPath();
  c.arc(target, level, disc * 1.4, 0, Math.PI * 2);
  c.strokeStyle = '#ffe6b1';
  c.lineWidth = 3;
  c.stroke();
  if (timed) {
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const beat = g.set.knocks[1] - g.set.first;
    const y = level - size * 1.21;
    for (let i = 0; i < 3; i++) {
      const x = target + (i - 1) * size * 0.7;
      const struck = t >= 228 - (2 - i) * beat;
      oval(c, x, y, size * 0.31, size * 0.31, struck ? '#621c21' : '#ffedbd');
      c.font = 'bold ' + typeSize(size * 0.44) + 'px Georgia, serif';
      c.fillStyle = struck ? '#fff3bf' : '#37151b';
      c.fillText(W.numbers[i], x, y);
    }
  }
  // The pole pivots in Nell's hand as the top slips away.
  const gripX = mid + size * 0.65, gripY = level + size * (timed ? 2.22 : 1.42);
  const palm = timed ? target : gripX;
  const foot = Math.min(h, gripY + size * 0.6);
  const slope = timed ? 0 : (palm - mx) / (gripY - my);
  c.lineCap = 'round';
  line(c, mx, my, palm + slope * (foot - gripY), foot, '#2d1720', Math.max(3, size * 0.1));
  line(c, x + size * 0.8, y + size * 1.42, palm, gripY, '#4a1720', size * 0.56);
  line(c, x + size * 0.8, y + size * 1.42, palm, gripY, '#a33421', size * 0.44);
  star(c, palm - size * 0.47, gripY - size * 0.05, size * 0.18, gold);
  oval(c, palm, gripY, size * 0.29, size * 0.25, '#e5975d');
  for (let i = -1; i <= 1; i++) line(c, palm, gripY + i * size * 0.1,
    palm + size * 0.22, gripY + i * size * 0.1, '#843e2b', 1);
  oval(c, mx, my, disc, disc, '#ffedaf');
  if (style !== 'centre' && u > 0.8) signature(c, mx, my, disc * 0.64);
  else star(c, mx, my, disc * 0.44, '#d87a39');
  c.restore();
}

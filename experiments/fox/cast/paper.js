// Match the four label sizes in style.css in stage coordinates.
export const typeSize = size => size < 13 ? 12 : size < 16 ? 14 : size < 26 ? 18 : 32;

// Artwork is cut once at a common scale, 100 drawing units per moon radius.
// Cut-outs show the actual cloth through each sheet. The hinge is a separate pin.
const ink = '#26151b', soot = '#180f16', red = '#953b24', gold = '#ffce76';
const tau = Math.PI * 2;
export function oval(c, x, y, rx, ry, color, tilt = 0) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, tilt, 0, tau);
  c.fillStyle = color;
  c.fill();
}
const shapes = new Map();
export function cut(c, d, color, stroke, width = 1) {
  if (!shapes.has(d)) shapes.set(d, new Path2D(d));
  const p = shapes.get(d);
  if (color) {
    c.fillStyle = color;
    c.fill(p, 'evenodd');
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = width;
    c.stroke(p);
  }
}
export function line(c, x, y, u, v, color, width) {
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(u, v);
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}
export function star(c, x, y, r, color, angle = 0) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(r, r);
  cut(c, 'M0 -1 L.17 -.22 .74 0 .16 .17 0 1 -.17 .19 -.76 0 -.15 -.18Z', color);
  c.restore();
}
export function random(seed) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
}
function pierce(c, fn) {
  c.save();
  c.globalCompositeOperation = 'destination-out';
  fn();
  c.restore();
}
function pin(c, x, y, r) {
  oval(c, x, y, r + 3, r + 3, soot);
  oval(c, x, y, r, r, '#bd7541');
  oval(c, x, y, r * 0.5, r * 0.5, ink);
  oval(c, x - r * 0.46, y - r * 0.5, r * 0.18, r * 0.21, gold);
}
function moon(c) {
  // A cut rim with an inset disc of pale tissue and a sleeping profile.
  cut(c, 'M-6 -99 L16 -100 33 -94 45 -90 63 -78 78 -64 91 -42 98 -21 100 4 96 28 94 35 82 56 67 73 48 87 19 98 0 99 -26 96 -48 88 -70 71 -85 52 -95 31 -100 6 -98 -21 -90 -44 -75 -66 -51 -86 -24 -97Z', ink);
  const paper = c.createRadialGradient(-21, -30, 0, 0, 0, 103);
  paper.addColorStop(0, '#fffde2');
  paper.addColorStop(0.68, '#ffecaa');
  paper.addColorStop(1, '#f4b75c');
  oval(c, 0, 0, 91, 93, paper, 0.33);
  cut(c, 'M-5 -93 Q-61 -40 -31 13 L-16 21 -27 30 Q-23 77 29 88 L12 93 -20 92 -46 80 -70 61 -87 35 -93 1 -86 -36 -70 -62 -36 -87Z', '#da813b70');
  cut(c, 'M-44 -22 Q-25 -8 -9 -23 Q-23 -1 -44 -22 M20 -13 Q41 1 56 -17 Q44 10 20 -13 M5 -9 L14 13 2 14 9 10Z', '#5c3021');
  cut(c, 'M-3 32 Q14 43 27 27 Q17 48 -3 32', ink);
  oval(c, -39, 9, 12, 8, '#e89659a6');
  oval(c, 48, 14, 10, 7, '#e89659a6');
  for (const [x, y, r] of [[-44, -51, 10], [2, -63, 6], [65, -37, 6], [-60, 32, 7], [36, 57, 8]]) star(c, x, y, r, '#a75728');
  pin(c, 0, 85, 4);
}
function head(c) {
  // Front and back ears, swept cheeks, pinholes in the ear and bright eye.
  cut(c, 'M115 -33 L129 -102 133 -92 161 -181 176 -153 194 -94 205 -60 203 -36Z', '#402020');
  cut(c, 'M15 -87 L42 -82 100 -60 123 -64 135 -85 138 -76 154 -90 166 -80 188 -89 199 -112 264 -169 259 -144 253 -94 245 -65 233 -40 257 -18 276 27 252 14 287 65 255 51 264 77 227 64 221 99 193 88 165 96 143 87 100 95 73 74 56 33 28 -51Z', ink);
  cut(c, 'M28 -47 L57 -4 102 32 136 43 163 69 216 60 185 79 133 90 77 69Z', '#4b2420');
  cut(c, 'M7 -73 Q-14 -91 9 -106 L32 -107 49 -96 44 -77 28 -61Z', soot);
  oval(c, 15, -98, 9, 3.5, '#e9905266', -0.36);
  pierce(c, () => {
    cut(c, 'M200 -73 L251 -143 238 -94 216 -52 219 -83Z M118 -14 Q136 -50 167 -13 Q149 22 118 -14Z M170 5 L223 -15 186 12Z M178 21 L239 18 191 33Z M181 40 L225 49 185 51Z', ink);
    star(c, 146, 54, 12, ink, -0.27);
    for (let i = 0; i < 5; i++) oval(c, 207 + 7 * i, -49 - 11 * i, 2, 3, ink);
  });
  oval(c, 139, -18, 6, 12, ink, -0.27);
  oval(c, 136, -23, 2, 3, gold);
  for (const [x, y] of [[69, -20], [77, -35], [86, -20]]) oval(c, x, y, 2.7, 2.7, gold);
  cut(c, 'M72 -16 L-15 -26 M79 -9 L-4 3 M92 -4 L25 29', null, ink, 2.2);
  pin(c, 86, 56, 9);
}
function jaw(c) {
  cut(c, 'M17 -80 L32 -75 40 -29 49 -42 56 -9 64 -17 71 11 115 42 106 69 81 78 52 57 28 7 16 -43Z', soot);
  cut(c, 'M25 -60 L32 -23 47 22 69 54 47 33 28 -7Z', '#8a4029');
}
function body(c) {
  cut(c, 'M106 64 Q155 66 210 34 L206 81 245 124 223 119 264 157 242 151 277 201 Q310 266 238 282 L108 282 101 271 126 254 116 197 91 164 100 171 86 146 71 142 81 113 69 121Z', ink);
  cut(c, 'M104 98 L133 136 128 118 151 137 198 90 161 161 160 146 140 199 109 173Z', '#632922');
  cut(c, 'M122 220 L137 270 171 273 165 291 76 291 77 280 100 267Z M195 262 L194 283 268 286 285 277 263 260Z', soot);
  cut(c, 'M88 79 Q149 119 224 62 L235 82 216 99 243 134 210 119 218 152 192 108 Q131 132 79 100Z', red);
  for (let i = 0; i < 6; i++) oval(c, 98 + 20 * i, 99 + Math.sin(i * 0.7) * 7, 3, 3, '#ed9850');
  pierce(c, () => {
    cut(c, 'M170 245 Q163 185 218 185 Q174 198 170 245 M136 221 L143 265 136 262Z', ink);
    star(c, 152, 142, 13, ink);
    star(c, 201, 232, 9, ink);
  });
  pin(c, 180, 173, 7);
}
function tail(c) {
  cut(c, 'M224 273 Q313 291 365 251 Q434 202 431 115 L426 123 417 81 403 92 Q369 52 453 -32 L415 -26 386 -17 393 -27 350 -6 323 19 325 6 304 32 286 79 293 71 288 110 310 158 Q346 217 224 246Z', ink);
  cut(c, 'M313 47 L328 18 325 45 351 19 388 -4 381 20 425 -17 Q365 36 383 89 L362 73 349 100 337 65 318 96Z', '#ab4928');
  pierce(c, () => {
    cut(c, 'M305 105 Q330 128 343 172 Q314 149 305 105 M344 113 Q369 127 357 164 M401 122 Q399 156 370 169 M378 184 Q387 202 359 211', ink);
    star(c, 349, 192, 11, ink);
    star(c, 393, 107, 7, ink);
  });
}
function nell(c, lit) {
  // Profile in the near wing. A loose curl, hair ribbon and coat collar.
  cut(c, 'M-89 -56 Q-108 -88 -91 -127 L-99 -156 -56 -139 Q-26 -180 8 -144 L-46 -106 -17 -74 -70 -93Z', '#713125');
  cut(c, 'M233 -149 Q101 -192 -20 -110 Q-81 -92 -96 -34 Q-141 -20 -114 11 Q-100 20 -93 2 Q-109 14 -108 1 Q-88 -12 -86 1 L-91 27 -116 55 -107 64 -94 65 -88 75 -94 80 -83 85 -83 97 Q-83 116 -35 112 L-32 141 Q-114 172 -122 321 L260 365Z', soot);
  cut(c, 'M-88 -10 Q-43 11 -52 65 Q-51 21 -19 36 Q-52 -16 -36 -57L-96 -11Z', ink);
  cut(c, 'M-33 133 L27 157 57 125 70 166 15 195 -57 146Z', '#512322');
  pierce(c, () => {
    cut(c, 'M-88 29 Q-79 17 -65 27 Q-76 42 -88 29 M-65 -31 Q-52 -82 -11 -75 Q-43 -74 -65 -31', ink);
    star(c, -15, -57, 11, ink);
  });
  if (lit) {
    // Light catches the cheek, the hairline, and the edge of the bow.
    cut(c, 'M-89 -56 L-94 -129 -98 -154 -56 -137 -35 -149 -61 -111 -59 -90Z', '#cf4734', '#ffb042', 2);
    cut(c, 'M-97 -33 Q-71 -95 23 -101 Q-45 -77 -31 -10 Q-19 21 2 27 Q-38 32 -28 73 Q-32 102 -1 110 Q-57 126 -82 104 L-84 87 -94 80 -88 75 -94 65 -108 65 -115 55 -92 26 -87 5Z', '#793434');
    cut(c, 'M-88 1 L-91 28 -116 55 -108 64 -93 65 -87 75 -94 79 -84 84 -82 100 Q-78 116 -35 111', null, '#ffb556', 3.8);
    cut(c, 'M-89 -2 Q-80 -75 16 -94 Q-26 -75 -18 -3 Q-46 -21 -47 -47 L-60 -24 -60 -48Z', '#181527');
    cut(c, 'M-116 -15 Q-135 9 -112 15 Q-97 18 -93 3 M-32 141 Q-86 156 -106 237', null, '#e48045', 3);
    cut(c, 'M-87 15 Q-71 6 -59 20', null, '#2b1321', 4);
    oval(c, -61, 54, 16, 7, '#bf5335', -0.13);
    star(c, -8, -55, 16, '#ed9845');
    for (let i = 0; i < 3; i++) oval(c, -77 + i * 6, 49 - (i % 2) * 5, 1.8, 1.8, gold);
    cut(c, 'M-31 135 L19 153 39 138 72 180 -13 171 -60 151Z', '#bb3f31');
  }
  oval(c, -78, 29, 11, 6, lit ? '#ffd896' : '#f69d5e');
  oval(c, -82, 29, 4, 6, ink);
  oval(c, -84, 26, 1.8, 1.8, '#fffadd');
  line(c, -86, 26, -102, 20, soot, 2);
}
function hand(c) {
  cut(c, 'M170 -25 L66 -20 Q47 -37 9 -30 L-21 -25 Q-33 -20 -25 -11 Q-36 -4 -28 3 Q-34 13 -23 17 Q-24 28 -9 28 L41 29 67 21 173 45Z', soot);
  for (const y of [-11, 2, 15]) line(c, -26, y, -5, y - 2, '#613026', 2);
  cut(c, 'M74 -30 L111 -33 100 36 65 29Z', '#733026');
  star(c, 87, -4, 10, gold);
}

const drawings = { moon, head, body, tail, jaw, nell, hand };
const boxes = { moon: [-111, -111, 222, 222], head: [-29, -193, 330, 309],
  body: [56, 19, 250, 288], tail: [204, -50, 267, 355], jaw: [2, -97, 130, 189],
  nell: [-151, -199, 438, 582], hand: [-44, -50, 236, 113] };

export function sprite(name, density, penumbra, lit) {
  const [left, top, width, height] = boxes[name];
  const pad = Math.ceil(penumbra);
  const x = left - pad, y = top - pad, w = width + pad * 2, h = height + pad * 2;
  const sheet = document.createElement('canvas');
  sheet.width = Math.ceil(w * density);
  sheet.height = Math.ceil(h * density);
  const c = sheet.getContext('2d');
  c.scale(density, density);
  c.translate(-x, -y);
  drawings[name](c, lit);
  const r = random(117);
  c.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < w * h / 21; i++) {
    c.fillStyle = r() > 0.5 ? '#f5cb8d12' : '#10061315';
    c.fillRect(x + r() * w, y + r() * h, r() * 3, 1.5);
  }
  if (penumbra < 0.4) return { sheet, x, y, w, h };
  // Average the occlusion of 24 equal areas of a disc source. This is a
  // one-time convolution in puppet coordinates for each cached depth.
  const soft = document.createElement('canvas');
  soft.width = sheet.width;
  soft.height = sheet.height;
  const b = soft.getContext('2d');
  b.globalCompositeOperation = 'lighter';
  b.globalAlpha = 1 / 24;
  for (let i = 0; i < 24; i++) {
    const u = penumbra * density * Math.sqrt((i + 0.5) / 24);
    b.drawImage(sheet, Math.cos(i * 2.4) * u, Math.sin(i * 2.4) * u);
  }
  return { sheet: soft, x, y, w, h };
}

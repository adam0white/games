import { seeded } from '../kit/seed.js';
import { done } from './sim.js';
import { coats, layout, frame, shiftOf, evening } from './night.js';

// The valley from the side, on a plain 2D canvas, for browsers without WebGL.
// Same call as scene.js. Land and sky are painted once per size and weather;
// rails, crews, train and weather are drawn every frame from the state.
const { sin, cos, PI, min, max, floor, round, abs } = Math;
const TAU = PI * 2, clamp = (v, a, b) => max(a, min(b, v)), ease = u => u * u * (3 - 2 * u), fract = v => v - floor(v);
const looks = {
  moon: { sky: ['#070d24', '#132a57', '#3f6796'], far: ['#22406e', '#18305a'], hill: '#17364f', field: ['#28585a', '#1c4548'], ground: ['#2f6a58', '#12302f'], rim: '#7fc0ae', rock: ['#5b6b8c', '#2f3c5a'],
    tree: '#123c3c', leaf: '#1f5750', water: ['#3b7fae', '#123a63'], moon: '#f2f6ff', halo: '#9fc4ff', star: '#e6eeff', cloud: '#2b4470' },
  ember: { sky: ['#140b22', '#402243', '#a4584c'], far: ['#5a2f4a', '#3d2340'], hill: '#38243a', field: ['#5b4640', '#413338'], ground: ['#74583f', '#2a1f26'], rim: '#e0a56c', rock: ['#8a6a68', '#46343f'],
    tree: '#2b2230', leaf: '#4a3a38', water: ['#a86a5c', '#3c2744'], moon: '#ffdca6', halo: '#ff9e5c', star: '#ffe9cf', cloud: '#5c3548' },
};
const WIN = '#ffd98a', RAIL = '#cfd9e4', WOOD = '#8a5b3a', DARK = '#171a24';

export function valley(canvas) {
  const g = canvas.getContext('2d');
  if (!g) throw new Error('No 2D canvas');
  const sprites = {}, paper = (w, h) => { const c = document.createElement('canvas'); c.width = max(1, round(w)); c.height = max(1, round(h)); return c; };
  function soft(color) {
    if (sprites[color]) return sprites[color];
    const c = paper(64, 64), p = c.getContext('2d'), fade = p.createRadialGradient(32, 32, 0, 32, 32, 32);
    fade.addColorStop(0, color); fade.addColorStop(.35, color + '77'); fade.addColorStop(1, color + '00');
    p.fillStyle = fade; p.fillRect(0, 0, 64, 64);
    return sprites[color] = c;
  }
  function glow(color, x, y, r, a = 1, ry = r) { g.globalAlpha = a; g.globalCompositeOperation = 'lighter'; g.drawImage(soft(color), x - r, y - ry, r * 2, ry * 2); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; }
  const rect = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const disc = (c, x, y, r, ry = r) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, r, ry, 0, 0, TAU); g.fill(); };
  const round_ = (c, x, y, w, h, r) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
  const line = (c, w, ...p) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };

  // Everything that depends on size, line, look and weather only.
  let land = null;
  function survey(s, w, h, dpr, look, sky, ride) {
    const key = [w, h, dpr, look, sky, ride, s.setup.level, s.setup.puzzle, s.works.map(w => w.need)].join('/');
    if (land?.key === key) return land;
    const L = looks[look], k = clamp(min(h / 400, w / 640), .42, 1.6) * (ride ? 1.3 : 1), W = ride ? max(w * 2.3, 1500 * k) : w;
    const ty = round(h * (ride ? .66 : .62)), camp = round(h * .875), xL = (ride ? 300 : 118) * k, xR = W - (ride ? 330 : 112) * k;
    const parts = layout(s, xL, xR - xL), rnd = seeded('valley' + s.setup.level), frost = sky === 'frost', storm = sky === 'storm';
    const water = ty + 36 * k, bank = min(ty + 62 * k, h * .8);
    const lay = (c, r = dpr) => { const p = c.getContext('2d'); p.scale(r, r); return p; };

    const heaven = paper(w * dpr, h * dpr); let p = lay(heaven);
    let fade = p.createLinearGradient(0, 0, 0, ty);
    L.sky.forEach((c, i) => fade.addColorStop([0, .5, 1][i], c));
    p.fillStyle = fade; p.fillRect(0, 0, w, h);
    const stars = [];
    if (!storm) for (let i = 0; i < 150; i++) {
      const x = rnd() * w, y = rnd() ** 1.4 * ty * .85, r = (.35 + rnd() ** 4 * 1.3) * max(.8, k);
      p.globalAlpha = (.35 + rnd() * .6) * (sky === 'rain' ? .3 : 1); p.fillStyle = L.star; p.beginPath(); p.arc(x, y, r, 0, TAU); p.fill();
      if (i % 4 === 0 && y < ty - h * .4 && sky !== 'rain') stars.push(x, y, r);
    }
    p.globalAlpha = 1;
    if (storm) { p.fillStyle = '#070b18aa'; p.fillRect(0, 0, w, h); }
    const mx = w * .8, my = h * .19, mr = 21 * max(k, .7);
    if (!storm) {
      p.globalAlpha = sky === 'rain' ? .35 : .55; p.drawImage(soft(L.halo), mx - mr * 6, my - mr * 6, mr * 12, mr * 12);
      p.globalAlpha = sky === 'rain' ? .55 : 1; p.fillStyle = L.moon; p.beginPath(); p.arc(mx, my, mr, 0, TAU); p.fill();
      p.globalAlpha *= .13; p.fillStyle = '#42506e'; for (const [dx, dy, r] of [[-.35, -.2, .24], [.3, .25, .3], [.1, -.5, .14], [-.3, .45, .16]]) { p.beginPath(); p.arc(mx + dx * mr, my + dy * mr, r * mr, 0, TAU); p.fill(); }
      p.globalAlpha = 1;
    }
    for (let i = 0; i < (storm ? 60 : sky === 'rain' ? 30 : 7); i++) {
      const x = rnd() * w, y = (storm || sky === 'rain' ? rnd() * .2 : .12 + rnd() * .25) * h, rw = (70 + rnd() * 150) * k;
      p.globalAlpha = storm ? .9 : sky === 'rain' ? .6 : .22; p.drawImage(soft(storm ? (i % 3 ? '#39435f' : '#151b2e') : L.cloud), x - rw, y - rw * .24, rw * 2, rw * .48);
    }
    p.globalAlpha = 1;

    // Two mountain ranges, wider than the window so a ride can slide them.
    const range = (color, edge, base, tall, step, snow) => {
      const c = paper(w * 1.5 * dpr, h * dpr), q = lay(c), peaks = [];
      for (let x = -step; x < w * 1.5 + step; x += step * (.6 + rnd() * .7)) peaks.push([x, base - tall * (.35 + rnd() * .65)]);
      const f = q.createLinearGradient(0, base - tall, 0, base + 30 * k); f.addColorStop(0, color); f.addColorStop(1, edge);
      q.fillStyle = f; q.beginPath(); q.moveTo(-10, h);
      peaks.forEach(([x, y], i) => { if (i) { const [a, b] = peaks[i - 1]; q.lineTo((a + x) / 2, base - tall * .22 * (1 + sin(i * 2.4) * .5)); } q.lineTo(x, y); });
      q.lineTo(w * 1.6, h); q.fill();
      if (snow) for (const [x, y] of peaks) {
        const d = tall * .17; q.globalAlpha = frost ? .75 : .34; q.fillStyle = '#e2ecff'; q.beginPath(); q.moveTo(x, y);
        q.lineTo(x + d * .8, y + d); q.lineTo(x + d * .25, y + d * .72); q.lineTo(x - d * .1, y + d * 1.15); q.lineTo(x - d * .75, y + d * .9); q.fill(); q.globalAlpha = 1;
      }
      return c;
    };
    const far = range(L.far[0], L.far[1], ty - 16 * k, h * .4, 120 * k, true), near = range(L.hill, L.field[0], ty - 6 * k, h * .19, 95 * k, false);

    // The land the line crosses. Dark gaps are cut for the rivers.
    const r = min(dpr, 8000 / W), base = paper(W * r, h * r); p = lay(base, r);
    const pine = (x, y, t, c) => {
      p.fillStyle = '#1a1620'; p.fillRect(x - t * .04, y - t * .15, t * .08, t * .17);
      p.fillStyle = c; for (let j = 0; j < 3; j++) { const b = y - t * (.12 + j * .25), q = t * (.27 - j * .065); p.beginPath(); p.moveTo(x - q, b); p.lineTo(x, b - t * .4); p.lineTo(x + q, b); p.fill(); }
      if (frost) { p.fillStyle = '#dcebf5aa'; p.beginPath(); p.moveTo(x - t * .1, y - t * .82); p.lineTo(x, y - t * 1.02); p.lineTo(x + t * .1, y - t * .82); p.fill(); }
    };
    fade = p.createLinearGradient(0, ty - 26 * k, 0, ty + 20 * k); fade.addColorStop(0, frost ? '#6f8fa0' : L.field[0]); fade.addColorStop(1, frost ? '#4d7183' : L.field[1]);
    p.fillStyle = fade; p.beginPath(); p.moveTo(0, h);
    for (let x = 0; x <= W + 8; x += 8) p.lineTo(x, ty - (15 + sin(x / (90 * k)) * 5 + sin(x / (37 * k) + 2) * 2.5) * k);
    p.lineTo(W, h); p.fill();
    const wet = (x, pad) => parts.some(([a, b], i) => s.works[i].kind !== 'plain' && x > a - pad && x < b + pad);
    for (let i = 0; i < W / (17 * k); i++) { const x = rnd() * W; if (!wet(x, 8 * k)) pine(x, ty - (4 + rnd() * 8) * k, (26 + rnd() * 30) * k, rnd() > .5 ? L.tree : L.leaf); }

    // Rock above the tunnels.
    parts.forEach(([a, b], i) => {
      if (s.works[i].kind !== 'tunnel') return;
      const m = (a + b) / 2, top = min(h * .4, 150 * k), half = (b - a) / 2 + 26 * k, crest = [];
      for (let j = 0; j <= 14; j++) { const u = j / 14 * 2 - 1; crest.push([m + u * half, ty - top * (1 - abs(u) ** 2.6) * (.86 + .14 * sin(j * 2.1 + i)) ]); }
      fade = p.createLinearGradient(0, ty - top, 0, ty + 10 * k); fade.addColorStop(0, frost ? '#a9bccb' : L.rock[0]); fade.addColorStop(1, L.rock[1]);
      p.fillStyle = fade; p.beginPath(); p.moveTo(m - half - 14 * k, ty + 8 * k); crest.forEach(([x, y]) => p.lineTo(x, y)); p.lineTo(m + half + 14 * k, ty + 8 * k); p.fill();
      p.save(); p.clip();
      for (let j = 0; j < 9; j++) { p.strokeStyle = j % 2 ? '#ffffff16' : '#0a102033'; p.lineWidth = (2 + rnd() * 3) * k; p.beginPath(); const y = ty - top + (j + .4) * top / 8; p.moveTo(m - half, y + 12 * k); p.bezierCurveTo(m - half / 3, y - 12 * k, m + half / 3, y + 10 * k, m + half, y - 6 * k); p.stroke(); }
      p.fillStyle = '#070b1840'; p.beginPath(); p.moveTo(m + half * .15, ty - top * 1.1); p.lineTo(m + half * 1.2, ty - top); p.lineTo(m + half * 1.2, ty + 9); p.lineTo(m + half * .5, ty + 9); p.fill();
      p.restore();
      p.strokeStyle = frost ? '#f3f9ff' : L.rim; p.globalAlpha = frost ? .9 : .55; p.lineWidth = (frost ? 5 : 2) * k; p.lineJoin = 'round'; p.beginPath(); crest.forEach(([x, y], j) => j ? p.lineTo(x, y) : p.moveTo(x, y)); p.stroke(); p.globalAlpha = 1;
      for (let j = 2; j < 13; j += 2 + floor(rnd() * 2)) pine(crest[j][0], crest[j][1] + 5 * k, (20 + rnd() * 16) * k, L.leaf);
    });

    // Rivers, then the near bank with its cuts.
    parts.forEach(([a, b], i) => {
      if (s.works[i].kind !== 'bridge') return;
      fade = p.createLinearGradient(0, ty - 20 * k, 0, bank + 8 * k); fade.addColorStop(0, L.water[1]); fade.addColorStop(.45, L.water[0]); fade.addColorStop(1, L.water[1]);
      p.fillStyle = fade; p.beginPath(); p.moveTo(a + (b - a) * .38, ty - 14 * k); p.lineTo(a + (b - a) * .62, ty - 14 * k); p.quadraticCurveTo(b - 12 * k, ty + 4 * k, b, bank + 9 * k); p.lineTo(a, bank + 9 * k); p.quadraticCurveTo(a + 12 * k, ty + 4 * k, a + (b - a) * .38, ty - 14 * k); p.fill();
    });
    fade = p.createLinearGradient(0, ty, 0, h); fade.addColorStop(0, frost ? '#a9c4cf' : L.ground[0]); fade.addColorStop(1, frost ? '#466577' : L.ground[1]);
    p.fillStyle = fade; p.beginPath(); p.moveTo(0, h); p.lineTo(0, ty + 5 * k);
    const edge = [[0, ty + 5 * k]];
    parts.forEach(([a, b], i) => {
      if (s.works[i].kind !== 'bridge') { edge.push([a, ty + 5 * k], [b, ty + 5 * k]); return; }
      const lip = min(13 * k, (b - a) * .16);
      edge.push([a, ty + 5 * k], [a + lip * .5, ty + 16 * k], [a + lip, bank - 6 * k], [a + lip * 2.2, bank + 4 * k], [(a + b) / 2, bank + 7 * k], [b - lip * 2.2, bank + 3 * k], [b - lip, bank - 6 * k], [b - lip * .5, ty + 16 * k], [b, ty + 5 * k]);
    });
    edge.push([W, ty + 5 * k]);
    for (const [x, y] of edge) p.lineTo(x, y);
    p.lineTo(W, h); p.fill();
    p.strokeStyle = frost ? '#eef8ff' : L.rim; p.globalAlpha = .5; p.lineWidth = 1.6 * k; p.beginPath(); edge.forEach(([x, y], i) => i ? p.lineTo(x, y) : p.moveTo(x, y)); p.stroke(); p.globalAlpha = 1;
    // A stone bed under the line, and bushes on the open slope.
    for (const [a, b] of [[0, xL], ...parts.filter((_, i) => s.works[i].kind !== 'bridge'), [xR, W]]) {
      fade = p.createLinearGradient(0, ty + 5 * k, 0, ty + 17 * k); fade.addColorStop(0, frost ? '#8fa6b3' : L.rock[1]); fade.addColorStop(1, (frost ? '#8fa6b3' : L.rock[1]) + '00');
      p.fillStyle = fade; p.fillRect(a, ty + 5 * k, b - a, 12 * k);
      for (let x = a + 3 * k; x < b - 3 * k; x += (4 + rnd() * 6) * k) { p.fillStyle = rnd() > .5 ? '#ffffff22' : '#0a102033'; p.fillRect(x, ty + (6 + rnd() * 5) * k, 3 * k, 1.8 * k); }
    }
    for (let i = 0; i < W / (46 * k); i++) {
      const x = rnd() * W, y = ty + (24 + rnd() * 26) * k, q = (6 + rnd() * 8) * k; if (parts.some(([a, b], j) => s.works[j].kind === 'bridge' && x > a - 14 * k && x < b + 14 * k)) continue;
      p.fillStyle = '#04081433'; p.beginPath(); p.ellipse(x, y + 1, q * 1.7, q * .3, 0, 0, TAU); p.fill();
      for (const [dx, m, c] of [[-.8, .75, L.tree], [.75, .7, L.tree], [0, 1, L.leaf]]) { p.fillStyle = c; p.beginPath(); p.arc(x + dx * q, y - q * m * .55, q * m, PI, 0); p.fill(); p.fillRect(x + dx * q - q * m, y - q * m * .56, q * m * 2, q * m * .5); if (frost) { p.fillStyle = '#e8f4fbbb'; p.beginPath(); p.arc(x + dx * q, y - q * m * .75, q * m * .7, PI, 0); p.fill(); } }
    }
    // A worn path, grass, stones and flowers down to the bottom edge.
    p.globalAlpha = .13; p.strokeStyle = '#f2dfb0'; p.lineWidth = 13 * k; p.beginPath(); for (let x = -20; x < W + 20; x += 20) p.lineTo(x, h * .795 + sin(x / (130 * k)) * 4 * k); p.stroke(); p.globalAlpha = 1;
    const tuft = (x, y, t, c) => { p.strokeStyle = c; p.lineWidth = max(.7, 1.2 * k); p.beginPath(); for (const d of [-.6, -.2, .25, .6]) { p.moveTo(x + d * t * .3, y); p.quadraticCurveTo(x + d * t * .4, y - t * .6, x + d * t, y - t); } p.stroke(); };
    for (let i = 0; i < W / (3.4 * k); i++) {
      const v = rnd(), x = rnd() * W, y = bank + 12 * k + v * (h - bank - 8 * k), t = (4 + v * 9) * k;
      tuft(x, y, t, frost ? (rnd() > .5 ? '#e4f2f877' : '#33536577') : (rnd() > .5 ? L.rim + '55' : L.tree + '99'));
      if (i % 11 === 0 && !frost) { p.fillStyle = ['#ffe08a', '#f7b7c8', '#cfe3ff'][i % 3]; p.globalAlpha = .75; p.beginPath(); p.arc(x + t * .5, y - t, 1.5 * k, 0, TAU); p.fill(); p.globalAlpha = 1; }
      if (i % 29 === 0) { p.fillStyle = L.rock[1]; p.beginPath(); p.ellipse(x, y, 7 * k, 4 * k, 0, 0, TAU); p.fill(); p.fillStyle = L.rock[0]; p.beginPath(); p.ellipse(x - k, y - 1.4 * k, 5 * k, 2.4 * k, 0, 0, TAU); p.fill(); }
    }
    for (let x = -10; x < W + 30; x += (24 + rnd() * 34) * k) tuft(x, h + 3, (17 + rnd() * 15) * k, L.tree);

    // Dawn, laid over the sky with its strength.
    const morning = paper(8, h); p = morning.getContext('2d'); fade = p.createLinearGradient(0, 0, 0, ty);
    fade.addColorStop(0, '#5d7fb4'); fade.addColorStop(.55, '#f0a58a'); fade.addColorStop(1, '#ffe0a0'); p.fillStyle = fade; p.fillRect(0, 0, 8, h);
    // Between nights the camera stands still, so all of it goes down as one sheet.
    let still = null;
    if (!ride) { still = paper(w * dpr, h * dpr); p = lay(still); p.drawImage(heaven, 0, 0, w, h); p.drawImage(far, -.06 * w, 0, w * 1.5, h); p.drawImage(near, -.135 * w, 0, w * 1.5, h); p.drawImage(base, 0, 0, W, h); }
    return land = { key, L, k, W, w, h, ty, camp, xL, xR, parts, water, bank, heaven, still, far, near, base, stars, morning, frost, storm };
  }

  // One worker: coat, hat of the crew's foreman, and what the body is doing.
  function person(x, y, z, i, pose, t, dir = 1, boss = true) {
    g.save(); g.translate(x, y); g.scale(z * dir, z);
    const skin = ['#e9b995', '#d9a57e', '#a8714c', '#f0c9a8'][i], step = pose === 'walk' ? sin(t * 17) : 0, sit = pose === 'sit' || pose === 'hurt', lift = sit ? 7 : pose === 'walk' ? -abs(step) * 1.2 : 0;
    g.lineCap = 'round';
    g.fillStyle = '#04081455'; g.beginPath(); g.ellipse(0, .5, 7, 1.8, 0, 0, TAU); g.fill();
    if (sit) line('#2b2c3c', 3.2, -1, -4, 5, -5, 7, -.5); else { line('#2b2c3c', 3.2, -1, -11, -2 - step * 4.5, -.8); line('#383a4d', 3.2, 1, -11, 2 + step * 4.5, -.8); }
    g.translate(0, lift);
    const lean = pose === 'work' ? .16 + sin(t * 9) * .12 : pose === 'push' ? .3 : pose === 'hurt' ? -.25 : 0;
    g.translate(0, -10); g.rotate(lean);
    round_(coats[i], -4.6, -12.5, 9.2, 14, 3.4); g.fillStyle = '#00000026'; g.fillRect(-4.6, -9, 3, 10); g.fillStyle = '#ffffff40'; g.fillRect(3, -10, 1.3, 9);
    disc(skin, .4, -16.4, 4.2); disc('#20161a', 2.3, -16.4, .65);
    if (i === 0) { disc('#d8483f', .1, -18.4, 4.7, 3.1); disc('#d8483f', -4.6, -16.5, 1.7); }
    if (i === 1) { disc('#8b93a1', .2, -19.2, 4.8, 2.2); rect('#6f7785', 1, -19.2, 6.6, 1.5); }
    if (i === 2) { rect('#33508c', -4.2, -20, 8.6, 3.2); line('#33508c', 1.6, -4, -18, -7, -16); }
    if (i === 3) { disc('#c99a52', .2, -18.6, 7.4, 1.6); disc('#c99a52', .2, -20.2, 3.7, 2.7); }
    if (pose === 'hurt') rect('#fff', -4, -18.8, 8.6, 2);
    const arm = coats[i];
    if (pose === 'work') { const a = -1.15 + sin(t * 9) * .95; g.save(); g.translate(1, -9); g.rotate(a); line(arm, 2.8, 0, 0, 7, 0); line('#b98a5a', 1.6, 5, 0, 16, 0); line('#dfe8f0', 2.4, 15, -4.5, 17, 0, 15, 4.5); g.restore(); }
    else if (pose === 'push') line(arm, 2.8, 1, -9, 9, -6);
    else if (pose === 'wave') { const a = sin(t * 7 + i) * .4; line(arm, 2.8, 1, -9, 6 + a * 5, -18); if (boss) { disc('#ffe6a0', 7 + a * 6, -20, 2); } }
    else if (sit) line(arm, 2.8, 1, -8, 6, -5);
    else { line(arm, 2.8, 1, -9, 4.5, -2.5); if (boss) { rect('#3a3d4a', 3.2, -2, 3.4, 4.4); disc(WIN, 4.9, .3, 1.5); } else line('#b98a5a', 1.5, 3, -1, -5, -19); }
    g.restore();
  }
  function crew(i, x, y, z, pose, t, dir) {
    for (const [dx, dy, n] of [[-11, -1.5, 1], [10, -1, 2]]) person(x + dx * z, y + dy * z, z * .92, i, pose, t + n * .23, dir, false);
    person(x, y + 1.5 * z, z * 1.12, i, pose, t, dir, true);
  }

  const wheel = (x, y, r, turn) => { disc('#0e1018', x, y, r); g.strokeStyle = '#8d96a8'; g.lineWidth = r * .16; g.beginPath(); g.arc(x, y, r * .74, 0, TAU); for (let j = 0; j < 3; j++) { const a = turn + j * PI / 3; g.moveTo(x - cos(a) * r * .7, y - sin(a) * r * .7); g.lineTo(x + cos(a) * r * .7, y + sin(a) * r * .7); } g.stroke(); };
  // The nose stands at x. `kind` is the work train or the night train.
  function train(x, y, k, t, moving, kind, speed = 1) {
    const turn = x / (9 * k) * (moving ? 1 : 1), bob = moving ? sin(t * 26) * .5 * k : 0;
    g.save(); g.translate(x, y - 2 * k + bob); g.scale(k, k);
    const cars = kind === 'night' ? 4 : 2;
    for (let c = cars; c >= 1; c--) {
      const left = -74 - 34 - c * 74 + 6; // loco, tender, then cars
      if (kind === 'night') {
        round_('#1d3557', left, -44, 70, 34, 4); rect('#e0b65a', left, -20, 70, 2); round_('#0f1d33', left - 2, -48, 74, 7, 3);
        for (let j = 0; j < 5; j++) { round_(WIN, left + 6 + j * 12.6, -37, 8.4, 12, 2); if ((j + c) % 3 === 0) disc('#5b3c33', left + 10 + j * 12.6, -28, 2.6, 4); }
      } else if (c === 1) { // rails and a small crane
        rect('#4c4f5c', left, -14, 70, 5); for (let j = 0; j < 4; j++) rect(j % 2 ? '#9fb0c2' : RAIL, left + 5, -17 - j * 2.6, 42, 1.8);
        rect('#c65a3a', left + 52, -30, 14, 16); line('#c98a3a', 2.6, left + 56, -28, left + 30, -52); line('#d8dbe2', .9, left + 30, -52, left + 30, -27);
      } else { round_('#8c4c39', left, -42, 70, 32, 3); round_('#3a2530', left - 2, -47, 74, 7, 3); for (const j of [8, 28, 48]) round_(WIN, left + j, -35, 11, 10, 2); rect('#5d2f28', left, -18, 70, 2); }
      rect('#12141c', left - 4, -11, 80, 3); for (const j of [12, 24, 47, 59]) wheel(left + j, -5, 5, turn * 1.6);
    }
    round_('#1b2030', -104, -34, 32, 24, 2); disc('#0b0d14', -88, -34, 14, 4.5); rect('#e0b65a', -104, -19, 32, 1.6); for (const j of [-96, -80]) wheel(j, -5, 5, turn * 1.6);
    // Engine: cab, boiler, dome, stack, lamp, rods.
    rect('#12141c', -72, -13, 66, 5);
    const body = kind === 'night' ? '#1f5d56' : '#36405a', lit = kind === 'night' ? '#3f9486' : '#5b6a8c';
    round_(body, -52, -36, 44, 22, 5); rect(lit, -50, -34, 40, 3.4); for (const j of [-42, -28, -15]) rect('#e0b65a', j, -36, 1.8, 22);
    round_(kind === 'night' ? '#b23b38' : '#8a4a34', -74, -50, 24, 38, 2); round_('#14161f', -78, -54, 32, 6, 3); round_(WIN, -69, -44, 12, 12, 1.5); person(-62, -30, .62, 1, 'stand', 0, 1, false); rect(kind === 'night' ? '#b23b38' : '#8a4a34', -73, -32, 22, 19);
    disc('#e0b65a', -33, -37, 4.6, 6); g.fillStyle = '#12141c'; g.beginPath(); g.moveTo(-20, -35); g.lineTo(-22, -54); g.lineTo(-9, -54); g.lineTo(-12, -35); g.fill(); rect('#2a2e3c', -23, -56, 15, 3);
    disc('#262b3a', -7, -25, 3.4, 11); round_('#e0b65a', -8, -42, 8, 9, 2); disc('#fff7d8', -.6, -37.5, 2.2, 3.4);
    g.fillStyle = '#a63a33'; g.beginPath(); g.moveTo(-8, -12); g.lineTo(7, -2); g.lineTo(-8, -2); g.fill();
    for (const j of [-62, -44, -26]) wheel(j, -8, 8, turn); wheel(-12, -5, 5, turn * 1.6);
    const cx = cos(turn) * 4.5, cy = sin(turn) * 4.5; line('#c9d2df', 2.2, -62 + cx, -8 + cy, -26 + cx, -8 + cy);
    g.restore();
    // Light it throws and the steam it leaves.
    glow('#ffe9a8', x, y - 39 * k, 20 * k, .9);
    g.globalCompositeOperation = 'lighter'; g.fillStyle = beam(x, y, k); g.beginPath(); g.moveTo(x, y - 41 * k); g.lineTo(x + 170 * k, y - 62 * k); g.lineTo(x + 170 * k, y + 8 * k); g.lineTo(x, y - 36 * k); g.fill(); g.globalCompositeOperation = 'source-over';
    glow('#ffb45a', x - 180 * k, y - 26 * k, 130 * k, .2, 40 * k);
    const steam = soft('#dfe7f2');
    for (let j = 0; j < 12; j++) {
      const u = fract(t * (moving ? .75 : .3) + j / 12), r = (6 + u * (moving ? 26 : 17)) * k;
      g.globalAlpha = (1 - u) * min(1, u * 9) * (moving ? .62 : .4);
      g.drawImage(steam, x - 15 * k - u * (moving ? 150 * speed : 16) * k + sin(j * 7 + t) * 3 * k - r, y - (58 + u ** .7 * (moving ? 48 : 60)) * k - r, r * 2, r * 2);
    }
    g.globalAlpha = 1;
  }
  let beamFor = 0, beamFade;
  const beam = (x, y, k) => { const key = round(x * 2) + k; if (beamFor !== key) { beamFor = key; beamFade = g.createLinearGradient(x, 0, x + 170 * k, 0); beamFade.addColorStop(0, '#ffeeb055'); beamFade.addColorStop(1, '#ffeeb000'); } return beamFade; };

  function lamp(x, y, k, t, tall = 34) { line('#1b1d28', 2 * k, x, y, x, y - tall * k, x + 5 * k, y - tall * k); disc('#fff0b8', x + 5 * k, y - (tall - 3) * k, 2.5 * k); glow('#ffc45e', x + 5 * k, y - (tall - 4) * k, (26 + sin(t * 5 + x)) * k, .6); }
  function rails(a, b, y, k) {
    if (b <= a) return;
    rect('#6b625c', a, y, b - a, 5 * k); g.fillStyle = '#4b3022'; for (let x = a + 2 * k; x < b - 3 * k; x += 9 * k) g.fillRect(x, y - 1.6 * k, 5 * k, 3.2 * k);
    rect('#77879a', a, y - 2.6 * k, b - a, 2 * k); rect('#eef4fa', a, y - 3 * k, b - a, .9 * k);
  }
  function span(M, wk, f, a, b, time, lamps) {
    const { ty: y, k, bank } = M, len = b - a, n = max(3, round(len / (34 * k))), e = a + len * f, step = len / n;
    // Moon on the water.
    g.globalAlpha = .5; for (let j = 0; j < 9; j++) { const q = (12 + sin(time * 1.3 + j * 2) * 7) * k; rect('#cfe8ff', a + len * (.22 + .56 * fract(j * .618)) - q / 2, y + (12 + j * 5) * k > bank ? bank - 3 * k : y + (12 + j * 5) * k, q, 1.1 * k); } g.globalAlpha = 1;
    for (let j = 1; j < n; j++) {
      const x = a + j * step, on = f >= j / n - .5 / n;
      if (on) { g.fillStyle = '#9a9aa8'; g.beginPath(); g.moveTo(x - 4.5 * k, y + 3 * k); g.lineTo(x + 4.5 * k, y + 3 * k); g.lineTo(x + 7 * k, bank + 1 * k); g.lineTo(x - 7 * k, bank + 1 * k); g.fill(); rect('#c5c8d2', x - 4 * k, y + 5 * k, 2.4 * k, bank - y - 6 * k); rect('#6d6f80', x - 6.4 * k, y + 20 * k, 12.8 * k, 1.4 * k); }
      else { g.globalAlpha = .6; line('#d8c08a', 1.5 * k, x, bank - 2 * k, x, y + 26 * k); disc('#ffcf70', x, y + 25 * k, 1.8 * k); g.globalAlpha = 1; }
    }
    if (f <= 0) return;
    g.save(); g.beginPath(); g.rect(a - 1, y - 60 * k, e - a + 1, 130 * k); g.clip();
    g.strokeStyle = '#b07446'; g.lineWidth = 3 * k; g.lineJoin = 'round';
    for (let j = 0; j < n; j++) {
      const x = a + j * step, up = y - 27 * k, low = y + 2 * k;
      g.strokeStyle = '#7d4f38'; g.lineWidth = 3 * k; g.beginPath(); g.moveTo(x, y + 25 * k); g.quadraticCurveTo(x + step / 2, y - 9 * k, x + step, y + 25 * k); g.stroke();
      line('#c98a55', 2.2 * k, x, low, x, up, x + step, up, x + step, low); line('#9c6440', 1.5 * k, x, low, x + step / 2, up, x + step, low);
    }
    line('#e8b07a', .9 * k, a, y - 28 * k, a + len, y - 28 * k);
    g.restore();
    rect('#6a432c', a, y + 1 * k, e - a, 5 * k); rails(a, e, y, k);
    if (f < 1) { line('#c98a3a', 2.4 * k, e - 14 * k, y, e + 7 * k, y - 34 * k); line('#d8dbe2', .8 * k, e + 7 * k, y - 34 * k, e + 7 * k, y - 8 * k + sin(time * 2) * 2 * k); }
    if (lamps) for (const x of [a + 3 * k, b - 6 * k]) lamp(x, y, k, time);
  }
  function bore(M, wk, f, a, b, time) {
    const { ty: y, k } = M, e = a + (b - a) * f, top = 57 * k;
    // The hill is cut open, so the work and the train inside can be seen.
    if (f > 0) {
      g.fillStyle = '#0c0d16'; g.beginPath(); g.moveTo(a - 2 * k, y + 5 * k); g.lineTo(a - 2 * k, y - top + 8 * k); g.quadraticCurveTo(a, y - top, a + 9 * k, y - top); g.lineTo(max(a + 9 * k, e - 9 * k), y - top);
      if (f < 1) { g.lineTo(e + 2 * k, y - top * .7); g.lineTo(e - 3 * k, y - top * .4); g.lineTo(e + 3 * k, y + 5 * k); } else { g.quadraticCurveTo(b + 1 * k, y - top, b + 2 * k, y - top + 8 * k); g.lineTo(b + 2 * k, y + 5 * k); }
      g.fill(); g.strokeStyle = '#8b98b8'; g.globalAlpha = .7; g.lineWidth = 2.4 * k; g.lineJoin = 'round'; g.stroke(); g.globalAlpha = 1;
      for (let x = a + 16 * k; x < e - 4 * k; x += 30 * k) { disc('#ffe2a0', x, y - top + 6 * k, 1.8 * k); glow('#ff9d42', x, y - top + 12 * k, 26 * k, .55); }
      if (wk.shored) { for (let x = a + 1 * k; x < e - 2 * k; x += 30 * k) { rect(WOOD, x, y - top + 2 * k, 3 * k, top + 2 * k); rect('#b07c50', x, y - top + 2 * k, 1 * k, top + 2 * k); } rect(WOOD, a, y - top, e - a, 3.4 * k); }
      rect('#6b625c', a, y, e - a, 5 * k); if (f >= 1) rails(a, b, y, k); else rect('#8d8078', a, y - 1 * k, e - a, 2 * k);
    } else { g.globalAlpha = .55; g.fillStyle = '#10131f'; g.beginPath(); g.roundRect(a - 2 * k, y - top, 15 * k, top + 4 * k, [9 * k, 3 * k, 0, 0]); g.fill(); g.globalAlpha = 1; }
    if (wk.shored) { rect('#a06b43', a - 6 * k, y - top - 2 * k, 5 * k, top + 7 * k); rect('#a06b43', a - 9 * k, y - top - 5 * k, 22 * k, 5 * k); }
    else { const on = sin(time * 5) > 0; line('#d9c27c', 1.6 * k, a - 11 * k, y + 4 * k, a - 11 * k, y - 27 * k); disc(on ? '#ff5b4c' : '#6a221d', a - 11 * k, y - 30 * k, 3.2 * k); if (on) glow('#ff5b4c', a - 11 * k, y - 30 * k, 22 * k, .7); }
  }
  function tents(M, x, y, k, t, up, lit) {
    [[-116, -9, '#d9c9a0'], [-60, -17, '#cdb98c'], [64, -15, '#d9c9a0']].forEach(([dx, dy, c], j) => {
      const q = 27 * k * up, bx = x + dx * k, by = y + dy * k, tall = 38 * k * up; if (up < .05) return;
      g.fillStyle = '#04081440'; g.beginPath(); g.ellipse(bx, by + 1, q * 1.15, 3.5 * k, 0, 0, TAU); g.fill();
      g.fillStyle = c; g.beginPath(); g.moveTo(bx - q, by); g.lineTo(bx, by - tall); g.lineTo(bx + q, by); g.fill();
      g.fillStyle = '#4a3a3a66'; g.beginPath(); g.moveTo(bx, by - tall); g.lineTo(bx + q, by); g.lineTo(bx + q * .28, by); g.fill();
      g.fillStyle = j === 1 ? '#ffb95c' : '#3a2a30'; g.beginPath(); g.moveTo(bx - q * .3, by); g.lineTo(bx, by - tall * .7); g.lineTo(bx + q * .3, by); g.fill();
      line('#6a4a33', 1.4 * k, bx - 2 * k, by - tall - 4 * k * up, bx + 1 * k, by - tall);
      if (j === 1) glow('#ffae54', bx, by - tall * .3, 24 * k * up, .5);
    });
    if (!lit) return;
    line('#5a3a26', 3.4 * k, x - 8 * k, y + 2 * k, x + 7 * k, y - 2 * k); line('#6d472f', 3.4 * k, x - 7 * k, y - 2 * k, x + 8 * k, y + 2 * k);
    for (const [c, q, r] of [['#ff7a2f', 17, 6], ['#ffb03b', 12, 4.2], ['#fff0a0', 7, 2.4]]) {
      const f = q * (1 + sin(t * 11 + q) * .13) * k * up, sway = sin(t * 7 + q) * 2 * k;
      g.fillStyle = c; g.beginPath(); g.moveTo(x - r * k, y - 1 * k); g.quadraticCurveTo(x - r * k * 1.2, y - f * .55, x + sway, y - f); g.quadraticCurveTo(x + r * k * 1.2, y - f * .5, x + r * k, y - 1 * k); g.fill();
    }
    glow('#ff8a3a', x, y - 6 * k, (100 + sin(t * 12) * 5) * k * up, .5, 52 * k * up);
    for (let j = 0; j < 5; j++) { const u = fract(t * .5 + j / 5); g.globalAlpha = 1 - u; disc('#ffc56a', x + sin(j * 4 + t * 2) * 7 * k, y - (12 + u * 44) * k, .9 * k); } g.globalAlpha = 1;
  }
  function word(str, x, y, size, color, a) {
    g.globalAlpha = a; g.font = `800 ${size}px system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.strokeStyle = '#0a0f20'; g.lineWidth = size * .28; g.strokeText(str, x, y); g.fillStyle = color; g.fillText(str, x, y); g.globalAlpha = 1;
  }

  let memo = null;
  return function draw(s, { time = 0, look = 'moon', replies = [], pick = -1, pass = null, run = null, ride = false, flash = 0 } = {}) {
    const w = canvas.clientWidth || 360, h = canvas.clientHeight || 240, dpr = min(2, globalThis.devicePixelRatio || 1, max(1, Math.sqrt(1.3e6 / (w * h))));
    if (canvas.width !== round(w * dpr) || canvas.height !== round(h * dpr)) { canvas.width = round(w * dpr); canvas.height = round(h * dpr); }
    const sky = run ? 'clear' : s.sky[min(s.night, s.nights - 1)], follow = Boolean(ride && run);
    const M = survey(s, w, h, dpr, looks[look] ? look : 'moon', sky, follow), { L, k, W, ty, camp, parts, xL, xR } = M;
    const plan = pass && shiftOf(s, pass), f = plan ? memo = frame(plan, pass.u * plan.length, memo) : evening(s, replies), X = u => xL + u * (xR - xL);
    const light = run ? (run.won ? .12 : .5) + .4 * flash * !ride : max(f.light, flash * .5), sec = plan ? pass.u * plan.length : 0;

    // Where the trains are.
    let nose = X(f.head), main = nose, moving = f.rolling, old = null, cam = 0;
    if (run) {
      const u = ease(clamp(run.u, 0, 1));
      moving = run.u > 0 && run.u < 1;
      if (!run.won) nose = X(f.head) + (xL - X(f.head)) * u;
      else { if (!ride && run.u < .3) old = main + (run.u / .3) ** 2 * (W + 420 * k - main); const a = follow ? xL - 60 * k : -20 * k; nose = a + ((follow ? xR + 170 * k : W + 60 * k) - a) * (follow ? u : clamp(run.u * 1.06, 0, 1)); }
      if (follow) cam = clamp(nose - w * .62, 0, W - w);
    }
    const bolt = sky === 'storm' && fract(time * .31) < .05 ? 1 - fract(time * .31) / .05 : 0;

    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const quick = M.still && light <= .01 && !bolt;
    g.drawImage(quick ? M.still : M.heaven, 0, 0, w, h);
    for (let i = 0; i < M.stars.length; i += 3) { const a = .5 + .5 * sin(time * 1.7 + i); g.globalAlpha = a * .8; g.fillStyle = '#fff'; g.fillRect(M.stars[i] - M.stars[i + 2], M.stars[i + 1] - M.stars[i + 2], M.stars[i + 2] * 2, M.stars[i + 2] * 2); }
    if (light > .01) { g.globalAlpha = min(1, light * .85); g.drawImage(M.morning, 0, 0, w, h); glow('#ffd890', w * .3, ty - (10 + light * 34) * k, 170 * k, light); disc('#fff0c8', w * .3, ty - (4 + light * 34) * k, 19 * k); g.globalAlpha = 1; }
    g.globalAlpha = 1;
    if (bolt) { g.globalAlpha = bolt * .35; rect('#dfeaff', 0, 0, w, h); g.globalAlpha = bolt; const x = w * (.2 + .6 * fract(floor(time * .31) * .618)); g.lineJoin = 'miter'; line('#ffffff', 2.4 * k, x, h * .06, x - 14 * k, h * .19, x + 5 * k, h * .21, x - 18 * k, h * .4, x - 6 * k, h * .41, x - 24 * k, ty - 20 * k); g.globalAlpha = 1; }
    const slide = follow ? cam / max(1, W - w) : .3;
    if (!quick) { g.drawImage(M.far, -slide * w * .2, 0, w * 1.5, h); g.drawImage(M.near, -slide * w * .45, 0, w * 1.5, h); }
    g.save(); g.translate(-cam, 0);
    if (!quick) g.drawImage(M.base, 0, 0, W, h);
    if (light > .01) { g.globalAlpha = light * .75; g.globalCompositeOperation = 'soft-light'; rect('#ffc890', cam, ty - 20 * k, w, h); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; }

    // Station and the signal at the far end.
    const sx = xL - 74 * k; rails(-10, xL, ty, k);
    if (follow || s.works.every(done)) rails(xR, W + 10, ty, k);
    rect('#5f5a66', sx - 44 * k, ty - 12 * k, 92 * k, 9 * k); rect('#a35a45', sx - 36 * k, ty - 60 * k, 72 * k, 49 * k); g.fillStyle = '#4b2f3c'; g.beginPath(); g.moveTo(sx - 46 * k, ty - 58 * k); g.lineTo(sx - 26 * k, ty - 84 * k); g.lineTo(sx + 26 * k, ty - 84 * k); g.lineTo(sx + 46 * k, ty - 58 * k); g.fill();
    for (const j of [-27, 14]) { rect(WIN, sx + j * k, ty - 48 * k, 13 * k, 16 * k); glow('#ffb84f', sx + (j + 6) * k, ty - 40 * k, 24 * k, .45); } disc('#f6f0dc', sx, ty - 70 * k, 7 * k); line('#222', 1.2 * k, sx, ty - 74 * k, sx, ty - 70 * k, sx + 3 * k, ty - 69 * k);
    const all = f.works.every(w => w.done >= w.need - 1e-6);
    // The town at the end of the line, dark until the rails reach it.
    for (let j = 0, x = xR + 36 * k; x < W; j++) {
      const q = [20, 26, 17, 24][j % 4] * k, tall = [30, 46, 25, 36][j % 4] * k, y = ty - 6 * k; rect(L.tree, x, y - tall, q, tall);
      g.fillStyle = L.hill; g.beginPath(); g.moveTo(x - 3 * k, y - tall); g.lineTo(x + q / 2, y - tall - (j % 4 === 1 ? 26 : 12) * k); g.lineTo(x + q + 3 * k, y - tall); g.fill();
      for (let m = 0; m * 11 * k < tall - 9 * k; m++) for (const d of [.2, .6]) rect(all ? WIN : (j + m + d * 10) % 3 < 1 ? '#c99a52' : '#0b1224', x + q * d, y - tall + (5 + m * 11) * k, 3.6 * k, 5 * k);
      if (all) glow('#ffb84f', x + q / 2, y - tall / 2, 32 * k, .4); x += q + 3 * k;
    }
    const ex = xR + 22 * k; line('#20222e', 3 * k, ex, ty + 5 * k, ex, ty - 58 * k); round_('#12141c', ex - 5 * k, ty - 73 * k, 10 * k, 20 * k, 4 * k); disc(all ? '#6dffa0' : '#ff5648', ex, ty - 63 * k, 3.4 * k); glow(all ? '#6dffa0' : '#ff5648', ex, ty - 63 * k, 26 * k, .8);
    round_('#e6d8ae', ex - 24 * k, ty - 40 * k, 20 * k, 12 * k, 2 * k); line('#5a4636', 2 * k, ex - 14 * k, ty - 28 * k, ex - 14 * k, ty + 5 * k); line('#5a4636', 1.4 * k, ex - 20 * k, ty - 34 * k, ex - 8 * k, ty - 34 * k);

    parts.forEach(([a, b], i) => {
      const wk = f.works[i], part = clamp(wk.done / wk.need, 0, 1), e = a + (b - a) * part;
      if (wk.kind === 'bridge') span(M, wk, part, a, b, time, s.lamps);
      else if (wk.kind === 'tunnel') bore(M, wk, part, a, b, time);
      else {
        rect('#5d5047', a, ty + 1 * k, b - a, 5 * k); rails(a, e, ty, k);
        for (let x = b - 5 * k, j = 0; x > e + 5 * k; x -= 19 * k, j++) { line('#e9dcb4', 1.4 * k, x, ty + 4 * k, x, ty - 9 * k); g.fillStyle = j % 2 ? '#ff8a6a' : '#ffe08a'; g.beginPath(); g.moveTo(x, ty - 9 * k); g.lineTo(x + 5.5 * k, ty - 7 * k); g.lineTo(x, ty - 5 * k); g.fill(); }
      }
    });
    if (old !== null) train(old, ty, k, time, true, 'work');
    if (run?.won) train(nose, ty, k, time, moving, 'night', 1.2); else train(nose, ty, k, time, moving, 'work', run ? -.5 : .7);

    // Camp, stores and crews.
    const cx = clamp(X(f.camp) - 30 * k, 142 * k, W - 262 * k), z = k * 1.3, HOME = [-88, -34, 36, 90];
    if (run?.won) {
      s.crews.forEach((c, i) => { const x = (follow ? xL + (xR - xL) * (.1 + i * .27) : W * (.16 + i * .22)), y = camp - 8 * k; crew(i, x, y, z, 'wave', time, 1); glow('#ffc864', x + 9 * k, y - 34 * k, 26 * k, .5); });
      if (run.u > .3) for (let j = 0; j < 3; j++) {
        const q = fract(time * .55 + j / 3), n = floor(time * .55 + j / 3) + j * 7, fx = cam + w * (.15 + .7 * fract(n * .618)), fy = h * (.14 + .16 * fract(n * .377)), c = coats[n % 4];
        if (q < .8) { glow(c, fx, fy, 46 * k * (.3 + q), (.8 - q) * .7); g.globalAlpha = 1 - q / .8; for (let m = 0; m < 14; m++) disc(c, fx + cos(m / 14 * TAU) * q * 52 * k, fy + sin(m / 14 * TAU) * q * 52 * k + q * q * 20 * k, 1.7 * k); g.globalAlpha = 1; }
      }
    } else {
      const slots = [], px = cx + 150 * k, py = max(M.bank + 21 * k, h * .815);
      // Rails in store: one bar for each.
      for (let j = 0, n = min(18, round(f.rails)); j < n; j++) rect(j % 2 ? '#8fa2b6' : '#d5dfe9', px + (floor(j / 6) * 40 - 20 - j % 6) * k, py - (j % 6 + 1) * 2.7 * k, (34 - j % 6 * .8) * k, 2 * k);
      tents(M, cx, camp, k, time, f.tents, f.tents > .4 && light < .8);
      const order = [];
      f.crews.forEach((c, i) => {
        const b = c.beat, hurt = s.crews[i].hurt, goes = b ? b.kind !== 'camp' : c.goes !== 'camp';
        const hx = cx + HOME[i] * k, hy = camp + [9, 6, 6, 9][i] * k;
        let x = hx, y = hy, pose = hurt ? 'hurt' : goes ? 'stand' : 'sit', dir = i % 2 ? -1 : 1, size = z;
        if (goes && !hurt && !b) dir = 1;
        const at = b ? b.site : c.site, wk = at >= 0 && f.works[at];
        let gx = 0, gy = ty + 9 * k;
        if (wk) {
          const [a, e] = parts[at], slot = slots[at] = (slots[at] ?? -1) + (goes ? 1 : 0), face = a + (e - a) * clamp(wk.done / wk.need, 0, 1);
          gx = face - (13 + slot * 38) * k; if (wk.kind === 'tunnel' && (!wk.done || !wk.shored && b?.job === 'shore')) gx = a - (20 + slot * 38) * k;
          if (wk.kind === 'bridge') { gx = max(gx, a - (12 + slot * 38) * k); gy = ty - 1 * k; } if (wk.kind === 'tunnel') gy = ty + 3 * k;
        } else if (goes) { gx = px - 58 * k; gy = py + 4 * k; }
        if (b && c.out > 0) {
          if (b.kind === 'haul') { const roll = min(1, c.k / .8), from = max(-60 * k, cx - 260 * k); x = c.k > 0 ? from + (gx - from) * ease(roll) : hx + (from - hx) * c.out; y = gy; if (sec > plan.dawn.from) { x = hx + (gx - hx) * c.out; y = hy + (gy - hy) * c.out; } pose = c.busy && roll < 1 ? 'push' : c.walking ? 'walk' : 'stand'; dir = c.walking && c.k === 0 ? -1 : 1; if (c.k > 0 && c.k < .8) cart(x + 27 * k, y, k, x); }
          else { x = hx + (gx - hx) * c.out; y = hy + (gy - hy) * c.out; size = z - (z - k * 1.18) * c.out; pose = c.walking ? 'walk' : b.kind === 'hurt' && c.k > .35 ? 'hurt' : c.busy && b.kind !== 'idle' ? 'work' : 'stand'; dir = c.walking && (gx < hx) !== (c.k >= 1) ? -1 : 1; }
        }
        // The stretch each crew agreed to carries a pennant in their colour.
        if (!plan && !run && goes && !hurt) { const tx = gx + (wk ? 13 : 0) * k + (wk ? 0 : 58 * k), up = (pick === i ? 47 + sin(time * 4) * 2 : 36) * k, y0 = wk ? ty + 4 * k : py; line('#f3ead0', 1.8 * k, tx, y0, tx, y0 - up); g.fillStyle = coats[i]; g.beginPath(); g.moveTo(tx, y0 - up); g.lineTo(tx + 17 * k, y0 - up + 5.5 * k + sin(time * 5 + i) * k); g.lineTo(tx, y0 - up + 11 * k); g.fill(); if (pick === i) glow(coats[i], tx + 5 * k, y0 - up + 5 * k, 26 * k, .7); }
        if (f.tents < .5 && c.out <= 0) return; // aboard while the train rolls
        order.push([y, i, x, size, pose, dir]);
      });
      order.sort((a, b) => a[0] - b[0]);
      for (const [y, i, x, size, pose, dir] of order) {
        if (pick === i) { g.strokeStyle = '#fff3c4'; g.lineWidth = 1.8 * k; g.setLineDash([5 * k, 4 * k]); g.lineDashOffset = -time * 9 * k; g.beginPath(); g.ellipse(x, y + 1 * k, 25 * k, 6 * k, 0, 0, TAU); g.stroke(); g.setLineDash([]); g.lineDashOffset = 0; glow(coats[i], x, y - 10 * k, 34 * k, .35); }
        crew(i, x, y, size, pose, time + i * .37, dir);
        if (pose === 'work') for (let j = 0; j < 7; j++) { const u = fract(time * 2.2 + j / 7), q = (j - 3) * 5 * k; g.globalAlpha = 1 - u; disc('#ffdc80', x + 15 * k + q * u, y - (2 + u * (1 - u) * 60) * k, 1.4 * k); g.globalAlpha = 1; }
        if (pose === 'work' || pose === 'walk') glow('#ffc864', x + 4 * k, y - 8 * k, 44 * k, .22);
      }
      if (plan) for (const b of plan.beats) floatUp(b, sec, plan, parts, M, cx, px, py);
    }
    g.restore();

    // Weather over everything.
    if (sky === 'rain' || sky === 'storm') {
      const n = round((M.storm ? 260 : 150) * min(1.4, w / 700 + .35)), lean = M.storm ? 26 : 7, tall = (M.storm ? 26 : 17) * k;
      g.strokeStyle = M.storm ? '#bcd6ff88' : '#a9cdf580'; g.lineWidth = max(.8, 1.1 * k); g.beginPath();
      for (let i = 0; i < n; i++) { const u = fract(time * (M.storm ? 2.3 : 1.5) * (.8 + fract(i * .37) * .4) + i * .618), x = fract(i * .7548) * (w + 90) - u * lean * 3, y = u * (h + 30) - 20; g.moveTo(x, y); g.lineTo(x - lean * .4 * k, y + tall); }
      g.stroke(); g.beginPath();
      for (let i = 0; i < n / 4; i++) { const u = fract(time * 2 + i * .618), x = fract(i * .5698 + floor(time * 2 + i * .618) * .377) * w, y = ty + 14 * k + fract(i * .7548) * (h - ty - 14 * k); g.moveTo(x + 5 * k * u, y); g.ellipse(x, y, 5 * k * u, 1.6 * k * u, 0, 0, TAU); }
      g.strokeStyle = '#cfe4ff55'; g.stroke();
    }
    if (M.frost) { g.fillStyle = '#ffffffd0'; for (let i = 0; i < 110; i++) { const u = fract(time * (.05 + fract(i * .37) * .06) + i * .618), r = (1 + fract(i * .23) * 1.5) * k; g.beginPath(); g.arc(fract(i * .7548 + sin(time * .4 + i) * .006) * w, u * h, r, 0, TAU); g.fill(); } }
  };

  function cart(x, y, k, roll) { rect('#7d5337', x - 18 * k, y - 11 * k, 36 * k, 5 * k); for (let j = 0; j < 4; j++) rect(j % 2 ? '#9fb0c2' : RAIL, x - 21 * k, y - (13.5 + j * 2.5) * k, 44 * k, 1.9 * k); wheel(x - 11 * k, y - 3 * k, 4.4 * k, roll / (4 * k)); wheel(x + 11 * k, y - 3 * k, 4.4 * k, roll / (4 * k)); }
  // "+3" where the work happened, a star when a stretch is built, and the word given.
  function floatUp(b, t, plan, parts, M, cx, px, py) {
    const at = b.kind === 'work' || b.kind === 'haul' || b.kind === 'brace' ? b.from + (b.to - b.from) * .55 : b.kind === 'hurt' || b.kind === 'idle' ? b.from + .3 * (b.to - b.from) : b.from, u = (t - at) / 1.05;
    if (u <= 0 || u >= 1 || b.kind === 'camp') return;
    const { k, ty, camp } = M, a = min(1, u * 8) * min(1, (1 - u) * 3), rise = (1 - (1 - u) ** 2) * 30 * k, size = max(14, 23 * k), [p, q] = b.site >= 0 ? parts[b.site] : [px, px], wk = plan.begin.works[b.site];
    const x = b.site >= 0 ? p + (q - p) * (b.after / wk.need) : px, y = (b.site >= 0 ? ty - 50 * k : py - 34 * k) - rise;
    if (b.kind === 'work' || b.kind === 'haul') word('+' + b.out, x, y, size, coats[b.crew], a);
    else if (b.kind === 'brace') word('✓', x + 10 * k, y, size, coats[b.crew], a);
    else if (b.kind === 'idle') word('+0', x, y, size * .9, '#c3cad8', a);
    else if (b.kind === 'hurt') { word('!', x, y, size * 1.3, '#ff6a5a', a); glow('#ff4a3a', x, ty - 14 * k, 44 * k, a * .5); }
    else if (b.kind === 'built') { word('★', (p + q) / 2, y - 20 * k, size * 1.5, '#ffe08a', a); glow('#ffd36a', (p + q) / 2, y - 20 * k, 60 * k, a * .6); for (let j = 0; j < 10; j++) { g.globalAlpha = a; disc('#ffe9a8', (p + q) / 2 + cos(j / 10 * TAU) * (16 + u * 44) * k, y - 20 * k + sin(j / 10 * TAU) * (12 + u * 30) * k, 1.7 * k); } g.globalAlpha = 1; }
    else { const hx = clamp(cx + [-88, -34, 36, 90][b.crew] * k, 0, M.W); word('♥', hx, camp - 52 * k - rise, size * 1.2, b.kind === 'kept' ? '#ff9db0' : '#8b93a8', a); if (b.kind === 'broke') { g.globalAlpha = a; line('#0a0f20', 2.6 * k, hx - 1 * k, camp - 60 * k - rise, hx + 3 * k, camp - 54 * k - rise, hx - 2 * k, camp - 50 * k - rise, hx + 1 * k, camp - 43 * k - rise); g.globalAlpha = 1; } }
  }
}

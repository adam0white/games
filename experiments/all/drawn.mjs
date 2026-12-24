// Drawn previews for the three games whose screens are mostly words (2026-12-24, playtest: "they read as an app, not a
// game"). Each is one big shape a player can read at 60 px, drawn here as SVG and looped without a seam.
//   PLAYWRIGHT=<dir with node_modules> node experiments/all/drawn.mjs [advisors pair thankful]
// Writes <slug>.webp, -m, -s and -loop.webp in previews/ and their rows in sizes.json, the files capture.mjs would make.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const W = 640, H = 800, FRAMES = 48, MS = 100, TAU = Math.PI * 2;
const wave = (t, k = 1, p = 0) => 0.5 + 0.5 * Math.sin(TAU * (t * k + p));
const ease = x => { const v = Math.max(0, Math.min(1, x)); return v * v * (3 - 2 * v); };
// 0 before a, up to 1 by b, back to 0 between c and d
const between = (t, a, b, c, d) => ease((t - a) / (b - a)) * (1 - ease((t - c) / (d - c)));
// the same scatter on every run
const rand = seed => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

export const SCENES = {
  // The two lights over the village. Each in turn leans in and grows, and the windows on its side take its colour.
  advisors(t) {
    const warm = wave(t, 1, -0.25), cool = 1 - warm, bob = 10 * Math.sin(TAU * t), r = rand(7);
    const stars = Array.from({ length: 34 }, () => { const x = r() * W, y = r() * 380, p = r(); return `<circle cx="${x}" cy="${y}" r="${1.2 + r() * 1.6}" fill="#fff" opacity="${0.25 + 0.6 * wave(t, 1, p)}"/>`; }).join('');
    const light = (x, y, size, on, core, glow) => `<circle cx="${x}" cy="${y}" r="${size * (2 + on)}" fill="url(#${glow})" opacity="${0.35 + 0.6 * on}"/>
      ${Array.from({ length: 12 }, (_, i) => { const a = (i / 12 + t / 12) * TAU, a1 = size * 1.22, a2 = size * (1.36 + 0.26 * on); return `<line x1="${x + Math.cos(a) * a1}" y1="${y + Math.sin(a) * a1}" x2="${x + Math.cos(a) * a2}" y2="${y + Math.sin(a) * a2}" stroke="${core}" stroke-width="9" stroke-linecap="round" opacity="${0.35 + 0.65 * on}"/>`; }).join('')}
      <circle cx="${x}" cy="${y}" r="${size}" fill="${core}"/><circle cx="${x - size * 0.25}" cy="${y - size * 0.28}" r="${size * 0.42}" fill="#fff" opacity=".55"/>`;
    const house = (x, y, w, h, wall, roof, on, tint) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${wall}"/><path d="M${x - 16} ${y + 4} L${x + w / 2} ${y - h * 0.75} L${x + w + 16} ${y + 4}Z" fill="${roof}"/>
      <rect x="${x + w * 0.32}" y="${y + h * 0.28}" width="${w * 0.36}" height="${h * 0.4}" rx="4" fill="${tint}" opacity="${0.25 + 0.75 * on}"/>`;
    return `<defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#1d1740"/><stop offset=".55" stop-color="#5a3568"/><stop offset="1" stop-color="#e0805f"/></linearGradient>
      <radialGradient id="gw"><stop stop-color="#ffc35a" stop-opacity=".9"/><stop offset="1" stop-color="#ffc35a" stop-opacity="0"/></radialGradient>
      <radialGradient id="gc"><stop stop-color="#7fc4ff" stop-opacity=".9"/><stop offset="1" stop-color="#7fc4ff" stop-opacity="0"/></radialGradient></defs>
      <rect width="640" height="800" fill="url(#sky)"/>${stars}
      ${light(185, 270 + bob, 68 + 14 * cool, cool, '#8ecbff', 'gc')}${light(455, 270 - bob, 68 + 14 * warm, warm, '#ffbe4d', 'gw')}
      <path d="M0 560 Q160 470 330 545 T640 520 V800 H0Z" fill="#4a2c58"/>
      ${house(60, 560, 100, 84, '#6d4470', '#33204a', cool, '#a9dcff')}${house(192, 590, 84, 70, '#7a4c72', '#3b2450', cool, '#a9dcff')}
      ${house(372, 588, 84, 70, '#7a4c72', '#3b2450', warm, '#ffdc8a')}${house(482, 556, 104, 86, '#6d4470', '#33204a', warm, '#ffdc8a')}
      <path d="M0 660 Q320 600 640 660 V800 H0Z" fill="#2b1a3d"/><path d="M286 800 Q318 700 312 640 L332 640 Q338 700 384 800Z" fill="#c98a6a" opacity=".55"/>
      <g transform="translate(${322 + 7 * (warm - cool)} 690)"><path d="M-27 62 Q-30 0 0 -4 Q30 0 27 62Z" fill="#f2dcc0"/><circle cy="-24" r="22" fill="#e6b48c"/><path d="M-23 -26 Q-20 -52 0 -52 Q20 -52 23 -26 Q0 -38 -23 -26Z" fill="#1c1230"/></g>`;
  },
  // Two friends and their answers: one knew, one did not, then both.
  pair(t) {
    const first = between(t, 0.04, 0.14, 0.9, 0.99), second = between(t, 0.2, 0.3, 0.52, 0.58), third = between(t, 0.6, 0.7, 0.9, 0.99), nod = 6 * Math.sin(TAU * t * 2) * third;
    const tick = '<path d="M-46 4 L-14 38 L50 -36" fill="none" stroke="#fff" stroke-width="26" stroke-linecap="round" stroke-linejoin="round"/>';
    const cross = '<path d="M-36 -36 L36 36 M36 -36 L-36 36" fill="none" stroke="#fff" stroke-width="26" stroke-linecap="round"/>';
    const bubble = (x, y, s, dir, fill, mark) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M${-40 * dir} 84 L${-78 * dir} 158 L${26 * dir} 96Z" fill="${fill}"/><rect x="-128" y="-104" width="256" height="206" rx="76" fill="${fill}"/>${mark}</g>`;
    const face = (x, y, tilt, fur, dark, ears, joy) => `<g transform="translate(${x} ${y}) rotate(${tilt})"><path d="M-128 260 Q-124 90 0 90 Q124 90 128 260Z" fill="${dark}"/>${ears}<ellipse rx="112" ry="102" fill="${fur}"/>
      ${joy > 0.5 ? '<path d="M-60 -6 q18 -22 36 0 M24 -6 q18 -22 36 0" fill="none" stroke="#2a2038" stroke-width="10" stroke-linecap="round"/>' : '<circle cx="-42" cy="-8" r="13" fill="#2a2038"/><circle cx="42" cy="-8" r="13" fill="#2a2038"/>'}
      <ellipse cy="26" rx="36" ry="27" fill="#fff" opacity=".8"/><ellipse cy="16" rx="13" ry="9" fill="#2a2038"/><path d="M-16 34 Q0 ${44 + 12 * joy} 16 34" fill="none" stroke="#2a2038" stroke-width="7" stroke-linecap="round"/>
      <circle cx="-72" cy="26" r="16" fill="#ff8f86" opacity=".55"/><circle cx="72" cy="26" r="16" fill="#ff8f86" opacity=".55"/></g>`;
    const pointed = fill => `<path d="M-100 -46 L-92 -146 L-26 -94Z M100 -46 L92 -146 L26 -94Z" fill="${fill}" stroke="${fill}" stroke-width="12" stroke-linejoin="round"/>`;
    const round = fill => `<circle cx="-80" cy="-78" r="38" fill="${fill}"/><circle cx="80" cy="-78" r="38" fill="${fill}"/>`;
    return `<defs><linearGradient id="bg" x2="0" y2="1"><stop stop-color="#8fd3c8"/><stop offset="1" stop-color="#ffe6c4"/></linearGradient></defs><rect width="640" height="800" fill="url(#bg)"/><circle cx="320" cy="430" r="290" fill="#fff" opacity=".22"/>
      ${bubble(178, 200, first, 1, '#1f9e8c', tick)}${bubble(462, 262, second, -1, '#e4584f', cross)}${bubble(462, 262, third, -1, '#1f9e8c', tick)}
      ${face(170, 580 + nod, -5 + 2 * Math.sin(TAU * t), '#f0a35e', '#c9743a', pointed('#c9743a'), third)}${face(470, 600 - nod, 5 - 2 * Math.sin(TAU * t), '#8d9bd0', '#5f6cab', round('#5f6cab'), third)}`;
  },
  // One flower under the moon opens, and lets its lights go.
  thankful(t) {
    const open = 0.62 + 0.38 * between(t, 0.05, 0.4, 0.8, 1), sway = 3 * Math.sin(TAU * t), r = rand(23);
    const petals = (n, len, wide, fill, turn) => Array.from({ length: n }, (_, i) => `<path transform="rotate(${i / n * 360 + turn}) scale(${0.55 + 0.45 * open} ${open})" d="M0 0 C${-wide} ${-len * 0.35} ${-wide} ${-len * 0.85} 0 ${-len} C${wide} ${-len * 0.85} ${wide} ${-len * 0.35} 0 0Z" fill="${fill}"/>`).join('');
    const stars = Array.from({ length: 30 }, () => `<circle cx="${r() * W}" cy="${r() * 330}" r="${1.2 + r() * 1.5}" fill="#fff" opacity="${0.2 + 0.6 * wave(t, 1, r())}"/>`).join('');
    const flies = Array.from({ length: 13 }, () => { const x = 90 + r() * 460, p = r(), k = (t + p) % 1, d = r() * 40; return `<circle cx="${x + d * Math.sin(TAU * k)}" cy="${640 - 430 * k}" r="${5 + r() * 4}" fill="#ffe28a" opacity="${Math.sin(Math.PI * k) * 0.95}"/>`; }).join('');
    const grass = Array.from({ length: 46 }, (_, i) => { const x = i * 14.4, h = 40 + r() * 62; return `<path d="M${x} 800 Q${x + 4} ${760 - h / 2} ${x + sway * 2 + (r() - 0.5) * 26} ${742 - h}" stroke="${i % 2 ? '#2f7a4c' : '#23633f'}" stroke-width="8" fill="none" stroke-linecap="round"/>`; }).join('');
    return `<defs><linearGradient id="n" x2="0" y2="1"><stop stop-color="#0d1a3a"/><stop offset=".7" stop-color="#1f4a5c"/><stop offset="1" stop-color="#1d5a42"/></linearGradient><radialGradient id="g"><stop stop-color="#ffb8d8" stop-opacity=".75"/><stop offset="1" stop-color="#ffb8d8" stop-opacity="0"/></radialGradient>
      <mask id="m"><rect width="640" height="800" fill="#fff"/><circle cx="522" cy="112" r="58" fill="#000"/></mask></defs>
      <rect width="640" height="800" fill="url(#n)"/>${stars}<circle cx="490" cy="130" r="70" fill="#fdf0c4" mask="url(#m)"/>
      <path d="M0 690 Q320 610 640 690 V800 H0Z" fill="#17452f"/>
      <g transform="rotate(${sway} 320 790)"><path d="M320 790 Q306 640 320 430" stroke="#4caf6a" stroke-width="18" fill="none" stroke-linecap="round"/><path d="M314 660 Q200 640 176 560 Q290 560 314 660Z M318 610 Q430 600 462 516 Q346 512 318 610Z" fill="#4caf6a"/>
      <circle cx="320" cy="400" r="${230 + 60 * open}" fill="url(#g)" opacity="${open}"/><g transform="translate(320 400)">${petals(10, 200, 62, '#e8578f', 18)}${petals(10, 158, 50, '#ff8fb8', 0)}${petals(8, 104, 34, '#ffd0e0', 10)}<circle r="42" fill="#ffc94d"/><circle r="24" fill="#ffe69a"/></g></g>${grass}${flies}`;
  },
};

if (import.meta.main) {
  const require = createRequire(process.env.PLAYWRIGHT ? join(resolve(process.env.PLAYWRIGHT), 'x.js') : import.meta.url);
  const { chromium } = require('playwright');
  const out = join(import.meta.dirname, 'previews'), slugs = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(SCENES);
  const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: W, height: H } });
  await page.setContent('<style>*{margin:0}svg{display:block}</style><div id="x"></div>');
  const bytes = f => statSync(join(out, f)).size, manifest = join(out, 'sizes.json'), was = readFileSync(manifest, 'utf8'), tail = was.endsWith('\n'), rows = JSON.parse(was);
  for (const slug of slugs) {
    const dir = mkdtempSync(join(tmpdir(), 'drawn-'));
    try {
      const shot = async (t, file) => { await page.evaluate(s => { document.getElementById('x').innerHTML = s; }, `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${SCENES[slug](t)}</svg>`); await page.screenshot({ path: file }); };
      const names = [];
      // The loop starts on the still's frame, so a card does not jump when its loop fades in.
      const START = slug === 'pair' ? 0.4 : 0.75;
      for (let i = 0; i < FRAMES; i++) { const f = join(dir, `${i}.png`), small = join(dir, `s${i}.png`); await shot((START + i / FRAMES) % 1, f); execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', f, '-vf', 'scale=480:600:flags=lanczos', small]); names.push('-d', String(MS), small); }
      let loop;
      for (const q of [72, 62, 52, 42, 32]) { loop = q; execFileSync('img2webp', ['-loop', '0', '-lossy', '-q', String(q), '-m', '4', '-min_size', '-kmax', '0', ...names, '-o', join(out, `${slug}-loop.webp`)], { stdio: 'ignore' }); if (bytes(`${slug}-loop.webp`) <= 4e5) break; }
      const still = join(dir, '0.png');
      for (const [size, q, w, h] of [['', 82, W, H], ['-m', 76, 320, 400], ['-s', 72, 200, 250]]) execFileSync('cwebp', ['-quiet', '-q', String(q), '-m', '6', '-resize', String(w), String(h), still, '-o', join(out, `${slug}${size}.webp`)]);
      const row = rows.find(x => x.slug === slug);
      console.log(slug, 'quality', loop, bytes(`${slug}-loop.webp`));
      Object.assign(row, { still: bytes(`${slug}.webp`), loop: bytes(`${slug}-loop.webp`), seconds: FRAMES * MS / 1000, ms: FRAMES * MS, fps: 1000 / MS });
    } finally { rmSync(dir, { recursive: true, force: true }); }
  }
  await browser.close();
  writeFileSync(manifest, JSON.stringify(rows, null, 1) + (tail ? '\n' : ''));
}

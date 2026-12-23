// Makes the link-preview pictures (og:image, 1200x630 JPG) for the site root, the main games, the small games' home
// and the about page. A game's picture uses a still from previews/ with the game's name and catalog line beside it.
// The root's picture shows the lead games with the
// site's wordmark, mark and address; it has variants (A, B, C) and the one in use is copied to share.jpg. The small games' picture is
// a grid of the drawings their home shows (experiments/small/art.js). Lantern keeps its own picture
// (experiments/lantern/share.jpg, made by hand on 2026-11-26).
//
//   PLAYWRIGHT=~/code/human-framework/node_modules node experiments/all/share.mjs            every picture
//   PLAYWRIGHT=... node experiments/all/share.mjs kitchen root                               only these
//   ROOT=b ...                                                                               ship root variant B
//
// Writes each file where its page links it, and the root variants to docs/share-variants/. Look at every file
// before you commit it, at full size and at about 400 px wide (a chat shows it that small). scripts/share-tags.test.mjs
// checks that each page names a picture that exists.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MAIN, slugOf } from '../experiments/catalog.js';
import { ART } from '../small/art.js';

const require = createRequire(process.env.PLAYWRIGHT ? process.env.PLAYWRIGHT + '/' : import.meta.url);
const { chromium } = require('playwright');
const HERE = dirname(fileURLToPath(import.meta.url)), REPO = join(HERE, '../..');
const W = 1200, H = 630, MAX = 250e3;
const SITE = 'pocketpicnic.party';
// The root page's colours and type (hub.css).
const CSS = `
  :root { --ink: #0b0d14; --paper: #efe8da; --amber: #ffd9a0; --dim: #b9b2a4; --serif: 'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, serif; --sans: -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif; }
  * { box-sizing: border-box; margin: 0; }
  body { width: ${W}px; height: ${H}px; overflow: hidden; background: var(--ink); color: var(--paper); font-family: var(--serif); position: relative; }
  .abs { position: absolute; inset: 0; }
  .site { font: 600 22px/1 var(--sans); letter-spacing: .12em; text-transform: uppercase; color: var(--amber); opacity: .85; }
  .brand { display: flex; align-items: center; gap: 20px; }
  .brand img { width: 84px; height: 84px; flex: none; }
  .brand b { display: block; font: italic 400 64px/1 var(--serif); letter-spacing: .01em; color: #ffb347; white-space: nowrap; }
  .brand b::after { content: ''; display: block; width: 110px; height: 5px; margin-top: 12px; border-radius: 3px; background: #9ad1c4; }
  .addr { font: 600 22px/1 var(--sans); letter-spacing: .08em; color: var(--dim); }
`;
// The site's wordmark as the root page shows it (hub.css .title .brand), led by the site's mark (mark.svg).
const MARK = `data:image/svg+xml;base64,${readFileSync(join(HERE, 'mark.svg')).toString('base64')}`;
const BRAND = `<div class="brand"><img src="${MARK}" alt=""><b>pocket picnic party</b></div>`;
const still = slug => `data:image/webp;base64,${readFileSync(join(HERE, 'previews', `${slug}.webp`)).toString('base64')}`;
// A game's own picture may use a frame of its loop instead of the still, where that frame says more (counted from 0;
// needs ImageMagick): Ant Promotion's promotion choice, a busier moment of Crumbwar.
const FRAME = { 'ant-promotion': 32, crumbwar: 8 };
function frame(slug) {
  if (!(slug in FRAME)) return still(slug);
  const dir = mkdtempSync(join(tmpdir(), 'share-'));
  try {
    execFileSync('magick', [join(HERE, 'previews', `${slug}-loop.webp`), '-coalesce', join(dir, '%02d.png')]);
    return `data:image/png;base64,${readFileSync(join(dir, `${String(FRAME[slug]).padStart(2, '0')}.png`)).toString('base64')}`;
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
// Where each page's picture goes. Haul and Crumbwar are served by the Crumbwar Worker (workers/crumbwar/public/).
const OUT = {
  'ant-promotion': 'experiments/ant-promotion/share.jpg', kitchen: 'experiments/kitchen/share.jpg',
  cinderhill: 'experiments/cinderhill/share.jpg', exile: 'experiments/exile/share.jpg',
  haul: 'workers/crumbwar/public/haul/share.jpg', crumbwar: 'workers/crumbwar/public/crumbwar/share.jpg',
  defence: 'experiments/defence/share.jpg', fox: 'experiments/fox/share.jpg',
  advisors: 'experiments/advisors/share.jpg', pair: 'experiments/pair/share.jpg', thankful: 'experiments/small/thankful/share.jpg',
  small: 'experiments/small/share.jpg', root: 'experiments/all/share.jpg',
};

// One game: the frame on the right at full height, the same frame blurred behind, the name and line on the left.
function game(slug) {
  const [, title, line] = MAIN.find(([href]) => slugOf(href) === slug);
  const src = frame(slug), size = title.length > 10 ? 92 : 112;
  return `<style>${CSS}
    .bg { background: url(${src}) center/cover; filter: blur(34px) brightness(.42) saturate(1.15); transform: scale(1.15); }
    .pic { position: absolute; right: 0; top: 0; width: 504px; height: 630px; background: url(${src}) center/cover; -webkit-mask-image: linear-gradient(90deg, #0000, #000 110px); }
    .text { position: absolute; left: 72px; top: 0; bottom: 0; width: 600px; display: flex; flex-direction: column; justify-content: center; gap: 26px; }
    h1 { font-size: ${size}px; line-height: 1; font-weight: 500; color: var(--amber); letter-spacing: .01em; text-shadow: 0 4px 28px #000a; }
    p { font-size: 38px; line-height: 1.25; text-shadow: 0 2px 16px #000c; }
  </style><div class="abs bg"></div><div class="pic"></div>
  <div class="text"><div class="site">${SITE}</div><h1>${esc(title)}</h1><p>${esc(line)}</p></div>`;
}

// The root: the lead games first (Lantern, Ant Promotion, Haul), then the rest, in catalog order.
const LEAD = ['lantern', 'ant-promotion', 'haul'];
const ORDER = [...LEAD, ...MAIN.map(([href]) => slugOf(href)).filter(s => !LEAD.includes(s))];
const nameOf = slug => MAIN.find(([href]) => slugOf(href) === slug)[1];
const TAG = 'Browser games for a phone or a computer. Nothing to install.';
const ROOT = {
  // A: the address and line on the left, the three lead games as tall cards on the right, each named.
  a: () => `<style>${CSS}
    .text { position: absolute; left: 56px; top: 0; bottom: 0; width: 470px; display: flex; flex-direction: column; justify-content: center; gap: 24px; }
    .brand { gap: 14px; } .brand img { width: 60px; height: 60px; } .brand b { font-size: 42px; } .brand b::after { width: 80px; height: 4px; margin-top: 9px; }
    p { font-size: 32px; line-height: 1.3; color: var(--paper); }
    .more { font: 500 24px/1.35 var(--sans); color: var(--dim); }
    .cards { position: absolute; right: 36px; top: 40px; display: flex; gap: 16px; }
    .card { width: 194px; height: 550px; border-radius: 20px; overflow: hidden; position: relative; background-size: cover; background-position: center; box-shadow: 0 10px 40px #0008; border: 1px solid #ffffff22; }
    .card b { position: absolute; left: 0; right: 0; bottom: 0; padding: 60px 14px 16px; font: 500 30px/1.05 var(--serif); color: #fff; background: linear-gradient(#0000, #000c); }
  </style>
  <div class="text">${BRAND}<p>${TAG}</p><div class="addr">${SITE}</div><div class="more">Also ${ORDER.slice(3).map(nameOf).join(', ')} and small games.</div></div>
  <div class="cards">${LEAD.map(s => `<div class="card" style="background-image:url(${still(s)})"><b>${esc(nameOf(s))}</b></div>`).join('')}</div>`,
  // B: every main game as a strip across the whole picture, the lead three wider, and a band with the address.
  b: () => {
    const widths = ORDER.map(s => (LEAD.includes(s) ? 240 : 120));
    return `<style>${CSS}
    .strips { position: absolute; inset: 0; display: flex; }
    .strip { height: 630px; background-size: cover; background-position: center; border-right: 3px solid var(--ink); }
    .strip.fox { background-position: 36% center; }
    .band { position: absolute; left: 0; right: 0; bottom: 0; height: 250px; background: linear-gradient(#0b0d1400, #0b0d14f2 34%); padding: 0 56px 32px; display: flex; flex-direction: column; justify-content: flex-end; gap: 14px; }
    .band .addr { position: absolute; right: 56px; bottom: 40px; }
    p { font-size: 30px; line-height: 1.2; }
  </style><div class="strips">${ORDER.map((s, i) => `<div class="strip ${s}" style="width:${widths[i]}px;background-image:url(${still(s)})"></div>`).join('')}</div>
  <div class="band">${BRAND}<p>${TAG}</p><div class="addr">${SITE}</div></div>`;
  },
  // C: the root page itself, simplified: a heading over a row of five game cards with names.
  c: () => `<style>${CSS}
    body { background: radial-gradient(120% 90% at 30% 0%, #23263a, var(--ink) 70%); }
    .head { position: absolute; left: 56px; top: 44px; right: 56px; }
    p { margin-top: 14px; font-size: 28px; color: var(--dim); }
    .row { position: absolute; left: 56px; right: 56px; bottom: 44px; display: flex; gap: 16px; }
    .card { flex: 1; height: 350px; border-radius: 16px; overflow: hidden; position: relative; background-size: cover; background-position: center; border: 1px solid #ffffff22; }
    .card.lead { flex: 1.35; }
    .card b { position: absolute; left: 0; right: 0; bottom: 0; padding: 50px 12px 12px; font: 500 26px/1.05 var(--serif); color: #fff; background: linear-gradient(#0000, #000c); }
    .head .addr { position: absolute; right: 0; top: 30px; }
  </style><div class="head">${BRAND}<p>${TAG}</p><div class="addr">${SITE}</div></div>
  <div class="row">${ORDER.slice(0, 5).map(s => `<div class="card${LEAD.includes(s) ? ' lead' : ''}" style="background-image:url(${still(s)})"><b>${esc(nameOf(s))}</b></div>`).join('')}</div>`,
};

// The small games' home: its drawings in a grid on the right, its name and line on the left.
function small() {
  const pick = ['night-bells', 'wild-pour', 'pitch', 'night-sand', 'fixit', 'ducklings', 'ring', 'harvest', 'alibi', 'flock', 'night-saltplate', 'duel'];
  return `<style>${CSS}
    .text { position: absolute; left: 64px; top: 0; bottom: 0; width: 420px; display: flex; flex-direction: column; justify-content: center; gap: 24px; }
    h1 { font-size: 92px; line-height: 1; font-weight: 500; color: var(--amber); }
    p { font-size: 34px; line-height: 1.25; }
    .grid { position: absolute; right: 36px; top: 35px; display: grid; grid-template-columns: repeat(3, 208px); gap: 14px; }
    .grid svg { width: 208px; height: 136px; border-radius: 12px; display: block; }
  </style><div class="text"><div class="site">${SITE}</div><h1>Small games</h1><p>Short games to play on a phone. Three new ones every night.</p></div>
  <div class="grid">${pick.map(s => `<svg viewBox="0 8 160 104" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">${ART[s]}</svg>`).join('')}</div>`;
}

const want = process.argv.slice(2);
const pick = name => !want.length || want.includes(name);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
async function shoot(html, file) {
  await page.setContent(`<!doctype html><meta charset="utf-8"><body>${html}</body>`);
  await page.evaluate(() => document.fonts.ready);
  mkdirSync(dirname(join(REPO, file)), { recursive: true });
  for (const quality of [86, 80, 72, 64]) {
    await page.screenshot({ path: join(REPO, file), type: 'jpeg', quality });
    if (statSync(join(REPO, file)).size <= MAX) break;
  }
  console.log(file, statSync(join(REPO, file)).size);
}
for (const slug of ['ant-promotion', 'kitchen', 'haul', 'cinderhill', 'exile', 'crumbwar', 'defence', 'fox', 'advisors', 'pair', 'thankful']) if (pick(slug)) await shoot(game(slug), OUT[slug]);
if (pick('small')) await shoot(small(), OUT.small);
if (pick('root')) {
  for (const [k, make] of Object.entries(ROOT)) await shoot(make(), `docs/share-variants/root-${k}.jpg`);
  copyFileSync(join(REPO, `docs/share-variants/root-${process.env.ROOT || 'b'}.jpg`), join(REPO, OUT.root));
  console.log(OUT.root, '= variant', process.env.ROOT || 'b');
}
await browser.close();

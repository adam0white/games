// The six story games (previews/NOTES.md, 2026-12-15). None of these is a capture of play: The Two Voices and The Night
// Watch show the game's own drawn scenes, from each game's scene lab page, and the other four are drawn by story-art.js.
// The scene labs are development pages, so start the game's dev server and give its address:
//   MURMUR=http://localhost:5173 WATCH=http://localhost:5174 PLAYWRIGHT=... node experiments/all/capture.mjs murmur watch
// capture.mjs loads this file after recipes2.mjs. `<slug>:alt` is the candidate that was not used.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const MURMUR = process.env.MURMUR || 'http://localhost:5173', WATCH = process.env.WATCH || 'http://localhost:5174';

export function make({ sleep }) {
  const click = (page, sel) => page.evaluate(s => document.querySelector(s).click(), sel);
  // One place of the week, filling the window. The other voice writes, then yours, then she answers.
  const murmur = ({ place, t, look, act, x, quality }) => ({
    view: { width: 900, height: 600 }, scale: 2, clip: { x, y: 0, width: 480, height: 600 },
    warm: 0, fps: 10, seconds: 5.4, quality,
    async start(page) {
      await page.goto('about:blank');
      await page.goto(`${MURMUR}/murmur/scene-lab.html#place=${place}&t=${t}&look=${look}`, { waitUntil: 'load' });
      await page.addStyleTag({ content: `[data-strip="${look}"] { position: fixed !important; inset: 0 !important; width: 900px !important; height: 600px !important; max-width: none !important; aspect-ratio: auto !important; border: 0 !important; border-radius: 0 !important; z-index: 9999; }` });
      await sleep(2500);
      await click(page, '[data-voice-btn="pencil"]');
      await sleep(1300);
    },
    async step(page, my) {
      my.t0 ??= Date.now(); const ms = Date.now() - my.t0;
      for (const [at, sel] of [[1100, '[data-voice-btn="you"]'], [2500, `[data-act="${act}"]`], [4300, '[data-voice-btn="pencil"]']]) if (ms >= at && !my[sel + at]) { my[sel + at] = true; await click(page, sel); }
    },
  });
  // The scene lab's sample night at the mill wall: the lantern shows a wolf, it comes on, and a stone turns it back. The
  // name ribbons and wall names are left out, because they are too small to read on a card.
  const watch = (look, quality) => ({
    view: { width: 480, height: 600 }, scale: 2, clip: { x: 0, y: 0, width: 480, height: 600 },
    warm: 0, fps: 10, seconds: 6, readyWait: 90, quality,
    async route(context, my) {
      await context.addInitScript(() => { CanvasRenderingContext2D.prototype.fillText = () => {}; });
      await context.route('**/ui/scene/layout.ts*', async r => {
        const res = await r.fetch(), src = await res.text(), out = src.replace(/(export function placeRibbons\([^{]*\{)/, '$1 return [];');
        my.hidden = out !== src;
        await r.fulfill({ response: res, body: out });
      });
      my.patch ??= 'done'; // the route runs later, when start() opens the scene lab
    },
    async start(page) {
      await page.goto(`${WATCH}/watch/scene-lab.html?look=${look}&height=100&play=1`, { waitUntil: 'load' });
      // The mill wall and the village's nearest roofs, 260 px of the scene, enlarged to the picture's width.
      await page.evaluate(() => { window.since = performance.now(); const e = document.querySelector('.lab-stage'); e.style.zIndex = 9; e.style.transformOrigin = '0 0'; e.style.transform = 'scale(1.846) translate(-172px, -128px)'; });
    },
    async step() {},
    verify: (a, b, my) => my.hidden === true,
    ready: page => page.evaluate(() => performance.now() - window.since > 42600),
  });
  // Drawn pictures: story-art.js draws a moment of a loop that repeats every `seconds`.
  const drawn = (name, seconds = 5) => ({
    view: { width: 480, height: 600 }, scale: 2, clip: { x: 0, y: 0, width: 480, height: 600 },
    warm: 0, fps: 10, seconds,
    async start(page) {
      await page.goto('about:blank');
      await page.setContent('<style>body{margin:0}canvas{display:block;width:480px;height:600px}</style><canvas width="960" height="1200"></canvas>');
      await page.addScriptTag({ path: join(HERE, 'story-art.js') });
      await page.evaluate(([n, s]) => { window.show = ms => window.storyArt(document.querySelector('canvas'), n, (ms / 1000 / s) % 1); window.show(0); }, [name, seconds]);
    },
    async step(page, my) { my.t0 ??= Date.now(); await page.evaluate(ms => window.show(ms), Date.now() - my.t0); },
  });
  const Q = [80, 74, 68, 62, 54, 46];
  return {
    murmur: murmur({ place: 'bus', t: 1090, look: 'ink', act: 'own', x: 292, quality: Q }),
    'murmur:alt': murmur({ place: 'phone', t: 1290, look: 'lamp', act: 'own', x: 330, quality: Q }),
    stairwell: drawn('stairwell'), 'stairwell:alt': drawn('stairwellB'),
    watch: watch('ink', Q), 'watch:alt': watch('ember', Q),
    pass: drawn('pass'), 'pass:alt': drawn('passB'),
    glance: drawn('glance'), 'glance:alt': drawn('glanceB'),
    rope: drawn('rope'), 'rope:alt': drawn('ropeB'),
  };
}

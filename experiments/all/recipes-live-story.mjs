import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const verifyFox = (a, b, my) => a?.flight === b?.flight && b?.seated && b.hits > a.hits &&
  my.right - my.left > 0.17 && b.tick - my.landed >= 20;
const verifyWatch = (a, b) => a.ready && a.radius === 0 && b.rang && b.radius >= 0.32;
const verifyMurmur = (a, b, my) => a.choice && b.answer?.startsWith('You suggested') &&
  b.answer.includes(`“${a.choice}”`) && b.answer.endsWith('✓') && b.fits && my.acted;
const verifyGlance = (a, b, my) => a.open < 2 && a.paint < 2 && b.open === 2 && b.paint === 2 &&
  b.fits && my.sent && my.shown >= 3;
const verifyRope = (a, b, my) => a.position?.startsWith('You: standing still') &&
  b.position?.startsWith('You: walking up') && /, on /.test(b.position) && my.walk >= 5 && my.fits;

// These run only in the capture context. Keep the built games' own canvas/SVG and normal inputs.
async function noCanvasWords(context, selector) {
  await context.addInitScript(selector => {
    const p = CanvasRenderingContext2D.prototype;
    for (const name of ['fillText', 'strokeText']) {
      const draw = p[name];
      p[name] = function (...args) {
        if (!(selector === 'detached' ? !this.canvas.isConnected : this.canvas.matches?.(selector)))
          return draw.call(this, ...args);
      };
    }
    if (selector === 'detached' && typeof OffscreenCanvasRenderingContext2D !== 'undefined') {
      OffscreenCanvasRenderingContext2D.prototype.fillText = () => {};
      OffscreenCanvasRenderingContext2D.prototype.strokeText = () => {};
    }
  }, selector);
}

async function caption(page, text, { x = 0, y = 516 } = {}) {
  return page.evaluate(({ text, x, y }) => {
    let node = document.querySelector('#preview-caption');
    if (!node) {
      node = document.createElement('output');
      node.id = 'preview-caption';
      node.style.cssText = `position:fixed;z-index:10001;left:${x + 12}px;top:${y}px;width:456px;height:58px;text-align:center;color:#fff6db;background:#211b18ed;font:600 38px/58px Georgia,serif;white-space:nowrap;pointer-events:none`;
      document.body.append(node);
    }
    node.textContent = text;
    return node.scrollWidth <= node.clientWidth && parseFloat(getComputedStyle(node).fontSize) * 360 / 480 >= 28;
  }, { text, x, y });
}

const press = locator => locator.evaluate(button => button.click());

async function skipUntil(page, ready) {
  const end = Date.now() + 35000;
  while (Date.now() < end) {
    if (await page.evaluate(ready)) return;
    await page.evaluate(() => {
      const skip = document.querySelector('#skip');
      if (skip?.textContent.includes('Skip')) skip.click();
    });
    if (await page.waitForFunction(ready, null, { timeout: 700 }).then(() => true, () => false)) return;
  }
  throw new Error('The desk did not receive its opening level report');
}

function foxState(source, edit) {
  return edit(source, [['if (!houseMode) present();', `if (!houseMode) present();
  if (h.job === 2 && h.screen === 'play') window.previewFlight = {
    flight: g.i, bird: g.bird, seated: g.seated, hits: g.hits, tick: g.tickCount, age: g.t,
  };`]]);
}

function foxPicture(source, edit) {
  return edit(source, [
    ['if (!g.copy && !end && !(g.host && f.peck', 'if (!window.previewFlight && !g.copy && !end && !(g.host && f.peck'],
    ['const small = clamp(r * 0.38, 12, 18)', 'if (window.previewFlight) { c.restore(); return; }\n  const small = clamp(r * 0.38, 12, 18)'],
  ]);
}

export function make({ routeCapture, hideCaptureUi, edit, PORTRAIT, QUALITY }) {
  const base = { view: { width: 480, height: 600 }, clip: PORTRAIT, loadWait: false, scale: 2, touch: false,
    warm: 0, fps: 10, seconds: 5.5, quality: QUALITY };
  return {
    fox: {
      ...base, query: { labStage: 'night', labShow: 'bird', labAssist: '1' }, seconds: 9, fps: 8, readyWait: 20,
      async route(context, my) {
        await noCanvasWords(context, '#stage canvas');
        const done = () => { my.patches = (my.patches || 0) + 1; if (my.patches === 2) my.patch = 'done'; };
        await routeCapture(context, /\/fox\/main\.js(?:\?|$)/, source => foxState(source, edit), done);
        await routeCapture(context, /\/fox\/jobs\/bird\/view\.js(?:\?|$)/, source => foxPicture(source, edit), done);
      },
      async start(page) {
        await page.waitForSelector('#stage[data-job="bird"][data-scene="play"] canvas');
        await page.addStyleTag({ content: `
          #stage { position: fixed !important; inset: 0 !important; width: 100vw !important; height: 100vh !important; z-index: 999; }
          #stage canvas { inset: 0 !important; width: 100% !important; height: 100% !important; }
          #stage ~ *, #stage > :not(canvas) { visibility: hidden !important; }
        ` });
        await page.waitForFunction(() => window.previewFlight?.flight === 0 && window.__foxCue?.part === 'bird');
      },
      probe: page => page.evaluate(() => window.previewFlight),
      async ready(page) {
        const s = await this.probe(page);
        return s?.flight === 1 && s.age < 22;
      },
      async step(page, my) {
        const { s, cue, waiting } = await page.evaluate(() => ({
          s: window.previewFlight, cue: window.__foxCue, waiting: document.querySelector('#stage').dataset.wait,
        }));
        if (s?.flight !== (my.rec ? 1 : 0) || !cue) return;
        if (my.rec) {
          my.left = Math.min(s.bird, my.left ?? 1);
          my.right = Math.max(s.bird, my.right ?? 0);
          if (s.seated) { my.landed ??= s.tick; return; }
        }
        if (waiting || /^(press|tap|flick)/.test(cue.want)) await page.mouse.click(240, 340);
      },
      async until(page, my) {
        const s = await this.probe(page);
        return s.seated && s.tick - my.landed >= 22;
      },
      verify: verifyFox,
    },
    watch: {
      ...base, view: { width: 600, height: 720 }, clip: { ...PORTRAIT, x: 60, y: 48 }, seconds: 3.8,
      async route(context, my) {
        await noCanvasWords(context, '.watch-scene canvas');
        await context.addInitScript(() => {
          const arc = CanvasRenderingContext2D.prototype.arc;
          CanvasRenderingContext2D.prototype.arc = function (x, y, r, start, end, ...rest) {
            const width = this.canvas.clientWidth;
            if (window.previewRinging && this.canvas.matches?.('.watch-scene canvas') &&
                Math.abs(x - width * 0.455) < 0.1 && r > 18 && end - start > 6.2) {
              window.previewBellRadius = Math.max(window.previewBellRadius || 0, r / width);
            }
            return arc.call(this, x, y, r, start, end, ...rest);
          };
        });
        my.patch = 'done';
      },
      async start(page) {
        await page.getByRole('button', { name: 'Go up to the wall' }).click();
        await page.getByRole('button', { name: 'Begin the watch' }).click();
        await page.waitForSelector('.w-bellbtn:enabled');
        await page.addStyleTag({ content: `
          .w-mapwrap { position: fixed !important; inset: 48px auto auto 0 !important; width: 600px !important; height: 600px !important; z-index: 999; }
          .w-mapwrap > :not(:has(.watch-scene)) { visibility: hidden !important; }
        ` });
        await hideCaptureUi(page, '.w-panel, .w-top');
        await page.waitForFunction(() => document.querySelector('.watch-scene canvas')?.clientHeight === 600);
      },
      probe: page => page.evaluate(() => ({
        ready: !!document.querySelector('.w-bellbtn:enabled'),
        rang: !!document.querySelector('.w-bellbtn.is-ring-a'),
        radius: window.previewBellRadius || 0,
      })),
      async step(page, my) {
        if (!my.rec) return;
        my.frames = (my.frames || 0) + 1;
        if (my.frames !== 5) return;
        await page.locator('.w-bellbtn:enabled').evaluate(button => {
          window.previewRinging = true;
          button.click();
        });
      },
      verify: verifyWatch,
    },
    murmur: {
      ...base, seconds: 3.2,
      async start(page) {
        await page.evaluate(() => localStorage.setItem('murmur-no-timer', '1'));
        await page.reload();
        await page.locator('#new').click();
        await page.waitForSelector('.opt, #hurry');
        if (!(await page.locator('.opt').count())) await page.locator('#hurry').click();
        await page.waitForSelector('.opt');
        await page.addStyleTag({ content: `
          #day-scene { position: fixed !important; inset: 0 !important; margin: 0 !important; width: 480px !important; height: 600px !important; z-index: 999; border: 0; }
          #day-scene svg text { display: none !important; }
        ` });
        await hideCaptureUi(page, '.sheet, .journal, .top, .state-strip');
        await page.waitForFunction(() => document.querySelector('#day-scene[data-scene-state="on"] svg'));
      },
      probe: page => page.evaluate(() => ({
        choice: document.querySelector('.opt[data-o="up"] .ink')?.textContent?.trim(),
        answer: [...document.querySelectorAll('.record-yours')].at(-1)?.textContent?.trim(),
        fits: window.previewFits,
      })),
      async step(page, my) {
        if (!my.rec) return;
        my.frames = (my.frames || 0) + 1;
        if (my.frames === 5) {
          const choice = page.locator('.opt[data-o="up"]');
          const words = await choice.locator('.ink').textContent();
          if (!words?.startsWith('Get up')) throw new Error('The opening alarm choice has changed');
          const fits = await caption(page, words.slice(0, 'Get up'.length));
          await page.evaluate(value => { window.previewFits = value; }, fits);
          await press(choice);
        }
        const s = await this.probe(page);
        if (s.answer) my.acted ||= await page.evaluate(() => document.querySelector('#day-scene').getAnimations({ subtree: true })
          .some(a => a.effect?.target?.hasAttribute('data-j') && a.playState === 'running'));
      },
      verify: verifyMurmur,
    },
    glance: {
      ...base, view: { width: 912, height: 600 }, clip: { ...PORTRAIT, x: 354 }, seconds: 10,
      async route(context, my) {
        await noCanvasWords(context, '#scene');
        await context.addInitScript(() => {
          const p = CanvasRenderingContext2D.prototype;
          const clearRect = p.clearRect, moveTo = p.moveTo;
          p.clearRect = function (...args) {
            if (this.canvas.id === 'scene') window.previewRelease = 0;
            return clearRect.call(this, ...args);
          };
          p.moveTo = function (x, y) {
            // The unlabelled water strokes start at (236, 212), (239, 211), and so on.
            if (this.canvas.id === 'scene' && Number.isInteger(y) && y <= 212 && y >= 207 && x === 236 + (212 - y) * 3)
              window.previewRelease++;
            return moveTo.call(this, x, y);
          };
        });
        my.patch = 'done';
      },
      async start(page) {
        await page.locator('#new').click();
        await page.waitForSelector('#next-step [data-job="level"], #next-step [data-open="gate"]');
        const read = page.locator('#next-step [data-job="level"]');
        if (await read.count()) {
          await press(read);
          await skipUntil(page, () => !!document.querySelector('#next-step [data-open="gate"]'));
        }
        await page.locator('#next-step [data-open="gate"]').click({ timeout: 45000 });
        await page.waitForSelector('[data-job="gate"][data-t="2"]');
        await page.addStyleTag({ content: `
          #scene { position: fixed !important; inset: 0 auto auto 0 !important; width: 912px !important; height: 600px !important; max-width: none !important; max-height: none !important; z-index: 999; border: 0; }
        ` });
        await hideCaptureUi(page, '#sheet, #radio, .topbar');
        await page.waitForFunction(() => document.querySelector('#scene')?.clientWidth === 912);
      },
      probe: page => page.evaluate(() => ({
        open: parseInt(document.querySelector('[data-g="gate"] .num')?.textContent, 10) || 0,
        paint: window.previewRelease || 0, fits: window.previewFits,
      })),
      async step(page, my) {
        if (!my.rec) return;
        my.frames = (my.frames || 0) + 1;
        if (my.frames === 5) {
          const choice = page.locator('[data-job="gate"][data-t="2"]');
          const fits = await caption(page, await choice.locator('span').nth(1).textContent(), { x: this.clip.x, y: 30 });
          await page.evaluate(value => { window.previewFits = value; }, fits);
          await press(choice);
          my.sent = true;
        }
        if (!my.sent) return;
        const s = await this.probe(page);
        if (s.open === 2 && s.paint === 2) my.shown = (my.shown || 0) + 1;
        else if (my.frames % 5 === 0) await page.evaluate(() => {
          const skip = document.querySelector('#skip');
          if (skip?.textContent.includes('Skip')) skip.click();
        });
      },
      async until(page, my) { return my.shown >= 12; },
      verify: verifyGlance,
    },
    rope: {
      ...base, seconds: 4.5,
      async route(context, my) {
        // Pixi paints names into detached text textures before drawing the WebGL scene.
        await noCanvasWords(context, 'detached');
        my.patch = 'done';
      },
      async start(page) {
        await page.locator('[data-a="new"]').click();
        await page.locator('.hut-sheet [data-a="go"]').click();
        await page.waitForSelector('#app[data-screen="climb"] .scene canvas');
        await page.waitForSelector('button[data-key="verb:lead"]');
        await page.addStyleTag({ content: `
          #app > .scene { position: fixed !important; inset: 0 !important; width: 480px !important; height: 600px !important; z-index: 999; }
          #app > .scene canvas { transform: scale(1.6); transform-origin: 50% 58%; }
          #app > .scene > :not(canvas), .leader-bar { visibility: hidden !important; }
        ` });
      },
      probe: page => page.evaluate(() => ({ position: document.querySelector('.movement-status')?.textContent })),
      async step(page, my) {
        if (!my.rec) return;
        my.frames = (my.frames || 0) + 1;
        if (my.frames === 5) {
          const lead = page.locator('button[data-key="verb:lead"]');
          my.fits = await caption(page, (await lead.locator('span').textContent()).trim());
          await press(lead);
        }
        if ((await this.probe(page)).position?.startsWith('You: walking up')) my.walk = (my.walk || 0) + 1;
      },
      verify: verifyRope,
    },
  };
}

export async function check(GAMES, edit) {
  const source = readFileSync(new URL('../fox/main.js', import.meta.url), 'utf8');
  assert.match(foxState(source, edit), /window\.previewFlight/);
  const birdView = readFileSync(new URL('../fox/jobs/bird/view.js', import.meta.url), 'utf8');
  assert.match(foxPicture(birdView, edit), /if \(window\.previewFlight\) \{ c\.restore\(\); return; \}/);
  const { page } = await import('../fox/harness.mjs');
  const { create } = await import('../fox/jobs/bird/rules.js');
  const search = '?' + new URLSearchParams({ labRunSource: 'agent', ...GAMES.fox.query });
  const p = await page(480, 600, null, search);
  const read = () => {
    const checkpoint = p.state().scene;
    if (!checkpoint?.moves) return {};
    const s = create({ ...checkpoint, checkpoint }).view();
    return { flight: s.i, bird: s.bird, seated: s.seated, hits: s.hits, tick: s.tickCount };
  };
  let before;
  const track = { left: 1, right: 0 };
  for (let i = 0; i < 1050; i += 5) {
    const scene = read();
    const cue = window.__foxCue;
    if (scene.flight === 1) {
      before ??= scene;
      track.left = Math.min(track.left, scene.bird);
      track.right = Math.max(track.right, scene.bird);
      if (scene.seated) track.landed ??= scene.tick;
      if (verifyFox(before, scene, track)) break;
    }
    if (scene.flight > 1) break;
    if (!(scene.flight === 1 && scene.seated) && (p.get('stage').dataset.wait || /^(press|tap|flick)/.test(cue?.want))) {
      p.event('down', 240); p.event('up', 240);
    }
    p.frames(5);
  }
  assert.ok(GAMES.fox.verify(before, read(), track), JSON.stringify({ before, after: read(), track }));
  assert.ok(!GAMES.fox.verify(before, { ...read(), seated: false }, track));

  const bell = { ready: false, rang: true, radius: 0.47 };
  assert.ok(GAMES.watch.verify({ ready: true, radius: 0 }, bell));
  assert.ok(!GAMES.watch.verify({ ready: true, radius: 0 }, { ...bell, radius: 0 }));
  const voice = { answer: 'You suggested “Go” ✓', fits: true };
  assert.ok(GAMES.murmur.verify({ choice: 'Go' }, voice, { acted: true }));
  assert.ok(!GAMES.murmur.verify({ choice: 'Go' }, voice, { acted: false }));
  const gate = { open: 2, paint: 2, fits: true };
  assert.ok(GAMES.glance.verify({ open: 0, paint: 0 }, gate, { sent: true, shown: 4 }));
  assert.ok(!GAMES.glance.verify({ open: 0, paint: 0 }, { ...gate, paint: 0 }, { sent: true, shown: 4 }));
  const hut = { position: 'You: standing still, at the hut' };
  assert.ok(GAMES.rope.verify(hut, { position: 'You: walking up, on the path' }, { walk: 6, fits: true }));
  assert.ok(!GAMES.rope.verify(hut, hut, { walk: 6, fits: true }));
}
